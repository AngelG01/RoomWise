import csv
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from uuid import uuid4
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import Hotel, Payment


class PaymentTests(TestCase):
    def setUp(self):
        owner = get_user_model().objects.create_user("owner@example.com")
        self.hotel = Hotel.objects.create(name="Park", owner=owner, time_zone="Pacific/Kiritimati")
        self.today = timezone.localdate(timezone=ZoneInfo(self.hotel.time_zone))
        self.booking = self.hotel.reservations.create(first_name="Ana", last_name="Park", headcount=2, phone="123")
        for number in ("101", "102"):
            room = self.hotel.rooms.create(number=number, room_type=self.hotel.room_types.first(), max_occupancy=2)
            self.booking.booked_rooms.create(
                hotel=self.hotel, room=room, arrival=self.today, departure=self.today + timedelta(days=2),
                status="confirmed", agreed_amount=250,
            )
        self.url = f"/api/v1/hotels/{self.hotel.pk}/reservations/{self.booking.pk}/"
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(owner)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get("/api/v1/auth/csrf/").json()["csrfToken"])
        self.fields = {
            "request_key": str(uuid4()), "version": self.client.get(self.url).json()["version"],
            "amount": "150.00", "kind": "deposit", "method": "bank_transfer",
            "received_on": str(self.today - timedelta(days=1)),
        }

    def pay(self, **changes):
        return self.client.post(self.url + "payments/", {**self.fields, **changes}, format="json")

    def test_hotel_history_is_scoped_paginated_and_lists_each_receipt_once(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/"
        self.pay()
        for _ in range(25):
            self.booking.payments.create(
                amount="1.25", currency="EUR", method="cash", kind="payment",
                received_on=self.today, request_key=uuid4(),
            )
        data = self.client.get(url).json()
        self.assertEqual(data["count"], 26)
        self.assertEqual(data["total"], "181.25")
        self.assertEqual(data["currency"], self.hotel.currency)
        self.assertEqual(len(data["results"]), 25)
        self.assertEqual(data["results"][0]["id"], self.booking.payments.first().pk)
        second = self.client.get(url, {"page": 2}).json()
        self.assertEqual(second["total"], data["total"])
        receipt, = second["results"]
        self.assertEqual(receipt["reservation_id"], self.booking.pk)
        self.assertEqual(receipt["guest"], "Ana Park")
        self.assertEqual(receipt["rooms"], ["101", "102"])
        self.assertEqual(receipt["kind"], "deposit")
        self.assertEqual(receipt["amount"], "150.00")
        self.assertNotIn("request_key", receipt)
        other = Hotel.objects.create(name="Park", owner=self.hotel.owner)
        empty = self.client.get(f"/api/v1/hotels/{other.pk}/payments/").json()
        self.assertEqual(empty["count"], 0)
        self.assertEqual(empty["total"], "0.00")
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.get(url).status_code, 403)

    def test_history_filters_received_dates_before_pagination(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/"
        yesterday = self.today - timedelta(days=1)
        self.pay()
        for _ in range(25):
            self.booking.payments.create(
                amount="1.25", currency="EUR", method="cash", kind="payment",
                received_on=self.today, request_key=uuid4(),
            )
        single = self.client.get(url, {"start": yesterday, "end": yesterday}).json()
        self.assertEqual(single["count"], 1)
        self.assertEqual(single["results"][0]["kind"], "deposit")
        self.assertEqual(self.client.get(url, {"start": self.today}).json()["count"], 25)
        self.assertEqual(self.client.get(url, {"end": yesterday}).json()["count"], 1)
        self.assertEqual(self.client.get(url, {"start": yesterday, "end": self.today}).json()["count"], 26)
        self.assertEqual(self.client.get(url, {"start": self.today, "end": yesterday}).status_code, 400)
        self.assertEqual(self.client.get(url, {"start": "invalid"}).status_code, 400)

    def test_csv_export_applies_filters_across_pages_and_checks_ownership(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/export/"
        self.pay()
        for _ in range(26):
            self.booking.payments.create(
                amount="1.25", currency="EUR", method="cash", kind="payment",
                received_on=self.today, request_key=uuid4(),
            )
        response = self.client.get(url, {"start": self.today, "method": "cash", "guest": "Park", "kind": "payment"})
        self.assertIn("attachment", response["Content-Disposition"])
        rows = list(csv.reader(StringIO(response.content.decode("utf-8-sig"))))
        self.assertEqual(len(rows), 27)
        self.assertEqual(len({r[0] for r in rows[1:]}), 26)
        self.assertEqual(rows[1][3:], ["Ana Park", "101, 102", "Payment", "Cash", "1.25", "EUR"])
        self.assertEqual(self.client.get(url, {"kind": "bad"}).status_code, 400)
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.get(url).status_code, 403)

    def test_csv_export_bulgarian_and_spreadsheet_text(self):
        self.pay()
        self.booking.first_name = '  =1+1; "Елена"'
        self.booking.save()
        self.hotel.rooms.filter(number="101").update(number="+123")
        response = self.client.get(f"/api/v1/hotels/{self.hotel.pk}/payments/export/", {"language": "bg"})
        self.assertTrue(response.content.startswith(b"\xef\xbb\xbf"))
        header, row = csv.reader(StringIO(response.content.decode("utf-8-sig")), delimiter=";")
        self.assertEqual(header[3], "Гост")
        self.assertEqual(row[3], "'  =1+1; \"Елена\" Park")
        self.assertEqual(row[4:], ["'+123, 102", "Депозит", "Банков превод", "150,00", "EUR"])

    def test_history_filters_type_before_totals_and_pagination(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/"
        self.pay()
        for _ in range(26):
            self.booking.payments.create(
                amount="1.25", currency="EUR", method="bank_transfer", kind="payment",
                received_on=self.today, request_key=uuid4(),
            )
        filters = {"guest": "Park", "method": "bank_transfer", "end": self.today}
        deposits = self.client.get(url, {**filters, "kind": "deposit"}).json()
        self.assertEqual(deposits["count"], 1)
        self.assertEqual(deposits["total"], "150.00")
        self.assertEqual(deposits["results"][0]["kind"], "deposit")
        regular = self.client.get(url, {**filters, "kind": "payment", "page": 2}).json()
        self.assertEqual(regular["count"], 26)
        self.assertEqual(regular["total"], "32.50")
        self.assertEqual(regular["results"][0]["kind"], "payment")
        self.assertEqual(self.client.get(url, filters).json()["total"], "182.50")
        self.assertEqual(self.client.get(url, {"kind": "invalid"}).status_code, 400)

    def test_history_combines_method_and_received_dates(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/"
        self.pay()
        for method in Payment.Method.values:
            self.booking.payments.create(
                amount="1.25", currency="EUR", method=method, kind="payment",
                received_on=self.today, request_key=uuid4(),
            )
        for method in Payment.Method.values:
            with self.subTest(method=method):
                result = self.client.get(url, {"method": method, "start": self.today}).json()
                self.assertEqual(result["count"], 1)
                self.assertEqual(result["total"], "1.25")
                self.assertEqual(result["results"][0]["method"], method)
        transfers = self.client.get(url, {"method": "bank_transfer"}).json()
        self.assertEqual(transfers["count"], 2)
        self.assertEqual(transfers["total"], "151.25")
        self.assertEqual(self.client.get(url, {"method": "invalid"}).status_code, 400)

    def test_history_guest_search_filters_receipts_and_totals_before_pagination(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/"
        self.pay()
        other = self.hotel.reservations.create(first_name="Елена", last_name="Петрова", phone="123", headcount=1)
        for index in range(27):
            other.payments.create(
                amount="1.25", currency="EUR", method="cash" if index < 26 else "card", kind="payment",
                received_on=self.today, request_key=uuid4(),
            )
        filters = {"guest": " ПЕТР   еле ", "method": "cash", "start": self.today, "page": 2}
        data = self.client.get(url, filters).json()
        self.assertEqual(data["count"], 26)
        self.assertEqual(data["total"], "32.50")
        self.assertEqual([r["guest"] for r in data["results"]], ["Елена Петрова"])
        self.assertEqual(self.client.get(url, {"guest": "par"}).json()["total"], "150.00")
        self.assertEqual(self.client.get(url, {"guest": "Ana Петрова"}).json()["total"], "0.00")
        self.assertEqual(self.client.get(url, {"guest": " "}).json()["count"], 28)
        self.assertEqual(self.client.get(url, {"guest": "a" * 302}).status_code, 400)

    def test_outstanding_guest_search(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/outstanding/"
        self.booking.first_name = "Елена"
        self.booking.last_name = "Петрова"
        self.booking.save()
        self.booking.booked_rooms.update(status="checked_out")
        for index in range(6):
            other = self.hotel.reservations.create(
                first_name="Ана", last_name="Петрова", phone="123", headcount=1,
            )
            room = self.hotel.rooms.create(
                number=str(200 + index), room_type=self.hotel.room_types.first(), max_occupancy=2,
            )
            other.booked_rooms.create(
                hotel=self.hotel, room=room, arrival=self.today, departure=self.today + timedelta(days=1),
                status="confirmed", agreed_amount=50,
            )
        self.assertEqual(self.client.get(url, {"guest": "петр"}).json()["count"], 7)
        result = self.client.get(url, {"guest": "  ПЕТР   еле "}).json()
        self.assertEqual(result["count"], 1)
        self.assertEqual(result["results"][0]["id"], self.booking.id)
        self.assertEqual(self.client.get(url, {"guest": "ана", "page": 2}).json()["count"], 6)
        self.assertEqual(self.client.get(url, {"guest": "ана", "checked_out_only": "true"}).json()["count"], 0)
        self.assertEqual(self.client.get(url, {"guest": " "}).json()["count"], 7)
        self.assertEqual(self.client.get(url, {"guest": "a" * 302}).status_code, 400)

    def test_outstanding_access_and_settled_booking(self):
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/outstanding/"
        self.pay(amount="500.00", kind="payment")
        self.assertEqual(self.client.get(url).json()["results"], [])
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.get(url).status_code, 403)

    def early_departure(self, basis="actual", charge="150.00", paid="500.00"):
        self.pay(amount=paid, kind="payment")
        self.booking.booked_rooms.update(
            arrival=self.today - timedelta(days=3), status="checked_in",
            checked_in_at=timezone.now() - timedelta(days=3),
        )
        current = self.client.get(self.url).json()
        response = self.client.post(self.url + "check-out/", {
            "version": current["version"], "payment_reviewed": True,
            "departures": [{"assignment_id": current["rooms"][0]["assignment_id"],
                            "basis": basis, "amount": charge}],
        }, format="json")
        self.assertEqual(response.status_code, 204)
        return {
            "version": self.client.get(self.url).json()["version"], "request_key": str(uuid4()),
            "amount": "100.00", "method": "card", "refunded_on": str(self.today),
            "confirmed": True, "notes": "Early departure",
        }

    def refund(self, fields, **changes):
        return self.client.post(self.url + "refunds/", {**fields, **changes}, format="json")

    def cancel_paid(self, partial=False):
        current = self.pay(amount="350.00" if partial else "100.00").json()
        fields = {"version": current["version"]}
        if partial:
            fields["assignment_ids"] = [current["rooms"][0]["assignment_id"]]
        self.assertEqual(self.client.post(self.url + "cancel/", fields, format="json").status_code, 204)
        cancelled = self.client.get(self.url).json()
        self.assertEqual(cancelled["payment"]["cancellation_available"], "100.00")
        return {"version": cancelled["version"], "request_key": str(uuid4()),
                "refund_amount": "60.00", "retained": "40.00"}

    def test_cancellation_decision_is_separate_from_returned_cash(self):
        data = self.cancel_paid()
        url = self.url + "cancellation-decision/"
        self.assertEqual(self.client.post(url, {**data, "retained": "39.99"}).status_code, 409)
        result = self.client.post(url, data)
        self.assertEqual(result.status_code, 201)
        self.assertEqual(self.client.post(url, data).status_code, 200)
        self.assertEqual(self.client.post(url, {**data, "request_key": str(uuid4())}).status_code, 409)
        pending = result.json()["payment"]
        self.assertEqual((pending["received"], pending["pending_refund"], pending["retained"]),
                         ("100.00", "60.00", "40.00"))
        self.assertFalse(self.booking.refunds.exists())
        fields = {"decision_id": pending["pending_decisions"][0]["id"], "version": result.json()["version"],
                  "request_key": str(uuid4()), "amount": "60.00", "method": "card", "confirmed": True,
                  "refunded_on": str(self.today)}
        self.assertEqual(self.refund(fields, confirmed=False).status_code, 400)
        self.assertEqual(self.refund(fields, amount="59.99").status_code, 409)
        self.assertEqual(self.refund(fields, refunded_on=str(self.today - timedelta(days=1))).status_code, 409)
        done = self.refund(fields).json()
        self.assertEqual(self.refund(fields).status_code, 200)
        self.assertEqual(self.refund(fields, version=done["version"], request_key=str(uuid4())).status_code, 409)
        self.assertEqual(done["payment"]["pending_refund"], "0.00")
        self.assertEqual(done["payment"]["received"], "40.00")
        self.assertEqual(done["payment"]["excess"], "0.00")
        self.assertEqual(self.client.get(f"/api/v1/hotels/{self.hotel.pk}/payments/").json()["total"], "40.00")

    def test_retention_adds_to_remaining_charges_without_new_receipt(self):
        data = self.cancel_paid(partial=True)
        result = self.client.post(self.url + "cancellation-decision/", {
            **data, "refund_amount": "0.00", "retained": "100.00",
        }).json()
        self.assertEqual(result["total"], "350.00")
        self.assertEqual(result["payment"]["excess"], "0.00")
        self.assertEqual(result["payment"]["pending_decisions"], [])
        self.assertEqual(self.booking.payments.count(), 1)
        self.assertFalse(self.booking.refunds.exists())

    def test_pending_refund_cannot_fund_new_charges(self):
        data = self.cancel_paid(partial=True)
        result = self.client.post(self.url + "cancellation-decision/", {
            **data, "refund_amount": "100.00", "retained": "0.00",
        }).json()
        self.assertEqual(result["payment"]["pending_refund"], "100.00")
        self.booking.booked_rooms.filter(status="confirmed").update(agreed_amount="280.00")
        self.assertEqual(self.client.get(self.url).json()["payment"]["outstanding"], "30.00")
        dashboard = self.client.get(f"/api/v1/hotels/{self.hotel.pk}/dashboard/").json()
        self.assertEqual(dashboard["statistics"]["outstanding"], "30.00")

    def test_checkout_and_refund_commit_together(self):
        self.pay(amount="500.00")
        self.booking.booked_rooms.update(
            arrival=self.today - timedelta(days=3), status="checked_in",
            checked_in_at=timezone.now() - timedelta(days=3),
        )
        current = self.client.get(self.url).json()
        refund = {"method": "cash", "confirmed": True, "amount": "100.01", "request_key": str(uuid4())}
        payload = {
            "version": current["version"], "payment_reviewed": True, "refund": refund,
            "departures": [{"assignment_id": current["rooms"][0]["assignment_id"],
                            "basis": "actual", "amount": "150.00"}],
        }
        url = self.url + "check-out/"
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 400)
        self.assertEqual(self.booking.booked_rooms.filter(status="checked_in").count(), 2)
        self.assertFalse(self.booking.refunds.exists())
        refund["amount"] = "100.00"
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 204)
        self.assertEqual(self.client.post(url, payload, format="json").status_code, 409)
        self.assertEqual(self.booking.refunds.get().refunded_on, self.today)
        self.assertEqual(self.client.get(self.url).json()["payment"]["excess"], "0.00")

    def test_partial_and_final_refunds_keep_other_room_and_receipt_intact(self):
        fields = self.early_departure()
        self.assertEqual(self.refund(fields, amount="100.01").json()["available"], "100.00")
        partial = self.refund(fields, amount="35.50")
        self.assertEqual(partial.status_code, 201)
        current = partial.json()
        self.assertNotEqual(current["version"], fields["version"])
        self.assertEqual(current["payment"]["excess"], "64.50")
        self.assertEqual(self.refund(fields, amount="35.50").status_code, 200)
        self.assertEqual(self.refund(fields).json()["code"], "request_key_reused")
        self.assertEqual(self.refund(fields, request_key=str(uuid4())).json()["code"], "stale_booking")
        fields.update(version=current["version"], request_key=str(uuid4()))
        self.assertEqual(self.refund(fields).json()["available"], "64.50")
        final = self.refund(fields, amount="64.50").json()["payment"]
        self.assertEqual(final["received"], "400.00")
        self.assertEqual(final["gross_received"], "500.00")
        self.assertEqual(final["refunded"], "100.00")
        self.assertEqual(final["excess"], "0.00")
        self.assertEqual(final["status"], "fully_paid")
        self.assertEqual(len(final["refunds"]), 2)
        self.assertEqual(final["refunds"][0]["notes"], "Early departure")
        self.assertEqual(final["receipts"][0]["amount"], "500.00")
        self.assertEqual(self.booking.booked_rooms.filter(status="checked_in").count(), 1)
        self.assertEqual(self.client.get(self.url + "payments/").json(), final)

    def test_refund_history_uses_return_date_and_preserves_receipt(self):
        fields = self.early_departure()
        self.assertEqual(self.refund(fields).status_code, 201)
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/"
        data = self.client.get(url).json()
        self.assertEqual(data["total"], "400.00")
        self.assertEqual(data["refunded"], "100.00")
        refund, receipt = data["results"]
        self.assertEqual(refund["kind"], "refund")
        self.assertEqual(refund["refunded_on"], str(self.today))
        self.assertEqual(refund["rooms"], ["101", "102"])
        self.assertEqual(receipt["amount"], "500.00")
        self.assertEqual(self.client.get(url, {"start": self.today}).json()["total"], "-100.00")
        self.assertEqual(self.client.get(url, {"kind": "payment"}).json()["total"], "500.00")
        self.assertEqual(self.client.get(url, {"method": "card", "guest": "park"}).json()["count"], 1)
        self.assertEqual(self.client.get(url, {"guest": "xxx"}).json()["count"], 0)

    def test_refund_filter_and_signed_export_match_history(self):
        self.assertEqual(self.refund(self.early_departure()).status_code, 201)
        url = f"/api/v1/hotels/{self.hotel.pk}/payments/"
        filters = {"kind": "refund", "guest": "park", "start": self.today}
        history = self.client.get(url, filters).json()
        self.assertEqual(history["count"], 1)
        self.assertEqual(history["results"][0]["kind"], "refund")
        self.assertEqual(history["total"], "-100.00")
        export = self.client.get(url + "export/", {**filters, "language": "bg"})
        _, row = csv.reader(StringIO(export.content.decode("utf-8-sig")), delimiter=";")
        self.assertEqual((row[2], row[5], row[7]), (str(self.today), "Върната сума", "-100,00"))
        export = self.client.get(url + "export/")
        _, refund, payment = csv.reader(StringIO(export.content.decode("utf-8-sig")))
        self.assertEqual((refund[5], refund[7], payment[7]), ("Refund", "-100.00", "500.00"))
        self.assertEqual(Decimal(refund[7]) + Decimal(payment[7]), Decimal(self.client.get(url).json()["total"]))

    def test_custom_checkout_charge_keeps_fee(self):
        fields = self.early_departure("custom", "175.00")
        self.assertEqual(self.refund(fields).json()["available"], "75.00")
        self.assertEqual(self.refund(fields, amount="75.00").status_code, 201)

    def test_no_refund_when_not_overpaid(self):
        fields = self.early_departure(paid="390.00")
        self.assertEqual(self.refund(fields).json()["available"], "0.00")
        self.assertFalse(self.booking.refunds.exists())

    def test_refund_validation_and_access(self):
        fields = self.early_departure()
        for invalid in ({"amount": "0"}, {"amount": "-1"}, {"amount": "0.001"}, {"method": "invalid"},
                        {"confirmed": False}, {"refunded_on": str(self.today + timedelta(days=1))}):
            with self.subTest(invalid=invalid):
                self.assertEqual(self.refund(fields, **invalid).status_code, 400)
        yesterday = str(self.today - timedelta(days=1))
        self.assertEqual(self.refund(fields, refunded_on=yesterday).json()["code"], "early_checkout_required")
        self.client.credentials()
        self.assertEqual(self.refund(fields).status_code, 403)
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get("/api/v1/auth/csrf/").json()["csrfToken"])
        self.assertEqual(self.refund(fields).status_code, 404)
        self.assertFalse(self.booking.refunds.exists())

    def test_multiroom_balance_and_history(self):
        self.assertEqual(self.client.get(self.url).json()["payment"]["status"], "unpaid")
        first = self.pay()
        self.assertEqual(first.status_code, 201)
        summary = first.json()["payment"]
        self.assertEqual(summary["status"], "deposit")
        self.assertEqual(summary["outstanding"], "350.00")
        self.assertEqual(summary["receipts"][0]["received_on"], self.fields["received_on"])
        self.assertNotIn("request_key", summary["receipts"][0])
        second = self.pay(version=first.json()["version"], request_key=str(uuid4()), amount="100.01",
                          kind="payment", method="card", received_on=str(self.today)).json()
        self.assertEqual(second["payment"]["status"], "partially_paid")
        self.assertEqual(second["payment"]["outstanding"], "249.99")
        third = self.pay(version=second["version"], request_key=str(uuid4()), amount="249.99", kind="payment").json()
        summary = third["payment"]
        self.assertEqual(summary["status"], "fully_paid")
        self.assertEqual(summary["received"], "500.00")
        self.assertEqual(summary["outstanding"], "0.00")
        self.assertEqual(len(summary["receipts"]), 3)
        self.assertEqual(self.client.get(self.url + "payments/").json(), summary)
        self.booking.booked_rooms.update(status="checked_out", checkout_amount=200)
        self.assertEqual(self.client.get(self.url).json()["payment"]["excess"], "100.00")

    def test_duplicate_and_concurrent_submission(self):
        first = self.pay()
        self.assertEqual(self.pay().json(), first.json())
        self.assertEqual(self.pay(amount="50").status_code, 409)
        self.assertEqual(self.pay(request_key=str(uuid4())).status_code, 409)
        self.assertEqual(Payment.objects.count(), 1)

    def test_validation_and_ownership(self):
        for bad in [{"amount": "0"}, {"amount": "-1"}, {"amount": "1.555"}, {"method": "invalid"},
                    {"kind": "refund"}, {"received_on": str(self.today + timedelta(days=1))}]:
            self.assertEqual(self.pay(**bad).status_code, 400)
        self.client.credentials()
        self.assertEqual(self.pay().status_code, 403)
        self.client.force_login(get_user_model().objects.create_user("other@example.com"))
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get("/api/v1/auth/csrf/").json()["csrfToken"])
        self.assertEqual(self.pay().status_code, 404)
        self.assertEqual(self.client.get(self.url + "payments/").status_code, 404)
        self.assertFalse(Payment.objects.exists())

    def test_cancelled_booking_retains_receipt_without_debt(self):
        self.pay()
        self.booking.booked_rooms.update(status="cancelled")
        data = self.client.get(self.url).json()
        self.assertIsNone(data["payment"]["status"])
        self.assertEqual(data["payment"]["outstanding"], "0.00")
        self.assertEqual(data["payment"]["excess"], "150.00")
        self.assertEqual(self.pay(request_key=str(uuid4()), version=data["version"]).status_code, 409)
        self.assertEqual(Payment.objects.count(), 1)
