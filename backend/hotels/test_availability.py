from datetime import date, datetime, timedelta, timezone

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from .availability import available_rooms
from .models import BookedRoom, Hotel, StayStatus


class AvailabilityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user("owner@example.com")
        cls.hotel = Hotel.objects.create(owner=cls.owner, name="Park")
        cls.other = Hotel.objects.create(owner=cls.owner, name="Park")
        cls.url = f"/api/v1/hotels/{cls.hotel.pk}/availability/"
        cls.dates = {"arrival": "2027-04-10", "departure": "2027-04-15"}
        cls.rooms = [
            cls.hotel.rooms.create(
                number=str(101 + i), room_type=cls.hotel.room_types.first(),
                max_occupancy=i + 1, housekeeping_status=status,
            )
            for i, status in enumerate(["clean", "dirty", "cleaning", "out_of_service"])
        ]
        cls.foreign = cls.other.rooms.create(
            number="101", room_type=cls.other.room_types.first(), max_occupancy=2,
        )
        cls.booking = cls.hotel.reservations.create(first_name="Anna", last_name="Park", phone="1234567", headcount=2)

    def setUp(self):
        self.client.force_login(self.owner)

    def stay(self, status=StayStatus.CONFIRMED, room=None, start=10, end=15):
        return self.booking.booked_rooms.create(
            hotel=self.hotel, room=room or self.rooms[0], arrival=date(2027, 4, start),
            departure=date(2027, 4, end), status=status, agreed_amount=250,
        )

    def test_calendar_visible_range_and_history(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/calendar/"
        self.stay(start=1, end=10)
        first = self.stay(start=9, end=12)
        second = self.stay(StayStatus.CHECKED_IN, start=12, end=18)
        self.stay(start=17, end=19)
        self.stay(StayStatus.CANCELLED, room=self.rooms[1])
        self.stay(StayStatus.CHECKED_OUT, room=self.rooms[2])
        self.stay(StayStatus.PENDING, room=self.rooms[3])
        params = {"start": "2027-04-10", "days": 7}
        result = self.client.get(url, params)
        self.assertIn("no-store", result["Cache-Control"])
        stays = result.json()["stays"]
        self.assertEqual([s["status"] for s in stays], ["confirmed", "checked_in", "checked_out", "pending"])
        self.assertEqual([s["id"] for s in stays[:2]], [first.pk, second.pk])
        self.assertEqual(stays[0]["name"], "Anna Park")
        self.assertNotIn("phone", stays[0])
        self.booking.pending_deadline = datetime(2020, 1, 1, tzinfo=timezone.utc)
        self.booking.save()
        self.assertEqual(len(self.client.get(url, params).json()["stays"]), 3)

    def test_calendar_scope_and_validation(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/calendar/"
        params = {"start": "2027-04-10", "days": 14}
        self.stay()
        self.assertEqual(self.client.get(url, {**params, "days": 90}).status_code, 400)
        self.assertEqual(self.client.get(url, {**params, "start": "invalid"}).status_code, 400)
        self.assertEqual(self.client.get(f"/api/v1/hotels/{self.other.pk}/calendar/", params).json()["stays"], [])
        self.client.logout()
        self.assertEqual(self.client.get(url, params).status_code, 403)

    def test_owner_only_and_hotel_scoped(self):
        result = self.client.get(self.url, self.dates)
        self.assertEqual(result.status_code, 200)
        self.assertIn("no-store", result["Cache-Control"])
        self.assertEqual(result.json()["nights"], 5)
        self.assertEqual([row["id"] for row in result.json()["rooms"]], [r.pk for r in self.rooms[:3]])
        self.assertEqual(self.client.post(self.url, self.dates).status_code, 405)
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.client.get(self.url, self.dates).status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.get(self.url, self.dates).status_code, 403)

    def test_adjacent_dates_are_free_and_all_overlap_shapes_block(self):
        self.stay()
        for start, end, free in [
            (9, 10, True), (15, 16, True), (9, 11, False), (14, 16, False),
            (10, 15, False), (9, 16, False), (11, 12, False),
        ]:
            with self.subTest(start=start, end=end):
                rooms = available_rooms(self.hotel, date(2027, 4, start), date(2027, 4, end))
                self.assertEqual(rooms.filter(pk=self.rooms[0].pk).exists(), free)

    def test_deadlines_only_affect_pending_rooms(self):
        deadline = datetime(2027, 4, 9, 18, tzinfo=timezone.utc)
        self.booking.pending_deadline = deadline
        self.booking.save()
        self.stay(StayStatus.PENDING)
        self.stay(StayStatus.CONFIRMED, self.rooms[1])
        self.stay(StayStatus.CHECKED_IN, self.rooms[2])

        def free(now):
            return list(available_rooms(self.hotel, date(2027, 4, 10), date(2027, 4, 11), now=now))

        self.assertEqual(free(deadline - timedelta(seconds=1)), [])
        self.assertEqual(free(deadline), [self.rooms[0]])
        self.assertEqual(free(deadline + timedelta(seconds=1)), [self.rooms[0]])
        self.booking.pending_deadline = None
        self.booking.save()
        self.assertEqual(free(deadline), [])

    def test_cancelled_and_checked_out_rooms_and_gaps_are_free(self):
        self.stay(StayStatus.CANCELLED)
        self.stay(StayStatus.CHECKED_OUT, self.rooms[1])
        self.stay(room=self.rooms[2], start=9, end=11)
        self.stay(room=self.rooms[2], start=13, end=16)
        self.assertEqual(
            list(available_rooms(self.hotel, date(2027, 4, 11), date(2027, 4, 13))), self.rooms[:3]
        )

    def test_capacity_counts_each_room_once_and_never_overrides_conflicts(self):
        def select(rooms, people):
            query = {**self.dates, "room_id": [room.pk for room in rooms], "headcount": people}
            return self.client.get(self.url, query).json()["selection"]

        first, second, _, offline = self.rooms
        self.assertEqual(select([first, second], 3), {
            "available": True, "capacity": 3, "requires_capacity_override": False,
        })
        self.assertEqual(select([first, second, first], 4), {
            "available": True, "capacity": 3, "requires_capacity_override": True,
        })
        self.stay(room=first)
        for blocked in (first, offline, self.foreign):
            self.assertEqual(select([second, blocked], 10), {
                "available": False, "capacity": None, "requires_capacity_override": False,
            })

    def test_invalid_queries(self):
        for change in [
            {"arrival": "bad"}, {"departure": "2027-04-10"}, {"departure": "2027-04-09"},
            {"room_id": 1}, {"headcount": 2}, {"headcount": 0, "room_id": 1},
        ]:
            with self.subTest(change=change):
                self.assertEqual(self.client.get(self.url, {**self.dates, **change}).status_code, 400)
        self.assertEqual(self.client.get(self.url).status_code, 400)

    def test_database_and_model_reject_cross_hotel_links(self):
        foreign_booking = self.other.reservations.create(first_name="Alex", last_name="Park", phone="1234567", headcount=1)
        for record in [
            BookedRoom(hotel=self.hotel, room=self.foreign, reservation=self.booking,
                       status=StayStatus.PENDING, agreed_amount=0, **self.dates),
            BookedRoom(hotel=self.hotel, room=self.rooms[0], reservation=foreign_booking,
                       status=StayStatus.PENDING, agreed_amount=0, **self.dates),
        ]:
            with self.assertRaises(ValidationError):
                record.full_clean()
            with self.assertRaises(IntegrityError), transaction.atomic():
                record.save()
