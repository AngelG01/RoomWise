from django.conf import settings
from django.test import TestCase
from rest_framework.test import APIClient

from .models import User


class LoginTests(TestCase):
    endpoint = "/api/v1/auth/login/"
    profile = "/api/v1/auth/me/"
    password = "  Sample hotel password 427!  "

    @classmethod
    def setUpTestData(cls):
        cls.owner = User.objects.create_user(
            "owner@example.com", cls.password, first_name="Елена", last_name="Петрова"
        )

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        csrf = self.client.get("/api/v1/auth/csrf/").json()["csrfToken"]
        self.client.credentials(HTTP_X_CSRFTOKEN=csrf)

    def sign_in(self, **changes):
        data = {"email": " OWNER@example.com ", "password": self.password, **changes}
        return self.client.post(self.endpoint, data, format="json")

    def test_session_survives_a_new_request_and_rotates_csrf(self):
        old_cookie = self.client.cookies[settings.CSRF_COOKIE_NAME].value
        response = self.sign_in()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["user"], {
            "id": self.owner.pk, "email": self.owner.email,
            "first_name": "Елена", "last_name": "Петрова",
        })
        self.assertNotEqual(old_cookie, self.client.cookies[settings.CSRF_COOKIE_NAME].value)
        self.assertTrue(response.json()["csrfToken"])
        self.assertTrue(response.cookies[settings.SESSION_COOKIE_NAME]["httponly"])
        self.client.credentials()
        profile = self.client.get(self.profile)
        self.assertEqual(profile.status_code, 200)
        self.assertEqual(profile.json(), {"user": response.json()["user"], "first_hotel": None, "hotels": []})
        self.assertEqual(profile["Cache-Control"], "no-store")

    def test_failures_do_not_disclose_account_status(self):
        wrong = self.sign_in(password=self.password.strip())
        unknown = self.sign_in(email="unknown@example.com")
        self.owner.is_active = False
        self.owner.save()
        inactive = self.sign_in()
        for result in (wrong, unknown, inactive):
            self.assertEqual(result.status_code, 400)
            self.assertEqual(result.json(), wrong.json())
            self.assertEqual(result.json()["errors"]["non_field_errors"][0]["code"], "invalid_credentials")
        self.assertEqual(self.client.get(self.profile).status_code, 403)

    def test_rejects_missing_csrf_token(self):
        self.client.credentials()
        self.assertEqual(self.sign_in().status_code, 403)
        self.assertNotIn(settings.SESSION_COOKIE_NAME, self.client.cookies)

    def test_invalid_fields(self):
        response = self.client.post(self.endpoint, {"email": "bad"}, format="json")
        self.assertEqual(response.status_code, 400)
        errors = response.json()["errors"]
        self.assertEqual(errors["email"][0]["code"], "invalid")
        self.assertEqual(errors["password"][0]["code"], "required")

    def test_requires_post_and_protects_profile(self):
        self.assertEqual(self.client.get(self.endpoint).status_code, 405)
        self.assertEqual(self.client.get(self.profile).status_code, 403)

    def test_logout_invalidates_session_and_allows_retry(self):
        response = self.sign_in()
        self.client.credentials(HTTP_X_CSRFTOKEN=response.json()["csrfToken"])
        session = self.client.session
        self.assertEqual(self.client.post("/api/v1/auth/logout/").status_code, 204)
        self.assertFalse(session.exists(session.session_key))
        self.assertEqual(self.client.get(self.profile).status_code, 403)
        self.assertEqual(self.client.post("/api/v1/auth/logout/").status_code, 204)

    def test_get_and_missing_csrf_cannot_sign_out_an_owner(self):
        self.sign_in()
        self.client.credentials()
        self.assertEqual(self.client.get("/api/v1/auth/logout/").status_code, 405)
        self.assertEqual(self.client.post("/api/v1/auth/logout/").status_code, 403)
        self.assertEqual(self.client.get(self.profile).status_code, 200)
