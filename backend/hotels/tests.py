from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db.models import ProtectedError
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Hotel


class HotelTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user("owner@example.com")
        cls.hotel = Hotel.objects.create(owner=cls.owner, name="Hotel Rila")

    def test_same_name_across_owners_and_multiple_hotels(self):
        other = get_user_model().objects.create_user("other@example.com")
        same_name = Hotel.objects.create(owner=other, name=self.hotel.name)
        second = Hotel.objects.create(owner=self.owner, name="Hotel Park", city="Sofia")
        self.assertNotEqual(self.hotel.pk, same_name.pk)
        self.assertCountEqual(self.owner.hotels.all(), [self.hotel, second])
        self.assertEqual(other.hotels.get(), same_name)

    def test_defaults_and_optional_city(self):
        hotel = Hotel.objects.get(pk=self.hotel.pk)
        hotel.full_clean()
        self.assertEqual(hotel.city, "")
        self.assertEqual(hotel.time_zone, "Europe/Sofia")
        self.assertEqual(hotel.currency, "EUR")

    def test_invalid_details(self):
        hotel = Hotel(name="   ", time_zone="Unknown/Zone", currency="12")
        with self.assertRaises(ValidationError) as error:
            hotel.full_clean()
        self.assertCountEqual(error.exception.message_dict, ["owner", "name", "time_zone", "currency"])

    def test_owner_deletion_cannot_erase_hotels(self):
        with self.assertRaises(ProtectedError):
            self.owner.delete()


class HotelApiTests(TestCase):
    endpoint = "/api/v1/hotels/"

    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user("angel@example.com")
        cls.other = get_user_model().objects.create_user("boris@example.com")
        cls.private = Hotel.objects.create(owner=cls.other, name="Hotel Rila")

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(self.owner)
        token = self.client.get("/api/v1/auth/csrf/").json()["csrfToken"]
        self.client.credentials(HTTP_X_CSRFTOKEN=token)

    def test_create_uses_session_owner_and_lists_only_owned_hotels(self):
        self.assertIsNone(self.client.get("/api/v1/auth/me/").json()["first_hotel"])
        self.assertEqual(self.client.get(self.endpoint).json()["results"], [])
        data = {"name": self.private.name, "owner_id": self.other.pk, "owner": self.other.pk}
        response = self.client.post(self.endpoint, data, format="json")
        self.assertEqual(response.status_code, 201)
        hotel = self.owner.hotels.get()
        expected = {
            "id": hotel.pk, "name": self.private.name, "city": "",
            "time_zone": "Europe/Sofia", "currency": "EUR",
        }
        self.assertEqual(response.json(), expected)
        detail = self.client.get(f"{self.endpoint}{hotel.pk}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json(), expected)
        self.assertIn("no-store", detail["Cache-Control"])
        second = self.client.post(self.endpoint, {"name": "Park", "city": "Sofia"}, format="json")
        self.assertEqual(second.status_code, 201)
        self.assertEqual(second.json()["city"], "Sofia")
        page = self.client.get(self.endpoint).json()
        self.assertEqual(page["count"], 2)
        self.assertEqual(page["results"], [expected, second.json()])
        profile = self.client.get("/api/v1/auth/me/").json()
        self.assertEqual(profile["first_hotel"], {
            "id": hotel.pk, "name": hotel.name, "city": "", "time_zone": hotel.time_zone,
        })
        self.assertEqual(profile["hotels"], [
            profile["first_hotel"], {"id": second.json()["id"], "name": "Park", "city": "Sofia", "time_zone": "Europe/Sofia"},
        ])

    def test_settings_change_only_selected_hotel_name_and_city(self):
        hotel = Hotel.objects.create(owner=self.owner, name="Park", city="Sofia")
        other = Hotel.objects.create(owner=self.owner, name=self.private.name, city="Varna")
        url = f"{self.endpoint}{hotel.pk}/"
        result = self.client.patch(url, {
            "name": f"  {self.private.name} ", "city": " Varna ", "owner": self.other.pk,
            "currency": "USD", "time_zone": "UTC", "id": other.pk,
        }, format="json")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), {
            "id": hotel.pk, "name": self.private.name, "city": "Varna",
            "currency": hotel.currency, "time_zone": hotel.time_zone,
        })
        self.assertEqual(self.client.patch(url, {"city": ""}, format="json").status_code, 200)
        hotel.refresh_from_db()
        other.refresh_from_db()
        self.assertEqual(hotel.owner, self.owner)
        self.assertEqual(hotel.name, self.private.name)
        self.assertEqual(hotel.city, "")
        self.assertEqual(other.city, "Varna")

    def test_settings_reject_invalid_or_unauthorized_changes(self):
        hotel = Hotel.objects.create(owner=self.owner, name="Park")
        url = f"{self.endpoint}{hotel.pk}/"
        for invalid in [{"name": "  "}, {"name": "X" * 151}, {"city": "X" * 101}]:
            self.assertEqual(self.client.patch(url, invalid, format="json").status_code, 400)
        change = {"name": "New"}
        foreign = f"{self.endpoint}{self.private.pk}/"
        self.assertEqual(self.client.patch(foreign, change, format="json").status_code, 404)
        self.client.credentials()
        self.assertEqual(self.client.patch(url, change, format="json").status_code, 403)
        self.client.logout()
        self.assertEqual(self.client.patch(url, change, format="json").status_code, 403)
        hotel.refresh_from_db()
        self.assertEqual(hotel.name, "Park")

    def test_pagination_counts_only_owned_hotels(self):
        Hotel.objects.bulk_create([Hotel(owner=self.owner, name=f"Hotel {i}") for i in range(26)])
        page = self.client.get(self.endpoint, {"page": 2}).json()
        self.assertEqual(page["count"], 26)
        self.assertEqual([item["name"] for item in page["results"]], ["Hotel 25"])
        self.assertIsNone(page["next"])

    def test_foreign_and_missing_hotels_are_indistinguishable(self):
        foreign = self.client.get(f"{self.endpoint}{self.private.pk}/")
        missing = self.client.get(f"{self.endpoint}0/")
        self.assertEqual(foreign.status_code, 404)
        self.assertEqual(missing.status_code, 404)
        self.assertEqual(foreign.json(), missing.json())

    def test_session_and_csrf_required(self):
        self.client.credentials()
        data = {"name": "Park"}
        self.assertEqual(self.client.post(self.endpoint, data, format="json").status_code, 403)
        self.client.logout()
        self.assertEqual(self.client.get(self.endpoint).status_code, 403)
        self.assertEqual(self.client.get(f"{self.endpoint}{self.private.pk}/").status_code, 403)
        self.assertEqual(self.client.post(self.endpoint, data, format="json").status_code, 403)
        self.assertFalse(self.owner.hotels.exists())

    def test_invalid_details_return_field_errors_without_saving(self):
        data = {"name": "  ", "currency": "12", "time_zone": "Unknown/Zone"}
        response = self.client.post(self.endpoint, data, format="json")
        self.assertEqual(response.status_code, 400)
        errors = response.json()["errors"]
        self.assertCountEqual(errors, data)
        self.assertEqual(errors["name"][0]["code"], "blank")
        self.assertFalse(self.owner.hotels.exists())
