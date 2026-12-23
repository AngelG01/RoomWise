from django.contrib.auth import authenticate, get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

User = get_user_model()


class AccountTests(TestCase):
    def test_owner_identity_and_permissions(self):
        user = User.objects.create_user(
            " Owner@Example.com ", "sample-password", first_name="Elena", last_name="Ivanova"
        )
        user.refresh_from_db()
        self.assertEqual(user.email, "owner@example.com")
        self.assertEqual(user.get_full_name(), "Elena Ivanova")
        self.assertTrue(user.is_active)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertNotEqual(user.password, "sample-password")
        self.assertEqual(authenticate(email="OWNER@example.com", password="sample-password"), user)

    def test_deactivated_account(self):
        User.objects.create_user("inactive@example.com", "sample-password", is_active=False)
        self.assertIsNone(authenticate(email="inactive@example.com", password="sample-password"))

    def test_invalid_email(self):
        with self.assertRaises(ValueError):
            User.objects.create_user("  ")
        with self.assertRaises(ValidationError):
            User.objects.create_user("invalid")

    def test_case_insensitive_uniqueness_even_for_bulk_inserts(self):
        User.objects.create_user("owner@example.com")
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.bulk_create([User(email="Owner@example.com")])

    def test_superuser_permissions(self):
        user = User.objects.create_superuser("admin@example.com", "sample-password")
        self.assertTrue(user.is_staff)
        self.assertTrue(user.is_superuser)
        with self.assertRaises(ValueError):
            User.objects.create_superuser("other@example.com", "sample-password", is_staff=False)
