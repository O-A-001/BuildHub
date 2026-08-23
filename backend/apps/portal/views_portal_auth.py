"""Аутентификатсияи ПОРТАЛ ва профили «ман» (Phase 9.1).

*** СЕССИЯИ ПОРТАЛ АЗ СЕССИЯИ КОРМАНД ҶУДОСТ ***

Ҳамон механизми JWT (``apps.authentication.services.issue_tokens``) истифода
мешавад — системаи дуюми токен сохта НАМЕШАВАД. Ҷудоӣ дар ҷои дурусташ
меистад: cookie-и refresh номи дигар (``bh_portal_refresh``) ва роҳи дигар
(``/api/v1/portal/auth/``) дорад, бинобар ин вуруди муштарӣ дар ҳамон браузер
сессияи кормандро НАМЕКУШАД ва cookie-ҳо ба endpoint-и якдигар намерасанд
(ниг. ``cookies_portal.py``).

*** ДАРВОЗАИ СЕ ЗИНА ***

1. Эътимоднома (``authenticate_staff`` — ҳамон санҷиши парол).
2. Узвият: ``Membership(member_type=customer, status=active)`` дар ҳамон
   ширкат. Корманд ин зинаро гузашта наметавонад.
3. ``CustomerProfile.portal_status == active`` — вагарна
   ``customer_portal_disabled``.

Ҳар се зина ЯК коди хато медиҳанд, вақте сухан дар бораи «ту ин ҷо ҷой
надорӣ» меравад: ҷавоб набояд бигӯяд, ки корбар вуҷуд дорад ё не.
"""

from __future__ import annotations

from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit import services as audit
from apps.authentication import services as auth_services
from apps.common import exceptions as err
from apps.common.permissions_drf import IsCustomerMembership
from apps.common.throttling import PublicScopedRateThrottle, ThrottleScope
from apps.common.utils.security import hash_token
from apps.memberships.models import Membership, MemberType
from apps.portal.models import CustomerInvitation

from . import cookies_portal as cookies
from . import services_customer
from .mixins import resolve_customer_profile
from .models_customer import ACTIVE_PORTAL_STATUSES, CustomerProfile
from .models_property import CustomerProperty, PropertyLinkStatus
from .serializers_portal import (
    PortalActivateSerializer,
    PortalLoginSerializer,
    PortalMeSerializer,
    PortalMeUpdateSerializer,
    PortalTokenResponseSerializer,
)

PORTAL_TAG = "portal-auth"


# =============================================================================
# Кӯмакҳои муштарак
# =============================================================================
def _resolve_company(request):
    """Ширкатро барои дархости БЕ auth ҳал мекунад (subdomain/сарлавҳа)."""
    from apps.common.tenancy import resolve_request_tenant

    resolve_request_tenant(request)
    return getattr(request, "company", None)


def _company_from_invitation_token(raw_token: str):
    """Ширкати даъватнома аз рӯи токени хом, ё ``None``.

    Танҳо ҷустуҷӯи ширкат аст — ҳеҷ санҷиши эътибор ин ҷо иҷро намешавад:
    revoked/expired/attempts дар ``accept_invitation`` бо қулфи сатр санҷида
    мешаванд ва он ҷо ягона ҷои ҳақиқат мемонад.
    """
    if not raw_token:
        return None
    invitation = (
        CustomerInvitation.objects.filter(token_hash=hash_token(raw_token))
        .select_related("company")
        .first()
    )
    return invitation.company if invitation is not None else None


def _customer_company_for_user(user):
    """Ягона ширкате, ки корбар дар он узвияти МУШТАРИИ фаъол дорад."""
    memberships = list(
        Membership.objects.filter(
            user=user, status=Membership.Status.ACTIVE, member_type=MemberType.CUSTOMER
        ).select_related("company")[:2]
    )
    if len(memberships) != 1:
        return None
    return memberships[0].company


def _gate_customer(company, user) -> CustomerProfile:
    """Зинаҳои 2 ва 3-и дарвоза (ниг. docstring-и модул)."""
    membership = Membership.objects.filter(company=company, user=user).first()
    if membership is None or not membership.is_active:
        raise err.CustomerPortalDisabled()
    if membership.member_type != MemberType.CUSTOMER:
        # Корманд бо endpoint-и портал ворид шуда наметавонад.
        raise err.CustomerAccessDenied(
            "Ин бахш танҳо барои муштариён аст.",
            details={"required_member_type": MemberType.CUSTOMER.value},
        )
    profile = (
        CustomerProfile.objects.for_company(company)
        .select_related("contact", "preference")
        .filter(user=user)
        .first()
    )
    if profile is None or profile.portal_status not in ACTIVE_PORTAL_STATUSES:
        raise err.CustomerPortalDisabled()
    return profile


