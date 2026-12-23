import hashlib
import json
from decimal import Decimal, ROUND_HALF_UP
from zoneinfo import ZoneInfo

from django.shortcuts import get_object_or_404

from django.db import transaction
from django.db.models import Case, Exists, F, Min, OuterRef, Prefetch, Value, When
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response

from .availability import available_rooms
from .models import BookedRoom, Hotel, HousekeepingStatus, Reservation, StayStatus
from .payments import CheckoutRefundSerializer, payment_summary
from .occupancy import record_occupancy
from .quotes import QuoteSerializer, quote_stay


class BookingFilters(serializers.Serializer):
    date = serializers.DateField(required=False)
    status = serializers.ChoiceField(choices=[*StayStatus.values, "expired"], required=False)


def matching_bookings(hotel, date=None, status=None):
    # Expiry releases inventory even before a background job records the change.
    rooms = hotel.booked_rooms.annotate(
        occupied=Exists(hotel.booked_rooms.filter(room_id=OuterRef("room_id"), status=StayStatus.CHECKED_IN)),
        display_status=Case(
            When(status=StayStatus.PENDING, reservation__pending_deadline__lte=timezone.now(),
                 then=Value("expired")),
            default=F("status"),
        )
    )
    matches = rooms
    if date:
        matches = matches.filter(arrival__lte=date, departure__gt=date)
    if status:
        matches = matches.filter(display_status=status)
    return (
        hotel.reservations.filter(pk__in=matches.values("reservation_id"))
        .annotate(first_arrival=Min("booked_rooms__arrival"))
        .order_by("first_arrival", "pk")
        .prefetch_related("payments", "refunds", "cancellation_decisions",
                          Prefetch("booked_rooms", queryset=rooms.select_related("room").order_by("arrival", "pk")))
    )


def booking_version(booking, rooms):
    state = [
        booking.first_name, booking.last_name, booking.phone, booking.internal_notes,
        booking.headcount, booking.pending_deadline,
        [payment.pk for payment in booking.payments.all()],
        [refund.pk for refund in booking.refunds.all()],
        [decision.pk for decision in booking.cancellation_decisions.all()],
        [(s.pk, s.room_id, s.arrival, s.departure, s.status, s.agreed_amount,
          s.checked_in_at, s.checked_out_at, s.checkout_amount) for s in rooms],
    ]
    return hashlib.sha256(json.dumps(state, default=str).encode()).hexdigest()


def validate_arrivals(hotel, stays, editing=None):
    today = timezone.now().astimezone(ZoneInfo(hotel.time_zone)).date()
    previous = list(editing.booked_rooms.exclude(status=StayStatus.CANCELLED).order_by("arrival", "pk")) if editing else []
    if editing and len(previous) != len(stays):
        raise serializers.ValidationError({"rooms": "Keep the same number of assignments."})
    for index, stay in enumerate(stays):
        if stay["arrival"] < today:
            if previous and previous[index].arrival == stay["arrival"] and previous[index].room_id == stay["room_id"]:
                continue
            raise serializers.ValidationError({"rooms": "Arrival cannot be in the past."}, code="past_arrival")
    return previous


