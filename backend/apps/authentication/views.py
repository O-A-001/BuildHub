"""Authentication API endpoints."""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.serializers import UserPreferencesSerializer, UserSerializer
from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.throttling import (
    PublicScopedRateThrottle,
    ThrottleScope,
    UserScopedRateThrottle,
)
from apps.permissions.services import authz

from . import cookies, services
from .serializers import (
    ChangePasswordSerializer,
    CompanyListResponseSerializer,
    DetailResponseSerializer,
    LoginResponseSerializer,
    LoginSerializer,
    LogoutAllResponseSerializer,
    MePreferencesResponseSerializer,
    MeResponseSerializer,
    OTPRequestResponseSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RefreshSerializer,
    SelectCompanyResponseSerializer,
    SelectCompanySerializer,
    TokenPairResponseSerializer,
    TOTPConfirmResponseSerializer,
    TOTPConfirmSerializer,
    TOTPDisableSerializer,
    TOTPSetupResponseSerializer,
    TOTPSetupSerializer,
)

# =============================================================================
# Throttle-и барқарорсозии парол (Phase 16)
# =============================================================================
# *** ЧАРО SCOPE ДАР ``view.throttle_scope`` АСТ, НА ДАР СИНФИ THROTTLE ***
#
# Нусхаи аввал ду синфи худсохт бо ``get_scope()``-и override-шуда ва
# пешфарзи КОДии rate дошт. Ин як чизи муҳимро мешикаст:
# ``apps.common.throttling._view_declared_scopes`` scope-ро маҳз аз
# ``view.throttle_scope`` мехонад, бинобар ин ``check_throttle_scopes``
# (``manage.py check``) ин ду scope-ро ҲЕҶ ГОҲ намедид. Натиҷа — ҳимоя ба
# назар «сахт» менамуд, вале аз санҷиши худи лоиҳа ПИНҲОН буд ва ҳадҳо
# аз ``DEFAULT_THROTTLE_RATES`` умуман хонда намешуданд: ops наметавонист
# пас аз ҳодиса ҳадро танг кунад.
#
# Ҳоло ҳарду scope ҳамон роҳи ҳамаи scope-ҳои дигари системаро мераванд:
# ном дар ``ThrottleScope``, rate дар ``config/settings/base.py``, ва
# ``routed_throttle_scopes()`` онҳоро худ ба худ дар URLconf меёбад.
#: Номи scope-и дархости истинод (алиас барои мутобиқати import-ҳо).
PASSWORD_RESET_SCOPE = ThrottleScope.PASSWORD_RESET
#: Номи scope-и гузоштани пароли нав.
PASSWORD_RESET_CONFIRM_SCOPE = ThrottleScope.PASSWORD_RESET_CONFIRM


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

    @extend_schema(
        tags=["auth"],
        summary="Воридшавӣ бо email/телефон ва парол",
        request=LoginSerializer,
        responses={200: LoginResponseSerializer},
    )
    def post(self, request):
        data = LoginSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        user, access, refresh = services.login(
            data.validated_data["identifier"],
            data.validated_data["password"],
            totp_code=data.validated_data.get("totp_code") or None,
            request=request,
        )
        # `refresh` акнун дар cookie-и HttpOnly меравад, на дар бадан:
        # JavaScript ба он дастрасӣ надорад, бинобар ин XSS онро дузда
        # наметавонад. `access` танҳо дар хотираи вкладка мемонад.
        response = Response(
            {
                "access": access,
                "user": UserSerializer(user).data,
                "companies": _companies_payload(user),
            }
        )
        csrf_token = cookies.set_auth_cookies(response, refresh)
        response.data["csrf_token"] = csrf_token
        return response


class RefreshView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    @extend_schema(
        tags=["auth"],
        summary="Гардиши refresh-токен ва гирифтани ҷуфти нави токенҳо",
        request=RefreshSerializer,
        responses={200: TokenPairResponseSerializer},
    )
    def post(self, request):
        """Токенҳоро нав мекунад; refresh аз cookie гирифта мешавад.

        Азбаски cookie-ро браузер худкор мефиристад, ин ҷо ҳимояи CSRF
        (double-submit) ҳатмист.
        """
        cookies.enforce_csrf(request)
        raw_refresh = cookies.read_refresh_token(request)
        if not raw_refresh:
            raise err.AuthenticationRequired("Refresh-токен ёфт нашуд.")
        access, refresh = services.rotate_refresh(raw_refresh, request=request)
        response = Response({"access": access})
        csrf_token = cookies.set_auth_cookies(response, refresh)
        response.data["csrf_token"] = csrf_token
        return response


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        summary="Хуруҷ аз сессияи ҷорӣ",
        request=None,
        responses={204: None},
    )
    def post(self, request):
        """Хуруҷ: сессия бекор ва cookie-ҳои аутентификатсия тоза мешаванд."""
        session_id = request.auth.get("session_id") if request.auth else None
        if session_id:
            services.logout(session_id, user=request.user, request=request)
        response = Response(status=status.HTTP_204_NO_CONTENT)
        cookies.clear_auth_cookies(response)
        return response


