"""Authentication API endpoints."""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.serializers import UserSerializer
from apps.common.idempotency import idempotent
from apps.permissions.services import authz

from . import services
from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    RefreshSerializer,
    SelectCompanySerializer,
    TOTPConfirmSerializer,
    TOTPDisableSerializer,
)


def _companies_payload(user):
    from apps.memberships.models import Membership

    memberships = Membership.objects.filter(
        user=user, status=Membership.Status.ACTIVE
    ).select_related("company")
    return [
        {
            "id": str(m.company.id),
            "name": m.company.name,
            "slug": m.company.slug,
            "membership_id": str(m.id),
            "job_title": m.job_title,
        }
        for m in memberships
        if m.company.is_active
    ]


class LoginView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_scope = "login"

    @extend_schema(tags=["auth"], request=LoginSerializer)
    def post(self, request):
        data = LoginSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        user, access, refresh = services.login(
            data.validated_data["identifier"],
            data.validated_data["password"],
            totp_code=data.validated_data.get("totp_code") or None,
            request=request,
        )
        return Response(
            {
                "access": access,
                "refresh": refresh,
                "user": UserSerializer(user).data,
                "companies": _companies_payload(user),
            }
        )


class RefreshView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    @extend_schema(tags=["auth"], request=RefreshSerializer)
    def post(self, request):
        data = RefreshSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        access, refresh = services.rotate_refresh(data.validated_data["refresh"], request=request)
        return Response({"access": access, "refresh": refresh})


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"], request=None)
    def post(self, request):
        session_id = request.auth.get("session_id") if request.auth else None
        if session_id:
            services.logout(session_id, user=request.user, request=request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class LogoutAllView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"], request=None)
    def post(self, request):
        count = services.logout_all(request.user, request=request)
        return Response({"revoked": count})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"])
    def get(self, request):
        company_id = request.auth.get("company_id") if request.auth else None
        membership = None
        permissions: list[str] = []
        if company_id:
            from apps.memberships.models import Membership

            membership = Membership.objects.filter(user=request.user, company_id=company_id).first()
            permissions = authz.permission_codes(membership)
        return Response(
            {
                "user": UserSerializer(request.user).data,
                "current_company_id": company_id,
                "permissions": permissions,
                "companies": _companies_payload(request.user),
            }
        )


class CompaniesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"])
    def get(self, request):
        return Response({"results": _companies_payload(request.user)})


class SelectCompanyView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"], request=SelectCompanySerializer)
    def post(self, request):
        data = SelectCompanySerializer(data=request.data)
        data.is_valid(raise_exception=True)
        session_id = request.auth.get("session_id") if request.auth else None
        access, company = services.select_company(
            request.user, data.validated_data["company_id"], session_id=session_id, request=request
        )
        return Response(
            {"access": access, "company": {"id": str(company.id), "name": company.name}}
        )


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"], request=ChangePasswordSerializer)
    def post(self, request):
        data = ChangePasswordSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.change_password(
            request.user,
            data.validated_data["old_password"],
            data.validated_data["new_password"],
            request=request,
        )
        return Response({"detail": "Парол иваз шуд. Сессияҳо баста шуданд."})


class TOTPSetupView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"], request=None)
    def post(self, request):
        secret, uri = services.setup_totp(request.user, request=request)
        return Response({"secret": secret, "provisioning_uri": uri})


class TOTPConfirmView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"], request=TOTPConfirmSerializer)
    def post(self, request):
        data = TOTPConfirmSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        recovery = services.confirm_totp(request.user, data.validated_data["code"], request=request)
        return Response({"recovery_codes": recovery})


class TOTPDisableView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"], request=TOTPDisableSerializer)
    def post(self, request):
        data = TOTPDisableSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.disable_totp(request.user, data.validated_data["password"], request=request)
        return Response({"detail": "2FA хомӯш шуд."})


class OTPRequestView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_scope = "otp"

    @extend_schema(tags=["auth"], request=OTPRequestSerializer)
    @idempotent("otp_request", required=False)
    def post(self, request):
        data = OTPRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        _, exposed = services.request_otp(
            data.validated_data["purpose"],
            data.validated_data["channel"],
            data.validated_data["target"],
            request=request,
        )
        payload = {"detail": "Код фиристода шуд."}
        if exposed is not None:  # only in dev/test (OTP_EXPOSE_CODE)
            payload["debug_code"] = exposed
        return Response(payload)


class OTPVerifyView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_scope = "otp"

    @extend_schema(tags=["auth"], request=OTPVerifySerializer)
    def post(self, request):
        data = OTPVerifySerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.verify_otp(
            data.validated_data["purpose"],
            data.validated_data["target"],
            data.validated_data["code"],
            channel=data.validated_data["channel"],
            request=request,
        )
        return Response({"detail": "Код тасдиқ шуд."})
