import csv
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.db.models import Count, F, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce, Greatest
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import serializers

from .models import Payment, Refund, StayStatus


class ReceiptSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ("id", "amount", "currency", "method", "kind", "received_on", "recorded_at")


class GuestQuery(serializers.Serializer):
    guest = serializers.CharField(max_length=301, allow_blank=True, default="")

    def filter_guest(self, queryset, prefix=""):
        for word in self.validated_data["guest"].split():
            queryset = queryset.filter(
                Q(**{f"{prefix}first_name__icontains": word}) | Q(**{f"{prefix}last_name__icontains": word})
            )
        return queryset


class PaymentHistoryQuery(GuestQuery):
    kind = serializers.ChoiceField(choices=Payment.Kind.choices, required=False)
    method = serializers.ChoiceField(choices=Payment.Method.choices, required=False)
    start = serializers.DateField(required=False)
    end = serializers.DateField(required=False)

    def validate(self, attrs):
        if "start" in attrs and "end" in attrs and attrs["start"] > attrs["end"]:
            raise serializers.ValidationError({"end": "Choose a date on or after the start date."})
        return attrs

    def transactions(self, hotel, model):
        filters = self.validated_data
        date_field = "received_on" if model is Payment else "refunded_on"
        rows = self.filter_guest(model.objects.filter(reservation__hotel=hotel), prefix="reservation__")
        if "kind" in filters:
            if model is Refund:
                return rows.none()
            rows = rows.filter(kind=filters["kind"])
        if "method" in filters:
            rows = rows.filter(method=filters["method"])
        if "start" in filters:
            rows = rows.filter(**{date_field + "__gte": filters["start"]})
        if "end" in filters:
            rows = rows.filter(**{date_field + "__lte": filters["end"]})
        return rows.select_related("reservation").prefetch_related("reservation__booked_rooms__room")


def history_index(payments, refunds):
    # Page both tables together, then load reservation details for just that page.
    receipts = payments.order_by().values("id", "recorded_at", day=F("received_on"), is_refund=Value(False))
    returns = refunds.order_by().values("id", "recorded_at", day=F("refunded_on"), is_refund=Value(True))
    return receipts.union(returns, all=True).order_by("-day", "-recorded_at", "-is_refund", "-id")


class HotelReceiptSerializer(ReceiptSerializer):
    reservation_id = serializers.IntegerField(read_only=True)
    guest = serializers.SerializerMethodField()
    rooms = serializers.SerializerMethodField()

    class Meta(ReceiptSerializer.Meta):
        fields = ReceiptSerializer.Meta.fields + ("reservation_id", "guest", "rooms")

    def get_guest(self, payment):
        booking = payment.reservation
        return f"{booking.first_name} {booking.last_name}"

    def get_rooms(self, payment):
        return sorted({stay.room.number for stay in payment.reservation.booked_rooms.all()})


class HotelRefundSerializer(HotelReceiptSerializer):
    kind = serializers.SerializerMethodField()

    class Meta:
        model = Refund
        fields = ("id", "reservation_id", "guest", "rooms", "amount", "currency", "method", "kind",
                  "refunded_on", "recorded_at")

    def get_kind(self, refund):
        return "refund"


def spreadsheet_text(value):
    # Keep guest-entered names and room labels from being interpreted as formulas.
    if value.lstrip().startswith(("=", "+", "-", "@", "＝", "＋", "－", "＠")):
        return "'" + value
    return value


def payment_csv(payments, hotel_id, language):
    bg = language == "bg"
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="roomwise-payments-{hotel_id}.csv"'
    response.write("\ufeff")
    writer = csv.writer(response, delimiter=";" if bg else ",")
    writer.writerow(
        ["Плащане №", "Резервация №", "Дата на получаване", "Гост", "Стаи", "Вид", "Метод", "Сума", "Валута"]
        if bg else
        ["Payment ID", "Reservation ID", "Date received", "Guest", "Rooms", "Type", "Method", "Amount", "Currency"]
    )
    methods = {
        "cash": "В брой", "card": "Карта", "bank_transfer": "Банков превод",
        "online": "Онлайн", "other": "Друго",
    }
    kinds = {"deposit": "Депозит", "payment": "Плащане"}
    serializer = HotelReceiptSerializer()
    for payment in payments.iterator(chunk_size=500):
        amount = format(payment.amount, ".2f")
        writer.writerow([
            payment.pk, payment.reservation_id, payment.received_on.isoformat(),
            spreadsheet_text(serializer.get_guest(payment)),
            ", ".join(spreadsheet_text(room) for room in serializer.get_rooms(payment)),
            kinds[payment.kind] if bg else payment.get_kind_display(),
            methods[payment.method] if bg else payment.get_method_display(),
            amount.replace(".", ",") if bg else amount, payment.currency,
        ])
    return response


