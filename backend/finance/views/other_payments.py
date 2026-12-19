"""Take a payment for something that is not term fees (uniform, stationery, a trip...) and issue its receipt."""
from decimal import Decimal

from django.db import transaction
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from core.roles import portal_role
from core.sections import in_active_section, scope_students
from school.models import Student

from ..models import FeeStructure, Invoice, Payment
from ..serializers import PaymentSerializer

CATEGORIES = {
    'uniform': 'School uniform',
    'stationery': 'Stationery and books',
    'trip': 'School trip',
    'sports': 'Sports and clubs',
    'exam': 'Exam fees',
    'other': 'Other',
}
METHODS = {'Cash', 'Bank Transfer', 'Mobile Money', 'POS', 'Cheque', 'Other'}


class OtherPaymentSerializer(serializers.Serializer):
    student = serializers.IntegerField()
    category = serializers.ChoiceField(choices=list(CATEGORIES))
    item = serializers.CharField(max_length=100, allow_blank=True, required=False, default='')
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal('0.01'))
    currency = serializers.ChoiceField(choices=[c[0] for c in FeeStructure.CURRENCY_CHOICES], default='USD')
    method = serializers.ChoiceField(choices=sorted(METHODS))
    reference = serializers.CharField(max_length=64, allow_blank=True, required=False, default='')
    date = serializers.DateField()


class OtherPaymentCreateView(APIView):
    """One step: record what was bought and what was paid. The learner's history and the receipt show both."""

    def post(self, request):
        if portal_role(request.user) not in {'admin', 'accounts'}:
            raise PermissionDenied('Only Accounts or Admin can record payments.')
        data = OtherPaymentSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        values = data.validated_data
        student = scope_students(
            Student.objects.select_related('school_class'), request, 'school_class__section'
        ).filter(pk=values['student']).first()
        if student is None or not in_active_section(request, student.school_class):
            return Response({'student': 'Choose a learner from the school you are working in.'}, status=status.HTTP_400_BAD_REQUEST)
        label = CATEGORIES[values['category']]
        item = values['item'].strip()
        description = f'{label} - {item}' if item else label
        with transaction.atomic():
            invoice = Invoice.objects.create(
                student=student, kind='other', description=description[:160], term='Other',
                amount=values['amount'], currency=values['currency'], date=values['date'],
            )
            payment = Payment.objects.create(
                invoice=invoice, amount=values['amount'], method=values['method'],
                reference=values['reference'].strip(), date=values['date'], recorded_by=request.user,
            )
        payment = Payment.objects.select_related('invoice__student__school_class', 'recorded_by').get(pk=payment.pk)
        return Response(PaymentSerializer(payment, context={'request': request}).data, status=status.HTTP_201_CREATED)
