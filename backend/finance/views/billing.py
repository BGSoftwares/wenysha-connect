from core.roles import portal_role
from core.sections import SECONDARY, active_section, scope_students
from decimal import Decimal
from django.core.exceptions import ValidationError as DjangoValidationError
from pathlib import Path
import mimetypes
from django.db.models import Count, Max, Sum
from django.http import FileResponse
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from school.models import Student
from ..models import BankDeposit, Discount, FeeStructure, Invoice, OnlinePayment, Payment
from ..serializers import DiscountSerializer, FeeStructureSerializer, InvoiceSerializer, PaymentSerializer, StudentBalanceSerializer
from .online import _student_ids_for_user


class FinanceStaffWriteMixin:
    """Only Accounts and Admin can create or alter financial records."""

    def _require_finance_staff(self):
        if portal_role(self.request.user) not in {'admin', 'accounts'}:
            raise PermissionDenied('Only Accounts or Admin can change finance records.')

    def perform_create(self, serializer):
        self._require_finance_staff()
        serializer.save()

    def perform_update(self, serializer):
        self._require_finance_staff()
        serializer.save()

    def perform_destroy(self, instance):
        self._require_finance_staff()
        instance.delete()


class FeeStructureViewSet(FinanceStaffWriteMixin, viewsets.ModelViewSet):
    queryset = FeeStructure.objects.all()
    serializer_class = FeeStructureSerializer
    filterset_fields = ['term', 'form', 'active']

    def perform_create(self, serializer):
        serializer.save(section=active_section(self.request) or SECONDARY)


class InvoiceViewSet(FinanceStaffWriteMixin, viewsets.ModelViewSet):
    queryset = Invoice.objects.select_related('student', 'student__school_class').all()
    serializer_class = InvoiceSerializer
    filterset_fields = ['student', 'term', 'status']
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    def get_queryset(self):
        queryset = super().get_queryset()
        if portal_role(self.request.user) not in {'admin', 'accounts'}:
            queryset = queryset.filter(student_id__in=_student_ids_for_user(self.request.user), is_void=False)
        return queryset

    def perform_update(self, serializer):
        self._require_finance_staff()
        if serializer.instance.payments.exists() or serializer.instance.online_payments.filter(status__in=['pending', 'paid']).exists():
            raise PermissionDenied('An invoice with payment activity cannot be edited. Void it with a reason and issue a corrected invoice.')
        serializer.save()

    def perform_destroy(self, instance):
        self._require_finance_staff()
        if instance.payments.exists() or instance.online_payments.exists() or instance.bank_deposits.exists():
            raise PermissionDenied('An invoice with payment history cannot be deleted. Void it or issue a corrected invoice.')
        instance.delete()

    @action(detail=True, methods=['post'], url_path='void')
    def void(self, request, pk=None):
        self._require_finance_staff()
        invoice = self.get_object()
        reason = str(request.data.get('reason', '')).strip()
        if len(reason) < 5:
            return Response({'reason': 'Enter at least 5 characters explaining the correction.'}, status=400)
        try:
            invoice = invoice.void(reason, request.user)
        except DjangoValidationError as exc:
            return Response({'detail': exc.messages}, status=400)
        return Response(self.get_serializer(invoice).data)


class PaymentViewSet(FinanceStaffWriteMixin, viewsets.ModelViewSet):
    queryset = Payment.objects.select_related('invoice', 'invoice__student').all()
    serializer_class = PaymentSerializer
    filterset_fields = ['invoice', 'method', 'invoice__student']
    http_method_names = ['get', 'post', 'head', 'options']

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['allow_overpayment'] = True
        return context

    def get_queryset(self):
        queryset = super().get_queryset()
        if portal_role(self.request.user) not in {'admin', 'accounts'}:
            queryset = queryset.filter(invoice__student_id__in=_student_ids_for_user(self.request.user))
        return queryset

    @action(detail=True, methods=['get'], url_path='receipt')
    def receipt(self, request, pk=None):
        payment = self.get_object()
        if not payment.receipt_file:
            return Response({'detail': 'No source receipt is attached to this payment.'}, status=404)
        try:
            file_obj = payment.receipt_file.open('rb')
        except OSError:
            return Response({'detail': 'The attached receipt is unavailable.'}, status=404)
        filename = Path(payment.receipt_file.name).name
        content_type = mimetypes.guess_type(filename)[0] or 'application/octet-stream'
        response = FileResponse(file_obj, as_attachment=True, filename=filename, content_type=content_type)
        response['X-Content-Type-Options'] = 'nosniff'
        response['Content-Security-Policy'] = "default-src 'none'; sandbox"
        return response

    @action(detail=True, methods=['post'], url_path='void')
    def void(self, request, pk=None):
        self._require_finance_staff()
        payment = self.get_object()
        reason = str(request.data.get('reason', '')).strip()
        if len(reason) < 5:
            return Response({'reason': 'Enter at least 5 characters explaining the correction.'}, status=400)
        try:
            payment = payment.void(reason, request.user)
        except DjangoValidationError as exc:
            return Response({'detail': exc.messages}, status=400)
        deposit = BankDeposit.objects.select_related('invoice').filter(payment=payment).first()
        if deposit:
            former_invoice = deposit.invoice.invoice_no if deposit.invoice_id else 'unknown invoice'
            deposit.status = 'unmatched'
            deposit.note = f'Ledger payment voided for {former_invoice}: {reason}'[:255]
            deposit.matched_by = request.user
            deposit.payment = None
            deposit.invoice = None
            deposit.save(update_fields=['status', 'note', 'matched_by', 'payment', 'invoice', 'updated_at'])
        return Response(self.get_serializer(payment).data)


