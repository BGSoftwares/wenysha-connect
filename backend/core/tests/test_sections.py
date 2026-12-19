from datetime import date

from django.apps import apps
from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from core.models import Role, UserProfile
from core.sections import DEFERRED, EXEMPT, SCOPE_PATHS, SPECIAL
from parents.models import Parent, StudentParent
from school.models import SchoolClass, Student

PASSWORD = 'Str0ng!Passw0rd#1'


def make_user(username, role_name, **flags):
    role, _ = Role.objects.get_or_create(name=role_name)
    user = User.objects.create_user(username=username, email=f'{username}@example.com', password=PASSWORD)
    UserProfile.objects.create(user=user, role=role, full_name=username.title(), **flags)
    return user


class SectionTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.form1 = SchoolClass.objects.create(name='Form 1A')
        self.grade5 = SchoolClass.objects.create(name='Junior Test Class', section='primary')
        self.senior = Student.objects.create(name='Senior Sam', school_class=self.form1)
        self.junior_user = make_user('junior', 'Student')
        self.junior = Student.objects.create(name='Junior Jo', school_class=self.grade5, user=self.junior_user)
        self.admin = make_user('boss', 'Admin')
        self.admin.is_staff = True
        self.admin.save()
        self.both = make_user('floater', 'Class Teacher', primary_access=True)
        self.primary_only = make_user('mrsprimary', 'Class Teacher', secondary_access=False, primary_access=True)
        self.secondary_only = make_user('mrsecondary', 'Class Teacher')

    def api(self, username, section=None):
        client = APIClient()
        body = {'email': username, 'password': PASSWORD}
        if section:
            body['section'] = section
        response = client.post('/api/auth/login/', body, format='json')
        return client, response

    def authed(self, username, section=None):
        client, response = self.api(username, section)
        self.assertEqual(response.status_code, 200, response.data)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        return client

    @staticmethod
    def names(response):
        rows = response.data['results'] if isinstance(response.data, dict) and 'results' in response.data else response.data
        return sorted(row['name'] for row in rows)


class SignInSectionTests(SectionTestCase):
    def test_sign_in_records_the_chosen_section(self):
        _, response = self.api('floater', 'primary')
        self.assertEqual(response.data['user']['section'], 'primary')
        self.assertEqual(sorted(response.data['user']['sections']), ['primary', 'secondary'])

    def test_no_choice_opens_secondary_for_existing_accounts(self):
        _, response = self.api('mrsecondary')
        self.assertEqual(response.data['user']['section'], 'secondary')

    def test_account_cannot_enter_a_section_it_does_not_belong_to(self):
        _, response = self.api('mrsecondary', 'primary')
        self.assertEqual(response.status_code, 403)
        self.assertIn('Primary School', response.data['detail'])
        _, response = self.api('mrsprimary', 'secondary')
        self.assertEqual(response.status_code, 403)

    def test_primary_only_account_opens_primary_without_choosing(self):
        _, response = self.api('mrsprimary')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['section'], 'primary')

    def test_administrators_may_use_both(self):
        for section in ('secondary', 'primary'):
            _, response = self.api('boss', section)
            self.assertEqual(response.data['user']['section'], section)

    def test_switch_school_reissues_tokens_for_people_in_both(self):
        client = self.authed('floater', 'secondary')
        switched = client.post('/api/auth/switch-section/', {'section': 'primary'}, format='json')
        self.assertEqual(switched.status_code, 200)
        self.assertEqual(switched.data['user']['section'], 'primary')
        admin = self.authed('boss', 'secondary')
        switched = admin.post('/api/auth/switch-section/', {'section': 'primary'}, format='json')
        admin.credentials(HTTP_AUTHORIZATION=f"Bearer {switched.data['access']}")
        self.assertEqual(self.names(admin.get('/api/school/students/')), ['Junior Jo'])

    def test_switch_school_refuses_a_section_the_account_lacks(self):
        client = self.authed('mrsecondary')
        self.assertEqual(client.post('/api/auth/switch-section/', {'section': 'primary'}, format='json').status_code, 403)
        self.assertEqual(client.post('/api/auth/switch-section/', {'section': 'nonsense'}, format='json').status_code, 400)


