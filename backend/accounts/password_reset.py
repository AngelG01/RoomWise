from django.conf import settings
from django.contrib.auth.forms import PasswordResetForm, SetPasswordForm
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers, status
from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import AllowAny
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from .models import User


class ResetThrottle(AnonRateThrottle):
    scope = "password_reset"
    rate = "20/hour"


class ResetView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    renderer_classes = [JSONRenderer]
    throttle_classes = [ResetThrottle]

    def initial(self, request, *args, **kwargs):
        if request.method == "POST":
            SessionAuthentication().enforce_csrf(request)
        super().initial(request, *args, **kwargs)

    def handle_exception(self, exc):
        if isinstance(exc, serializers.ValidationError):
            return Response({"errors": exc.get_full_details()}, status=status.HTTP_400_BAD_REQUEST)
        return super().handle_exception(exc)


class RequestFields(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    language = serializers.ChoiceField(choices=["en", "bg"], default="en")


class RequestReset(ResetView):
    def post(self, request):
        fields = RequestFields(data=request.data)
        fields.is_valid(raise_exception=True)
        form = PasswordResetForm(fields.validated_data)
        if not form.is_valid():
            return Response({"errors": form.errors.get_json_data()}, status=status.HTTP_400_BAD_REQUEST)
        form.save(
            domain_override="RoomWise",
            subject_template_name="accounts/reset_subject.txt",
            email_template_name="accounts/reset_email.txt",
            extra_email_context={
                "origin": settings.FRONTEND_ORIGIN,
                "language": fields.validated_data["language"],
            },
        )
        return Response({"status": "accepted"}, status=status.HTTP_202_ACCEPTED)


class ResetFields(serializers.Serializer):
    uid = serializers.CharField(max_length=64)
    token = serializers.CharField(max_length=128)
    password = serializers.CharField(max_length=128, trim_whitespace=False)
    confirm = serializers.CharField(max_length=128, trim_whitespace=False)


class ConfirmReset(ResetView):
    @transaction.atomic
    def post(self, request):
        fields = ResetFields(data=request.data)
        fields.is_valid(raise_exception=True)
        data = fields.validated_data
        # Lock until the password changes so concurrent submissions cannot reuse a link.
        try:
            uid = int(urlsafe_base64_decode(data["uid"]))
            if not 0 < uid < 2**63:
                raise ValueError
            user = User.objects.select_for_update().get(pk=uid, is_active=True)
        except (ValueError, OverflowError, User.DoesNotExist, ValidationError):
            user = None
        if not user or not default_token_generator.check_token(user, data["token"]):
            raise serializers.ValidationError(
                {"token": ["This link is invalid or expired."]}, code="invalid_token"
            )
        form = SetPasswordForm(user, {
            "new_password1": data["password"],
            "new_password2": data["confirm"],
        })
        if not form.is_valid():
            errors = form.errors.get_json_data()
            key = "confirm" if form.has_error("new_password2", "password_mismatch") else "password"
            return Response({"errors": {key: errors["new_password2"]}}, status=status.HTTP_400_BAD_REQUEST)
        form.save()
        return Response(status=status.HTTP_204_NO_CONTENT)