def _me_payload(profile: CustomerProfile) -> dict:
    """Профили муштарӣ дар шакли allowlist (§81)."""
    preference = services_customer.get_preference(profile)
    properties_count = (
        CustomerProperty.objects.for_company(profile.company)
        .filter(customer=profile)
        .exclude(status=PropertyLinkStatus.CANCELLED)
        .count()
    )
    return {
        "customer_number": profile.customer_number,
        "display_name": profile.display_name,
        "preferred_language": profile.preferred_language,
        "portal_status": profile.portal_status,
        "phone_verified": profile.phone_verified,
        "email_verified": profile.email_verified,
        "last_login_at": profile.last_login_at,
        "properties_count": properties_count,
        "notifications": {
            "channel_in_app": preference.channel_in_app,
            "channel_email": preference.channel_email,
            "channel_sms": preference.channel_sms,
            "event_types": preference.event_types or [],
        },
    }


def _issue_portal_session(request, *, profile: CustomerProfile, company) -> Response:
    """Токенҳо + cookie-ҳои ПОРТАЛ; ``refresh`` ҳеҷ гоҳ дар бадан намеравад."""
    access, refresh, _session = auth_services.issue_tokens(
        profile.user, request=request, company=company
    )
    profile.last_login_at = timezone.now()
    profile.save(update_fields=["last_login_at", "updated_at"])
    response = Response(
        {
            "access": access,
            "customer": PortalMeSerializer(_me_payload(profile)).data,
        }
    )
    response.data["csrf_token"] = cookies.set_portal_cookies(response, refresh)
    return response


# =============================================================================
# Endpoint-ҳо
# =============================================================================
class PortalLoginView(APIView):
    """``POST /api/v1/portal/auth/login/`` — вуруди муштарӣ."""

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = ThrottleScope.PORTAL_LOGIN

    @extend_schema(
        tags=[PORTAL_TAG],
        summary="Вуруди муштарӣ ба портал",
        request=PortalLoginSerializer,
        responses={200: PortalTokenResponseSerializer},
    )
    def post(self, request):
        payload = PortalLoginSerializer(data=request.data)
        payload.is_valid(raise_exception=True)

        company = _resolve_company(request)
        user = auth_services.authenticate_staff(
            payload.validated_data["identifier"], payload.validated_data["password"]
        )
        if company is None:
            company = _customer_company_for_user(user)
        if company is None:
            raise err.CompanyRequired("Ширкатро муайян кардан нашуд.")

        profile = _gate_customer(company, user)
        response = _issue_portal_session(request, profile=profile, company=company)
        audit.record(
            "portal.login",
            company=company,
            actor=user,
            entity_type=services_customer.ENTITY_TYPE,
            entity_id=profile.pk,
            entity_label=profile.customer_number,
            severity="info",
            request=request,
        )
        return response


class PortalActivateView(APIView):
    """``POST /api/v1/portal/auth/activate/`` — фаъолсозӣ бо токени даъват."""

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = ThrottleScope.PORTAL_ACTIVATE

    @extend_schema(
        tags=[PORTAL_TAG],
        summary="Фаъолсозии ҳисоби портал бо токени даъватнома",
        request=PortalActivateSerializer,
        responses={200: PortalTokenResponseSerializer},
    )
    def post(self, request):
        payload = PortalActivateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)

        company = _resolve_company(request)
        if company is None:
            # *** ЧАРО ИН ҶО FALLBACK ҲАСТ ***
            #
            # Ин ҷо танҳо `CompanyRequired` бармегашт ва занҷири даъвати
            # муштарӣ ҳеҷ гоҳ ба охир намерасид: мактуб истиноди
            # `…/customer/activate?token=…` мефиристад, ки ҳеҷ tenant надорад
            # — на зерсоҳа, на сарлавҳа, на токени вуруд (ҳанӯз ҳисоб нест).
            # Чени зинда дар ширкати нав: `POST /portal/auth/activate/` →
            # `400 company_required`, ва муштарӣ ҳеҷ роҳи фаъол кардани
            # кабинет надошт.
            #
            # `PortalLoginView` ҳамин ҳолатро аллакай ҳал мекунад: агар
            # tenant аз дархост ҳал нашавад, вай онро аз ХУДИ корбар мегирад.
            # Ин ҷо ҳамон қоида татбиқ мешавад, танҳо манбаъ токен аст —
            # даъватнома аз рӯи `token_hash` ЯГОНА аст ва худаш ширкатро
            # медонад.
            #
            # Ин доираро суст НАМЕКУНАД: токени хом ҳамон сирре мемонад, ки
            # буд, ва ҳамаи санҷишҳои `accept_invitation` (revoked/expired/
            # attempts) бетағйир иҷро мешаванд.
            company = _company_from_invitation_token(payload.validated_data["token"])
        if company is None:
            raise err.CompanyRequired("Ширкатро муайян кардан нашуд.")

        profile = services_customer.accept_invitation(
            company=company,
            raw_token=payload.validated_data["token"],
            password=payload.validated_data["password"],
            first_name=payload.validated_data.get("first_name", ""),
            last_name=payload.validated_data.get("last_name", ""),
            request=request,
        )
        return _issue_portal_session(request, profile=profile, company=company)


