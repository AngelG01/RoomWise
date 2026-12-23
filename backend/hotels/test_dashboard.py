from datetime import date, datetime, timedelta, timezone
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import TestCase

from .models import Hotel, Room


class DashboardTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user("owner@example.com")
        cls.hotel = Hotel.objects.create(owner=cls.owner, name="Rila")
        cls.url = f"/api/v1/hotels/{cls.hotel.pk}/dashboard/"

    def test_requires_hotel_ownership(self):
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.client.get(self.url).status_code, 404)

    @patch("hotels.views.timezone.now", return_value=datetime(2026, 12, 22, 23, tzinfo=timezone.utc))
    def test_schedule_uses_local_day_and_room_status(self, _now):
        self.client.force_login(self.owner)
        self.hotel.time_zone = "Europe/Sofia"
        self.hotel.save()
        today = date(2026, 12, 23)
        booking = self.hotel.reservations.create(first_name="Ana", last_name="Park", headcount=2, phone="123")
        for number, status, offset in [
            ("101", "confirmed", 0), ("102", "checked_in", -1), ("103", "checked_in", 0),
            ("104", "confirmed", 7), ("105", "confirmed", 1), ("106", "confirmed", 8),
            ("107", "pending", 0), ("108", "cancelled", 1), ("109", "checked_out", -1),
        ]:
            room = self.hotel.rooms.create(number=number, room_type=self.hotel.room_types.first(), max_occupancy=2)
            arrival = today + timedelta(days=offset)
            booking.booked_rooms.create(
                hotel=self.hotel, room=room, arrival=arrival, departure=arrival + timedelta(days=1),
                status=status, agreed_amount=100,
            )
        schedule = self.client.get(self.url).json()["schedule"]
        self.assertEqual({key: [row["room"] for row in rows] for key, rows in schedule.items()}, {
            "arrivals": ["101"], "departures": ["102"], "upcoming": ["105", "104"],
        })

    def test_statistics_exclude_out_of_service_and_show_zero_balances(self):
        self.client.force_login(self.owner)
        room = self.hotel.rooms.create(
            room_type=self.hotel.room_types.first(), number="1", max_occupancy=2,
            housekeeping_status="out_of_service",
        )
        data = self.client.get(self.url).json()
        self.assertEqual(data["time_zone"], self.hotel.time_zone)
        self.assertEqual(data["statistics"], {
            "in_service": 0, "available": 0, "occupied": 0,
            "currency": self.hotel.currency, "net_received_today": "0.00", "outstanding": "0.00",
            "received_this_month": "0.00", "unpaid_after_checkout": "0.00",
        })
        room.housekeeping_status = "dirty"
        room.save()
        stats = self.client.get(self.url).json()["statistics"]
        self.assertEqual(stats["in_service"], 1)
        self.assertEqual(stats["available"], 1)

    def test_outstanding_sums_debt_per_reservation_across_all_dates(self):
        self.client.force_login(self.owner)
        today = date.today()

        def reserve(hotel, status, number, offset=0, final=None, booking=None):
            if booking is None:
                booking = hotel.reservations.create(first_name="Ana", last_name="Park", headcount=2, phone="123")
            room = hotel.rooms.create(number=number, room_type=hotel.room_types.first(), max_occupancy=2)
            arrival = today + timedelta(days=offset)
            booking.booked_rooms.create(
                hotel=hotel, room=room, arrival=arrival, departure=arrival + timedelta(days=1),
                status=status, agreed_amount=100, checkout_amount=final,
            )
            return booking

        def pay(booking, amount, kind="payment"):
            booking.payments.create(
                amount=amount, currency="EUR", method="cash", kind=kind,
                received_on=today - timedelta(days=1), request_key=uuid4(),
            )

        reserve(Hotel.objects.create(owner=self.owner, name=self.hotel.name), "confirmed", "101")
        reserve(self.hotel, "pending", "101")
        reserve(self.hotel, "cancelled", "102")
        reserve(self.hotel, "checked_out", "103", -5, final=0)
        pay(reserve(self.hotel, "confirmed", "104"), 350)
        self.assertEqual(self.client.get(self.url).json()["statistics"]["outstanding"], "0.00")

        future = reserve(self.hotel, "confirmed", "105", 30)
        reserve(self.hotel, "confirmed", "106", 30, booking=future)
        pay(future, "25.15", "deposit")
        pay(future, "25.15")
        reserve(self.hotel, "checked_in", "107")
        departed = reserve(self.hotel, "checked_out", "108", -3, final="45.55")
        stats = self.client.get(self.url).json()["statistics"]
        self.assertEqual(stats["outstanding"], "295.25")
        self.assertEqual(stats["unpaid_after_checkout"], "45.55")
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/outstanding/"
        rows = self.client.get(url).json()["results"]
        departed_only = {"checked_out_only": "true"}
        filtered = self.client.get(url, departed_only).json()
        self.assertEqual(filtered["count"], 1)
        self.assertEqual(filtered["results"], rows[:1])
        self.assertEqual(self.client.get(url, {"checked_out_only": "false"}).json()["results"], rows)
        self.assertEqual(self.client.get(url, {"checked_out_only": "invalid"}).status_code, 400)
        self.assertEqual([row["status"] for row in rows], ["checked_out", "checked_in", "confirmed"])
        self.assertEqual([row["balance"] for row in rows], ["45.55", "100.00", "149.70"])
        self.assertEqual(rows[2]["rooms"], ["105", "106"])
        self.assertEqual(rows[2]["arrival"], str(today + timedelta(days=30)))
        pay(departed, "45.55")
        self.assertEqual(self.client.get(url).json()["count"], 2)
        self.assertEqual(self.client.get(self.url).json()["statistics"]["outstanding"], "249.70")
        reserve(self.hotel, "checked_out", "109", -3, booking=future)
        self.assertEqual(self.client.get(url, departed_only).json()["count"], 0)
        self.assertEqual(self.client.get(self.url).json()["statistics"]["unpaid_after_checkout"], "0.00")
        future.booked_rooms.update(status="checked_out")
        self.assertEqual(self.client.get(self.url).json()["statistics"]["unpaid_after_checkout"], "249.70")
        first = self.client.get(url).json()["results"][0]
        self.assertEqual(self.client.get(url, departed_only).json()["results"], [first])
        self.assertEqual(first["status"], "checked_out")
        self.assertEqual(first["balance"], "249.70")

    def test_refund_reduces_revenue_only_on_return_date(self):
        self.client.force_login(self.owner)
        booking = self.hotel.reservations.create(first_name="Ana", last_name="Park", headcount=2, phone="123")
        booking.payments.create(amount=500, currency="EUR", method="cash", kind="payment",
                                received_on=date(2026, 12, 31), request_key=uuid4())
        booking.refunds.create(amount="140.50", currency="EUR", method="cash",
                               refunded_on=date(2027, 1, 1), request_key=uuid4())
        with patch("hotels.views.timezone.now", return_value=datetime(2026, 12, 31, 12, tzinfo=timezone.utc)):
            self.assertEqual(self.client.get(self.url).json()["statistics"]["received_this_month"], "500.00")
        with patch("hotels.views.timezone.now", return_value=datetime(2027, 1, 1, 12, tzinfo=timezone.utc)):
            data = self.client.get(self.url).json()
            self.assertEqual(data["statistics"]["net_received_today"], "-140.50")
            self.assertEqual(data["statistics"]["received_this_month"], "-140.50")
            self.assertEqual(data["revenue"]["daily_cents"], [-14050])

    def test_revenue_counts_receipts_once_on_the_hotel_local_date(self):
        self.client.force_login(self.owner)
        self.hotel.time_zone = "Europe/Sofia"
        self.hotel.save()
        today = date(2026, 12, 23)
        other = Hotel.objects.create(owner=self.owner, name=self.hotel.name)
        booking = self.hotel.reservations.create(first_name="Ana", last_name="Park", headcount=2, phone="123")
        unrelated = other.reservations.create(first_name="Eva", last_name="Park", headcount=1, phone="321")
        for number in ("101", "102"):
            room = self.hotel.rooms.create(number=number, room_type=self.hotel.room_types.first(), max_occupancy=2)
            booking.booked_rooms.create(
                hotel=self.hotel, room=room, arrival=today - timedelta(days=1), departure=today,
                status="checked_in", agreed_amount=250,
            )

        def receive(reservation, amount, day, kind="payment"):
            reservation.payments.create(
                amount=amount, currency="EUR", method="cash", kind=kind, received_on=day, request_key=uuid4(),
            )

        receive(booking, "33.00", date(2026, 11, 30))
        receive(booking, "10.01", date(2026, 12, 1))
        receive(booking, "200.00", today - timedelta(days=1))
        receive(booking, "75.45", today, "deposit")
        receive(booking, "75.45", today)
        receive(unrelated, "99.99", today)
        midnight = datetime(2026, 12, 22, 22, tzinfo=timezone.utc)
        with patch("hotels.views.timezone.now", return_value=midnight - timedelta(seconds=1)):
            data = self.client.get(self.url).json()
            self.assertEqual(data["statistics"]["net_received_today"], "200.00")
            self.assertEqual(data["revenue"], {"month": "2026-12", "daily_cents": [1001] + [0] * 20 + [20000]})
        with patch("hotels.views.timezone.now", return_value=midnight):
            data = self.client.get(self.url).json()
            self.assertEqual(data["statistics"]["net_received_today"], "150.90")
            self.assertEqual(data["statistics"]["received_this_month"], "360.91")
            self.assertEqual(data["revenue"]["daily_cents"], [1001] + [0] * 20 + [20000, 15090])
            booking.booked_rooms.update(status="checked_out", checked_out_at=midnight, checkout_amount=250)
            self.assertEqual(self.client.get(self.url).json()["revenue"], data["revenue"])
        with patch("hotels.views.timezone.now", return_value=datetime(2026, 12, 31, 22, tzinfo=timezone.utc)):
            data = self.client.get(self.url).json()
            self.assertEqual(data["revenue"], {"month": "2027-01", "daily_cents": [0]})
            self.assertEqual(data["statistics"]["net_received_today"], "0.00")

    def test_counts_only_current_hotel_and_reflects_changes(self):
        self.client.force_login(self.owner)
        other = Hotel.objects.create(owner=self.owner, name="Rila")
        Room.objects.create(hotel=other, room_type=other.room_types.first(), number="1", max_occupancy=2)
        empty = self.client.get(self.url)
        self.assertIn("no-store", empty["Cache-Control"])
        self.assertEqual(empty.json()["housekeeping"], {
            "clean": 0, "dirty": 0, "cleaning": 0, "out_of_service": 0,
        })
        suite = self.hotel.room_types.first()
        for i, status in enumerate(["clean", "clean", "dirty", "cleaning", "out_of_service"]):
            self.hotel.rooms.create(
                room_type=suite, number=str(i), max_occupancy=2, housekeeping_status=status
            )
        self.assertEqual(self.client.get(self.url).json()["housekeeping"], {
            "clean": 2, "dirty": 1, "cleaning": 1, "out_of_service": 1,
        })
        self.hotel.rooms.filter(number="0").update(housekeeping_status="dirty")
        self.assertEqual(self.client.get(self.url).json()["housekeeping"]["dirty"], 2)