class SectionIsolationTests(SectionTestCase):
    def test_each_section_sees_only_its_own_learners_and_classes(self):
        secondary = self.authed('boss', 'secondary')
        primary = self.authed('boss', 'primary')
        self.assertEqual(self.names(secondary.get('/api/school/students/')), ['Senior Sam'])
        self.assertEqual(self.names(primary.get('/api/school/students/')), ['Junior Jo'])
        self.assertEqual(self.names(secondary.get('/api/school/classes/')), ['Form 1A'])
        primary_names = self.names(primary.get('/api/school/classes/'))
        self.assertIn('Junior Test Class', primary_names)
        self.assertNotIn('Form 1A', primary_names)

    def test_guessing_an_id_from_the_other_section_finds_nothing(self):
        primary = self.authed('boss', 'primary')
        self.assertEqual(primary.get(f'/api/school/students/{self.senior.pk}/').status_code, 404)
        secondary = self.authed('boss', 'secondary')
        self.assertEqual(secondary.get(f'/api/school/students/{self.junior.pk}/').status_code, 404)
        self.assertEqual(secondary.patch(f'/api/school/students/{self.junior.pk}/', {'name': 'Hacked'}, format='json').status_code, 404)
        self.junior.refresh_from_db()
        self.assertEqual(self.junior.name, 'Junior Jo')

    def test_a_token_from_a_section_the_account_lost_sees_nothing(self):
        client = self.authed('floater', 'primary')
        UserProfile.objects.filter(user=self.both).update(primary_access=False)
        cache.clear()
        response = client.get('/api/school/students/')
        self.assertNotIn('Junior Jo', str(response.data))

    def test_teachers_are_listed_in_their_own_sections(self):
        from school.models import Teacher
        Teacher.objects.create(user=self.primary_only, name='Mrs Primary')
        Teacher.objects.create(user=self.secondary_only, name='Mr Secondary')
        primary = self.authed('boss', 'primary')
        secondary = self.authed('boss', 'secondary')
        self.assertEqual(self.names(primary.get('/api/school/teachers/')), ['Mrs Primary'])
        self.assertEqual(self.names(secondary.get('/api/school/teachers/')), ['Mr Secondary'])

    def test_parents_are_listed_where_their_children_are(self):
        sam_parent = Parent.objects.create(name='Parent Of Sam')
        jo_parent = Parent.objects.create(name='Parent Of Jo')
        StudentParent.objects.create(student=self.senior, parent=sam_parent)
        StudentParent.objects.create(student=self.junior, parent=jo_parent)
        self.assertEqual(self.names(self.authed('boss', 'primary').get('/api/parents/parents/')), ['Parent Of Jo'])
        self.assertEqual(self.names(self.authed('boss', 'secondary').get('/api/parents/parents/')), ['Parent Of Sam'])

    def test_invoices_are_registered_for_scoping(self):
        self.assertIn('finance.Invoice', SCOPE_PATHS)


