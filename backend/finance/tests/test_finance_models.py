from django.test import TestCase
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from school.models import SchoolClass, Student
from finance.models import Invoice, Payment
from datetime import date

class FinanceModelTests(TestCase):
    def setUp(self):
        cls = SchoolClass.objects.create(name='Form 2B')
        self.student = Student.objects.create(student_id='STU9999', name='Finance Student', school_class=cls)
        self.user = User.objects.create_user(username='teller', email='teller@local', password='pwd')

    def test_payment_updates_invoice_status_and_paid(self):
        inv = Invoice.objects.create(invoice_no='INV100', student=self.student, term='Term 1', amount=100.00, date=date.today())
        self.assertEqual(inv.paid, 0)
        self.assertEqual(inv.status, 'unpaid')

        # Add partial payment
        p1 = Payment.objects.create(receipt_no='R100', invoice=inv, amount=30.00, method='Cash', date=date.today(), recorded_by=self.user)
        inv.refresh_from_db()
        self.assertEqual(float(inv.paid), 30.00)
        self.assertEqual(inv.status, 'partial')

        # Add remaining payment
        p2 = Payment.objects.create(receipt_no='R101', invoice=inv, amount=70.00, method='Bank', date=date.today(), recorded_by=self.user)
        inv.refresh_from_db()
        self.assertEqual(float(inv.paid), 100.00)
        self.assertEqual(inv.status, 'paid')

    def test_payment_is_immutable_and_voiding_recalculates_without_deleting_history(self):
        inv = Invoice.objects.create(invoice_no='INV101', student=self.student, term='Term 1', amount=100.00, date=date.today())
        payment = Payment.objects.create(
            receipt_no='R102', invoice=inv, amount=30.00, method='Cash', date=date.today(), recorded_by=self.user,
        )

        inv.amount = 120
        with self.assertRaises(ValidationError):
            inv.save()

        payment.amount = 20
        with self.assertRaises(ValidationError):
            payment.save()
        inv.refresh_from_db()
        self.assertEqual(float(inv.paid), 30.00)

        payment.void('Duplicate receipt', self.user)
        inv.refresh_from_db()
        self.assertEqual(float(inv.paid), 0.00)
        self.assertEqual(inv.status, 'unpaid')
        payment.refresh_from_db()
        self.assertEqual(payment.status, 'voided')
        self.assertEqual(Payment.objects.count(), 1)
        with self.assertRaises(ValidationError):
            payment.delete()

    def test_invoice_and_receipt_numbers_are_generated_sequentially(self):
        first = Invoice.objects.create(student=self.student, term='Term 1', amount=100, date=date.today())
        second = Invoice.objects.create(student=self.student, term='Term 2', amount=100, date=date.today())
        payment = Payment.objects.create(invoice=first, amount=25, method='Cash', date=date.today())
        year = date.today().year
        self.assertEqual(first.invoice_no, f'AGC-INV-{year}-000001')
        self.assertEqual(second.invoice_no, f'AGC-INV-{year}-000002')
        self.assertEqual(payment.receipt_no, f'AGC-RCT-{year}-000001')
        self.assertRegex(payment.reference, rf'^AGC-PAY-{year}-\d{{6}}$')
