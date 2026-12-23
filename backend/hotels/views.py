from contextlib import contextmanager
from datetime import date, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.db import IntegrityError, transaction
from django.db.models import Case, Count, Exists, Max, Min, OuterRef, ProtectedError, Q, Sum, When
from django.db.models.functions import Coalesce, Least, TruncDate
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import mixins, serializers, viewsets
from rest_framework.authentication import SessionAuthentication
from rest_framework.generics import get_object_or_404
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response

from .availability import active_stay_filter, available_rooms, check_selection
from .bookings import (
    BookingFilters, BookingSerializer, CancelBookingSerializer, EditBookingSerializer, book_rooms,
    CheckInSerializer, CheckOutSerializer, booking_details, cancel_booking, check_in, check_out,
    ExtensionSerializer, extend_stay,
    TransferSerializer, transfer_room,
    matching_bookings, validate_arrivals,
)
from .models import Hotel, HousekeepingStatus, Payment, Refund, RoomType, StayStatus
from .payments import (
    CancellationDecisionSerializer,
    CHARGEABLE_STATUSES, GuestQuery, HotelReceiptSerializer, HotelRefundSerializer, PaymentHistoryQuery,
    RecordPaymentSerializer, RecordRefundSerializer, history_index, hotel_outstanding, payment_csv, reservation_balances,
)
from .occupancy import closing_counts, record_occupancy
from .quotes import QuoteSerializer, quote_stay
from .serializers import (
    AvailabilityQuerySerializer, AvailableRoomSerializer,
    HotelSerializer, HotelSettingsSerializer, RoomListSerializer,
    RoomSerializer, RoomTypeSerializer,
)


class HotelPagination(PageNumberPagination):
    page_size = 25


@method_decorator(never_cache, name="dispatch")
class OwnerViewSet(viewsets.GenericViewSet):
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsAuthenticated]
    renderer_classes = [JSONRenderer]
    pagination_class = HotelPagination

    def handle_exception(self, exc):
        if isinstance(exc, serializers.ValidationError):
            return Response({"errors": exc.get_full_details()}, status=exc.status_code)
        return super().handle_exception(exc)


class HotelViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    OwnerViewSet,
):
    serializer_class = HotelSerializer
    lookup_url_kwarg = "hotel_id"

    def get_serializer_class(self):
        return HotelSettingsSerializer if self.action == "partial_update" else HotelSerializer

    def get_queryset(self):
        return Hotel.objects.filter(owner=self.request.user).order_by("id")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class HotelScopedViewSet(OwnerViewSet):
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.hotel = get_object_or_404(
            Hotel.objects.filter(owner=request.user), pk=kwargs["hotel_id"]
        )


class CalendarQuery(serializers.Serializer):
    start = serializers.DateField()
    days = serializers.ChoiceField(choices=[7, 14, 30])


class CalendarViewSet(HotelScopedViewSet):
    serializer_class = CalendarQuery

    def retrieve(self, request, **kwargs):
        query = self.get_serializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        start = query.validated_data["start"]
        end = start + timedelta(days=min(query.validated_data["days"] - 1, (date.max - start).days))
        # Completed stays remain visible in history without blocking inventory.
        stays = self.hotel.booked_rooms.filter(
            active_stay_filter() | Q(status=StayStatus.CHECKED_OUT),
            arrival__lte=end, departure__gt=start,
        ).annotate(calendar_end=Least(
            "departure", Coalesce(TruncDate("checked_out_at", tzinfo=ZoneInfo(self.hotel.time_zone)), "departure"),
        )).filter(calendar_end__gt=start).select_related("reservation").order_by("room_id", "arrival", "id")
        return Response({"stays": [
            {
                "id": stay.pk, "room_id": stay.room_id, "reservation_id": stay.reservation_id,
                "arrival": stay.arrival, "departure": stay.calendar_end, "status": stay.status,
                "name": f"{stay.reservation.first_name} {stay.reservation.last_name}",
                "headcount": stay.reservation.headcount,
                "deadline": stay.reservation.pending_deadline if stay.status == StayStatus.PENDING else None,
            }
            for stay in stays if stay.calendar_end > stay.arrival
        ]})


