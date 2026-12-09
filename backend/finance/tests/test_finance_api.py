from django.test import TestCase
from django.contrib.auth.models import User
from decimal import Decimal
from rest_framework.test import APIClient
from school.models import SchoolClass, Student
from finance.models import BankDeposit, Invoice, OnlinePayment, Payment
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

    def test_recommendation_summary_groups_owing_and_credit_totals_by_currency(self):
        self.client.force_authenticate(user=self.user)
        owing_invoice = Invoice.objects.create(
            student=self.student, term='Term 1', amount=Decimal('200.00'), currency='USD', date=date.today(),
        )
        owing_payment = Payment.objects.create(
            invoice=owing_invoice, amount=Decimal('50.00'), method='Cash', date=date.today(), recorded_by=self.user,
        )

        credit_student = Student.objects.create(
            student_id='API002', name='Credit Student', school_class=self.student.school_class,
        )
        credit_invoice = Invoice.objects.create(
            student=credit_student, term='Term 1', amount=Decimal('100.00'), currency='USD', date=date.today(),
        )
        Payment.objects.create(
            invoice=credit_invoice, amount=Decimal('120.00'), method='Cash', date=date.today(), recorded_by=self.user,
        )

        zig_student = Student.objects.create(
            student_id='API003', name='ZiG Student', school_class=self.student.school_class,
        )
        zig_invoice = Invoice.objects.create(
            student=zig_student, term='Term 1', amount=Decimal('75.00'), currency='ZWG', date=date.today(),
        )
        settled_student = Student.objects.create(
            student_id='API004', name='Settled Student', school_class=self.student.school_class,
        )
        settled_invoice = Invoice.objects.create(
            student=settled_student, term='Term 1', amount=Decimal('50.00'), currency='USD', date=date.today(),
        )
        Payment.objects.create(
            invoice=settled_invoice, amount=Decimal('50.00'), method='Cash', date=date.today(), recorded_by=self.user,
        )
        BankDeposit.objects.create(
            bank_txn_id='SUMMARY-BANK-1', amount=Decimal('40.00'), currency='USD', value_date=date.today(),
        )
        OnlinePayment.objects.create(
            invoice=owing_invoice, provider='ecocash', status='pending', amount=Decimal('25.00'), currency='USD',
            client_reference='SUMMARY-ONLINE-1',
        )

        response = self.client.get('/api/finance/balances/recommendation-summary/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['owing_balances'], 2)
        self.assertEqual(response.data['credit_balances'], 1)
        self.assertEqual(response.data['by_currency'], [
            {
                'currency': 'USD', 'owing_count': 1, 'credit_count': 1,
                'owing_total': '150.00', 'credit_total': '20.00',
            },
            {
                'currency': 'ZWG', 'owing_count': 1, 'credit_count': 0,
                'owing_total': '75.00', 'credit_total': '0.00',
            },
        ])
        self.assertEqual(response.data['unmatched_deposits'], {
            'count': 1, 'by_currency': [{'currency': 'USD', 'count': 1, 'total': '40.00'}],
        })
        self.assertEqual(response.data['pending_online_payments'], {
            'count': 1, 'by_currency': [{'currency': 'USD', 'count': 1, 'total': '25.00'}],
        })

        payment_void = self.client.post(
            f'/api/finance/payments/{owing_payment.pk}/void/', {'reason': 'Duplicate cash receipt'}, format='json',
        )
        self.assertEqual(payment_void.status_code, 200)
        after_payment_void = self.client.get('/api/finance/balances/recommendation-summary/').data
        usd_totals = next(row for row in after_payment_void['by_currency'] if row['currency'] == 'USD')
        self.assertEqual(usd_totals['owing_total'], '200.00')

        invoice_void = self.client.post(
            f'/api/finance/invoices/{zig_invoice.pk}/void/', {'reason': 'Incorrect fee schedule'}, format='json',
        )
        self.assertEqual(invoice_void.status_code, 200)
        after_invoice_void = self.client.get('/api/finance/balances/recommendation-summary/').data
        self.assertEqual(after_invoice_void['owing_balances'], 1)
        self.assertEqual([row['currency'] for row in after_invoice_void['by_currency']], ['USD'])

    def test_recommendation_summary_requires_an_accounts_or_admin_role(self):
        student_role, _ = Role.objects.get_or_create(name='Student')
        learner = User.objects.create_user(username='summary-learner', password='pwd')
        UserProfile.objects.create(user=learner, role=student_role)
        client = APIClient()
        client.force_authenticate(user=learner)

        self.assertEqual(client.get('/api/finance/balances/recommendation-summary/').status_code, 403)

    def test_recommendation_summary_handles_one_thousand_student_balances(self):
        self.client.force_authenticate(user=self.user)
        Student.objects.bulk_create([
            Student(student_id=f'SUM{i:04d}', name=f'Summary Student {i}', school_class=self.student.school_class)
            for i in range(1000)
        ])
        students = Student.objects.filter(student_id__startswith='SUM')
        Invoice.objects.bulk_create([
            Invoice(
                invoice_no=f'SUM-INV-{i:04d}', student=student, term='Term 1', amount=Decimal('10.00'),
                currency='USD', date=date.today(),
            )
            for i, student in enumerate(students.iterator())
        ])

        response = self.client.get('/api/finance/balances/recommendation-summary/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['owing_balances'], 1000)
        self.assertEqual(response.data['by_currency'][0]['owing_total'], '10000.00')
        self.assertEqual(len(response.data['by_currency']), 1)
