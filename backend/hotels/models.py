from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator
from django.db import models, transaction
from django.db.models.functions import Lower, Trim


DEFAULT_ROOM_TYPES = (
    "Single Room", "Double Room", "Twin Room", "Triple Room",
    "Family Room", "Studio", "Apartment", "Suite",
)


def validate_time_zone(value):
    try:
        ZoneInfo(value)
    except (ValueError, ZoneInfoNotFoundError) as exc:
        raise ValidationError("Enter a valid time zone.", code="invalid_time_zone") from exc


class Hotel(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="hotels"
    )
    name = models.CharField(max_length=150, validators=[RegexValidator(r"\S", "Enter a hotel name.")])
    city = models.CharField(max_length=100, blank=True)
    time_zone = models.CharField(max_length=64, default="Europe/Sofia", validators=[validate_time_zone])
    currency = models.CharField(
        max_length=3,
        default="EUR",
        validators=[RegexValidator(r"\A[A-Z]{3}\Z", "Use a three-letter uppercase currency code.")],
    )

    def save(self, *args, **kwargs):
        if not self._state.adding:
            return super().save(*args, **kwargs)

        # Create the hotel and its independent starting inventory together.
        with transaction.atomic(using=kwargs.get("using")):
            super().save(*args, **kwargs)
            RoomType.objects.using(self._state.db).bulk_create([
                RoomType(hotel=self, name=name, default_nightly_rate=0)
                for name in DEFAULT_ROOM_TYPES
            ])

    def __str__(self):
        return self.name


class OccupancySnapshot(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name="occupancy_snapshots")
    day = models.DateField()
    occupied = models.PositiveIntegerField()
    in_service = models.PositiveIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["hotel", "day"], name="occupancy_per_hotel_day"),
        ]


class RoomType(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.PROTECT, related_name="room_types")
    name = models.CharField(max_length=100)
    default_nightly_rate = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["hotel", "id"], name="room_type_hotel_id_pair"),
            models.UniqueConstraint(
                "hotel", Lower(Trim("name")), name="room_type_unique_name_per_hotel"
            ),
            models.CheckConstraint(
                condition=models.Q(name__regex=r"\S"), name="room_type_name_not_blank"
            ),
            models.CheckConstraint(
                condition=models.Q(default_nightly_rate__gte=0), name="room_type_nonnegative_rate"
            ),
        ]

    def __str__(self):
        return self.name


class HousekeepingStatus(models.TextChoices):
    CLEAN = "clean", "Clean"
    DIRTY = "dirty", "Dirty"
    CLEANING = "cleaning", "Cleaning"
    OUT_OF_SERVICE = "out_of_service", "Out of service"


class Room(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.PROTECT, related_name="rooms")
    room_type = models.ForeignKey(RoomType, on_delete=models.PROTECT, related_name="rooms")
    number = models.CharField(max_length=32)
    max_occupancy = models.PositiveIntegerField()
    nightly_rate_override = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    housekeeping_status = models.CharField(
        max_length=20, choices=HousekeepingStatus.choices, default=HousekeepingStatus.CLEAN
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["hotel", "id"], name="room_hotel_id_pair"),
            models.UniqueConstraint("hotel", Lower("number"), name="room_unique_number_per_hotel"),
            models.CheckConstraint(
                condition=(
                    models.Q(number__regex=r"\S")
                    & ~models.Q(number__regex=r"^\s|\s$|[[:cntrl:]]")
                ),
                name="room_nonblank_single_line_name",
            ),
            models.CheckConstraint(condition=models.Q(max_occupancy__gte=1), name="room_positive_capacity"),
            models.CheckConstraint(
                condition=models.Q(nightly_rate_override__gte=0), name="room_nonnegative_rate"
            ),
            models.CheckConstraint(
                condition=models.Q(housekeeping_status__in=HousekeepingStatus.values),
                name="room_valid_housekeeping_status",
            ),
        ]

    def clean(self):
        super().clean()
        if self.hotel_id and self.room_type_id and not RoomType.objects.filter(
            pk=self.room_type_id, hotel_id=self.hotel_id
        ).exists():
            raise ValidationError({"room_type": "Choose a room type from this hotel."})

    @property
    def nightly_rate(self):
        if self.nightly_rate_override is not None:
            return self.nightly_rate_override
        return self.room_type.default_nightly_rate

    def __str__(self):
        return self.number


class Reservation(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.PROTECT, related_name="reservations")
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    phone = models.CharField(
        max_length=32,
        validators=[RegexValidator(r"\A\+?(?=[0-9 ().-]*[0-9])[0-9 ().-]+\Z", "Enter a phone number.")],
    )
    internal_notes = models.TextField(blank=True, max_length=2000)
    headcount = models.PositiveIntegerField()
    pending_deadline = models.DateTimeField(null=True, blank=True)
    request_key = models.UUIDField(null=True, editable=False)
    request_fingerprint = models.CharField(max_length=64, editable=False, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["hotel", "id"], name="reservation_hotel_id_pair"),
            models.UniqueConstraint(fields=["hotel", "request_key"], name="reservation_request_per_hotel"),
            models.CheckConstraint(condition=models.Q(headcount__gte=1), name="reservation_positive_headcount"),
        ]


