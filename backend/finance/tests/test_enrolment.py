from decimal import Decimal

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from core.models import Role, UserProfile
from finance.models import FeeStructure, Invoice, Payment
from parents.models import StudentParent
from school.models import SchoolClass, Student

URL = '/api/finance/enrolments/'


def make_user(username, role_name):
    user = User.objects.create_user(username=username, email=f'{username}@local', password='pwd-Strong-123')
    role, _ = Role.objects.get_or_create(name=role_name)
    UserProfile.objects.create(user=user, role=role)
    return user


def body(**overrides):
    data = {
        'student': {
            'name': 'Farai Chuma', 'gender': 'Male', 'date_of_birth': '2012-05-04', 'address': '12 Main St, Masvingo',
            'next_of_kin_details': {'name': 'Mrs Chuma', 'relationship': 'Mother', 'phone': '0771234567', 'email': 'chuma@example.com'},
        },
        'fee': {'academic_year': '2027', 'term': 'Term 1', 'currency': 'USD', 'invoice_amount': '300.00'},
        'payment': {'amount': '100.00', 'method': 'Cash', 'reference': 'R-55', 'date': '2026-12-08'},
    }
    data.update(overrides)
    return data


class EnrolStudentTests(TestCase):
    def setUp(self):
        self.form1 = SchoolClass.objects.create(name='Form 1A')
        self.accounts = make_user('clerk', 'Accounts')
        self.client = APIClient()
        self.client.force_authenticate(self.accounts)

    def post(self, data):
        return self.client.post(URL, data, format='json')

    def test_accounts_enrols_a_student_with_class_fee_and_first_payment(self):
        payload = body()
        payload['student']['school_class'] = self.form1.pk
        response = self.post(payload)
        self.assertEqual(response.status_code, 201, response.content)
        result = response.json()
        student = Student.objects.get(pk=result['student']['id'])
        self.assertEqual((student.school_class, student.status, str(student.date_of_birth)), (self.form1, 'Active', '2012-05-04'))
        self.assertTrue(student.user_id)
        self.assertEqual(result['portal_credentials']['username'], student.user.username)
        link = StudentParent.objects.get(student=student)
        self.assertEqual((link.parent.name, link.relationship), ('Mrs Chuma', 'Mother'))
        invoice = Invoice.objects.get(student=student)
        self.assertEqual((invoice.term, invoice.academic_year, invoice.amount, invoice.status), ('Term 1', '2027', Decimal('300.00'), 'partial'))
        self.assertEqual(invoice.paid, Decimal('100.00'))
        payment = Payment.objects.get(invoice=invoice)
        self.assertEqual((payment.method, payment.reference, payment.recorded_by), ('Cash', 'R-55', self.accounts))
        self.assertTrue(payment.receipt_no)
        self.assertEqual(result['payment']['term'], 'Term 1')
        self.assertEqual(result['payment']['academic_year'], '2027')

    def test_it_syncs_to_the_rest_of_the_system(self):
        payload = body()
        payload['student']['school_class'] = self.form1.pk
        student_id = self.post(payload).json()['student']['id']
        listed = self.client.get('/api/school/students/').json()
        rows = listed['results'] if isinstance(listed, dict) else listed
        self.assertIn(student_id, [row['id'] for row in rows])
        invoices = self.client.get('/api/finance/invoices/').json()
        invoices = invoices['results'] if isinstance(invoices, dict) else invoices
        self.assertEqual([i['academic_year'] for i in invoices if i['student'] == student_id], ['2027'])

    def test_a_new_class_can_be_created_in_the_same_step(self):
        payload = body(new_class={'name': 'Form 5 Sciences', 'capacity': 30})
        response = self.post(payload)
        self.assertEqual(response.status_code, 201, response.content)
        created = SchoolClass.objects.get(name='Form 5 Sciences')
        self.assertEqual(created.capacity, 30)
        self.assertEqual(Student.objects.get(pk=response.json()['student']['id']).school_class, created)

    def test_an_existing_class_name_is_refused_and_nothing_is_saved(self):
        response = self.post(body(new_class={'name': 'form 1a'}))
        self.assertEqual(response.status_code, 400)
        self.assertIn('new_class.name', response.json())
        self.assertEqual(Student.objects.count(), 0)

    def test_paying_more_than_the_invoice_saves_nothing(self):
        payload = body(new_class={'name': 'Form 6 Arts'})
        payload['payment']['amount'] = '999.00'
        response = self.post(payload)
        self.assertEqual(response.status_code, 400)
        self.assertEqual((Student.objects.count(), Invoice.objects.count(), Payment.objects.count()), (0, 0, 0))
        self.assertFalse(SchoolClass.objects.filter(name='Form 6 Arts').exists())

    def test_the_fee_comes_from_the_fee_structures_when_no_amount_is_given(self):
        FeeStructure.objects.create(name='Tuition', amount=Decimal('250.00'), term='Term 1', form='Form 1')
        FeeStructure.objects.create(name='Levy', amount=Decimal('50.00'), term='Term 1', form='All Forms')
        FeeStructure.objects.create(name='Form 2 tuition', amount=Decimal('400.00'), term='Term 1', form='Form 2')
        payload = body()
        payload['student']['school_class'] = self.form1.pk
        del payload['fee']['invoice_amount']
        payload.pop('payment')
        response = self.post(payload)
        self.assertEqual(response.status_code, 201, response.content)
        invoice = Invoice.objects.get()
        self.assertEqual((invoice.amount, invoice.status, invoice.paid), (Decimal('300.00'), 'unpaid', Decimal('0')))
        self.assertIsNone(response.json()['payment'])

    def test_no_fee_structure_and_no_amount_is_refused(self):
        payload = body()
        payload['student']['school_class'] = self.form1.pk
        del payload['fee']['invoice_amount']
        response = self.post(payload)
        self.assertEqual(response.status_code, 400)
        self.assertIn('fee.invoice_amount', response.json())
        self.assertEqual(Student.objects.count(), 0)

    def test_year_and_term_are_checked(self):
        payload = body()
        payload['student']['school_class'] = self.form1.pk
        payload['fee']['academic_year'] = '27'
        self.assertEqual(self.post(payload).status_code, 400)
        payload['fee'].update(academic_year='2027', term='Term 9')
        self.assertEqual(self.post(payload).status_code, 400)

    def test_next_of_kin_is_required(self):
        payload = body()
        payload['student']['school_class'] = self.form1.pk
        payload['student'].pop('next_of_kin_details')
        response = self.post(payload)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Student.objects.count(), 0)

    def test_only_accounts_and_admin_can_use_it(self):
        payload = body()
        payload['student']['school_class'] = self.form1.pk
        for username, role in (('teach', 'Teacher'), ('par', 'Parent'), ('stud', 'Student')):
            self.client.force_authenticate(make_user(username, role))
            self.assertEqual(self.post(payload).status_code, 403, role)
        self.client.force_authenticate(make_user('boss', 'Admin'))
        self.assertEqual(self.post(payload).status_code, 201)


class InvoiceYearDefaultTests(TestCase):
    def test_an_invoice_made_without_a_year_gets_the_year_of_its_date(self):
        clerk = make_user('clerk2', 'Accounts')
        student = Student.objects.create(name='Chipo Ndlovu', school_class=SchoolClass.objects.create(name='Form 3A'))
        client = APIClient()
        client.force_authenticate(clerk)
        response = client.post('/api/finance/invoices/', {
            'student': student.pk, 'term': 'Term 2', 'amount': '120.00', 'currency': 'USD', 'date': '2027-05-10',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()['academic_year'], '2027')
