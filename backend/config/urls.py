"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""

from django.contrib import admin
from django.urls import path

from accounts import views as account_views
from accounts.password_reset import ConfirmReset, RequestReset
from hotels.views import (
    AvailabilityViewSet, BookingViewSet, CalendarViewSet, DashboardViewSet, HotelViewSet,
    OutstandingViewSet, PaymentHistoryViewSet,
    QuoteViewSet, RoomTypeViewSet, RoomViewSet,
)
from .views import health

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", health, name="health"),
    path("api/v1/hotels/", HotelViewSet.as_view({"get": "list", "post": "create"}), name="hotel-list"),
    path("api/v1/hotels/<int:hotel_id>/calendar/", CalendarViewSet.as_view({"get": "retrieve"}), name="hotel-calendar"),
    path("api/v1/hotels/<int:hotel_id>/reservations/", BookingViewSet.as_view({"get": "list", "post": "create"}), name="reservation-list"),
    path("api/v1/hotels/<int:hotel_id>/reservations/<int:pk>/", BookingViewSet.as_view({"get": "retrieve", "patch": "update"}), name="reservation-edit"),
    path(
        "api/v1/hotels/<int:hotel_id>/reservations/<int:pk>/check-in/",
        BookingViewSet.as_view({"post": "check_in"}), name="reservation-check-in",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/reservations/<int:pk>/cancellation-decision/",
        BookingViewSet.as_view({"post": "decide_cancellation"}), name="cancellation-decision",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/reservations/<int:pk>/refunds/",
        BookingViewSet.as_view({"post": "record_refund"}), name="reservation-refunds",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/reservations/<int:pk>/payments/",
        BookingViewSet.as_view({"get": "payments", "post": "record_payment"}), name="reservation-payments",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/reservations/<int:pk>/transfer/",
        BookingViewSet.as_view({"post": "transfer"}), name="reservation-transfer",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/reservations/<int:pk>/extend/",
        BookingViewSet.as_view({"post": "extend"}), name="reservation-extend",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/reservations/<int:pk>/check-out/",
        BookingViewSet.as_view({"post": "check_out"}), name="reservation-check-out",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/reservations/<int:pk>/cancel/",
        BookingViewSet.as_view({"post": "cancel"}), name="reservation-cancel",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/reservations/quote/",
        QuoteViewSet.as_view({"post": "create"}),
        name="reservation-quote",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/availability/",
        AvailabilityViewSet.as_view({"get": "retrieve"}),
        name="hotel-availability",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/payments/outstanding/",
        OutstandingViewSet.as_view({"get": "list"}),
        name="hotel-outstanding",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/payments/export/",
        PaymentHistoryViewSet.as_view({"get": "export"}),
        name="hotel-payments-export",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/payments/",
        PaymentHistoryViewSet.as_view({"get": "list"}),
        name="hotel-payments",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/dashboard/",
        DashboardViewSet.as_view({"get": "retrieve"}),
        name="hotel-dashboard",
    ),
    path("api/v1/hotels/<int:hotel_id>/", HotelViewSet.as_view({"get": "retrieve", "patch": "partial_update"}), name="hotel-detail"),
    path("api/v1/hotels/<int:hotel_id>/rooms/", RoomViewSet.as_view({"get": "list", "post": "create"}), name="room-list"),
    path("api/v1/hotels/<int:hotel_id>/rooms/<int:pk>/", RoomViewSet.as_view({"patch": "partial_update"}), name="room-detail"),
    path(
        "api/v1/hotels/<int:hotel_id>/room-types/",
        RoomTypeViewSet.as_view({"get": "list", "post": "create"}),
        name="room-type-list",
    ),
    path(
        "api/v1/hotels/<int:hotel_id>/room-types/<int:pk>/",
        RoomTypeViewSet.as_view({"get": "retrieve", "patch": "partial_update", "delete": "destroy"}),
        name="room-type-detail",
    ),
    path("api/v1/auth/csrf/", account_views.csrf_token, name="csrf-token"),
    path("api/v1/auth/register/", account_views.register, name="register"),
    path("api/v1/auth/login/", account_views.sign_in, name="login"),
    path("api/v1/auth/logout/", account_views.sign_out, name="logout"),
    path("api/v1/auth/me/", account_views.current_account, name="current-account"),
    path("api/v1/auth/password-reset/", RequestReset.as_view(), name="password-reset"),
    path("api/v1/auth/password-reset/confirm/", ConfirmReset.as_view(), name="password-reset-confirm"),
]
