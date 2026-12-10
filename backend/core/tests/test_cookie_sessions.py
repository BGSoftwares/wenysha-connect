import json
import time
from unittest import mock

from django.conf import settings
from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from core.models import Role, UserProfile


PASSWORD = 'Correct-horse-battery-9'
REFRESH_COOKIE = 'ablegod_refresh'


class CookieSessionTests(TestCase):
    def setUp(self):
        cache.clear()
        role, _ = Role.objects.get_or_create(name='Student')
        self.user = User.objects.create_user(
            username='cookie-user', email='cookie@example.com', password=PASSWORD,
        )
        UserProfile.objects.create(user=self.user, role=role, full_name='Cookie User')
        self.client = APIClient(enforce_csrf_checks=True)

    def csrf_token(self):
        response = self.client.get('/api/auth/csrf/')
        self.assertEqual(response.status_code, 200)
        self.assertIn('csrftoken', response.cookies)
        return response.json()['csrfToken']

    def cookie_login(self):
        csrf = self.csrf_token()
        response = self.client.post(
            '/api/auth/login/', {'email': 'cookie-user', 'password': PASSWORD}, format='json',
            HTTP_X_SESSION_MODE='cookie', HTTP_X_CSRFTOKEN=csrf,
        )
        self.assertEqual(response.status_code, 200)
        return response

    def test_browser_login_sets_httponly_cookie_and_omits_refresh_from_json(self):
        response = self.cookie_login()

        self.assertTrue(response.data['access'])
        self.assertNotIn('refresh', response.data)
        self.assertEqual(response['X-Refresh-Cookie-Mode'], 'enabled')
        cookie = response.cookies[REFRESH_COOKIE]
        self.assertTrue(cookie['httponly'])
        self.assertEqual(cookie['path'], '/api/auth/')
        self.assertEqual(cookie['samesite'], 'Lax')
        self.assertEqual(bool(cookie['secure']), settings.AUTH_REFRESH_COOKIE_SECURE)

    def test_legacy_api_login_keeps_the_json_token_pair(self):
        response = self.client.post(
            '/api/auth/login/', {'email': 'cookie-user', 'password': PASSWORD}, format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['access'])
        self.assertTrue(response.data['refresh'])
        self.assertNotIn(REFRESH_COOKIE, response.cookies)

    def test_cookie_refresh_rotates_and_rejects_the_old_token(self):
        self.cookie_login()
        original = self.client.cookies[REFRESH_COOKIE].value
        csrf = self.csrf_token()
        response = self.client.post(
            '/api/auth/token/refresh/', {}, format='json',
            HTTP_X_SESSION_MODE='cookie', HTTP_X_CSRFTOKEN=csrf,
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['access'])
        self.assertNotIn('refresh', response.data)
        self.assertEqual(response['X-Refresh-Cookie-Mode'], 'enabled')
        rotated = response.cookies[REFRESH_COOKIE].value
        self.assertNotEqual(rotated, original)
        old_token = self.client.post('/api/auth/token/refresh/', {'refresh': original}, format='json')
        self.assertEqual(old_token.status_code, 401)

    def test_logout_blacklists_and_clears_the_refresh_cookie(self):
        self.cookie_login()
        token = self.client.cookies[REFRESH_COOKIE].value
        csrf = self.csrf_token()
        response = self.client.post(
            '/api/auth/logout/', {}, format='json',
            HTTP_X_SESSION_MODE='cookie', HTTP_X_CSRFTOKEN=csrf,
        )

        self.assertEqual(response.status_code, 204)
        self.assertEqual(response['X-Refresh-Cookie-Mode'], 'enabled')
        cleared = response.cookies[REFRESH_COOKIE]
        self.assertEqual(int(cleared['max-age']), 0)
        self.assertEqual(cleared['path'], '/api/auth/')
        self.assertTrue(cleared['httponly'])
        rejected = self.client.post('/api/auth/token/refresh/', {'refresh': token}, format='json')
        self.assertEqual(rejected.status_code, 401)

    def test_cookie_mutations_require_csrf_and_bootstrapped_token_is_accepted(self):
        missing = self.client.post(
            '/api/auth/login/', {'email': 'cookie-user', 'password': PASSWORD}, format='json',
            HTTP_X_SESSION_MODE='cookie',
        )
        self.assertEqual(missing.status_code, 403)
        self.assertIn('CSRF', str(missing.data).upper())

        accepted = self.cookie_login()
        self.assertEqual(accepted.status_code, 200)

    def test_expired_refresh_cookie_is_rejected(self):
        token = RefreshToken.for_user(self.user)
        token['exp'] = int(time.time()) - 60
        self.client.cookies[REFRESH_COOKIE] = str(token)
        csrf = self.csrf_token()

        response = self.client.post(
            '/api/auth/token/refresh/', {}, format='json',
            HTTP_X_SESSION_MODE='cookie', HTTP_X_CSRFTOKEN=csrf,
        )
        self.assertEqual(response.status_code, 401)

    def test_password_change_keeps_the_current_cookie_session(self):
        login = self.cookie_login()
        old_refresh = self.client.cookies[REFRESH_COOKIE].value
        csrf = self.csrf_token()
        response = self.client.post(
            '/api/auth/change-password/', {
                'current_password': PASSWORD,
                'new_password': 'Another-strong-pass-2026',
                'confirm_password': 'Another-strong-pass-2026',
            }, format='json', HTTP_AUTHORIZATION=f"Bearer {login.data['access']}",
            HTTP_X_SESSION_MODE='cookie', HTTP_X_CSRFTOKEN=csrf,
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn('refresh', response.data)
        self.assertTrue(response.data['access'])
        self.assertEqual(response['X-Refresh-Cookie-Mode'], 'enabled')
        self.assertNotEqual(response.cookies[REFRESH_COOKIE].value, old_refresh)
        self.assertEqual(self.client.post('/api/auth/token/refresh/', {'refresh': old_refresh}, format='json').status_code, 401)


class CSPReportTests(TestCase):
    def test_report_is_bounded_and_logs_paths_without_query_strings(self):
        report = {
            'csp-report': {
                'effective-directive': 'img-src',
                'blocked-uri': 'https://blocked.example/photo?token=secret',
                'document-uri': 'https://school.example/students/4?private=secret',
            },
        }
        with mock.patch('core.csp.logger.warning') as warning:
            response = self.client.post(
                '/api/security/csp-report/', data=json.dumps(report), content_type='application/csp-report',
            )

        self.assertEqual(response.status_code, 204)
        log_payload = warning.call_args.args[1]
        self.assertIn('/photo', log_payload)
        self.assertIn('/students/4', log_payload)
        self.assertNotIn('secret', log_payload)

    def test_oversized_report_is_rejected_before_parsing(self):
        response = self.client.post(
            '/api/security/csp-report/', data=' ' * (16 * 1024 + 1), content_type='application/csp-report',
        )
        self.assertEqual(response.status_code, 413)

    def test_invalid_report_content_type_and_json_are_rejected(self):
        wrong_type = self.client.post('/api/security/csp-report/', data='{}', content_type='text/plain')
        invalid_json = self.client.post('/api/security/csp-report/', data='{', content_type='application/csp-report')
        self.assertEqual(wrong_type.status_code, 415)
        self.assertEqual(invalid_json.status_code, 400)

    def test_reporting_api_envelope_is_sanitized(self):
        report = [{
            'type': 'csp-violation',
            'url': 'https://school.example.org/dashboard?private=secret',
            'body': {
                'effectiveDirective': 'connect-src',
                'blockedURL': 'https://blocked.example/api?token=secret',
                'documentURL': 'https://school.example.org/dashboard?private=secret',
            },
        }]
        with mock.patch('core.csp.logger.warning') as warning:
            response = self.client.post(
                '/api/security/csp-report/', data=json.dumps(report), content_type='application/reports+json',
            )

        self.assertEqual(response.status_code, 204)
        log_payload = warning.call_args.args[1]
        self.assertIn('connect-src', log_payload)
        self.assertNotIn('secret', log_payload)
