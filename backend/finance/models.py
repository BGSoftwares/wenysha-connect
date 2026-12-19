from decimal import Decimal
from django.db import models, transaction
from django.db.models import Sum
from django.conf import settings
from django.core.exceptions import ValidationError
from django.utils import timezone
from school.models import Student


class FinanceSequence(models.Model):
    """Atomic yearly number counters for invoices, receipts, and payment references."""
    kind = models.CharField(max_length=24)
    year = models.PositiveSmallIntegerField()
    next_value = models.PositiveIntegerField(default=1)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['kind', 'year'], name='finance_sequence_kind_year_unique'),
        ]


class FeeStructure(models.Model):
    CURRENCY_CHOICES = [('USD', 'US Dollar'), ('ZWG', 'Zimbabwe Gold (ZiG)')]
    section = models.CharField(max_length=16, default='secondary', db_index=True)  # which school's books
    name = models.CharField(max_length=128)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, choices=CURRENCY_CHOICES, default='USD')
    term = models.CharField(max_length=32)  # Term 1, Term 2, Annual
    form = models.CharField(max_length=32)  # Form 1, All Forms
    category = models.CharField(max_length=64, blank=True)
    boarding_type = models.CharField(max_length=32, blank=True)  # Day Scholar, Boarding, All
    active = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.name} - {self.term} - {self.form}"


class Invoice(models.Model):
    STATUS_CHOICES = [('paid', 'Paid'), ('partial', 'Partial'), ('unpaid', 'Unpaid')]
    CURRENCY_CHOICES = FeeStructure.CURRENCY_CHOICES
    KIND_CHOICES = [('fees', 'School fees'), ('other', 'Other payment')]
    invoice_no = models.CharField(max_length=32, unique=True)
    kind = models.CharField(max_length=8, choices=KIND_CHOICES, default='fees', db_index=True)
    description = models.CharField(max_length=160, blank=True, default='')  # what was bought, e.g. School uniform - blazer
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='invoices')
    term = models.CharField(max_length=32)
    academic_year = models.CharField(max_length=16, blank=True, default='')  # the year the term belongs to, e.g. 2026
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, choices=CURRENCY_CHOICES, default='USD')
    paid = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='unpaid')
    date = models.DateField()
    is_void = models.BooleanField(default=False, db_index=True)
    void_reason = models.CharField(max_length=255, blank=True)
    voided_at = models.DateTimeField(null=True, blank=True)
    voided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='voided_fee_invoices'
    )

    class Meta:
        ordering = ['-date']
        constraints = [
            models.CheckConstraint(check=models.Q(amount__gt=0), name='finance_invoice_amount_positive'),
        ]

    def __str__(self):
        return f"{self.invoice_no} - {self.student.name}"

    @transaction.atomic
    def save(self, *args, **kwargs):
        if self._state.adding:
            if not self.invoice_no:
                from .numbering import next_finance_number
                self.invoice_no = next_finance_number('invoice', 'AGC-INV')
            if not self.academic_year and self.date:
                self.academic_year = str(self.date.year)
        else:
            original = type(self).objects.get(pk=self.pk)
            protected_fields = ('invoice_no', 'student_id', 'term', 'academic_year', 'amount', 'currency', 'date')
            if any(getattr(original, field) != getattr(self, field) for field in protected_fields):
                if original.payments.exists() or original.online_payments.filter(status__in=['pending', 'paid']).exists():
                    raise ValidationError('An invoice with payment activity cannot be edited. Void it with a reason and issue a corrected invoice.')
        paid_amount = Decimal(str(self.paid or '0'))
        invoice_amount = Decimal(str(self.amount or '0'))
        if paid_amount >= invoice_amount:
            self.status = 'paid'
        elif paid_amount > 0:
            self.status = 'partial'
        else:
            self.status = 'unpaid'
        update_fields = kwargs.get('update_fields')
        if update_fields:
            kwargs['update_fields'] = set(update_fields) | {'status'}
        super().save(*args, **kwargs)

    @transaction.atomic
    def void(self, reason, user):
        invoice = type(self).objects.select_for_update().get(pk=self.pk)
        if invoice.is_void:
            return invoice
        reason = str(reason or '').strip()
        if len(reason) < 5:
            raise ValidationError({'reason': 'Enter at least 5 characters explaining why this invoice is being voided.'})
        if invoice.payments.filter(status='posted').exists():
            raise ValidationError({'detail': 'Void or reverse posted payments before voiding this invoice.'})
        if invoice.online_payments.filter(status__in=['pending', 'paid']).exists():
            raise ValidationError({'detail': 'Resolve pending or paid online payments before voiding this invoice.'})
        invoice.is_void = True
        invoice.void_reason = reason[:255]
        invoice.voided_at = timezone.now()
        invoice.voided_by = user
        invoice.save(update_fields=['is_void', 'void_reason', 'voided_at', 'voided_by'])
        return invoice


