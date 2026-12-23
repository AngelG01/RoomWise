from datetime import timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

from .models import HousekeepingStatus, StayStatus


def record_occupancy(hotel, day=None):
    """Called under the hotel lock after room inventory or check-in state changes."""
    if day is None:
        day = timezone.localdate(timezone=ZoneInfo(hotel.time_zone))
    occupied = hotel.booked_rooms.filter(status=StayStatus.CHECKED_IN).values("room_id").distinct().count()
    in_service = hotel.rooms.exclude(housekeeping_status=HousekeepingStatus.OUT_OF_SERVICE).count()
    hotel.occupancy_snapshots.update_or_create(
        day=day, defaults={"occupied": occupied, "in_service": in_service},
    )


def closing_counts(hotel, today):
    # The last state of each day is final. Without a change, counts stay the same
    # even if no one opened the dashboard. Never infer days before tracking began.
    snapshots = hotel.occupancy_snapshots.filter(day__lt=today).order_by("-day").values(
        "day", "occupied", "in_service",
    )[:6]
    history = {}
    day = today - timedelta(days=1)
    start = today - timedelta(days=6)
    for snapshot in snapshots:
        while day >= start and day >= snapshot["day"]:
            history[day.isoformat()] = {"occupied": snapshot["occupied"], "in_service": snapshot["in_service"]}
            day -= timedelta(days=1)
    return history