class RecordPaymentSerializer(serializers.Serializer):
    request_key = serializers.UUIDField()
    version = serializers.CharField(max_length=64)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    method = serializers.ChoiceField(choices=Payment.Method.choices)
    kind = serializers.ChoiceField(choices=Payment.Kind.choices)
    received_on = serializers.DateField()

    def validate_received_on(self, value):
        hotel = self.context["view"].hotel
        if value > timezone.localdate(timezone=ZoneInfo(hotel.time_zone)):
            raise serializers.ValidationError("Choose today or an earlier date.", code="future")
        return value


class RefundSerializer(serializers.ModelSerializer):
    class Meta:
        model = Refund
        fields = ("id", "amount", "currency", "method", "refunded_on", "notes", "recorded_at")


class CheckoutRefundSerializer(serializers.Serializer):
    request_key = serializers.UUIDField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    method = serializers.ChoiceField(choices=Payment.Method.choices)
    notes = serializers.CharField(max_length=500, allow_blank=True, default="")
    confirmed = serializers.BooleanField()

    def validate_confirmed(self, value):
        if not value:
            raise serializers.ValidationError("Confirm that the money has been returned.")
        return value


class RecordRefundSerializer(CheckoutRefundSerializer):
    version = serializers.CharField(max_length=64)
    refunded_on = serializers.DateField()

    def validate_refunded_on(self, value):
        zone = ZoneInfo(self.context["view"].hotel.time_zone)
        if value > timezone.localdate(timezone=zone):
            raise serializers.ValidationError("Choose today or an earlier date.", code="future")
        return value


CHARGEABLE_STATUSES = (StayStatus.CONFIRMED, StayStatus.CHECKED_IN, StayStatus.CHECKED_OUT)


def reservation_balances(hotel):
    # Keep receipts separate from the room join so neither sum is multiplied.
    zero = Decimal("0.00")

    def total_for(model):
        totals = (
            model.objects.filter(reservation_id=OuterRef("pk"))
            .order_by().values("reservation_id").annotate(total=Sum("amount")).values("total")
        )
        return Coalesce(Subquery(totals), zero)

    return hotel.reservations.filter(
        booked_rooms__status__in=CHARGEABLE_STATUSES,
    ).annotate(
        remaining=Count("booked_rooms", filter=~Q(booked_rooms__status=StayStatus.CHECKED_OUT)),
        charges=Sum(Coalesce("booked_rooms__checkout_amount", "booked_rooms__agreed_amount")),
        received=total_for(Payment) - total_for(Refund),
    ).annotate(balance=Greatest(F("charges") - F("received"), zero))


def hotel_outstanding(hotel):
    zero = Decimal("0.00")
    # Payments belong to the whole reservation, so wait for the last room to leave.
    return reservation_balances(hotel).aggregate(
        outstanding=Sum("balance", default=zero),
        unpaid_after_checkout=Sum("balance", filter=Q(remaining=0), default=zero),
    )


def payment_summary(booking, rooms):
    receipts = booking.payments.all()
    refunds = booking.refunds.all()
    gross = sum((receipt.amount for receipt in receipts), Decimal("0.00"))
    refunded = sum((refund.amount for refund in refunds), Decimal("0.00"))
    paid = gross - refunded
    active = [room for room in rooms if room.display_status not in (StayStatus.CANCELLED, "expired")]
    due = sum((room.charge for room in active), Decimal("0.00"))
    balance = due - paid
    if not active:
        status = None
    elif balance <= 0:
        status = "fully_paid"
    elif paid == 0:
        status = "unpaid"
    elif all(receipt.kind == Payment.Kind.DEPOSIT for receipt in receipts):
        status = "deposit"
    else:
        status = "partially_paid"
    return {
        "status": status,
        "received": str(paid),
        "gross_received": str(gross),
        "refunded": str(refunded),
        "refunds": RefundSerializer(refunds, many=True).data,
        "outstanding": str(max(Decimal("0.00"), balance)),
        "excess": str(max(Decimal("0.00"), -balance)),
        "receipts": ReceiptSerializer(receipts, many=True).data,
    }
