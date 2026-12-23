from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Hotel, Room


class RoomTypeApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user("owner@example.com")
        other = get_user_model().objects.create_user("other@example.com")
        cls.hotel = Hotel.objects.create(owner=cls.owner, name="Rila")
        cls.second = Hotel.objects.create(owner=cls.owner, name="Park")
        cls.private = Hotel.objects.create(owner=other, name="Rila")
        cls.url = f"/api/v1/hotels/{cls.hotel.pk}/room-types/"
        cls.suite = cls.hotel.room_types.get(name="Suite")
        cls.detail = f"{cls.url}{cls.suite.pk}/"

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(self.owner)
        token = self.client.get("/api/v1/auth/csrf/").json()["csrfToken"]
        self.client.credentials(HTTP_X_CSRFTOKEN=token)

    def test_create_list_read_edit_and_remove(self):
        data = {"name": "  Garden Loft  ", "default_nightly_rate": "123.45", "hotel": self.private.pk}
        created = self.client.post(self.url, data, format="json")
        self.assertEqual(created.status_code, 201)
        item = self.hotel.room_types.get(name="Garden Loft")
        url = f"{self.url}{item.pk}/"
        expected = {"id": item.pk, "name": item.name, "default_nightly_rate": "123.45"}
        self.assertEqual(created.json(), expected)
        self.assertEqual(self.client.get(url).json(), expected)
        page = self.client.get(self.url)
        self.assertIn("no-store", page["Cache-Control"])
        self.assertEqual(page.json()["count"], 9)
        self.assertIn(expected, page.json()["results"])
        changes = {"name": "Garden View", "hotel_id": self.second.pk}
        renamed = self.client.patch(url, changes, format="json")
        self.assertEqual(renamed.json(), {**expected, "name": "Garden View"})
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.get(url).status_code, 404)

    def test_predefined_price_is_local_to_one_hotel(self):
        result = self.client.patch(self.detail, {"default_nightly_rate": "99.5"}, format="json")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["default_nightly_rate"], "99.50")
        self.assertEqual(self.second.room_types.get(name="Suite").default_nightly_rate, 0)

    def test_rejects_invalid_values_and_normalized_duplicates(self):
        for field, value, code in [
            ("name", "  ", "blank"), ("name", " studio ", "unique"),
            ("default_nightly_rate", "-1", "min_value"),
            ("default_nightly_rate", "10.999", "max_decimal_places"),
        ]:
            with self.subTest(value=value):
                result = self.client.patch(self.detail, {field: value}, format="json")
                self.assertEqual(result.status_code, 400)
                self.assertEqual(result.json()["errors"][field][0]["code"], code)
        result = self.client.post(self.url, {"name": "SUITE", "default_nightly_rate": "0"}, format="json")
        self.assertEqual(result.json()["errors"]["name"][0]["code"], "unique")
        self.suite.refresh_from_db()
        self.assertEqual(self.suite.name, "Suite")
        self.assertEqual(self.suite.default_nightly_rate, 0)

    def test_owner_and_parent_hotel_are_both_checked(self):
        private_url = f"/api/v1/hotels/{self.private.pk}/room-types/"
        self.assertEqual(self.client.get(private_url).status_code, 404)
        self.assertEqual(self.client.post(private_url, {}, format="json").status_code, 404)
        for hotel in (self.private, self.second):
            item = hotel.room_types.get(name="Suite")
            for url in (f"{self.url}{item.pk}/", f"{private_url}{item.pk}/"):
                self.assertEqual(self.client.get(url).status_code, 404)
                self.assertEqual(self.client.patch(url, {"name": "Changed"}, format="json").status_code, 404)
                self.assertEqual(self.client.delete(url).status_code, 404)
            item.refresh_from_db()
            self.assertEqual(item.name, "Suite")

    def test_session_and_csrf_required(self):
        self.client.credentials()
        self.assertEqual(self.client.post(self.url, {}, format="json").status_code, 403)
        self.assertEqual(self.client.patch(self.detail, {}, format="json").status_code, 403)
        self.assertEqual(self.client.delete(self.detail).status_code, 403)
        self.client.logout()
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.assertEqual(self.client.get(self.detail).status_code, 403)

    def test_protected_deletion_returns_in_use_error(self):
        room = Room.objects.create(hotel=self.hotel, room_type=self.suite, number="101", max_occupancy=2)
        result = self.client.delete(self.detail)
        self.assertEqual(result.status_code, 400)
        self.assertEqual(result.json()["errors"]["non_field_errors"][0]["code"], "in_use")
        room.refresh_from_db()
        self.assertEqual(room.room_type, self.suite)
