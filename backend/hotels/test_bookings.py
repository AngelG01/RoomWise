from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone as dt_timezone
from unittest.mock import patch
from decimal import Decimal
from threading import Barrier
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.db import connections
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import BookedRoom, Hotel, Reservation


class BookingTests(TransactionTestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_user("test@example.com")
        self.hotel = Hotel.objects.create(owner=self.owner, name="Park")
        self.room = self.hotel.rooms.create(
            number="101", room_type=self.hotel.room_types.first(),
            max_occupancy=2, nightly_rate_override="80.25",
        )
        self.url = f"/api/v1/hotels/{self.hotel.pk}/reservations/"
        self.stay = {"room_id": self.room.pk, "arrival": "2027-05-01", "departure": "2027-05-04"}
        self.second = self.hotel.rooms.create(
            number="102", room_type=self.room.room_type, max_occupancy=2, nightly_rate_override="80.25",
        )
        self.pair = [self.stay, {**self.stay, "room_id": self.second.pk}]
        self.data = {
            "first_name": "Ana", "last_name": "Park", "phone": "+359 88 000 0000",
            "internal_notes": "Quiet room", "rooms": [self.stay], "headcount": 2,
            "status": "confirmed", "expected_total": "240.75", "request_key": str(uuid4()),
        }
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(self.owner)
        token = self.client.get("/api/v1/auth/csrf/").json()["csrfToken"]
        self.client.credentials(HTTP_X_CSRFTOKEN=token)

    def post(self, **changes):
        return self.client.post(self.url, {**self.data, **changes}, format="json")

    def test_hotel_local_date_applies_to_every_room_and_quote(self):
        # After midnight in Sofia while UTC is still on April 30.
        with patch("hotels.bookings.timezone") as clock:
            clock.now.return_value = datetime(2027, 4, 30, 22, tzinfo=dt_timezone.utc)
            past = {**self.pair[1], "arrival": "2027-04-30"}
            result = self.post(rooms=[self.stay, past], expected_amounts=["240.75", "321"])
            self.assertEqual(result.status_code, 400)
            self.assertEqual(result.json()["errors"]["rooms"]["code"], "past_arrival")
            self.assertEqual(self.client.post(self.url + "quote/", {"rooms": [past]}, format="json").status_code, 400)
            self.assertFalse(Reservation.objects.exists())
            self.assertEqual(self.post().status_code, 201)

    def test_cancel_releases_all_rooms_and_preserves_history_on_retry(self):
        pk = self.post(rooms=self.pair, expected_amounts=["240.75"] * 2, expected_total="481.50").json()["id"]
        url = f"{self.url}{pk}/cancel/"
        version = self.client.get(self.url).json()["results"][0]["version"]
        self.assertEqual(self.client.post(url, {"version": version}).status_code, 204)
        cancelled = self.client.get(self.url, {"status": "cancelled"}).json()["results"][0]
        self.assertEqual(cancelled["total"], "481.50")
        self.assertEqual(len(cancelled["rooms"]), 2)
        stamp = cancelled["rooms"][0]["cancelled_at"]
        self.assertTrue(stamp)
        self.assertEqual(stamp, cancelled["rooms"][1]["cancelled_at"])
        for stay in self.pair:
            self.assertEqual(self.post(rooms=[stay], request_key=str(uuid4())).status_code, 201)
        self.assertEqual(self.client.post(url, {"version": version}).status_code, 204)
        self.assertEqual(BookedRoom.objects.filter(status="confirmed").count(), 2)
        self.assertEqual(self.client.get(self.url).json()["results"][0], cancelled)

    def test_partial_cancellation_releases_only_selected_room_and_keeps_payment(self):
        pk = self.post(rooms=self.pair, expected_amounts=["240.75"] * 2, expected_total="481.50").json()["id"]
        booking = Reservation.objects.get(pk=pk)
        booking.payments.create(amount="400.00", received_on=timezone.localdate(), method="cash",
                                kind="deposit", currency=self.hotel.currency, request_key=uuid4())
        url = f"{self.url}{pk}/"
        before = self.client.get(url).json()
        data = {"version": before["version"], "assignment_ids": [before["rooms"][0]["assignment_id"]]}
        for _ in range(2):
            self.assertEqual(self.client.post(url + "cancel/", data, format="json").status_code, 204)
        after = self.client.get(url).json()
        self.assertEqual([r["status"] for r in after["rooms"]], ["cancelled", "confirmed"])
        self.assertEqual(after["total"], "240.75")
        self.assertEqual(after["payment"]["received"], "400.00")
        self.assertEqual(after["payment"]["excess"], "159.25")
        self.assertFalse(booking.refunds.exists())
        self.assertEqual(self.post(request_key=str(uuid4())).status_code, 201)
        self.assertEqual(self.post(rooms=[self.pair[1]], request_key=str(uuid4())).status_code, 409)
        edit = {**self.data, "version": after["version"], "rooms": [self.pair[1]], "phone": "123456"}
        del edit["request_key"]
        result = self.client.patch(url, edit, format="json")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["total"], "240.75")
        self.assertEqual(self.client.get(url).json()["rooms"][0], after["rooms"][0])

    def test_partial_cancellation_is_atomic_and_rejects_invalid_selections(self):
        pk = self.post(rooms=self.pair, expected_amounts=["240.75"] * 2, expected_total="481.50").json()["id"]
        url = f"{self.url}{pk}/"
        first, second = BookedRoom.objects.order_by("pk")
        first.status = "checked_in"
        first.save()
        version = self.client.get(url).json()["version"]
        def cancel(ids, token=version):
            return self.client.post(url + "cancel/", {"assignment_ids": ids, "version": token}, format="json")
        for ids in ([], [second.pk, second.pk], [second.pk, second.pk + 100]):
            self.assertEqual(cancel(ids).status_code, 400)
        self.assertEqual(cancel([second.pk], "stale").status_code, 409)
        self.assertEqual(cancel([first.pk, second.pk]).status_code, 409)
        self.assertEqual(self.client.get(url).json()["version"], version)
        self.assertEqual(cancel([second.pk]).status_code, 204)
        self.assertEqual(self.client.get(url).json()["rooms"][0]["status"], "checked_in")

    def test_cancel_pending_keeps_unrelated_booking_and_checks_access(self):
        pk = self.post(status="pending").json()["id"]
        self.post(rooms=self.pair[1:], request_key=str(uuid4()))
        version = self.client.get(self.url).json()["results"][0]["version"]
        url = f"{self.url}{pk}/cancel/"
        other = Hotel.objects.create(owner=self.owner, name="Other")
        wrong = f"/api/v1/hotels/{other.pk}/reservations/{pk}/cancel/"
        self.assertEqual(self.client.post(wrong, {"version": version}).status_code, 404)
        self.assertEqual(self.client.post(url, {}).status_code, 400)
        self.assertEqual(self.client.post(url, {"version": "outdated"}).status_code, 409)
        self.assertEqual(self.client.post(url, {"version": version}).status_code, 204)
        self.assertEqual(BookedRoom.objects.get(room=self.second).status, "confirmed")
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.client.post(url, {"version": version}).status_code, 404)

    def test_cannot_cancel_active_or_completed_stays(self):
        pk = self.post().json()["id"]
        for status in ("checked_in", "checked_out"):
            BookedRoom.objects.update(status=status)
            version = self.client.get(self.url).json()["results"][0]["version"]
            result = self.client.post(f"{self.url}{pk}/cancel/", {"version": version})
            self.assertEqual(result.status_code, 409)
            self.assertEqual(BookedRoom.objects.get().status, status)
            self.assertIsNone(BookedRoom.objects.get().cancelled_at)

    def test_edit_confirm_and_reject_stale_update(self):
        pk = self.post(status="pending").json()["id"]
        version = self.client.get(self.url).json()["results"][0]["version"]
        self.room.nightly_rate_override = 100
        self.room.save()
        data = {**self.data, "version": version, "phone": "123456"}
        del data["request_key"]
        url = f"{self.url}{pk}/"
        self.assertEqual(self.client.patch(url, data, format="json").status_code, 200)
        self.assertEqual(Reservation.objects.get().phone, "123456")
        self.assertEqual(BookedRoom.objects.get().status, "confirmed")
        self.assertEqual(BookedRoom.objects.get().agreed_amount, Decimal("240.75"))
        self.assertEqual(self.client.patch(url, data, format="json").json()["code"], "stale_booking")

    def test_conflicting_move_preserves_original(self):
        pk = self.post().json()["id"]
        version = self.client.get(self.url).json()["results"][0]["version"]
        self.assertEqual(self.post(rooms=self.pair[1:], request_key=str(uuid4())).status_code, 201)
        data = {**self.data, "version": version, "rooms": self.pair[1:], "phone": "123456"}
        url = f"{self.url}{pk}/"
        self.assertEqual(self.client.patch(url, data, format="json").status_code, 409)
        self.assertEqual(Reservation.objects.get(pk=pk).phone, self.data["phone"])
        self.assertEqual(BookedRoom.objects.get(reservation_id=pk).room_id, self.room.pk)
        data["rooms"] = [{**self.stay, "arrival": "2027-05-04", "departure": "2027-05-07"}]
        self.assertEqual(self.client.patch(url, data, format="json").status_code, 200)
        self.assertEqual(str(BookedRoom.objects.get(reservation_id=pk).arrival), "2027-05-04")

    def test_calendar_details_include_all_rooms_and_require_hotel_access(self):
        pk = self.post(rooms=self.pair, expected_amounts=["240.75"] * 2, expected_total="481.50").json()["id"]
        url = f"{self.url}{pk}/"
        response = self.client.get(url)
        self.assertIn("no-store", response["Cache-Control"])
        self.assertEqual(response.json(), self.client.get(self.url).json()["results"][0])
        self.assertEqual(len(response.json()["rooms"]), 2)
        other = Hotel.objects.create(owner=self.owner, name="Other")
        self.assertEqual(self.client.get(f"/api/v1/hotels/{other.pk}/reservations/{pk}/").status_code, 404)
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.get(url).status_code, 403)

    def test_list_filters_same_stay_and_returns_whole_booking(self):
        self.assertEqual(self.post(rooms=self.pair, expected_amounts=["240.75"] * 2,
                                   expected_total="481.50").status_code, 201)
        result = self.client.get(self.url, {"date": "2027-05-01", "status": "confirmed"}).json()
        self.assertEqual(result["count"], 1)
        item = result["results"][0]
        self.assertEqual([room["number"] for room in item["rooms"]], ["101", "102"])
        self.assertEqual(item["internal_notes"], "Quiet room")
        self.assertEqual(item["total"], "481.50")
        self.assertNotIn("request_key", item)
        for filters in [{"date": "2027-05-04"}, {"status": "pending"}]:
            self.assertEqual(self.client.get(self.url, filters).json()["count"], 0)
        BookedRoom.objects.filter(room=self.second).update(status="cancelled", arrival="2027-05-02")
        filters = {"date": "2027-05-01", "status": "cancelled"}
        self.assertEqual(self.client.get(self.url, filters).json()["count"], 0)

    def test_list_scope_expiry_and_invalid_filters(self):
        self.assertEqual(self.post(status="pending").status_code, 201)
        Reservation.objects.update(pending_deadline=timezone.now() - timedelta(hours=1))
        self.assertEqual(self.client.get(self.url, {"status": "pending"}).json()["count"], 0)
        expired = self.client.get(self.url, {"status": "expired"}).json()["results"]
        self.assertEqual(expired[0]["rooms"][0]["status"], "expired")
        for query in [{"date": "bad"}, {"status": "unknown"}]:
            self.assertEqual(self.client.get(self.url, query).status_code, 400)
        other = Hotel.objects.create(owner=self.owner, name="Other")
        self.assertEqual(self.client.get(f"/api/v1/hotels/{other.pk}/reservations/").json()["count"], 0)
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.client.get(self.url).status_code, 404)

    def test_confirmed_price_is_preserved_and_retry_returns_same_booking(self):
        result = self.post()
        self.assertEqual(result.status_code, 201)
        self.room.nightly_rate_override = 100
        self.room.save()
        self.assertEqual(self.post().json(), result.json())
        self.assertEqual(self.post(headcount=1).status_code, 409)
        self.assertEqual(Reservation.objects.count(), 1)
        self.assertEqual(BookedRoom.objects.get().agreed_amount, Decimal("240.75"))
        self.assertEqual(self.post(request_key=str(uuid4())).json()["code"], "room_unavailable")

    def test_pending_deadline_custom_total_and_capacity(self):
        deadline = timezone.now() + timedelta(days=1)
        self.assertEqual(self.post(headcount=3).json()["code"], "capacity_override_required")
        self.assertEqual(self.post(expected_total="150").json()["code"], "price_changed")
        self.assertEqual(self.post(pending_deadline=deadline.isoformat()).status_code, 400)
        self.assertEqual(self.post(status="pending", pending_deadline="2000-01-01T00:00:00Z").status_code, 400)
        self.assertFalse(Reservation.objects.exists())
        response = self.post(status="pending", pending_deadline=deadline.isoformat(),
                             total="0", expected_total="0", headcount=3, capacity_override=True)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Reservation.objects.get().pending_deadline, deadline)
        self.assertEqual(BookedRoom.objects.get().agreed_amount, 0)
        self.assertEqual(self.post(request_key=str(uuid4()), capacity_override=True).status_code, 409)

    def test_indefinite_hold_blocks_overlap_but_allows_turnover(self):
        self.assertEqual(self.post(status="pending").status_code, 201)
        self.assertIsNone(Reservation.objects.get().pending_deadline)
        self.assertEqual(self.post(request_key=str(uuid4())).status_code, 409)
        next_stay = {**self.stay, "arrival": "2027-05-04", "departure": "2027-05-07", "nightly_rate": "90"}
        self.assertEqual(self.post(request_key=str(uuid4()), rooms=[next_stay], expected_total="270").status_code, 201)

    def test_rejects_mismatched_rooms_invalid_data_and_unauthorized_writes(self):
        other = Hotel.objects.create(owner=self.owner, name="Park")
        room = other.rooms.create(number="101", room_type=other.room_types.first(), max_occupancy=2)
        for changes in [
            {"first_name": " "}, {"last_name": ""}, {"phone": "letters"}, {"internal_notes": "x" * 2001},
            {"rooms": [{**self.stay, "room_id": room.pk}]},
            {"status": "checked_in"}, {"rooms": [self.stay, self.stay]}, {"headcount": 0},
            {"rooms": [{**self.stay, "arrival": self.stay["departure"]}]},
        ]:
            self.assertEqual(self.post(**changes).status_code, 400)
        self.client.credentials()
        self.assertEqual(self.post().status_code, 403)
        self.client.logout()
        self.assertEqual(self.post().status_code, 403)
        self.client.force_authenticate(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.post().status_code, 404)
        self.assertFalse(Reservation.objects.exists())

    def test_two_rooms_share_guest_and_preserve_every_cent_on_retry(self):
        values = dict(rooms=self.pair, headcount=4, total="300.01", expected_total="300.01",
                      expected_amounts=["150.01", "150.00"])
        self.assertEqual(self.post(**{**values, "headcount": 5}).json()["code"], "capacity_override_required")
        self.assertEqual(self.post(**{**values, "expected_amounts": ["150", "150.01"]}).status_code, 409)
        response = self.post(**values)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), self.post(**values).json())
        reservation = Reservation.objects.get()
        self.assertEqual(reservation.first_name, "Ana")
        self.assertEqual(reservation.last_name, "Park")
        self.assertEqual(reservation.phone, self.data["phone"])
        self.assertEqual(reservation.internal_notes, "Quiet room")
        self.assertEqual(reservation.headcount, 4)
        self.assertEqual(list(reservation.booked_rooms.order_by("pk").values_list("agreed_amount", flat=True)),
                         [Decimal("150.01"), Decimal("150.00")])

    def test_different_dates_and_zero_rate_fallback(self):
        rooms = [{**stay, "nightly_rate": "0"} for stay in self.pair]
        rooms[1]["arrival"] = "2027-05-03"
        result = self.post(rooms=rooms, total="100", expected_total="100", expected_amounts=["75", "25"])
        self.assertEqual(result.status_code, 201)
        self.assertEqual(result.json()["rooms"][1]["arrival"], "2027-05-03")
        self.assertEqual(result.json()["rooms"][1]["agreed_amount"], "25.00")

    def test_blocked_second_room_leaves_first_room_free(self):
        self.assertEqual(self.post(rooms=[self.pair[1]]).status_code, 201)
        result = self.post(request_key=str(uuid4()), rooms=self.pair, expected_total="481.50",
                           expected_amounts=["240.75", "240.75"])
        self.assertEqual(result.status_code, 409)
        self.assertFalse(self.room.assignments.exists())
        self.assertEqual(Reservation.objects.count(), 1)

    def test_same_contact_can_book_again_without_sharing_notes(self):
        self.assertEqual(self.post().status_code, 201)
        next_booking = {**self.data, "request_key": str(uuid4()), "rooms": [self.pair[1]]}
        del next_booking["internal_notes"]
        self.assertEqual(self.client.post(self.url, next_booking, format="json").status_code, 201)
        self.assertEqual(list(Reservation.objects.order_by("pk").values_list("internal_notes", flat=True)),
                         ["Quiet room", ""])
        self.assertEqual(self.client.get(f"/api/v1/hotels/{self.hotel.pk}/guests/").status_code, 404)

    def test_simultaneous_confirmations_only_one_can_win(self):
        self.assert_one_winner([self.stay], "240.75")

    def test_competing_multi_room_requests_never_split_rooms(self):
        self.assert_one_winner(self.pair, "481.50")

    def assert_one_winner(self, rooms, total):
        barrier = Barrier(2, timeout=10)

        def reserve(stays):
            try:
                client = APIClient()
                client.force_authenticate(self.owner)
                data = {
                    **self.data, "request_key": str(uuid4()), "rooms": stays,
                    "expected_total": total, "expected_amounts": ["240.75"] * len(stays),
                }
                barrier.wait()
                return client.post(self.url, data, format="json").status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            codes = list(pool.map(reserve, [rooms, rooms[::-1]]))
        self.assertCountEqual(codes, [201, 409])
        self.assertEqual(Reservation.objects.count(), 1)
        self.assertEqual(BookedRoom.objects.count(), len(rooms))