def early_charge(stay, today, zone):
    if stay.status != StayStatus.CHECKED_IN or today >= stay.departure:
        return None
    arrival = stay.checked_in_at.astimezone(zone).date() if stay.checked_in_at else stay.arrival
    nights = max(0, (today - max(arrival, stay.arrival)).days)
    amount = stay.agreed_amount * nights / (stay.departure - stay.arrival).days
    return str(amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def booking_details(booking, hotel):
    rooms = booking.booked_rooms.all()
    # A fully cancelled booking displays its original price for history only.
    remaining = [stay for stay in rooms if stay.status != StayStatus.CANCELLED]
    payment = payment_summary(booking, rooms)
    total = sum(stay.charge for stay in (remaining or rooms))
    if remaining:
        total += Decimal(payment["retained"])
    today = timezone.now().astimezone(ZoneInfo(hotel.time_zone)).date()
    return {
        "version": booking_version(booking, rooms),
        "payment": payment,
        "id": booking.pk, "first_name": booking.first_name, "last_name": booking.last_name,
        "phone": booking.phone, "internal_notes": booking.internal_notes,
        "headcount": booking.headcount, "pending_deadline": booking.pending_deadline,
        "rooms": [
            {"assignment_id": stay.pk, "room_id": stay.room_id, "max_occupancy": stay.room.max_occupancy,
             "check_in": check_in_state(stay, today), "checked_in_at": stay.checked_in_at,
             "checked_out_at": stay.checked_out_at, "charge": str(stay.charge),
             "transferred_to": stay.transferred_to_id,
             "early_charge": early_charge(stay, today, ZoneInfo(hotel.time_zone)),
             "number": stay.room.number, "arrival": stay.arrival, "departure": stay.departure,
             "status": stay.display_status, "cancelled_at": stay.cancelled_at,
             "agreed_amount": str(stay.agreed_amount)}
            for stay in rooms
        ],
        "total": str(total), "currency": hotel.currency,
    }


class CheckInSerializer(serializers.Serializer):
    version = serializers.CharField(max_length=64)
    assignment_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=2**63 - 1), allow_empty=False,
    )
    dirty_overrides = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=2**63 - 1), default=list,
    )


def check_in_state(stay, today):
    if stay.status != StayStatus.CONFIRMED:
        return None
    if today < stay.arrival:
        return "early"
    if today >= stay.departure:
        return "ended"
    if stay.occupied:
        return "occupied"
    return stay.room.housekeeping_status


@transaction.atomic
def check_in(hotel, booking_id, data):
    hotel = Hotel.objects.select_for_update(no_key=True).get(pk=hotel.pk, owner_id=hotel.owner_id)
    booking = get_object_or_404(hotel.reservations.select_for_update(), pk=booking_id)
    stays = list(booking.booked_rooms.select_for_update().order_by("arrival", "pk"))
    if booking_version(booking, stays) != data["version"]:
        return Response({"code": "stale_booking"}, status=409)
    ids = set(data["assignment_ids"])
    selected = [stay for stay in stays if stay.pk in ids]
    if len(selected) != len(ids) or len(ids) != len(data["assignment_ids"]) or not set(data["dirty_overrides"]) <= ids:
        raise serializers.ValidationError({"assignment_ids": "Choose distinct assignments on this booking."})

    rooms = hotel.rooms.select_for_update().filter(pk__in=[s.room_id for s in selected]).order_by("pk")
    locked = {room.pk: room for room in rooms}
    occupied = set(hotel.booked_rooms.filter(
        room_id__in=locked, status=StayStatus.CHECKED_IN,
    ).values_list("room_id", flat=True))
    now = timezone.now()
    today = now.astimezone(ZoneInfo(hotel.time_zone)).date()
    for stay in selected:
        stay.room = locked[stay.room_id]
        stay.occupied = stay.room_id in occupied
        state = check_in_state(stay, today)
        if state == HousekeepingStatus.DIRTY:
            if stay.pk not in data["dirty_overrides"]:
                return Response({"code": "dirty_room"}, status=409)
        elif state != HousekeepingStatus.CLEAN:
            return Response({"code": state or "not_confirmed"}, status=409)
        occupied.add(stay.room_id)
    booking.booked_rooms.filter(pk__in=ids).update(status=StayStatus.CHECKED_IN, checked_in_at=now)
    record_occupancy(hotel, today)
    return Response(status=204)


class TransferSerializer(serializers.Serializer):
    version = serializers.CharField(max_length=64)
    assignment_id = serializers.IntegerField(min_value=1)
    room_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)
    dirty_override = serializers.BooleanField(default=False)
    capacity_override = serializers.BooleanField(default=False)


