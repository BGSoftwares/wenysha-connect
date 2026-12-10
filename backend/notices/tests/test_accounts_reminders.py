from decimal import Decimal

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from core.models import Role, UserProfile
from finance.models import Invoice
from notices.models import Notice
from school.models import SchoolClass, Student


def make_user(username, role_name):
    user = User.objects.create_user(username=username, email=f'{username}@local', password='pwd-Strong-123')
    role, _ = Role.objects.get_or_create(name=role_name)
    UserProfile.objects.create(user=user, role=role)
    return user


class AccountsFeeReminderTests(TestCase):
    def setUp(self):
        klass = SchoolClass.objects.create(name='Form 2B')
        self.child = Student.objects.create(name='Owing Child', school_class=klass)
        self.child.refresh_from_db()  # picks up the portal account created on save
        Invoice.objects.create(student=self.child, invoice_no='R1', term='Term 1', academic_year='2027', amount=Decimal('300'), currency='USD', date='2027-01-10')
        self.accounts = make_user('bursar', 'Accounts')
        self.client = APIClient()
        self.client.force_authenticate(self.accounts)

    def send(self, **extra):
        payload = {'title': 'Fee reminder', 'content': 'Please settle US$300.00.', 'priority': 'High',
                   'recipient_type': 'individual', 'recipient_student': self.child.pk}
        payload.update(extra)
        return self.client.post('/api/notices/notices/', payload, format='json')

    def test_a_reminder_to_one_learner_is_published_straight_away(self):
        response = self.send()
        self.assertEqual(response.status_code, 201, response.content)
        notice = Notice.objects.get()
        self.assertEqual(notice.status, 'approved')
        self.assertEqual(notice.approved_by, self.accounts)
        self.assertEqual(notice.recipient_student, self.child)

    def test_the_learner_sees_the_reminder_in_their_portal(self):
        self.assertEqual(self.send().status_code, 201)
        self.assertIsNotNone(self.child.user_id)
        self.client.force_authenticate(self.child.user)
        rows = self.client.get('/api/notices/notices/').json()
        rows = rows['results'] if isinstance(rows, dict) else rows
        self.assertEqual([row['title'] for row in rows], ['Fee reminder'])

    def test_broadcasts_from_accounts_still_wait_for_an_administrator(self):
        response = self.send(recipient_type='all_parents', recipient_student=None)
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(Notice.objects.get().status, 'pending')
