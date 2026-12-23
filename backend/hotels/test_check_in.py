from datetime import timedelta
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import Hotel


class CheckInTests(TestCase):
    def setUp(self):
        owner = get_user_model().objects.create_user("owner@example.com")
        self.hotel = Hotel.objects.create(name="Park", owner=owner, time_zone="Pacific/Kiritimati")
        self.today = timezone.localdate(timezone=ZoneInfo(self.hotel.time_zone))
        self.booking = self.hotel.reservations.create(first_name="Ana", last_name="Park", headcount=2, phone="123")
        self.stays = []
        for number in ("101", "102"):
            room = self.hotel.rooms.create(number=number, room_type=self.hotel.room_types.first(), max_occupancy=2)
            self.stays.append(self.booking.booked_rooms.create(
                hotel=self.hotel, room=room, arrival=self.today, departure=self.today + timedelta(days=2),
                status="confirmed", agreed_amount=100,
            ))
        self.url = f"/api/v1/hotels/{self.hotel.pk}/reservations/{self.booking.pk}/"
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(owner)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get("/api/v1/auth/csrf/").json()["csrfToken"])

    def submit(self, ids, overrides=(), version=None):
        data = {"assignment_ids": ids, "dirty_overrides": overrides,
                "version": version or self.client.get(self.url).json()["version"]}
        return self.client.post(self.url + "check-in/", data, format="json")

    def checkout(self, departures, reviewed=True, version=None):
        data = {"departures": departures, "payment_reviewed": reviewed,
                "version": version or self.client.get(self.url).json()["version"]}
        return self.client.post(self.url + "check-out/", data, format="json")

    def transfer_setup(self):
        source = self.stays[0]
        self.assertEqual(self.submit([source.pk]).status_code, 204)
        room = self.hotel.rooms.create(number="205", room_type=source.room.room_type, max_occupancy=2)
        return room, {"assignment_id": source.pk, "version": self.client.get(self.url).json()["version"]}

    def test_round_trip_transfer_keeps_history_and_payment(self):
        from uuid import uuid4

        self.booking.payments.create(amount="30.00", received_on=self.today, method="cash", kind="deposit",
                                     currency=self.hotel.currency, request_key=uuid4())
        room, data = self.transfer_setup()
        url = self.url + "transfer/"
        self.assertEqual([r["id"] for r in self.client.post(url, data, format="json").json()["rooms"]], [room.pk])
        data["room_id"] = room.pk
        self.assertEqual(self.client.post(url, data, format="json").status_code, 204)
        self.assertEqual(self.client.post(url, data, format="json").status_code, 409)
        current = self.client.get(self.url).json()
        old, _, new = current["rooms"]
        self.assertEqual(old["transferred_to"], new["assignment_id"])
        self.assertEqual(old["checked_out_at"], new["checked_in_at"])
        self.assertEqual(old["charge"], "0.00")
        dashboard = self.client.get(f"/api/v1/hotels/{self.hotel.pk}/dashboard/").json()
        self.assertEqual(dashboard["in_house"][0]["room"], "205")
        self.assertEqual(dashboard["activity"][0]["event"], "transfer")
        back = {"version": current["version"], "assignment_id": new["assignment_id"], "room_id": self.stays[0].room_id}
        self.assertEqual(self.client.post(url, back, format="json").json()["code"], "dirty_room")
        self.assertEqual(self.client.post(url, {**back, "dirty_override": True}, format="json").status_code, 204)
        final = self.client.get(self.url).json()
        self.assertEqual(final["total"], "200.00")
        self.assertEqual(final["payment"]["outstanding"], "170.00")
        self.assertEqual(final["rooms"][-1]["number"], "101")
        room.refresh_from_db()
        self.assertEqual(room.housekeeping_status, "dirty")

    def test_transfer_checks_capacity_conflicts_and_hotel(self):
        room, data = self.transfer_setup()
        url = self.url + "transfer/"
        foreign = Hotel.objects.create(name="Park", owner=self.hotel.owner)
        other = foreign.rooms.create(number="205", room_type=foreign.room_types.first(), max_occupancy=2)
        for target in [other, self.stays[0].room, self.stays[1].room]:
            self.assertEqual(self.client.post(url, {**data, "room_id": target.pk}, format="json").status_code, 409)
        self.booking.headcount = 5
        self.booking.save()
        data.update(version=self.client.get(self.url).json()["version"], room_id=room.pk)
        self.assertEqual(self.client.post(url, data, format="json").json()["code"], "over_capacity")
        conflict = self.hotel.reservations.create(first_name="Jo", last_name="Park", headcount=2, phone="123")
        conflict.booked_rooms.create(hotel=self.hotel, room=room, status="pending", agreed_amount=50,
                                     arrival=self.today + timedelta(days=1), departure=self.today + timedelta(days=2))
        data["capacity_override"] = True
        self.assertEqual(self.client.post(url, data, format="json").json()["code"], "unavailable")
        self.assertEqual(self.client.get(self.url).json()["version"], data["version"])

    def test_transfer_mid_stay_splits_cents(self):
        room, data = self.transfer_setup()
        with patch("django.utils.timezone.now", return_value=timezone.now() + timedelta(days=1)):
            response = self.client.post(self.url + "transfer/", {**data, "room_id": room.pk}, format="json")
            self.assertEqual(response.status_code, 204)
            rows = self.client.get(self.url).json()["rooms"]
            self.assertEqual([r["charge"] for r in rows], ["50.00", "100.00", "50.00"])

    def extension(self, stay):
        self.assertEqual(self.submit([stay.pk]).status_code, 204)
        stay.room.nightly_rate_override = "65.25"
        stay.room.save()
        return {"assignment_id": stay.pk, "version": self.client.get(self.url).json()["version"],
                "departure": stay.departure + timedelta(days=2), "currency": self.hotel.currency}

    def test_extension_preserves_price_and_other_rooms_and_rejects_replay(self):
        a, b = self.stays
        data = self.extension(a)
        url = self.url + "extend/"
        self.assertEqual(self.client.post(url, data, format="json").json(), {
            "nights": 2, "rate": "65.25", "extra": "130.50", "total": "330.50",
        })
        self.assertEqual(self.client.get(self.url).json()["version"], data["version"])
        for update in ({"assignment_id": b.pk}, {"departure": a.departure}, {"confirm_extra": "99.00"}):
            self.assertIn(self.client.post(url, {**data, **update}, format="json").status_code, (400, 409))
        data["confirm_extra"] = "130.50"
        self.assertEqual(self.client.post(url, data, format="json").status_code, 204)
        self.assertEqual(self.client.post(url, data, format="json").status_code, 409)
        result = self.client.get(self.url).json()
        self.assertEqual(result["payment"]["outstanding"], "330.50")
        self.assertEqual([r["departure"] for r in result["rooms"]], [str(data["departure"]), str(b.departure)])

    def test_extension_rechecks_inventory_after_preview(self):
        a, b = self.stays
        data = self.extension(a)
        url = self.url + "extend/"
        extra = self.client.post(url, data, format="json").json()["extra"]
        other = self.hotel.reservations.create(first_name="Jo", last_name="Park", headcount=1, phone="123")
        other.booked_rooms.create(hotel=self.hotel, room=a.room, arrival=a.departure,
                                  departure=data["departure"], status="confirmed", agreed_amount=50)
        response = self.client.post(url, {**data, "confirm_extra": extra}, format="json")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["alternatives"], [{"number": b.room.number, "max_occupancy": 2}])
        self.assertEqual(self.client.get(self.url).json()["version"], data["version"])

    def test_occupancy_closes_each_local_day_without_dashboard_visits(self):
        a, b = self.stays
        url = f"/api/v1/hotels/{self.hotel.pk}/"
        self.assertEqual(self.submit([a.pk]).status_code, 204)
        self.assertEqual(self.submit([b.pk]).status_code, 204)
        self.assertEqual(self.hotel.occupancy_snapshots.count(), 1)
        now = timezone.now()
        with patch("django.utils.timezone.now", return_value=now + timedelta(days=2)):
            self.assertEqual(self.checkout([{
                "assignment_id": a.pk, "basis": "original", "amount": "100.00",
            }]).status_code, 204)
            response = self.client.patch(url + f"rooms/{a.room_id}/", {"housekeeping_status": "out_of_service"}, format="json")
            self.assertEqual(response.status_code, 200)
        with patch("django.utils.timezone.now", return_value=now + timedelta(days=3)):
            data = self.client.get(url + "dashboard/").json()
            self.assertEqual(data["local_date"], str(self.today + timedelta(days=3)))
            self.assertEqual(data["occupancy_history"], {
                str(self.today): {"occupied": 2, "in_service": 2},
                str(self.today + timedelta(days=1)): {"occupied": 2, "in_service": 2},
                str(self.today + timedelta(days=2)): {"occupied": 1, "in_service": 1},
            })
        with patch("django.utils.timezone.now", return_value=now + timedelta(days=10)):
            data = self.client.get(url + "dashboard/").json()
            self.assertEqual(len(data["occupancy_history"]), 6)
            self.assertEqual(data["occupancy_history"][str(self.today + timedelta(days=4))]["in_service"], 1)

    def test_dashboard_tracks_actual_check_in_and_checkout(self):
        a, b = self.stays
        url = f"/api/v1/hotels/{self.hotel.pk}/dashboard/"
        before = self.client.get(url).json()
        self.assertEqual(before["statistics"]["available"], 0)
        self.assertEqual(before["statistics"]["occupied"], 0)
        self.assertEqual(before["in_house"], [])
        self.assertEqual(self.submit([a.pk]).status_code, 204)
        data = self.client.get(url).json()
        self.assertEqual(data["statistics"]["occupied"], 1)
        self.assertEqual(data["in_house"], [{
            "id": a.pk, "room": "101", "name": "Ana Park", "departure": str(a.departure),
        }])
        self.assertEqual(data["activity"][0]["event"], "checked_in_at")
        other = Hotel.objects.create(owner=self.hotel.owner, name="Park")
        isolated = self.client.get(f"/api/v1/hotels/{other.pk}/dashboard/").json()
        self.assertEqual(isolated["in_house"], [])
        self.assertEqual(isolated["activity"], [])
        self.assertEqual(self.checkout([{"assignment_id": a.pk, "basis": "original", "amount": "100"}]).status_code, 204)
        after = self.client.get(url).json()
        self.assertEqual(after["statistics"]["occupied"], 0)
        self.assertEqual(after["statistics"]["available"], 1)
        self.assertEqual(after["in_house"], [])
        self.assertEqual([e["event"] for e in after["activity"]], ["checked_out_at", "checked_in_at"])

    def test_partial_checkout_and_rebooking(self):
        a, b = self.stays
        self.submit([a.pk, b.pk])
        choices = [{"assignment_id": a.pk, "basis": "original", "amount": "100.00"}]
        version = self.client.get(self.url).json()["version"]
        self.assertEqual(self.checkout(choices, reviewed=False).status_code, 400)
        self.assertEqual(self.checkout(choices).status_code, 204)
        self.assertEqual(self.checkout(choices, version=version).status_code, 409)
        self.assertEqual(self.checkout(choices).status_code, 409)
        a.refresh_from_db()
        b.refresh_from_db()
        self.assertIsNotNone(a.checked_out_at)
        self.assertEqual(a.room.housekeeping_status, "dirty")
        self.assertEqual(b.status, "checked_in")
        self.assertEqual(b.room.housekeeping_status, "clean")
        url = f"/api/v1/hotels/{self.hotel.pk}/"
        calendar = self.client.get(url + "calendar/", {"start": self.today, "days": 7}).json()
        self.assertEqual([s["room_id"] for s in calendar["stays"]], [b.room_id])
        available = self.client.get(url + "availability/", {
            "arrival": self.today, "departure": self.today + timedelta(days=1),
        }).json()
        self.assertEqual([room["id"] for room in available["rooms"]], [a.room_id])

    def test_checkout_batch_charges_and_history(self):
        a, b = self.stays
        self.booking.booked_rooms.update(
            arrival=self.today - timedelta(days=1), status="checked_in",
            checked_in_at=timezone.now() - timedelta(days=1),
        )
        choices = [
            {"assignment_id": a.pk, "basis": "actual", "amount": "33.33"},
            {"assignment_id": b.pk, "basis": "custom", "amount": "55.00"},
        ]
        self.assertEqual(self.checkout(choices).status_code, 204)
        result = self.client.get(self.url).json()
        self.assertEqual(result["total"], "88.33")
        for room in result["rooms"]:
            self.assertEqual(room["status"], "checked_out")
            self.assertEqual(room["agreed_amount"], "100.00")
        self.assertEqual(self.hotel.rooms.filter(housekeeping_status="dirty").count(), 2)

    def test_checkout_validation_is_atomic(self):
        a, b = self.stays
        self.submit([a.pk])
        choices = [{"assignment_id": s.pk, "basis": "original", "amount": "100"} for s in self.stays]
        self.assertEqual(self.checkout(choices).status_code, 409)
        self.assertEqual(self.checkout([{**choices[0], "amount": "0"}]).status_code, 409)
        self.assertEqual(self.checkout([{**choices[0], "assignment_id": 999999}]).status_code, 400)
        self.assertEqual(self.hotel.rooms.filter(housekeeping_status="dirty").count(), 0)
        self.assertFalse(self.booking.booked_rooms.filter(status="checked_out").exists())
        version = self.client.get(self.url).json()["version"]
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.checkout(choices, version=version).status_code, 404)

    def test_partial_and_remaining_arrivals(self):
        a, b = self.stays
        version = self.client.get(self.url).json()["version"]
        self.assertEqual(self.submit([a.pk]).status_code, 204)
        rooms = self.client.get(self.url).json()["rooms"]
        self.assertTrue(rooms[0]["checked_in_at"])
        self.assertEqual(rooms[1]["status"], "confirmed")
        self.assertEqual(self.submit([b.pk], version=version).status_code, 409)
        self.assertEqual(self.submit([a.pk]).status_code, 409)
        self.assertEqual(self.submit([b.pk]).status_code, 204)

    def test_dirty_override_and_atomic_batch(self):
        a, b = self.stays
        self.hotel.rooms.filter(pk=b.room_id).update(housekeeping_status="dirty")
        self.assertEqual(self.submit([a.pk, b.pk], [a.pk]).json()["code"], "dirty_room")
        self.assertEqual(self.booking.booked_rooms.filter(status="confirmed").count(), 2)
        self.assertEqual(self.submit([a.pk, b.pk], [b.pk]).status_code, 204)
        self.assertEqual(self.booking.booked_rooms.filter(status="checked_in").count(), 2)

    def test_blocked_rooms_and_booking_states(self):
        a, b = self.stays
        for state in ("cleaning", "out_of_service"):
            self.hotel.rooms.filter(pk=a.room_id).update(housekeeping_status=state)
            self.assertEqual(self.submit([a.pk], [a.pk]).status_code, 409)
        for status in ("pending", "cancelled", "checked_out"):
            self.booking.booked_rooms.filter(pk=b.pk).update(status=status)
            self.assertEqual(self.submit([b.pk]).status_code, 409)
        self.booking.booked_rooms.filter(pk=b.pk).update(status="confirmed", arrival=self.today + timedelta(days=1))
        self.assertEqual(self.submit([b.pk]).json()["code"], "early")
        self.booking.booked_rooms.filter(pk=b.pk).update(arrival=self.today - timedelta(days=2), departure=self.today)
        self.assertEqual(self.submit([b.pk]).json()["code"], "ended")

    def test_previous_guest_must_leave_and_owner_must_match(self):
        a, b = self.stays
        self.booking.booked_rooms.filter(pk=b.pk).update(
            room_id=a.room_id, arrival=self.today - timedelta(days=1), departure=self.today, status="checked_in",
        )
        self.assertEqual(self.submit([a.pk]).json()["code"], "occupied")
        self.assertEqual(self.submit([a.pk, 999999]).status_code, 400)
        version = self.client.get(self.url).json()["version"]
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.submit([a.pk], version=version).status_code, 404)