@transaction.atomic
def transfer_room(hotel, booking_id, data):
    hotel = Hotel.objects.select_for_update(no_key=True).get(pk=hotel.pk, owner_id=hotel.owner_id)
    booking = get_object_or_404(hotel.reservations.select_for_update(), pk=booking_id)
    stays = list(booking.booked_rooms.select_for_update().order_by("arrival", "pk"))
    if booking_version(booking, stays) != data["version"]:
        return Response({"code": "stale_booking"}, status=409)
    source = next((s for s in stays if s.pk == data["assignment_id"]), None)
    if not source or source.status != StayStatus.CHECKED_IN:
        return Response({"code": "not_checked_in"}, status=409)
    target_id = data.get("room_id")
    if target_id:
        list(hotel.rooms.select_for_update().filter(pk__in=[source.room_id, target_id]).order_by("pk"))
    now = timezone.now()
    today = now.astimezone(ZoneInfo(hotel.time_zone)).date()
    if not source.arrival <= today < source.departure:
        return Response({"code": "no_nights"}, status=409)
    occupied = hotel.booked_rooms.filter(status=StayStatus.CHECKED_IN).values("room_id")
    choices = available_rooms(hotel, today, source.departure, now=now).exclude(pk__in=occupied).filter(
        housekeeping_status__in=[HousekeepingStatus.CLEAN, HousekeepingStatus.DIRTY],
    )
    # Other rooms can depart before this one. Check capacity across the remaining stay.
    others = [s for s in stays if s != source and s.status in (StayStatus.CHECKED_IN, StayStatus.CONFIRMED)]
    changes = {today} | {s.departure for s in others if today < s.departure < source.departure}
    other_capacity = min(sum(s.room.max_occupancy for s in others if s.arrival <= day < s.departure)
                         for day in changes)
    required = booking.headcount - other_capacity
    if not target_id:
        return Response({"rooms": [
            {"id": room.pk, "number": room.number, "capacity": room.max_occupancy,
             "dirty": room.housekeeping_status == HousekeepingStatus.DIRTY,
             "over_capacity": room.max_occupancy < required} for room in choices
        ]})
    target = choices.filter(pk=target_id).first()
    if not target:
        return Response({"code": "unavailable"}, status=409)
    if target.housekeeping_status == HousekeepingStatus.DIRTY and not data["dirty_override"]:
        return Response({"code": "dirty_room"}, status=409)
    if target.max_occupancy < required and not data["capacity_override"]:
        return Response({"code": "over_capacity"}, status=409)

    # Allocate whole cents to elapsed nights and carry the exact remainder forward.
    elapsed = (today - source.arrival).days
    spent = (source.agreed_amount * elapsed / (source.departure - source.arrival).days).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP,
    )
    source.transferred_to = booking.booked_rooms.create(
        hotel=hotel, room=target, arrival=today, departure=source.departure,
        checked_in_at=now, status=StayStatus.CHECKED_IN, agreed_amount=source.agreed_amount - spent,
    )
    source.status = StayStatus.CHECKED_OUT
    source.checked_out_at = now
    source.departure = today
    source.agreed_amount = spent
    source.save(update_fields=["transferred_to", "status", "checked_out_at", "departure", "agreed_amount"])
    hotel.rooms.filter(pk=source.room_id).exclude(housekeeping_status=HousekeepingStatus.OUT_OF_SERVICE).update(
        housekeeping_status=HousekeepingStatus.DIRTY,
    )
    record_occupancy(hotel, today)
    return Response(status=204)


class ExtensionSerializer(serializers.Serializer):
    version = serializers.CharField(max_length=64)
    assignment_id = serializers.IntegerField(min_value=1)
    departure = serializers.DateField()
    currency = serializers.CharField(max_length=3)
    confirm_extra = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False)


