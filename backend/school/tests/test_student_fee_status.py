from decimal import Decimal

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from core.models import Role, UserProfile
from finance.models import Invoice
from parents.models import Parent, StudentParent
from school.models import SchoolClass, Student


def make_user(username, role_name):
    user = User.objects.create_user(username=username, email=f'{username}@local', password='pwd-Strong-123')
    role, _ = Role.objects.get_or_create(name=role_name)
    UserProfile.objects.create(user=user, role=role)
    return user


class StudentFeeStatusTests(TestCase):
    def setUp(self):
        klass = SchoolClass.objects.create(name='Form 1A')
        self.owing = Student.objects.create(name='Owing Child', school_class=klass)
        self.clear = Student.objects.create(name='Clear Child', school_class=klass)
        self.new = Student.objects.create(name='New Child', school_class=klass)
        Invoice.objects.create(student=self.owing, invoice_no='A1', term='Term 1', academic_year='2027', amount=Decimal('300'), paid=Decimal('100'), currency='USD', date='2027-01-10')
        Invoice.objects.create(student=self.owing, invoice_no='A2', term='Term 1', academic_year='2027', amount=Decimal('50'), paid=Decimal('50'), currency='ZWG', date='2027-01-10')
        Invoice.objects.create(student=self.clear, invoice_no='A3', term='Term 1', academic_year='2027', amount=Decimal('300'), paid=Decimal('300'), currency='USD', date='2027-01-10')
        self.client = APIClient()

    def fees(self, user):
        self.client.force_authenticate(user)
        response = self.client.get('/api/school/students/')
        self.assertEqual(response.status_code, 200)
        rows = response.json()
        rows = rows['results'] if isinstance(rows, dict) else rows
        return {row['name']: row['fees'] for row in rows}

    def test_office_sees_owing_cleared_and_unbilled(self):
        for role in ('Admin', 'Accounts'):
            fees = self.fees(make_user(f'office-{role}', role))
            self.assertEqual(fees['Owing Child']['status'], 'owing')
            self.assertEqual(
                {item['currency']: item['balance'] for item in fees['Owing Child']['balances']},
                {'USD': '200.00', 'ZWG': '0.00'},
            )
            self.assertEqual(fees['Clear Child']['status'], 'cleared')
            self.assertEqual(fees['New Child'], {'status': 'unbilled', 'balances': []})

    def test_a_payment_shows_on_the_student_straight_away(self):
        from finance.models import Payment
        office = make_user('clerk', 'Accounts')
        invoice = Invoice.objects.create(student=self.new, invoice_no='B1', term='Term 1', academic_year='2027', amount=Decimal('100'), currency='USD', date='2027-01-10')
        self.assertEqual(self.fees(office)['New Child']['status'], 'owing')
        response = self.client.post('/api/finance/payments/', {'invoice': invoice.pk, 'amount': '100.00', 'method': 'Cash', 'date': '2027-02-01'}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(Payment.objects.count(), 1)
        self.assertEqual(self.fees(office)['New Child']['status'], 'cleared')

    def test_the_learner_and_the_parent_see_their_own_standing(self):
        learner = make_user('learner', 'Student')
        self.owing.user = learner
        self.owing.save()
        self.assertEqual(self.fees(learner)['Owing Child']['status'], 'owing')
        parent_user = make_user('mum', 'Parent')
        parent = Parent.objects.create(user=parent_user, name='Mum')
        StudentParent.objects.create(student=self.clear, parent=parent)
        self.assertEqual(self.fees(parent_user), {'Clear Child': {'status': 'cleared', 'balances': [{'currency': 'USD', 'billed': '300.00', 'paid': '300.00', 'balance': '0.00'}]}})

    def test_teachers_do_not_see_fee_standing(self):
        teacher = make_user('teach', 'Teacher')
        self.client.force_authenticate(teacher)
        klass = SchoolClass.objects.get(name='Form 1A')
        from school.models import Teacher
        klass.class_teacher = Teacher.objects.create(user=teacher, name='T', department='Science')
        klass.save()
        rows = self.client.get('/api/school/students/').json()
        rows = rows['results'] if isinstance(rows, dict) else rows
        self.assertTrue(rows)
        self.assertTrue(all(row['fees'] is None for row in rows))