class Payment(models.Model):
    STATUS_CHOICES = [('posted', 'Posted'), ('voided', 'Voided')]

    receipt_no = models.CharField(max_length=32, unique=True)
    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name='payments')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    method = models.CharField(max_length=32)  # Cash, Bank Transfer, Mobile Money, POS
    reference = models.CharField(max_length=64, blank=True)
    date = models.DateField()
    receipt_file = models.FileField(upload_to='finance/payment_receipts/%Y/%m/', blank=True, null=True)
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default='posted', db_index=True)
    void_reason = models.CharField(max_length=255, blank=True)
    voided_at = models.DateTimeField(null=True, blank=True)
    voided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='voided_fee_payments'
    )
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='recorded_payments'
    )

    class Meta:
        ordering = ['-date']
        constraints = [
            models.CheckConstraint(check=models.Q(amount__gt=0), name='finance_payment_amount_positive'),
        ]

    def __str__(self):
        return f"{self.receipt_no} - {self.amount}"

    @staticmethod
    def _sync_invoice_paid(invoice_id):
        invoice = Invoice.objects.select_for_update().get(pk=invoice_id)
        total_paid = Payment.objects.filter(invoice_id=invoice_id, status='posted').aggregate(total=Sum('amount'))['total']
        invoice.paid = total_paid or Decimal('0')
        invoice.save(update_fields=['paid'])

    def save(self, *args, **kwargs):
        with transaction.atomic():
            adding = self._state.adding
            if adding:
                from .numbering import next_finance_number
                if not self.receipt_no:
                    self.receipt_no = next_finance_number('receipt', 'AGC-RCT')
                if not self.reference:
                    self.reference = next_finance_number('payment-reference', 'AGC-PAY')
            else:
                original = type(self).objects.get(pk=self.pk)
                immutable_fields = (
                    'receipt_no', 'invoice_id', 'amount', 'method', 'reference', 'date',
                    'receipt_file', 'recorded_by_id',
                )
                if any(getattr(original, field) != getattr(self, field) for field in immutable_fields):
                    raise ValidationError('Posted payments cannot be edited. Void the entry with a reason and record a corrected payment.')
                if original.status == 'voided' and self.status != 'voided':
                    raise ValidationError('A voided payment cannot be reposted. Record a new payment instead.')
            previous_invoice_id = None
            if self.pk:
                previous_invoice_id = (
                    type(self).objects.select_for_update()
                    .filter(pk=self.pk)
                    .values_list('invoice_id', flat=True)
                    .first()
                )
            invoice_ids = sorted({invoice_id for invoice_id in (previous_invoice_id, self.invoice_id) if invoice_id})
            # Serialize payment changes for each affected invoice so concurrent
            # receipts cannot overwrite one another's totals.
            list(Invoice.objects.select_for_update().filter(pk__in=invoice_ids).order_by('pk'))
            super().save(*args, **kwargs)
            for invoice_id in invoice_ids:
                self._sync_invoice_paid(invoice_id)

    @transaction.atomic
    def void(self, reason, user):
        payment = type(self).objects.select_for_update().get(pk=self.pk)
        if payment.status == 'voided':
            return payment
        reason = str(reason or '').strip()
        if len(reason) < 5:
            raise ValidationError({'reason': 'Enter at least 5 characters explaining why this payment is being voided.'})
        payment.status = 'voided'
        payment.void_reason = reason[:255]
        payment.voided_at = timezone.now()
        payment.voided_by = user
        payment.save(update_fields=['status', 'void_reason', 'voided_at', 'voided_by'])
        return payment

    def delete(self, *args, **kwargs):
        raise ValidationError('Posted payments cannot be deleted. Void the entry with a reason instead.')


class Discount(models.Model):
    STATUS_CHOICES = [('approved', 'Approved'), ('pending', 'Pending'), ('rejected', 'Rejected')]
    CURRENCY_CHOICES = FeeStructure.CURRENCY_CHOICES
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='discounts')
    discount_type = models.CharField(max_length=64)  # Sibling Discount, Scholarship, etc.
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, choices=CURRENCY_CHOICES, default='USD')
    percentage = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    reason = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_discounts'
    )
    date = models.DateField()

    class Meta:
        ordering = ['-date']

    def __str__(self):
        return f"{self.student.name} - {self.discount_type} - {self.amount}"


