"""One step for the accounts office: add a new learner, place them in a class, open their fee invoice for a
term and year, and record the first payment. Everything is saved together or not at all."""
import re
from decimal import Decimal

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.roles import portal_role
from core.sections import SECONDARY, active_section
from school.models import SchoolClass
from school.serializers import StudentSerializer

from ..models import FeeStructure, Invoice
from ..serializers import InvoiceSerializer, PaymentSerializer

TERMS = ('Term 1', 'Term 2', 'Term 3')


class NewClassSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=64)
    capacity = serializers.IntegerField(min_value=1, max_value=500, required=False, default=45)


class EnrolmentFeeSerializer(serializers.Serializer):
    academic_year = serializers.RegexField(r'^\d{4}$', error_messages={'invalid': 'Enter the year as four digits, for example 2026.'})
    term = serializers.ChoiceField(choices=TERMS)
    currency = serializers.ChoiceField(choices=[code for code, _ in FeeStructure.CURRENCY_CHOICES], default='USD')
    invoice_amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal('0.01'), required=False)


class EnrolmentPaymentSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal('0.01'))
    method = serializers.CharField(max_length=32)
    reference = serializers.CharField(max_length=64, required=False, allow_blank=True, default='')
    date = serializers.DateField(required=False)


def form_label(class_name):
    match = re.match(r'\s*form\s*(\d+)', class_name or '', re.IGNORECASE)
    if match:
        return f'Form {match.group(1)}'
    match = re.match(r'\s*grade\s*(\d+)', class_name or '', re.IGNORECASE)
    if match:
        return f'Grade {match.group(1)}'
    match = re.match(r'\s*ecd\s*([a-z])\b', class_name or '', re.IGNORECASE)
    return f'ECD {match.group(1).upper()}' if match else ''


def standard_fee(class_name, term, currency, section=SECONDARY):
    """Total of the active fee structures that apply to this form, term and currency (None when there are none)."""
    forms = {'All Forms', 'All', 'All Grades'}
    label = form_label(class_name)
    if label:
        forms.add(label)
    structures = FeeStructure.objects.filter(active=True, currency=currency, section=section).filter(
        term__iexact=term,
    ).filter(form__in=forms)
    total = structures.aggregate(total=Sum('amount'))['total']
    return total if total else None


def prefixed(errors, prefix):
    if isinstance(errors, dict):
        return {f'{prefix}.{key}': value for key, value in errors.items()}
    return {prefix: errors}


class EnrolStudentView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if portal_role(request.user) not in {'admin', 'accounts'}:
            raise PermissionDenied('Only Accounts or Admin can enrol a new student.')
        data = request.data
        student_data = dict(data.get('student') or {})
        if not student_data:
            raise ValidationError({'student': 'Enter the student\'s details.'})

        if not student_data.get('next_of_kin_details'):
            raise ValidationError({'student.next_of_kin_details': 'Enter the next of kin\'s name, relationship and phone number.'})

        fee = EnrolmentFeeSerializer(data=data.get('fee') or {})
        if not fee.is_valid():
            raise ValidationError(prefixed(fee.errors, 'fee'))
        payment = None
        if data.get('payment'):
            payment = EnrolmentPaymentSerializer(data=data['payment'])
            if not payment.is_valid():
                raise ValidationError(prefixed(payment.errors, 'payment'))

        with transaction.atomic():
            school_class = self._resolve_class(student_data, data.get('new_class'), active_section(request) or SECONDARY)
            student_data['school_class'] = school_class.pk
            student_data.setdefault('status', 'Active')
            student_serializer = StudentSerializer(data=student_data, context={'request': request})
            if not student_serializer.is_valid():
                raise ValidationError(prefixed(student_serializer.errors, 'student'))
            student = student_serializer.save()

            amount = fee.validated_data.get('invoice_amount') or standard_fee(
                school_class.name, fee.validated_data['term'], fee.validated_data['currency'], school_class.section)
            if not amount:
                raise ValidationError({'fee.invoice_amount': 'No fee structure matches this class and term. Enter the invoice amount.'})
            invoice_serializer = InvoiceSerializer(data={
                'student': student.pk,
                'term': fee.validated_data['term'],
                'academic_year': fee.validated_data['academic_year'],
                'amount': str(amount),
                'currency': fee.validated_data['currency'],
                'date': timezone.localdate().isoformat(),
            }, context={'request': request})
            invoice_serializer.is_valid(raise_exception=True)
            invoice = invoice_serializer.save()

            payment_data = None
            if payment is not None:
                payment_serializer = PaymentSerializer(data={
                    'invoice': invoice.pk,
                    'amount': str(payment.validated_data['amount']),
                    'method': payment.validated_data['method'],
                    'reference': payment.validated_data.get('reference', ''),
                    'date': (payment.validated_data.get('date') or timezone.localdate()).isoformat(),
                }, context={'request': request})
                if not payment_serializer.is_valid():
                    raise ValidationError(prefixed(payment_serializer.errors, 'payment'))
                payment_serializer.save()
                payment_data = payment_serializer.data
            invoice.refresh_from_db()
            school_class.refresh_from_db()

        body = {
            'student': StudentSerializer(student, context={'request': request}).data,
            'invoice': InvoiceSerializer(invoice).data,
            'payment': payment_data,
            'class': {'id': school_class.pk, 'name': school_class.name},
        }
        temporary_password = getattr(student, '_portal_temporary_password', None)
        if temporary_password and student.user_id:
            body['portal_credentials'] = {'username': student.user.username, 'temporary_password': temporary_password}
        return Response(body, status=status.HTTP_201_CREATED)

    @staticmethod
    def _resolve_class(student_data, new_class, section=SECONDARY):
        if new_class:
            serializer = NewClassSerializer(data=new_class)
            if not serializer.is_valid():
                raise ValidationError(prefixed(serializer.errors, 'new_class'))
            name = serializer.validated_data['name'].strip()
            if SchoolClass.objects.filter(name__iexact=name).exists():
                raise ValidationError({'new_class.name': f'A class called {name} already exists. Choose it from the list instead.'})
            return SchoolClass.objects.create(name=name, capacity=serializer.validated_data['capacity'], section=section)
        class_id = student_data.get('school_class')
        if not class_id:
            raise ValidationError({'school_class': 'Choose a class or add a new one.'})
        try:
            return SchoolClass.objects.get(pk=class_id)
        except (SchoolClass.DoesNotExist, ValueError, TypeError):
            raise ValidationError({'school_class': 'That class does not exist.'})
