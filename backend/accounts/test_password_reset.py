from datetime import datetime, timedelta
from unittest.mock import patch
from urllib.parse import parse_qsl, urlsplit

from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import User
from .password_reset import ResetThrottle


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    FRONTEND_ORIGIN="http://127.0.0.1:5173",
)
class PasswordResetTests(TestCase):
    endpoint = "/api/v1/auth/password-reset/"
    password = "New sample meadow 302!"

    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user("owner@example.com", "Old sample meadow 913!")

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.defaults["REMOTE_ADDR"] = self._testMethodName
        token = self.client.get("/api/v1/auth/csrf/").json()["csrfToken"]
        self.client.credentials(HTTP_X_CSRFTOKEN=token)

    def request_link(self, email="owner@example.com", language="en"):
        return self.client.post(self.endpoint, {"email": email, "language": language}, format="json")

    def link(self):
        self.assertEqual(self.request_link().status_code, 202)
        url = urlsplit(mail.outbox[-1].body.strip().splitlines()[-1])
        self.assertEqual(url.netloc, "127.0.0.1:5173")
        self.assertEqual(url.path, "/reset-password/")
        return dict(parse_qsl(url.fragment))

    def confirm(self, link, **changes):
        data = {**link, "password": self.password, "confirm": self.password, **changes}
        return self.client.post(self.endpoint + "confirm/", data, format="json")

    def test_single_use_and_session_invalidation(self):
        other = APIClient()
        other.force_login(self.user)
        link = self.link()
        self.assertEqual(self.confirm(link).status_code, 204)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(self.password))
        self.assertEqual(other.get("/api/v1/auth/me/").status_code, 403)
        self.assertEqual(self.confirm(link).status_code, 400)

    def test_login_after_reset(self):
        self.assertEqual(self.confirm(self.link()).status_code, 204)
        for password, expected in [("Old sample meadow 913!", 400), (self.password, 200)]:
            response = self.client.post(
                "/api/v1/auth/login/", {"email": self.user.email, "password": password}, format="json"
            )
            self.assertEqual(response.status_code, expected)

    def test_expired_and_invalid(self):
        link = self.link()
        with patch.object(default_token_generator, "_now", return_value=datetime.now() + timedelta(hours=2)):
            self.assertEqual(self.confirm(link).status_code, 400)
        for change in ({"uid": "bad"}, {"token": "invalid"}):
            response = self.confirm(link, **change)
            self.assertEqual(response.json()["errors"]["token"][0]["code"], "invalid_token")

    def test_password_checks_leave_link_usable(self):
        link = self.link()
        mismatch = self.confirm(link, confirm="different")
        self.assertIn("confirm", mismatch.json()["errors"])
        weak = self.confirm(link, password="123", confirm="123")
        self.assertIn("password", weak.json()["errors"])
        self.assertEqual(self.confirm(link).status_code, 204)

    def test_same_response_for_unknown_and_inactive_accounts(self):
        known = self.request_link("OWNER@example.com", "bg")
        unknown = self.request_link("unknown@example.com")
        self.user.is_active = False
        self.user.save()
        inactive = self.request_link()
        for response in (known, unknown, inactive):
            self.assertEqual(response.status_code, 202)
            self.assertEqual(response.json(), {"status": "accepted"})
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("парола", mail.outbox[0].body)

    def test_csrf_required_for_both_actions(self):
        self.client.credentials()
        self.assertEqual(self.request_link().status_code, 403)
        self.assertEqual(self.confirm({}).status_code, 403)

    def test_invalid_input_and_throttle(self):
        with patch.object(ResetThrottle, "rate", "1/hour"):
            self.assertEqual(self.request_link("invalid").status_code, 400)
            self.assertEqual(self.request_link().status_code, 429)