class SectionWriteTests(SectionTestCase):
    def test_new_classes_belong_to_the_section_being_worked_in(self):
        primary = self.authed('boss', 'primary')
        response = primary.post('/api/school/classes/', {'name': 'Grade 8 Test', 'capacity': 40}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['section'], 'primary')
        self.assertEqual(SchoolClass.objects.get(name='Grade 8 Test').section, 'primary')

    def test_a_learner_cannot_be_put_in_a_class_of_the_other_section(self):
        primary = self.authed('boss', 'primary')
        response = primary.post('/api/school/students/', {'name': 'Wrong Place', 'school_class': self.form1.pk}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('school_class', response.data)

    def test_learner_and_parent_logins_follow_their_classes(self):
        self.junior.refresh_from_db()
        profile = self.junior.user.profile
        self.assertTrue(profile.primary_access)
        self.assertFalse(profile.secondary_access)
        parent_user = make_user('parentone', 'Parent')
        parent = Parent.objects.create(user=parent_user, name='Parent One')
        StudentParent.objects.create(student=self.senior, parent=parent)
        StudentParent.objects.create(student=self.junior, parent=parent)
        parent_user.profile.refresh_from_db()
        self.assertTrue(parent_user.profile.primary_access and parent_user.profile.secondary_access)


class ScopeCoverageTests(TestCase):
    """Fails when someone adds a model that points at a learner or class without deciding how its section is handled."""

    def test_every_learner_or_class_model_is_scoped_or_deliberately_exempt(self):
        targets = {'school.Student', 'school.SchoolClass'}
        unhandled = []
        for model in apps.get_models():
            if model._meta.label in SCOPE_PATHS or model._meta.label in SPECIAL or model._meta.label in EXEMPT or model._meta.label in DEFERRED:
                continue
            for field in model._meta.get_fields():
                if field.is_relation and field.concrete and field.related_model is not None and field.related_model._meta.label in targets:
                    unhandled.append(f'{model._meta.label}.{field.name}')
        # Models reached only through a scoped parent are fine; list anything else for a decision.
        self.assertEqual(unhandled, [], f'Decide the school section for: {unhandled}')

    def test_every_scope_path_is_valid(self):
        for label, path in SCOPE_PATHS.items():
            model = apps.get_model(label)
            model.objects.filter(**{path: 'primary'}).query  # raises FieldError on a bad path


class PrimaryModuleTests(SectionTestCase):
    def test_primary_classes_are_provided(self):
        names = set(SchoolClass.objects.filter(section='primary').values_list('name', flat=True))
        self.assertTrue({'ECD A', 'ECD B', 'Grade 1', 'Grade 7'} <= names)

    def test_notices_stay_in_the_school_that_sent_them(self):
        primary = self.authed('boss', 'primary')
        secondary = self.authed('boss', 'secondary')
        body = {'title': 'Sports day', 'content': 'Friday', 'recipient_type': 'all_students'}
        response = primary.post('/api/notices/notices/', body, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        titles = lambda r: sorted(row['title'] for row in (r.data['results'] if isinstance(r.data, dict) else r.data))
        self.assertEqual(titles(primary.get('/api/notices/notices/')), ['Sports day'])
        self.assertEqual(titles(secondary.get('/api/notices/notices/')), [])

    def test_learning_materials_are_scoped(self):
        from content.models import LearningMaterial
        LearningMaterial.objects.create(title='Maths 7', subject_name='Maths', section='primary')
        LearningMaterial.objects.create(title='Maths F4', subject_name='Maths')
        primary = self.authed('boss', 'primary')
        rows = primary.get('/api/content/materials/').data
        rows = rows['results'] if isinstance(rows, dict) else rows
        self.assertEqual(sorted(r['title'] for r in rows), ['Maths 7'])


class PrimaryFinanceTests(SectionTestCase):
    def rows(self, response):
        return response.data['results'] if isinstance(response.data, dict) and 'results' in response.data else response.data

    def test_fee_structures_belong_to_the_school_that_created_them(self):
        primary = self.authed('boss', 'primary')
        secondary = self.authed('boss', 'secondary')
        body = {'name': 'Tuition', 'amount': '90.00', 'currency': 'USD', 'term': 'Term 1', 'form': 'Grade 3'}
        self.assertEqual(primary.post('/api/finance/fee-structures/', body, format='json').status_code, 201)
        self.assertEqual([r['form'] for r in self.rows(primary.get('/api/finance/fee-structures/'))], ['Grade 3'])
        self.assertEqual(self.rows(secondary.get('/api/finance/fee-structures/')), [])

    def test_standard_fee_uses_only_the_classes_own_school(self):
        from finance.models import FeeStructure
        from finance.views.enrolment import standard_fee
        FeeStructure.objects.create(name='Tuition', amount='100', term='Term 1', form='Form 1')
        FeeStructure.objects.create(name='Tuition', amount='60', term='Term 1', form='Grade 3', section='primary')
        FeeStructure.objects.create(name='Levy', amount='5', term='Term 1', form='All Forms')
        self.assertEqual(standard_fee('Grade 3', 'Term 1', 'USD', 'primary'), 60)
        self.assertEqual(standard_fee('Form 1A', 'Term 1', 'USD', 'secondary'), 105)
        # Secondary's own fees never include Primary's Grade 3 tuition (only the shared 'All Forms' levy applies).
        self.assertEqual(standard_fee('Grade 3', 'Term 1', 'USD', 'secondary'), 5)

    def test_expenses_and_the_income_summary_are_per_school(self):
        primary = self.authed('boss', 'primary')
        secondary = self.authed('boss', 'secondary')
        body = {'description': 'Chalk', 'amount': '12.50', 'currency': 'USD', 'category': 'supplies', 'date': '2026-03-02'}
        self.assertEqual(primary.post('/api/finance/expenses/', body, format='json').status_code, 201)
        self.assertEqual(len(self.rows(primary.get('/api/finance/expenses/'))), 1)
        self.assertEqual(len(self.rows(secondary.get('/api/finance/expenses/'))), 0)
        summary = secondary.get('/api/finance/expenses/summary/?year=2026')
        self.assertEqual(summary.data['totals'], {})

    def test_bank_deposits_are_per_school_and_cannot_be_assigned_across(self):
        from finance.models import BankDeposit, Invoice
        deposit = BankDeposit.objects.create(
            bank_txn_id='T1', amount='10.00', currency='USD', value_date=date(2026, 3, 2), section='primary',
        )
        invoice = Invoice.objects.create(student=self.senior, term='Term 1', amount='50.00', currency='USD', date=date(2026, 1, 10))
        primary = self.authed('boss', 'primary')
        secondary = self.authed('boss', 'secondary')
        self.assertEqual(len(self.rows(primary.get('/api/finance/bank-deposits/'))), 1)
        self.assertEqual(len(self.rows(secondary.get('/api/finance/bank-deposits/'))), 0)
        response = secondary.post(f'/api/finance/bank-deposits/{deposit.pk}/assign/', {'invoice': invoice.pk}, format='json')
        self.assertEqual(response.status_code, 400)
        deposit.refresh_from_db()
        self.assertIsNone(deposit.payment_id)


class PrimaryResultsTests(SectionTestCase):
    def test_exams_belong_to_the_school_that_set_them(self):
        primary = self.authed('boss', 'primary')
        secondary = self.authed('boss', 'secondary')
        body = {'name': 'Term 1 Test', 'term': 'Term 1', 'year': '2026', 'start_date': '2026-03-01',
                'end_date': '2026-03-05', 'status': 'scheduled', 'report_type': 'fortnightly_tests',
                'classes': [self.grade5.pk], 'subjects': []}
        response = primary.post('/api/exams/exams/', body, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        rows = lambda r: r.data['results'] if isinstance(r.data, dict) and 'results' in r.data else r.data
        self.assertEqual(len(rows(primary.get('/api/exams/exams/'))), 1)
        self.assertEqual(len(rows(secondary.get('/api/exams/exams/'))), 0)

    def test_an_exam_cannot_include_the_other_schools_classes(self):
        primary = self.authed('boss', 'primary')
        body = {'name': 'Mixed', 'term': 'Term 1', 'year': '2026', 'start_date': '2026-03-01',
                'end_date': '2026-03-05', 'status': 'scheduled', 'report_type': 'fortnightly_tests',
                'classes': [self.form1.pk], 'subjects': []}
        response = primary.post('/api/exams/exams/', body, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('classes', response.data)


class OtherPaymentTests(SectionTestCase):
    def body(self, student, **extra):
        data = {'student': student.pk, 'category': 'uniform', 'item': 'Blazer', 'amount': '25.00',
                'currency': 'USD', 'method': 'Cash', 'reference': '', 'date': '2026-03-02'}
        data.update(extra)
        return data

    def test_uniform_sale_is_a_paid_invoice_with_a_full_receipt(self):
        client = self.authed('boss', 'secondary')
        response = client.post('/api/finance/other-payments/', self.body(self.senior), format='json')
        self.assertEqual(response.status_code, 201, response.data)
        data = response.data
        self.assertEqual(data['class_name'], 'Form 1A')
        self.assertEqual(data['reason'], 'School uniform - Blazer')
        self.assertEqual(data['kind'], 'other')
        self.assertEqual(data['recorded_by_name'], 'Boss')
        self.assertTrue(data['receipt_no'])
        from finance.models import Invoice
        invoice = Invoice.objects.get(pk=data['invoice'])
        self.assertEqual((invoice.status, str(invoice.paid)), ('paid', '25.00'))

    def test_it_appears_in_the_learners_history_and_nowhere_else(self):
        client = self.authed('boss', 'secondary')
        client.post('/api/finance/other-payments/', self.body(self.senior), format='json')
        rows = client.get(f'/api/finance/payments/?invoice__student={self.senior.pk}').data
        rows = rows['results'] if isinstance(rows, dict) else rows
        self.assertEqual([r['reason'] for r in rows], ['School uniform - Blazer'])

    def test_other_school_learner_is_refused(self):
        client = self.authed('boss', 'secondary')
        response = client.post('/api/finance/other-payments/', self.body(self.junior), format='json')
        self.assertEqual(response.status_code, 400)

    def test_teachers_cannot_record_payments(self):
        client = self.authed('mrsecondary')
        response = client.post('/api/finance/other-payments/', self.body(self.senior), format='json')
        self.assertEqual(response.status_code, 403)