@transaction.atomic
def extend_stay(hotel, booking_id, data):
    # Preview and confirmation both check the same inventory under the booking lock.
    hotel = Hotel.objects.select_for_update(no_key=True).get(pk=hotel.pk, owner_id=hotel.owner_id)
    booking = get_object_or_404(hotel.reservations.select_for_update(), pk=booking_id)
    stays = list(booking.booked_rooms.select_for_update().order_by("arrival", "pk"))
    if booking_version(booking, stays) != data["version"] or hotel.currency != data["currency"]:
        return Response({"code": "stale_booking"}, status=409)
    stay = next((s for s in stays if s.pk == data["assignment_id"]), None)
    if not stay or stay.status != StayStatus.CHECKED_IN:
        return Response({"code": "not_checked_in"}, status=409)
    end = data["departure"]
    nights = (end - stay.departure).days
    today = timezone.localdate(timezone=ZoneInfo(hotel.time_zone))
    if nights <= 0 or end <= today or (end - stay.arrival).days > 10_000:
        raise serializers.ValidationError({"departure": "Choose a later checkout within 10,000 nights."})
    room = hotel.rooms.select_related("room_type").select_for_update().get(pk=stay.room_id)
    available = available_rooms(hotel, stay.departure, end)
    if not available.filter(pk=room.pk).exists():
        return Response({"code": "unavailable", "alternatives": list(
            available.values("number", "max_occupancy")
        )}, status=409)
    extra = room.nightly_rate * nights
    total = sum(s.charge for s in stays if s.status != StayStatus.CANCELLED) + extra
    total += sum(d.retained for d in booking.cancellation_decisions.all())
    if total > Decimal("9999999999.99"):
        raise serializers.ValidationError({"departure": "Reservation total exceeds the limit."})
    if "confirm_extra" not in data:
        return Response({"nights": nights, "rate": str(room.nightly_rate), "extra": str(extra), "total": str(total)})
    if data["confirm_extra"] != extra:
        return Response({"code": "price_changed"}, status=409)
    stay.departure = end
    stay.agreed_amount += extra
    stay.save(update_fields=["departure", "agreed_amount"])
    return Response(status=204)


class DepartureSerializer(serializers.Serializer):
    assignment_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    basis = serializers.ChoiceField(choices=["original", "actual", "custom"])
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)


class CheckOutSerializer(serializers.Serializer):
    refund = CheckoutRefundSerializer(required=False)
    version = serializers.CharField(max_length=64)
    departures = DepartureSerializer(many=True, allow_empty=False)
    payment_reviewed = serializers.BooleanField()

    def validate_payment_reviewed(self, value):
        if not value:
            raise serializers.ValidationError("Review payment before checkout.")
        return value


@transaction.atomic
def check_out(hotel, booking_id, data):
    hotel = Hotel.objects.select_for_update(no_key=True).get(pk=hotel.pk, owner_id=hotel.owner_id)
    booking = get_object_or_404(hotel.reservations.select_for_update(), pk=booking_id)
    stays = list(booking.booked_rooms.select_for_update().order_by("arrival", "pk"))
    if booking_version(booking, stays) != data["version"]:
        return Response({"code": "stale_booking"}, status=409)
    choices = {item["assignment_id"]: item for item in data["departures"]}
    selected = [s for s in stays if s.pk in choices]
    if len(choices) != len(data["departures"]) or len(selected) != len(choices):
        raise serializers.ValidationError({"departures": "Choose distinct rooms on this booking."})
    room_ids = [s.room_id for s in selected]
    rooms = hotel.rooms.filter(pk__in=room_ids)
    list(rooms.select_for_update().order_by("pk"))
    now = timezone.now()
    zone = ZoneInfo(hotel.time_zone)
    today = now.astimezone(zone).date()
    for stay in selected:
        if stay.status != StayStatus.CHECKED_IN:
            return Response({"code": "not_checked_in"}, status=409)
        item = choices[stay.pk]
        actual = early_charge(stay, today, zone)
        if item["basis"] != "original" and actual is None:
            return Response({"code": "not_early"}, status=409)
        if item["basis"] == "original" and item["amount"] != stay.agreed_amount:
            return Response({"code": "price_changed"}, status=409)
        if item["basis"] == "actual" and item["amount"] != Decimal(actual):
            return Response({"code": "price_changed"}, status=409)
        stay.checkout_amount = item["amount"]
        stay.checked_out_at = now
        stay.status = StayStatus.CHECKED_OUT
    BookedRoom.objects.bulk_update(selected, ["checkout_amount", "checked_out_at", "status"])
    if "refund" in data:
        # A validation exception rolls back the checkout as well as the refund.
        refund = dict(data["refund"])
        refund.pop("confirmed")
        if not any(today < stay.departure for stay in selected):
            raise serializers.ValidationError({"refund": "Early checkout required."})
        updated = matching_bookings(hotel).get(pk=booking.pk)
        summary = payment_summary(updated, updated.booked_rooms.all())
        if refund["amount"] > Decimal(summary["excess"]):
            raise serializers.ValidationError({"refund": "Refund exceeds the remaining overpayment."})
        if booking.refunds.filter(request_key=refund["request_key"]).exists():
            raise serializers.ValidationError({"refund": "Refund already recorded."})
        booking.refunds.create(**refund, refunded_on=today, currency=hotel.currency)
    rooms.update(housekeeping_status=HousekeepingStatus.DIRTY)
    record_occupancy(hotel, today)
    return Response(status=204)


