from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Hotel, Room


class RoomApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user("owner@example.com")
        other = get_user_model().objects.create_user("other@example.com")
        cls.hotel = Hotel.objects.create(owner=cls.owner, name="Rila")
        cls.second = Hotel.objects.create(owner=cls.owner, name="Park")
        cls.private = Hotel.objects.create(owner=other, name="Rila")
        cls.suite = cls.hotel.room_types.get(name="Suite")
        cls.suite.default_nightly_rate = Decimal("125.50")
        cls.suite.save()

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(self.owner)
        token = self.client.get("/api/v1/auth/csrf/").json()["csrfToken"]
        self.client.credentials(HTTP_X_CSRFTOKEN=token)

    def create_room(self, parent=None, **changes):
        hotel = parent or self.hotel
        data = {"number": "001A", "room_type_id": self.suite.pk, "max_occupancy": 2, **changes}
        return self.client.post(f"/api/v1/hotels/{hotel.pk}/rooms/", data, format="json")

    def test_housekeeping_checks_live_occupancy_and_updates_dashboard(self):
        room = self.create_room().json()
        url = f"/api/v1/hotels/{self.hotel.pk}/rooms/"
        detail = f"{url}{room['id']}/"
        booking = self.hotel.reservations.create(first_name="Ana", last_name="Park", phone="123", headcount=1)
        stay = booking.booked_rooms.create(
            hotel=self.hotel, room_id=room["id"], arrival="2026-01-01", departure="2026-01-02",
            agreed_amount=100, status="confirmed",
        )
        self.assertFalse(self.client.get(url).json()["results"][0]["occupied"])
        stay.status = "checked_in"
        stay.save()
        self.assertTrue(self.client.get(url).json()["results"][0]["occupied"])
        blocked = self.client.patch(detail, {"housekeeping_status": "out_of_service"}, format="json")
        self.assertEqual(blocked.status_code, 400)
        self.assertEqual(blocked.json()["errors"]["housekeeping_status"][0]["code"], "occupied")
        dashboard = f"/api/v1/hotels/{self.hotel.pk}/dashboard/"
        for value in ("dirty", "cleaning", "clean"):
            result = self.client.patch(detail, {"housekeeping_status": value}, format="json")
            self.assertEqual(result.status_code, 200)
            self.assertEqual(self.client.get(dashboard).json()["housekeeping"][value], 1)
        stay.status = "checked_out"
        stay.save()
        result = self.client.patch(detail, {"housekeeping_status": "out_of_service"}, format="json")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(self.client.get(dashboard).json()["statistics"]["in_service"], 0)

    def test_creation_inherits_rate_and_uses_url_hotel(self):
        result = self.create_room(hotel_id=self.private.pk, nightly_rate="9.00")
        self.assertEqual(result.status_code, 201)
        room = self.hotel.rooms.get()
        self.assertEqual(result.json(), {
            "id": room.pk, "number": "001A", "room_type_id": self.suite.pk,
            "max_occupancy": 2, "nightly_rate_override": None,
            "nightly_rate": "125.50", "housekeeping_status": "clean",
        })
        self.assertIn("no-store", result["Cache-Control"])

    def test_list_is_private_and_scoped_to_the_selected_hotel(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/rooms/"
        self.create_room(number="Garden Suite")
        self.create_room(number="101-A", nightly_rate_override="0", housekeeping_status="dirty")
        self.create_room(self.second, room_type_id=self.second.room_types.first().pk)
        response = self.client.get(url)
        self.assertIn("no-store", response["Cache-Control"])
        data = response.json()
        self.assertEqual(data["currency"], self.hotel.currency)
        self.assertEqual(data["count"], 2)
        self.assertEqual(
            [(r["number"], r["room_type_name"], r["nightly_rate"], r["housekeeping_status"])
             for r in data["results"]],
            [("101-A", "Suite", "0.00", "dirty"), ("Garden Suite", "Suite", "125.50", "clean")],
        )
        self.assertEqual(self.client.get(f"/api/v1/hotels/{self.private.pk}/rooms/").status_code, 404)
        self.assertEqual(APIClient().get(url).status_code, 403)

    def test_list_paginates_in_room_name_order(self):
        Room.objects.bulk_create([
            Room(hotel=self.hotel, room_type=self.suite, number=str(n), max_occupancy=2)
            for n in range(126, 100, -1)
        ])
        url = f"/api/v1/hotels/{self.hotel.pk}/rooms/"
        first = self.client.get(url).json()
        self.assertEqual(len(first["results"]), 25)
        self.assertTrue(first["next"])
        last = self.client.get(url, {"page": 2}).json()
        self.assertEqual([r["number"] for r in last["results"]], ["126"])
        self.assertIsNone(last["next"])

    def test_explicit_and_inherited_rates(self):
        for number, override, expected in [
            ("1", "99.25", "99.25"), ("2", "0", "0.00"), ("3", None, "125.50"),
        ]:
            result = self.create_room(
                number=number, nightly_rate_override=override, housekeeping_status="dirty"
            )
            self.assertEqual(result.status_code, 201)
            self.assertEqual(result.json()["nightly_rate"], expected)
            self.assertEqual(self.hotel.rooms.get(number=number).housekeeping_status, "dirty")

    def test_duplicate_numbers_are_scoped_to_the_hotel(self):
        self.assertEqual(self.create_room().status_code, 201)
        duplicate = self.create_room(number=" 001a ")
        self.assertEqual(duplicate.status_code, 400)
        self.assertEqual(duplicate.json()["errors"]["number"][0]["code"], "unique")
        suite = self.second.room_types.get(name="Suite")
        self.assertEqual(self.create_room(self.second, room_type_id=suite.pk).status_code, 201)

    def test_rejects_foreign_hotels_and_mismatched_types(self):
        self.assertEqual(self.create_room(self.private).status_code, 404)
        for hotel in (self.second, self.private):
            result = self.create_room(room_type_id=hotel.room_types.first().pk)
            self.assertEqual(result.status_code, 400)
            self.assertEqual(result.json()["errors"]["room_type_id"][0]["code"], "does_not_exist")
        self.assertFalse(Room.objects.exists())

    def test_flexible_room_names_are_preserved_and_unique(self):
        for name in ["Garden Suite", "101-A", "Стая 2/Б", "A_2 (West)", "King's Room #1"]:
            with self.subTest(name=name):
                result = self.create_room(number=f"  {name}  ")
                self.assertEqual(result.status_code, 201)
                self.assertEqual(result.json()["number"], name)
                self.assertTrue(self.hotel.rooms.filter(number=name).exists())
        duplicate = self.create_room(number="garden SUITE")
        self.assertEqual(duplicate.status_code, 400)
        self.assertEqual(duplicate.json()["errors"]["number"][0]["code"], "unique")

    def test_rejects_invalid_details(self):
        for field, value in [
            ("number", "1\t2"), ("number", " "), ("number", "A" * 33), ("max_occupancy", 0),
            ("room_type_id", None), ("nightly_rate_override", "-1"),
            ("nightly_rate_override", "99.999"), ("housekeeping_status", "occupied"),
        ]:
            with self.subTest(field=field, value=value):
                result = self.create_room(**{field: value})
                self.assertEqual(result.status_code, 400)
                self.assertIn(field, result.json()["errors"])
        self.assertFalse(Room.objects.exists())

    def test_edit_room_and_restore_inherited_rate(self):
        room = self.create_room().json()
        url = f"/api/v1/hotels/{self.hotel.pk}/rooms/{room['id']}/"
        studio = self.hotel.room_types.get(name="Studio")
        changes = {
            "number": "Garden / 2", "room_type_id": studio.pk, "max_occupancy": 4,
            "nightly_rate_override": "0.00", "housekeeping_status": "cleaning",
        }
        response = self.client.patch(url, changes, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {**room, **changes, "nightly_rate": "0.00"})
        self.client.patch(url, {"room_type_id": self.suite.pk}, format="json")
        result = self.client.patch(url, {"nightly_rate_override": None}, format="json")
        self.assertEqual(result.json()["nightly_rate"], "125.50")
        saved = self.hotel.rooms.get()
        self.assertEqual(saved.number, "Garden / 2")
        self.assertEqual(saved.housekeeping_status, "cleaning")
        self.assertEqual(saved.max_occupancy, 4)
        self.assertIsNone(saved.nightly_rate_override)

    def test_invalid_edits_leave_room_unchanged(self):
        room = self.create_room().json()
        self.create_room(number="Garden")
        url = f"/api/v1/hotels/{self.hotel.pk}/rooms/{room['id']}/"
        for changes in [
            {"number": " garden ", "max_occupancy": 5},
            {"room_type_id": self.second.room_types.first().pk},
            {"max_occupancy": 0}, {"nightly_rate_override": "-1"},
            {"housekeeping_status": "occupied"},
        ]:
            with self.subTest(changes=changes):
                result = self.client.patch(url, changes, format="json")
                self.assertEqual(result.status_code, 400)
                if "number" in changes:
                    self.assertEqual(result.json()["errors"]["number"][0]["code"], "unique")
        saved = self.hotel.rooms.get(pk=room["id"])
        self.assertEqual(saved.number, "001A")
        self.assertEqual(saved.max_occupancy, 2)

    def test_edit_requires_correct_hotel_owner_and_csrf(self):
        room = self.create_room().json()
        def edit(hotel):
            url = f"/api/v1/hotels/{hotel.pk}/rooms/{room['id']}/"
            return self.client.patch(url, {"number": "Changed"}, format="json")

        self.assertEqual(edit(self.second).status_code, 404)
        self.assertEqual(edit(self.private).status_code, 404)
        self.client.credentials()
        self.assertEqual(edit(self.hotel).status_code, 403)
        self.client.logout()
        self.assertEqual(edit(self.hotel).status_code, 403)
        self.assertEqual(self.hotel.rooms.get().number, "001A")

    def test_requires_session_and_csrf(self):
        self.client.credentials()
        self.assertEqual(self.create_room().status_code, 403)
        self.client.logout()
        self.assertEqual(self.create_room().status_code, 403)
        self.assertFalse(Room.objects.exists())
