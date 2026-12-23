from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from .models import Hotel, RoomType


class RoomTypeTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        owner = get_user_model().objects.create_user("owner@example.com")
        cls.hotel = Hotel.objects.create(owner=owner, name="Hotel Rila")
        cls.other = Hotel.objects.create(owner=owner, name="Hotel Park")

    def test_hotels_can_use_the_same_name_at_independent_rates(self):
        suite = self.hotel.room_types.get(name="Suite")
        suite.default_nightly_rate = Decimal("125.49")
        suite.save()
        self.assertEqual(self.hotel.room_types.get(name="Suite").default_nightly_rate, Decimal("125.49"))
        self.assertEqual(self.other.room_types.get(name="Suite").default_nightly_rate, Decimal("0.00"))

    def test_new_hotel_has_eight_independent_defaults(self):
        self.assertCountEqual(self.hotel.room_types.values_list("name", flat=True), [
            "Single Room", "Double Room", "Twin Room", "Triple Room",
            "Family Room", "Studio", "Apartment", "Suite",
        ])
        self.assertFalse(self.hotel.room_types.exclude(default_nightly_rate=0).exists())

    def test_hotel_update_preserves_renamed_and_removed_types(self):
        self.hotel.room_types.filter(name="Studio").update(name="Garden Studio")
        self.hotel.room_types.filter(name="Apartment").delete()
        self.hotel.city = "Sofia"
        self.hotel.save()
        self.assertEqual(self.hotel.room_types.count(), 7)
        self.assertTrue(self.hotel.room_types.filter(name="Garden Studio").exists())
        self.assertFalse(self.hotel.room_types.filter(name__in=["Studio", "Apartment"]).exists())

    def test_duplicate_names_fail_validation_and_database_writes(self):
        for original, duplicate in [("Loft", " loft "), ("Двойна", "ДВОЙНА")]:
            with self.subTest(name=original):
                self.hotel.room_types.create(name=original, default_nightly_rate=80)
                item = RoomType(hotel=self.hotel, name=duplicate, default_nightly_rate=95)
                with self.assertRaises(ValidationError):
                    item.full_clean()
                with self.assertRaises(IntegrityError), transaction.atomic():
                    item.save()

    def test_blank_names_and_negative_rates_are_rejected(self):
        for name, rate in [(" \t ", 50), ("Single", Decimal("-0.01"))]:
            with self.subTest(name=name):
                item = RoomType(hotel=self.hotel, name=name, default_nightly_rate=rate)
                with self.assertRaises(ValidationError):
                    item.full_clean()
                with self.assertRaises(IntegrityError), transaction.atomic():
                    item.save()

    def test_rate_requires_at_most_two_decimal_places(self):
        item = RoomType(hotel=self.hotel, name="Single", default_nightly_rate=Decimal("40.125"))
        with self.assertRaises(ValidationError) as error:
            item.full_clean()
        self.assertIn("default_nightly_rate", error.exception.message_dict)