class DiscountViewSet(FinanceStaffWriteMixin, viewsets.ModelViewSet):
    queryset = Discount.objects.select_related('student').all()
    serializer_class = DiscountSerializer
    filterset_fields = ['student', 'status']

    def get_queryset(self):
        queryset = super().get_queryset()
        if portal_role(self.request.user) not in {'admin', 'accounts'}:
            queryset = queryset.filter(student_id__in=_student_ids_for_user(self.request.user))
        return queryset


class BalancesViewSet(viewsets.ViewSet):
    """List student balances (derived from invoices and payments)."""

    @action(detail=False, methods=['get'], url_path='recommendation-summary')
    def recommendation_summary(self, request):
        """Return finance-queue counts/totals without serializing every learner."""
        if portal_role(request.user) not in {'admin', 'accounts'}:
            raise PermissionDenied('Only Accounts or Admin can view the finance recommendation summary.')

        grouped_invoices = (
            scope_students(Invoice.objects.filter(is_void=False), request, 'student__school_class__section')
            .values('student_id', 'currency')
            .annotate(total_billed=Sum('amount'), total_paid=Sum('paid'))
            .order_by('currency', 'student_id')
        )
        by_currency = {}
        credit_balances = 0
        owing_balances = 0
        for row in grouped_invoices.iterator(chunk_size=1000):
            billed = row['total_billed'] or Decimal('0')
            paid = row['total_paid'] or Decimal('0')
            balance = billed - paid
            currency = row['currency']
            totals = by_currency.setdefault(currency, {
                'currency': currency,
                'owing_count': 0,
                'credit_count': 0,
                'owing_total': Decimal('0'),
                'credit_total': Decimal('0'),
            })
            if balance > 0:
                owing_balances += 1
                totals['owing_count'] += 1
                totals['owing_total'] += balance
            elif balance < 0:
                credit_balances += 1
                totals['credit_count'] += 1
                totals['credit_total'] += abs(balance)

        unmatched_deposits = BankDeposit.objects.filter(status='unmatched', section=active_section(request) or SECONDARY).values('currency').annotate(
            count=Count('pk'), total=Sum('amount'),
        ).order_by('currency')
        pending_checkouts = scope_students(OnlinePayment.objects.filter(status='pending'), request, 'invoice__student__school_class__section').values('currency').annotate(
            count=Count('pk'), total=Sum('amount'),
        ).order_by('currency')

        return Response({
            'credit_balances': credit_balances,
            'owing_balances': owing_balances,
            'by_currency': [
                {
                    **totals,
                    'owing_total': f"{totals['owing_total']:.2f}",
                    'credit_total': f"{totals['credit_total']:.2f}",
                }
                for _, totals in sorted(by_currency.items())
            ],
            'unmatched_deposits': {
                'count': sum(row['count'] for row in unmatched_deposits),
                'by_currency': [
                    {'currency': row['currency'], 'count': row['count'], 'total': f"{row['total'] or Decimal('0'):.2f}"}
                    for row in unmatched_deposits
                ],
            },
            'pending_online_payments': {
                'count': sum(row['count'] for row in pending_checkouts),
                'by_currency': [
                    {'currency': row['currency'], 'count': row['count'], 'total': f"{row['total'] or Decimal('0'):.2f}"}
                    for row in pending_checkouts
                ],
            },
        })

    def list(self, request):
        students = Student.objects.all()
        if portal_role(request.user) not in {'admin', 'accounts'}:
            students = students.filter(pk__in=_student_ids_for_user(request.user))
        student_ids = list(students.values_list('pk', flat=True))
        invoice_totals = Invoice.objects.filter(student_id__in=student_ids, is_void=False).values(
            'student_id', 'student__student_id', 'student__name',
            'student__school_class__name', 'currency',
        ).annotate(total_billed=Sum('amount'), total_paid=Sum('paid'))
        payment_dates = {
            (row['invoice__student_id'], row['invoice__currency']): row['last_payment']
            for row in Payment.objects.filter(invoice__student_id__in=student_ids, status='posted')
            .values('invoice__student_id', 'invoice__currency')
            .annotate(last_payment=Max('date'))
        }
        balances = []
        for row in invoice_totals:
            total_billed = row['total_billed'] or Decimal('0')
            total_paid = row['total_paid'] or Decimal('0')
            balance = total_billed - total_paid
            last_payment = payment_dates.get((row['student_id'], row['currency']))
            if balance <= 0 and total_billed > 0:
                status_str = 'cleared' if balance == 0 else 'overpaid'
            else:
                status_str = 'owing'
            balances.append({
                'id': row['student_id'],
                'student_id': row['student__student_id'],
                'student': row['student__name'],
                'class_name': row['student__school_class__name'] or '',
                'currency': row['currency'],
                'totalBilled': total_billed,
                'totalPaid': total_paid,
                'balance': balance,
                'lastPayment': last_payment.isoformat() if last_payment else '-',
                'status': status_str,
            })
        ser = StudentBalanceSerializer(balances, many=True)
        return Response(ser.data)
