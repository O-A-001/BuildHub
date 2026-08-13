"""Аутентификатсияи КОНСОЛИ ПЛАТФОРМА ва профили «ман» (11.W4-A).

*** ЧАРО ИН ФАЙЛ УМУМАН ПАЙДО ШУД ***

То ин мавҷ ``apps/platform_admin/urls.py`` ҳеҷ роҳи ``auth/`` надошт ва
консоли ``/platform`` маҷбур буд ``POST /api/v1/auth/refresh/``-и КОРМАНДӢ ва
cookie-и муштараки ``bh_refresh``-ро истифода барад. Натиҷа дар як браузер
ЯК сессия буд:

* баромад аз консол сессияи dashboard-ро низ мекушт;
* 401 дар консол сессияи dashboard-ро хомӯшона барқарор мекард.

Ин ҳамон доме буд, ки Phase 9 барои портали муштарӣ ҳал кард
(``apps/portal/views_portal_auth.py``), ва ин ҷо он боз ҳам вазнинтар аст:
ҳисоби платформа ба ҲАМАИ tenant-ҳо дастрасӣ дорад, на ба яктояш.

*** ЧАРО СИСТЕМАИ ТОКЕНИ ДУЮМ СОХТА НАМЕШАВАД ***

Ҳамон ``apps.authentication.services.issue_tokens`` истифода мешавад. Ҷудоӣ
дар ҷои дурусташ меистад — дар cookie: номи дигар (``bh_platform_refresh``)
ва роҳи дигар (``/api/v1/platform/auth/``). Браузер cookie-и кормандиро ба
ин роҳ УМУМАН намефиристад ва баръакс, бинобар ин ду сессия ҳатто ба
endpoint-и якдигар намерасанд.

*** ЧАРО ``extra_claims={"platform": True}`` ГУЗОШТА НАШУД ***

Токен нақшро ҳеҷ гоҳ намебарад: ҳақиқати ЯГОНА ҷадвали ``PlatformMembership``
аст ва ``IsPlatformStaff`` ҳар дархостро аз он мегузаронад. Claim-и иловагӣ
на дарвозаро сахттар мекард, на чизеро осон — вале рӯзе касе метавонист ба
он ҳамчун ба ҳуҷҷати ҳақиқат нигоҳ кунад ва бекоркунии узвиятро аз назар
дур монад (токен ҳанӯз ``platform=True`` мегӯяд, ҳол он ки узвият бекор
шудааст). Ҳамон сабаб, ки ``support_session_id`` ҳамеша бо DB санҷида
мешавад.

*** ДАРВОЗАИ СЕ ЗИНА (ҳамон қоидаи ``IsPlatformStaff``) ***

1. Эътимоднома — ``authenticate_staff`` (ҳамон санҷиши парол).
2. Узвияти ЗИНДАи платформа — вагарна **404**, на 403: мавҷудияти консол
   набояд ба корбари оддӣ маълум шавад.
3. 2FA-и ТАСДИҚШУДА — вагарна ``platform_mfa_required`` (403); ва агар
   дастгоҳ бошад, вале рамз наомада бошад — ``mfa_required`` (401), то
   форма фарқи «рамзро нанавиштӣ»-ро аз «ҳақ надорӣ» бидонад.

*** ЧАРО ЗИНАҲО ПЕШ АЗ ``issue_tokens`` МЕИСТАНД ***

Тартиби соддатар (``auth_services.login()`` → баъд санҷиши узвият) барои ҲАР
кӯшиши бомуваффақияти паролии корбари БЕГОНА як сатри ``UserSession``
месохт ва танҳо баъд 404 медод. Токен ба ҳеҷ ҷо намерафт, вале ҷадвали
сессияҳо бо як скрипти оддӣ варам мекард. Ин ҷо аввал дарвоза, баъд токен —
натиҷа барои мизоҷ айнан ҳамон аст.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit import services as audit
from apps.authentication import services as auth_services
from apps.common import exceptions as err
from apps.common.throttling import (
    PublicScopedRateThrottle,
    ThrottleScope,
    UserScopedRateThrottle,
)

from . import cookies_platform as cookies
from . import errors_platform as perr
from .constants import PlatformThrottleScope
from .permissions_platform import (
    MEMBERSHIP_ATTR,
    IsPlatformStaff,
    has_confirmed_totp,
    resolve_platform_membership,
    role_permissions,
)
from .serializers_platform_auth import (
    PlatformLoginSerializer,
    PlatformMeSerializer,
    PlatformRefreshResponseSerializer,
    PlatformSessionSerializer,
)

PLATFORM_AUTH_TAG = "platform-auth"

#: Амали аудити вуруд/хуруҷ — namespace-и ``platform.`` ҳамон реестри апп.
AUDIT_LOGIN = "platform.login"
AUDIT_LOGIN_FAILED = "platform.login_failed"
AUDIT_LOGOUT = "platform.logout"


# =============================================================================
# Кӯмакҳо
# =============================================================================
def _live_membership(user):
    """Узвияти ЗИНДАи платформа ё ``NotFound`` (404, на 403).

    Ҳамон қоидаи ``IsPlatformStaff``: 403 ба скрипт мегӯяд «ин ҷо чизе ҳаст,
    кӯшишро давом деҳ», 404 ҳеҷ чиз намегӯяд.
    """
    from .models import PlatformMembership

    membership = PlatformMembership.objects.filter(
        user=user, is_active=True, revoked_at__isnull=True
    ).first()
    if membership is None:
        raise err.NotFound()
    return membership


def _gate_mfa(user, totp_code: str | None) -> None:
    """2FA-и платформа — ду ҳолати КОМИЛАН гуногун бо ду коди гуногун."""
    if not has_confirmed_totp(user):
        # Ҳисоб ҳақ дорад, вале дастгоҳи 2FA надорад: ин носозии ТАНЗИМот
        # аст, на «ҳақ надорӣ». Матни консол бояд «2FA-ро фаъол кун» бошад.
        raise perr.PlatformMfaRequired()
    if not totp_code:
        raise err.AppError(
            "Рамзи 2FA лозим аст.",
            code="mfa_required",
            http_status=401,
            details={"mfa": "totp"},
        )
    if not auth_services.verify_totp(user, totp_code):
        raise err.AppError("Рамзи 2FA нодуруст.", code="otp_invalid", http_status=401)


def _me_payload(user, membership) -> dict:
    """Шакли ЯГОНАи ``me`` — ҳам барои вуруд, ҳам барои ``GET /platform/me/``."""
    return {
        "user": user,
        "platform_membership": {"role": membership.role, "granted_at": membership.granted_at},
        # ``role_permissions`` барои нақши ношинос кортеҷи ХОЛӢ медиҳад
        # (fail-closed) — консол он гоҳ ҳеҷ банди менюро нишон намедиҳад,
        # ба ҷои он ки ҳамаро нишон диҳад.
        "permissions": list(role_permissions(membership.role)),
    }


# =============================================================================
# Endpoint-ҳо
# =============================================================================
class PlatformLoginView(APIView):
    """``POST /api/v1/platform/auth/login/`` — вуруди оператори платформа."""

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    #: Аз ``login``-и кормандӣ САХТТАР: як ҳисоби платформавии рабудашуда ба
    #: ҳамаи tenant-ҳо дастрасӣ медиҳад, на ба яктояш.
    throttle_scope = ThrottleScope.PLATFORM_LOGIN

    @extend_schema(
        tags=[PLATFORM_AUTH_TAG],
        summary="Вуруд ба консоли платформа",
        request=PlatformLoginSerializer,
        responses={200: PlatformSessionSerializer},
    )
    def post(self, request):
        payload = PlatformLoginSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data

        try:
            user = auth_services.authenticate_staff(data["identifier"], data["password"])
        except err.AppError:
            audit.record(
                AUDIT_LOGIN_FAILED,
                entity_type="user",
                entity_label=data["identifier"],
                severity="warning",
                request=request,
            )
            raise

        membership = _live_membership(user)
        _gate_mfa(user, (data.get("totp_code") or "").strip() or None)

        # ``company=None`` ҚАСДАН: консол мафҳуми ширкати ҷориро надорад ва
        # ҳар дархости он cross-tenant аст. Claim-и ``company_id`` дархостро
        # ба як tenant мебаст ва саволи «ҳамаи ширкатҳо чӣ ҳол доранд?» ба
        # ҷавоби як ширкат табдил меёфт.
        access, refresh, _session = auth_services.issue_tokens(user, request=request)
        user.mark_logged_in()

        body = dict(_me_payload(user, membership))
        body["access"] = access
        response = Response(PlatformSessionSerializer(body).data)
        # ``refresh`` ТАНҲО дар cookie — ҳеҷ гоҳ дар бадан.
        response.data["csrf_token"] = cookies.set_platform_cookies(response, refresh)

        audit.record(
            AUDIT_LOGIN,
            actor=user,
            entity_type="platform_membership",
            entity_id=membership.pk,
            entity_label=membership.role,
            severity="info",
            request=request,
        )
        return response


class PlatformRefreshView(APIView):
    """``POST /api/v1/platform/auth/refresh/`` — гардиши токен аз cookie-и консол.

    *** ЧАРО ТОКЕНИ IMPERSONATION ИН ҶО ХАТАР НЕСТ ***

    Касе метавонад cookie-и ``bh_platform_refresh``-ро дастӣ бо refresh-и
    сессияи дастгирӣ пур кунад. Ротатсия claim-ҳои ``impersonated``/``act_sub``
    /``support_session_id``-ро НИГОҲ МЕДОРАД (ниг.
    ``IMPERSONATION_CARRIED_CLAIMS``), бинобар ин токени ҳосилшуда ҳамоно
    impersonated мемонад ва ``IMPERSONATION_FORBIDDEN_PATH_MARKERS`` онро аз
    тамоми ``/platform/**`` мебарорад. Яъне ин роҳ ҳеҷ имтиёзи навро намедиҳад
    — маҳз барои ҳамин ин ҷо санҷиши иловагии claim НЕСТ: он қулфи сеюм ба як
    дари аллакай дуқулфа мебуд.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]

    @extend_schema(
        tags=[PLATFORM_AUTH_TAG],
        summary="Навсозии сессияи консоли платформа",
        request=None,
        responses={200: PlatformRefreshResponseSerializer},
    )
    def post(self, request):
        cookies.enforce_platform_csrf(request)
        raw_refresh = cookies.read_platform_refresh_token(request)
        if not raw_refresh:
            raise err.AuthenticationRequired("Refresh-токени платформа ёфт нашуд.")
        access, refresh = auth_services.rotate_refresh(raw_refresh, request=request)
        response = Response({"access": access})
        response.data["csrf_token"] = cookies.set_platform_cookies(response, refresh)
        return response


class PlatformLogoutView(APIView):
    """``POST /api/v1/platform/auth/logout/`` — хуруҷ АЗ КОНСОЛ, на аз система.

    *** ЧАРО ``IsAuthenticated``, НА ``IsPlatformStaff`` ***

    Дарвозаи пурра ду ҳолати воқеиро ба дом табдил медод: узвият ҳангоми
    кор бекор шуд, ё дастгоҳи 2FA гум шуд — ва оператор дигар НАМЕТАВОНИСТ
    хориҷ шавад, яъне cookie-и ӯ дар браузер то анҷоми мӯҳлат мемонд. Хуруҷ
    амали КАМТАРИН имтиёз аст: он танҳо сессияи ХУДИ даъваткунандаро
    мекушад ва ҳеҷ маълумоти платформаро намебарорад.
    """

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=[PLATFORM_AUTH_TAG],
        summary="Хуруҷ аз консоли платформа",
        request=None,
        responses={204: None},
    )
    def post(self, request):
        session_id = request.auth.get("session_id") if request.auth else None
        if session_id:
            auth_services.logout(session_id, user=request.user, request=request)
        audit.record(AUDIT_LOGOUT, actor=request.user, severity="info", request=request)
        response = Response(status=http_status.HTTP_204_NO_CONTENT)
        # ТАНҲО cookie-ҳои консол — сессияи кормандии ҳамон браузер зинда мемонад.
        cookies.clear_platform_cookies(response)
        return response


class PlatformMeView(APIView):
    """``GET /api/v1/platform/me/`` — корбар, нақш ва иҷозатҳо дар ЯК ҷавоб.

    *** ИН ENDPOINT ЧИРО ИВАЗ МЕКУНАД ***

    То ҳол консол нақшро бо СЕ дархости озмоишӣ хулоса мекард
    (``members`` | ``audit`` | ``support-sessions`` — ҳар кадом 403/404 медод
    ё не) ва иҷозатҳоро аз ҷадвали собити мизоҷ мегирифт. Он ҳам гарон буд
    (се дархост дар ҳар логин), ҳам НОДУРУСТ: шакли дастрасӣ хулоса аст, на
    ҳақиқат, ва ҳар нақши нави backend хулосаро хомӯшона мешикаст. Ҳоло
    ҳақиқат аз ҳамон ҷое меояд, ки дарвоза онро мехонад.

    ``IsPlatformStaff``, на ``HasPlatformPermission``: ин ҷо ҳеҷ коди
    мушаххас лозим нест — савол маҳз «ман кӣ ҳастам?» аст, ва
    ``HasPlatformPermission`` бе коди эълоншуда fail-closed рад мекунад.
    """

    permission_classes = [IsPlatformStaff]
    throttle_classes = [UserScopedRateThrottle]
    throttle_scope = PlatformThrottleScope.READ

    @extend_schema(
        tags=[PLATFORM_AUTH_TAG],
        summary="Профили оператори платформа",
        responses={200: PlatformMeSerializer},
    )
    def get(self, request):
        membership = getattr(request, MEMBERSHIP_ATTR, None) or resolve_platform_membership(request)
        if membership is None:  # pragma: no cover - дарвоза аллакай 404 додааст
            raise err.NotFound()
        return Response(PlatformMeSerializer(_me_payload(request.user, membership)).data)