class LogoutAllView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        summary="Хуруҷ аз ҳамаи сессияҳои корбар",
        request=None,
        responses={200: LogoutAllResponseSerializer},
    )
    def post(self, request):
        count = services.logout_all(request.user, request=request)
        return Response({"revoked": count})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        summary="Контексти корбари ҷорӣ (профил, ширкат, иҷозатҳо)",
        responses={200: MeResponseSerializer},
    )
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


class MePreferencesView(APIView):
    """``PATCH /auth/me/preferences/`` — афзалиятҳои ШАХСИИ корбари ҷорӣ.

    *** ЧАРО САРҲАДИ ҶУДО, НА ``PATCH`` ДАР ``/auth/me/`` ***

    1. **Амният аз рӯи сохт.** Худи URL рӯйхати сафедро эълон мекунад. ``/auth/me/``
       бошад як view-и ХОНИШИ контексти сессия аст, ва илова кардани ``patch()``
       ба он маънои онро дошт, ки объекти ``UserSerializer`` (email, is_active,
       ``*_verified_at``) дар ҳамон синф ҳам хонда ва ҳам навишта мешавад — як
       қадам аз хатои mass assignment.
    2. **Қарордоди мувофиқ.** ``GET /auth/me/`` НЕ профил, балки контексти
       мураккаби сессия мегардонад (``user`` + ``current_company_id`` +
       ``permissions`` + ``companies``). ``PATCH`` аз рӯи RFC ҳамон намоишро
       қисман иваз мекунад — вале аз ин чор калид се-тояш умуман
       навишташаванда нест ва ҳеҷ гоҳ нахоҳад шуд. ``PATCH``-и он қарордоди
       дурӯғ мебуд.

    *** ЧАРО ИН СИСТЕМА МУҲИМ АСТ ***

    ``apps.common.locale.resolve_locale`` зинаи 2-и худро аз
    ``user.preferred_language`` мегирад, вале то ин ҷо ҲЕҶ endpoint онро
    навишта наметавонист: ягона ҷои навишт ``serializers_signup`` буд. Яъне
    забони корбар як бор ҳангоми сабти ном муайян мешуд ва ТО АБАД мемонд —
    корбар онро иваз карда наметавонист, ва ҳар мактуб/огоҳиномаи ӯ ҳамон
    забони лаҳзаи сабти номро мегирифт.

    Хуруҷи забон аз браузер низ ҳамин ҷо баста мешавад: интихобкунаки dashboard
    танҳо ``localStorage``-ро менавишт, бинобар ин сервер интихоби корбарро ҳеҷ
    гоҳ намедид ва ҳар канали БЕРУН аз браузер (почта, SMS, PDF) забони
    кӯҳнаро истифода мебурд.
    """

    permission_classes = [IsAuthenticated]
    # Сатили умумии навиштан (120/дақ). Scope-и НАВ сохта нашуд: он ба
    # ``DEFAULT_THROTTLE_RATES`` таҳрир талаб мекард, дар ҳоле ки ин сарҳад аз
    # ҷиҳати хатар ҳамон навиштани оддист — на вуруд, на сирри крипто.
    throttle_scope = "default_write"

    @extend_schema(
        tags=["auth"],
        summary="Навсозии афзалиятҳои шахсии корбари ҷорӣ (забон)",
        request=UserPreferencesSerializer,
        responses={200: MePreferencesResponseSerializer},
    )
    def patch(self, request):
        data = UserPreferencesSerializer(instance=request.user, data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        user = data.save()
        return Response({"user": UserSerializer(user).data})


class CompaniesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        summary="Рӯйхати ширкатҳои дастраси корбар",
        responses={200: CompanyListResponseSerializer},
    )
    def get(self, request):
        return Response({"results": _companies_payload(request.user)})


class SelectCompanyView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        summary="Интихоби ширкати фаъол барои сессия",
        request=SelectCompanySerializer,
        responses={200: SelectCompanyResponseSerializer},
    )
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

    @extend_schema(
        tags=["auth"],
        summary="Иваз кардани парол (ҳамаи сессияҳо баста мешаванд)",
        request=ChangePasswordSerializer,
        responses={200: DetailResponseSerializer},
    )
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