class CancelBookingSerializer(serializers.Serializer):
    version = serializers.CharField(max_length=64)
    assignment_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=2**63 - 1), required=False, allow_empty=False,
    )


@transaction.atomic
def cancel_booking(hotel, booking_id, version, assignment_ids=None):
    # Lock in the same order as edits and new bookings.
    hotel = Hotel.objects.select_for_update(no_key=True).get(pk=hotel.pk, owner_id=hotel.owner_id)
    booking = get_object_or_404(hotel.reservations.select_for_update(), pk=booking_id)
    stays = list(booking.booked_rooms.select_for_update().order_by("arrival", "pk"))
    selected = stays
    if assignment_ids is not None:
        ids = set(assignment_ids)
        selected = [stay for stay in stays if stay.pk in ids]
        if len(selected) != len(assignment_ids):
            raise serializers.ValidationError({"assignment_ids": "Choose distinct rooms on this booking."})
    if selected and all(stay.status == StayStatus.CANCELLED for stay in selected):
        return Response(status=204)
    if version != booking_version(booking, stays):
        return Response({"code": "stale_booking"}, status=409)
    now = timezone.now()
    if assignment_ids is None:
        selected = [stay for stay in stays if stay.status != StayStatus.CANCELLED]
    expired = booking.pending_deadline and booking.pending_deadline <= now
    if not selected or any(
        stay.status not in (StayStatus.PENDING, StayStatus.CONFIRMED)
        or (stay.status == StayStatus.PENDING and expired) for stay in selected
    ):
        return Response({"code": "not_cancellable"}, status=409)
    booking.booked_rooms.filter(pk__in=[s.pk for s in selected]).update(status=StayStatus.CANCELLED, cancelled_at=now)
    return Response(status=204)


class BookingSerializer(QuoteSerializer):
    request_key = serializers.UUIDField()
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=32, validators=Reservation._meta.get_field("phone").validators)
    internal_notes = serializers.CharField(max_length=2000, allow_blank=True, default="")
    headcount = serializers.IntegerField(min_value=1, max_value=2**31 - 1)
    status = serializers.ChoiceField(choices=[StayStatus.PENDING, StayStatus.CONFIRMED])
    pending_deadline = serializers.DateTimeField(required=False, allow_null=True)
    capacity_override = serializers.BooleanField(default=False)
    expected_total = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    expected_amounts = serializers.ListField(
        child=serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0), required=False,
    )

    def validate(self, attrs):
        if len(attrs["rooms"]) > 1 and len(attrs.get("expected_amounts", [])) != len(attrs["rooms"]):
            raise serializers.ValidationError({"expected_amounts": "Review the price of each room."})
        if attrs.get("pending_deadline") and attrs["status"] != StayStatus.PENDING:
            raise serializers.ValidationError({"pending_deadline": "Only pending stays can have a deadline."})
        return attrs


class EditBookingSerializer(BookingSerializer):
    request_key = None
    version = serializers.CharField(max_length=64)


