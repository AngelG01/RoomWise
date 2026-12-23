from bisect import bisect_left
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from rest_framework import serializers

from .availability import blocking_stays
from .models import HousekeepingStatus, StayStatus


class QuoteRoomSerializer(serializers.Serializer):
    room_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    arrival = serializers.DateField()
    departure = serializers.DateField()
    nightly_rate = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0, required=False)

    def validate(self, attrs):
        if attrs["departure"] <= attrs["arrival"]:
            raise serializers.ValidationError(
                {"departure": "Departure must follow arrival."}, code="invalid_dates"
            )
        return attrs


class QuoteSerializer(serializers.Serializer):
    rooms = QuoteRoomSerializer(many=True, allow_empty=False)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False)

    def validate_rooms(self, stays):
        # Bound the size of the per-night JSON response before expanding dates.
        if sum((s["departure"] - s["arrival"]).days for s in stays) > 10_000:
            raise serializers.ValidationError("Request at most 10,000 room nights per quote.", code="too_large")
        previous = {}
        for stay in sorted(stays, key=lambda item: item["arrival"]):
            room_id = stay["room_id"]
            if room_id in previous and stay["arrival"] < previous[room_id]:
                raise serializers.ValidationError("The same room has overlapping dates.", code="overlap")
            previous[room_id] = stay["departure"]
        return stays


def allocate_total(lines, total):
    """Split whole cents proportionally, awarding leftover cents by largest remainder."""
    weights = [int(Decimal(line["subtotal"]) * 100) for line in lines]
    if not any(weights):
        weights = [len(line["nights"]) for line in lines]
    denominator = sum(weights)
    cents = int(total * 100)
    shares = [divmod(cents * weight, denominator) for weight in weights]
    extra = cents - sum(amount for amount, _ in shares)
    order = sorted(range(len(lines)), key=lambda i: shares[i][1], reverse=True)
    for rank, index in enumerate(order):
        amount = shares[index][0] + int(rank < extra)
        lines[index]["agreed_amount"] = f"{amount // 100}.{amount % 100:02d}"


def quote_stay(hotel, rooms, total=None, *, editing=None):
    """Price validated assignments without changing the inventory or creating a hold."""
    inventory = hotel.rooms.select_related("room_type").in_bulk({s["room_id"] for s in rooms})
    if any(s["room_id"] not in inventory for s in rooms):
        raise serializers.ValidationError({"rooms": "Choose rooms from this hotel."}, code="invalid_room")
    if any(room.housekeeping_status == HousekeepingStatus.OUT_OF_SERVICE for room in inventory.values()):
        return None

    # Fetch conflicts once, even when each room has different dates.
    periods = defaultdict(list)
    for stay in sorted(rooms, key=lambda item: item["arrival"]):
        periods[stay["room_id"]].append((stay["arrival"], stay["departure"]))
    conflicts = blocking_stays(
        hotel, min(s["arrival"] for s in rooms), max(s["departure"] for s in rooms)
    ).filter(room_id__in=inventory)
    original = {}
    if editing:
        conflicts = conflicts.exclude(reservation=editing)
        original = {
            (s.room_id, s.arrival, s.departure): s.agreed_amount
            for s in editing.booked_rooms.exclude(status=StayStatus.CANCELLED)
        }
    for room_id, start, end in conflicts.values_list("room_id", "arrival", "departure"):
        # Requested periods do not overlap. Only the last one starting before end can intersect.
        intervals = periods[room_id]
        index = bisect_left(intervals, (end,))
        if index and intervals[index - 1][1] > start:
            return None

    lines = []
    subtotal = Decimal("0.00")
    for stay in rooms:
        room = inventory[stay["room_id"]]
        rate = stay.get("nightly_rate", room.nightly_rate)
        arrival = stay["arrival"]
        nights = (stay["departure"] - arrival).days
        amount = rate * nights
        key = (room.pk, arrival, stay["departure"])
        preserved = key in original and "nightly_rate" not in stay
        if preserved:
            amount = original[key]
        subtotal += amount
        lines.append({
            "room_id": room.pk,
            "number": room.number,
            "base_rate": str(room.nightly_rate),
            **({"preserved": True} if preserved else {}),
            "nights": [
                {"date": (arrival + timedelta(days=i)).isoformat(), "rate": str(rate)}
                for i in range(nights)
            ],
            "subtotal": str(amount),
        })
    if total is None:
        total = subtotal
    allocate_total(lines, total)
    if any(Decimal(line["agreed_amount"]) >= Decimal("10000000000") for line in lines):
        raise serializers.ValidationError({"rooms": "Room amount exceeds the supported range."})
    return {
        "currency": hotel.currency,
        "rooms": lines,
        "subtotal": str(subtotal),
        "adjustment": str(total - subtotal),
        "total": str(total),
    }