class OnlinePayment(models.Model):
    PROVIDER_CHOICES = [('ecocash', 'EcoCash'), ('zimswitch', 'ZimSwitch'), ('paynow', 'Paynow'), ('bank_transfer', 'NBS Bank Transfer')]
    STATUS_CHOICES = [
        ('pending', 'Pending'), ('paid', 'Paid'), ('failed', 'Failed'), ('cancelled', 'Cancelled')
    ]

    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name='online_payments')
    provider = models.CharField(max_length=16, choices=PROVIDER_CHOICES)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default='pending')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, choices=FeeStructure.CURRENCY_CHOICES, default='USD')
    client_reference = models.CharField(max_length=64, unique=True)
    payer_phone = models.CharField(max_length=16, blank=True)
    provider_reference = models.CharField(max_length=64, blank=True)
    checkout_id = models.CharField(max_length=128, blank=True)
    error_code = models.CharField(max_length=64, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='online_fee_payments'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(check=models.Q(amount__gt=0), name='online_payment_amount_positive'),
        ]

    def __str__(self):
        return f"{self.provider} {self.client_reference} - {self.status}"


class BankDeposit(models.Model):
    """A credit seen on the school's bank account (from a bank feed or a statement import).

    ``bank_txn_id`` is the bank's own transaction id, so importing the same line twice, or the
    bank retrying a webhook, can never credit a student twice.
    """
    section = models.CharField(max_length=16, default='secondary', db_index=True)  # which school's books
    STATUS_CHOICES = [('matched', 'Matched'), ('unmatched', 'Needs review'), ('ignored', 'Ignored')]
    SOURCE_CHOICES = [('webhook', 'Bank feed'), ('csv', 'Statement import')]

    bank_txn_id = models.CharField(max_length=64, unique=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, choices=FeeStructure.CURRENCY_CHOICES, default='USD')
    value_date = models.DateField()
    reference = models.CharField(max_length=255, blank=True)
    payer_name = models.CharField(max_length=128, blank=True)
    source = models.CharField(max_length=16, choices=SOURCE_CHOICES, default='csv')
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default='unmatched', db_index=True)
    note = models.CharField(max_length=255, blank=True)
    invoice = models.ForeignKey(Invoice, on_delete=models.SET_NULL, null=True, blank=True, related_name='bank_deposits')
    payment = models.OneToOneField(Payment, on_delete=models.SET_NULL, null=True, blank=True, related_name='bank_deposit')
    matched_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='matched_bank_deposits'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-value_date', '-id']
        constraints = [
            models.CheckConstraint(check=models.Q(amount__gt=0), name='bank_deposit_amount_positive'),
        ]

    def __str__(self):
        return f"{self.bank_txn_id} - {self.amount} {self.currency} - {self.status}"


class Expense(models.Model):
    """Money the school spends. Together with payments received it gives the income-versus-expenses picture."""
    CATEGORY_CHOICES = [
        ('salaries', 'Salaries and wages'), ('utilities', 'Utilities'), ('supplies', 'Teaching supplies'),
        ('maintenance', 'Repairs and maintenance'), ('transport', 'Transport and fuel'), ('food', 'Kitchen and food'),
        ('events', 'Events and activities'), ('other', 'Other'),
    ]

    section = models.CharField(max_length=16, default='secondary', db_index=True)  # which school's books
    date = models.DateField()
    category = models.CharField(max_length=16, choices=CATEGORY_CHOICES, default='other', db_index=True)
    description = models.CharField(max_length=255)
    paid_to = models.CharField(max_length=128, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, choices=FeeStructure.CURRENCY_CHOICES, default='USD')
    method = models.CharField(max_length=32, blank=True)
    reference = models.CharField(max_length=64, blank=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='recorded_expenses'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    is_void = models.BooleanField(default=False, db_index=True)
    void_reason = models.CharField(max_length=255, blank=True)
    voided_at = models.DateTimeField(null=True, blank=True)
    voided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='voided_expenses'
    )

    class Meta:
        ordering = ['-date', '-id']
        constraints = [
            models.CheckConstraint(check=models.Q(amount__gt=0), name='finance_expense_amount_positive'),
        ]

    def __str__(self):
        return f"{self.description} - {self.amount} {self.currency}"

    @transaction.atomic
    def void(self, reason, user):
        expense = type(self).objects.select_for_update().get(pk=self.pk)
        if expense.is_void:
            return expense
        reason = str(reason or '').strip()
        if len(reason) < 5:
            raise ValidationError({'reason': 'Enter at least 5 characters explaining why this expense is being voided.'})
        expense.is_void = True
        expense.void_reason = reason[:255]
        expense.voided_at = timezone.now()
        expense.voided_by = user
        expense.save(update_fields=['is_void', 'void_reason', 'voided_at', 'voided_by'])
        return expense

    def delete(self, *args, **kwargs):
        raise ValidationError('Expenses cannot be deleted. Void the entry with a reason instead.')