def receipt(reservation, currency):
    stays = list(reservation.booked_rooms.order_by("pk"))
    stays = [s for s in stays if s.status != StayStatus.CANCELLED] or stays
    result = {
        "id": reservation.pk, "headcount": reservation.headcount,
        "status": stays[0].status, "pending_deadline": reservation.pending_deadline,
        "rooms": [
            {"room_id": stay.room_id, "arrival": stay.arrival, "departure": stay.departure,
             "agreed_amount": str(stay.agreed_amount)} for stay in stays
        ],
        "total": str(sum(stay.agreed_amount for stay in stays)), "currency": currency,
    }
    if len(stays) == 1:
        result.update(room_id=stays[0].room_id, arrival=stays[0].arrival, departure=stays[0].departure)
    return result


@transaction.atomic
def book_rooms(hotel, data, *, booking_id=None):
    # Serialize retries for this hotel, including requests using the same key for different rooms.
    hotel = Hotel.objects.select_for_update(no_key=True).get(pk=hotel.pk, owner_id=hotel.owner_id)
    editing = None
    if booking_id is not None:
        editing = get_object_or_404(hotel.reservations.select_for_update(), pk=booking_id)
    else:
        fingerprint = hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()
        existing = hotel.reservations.filter(request_key=data["request_key"]).first()
        if existing:
            if existing.request_fingerprint != fingerprint:
                return Response({"code": "request_key_reused"}, status=409)
            return Response(receipt(existing, hotel.currency))

    previous = validate_arrivals(hotel, data["rooms"], editing)
    if editing:
        if data["version"] != booking_version(editing, editing.booked_rooms.order_by("arrival", "pk")):
            return Response({"code": "stale_booking"}, status=409)
        if any(s.status not in (StayStatus.PENDING, StayStatus.CONFIRMED) for s in previous) or (
            editing.pending_deadline and editing.pending_deadline <= timezone.now()
        ):
            return Response({"code": "not_editable"}, status=409)

    room_ids = {stay["room_id"] for stay in data["rooms"]}
    rooms = list(hotel.rooms.select_related("room_type").select_for_update().filter(
        pk__in=room_ids
    ).order_by("pk"))
    if len(rooms) != len(room_ids):
        raise serializers.ValidationError({"rooms": "Choose a room from this hotel."}, code="invalid_room")
    deadline = data.get("pending_deadline")
    if deadline and deadline <= timezone.now():
        raise serializers.ValidationError({"pending_deadline": "Choose a future deadline."}, code="expired")

    quote = quote_stay(hotel, data["rooms"], data.get("total"), editing=editing)
    if quote is None:
        return Response({"code": "room_unavailable"}, status=409)
    if Decimal(quote["total"]) != data["expected_total"]:
        return Response({"code": "price_changed"}, status=409)
    if "expected_amounts" in data and data["expected_amounts"] != [
        Decimal(line["agreed_amount"]) for line in quote["rooms"]
    ]:
        return Response({"code": "price_changed"}, status=409)
    if data["headcount"] > sum(room.max_occupancy for room in rooms) and not data["capacity_override"]:
        return Response({"code": "capacity_override_required"}, status=409)

    fields = {key: data[key] for key in ("first_name", "last_name", "phone", "internal_notes", "headcount")}
    fields["pending_deadline"] = deadline
    if editing:
        reservation = editing
        for key, value in fields.items():
            setattr(reservation, key, value)
        reservation.save(update_fields=list(fields))
    else:
        reservation = hotel.reservations.create(
            **fields, request_key=data["request_key"], request_fingerprint=fingerprint,
        )

    for index, (stay, line) in enumerate(zip(data["rooms"], quote["rooms"], strict=True)):
        assignment = previous[index] if editing else BookedRoom(hotel=hotel, reservation=reservation)
        assignment.room_id = stay["room_id"]
        assignment.arrival = stay["arrival"]
        assignment.departure = stay["departure"]
        assignment.status = data["status"]
        assignment.agreed_amount = Decimal(line["agreed_amount"])
        assignment.save()
    return Response(receipt(reservation, hotel.currency), status=200 if editing else 201)
