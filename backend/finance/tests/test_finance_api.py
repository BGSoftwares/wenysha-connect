from django.test import TestCase
from django.contrib.auth.models import User
from decimal import Decimal
from rest_framework.test import APIClient
from school.models import SchoolClass, Student
from finance.models import Invoice, Payment
from core.models import Role, UserProfile
from datetime import date

class FinanceAPITests(TestCase):
    def setUp(self):
        cls = SchoolClass.objects.create(name='API Form')
        self.student = Student.objects.create(student_id='API001', name='API Student', school_class=cls)
        self.user = User.objects.create_user(username='finance_user', email='fin@local', password='pwd')
        accounts, _ = Role.objects.get_or_create(name='Accounts')
        UserProfile.objects.create(user=self.user, role=accounts)
        self.client = APIClient()

    def test_invoice_create_requires_auth(self):
        payload = {'invoice_no': 'IAPI1', 'student': self.student.id, 'term': 'Term 1', 'amount': '150.00', 'date': date.today().isoformat()}
        resp = self.client.post('/api/finance/invoices/', payload, format='json')
        self.assertEqual(resp.status_code, 401)

    def test_create_invoice_and_post_payment_updates_invoice(self):
        # authenticate
        self.client.force_authenticate(user=self.user)
        payload = {'invoice_no': 'IAPI2', 'student': self.student.id, 'term': 'Term 1', 'amount': '200.00', 'date': date.today().isoformat()}
        resp = self.client.post('/api/finance/invoices/', payload, format='json')
        self.assertEqual(resp.status_code, 201)
        self.assertRegex(resp.data['invoice_no'], rf'^AGC-INV-{date.today().year}-\d{{6}}$')
        invoice_id = resp.data['id']
        # create payment
        pay_payload = {'receipt_no': 'RAPI1', 'invoice': invoice_id, 'amount': '50.00', 'method': 'Cash', 'date': date.today().isoformat(), 'recorded_by': self.user.id}
        p = self.client.post('/api/finance/payments/', pay_payload, format='json')
        self.assertEqual(p.status_code, 201)
        self.assertRegex(p.data['receipt_no'], rf'^AGC-RCT-{date.today().year}-\d{{6}}$')
        self.assertTrue(p.data['reference'].startswith(f'AGC-PAY-{date.today().year}-'))
        # refresh invoice
        inv_resp = self.client.get(f'/api/finance/invoices/{invoice_id}/')
        self.assertEqual(inv_resp.status_code, 200)
        self.assertEqual(str(inv_resp.data['paid']), '50.00')
        self.assertEqual(inv_resp.data['status'], 'partial')

        balance_resp = self.client.get('/api/finance/balances/')
        self.assertEqual(balance_resp.status_code, 200)
        balance = next(row for row in balance_resp.data if row['id'] == self.student.id)
        self.assertEqual(str(balance['totalBilled']), '200.00')
        self.assertEqual(str(balance['totalPaid']), '50.00')
        self.assertEqual(str(balance['balance']), '150.00')

    def test_payment_requires_source_reference_for_bank_transfer_and_cannot_be_deleted(self):
        self.client.force_authenticate(user=self.user)
        invoice = Invoice.objects.create(student=self.student, term='Term 1', amount=Decimal('200.00'), date=date.today())
        payload = {'invoice': invoice.id, 'amount': '50.00', 'method': 'Bank Transfer', 'date': date.today().isoformat()}
        invalid = self.client.post('/api/finance/payments/', payload, format='json')
        self.assertEqual(invalid.status_code, 400)
        self.assertIn('reference', invalid.data)

        posted = self.client.post('/api/finance/payments/', {**payload, 'reference': 'NBS-STATEMENT-123'}, format='json')
        self.assertEqual(posted.status_code, 201)
        self.assertEqual(self.client.delete(f"/api/finance/payments/{posted.data['id']}/").status_code, 405)
        self.assertEqual(self.client.patch(f"/api/finance/payments/{posted.data['id']}/", {'amount': '30'}, format='json').status_code, 405)
        voided = self.client.post(f"/api/finance/payments/{posted.data['id']}/void/", {'reason': 'Duplicate entry'}, format='json')
        self.assertEqual(voided.status_code, 200)
        self.assertEqual(voided.data['status'], 'voided')
        invoice.refresh_from_db()
        self.assertEqual(invoice.paid, 0)
        self.assertEqual(Payment.objects.count(), 1)
