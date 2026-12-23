from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from .models import Hotel, HousekeepingStatus, Room


class RoomTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        owner = get_user_model().objects.create_user("rooms@example.com")
        cls.hotel = Hotel.objects.create(owner=owner, name="Rila")
        cls.other = Hotel.objects.create(owner=owner, name="Park")
        cls.suite = cls.hotel.room_types.get(name="Suite")
        cls.suite.default_nightly_rate = Decimal("125.50")
        cls.suite.save()
        cls.other_suite = cls.other.room_types.get(name="Suite")

    def room(self, **changes):
        fields = dict(hotel=self.hotel, room_type=self.suite, number="101A", max_occupancy=2)
        return Room(**{**fields, **changes})

    def assert_rejected(self, room):
        with self.assertRaises(ValidationError):
            room.full_clean()
        with self.assertRaises(IntegrityError), transaction.atomic():
            room.save()

    def test_room_numbers_are_unique_per_hotel(self):
        self.room().save()
        self.assert_rejected(self.room(number="101a"))
        self.room(hotel=self.other, room_type=self.other_suite).save()
        self.assertEqual(Room.objects.filter(number="101A").count(), 2)

    def test_room_type_must_belong_to_same_hotel_even_on_direct_update(self):
        self.assert_rejected(self.room(room_type=self.other_suite))
        room = self.room()
        room.save()
        with self.assertRaises(IntegrityError), transaction.atomic():
            Room.objects.filter(pk=room.pk).update(hotel=self.other)

    def test_invalid_details(self):
        for changes in [
            {"number": ""}, {"number": "   "}, {"number": "10\nA"}, {"number": " 101A "},
            {"max_occupancy": 0}, {"nightly_rate_override": Decimal("-0.01")},
            {"housekeeping_status": "occupied"},
        ]:
            with self.subTest(**changes):
                self.assert_rejected(self.room(**changes))

    def test_housekeeping_and_number_format(self):
        room = self.room(number="001Б")
        self.assertEqual(room.housekeeping_status, "clean")
        for status in HousekeepingStatus.values:
            room.housekeeping_status = status
            room.full_clean()
            room.save()
            room.refresh_from_db()
            self.assertEqual(room.housekeeping_status, status)
            self.assertEqual(room.number, "001Б")

    def test_rate_inheritance_and_explicit_zero(self):
        room = self.room()
        room.full_clean()
        room.save()
        self.assertEqual(room.nightly_rate, Decimal("125.50"))
        self.suite.default_nightly_rate = Decimal("130.75")
        self.suite.save()
        room.refresh_from_db()
        self.assertEqual(room.nightly_rate, Decimal("130.75"))
        for price in [Decimal("99.50"), Decimal("0.00")]:
            room.nightly_rate_override = price
            room.save()
            room.refresh_from_db()
            self.assertEqual(room.nightly_rate, price)
        room.nightly_rate_override = None
        self.assertEqual(room.nightly_rate, Decimal("130.75"))
