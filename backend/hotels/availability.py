from django.db.models import Exists, OuterRef, Q
from django.utils import timezone

from .models import HousekeepingStatus, StayStatus


def active_stay_filter(now=None):
    now = now or timezone.now()
    live_hold = Q(status=StayStatus.PENDING) & (
        Q(reservation__pending_deadline__isnull=True) | Q(reservation__pending_deadline__gt=now)
    )
    return live_hold | Q(status__in=[StayStatus.CONFIRMED, StayStatus.CHECKED_IN])


def blocking_stays(hotel, arrival, departure, *, now=None):
    """Active assignments intersecting the hotel-local interval [arrival, departure)."""
    if departure <= arrival:
        raise ValueError("Departure must follow arrival.")
    return hotel.booked_rooms.filter(
        active_stay_filter(now),
        arrival__lt=departure, departure__gt=arrival,
    )


def available_rooms(hotel, arrival, departure, *, now=None, editing=None):
    """Return bookable rooms for hotel-local nights in [arrival, departure)."""
    conflicts = blocking_stays(hotel, arrival, departure, now=now).filter(room_id=OuterRef("pk"))
    if editing:
        conflicts = conflicts.exclude(reservation=editing)
    return hotel.rooms.exclude(housekeeping_status=HousekeepingStatus.OUT_OF_SERVICE).filter(
        ~Exists(conflicts)
    ).order_by("number", "id")


def check_selection(rooms, selected_ids, headcount):
    """Check a selection against the same available rooms returned to the owner."""
    selected = set(selected_ids)
    matches = [room for room in rooms if room.pk in selected]
    if len(matches) != len(selected):
        return {"available": False, "capacity": None, "requires_capacity_override": False}
    capacity = sum(room.max_occupancy for room in matches)
    return {
        "available": True,
        "capacity": capacity,
        "requires_capacity_override": headcount > capacity,
    }
