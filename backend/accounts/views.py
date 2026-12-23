from django.contrib.auth import authenticate, login, logout
from django.middleware.csrf import get_token
from rest_framework import serializers, status
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
    renderer_classes,
)
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response

from .serializers import AccountSerializer, LoginSerializer, RegistrationSerializer


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
@renderer_classes([JSONRenderer])
def csrf_token(request):
    return Response({"csrfToken": get_token(request)}, headers={"Cache-Control": "no-store"})


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@renderer_classes([JSONRenderer])
def register(request):
    # Registration is anonymous, so check CSRF before a session exists.
    SessionAuthentication().enforce_csrf(request)
    serializer = RegistrationSerializer(data=request.data)
    try:
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
    except serializers.ValidationError as exc:
        return Response({"errors": exc.get_full_details()}, status=status.HTTP_400_BAD_REQUEST)
    login(request, user)
    return Response(
        serializer.data, status=status.HTTP_201_CREATED, headers={"Cache-Control": "no-store"}
    )


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@renderer_classes([JSONRenderer])
def sign_in(request):
    SessionAuthentication().enforce_csrf(request)
    serializer = LoginSerializer(data=request.data)
    if not serializer.is_valid():
        errors = serializers.ValidationError(serializer.errors).get_full_details()
        return Response({"errors": errors}, status=status.HTTP_400_BAD_REQUEST)

    user = authenticate(request, **serializer.validated_data)
    if user is None:
        return Response(
            {"errors": {"non_field_errors": [{
                "code": "invalid_credentials",
                "message": "Incorrect email or password.",
            }]}},
            status=status.HTTP_400_BAD_REQUEST,
        )

    login(request, user)
    return Response(
        {"user": AccountSerializer(user).data, "csrfToken": get_token(request)},
        headers={"Cache-Control": "no-store"},
    )


@api_view(["GET"])
@authentication_classes([SessionAuthentication])
@permission_classes([IsAuthenticated])
@renderer_classes([JSONRenderer])
def current_account(request):
    hotels = list(request.user.hotels.order_by("id").values("id", "name", "city", "time_zone"))
    return Response(
        {
            "user": AccountSerializer(request.user).data,
            "first_hotel": hotels[0] if hotels else None,
            "hotels": hotels,
        },
        headers={"Cache-Control": "no-store"},
    )


@api_view(["POST"])
@authentication_classes([SessionAuthentication])
@permission_classes([AllowAny])
@renderer_classes([JSONRenderer])
def sign_out(request):
    # SessionAuthentication checks CSRF for active sessions. An expired
    # session is already signed out, so a retry can safely succeed.
    if request.user.is_authenticated:
        logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT, headers={"Cache-Control": "no-store"})
