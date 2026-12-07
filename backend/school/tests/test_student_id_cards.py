import shutil
import tempfile
from io import BytesIO

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from core.models import Role, UserProfile
from parents.models import Parent, StudentParent
from school.models import SchoolClass, Student, StudentIdCard, StudentIdCardLog, Teacher

JPEG = b'\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00' + b'\x00' * 64 + b'\xff\xd9'
MEDIA = tempfile.mkdtemp(prefix='idcard-tests-')


def make_user(username, role_name, **extra):
    user = User.objects.create_user(username, f'{username}@example.com', 'pass-12345', **extra)
    role, _ = Role.objects.get_or_create(name=role_name)
    UserProfile.objects.update_or_create(user=user, defaults={'role': role, 'full_name': username.title()})
    return user


def photo(name='me.jpg', content=JPEG):
    return SimpleUploadedFile(name, content, content_type='image/jpeg')


@override_settings(MEDIA_ROOT=MEDIA)
class StudentIdCardTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        self.admin = make_user('admin1', 'Admin', is_staff=True)
        self.class_teacher_user = make_user('classteacher', 'Teacher')
        self.other_teacher_user = make_user('otherteacher', 'Teacher')
        self.class_teacher = Teacher.objects.create(user=self.class_teacher_user, name='Class Teacher')
        self.other_teacher = Teacher.objects.create(user=self.other_teacher_user, name='Other Teacher')
        self.form1 = SchoolClass.objects.create(name='Form 1A', class_teacher=self.class_teacher)
        self.form2 = SchoolClass.objects.create(name='Form 2A', class_teacher=self.other_teacher)
        self.learner = Student.objects.create(name='Tendai Moyo', school_class=self.form1)
        self.stranger = Student.objects.create(name='Rudo Dube', school_class=self.form2)
        self.student_user = make_user('learner1', 'Student')
        self.client = APIClient()

    def as_user(self, user):
        self.client.force_authenticate(user)
        return self.client

    def url(self, student, tail=''):
        return f'/api/school/id-cards/{student.pk}/{tail}'

    # --- who can see what ---
    def test_class_teacher_only_sees_their_own_class(self):
        rows = self.as_user(self.class_teacher_user).get('/api/school/id-cards/').json()
        self.assertEqual([row['name'] for row in rows], ['Tendai Moyo'])
        self.assertFalse(rows[0]['has_photo'])
        self.assertEqual(rows[0]['status'], 'pending')

    def test_admin_sees_every_class(self):
        rows = self.as_user(self.admin).get('/api/school/id-cards/').json()
        self.assertEqual({row['name'] for row in rows}, {'Tendai Moyo', 'Rudo Dube'})

    def test_a_user_with_no_portal_role_cannot_use_id_cards(self):
        nobody = User.objects.create_user('nobody', 'n@example.com', 'pass-12345')
        self.assertEqual(self.as_user(nobody).get('/api/school/id-cards/').status_code, 403)

    def test_a_learner_sees_only_their_own_card_read_only(self):
        self.learner.user = self.student_user
        self.learner.save()
        rows = self.as_user(self.student_user).get('/api/school/id-cards/').json()
        self.assertEqual([row['name'] for row in rows], ['Tendai Moyo'])
        self.assertTrue(rows[0]['has_account'])
        self.assertEqual(rows[0]['account_username'], 'learner1')
        self.assertEqual(self.client.post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart').status_code, 403)
        self.assertEqual(self.client.post(self.url(self.learner, 'issue/')).status_code, 403)
        self.assertEqual(self.client.delete(self.url(self.learner, 'photo/')).status_code, 403)
        self.assertEqual(self.client.get(self.url(self.stranger, 'photo/')).status_code, 404)
        self.assertEqual(self.client.get('/api/school/id-cards/logs/').status_code, 403)

    def test_a_parent_sees_only_their_linked_children(self):
        parent_user = make_user('parent1', 'Parent')
        parent = Parent.objects.create(user=parent_user, name='Mrs Moyo')
        StudentParent.objects.create(student=self.learner, parent=parent, relationship='Mother')
        rows = self.as_user(parent_user).get('/api/school/id-cards/').json()
        self.assertEqual([row['name'] for row in rows], ['Tendai Moyo'])
        self.assertEqual(rows[0]['guardians'], ['Mrs Moyo'])
        self.assertFalse(rows[0]['has_account'])
        self.assertEqual(self.client.post(self.url(self.learner, 'issue/')).status_code, 403)
        self.assertEqual(self.client.get(self.url(self.stranger, 'photo/')).status_code, 404)

    def test_learner_and_parent_can_download_their_own_photo(self):
        self.as_user(self.class_teacher_user).post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart')
        self.learner.user = self.student_user
        self.learner.save()
        parent_user = make_user('parent2', 'Parent')
        StudentParent.objects.create(student=self.learner, parent=Parent.objects.create(user=parent_user, name='P'))
        for user in (self.student_user, parent_user):
            response = self.as_user(user).get(self.url(self.learner, 'photo/'))
            self.assertEqual(response.status_code, 200)
            self.assertEqual(b''.join(response.streaming_content), JPEG)

    # --- photo ---
    def test_class_teacher_can_add_a_photo_and_it_is_logged(self):
        response = self.as_user(self.class_teacher_user).post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.json()['has_photo'])
        log = StudentIdCardLog.objects.get()
        self.assertEqual((log.action, log.student_number, log.actor_name), ('photo_added', self.learner.student_id, 'Classteacher'))

    def test_replacing_a_photo_is_logged_as_a_change_and_removes_the_old_file(self):
        client = self.as_user(self.class_teacher_user)
        client.post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart')
        old_name = StudentIdCard.objects.get().photo.name
        client.post(self.url(self.learner, 'photo/'), {'photo': photo('new.jpg')}, format='multipart')
        card = StudentIdCard.objects.get()
        self.assertNotEqual(card.photo.name, old_name)
        self.assertEqual(list(StudentIdCardLog.objects.values_list('action', flat=True).order_by('id')), ['photo_added', 'photo_changed'])

    def test_another_classes_teacher_cannot_touch_the_photo(self):
        client = self.as_user(self.other_teacher_user)
        self.assertEqual(client.post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart').status_code, 404)

    def test_a_file_that_is_not_an_image_is_refused(self):
        fake = SimpleUploadedFile('me.jpg', b'<html><script>alert(1)</script></html>', content_type='image/jpeg')
        response = self.as_user(self.class_teacher_user).post(self.url(self.learner, 'photo/'), {'photo': fake}, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(StudentIdCard.objects.filter(photo__gt='').exists())

    def test_oversized_photos_are_refused(self):
        big = SimpleUploadedFile('big.jpg', JPEG + b'0' * (3 * 1024 * 1024), content_type='image/jpeg')
        self.assertEqual(self.as_user(self.class_teacher_user).post(self.url(self.learner, 'photo/'), {'photo': big}, format='multipart').status_code, 400)

    def test_photo_is_only_served_to_people_linked_to_the_learner(self):
        self.as_user(self.class_teacher_user).post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart')
        ok = self.as_user(self.class_teacher_user).get(self.url(self.learner, 'photo/'))
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(b''.join(ok.streaming_content), JPEG)
        self.assertIn('private', ok['Cache-Control'])
        self.assertEqual(self.as_user(self.other_teacher_user).get(self.url(self.learner, 'photo/')).status_code, 404)
        self.assertEqual(self.as_user(self.student_user).get(self.url(self.learner, 'photo/')).status_code, 404)  # not linked
        self.client.force_authenticate(None)
        self.assertIn(self.client.get(self.url(self.learner, 'photo/')).status_code, (401, 403))

    def test_removing_a_photo_deletes_the_file_and_is_logged(self):
        client = self.as_user(self.class_teacher_user)
        client.post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart')
        self.assertEqual(client.delete(self.url(self.learner, 'photo/')).status_code, 200)
        self.assertFalse(StudentIdCard.objects.get().photo)
        self.assertEqual(StudentIdCardLog.objects.order_by('-id').first().action, 'photo_removed')

    # --- issue / withdraw ---
    def test_a_card_cannot_be_issued_without_a_photo(self):
        response = self.as_user(self.class_teacher_user).post(self.url(self.learner, 'issue/'), {}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_issue_then_reissue_needs_a_reason_and_counts(self):
        client = self.as_user(self.class_teacher_user)
        client.post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart')
        first = client.post(self.url(self.learner, 'issue/'), {}, format='json').json()
        self.assertEqual((first['status'], first['reissue_count']), ('issued', 0))
        self.assertEqual(client.post(self.url(self.learner, 'issue/'), {}, format='json').status_code, 400)
        second = client.post(self.url(self.learner, 'issue/'), {'reason': 'Card was damaged'}, format='json').json()
        self.assertEqual(second['reissue_count'], 1)
        actions = list(StudentIdCardLog.objects.order_by('id').values_list('action', flat=True))
        self.assertEqual(actions, ['photo_added', 'issued', 'reissued'])

    def test_only_an_admin_can_withdraw_a_card_and_must_give_a_reason(self):
        teacher = self.as_user(self.class_teacher_user)
        teacher.post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart')
        teacher.post(self.url(self.learner, 'issue/'), {}, format='json')
        self.assertEqual(teacher.post(self.url(self.learner, 'revoke/'), {'reason': 'lost'}, format='json').status_code, 403)
        admin = self.as_user(self.admin)
        self.assertEqual(admin.post(self.url(self.learner, 'revoke/'), {}, format='json').status_code, 400)
        done = admin.post(self.url(self.learner, 'revoke/'), {'reason': 'Lost on the bus'}, format='json')
        self.assertEqual(done.json()['status'], 'revoked')
        self.assertEqual(StudentIdCardLog.objects.order_by('-id').first().detail, 'Lost on the bus')

    # --- logs ---
    def test_only_admins_read_the_log_and_it_can_be_searched(self):
        teacher = self.as_user(self.class_teacher_user)
        teacher.post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart')
        self.assertEqual(teacher.get('/api/school/id-cards/logs/').status_code, 403)
        admin = self.as_user(self.admin)
        data = admin.get('/api/school/id-cards/logs/').json()
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['results'][0]['student_name'], 'Tendai Moyo')
        self.assertEqual(admin.get('/api/school/id-cards/logs/?search=nobody').json()['count'], 0)
        self.assertEqual(admin.get('/api/school/id-cards/logs/?action=issued').json()['count'], 0)

    def test_the_log_survives_deleting_the_learner(self):
        self.as_user(self.class_teacher_user).post(self.url(self.learner, 'photo/'), {'photo': photo()}, format='multipart')
        number = self.learner.student_id
        self.learner.delete()
        entry = StudentIdCardLog.objects.get()
        self.assertEqual((entry.student_number, entry.student_name, entry.student_id), (number, 'Tendai Moyo', None))
