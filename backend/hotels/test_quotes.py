from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from .models import BookedRoom, Hotel, Reservation, StayStatus


class QuoteTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user("owner@example.com")
        cls.hotel = Hotel.objects.create(owner=cls.owner, name="Park")
        cls.url = f"/api/v1/hotels/{cls.hotel.pk}/reservations/quote/"
        cls.suite = cls.hotel.room_types.get(name="Suite")
        cls.suite.default_nightly_rate = Decimal("80.00")
        cls.suite.save()
        cls.first = cls.hotel.rooms.create(number="101", room_type=cls.suite, max_occupancy=2)
        cls.second = cls.hotel.rooms.create(
            number="102", room_type=cls.suite, max_occupancy=2, nightly_rate_override="99.95"
        )
        cls.stay = {"room_id": cls.first.pk, "arrival": "2027-06-30", "departure": "2027-07-03"}

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(self.owner)
        token = self.client.get("/api/v1/auth/csrf/").json()["csrfToken"]
        self.client.credentials(HTTP_X_CSRFTOKEN=token)

    def quote(self, *rooms, **options):
        return self.client.post(self.url, {"rooms": rooms, **options}, format="json")

    def test_base_prices_are_exact_and_checkout_is_excluded(self):
        response = self.quote(self.stay, {**self.stay, "room_id": self.second.pk})
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response["Cache-Control"])
        data = response.json()
        self.assertEqual(data["currency"], "EUR")
        self.assertEqual(data["total"], "539.85")
        self.assertEqual(data["adjustment"], "0.00")
        self.assertEqual(data["rooms"][0]["nights"], [
            {"date": "2027-06-30", "rate": "80.00"},
            {"date": "2027-07-01", "rate": "80.00"},
            {"date": "2027-07-02", "rate": "80.00"},
        ])
        self.assertEqual(data["rooms"][1]["subtotal"], "299.85")

    def test_adjacent_manual_rates_and_total_override_do_not_save(self):
        first = {**self.stay, "departure": "2027-07-01"}
        remaining = {**self.stay, "arrival": "2027-07-01", "nightly_rate": "120"}
        data = self.quote(first, remaining, total="300.50").json()
        self.assertEqual(data["subtotal"], "320.00")
        self.assertEqual(data["adjustment"], "-19.50")
        self.assertEqual(data["total"], "300.50")
        self.assertEqual(data["rooms"][1]["base_rate"], "80.00")
        self.assertEqual(self.quote(self.stay).json()["total"], "240.00")
        self.assertFalse(Reservation.objects.exists())
        self.assertFalse(BookedRoom.objects.exists())

    def test_zero_prices_and_fresh_rates(self):
        self.assertEqual(self.quote({**self.stay, "nightly_rate": "0"}).json()["total"], "0.00")
        self.assertEqual(self.quote(self.stay, total="0").json()["total"], "0.00")
        self.suite.default_nightly_rate = Decimal("90.25")
        self.suite.save()
        self.assertEqual(self.quote(self.stay).json()["total"], "270.75")
        self.assertEqual(self.quote({**self.stay, "room_id": self.second.pk}).json()["total"], "299.85")

    def test_rejects_bad_dates_overlapping_requests_and_invalid_amounts(self):
        for change in [
            {"arrival": "2027-07-03"}, {"departure": "2027-06-29"},
            {"nightly_rate": "-1"}, {"nightly_rate": "3.333"}, {"departure": "9999-01-01"},
        ]:
            with self.subTest(change=change):
                self.assertEqual(self.quote({**self.stay, **change}).status_code, 400)
        self.assertEqual(self.quote().status_code, 400)
        self.assertEqual(self.quote(self.stay, self.stay).status_code, 400)
        self.assertEqual(self.quote(self.stay, total="-0.01").status_code, 400)

    def test_conflicts_block_whole_quote_but_gaps_and_other_rooms_are_allowed(self):
        booking = self.hotel.reservations.create(first_name="Anna", last_name="Park", phone="1234567", headcount=2)
        assignment = booking.booked_rooms.create(
            hotel=self.hotel, room=self.first, arrival="2027-07-01", departure="2027-07-02",
            status=StayStatus.CONFIRMED, agreed_amount="70.00",
        )
        other = {**self.stay, "room_id": self.second.pk}
        self.assertEqual(self.quote(other, self.stay, total="0").status_code, 409)
        before = {**self.stay, "departure": "2027-07-01"}
        after = {**self.stay, "arrival": "2027-07-02"}
        self.assertEqual(self.quote(after, before, other).json()["total"], "459.85")
        self.second.housekeeping_status = "out_of_service"
        self.second.save()
        self.assertEqual(self.quote(other).status_code, 409)
        assignment.refresh_from_db()
        self.assertEqual(assignment.agreed_amount, Decimal("70.00"))

    def test_hotel_and_session_protection(self):
        other = Hotel.objects.create(owner=self.owner, name="Park")
        room = other.rooms.create(number="101", room_type=other.room_types.first(), max_occupancy=1)
        result = self.quote({**self.stay, "room_id": room.pk})
        self.assertEqual(result.status_code, 400)
        self.assertEqual(result.json()["errors"]["rooms"]["code"], "invalid_room")
        self.client.credentials()
        self.assertEqual(self.quote(self.stay).status_code, 403)
        self.client.logout()
        self.assertEqual(self.quote(self.stay).status_code, 403)
        self.client.force_authenticate(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.quote(self.stay).status_code, 404)