class AvailabilityViewSet(HotelScopedViewSet):
    serializer_class = AvailableRoomSerializer

    def retrieve(self, request, **kwargs):
        query = AvailabilityQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data
        arrival, departure = params["arrival"], params["departure"]
        editing = get_object_or_404(self.hotel.reservations, pk=params["editing"]) if "editing" in params else None
        rooms = list(available_rooms(self.hotel, arrival, departure, editing=editing))
        result = {
            "arrival": arrival.isoformat(),
            "departure": departure.isoformat(),
            "nights": (departure - arrival).days,
            "rooms": self.get_serializer(rooms, many=True).data,
        }
        if "room_id" in params:
            result["selection"] = check_selection(rooms, params["room_id"], params["headcount"])
        return Response(result)


class BookingViewSet(HotelScopedViewSet):
    serializer_class = BookingSerializer

    def payments(self, request, pk, **kwargs):
        booking = get_object_or_404(matching_bookings(self.hotel), pk=pk)
        return Response(booking_details(booking, self.hotel)["payment"])

    @transaction.atomic
    def decide_cancellation(self, request, pk, **kwargs):
        serializer = CancellationDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        fields = dict(serializer.validated_data)
        version = fields.pop("version")
        get_object_or_404(self.hotel.reservations.select_for_update(), pk=pk)
        booking = matching_bookings(self.hotel).get(pk=pk)
        current = booking_details(booking, self.hotel)
        prior = next((d for d in booking.cancellation_decisions.all() if d.request_key == fields["request_key"]), None)
        if prior:
            if any(getattr(prior, key) != value for key, value in fields.items()):
                return Response({"code": "request_key_reused"}, status=409)
            return Response(current)
        if version != current["version"]:
            return Response({"code": "stale_booking"}, status=409)
        available = Decimal(current["payment"]["cancellation_available"])
        if not available or fields["retained"] + fields["refund_amount"] != available:
            return Response({"code": "invalid_cancellation_amount"}, status=409)
        latest = max(s.cancelled_at for s in booking.booked_rooms.all() if s.cancelled_at)
        booking.cancellation_decisions.create(cancelled_at=latest, **fields)
        return Response(booking_details(matching_bookings(self.hotel).get(pk=pk), self.hotel), status=201)

    @transaction.atomic
    def record_refund(self, request, pk, **kwargs):
        serializer = RecordRefundSerializer(data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        fields = dict(serializer.validated_data)
        version = fields.pop("version")
        fields.pop("confirmed")
        decision_id = fields.pop("decision_id", None)
        # Use the same lock as checkout and payments before calculating the available balance.
        get_object_or_404(self.hotel.reservations.select_for_update(), pk=pk)
        booking = matching_bookings(self.hotel).get(pk=pk)
        current = booking_details(booking, self.hotel)
        prior = next((r for r in booking.refunds.all() if r.request_key == fields["request_key"]), None)
        if prior:
            linked = next((d.pk for d in booking.cancellation_decisions.all() if d.completed_refund_id == prior.pk), None)
            if linked != decision_id or any(getattr(prior, key) != value for key, value in fields.items()):
                return Response({"code": "request_key_reused"}, status=409)
            return Response(current)
        if current["version"] != version:
            return Response({"code": "stale_booking"}, status=409)

        zone = ZoneInfo(self.hotel.time_zone)
        day = fields["refunded_on"]
        decision = None
        if decision_id:
            decision = get_object_or_404(booking.cancellation_decisions, pk=decision_id)
            if (decision.completed_refund_id or fields["amount"] != decision.refund_amount
                    or day < decision.cancelled_at.astimezone(zone).date()):
                return Response({"code": "invalid_cancellation_refund"}, status=409)
        elif not any(
            stay.status == StayStatus.CHECKED_OUT and stay.checked_out_at
            and stay.checked_out_at.astimezone(zone).date() < stay.departure
            and stay.checked_out_at.astimezone(zone).date() <= day
            for stay in booking.booked_rooms.all()
        ):
            return Response({"code": "early_checkout_required"}, status=409)

        # Later receipts cannot fund a backdated refund.
        later = sum(p.amount for p in booking.payments.all() if p.received_on > day)
        basis = "received" if decision else "excess"
        available = max(Decimal("0.00"), Decimal(current["payment"][basis]) - later)
        if fields["amount"] > available:
            return Response({"code": "refund_exceeds_excess", "available": format(available, ".2f")}, status=409)
        refund = booking.refunds.create(**fields, currency=self.hotel.currency)
        if decision:
            decision.completed_refund = refund
            decision.save(update_fields=["completed_refund"])
        updated = matching_bookings(self.hotel).get(pk=pk)
        return Response(booking_details(updated, self.hotel), status=201)

    @transaction.atomic
    def record_payment(self, request, pk, **kwargs):
        serializer = RecordPaymentSerializer(data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        fields = dict(serializer.validated_data)
        version = fields.pop("version")
        # Serialize receipts with booking edits, checkout and cancellation.
        booking = get_object_or_404(self.hotel.reservations.select_for_update(), pk=pk)
        current = booking_details(matching_bookings(self.hotel).get(pk=pk), self.hotel)
        prior = booking.payments.filter(request_key=fields["request_key"]).first()
        if prior:
            if any(getattr(prior, key) != value for key, value in fields.items()):
                return Response({"code": "request_key_reused"}, status=409)
            return Response(current)
        if current["version"] != version:
            return Response({"code": "stale_booking"}, status=409)
        if current["payment"]["status"] is None:
            return Response({"code": "inactive_booking"}, status=409)
        booking.payments.create(**fields, currency=self.hotel.currency)
        return Response(booking_details(matching_bookings(self.hotel).get(pk=pk), self.hotel), status=201)

    def retrieve(self, request, pk, **kwargs):
        booking = get_object_or_404(matching_bookings(self.hotel), pk=pk)
        return Response(booking_details(booking, self.hotel))

    def list(self, request, **kwargs):
        filters = BookingFilters(data=request.query_params)
        filters.is_valid(raise_exception=True)
        page = self.paginate_queryset(matching_bookings(self.hotel, **filters.validated_data))
        return self.get_paginated_response([booking_details(item, self.hotel) for item in page])

    def create(self, request, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return book_rooms(self.hotel, serializer.validated_data)

    def update(self, request, pk, **kwargs):
        serializer = EditBookingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return book_rooms(self.hotel, serializer.validated_data, booking_id=pk)

    def check_in(self, request, pk, **kwargs):
        serializer = CheckInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return check_in(self.hotel, pk, serializer.validated_data)

    def transfer(self, request, pk, **kwargs):
        serializer = TransferSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return transfer_room(self.hotel, pk, serializer.validated_data)

    def extend(self, request, pk, **kwargs):
        serializer = ExtensionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return extend_stay(self.hotel, pk, serializer.validated_data)

    def check_out(self, request, pk, **kwargs):
        serializer = CheckOutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return check_out(self.hotel, pk, serializer.validated_data)

    def cancel(self, request, pk, **kwargs):
        serializer = CancelBookingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return cancel_booking(self.hotel, pk, **serializer.validated_data)


class QuoteViewSet(HotelScopedViewSet):
    serializer_class = QuoteSerializer

    def create(self, request, **kwargs):
        query = self.get_serializer(data=request.data)
        query.is_valid(raise_exception=True)
        editing = None
        if "editing" in request.query_params:
            booking_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1).run_validation(
                request.query_params["editing"]
            )
            editing = get_object_or_404(self.hotel.reservations, pk=booking_id)
        validate_arrivals(self.hotel, query.validated_data["rooms"], editing)
        quote = quote_stay(self.hotel, **query.validated_data, editing=editing)
        if quote is None:
            return Response({"code": "room_unavailable"}, status=409)
        return Response(quote)


class BalancePagination(PageNumberPagination):
    page_size = 5


class OutstandingQuery(GuestQuery):
    checked_out_only = serializers.BooleanField(default=False)


class OutstandingViewSet(HotelScopedViewSet):
    pagination_class = BalancePagination

    def list(self, request, **kwargs):
        query = OutstandingQuery(data=request.query_params)
        query.is_valid(raise_exception=True)
        balances = (
            reservation_balances(self.hotel).filter(balance__gt=0)
            .annotate(
                arrival=Min("booked_rooms__arrival"),
                departure=Max("booked_rooms__departure"),
                priority=Case(When(remaining=0, then=0), default=1),
            )
            .order_by("priority", "departure", "pk")
            .prefetch_related("booked_rooms__room")
        )
        if query.validated_data["checked_out_only"]:
            balances = balances.filter(remaining=0)
        balances = query.filter_guest(balances)
        rows = []
        for booking in self.paginate_queryset(balances):
            stays = [s for s in booking.booked_rooms.all() if s.status in CHARGEABLE_STATUSES]
            status = StayStatus.CONFIRMED
            if not booking.remaining:
                status = StayStatus.CHECKED_OUT
            elif any(s.status == StayStatus.CHECKED_IN for s in stays):
                status = StayStatus.CHECKED_IN
            rows.append({
                "id": booking.pk,
                "guest": f"{booking.first_name} {booking.last_name}",
                "rooms": sorted({s.room.number for s in stays}),
                "arrival": booking.arrival,
                "departure": booking.departure,
                "status": status,
                "balance": format(booking.balance, ".2f"),
                "currency": self.hotel.currency,
            })
        return self.get_paginated_response(rows)


class PaymentHistoryViewSet(HotelScopedViewSet):
    serializer_class = PaymentHistoryQuery

    def filters(self):
        query = self.get_serializer(data=self.request.query_params)
        query.is_valid(raise_exception=True)
        return query

    def export(self, request, **kwargs):
        query = self.filters()
        return payment_csv(
            query.transactions(self.hotel, Payment), query.transactions(self.hotel, Refund),
            self.hotel.pk, request.query_params.get("language", "en"),
        )

    def list(self, request, **kwargs):
        query = self.filters()
        payments = query.transactions(self.hotel, Payment)
        refunds = query.transactions(self.hotel, Refund)
        page = self.paginate_queryset(history_index(payments, refunds))
        receipts = payments.in_bulk([row["id"] for row in page if not row["is_refund"]])
        returned = refunds.in_bulk([row["id"] for row in page if row["is_refund"]])
        response = self.get_paginated_response([
            HotelRefundSerializer(returned[row["id"]]).data if row["is_refund"]
            else HotelReceiptSerializer(receipts[row["id"]]).data for row in page
        ])
        gross = payments.aggregate(total=Sum("amount", default=Decimal("0.00")))["total"]
        refunded = refunds.aggregate(total=Sum("amount", default=Decimal("0.00")))["total"]
        response.data.update(total=format(gross - refunded, ".2f"), refunded=format(refunded, ".2f"),
                             currency=self.hotel.currency)
        return response


class DashboardViewSet(HotelScopedViewSet):
    def retrieve(self, request, **kwargs):
        counts = dict.fromkeys(HousekeepingStatus.values, 0)
        counts.update(
            self.hotel.rooms.values_list("housekeeping_status").annotate(total=Count("id"))
        )
        in_service = sum(counts.values()) - counts[HousekeepingStatus.OUT_OF_SERVICE]
        now = timezone.now()
        today = now.astimezone(ZoneInfo(self.hotel.time_zone)).date()
        # Sum receipts directly so a multi-room reservation counts each payment once.
        month_start = today.replace(day=1)
        receipts = Payment.objects.filter(
            reservation__hotel=self.hotel, received_on__range=(month_start, today),
        ).values("received_on").annotate(total=Sum("amount"))
        daily_cents = [0] * today.day
        for row in receipts:
            daily_cents[row["received_on"].day - 1] = int(row["total"] * 100)
        refunds = Refund.objects.filter(
            reservation__hotel=self.hotel, refunded_on__range=(month_start, today),
        ).values("refunded_on").annotate(total=Sum("amount"))
        for row in refunds:
            daily_cents[row["refunded_on"].day - 1] -= int(row["total"] * 100)
        stays = self.hotel.booked_rooms.select_related("room", "reservation")
        current = list(stays.filter(status=StayStatus.CHECKED_IN).order_by("-checked_in_at", "-pk"))
        occupied = {stay.room_id for stay in current}
        # A previous guest can still be in the room on the scheduled departure day.
        blocked = stays.filter(
            active_stay_filter(now), arrival__lte=today, departure__gt=today,
        ).values("room_id")
        available = self.hotel.rooms.exclude(
            housekeeping_status=HousekeepingStatus.OUT_OF_SERVICE,
        ).exclude(pk__in=blocked).exclude(pk__in=occupied).count()

        def summary(stay):
            return {
                "id": stay.pk, "room": stay.room.number,
                "name": f"{stay.reservation.first_name} {stay.reservation.last_name}",
            }

        schedule = {"arrivals": [], "departures": [], "upcoming": []}
        expected = stays.filter(
            status=StayStatus.CONFIRMED, arrival__range=(today, today + timedelta(days=7)),
        ).order_by("arrival", "room__number", "pk")
        for stay in expected:
            group = "arrivals" if stay.arrival == today else "upcoming"
            schedule[group].append({**summary(stay), "arrival": stay.arrival, "departure": stay.departure})
        for stay in current:
            if stay.departure == today:
                schedule["departures"].append({**summary(stay), "arrival": stay.arrival, "departure": stay.departure})

        events = []
        for field in ("checked_in_at", "checked_out_at"):
            history = stays.filter(**{field + "__isnull": False})
            if field == "checked_out_at":
                history = history.filter(transferred_to__isnull=True)
            recent = history.select_related("transferred_from").order_by("-" + field, "-pk")[:5]
            for stay in recent:
                moved = field == "checked_in_at" and hasattr(stay, "transferred_from")
                events.append({**summary(stay), "event": "transfer" if moved else field, "at": getattr(stay, field)})
        events.sort(key=lambda event: event["at"], reverse=True)
        return Response({
            "housekeeping": counts,
            "schedule": schedule,
            "in_house": [{**summary(stay), "departure": stay.departure} for stay in current],
            "activity": events[:5],
            "revenue": {"month": today.strftime("%Y-%m"), "daily_cents": daily_cents},
            "occupancy_history": closing_counts(self.hotel, today),
            "local_date": today.isoformat(),
            "time_zone": self.hotel.time_zone,
            "statistics": {
                "currency": self.hotel.currency,
                "in_service": in_service,
                "occupied": len(occupied),
                "available": available,
                "net_received_today": format(Decimal(daily_cents[-1]) / 100, ".2f"),
                "received_this_month": format(Decimal(sum(daily_cents)) / 100, ".2f"),
                **{key: format(amount, ".2f") for key, amount in hotel_outstanding(self.hotel).items()},
            },
        })


class RoomViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, HotelScopedViewSet):
    serializer_class = RoomSerializer

    def get_serializer_class(self):
        return RoomListSerializer if self.action == "list" else RoomSerializer

    def get_queryset(self):
        rooms = self.hotel.rooms.select_related("room_type").order_by("number", "id")
        if self.action == "partial_update":
            return rooms.select_for_update(of=("self",))
        return rooms.annotate(occupied=Exists(self.hotel.booked_rooms.filter(
            room_id=OuterRef("pk"), status=StayStatus.CHECKED_IN,
        )))

    def get_paginated_response(self, data):
        response = super().get_paginated_response(data)
        response.data["currency"] = self.hotel.currency
        return response

    def create(self, request, *args, **kwargs):
        with self.room_write():
            return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        with self.room_write():
            return super().update(request, *args, **kwargs)

    @contextmanager
    def room_write(self):
        try:
            with transaction.atomic():
                hotel = Hotel.objects.select_for_update(no_key=True).get(pk=self.hotel.pk)
                yield
                record_occupancy(hotel)
        except IntegrityError as exc:
            constraint = getattr(getattr(exc.__cause__, "diag", None), "constraint_name", None)
            if constraint != "room_unique_number_per_hotel":
                raise
            raise serializers.ValidationError(
                {"number": ["This hotel already has a room with that number."]}, code="unique"
            ) from exc

    def perform_create(self, serializer):
        serializer.save(hotel=self.hotel)


class RoomTypeViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    HotelScopedViewSet,
):
    serializer_class = RoomTypeSerializer

    def get_queryset(self):
        return RoomType.objects.filter(hotel=self.hotel).order_by("id")

    def save_type(self, serializer):
        # Let the database enforce the same name rule even for concurrent requests.
        try:
            with transaction.atomic():
                serializer.save(hotel=self.hotel)
        except IntegrityError as exc:
            if getattr(getattr(exc.__cause__, "diag", None), "constraint_name", None) != "room_type_unique_name_per_hotel":
                raise
            raise serializers.ValidationError(
                {"name": ["This hotel already has a room type with that name."]}, code="unique"
            ) from exc

    def perform_create(self, serializer):
        self.save_type(serializer)

    def perform_update(self, serializer):
        self.save_type(serializer)

    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError as exc:
            raise serializers.ValidationError(
                {"non_field_errors": ["This room type is in use."]}, code="in_use"
            ) from exc