class Payment(models.Model):
    class Method(models.TextChoices):
        CASH = "cash", "Cash"
        CARD = "card", "Card"
        BANK = "bank_transfer", "Bank transfer"
        ONLINE = "online", "Online"
        OTHER = "other", "Other"

    class Kind(models.TextChoices):
        DEPOSIT = "deposit", "Deposit"
        PAYMENT = "payment", "Payment"

    reservation = models.ForeignKey(Reservation, on_delete=models.PROTECT, related_name="payments")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3)
    method = models.CharField(max_length=16, choices=Method.choices)
    kind = models.CharField(max_length=10, choices=Kind.choices)
    received_on = models.DateField()
    recorded_at = models.DateTimeField(auto_now_add=True)
    request_key = models.UUIDField(editable=False)

    class Meta:
        ordering = ["-received_on", "-pk"]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="payment_positive_amount"),
            models.UniqueConstraint(fields=["reservation", "request_key"], name="payment_request_per_booking"),
        ]


class Refund(models.Model):
    reservation = models.ForeignKey(Reservation, on_delete=models.PROTECT, related_name="refunds")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3)
    method = models.CharField(max_length=16, choices=Payment.Method.choices)
    refunded_on = models.DateField()
    notes = models.CharField(max_length=500, blank=True)
    recorded_at = models.DateTimeField(auto_now_add=True)
    request_key = models.UUIDField(editable=False)

    class Meta:
        ordering = ["-refunded_on", "-pk"]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="refund_positive_amount"),
            models.UniqueConstraint(fields=["reservation", "request_key"], name="refund_request_per_booking"),
        ]


class CancellationDecision(models.Model):
    reservation = models.ForeignKey(Reservation, on_delete=models.PROTECT, related_name="cancellation_decisions")
    cancelled_at = models.DateTimeField()
    recorded_at = models.DateTimeField(auto_now_add=True)
    retained = models.DecimalField(max_digits=12, decimal_places=2)
    refund_amount = models.DecimalField(max_digits=12, decimal_places=2)
    completed_refund = models.OneToOneField(Refund, null=True, blank=True, on_delete=models.PROTECT)
    request_key = models.UUIDField(editable=False)

    class Meta:
        ordering = ["pk"]
        constraints = [
            models.UniqueConstraint(fields=["reservation", "request_key"], name="decision_request_per_booking"),
            models.UniqueConstraint(fields=["reservation", "cancelled_at"], name="one_decision_per_cancellation"),
            models.CheckConstraint(condition=models.Q(retained__gte=0, refund_amount__gte=0), name="decision_nonnegative"),
        ]


class StayStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    CONFIRMED = "confirmed", "Confirmed"
    CHECKED_IN = "checked_in", "Checked in"
    CHECKED_OUT = "checked_out", "Checked out"
    CANCELLED = "cancelled", "Cancelled"


class BookedRoom(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.PROTECT, related_name="booked_rooms")
    reservation = models.ForeignKey(Reservation, on_delete=models.PROTECT, related_name="booked_rooms")
    room = models.ForeignKey(Room, on_delete=models.PROTECT, related_name="assignments")
    arrival = models.DateField()
    departure = models.DateField()
    status = models.CharField(max_length=16, choices=StayStatus.choices)
    agreed_amount = models.DecimalField(max_digits=12, decimal_places=2)
    checked_in_at = models.DateTimeField(null=True, blank=True)
    checked_out_at = models.DateTimeField(null=True, blank=True)
    transferred_to = models.OneToOneField(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="transferred_from",
    )
    checkout_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    @property
    def charge(self):
        return self.agreed_amount if self.checkout_amount is None else self.checkout_amount

    class Meta:
        indexes = [models.Index(fields=["room", "arrival", "departure"], name="room_stay_dates")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(departure__gt=models.F("arrival")) | models.Q(
                    departure=models.F("arrival"), transferred_to__isnull=False, status=StayStatus.CHECKED_OUT,
                ), name="stay_dates_or_same_day_transfer",
            ),
            models.CheckConstraint(condition=models.Q(status__in=StayStatus.values), name="stay_valid_status"),
            models.CheckConstraint(condition=models.Q(agreed_amount__gte=0), name="stay_nonnegative_amount"),
        ]

    def clean(self):
        super().clean()
        errors = {}
        if self.hotel_id and self.room_id and not Room.objects.filter(hotel_id=self.hotel_id, pk=self.room_id).exists():
            errors["room"] = "Choose a room from this hotel."
        if self.hotel_id and self.reservation_id and not Reservation.objects.filter(
            hotel_id=self.hotel_id, pk=self.reservation_id
        ).exists():
            errors["reservation"] = "Choose a reservation from this hotel."
        if errors:
            raise ValidationError(errors)