class PortalRefreshView(APIView):
    """``POST /api/v1/portal/auth/refresh/`` — гардиши токен аз cookie-и портал."""

    authentication_classes: list = []
    permission_classes = [AllowAny]

    @extend_schema(
        tags=[PORTAL_TAG],
        summary="Навсозии токени портал",
        request=None,
        responses={200: PortalTokenResponseSerializer},
    )
    def post(self, request):
        cookies.enforce_portal_csrf(request)
        raw_refresh = cookies.read_portal_refresh_token(request)
        if not raw_refresh:
            raise err.AuthenticationRequired("Refresh-токени портал ёфт нашуд.")
        access, refresh = auth_services.rotate_refresh(raw_refresh, request=request)
        response = Response({"access": access})
        response.data["csrf_token"] = cookies.set_portal_cookies(response, refresh)
        return response


class PortalLogoutView(APIView):
    """``POST /api/v1/portal/auth/logout/`` — хуруҷ аз сессияи портал."""

    permission_classes = [IsCustomerMembership]
    allow_customer_membership = True

    @extend_schema(
        tags=[PORTAL_TAG],
        summary="Хуруҷи муштарӣ аз портал",
        request=None,
        responses={204: None},
    )
    def post(self, request):
        session_id = request.auth.get("session_id") if request.auth else None
        if session_id:
            auth_services.logout(session_id, user=request.user, request=request)
        response = Response(status=http_status.HTTP_204_NO_CONTENT)
        # ТАНҲО cookie-ҳои портал — сессияи кормандии ҳамон браузер зинда мемонад.
        cookies.clear_portal_cookies(response)
        return response


class PortalMeView(APIView):
    """``GET/PATCH /api/v1/portal/me/`` — профили муштарӣ."""

    permission_classes = [IsCustomerMembership]
    allow_customer_membership = True

    @extend_schema(
        tags=["portal-me"],
        summary="Профили муштарии ҷорӣ",
        responses={200: PortalMeSerializer},
    )
    def get(self, request):
        profile = resolve_customer_profile(request)
        return Response(PortalMeSerializer(_me_payload(profile)).data)

    @extend_schema(
        tags=["portal-me"],
        summary="Танзими забон ва огоҳиномаҳо",
        request=PortalMeUpdateSerializer,
        responses={200: PortalMeSerializer},
    )
    def patch(self, request):
        profile = resolve_customer_profile(request)
        payload = PortalMeUpdateSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data

        language = data.get("preferred_language")
        if language:
            profile.preferred_language = language
            profile.bump_version()
            profile.save(update_fields=["preferred_language", "row_version", "updated_at"])
            # *** ЧАРО ҲИСОБ НИЗ НАВИШТА МЕШАВАД (камбудии ВОҚЕИИ санҷиши QA) ***
            #
            # ``common.locale.locale_for_recipient`` ``user.preferred_language``-ро
            # БОЛОТАР аз ``customer.preferred_language`` мегузорад, ва он далел
            # дуруст аст: интихоби шахсии соҳиби ҳисоб аз пуркунии корманд боло
            # меистад. Вале то ин ҷо харидор ба сатри ``User`` ҳеҷ роҳ надошт —
            # портал ТАНҲО ``CustomerProfile``-ро менавишт, ва
            # ``/auth/me/preferences/`` сарҳади кормандист. Натиҷа дар стенди
            # зинда чен карда шуд:
            #
            #     харидор дар сарлавҳаи портал «Русӣ»-ро интихоб мекунад
            #     -> CustomerProfile.preferred_language = "ru"
            #     -> User.preferred_language ҳамоно "tg" (пешфарзи фаъолсозӣ)
            #     -> ҳар мактуб (барқарорсозии парол, OTP, огоҳинома) ТОҶИКӢ
            #
            # Яъне ваъдаи «забон нигоҳ дошта мешавад» дар экран рост ва дар
            # қуттии почта дурӯғ мебаромад. Ҳамон корро dashboard аллакай
            # мекунад (`LocaleProfileSync` -> `PATCH /auth/me/preferences/`);
            # ин ҷо ҳамон қоида барои харидор такрор мешавад.
            #
            # ``CustomerProfile.preferred_language`` НАМЕМУРАД: он забони
            # даъвати ПЕШ АЗ фаъолсозӣ аст, вақте ҳанӯз ҳеҷ ``User`` вуҷуд
            # надорад (``portal.notifications.send_customer_invitation_email``).
            user = request.user
            if getattr(user, "preferred_language", None) != language:
                user.preferred_language = language
                user.save(update_fields=["preferred_language", "updated_at"])

        services_customer.update_preference(
            customer=profile,
            channel_in_app=data.get("channel_in_app"),
            channel_email=data.get("channel_email"),
            channel_sms=data.get("channel_sms"),
            event_types=data.get("event_types"),
        )
        return Response(PortalMeSerializer(_me_payload(profile)).data)
