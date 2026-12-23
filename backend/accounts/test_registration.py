from django.test import TestCase
from rest_framework.test import APIClient

from .models import User


class RegistrationTests(TestCase):
    endpoint = "/api/v1/auth/register/"

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        csrf = self.client.get("/api/v1/auth/csrf/")
        self.assertEqual(csrf.status_code, 200)
        self.client.credentials(HTTP_X_CSRFTOKEN=csrf.json()["csrfToken"])
        self.data = {
            "first_name": " Елена ",
            "last_name": "Петрова",
            "email": "Elena@Example.com",
            "password": "  Meadow-river-472!  ",
        }

    def register(self, **changes):
        return self.client.post(self.endpoint, {**self.data, **changes}, format="json")

    def test_owner_resumes_with_saved_hotel_after_signing_in_again(self):
        self.assertEqual(self.register().status_code, 201)
        profile = "/api/v1/auth/me/"
        self.assertIsNone(self.client.get(profile).json()["first_hotel"])

        def post(path, data):
            token = self.client.get("/api/v1/auth/csrf/").json()["csrfToken"]
            self.client.credentials(HTTP_X_CSRFTOKEN=token)
            return self.client.post("/api/v1/" + path, data, format="json")

        created = post("hotels/", {"name": "Hotel Rila", "city": "Sofia"})
        self.assertEqual(created.status_code, 201)
        self.assertEqual(post("auth/logout/", {}).status_code, 204)
        credentials = {field: self.data[field] for field in ("email", "password")}
        self.assertEqual(post("auth/login/", credentials).status_code, 200)
        self.assertEqual(self.client.get(profile).json()["first_hotel"], {
            "id": created.json()["id"], "name": "Hotel Rila", "city": "Sofia", "time_zone": "Europe/Sofia",
        })

    def test_creates_only_a_regular_account(self):
        response = self.register(is_staff=True, is_superuser=True)
        self.assertEqual(response.status_code, 201)
        user = User.objects.get()
        self.assertEqual(response.json(), {
            "id": user.pk,
            "email": "elena@example.com",
            "first_name": "Елена",
            "last_name": "Петрова",
        })
        self.assertTrue(user.check_password(self.data["password"]))
        self.assertFalse(user.is_staff or user.is_superuser)

    def test_registration_signs_in_new_owner_without_another_login(self):
        response = self.register()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response["Cache-Control"], "no-store")
        self.client.credentials()
        for _ in range(2):
            profile = self.client.get("/api/v1/auth/me/")
            self.assertEqual(profile.status_code, 200)
            self.assertEqual(profile.json()["user"], response.json())

    def test_duplicate_email(self):
        User.objects.create_user("elena@example.com")
        response = self.register()
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["errors"]["email"][0]["code"], "unique")
        self.assertEqual(User.objects.count(), 1)
        self.assertEqual(self.client.get("/api/v1/auth/me/").status_code, 403)

    def test_missing_and_invalid_fields(self):
        response = self.client.post(self.endpoint, {"email": "invalid"}, format="json")
        self.assertEqual(response.status_code, 400)
        errors = response.json()["errors"]
        self.assertEqual(errors["email"][0]["code"], "invalid")
        for field in ("first_name", "last_name", "password"):
            self.assertEqual(errors[field][0]["code"], "required")
        self.assertFalse(User.objects.exists())

    def test_password_validation(self):
        response = self.register(password="123")
        self.assertEqual(response.status_code, 400)
        codes = [item["code"] for item in response.json()["errors"]["password"]]
        self.assertIn("password_too_short", codes)
        self.assertFalse(User.objects.exists())

    def test_requires_csrf_header(self):
        self.client.credentials()
        self.assertEqual(self.register().status_code, 403)
        self.assertFalse(User.objects.exists())

    def test_get_not_allowed(self):
        self.assertEqual(self.client.get(self.endpoint).status_code, 405)