class PasswordResetRequestView(APIView):
    """``POST /api/v1/auth/password/reset/`` — дархости истиноди барқарорсозӣ.

    *** ЧАРО ҶАВОБ ЯГОНА АСТ ВА ҲЕҶ ГОҲ ШОХА НАМЕГИРАД ***

    View қасдан ҳеҷ натиҷаро аз service намегирад ва ҳеҷ шарт надорад: ягона
    роҳи вайрон кардани кафолати «ҳисобкунии корбар манъ» маҳз ``if``-и
    тасодуфӣ дар ҳамин ҷо мебуд. ``request_password_reset`` низ ҳеҷ гоҳ
    истисно намепартояд — ҳатто cooldown хомӯш аст.

    *** ЧАРО ``debug_code``-и ``OTPRequestView`` ИН ҶО НЕСТ ***

    Он endpoint дар dev рамзро дар ҷавоб бармегардонад (``OTP_EXPOSE_CODE``).
    Ин ҷо чунин чиз мумкин нест ҳатто дар dev: challenge танҳо барои корбари
    МАВҶУДА сохта мешавад, бинобар ин ҳар майдони иловагӣ дар ҷавоб худи
    ҳамон «ҳаст/нест»-е мешуд, ки эълон пинҳон мекунад. Тестҳо токенро аз
    ``mail.outbox`` мегиранд — ҳамон роҳи корбари ҳақиқӣ.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = PASSWORD_RESET_SCOPE

    @extend_schema(
        tags=["auth"],
        summary="Дархости барқарорсозии парол (ҷавоб ҳамеша якхела)",
        request=PasswordResetRequestSerializer,
        responses={200: DetailResponseSerializer},
    )
    def post(self, request):
        data = PasswordResetRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.request_password_reset(data.validated_data["email"], request=request)
        return Response({"detail": services.PASSWORD_RESET_REQUEST_MESSAGE})


class PasswordResetConfirmView(APIView):
    """``POST /api/v1/auth/password/reset/confirm/`` — гузоштани пароли нав.

    Пас аз муваффақият ҳеҷ токени сессия дода НАМЕШАВАД: корбар аз нав ворид
    мешавад. Ин қасдан аст — вагарна як истиноди почта ҳам паролро иваз
    мекард, ҳам дарҳол сессияи фаъол медод, ва арзиши рабудани як нома ба
    арзиши рабудани худи ҳисоб баробар мешуд.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = PASSWORD_RESET_CONFIRM_SCOPE

    @extend_schema(
        tags=["auth"],
        summary="Гузоштани пароли нав бо истиноди барқарорсозӣ",
        request=PasswordResetConfirmSerializer,
        responses={200: DetailResponseSerializer},
    )
    def post(self, request):
        data = PasswordResetConfirmSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.confirm_password_reset(
            data.validated_data["challenge_id"],
            data.validated_data["token"],
            data.validated_data["new_password"],
            request=request,
        )
        return Response({"detail": "Парол иваз шуд. Ҳамаи сессияҳо баста шуданд."})


class TOTPSetupView(APIView):
    """``POST /api/v1/auth/2fa/setup/`` — оғози танзими 2FA.

    *** ЧАРО ИН ҶО THROTTLE ЛОЗИМ АСТ ***

    Endpoint то ин ҷо ҳеҷ ҳадде надошт, гарчанде ҳар дархост як сирри нави
    крипто месозад ва (то ислоҳи ``setup_totp``) ҳолати 2FA-и корбарро аз нав
    менавишт. Ҳоло он паролро низ месанҷад — яъне бе ҳад ба як ҳалқаи
    ройгони санҷиши парол табдил меёфт. Калиди сатил корбар аст
    (``UserScopedRateThrottle``): танзими 2FA ба ширкат вобаста нест.
    """

    permission_classes = [IsAuthenticated]
    throttle_classes = [UserScopedRateThrottle]
    throttle_scope = ThrottleScope.TOTP_SETUP

    @extend_schema(
        tags=["auth"],
        summary="Оғози танзими 2FA (TOTP)",
        request=TOTPSetupSerializer,
        responses={200: TOTPSetupResponseSerializer},
    )
    def post(self, request):
        data = TOTPSetupSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        secret, uri = services.setup_totp(
            request.user,
            password=data.validated_data.get("password") or None,
            request=request,
        )
        return Response({"secret": secret, "provisioning_uri": uri})


class TOTPConfirmView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        summary="Тасдиқи TOTP ва гирифтани рамзҳои барқарорсозӣ",
        request=TOTPConfirmSerializer,
        responses={200: TOTPConfirmResponseSerializer},
    )
    def post(self, request):
        data = TOTPConfirmSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        recovery = services.confirm_totp(request.user, data.validated_data["code"], request=request)
        return Response({"recovery_codes": recovery})


class TOTPDisableView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        summary="Хомӯш кардани 2FA (TOTP) бо тасдиқи парол",
        request=TOTPDisableSerializer,
        responses={200: DetailResponseSerializer},
    )
    def post(self, request):
        data = TOTPDisableSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services.disable_totp(request.user, data.validated_data["password"], request=request)
        return Response({"detail": "2FA хомӯш шуд."})


class OTPRequestView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_scope = "otp"

    @extend_schema(
        tags=["auth"],
        summary="Дархости рамзи якдафъаина (OTP) тавассути SMS ё email",
        request=OTPRequestSerializer,
        responses={200: OTPRequestResponseSerializer},
    )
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

    @extend_schema(
        tags=["auth"],
        summary="Тасдиқи рамзи якдафъаина (OTP)",
        request=OTPVerifySerializer,
        responses={200: DetailResponseSerializer},
    )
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
