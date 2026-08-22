"""View-ҳои сессияи дастгирӣ — ``/api/v1/platform/support-sessions/…`` (11.17).

*** ЧАРО ФАЙЛИ ҶУДО ***

Сессияи дастгирӣ ягона ҷои тамоми лоиҳа аст, ки токени як корбарро ба дасти
корбари дигар медиҳад. Гузоштани он дар ҳамон файли dashboard/companies
маънои онро медошт, ки дар review диққат байни «шумориши ширкатҳо» ва
«калиди ҳисоби бегона» тақсим шавад. Файли ҷудо ҳамон коди хатарнокро дар
ЯК экран нигоҳ медорад.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.pagination import DefaultPageNumberPagination

from . import services_platform, services_support
from .constants import SUPPORT_SESSION_MAX_TTL_MINUTES, PlatformPermission, PlatformThrottleScope
from .cookies_platform import clear_support_cookies, set_support_cookies
from .models import SupportSession
from .permissions_platform import MEMBERSHIP_ATTR
from .serializers_platform import (
    PlatformReasonSerializer,
    SupportSessionCreateSerializer,
    SupportSessionSerializer,
    SupportSessionTokenSerializer,
)
from .views_platform import PLATFORM_TAG, PlatformBaseView


class SupportSessionListCreateView(PlatformBaseView):
    """``GET|POST /api/v1/platform/support-sessions/``.

    ``POST`` сессияро мекушояд ва ҷуфти токенро бармегардонад; ``refresh``
    илова бар бадан ба cookie-и ``bh_support_refresh`` бо роҳи
    ``/api/v1/platform/`` меравад (ниг. ``cookies_platform``).
    """

    required_platform_permission = PlatformPermission.IMPERSONATE
    throttle_scope = PlatformThrottleScope.IMPERSONATE

    @extend_schema(tags=[PLATFORM_TAG], responses=SupportSessionSerializer(many=True))
    def get(self, request):
        queryset = SupportSession.objects.select_related("company", "actor", "target_user")

        company_id = request.query_params.get("company")
        if company_id:
            queryset = queryset.filter(company_id=company_id)
        actor_id = request.query_params.get("actor")
        if actor_id:
            queryset = queryset.filter(actor_id=actor_id)
        target_id = request.query_params.get("target_user")
        if target_id:
            queryset = queryset.filter(target_user_id=target_id)
        if request.query_params.get("live") == "true":
            from django.utils import timezone

            queryset = queryset.filter(revoked_at__isnull=True, expires_at__gt=timezone.now())

        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response(
            SupportSessionSerializer(page or [], many=True).data
        )

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=SupportSessionCreateSerializer,
        responses=SupportSessionTokenSerializer,
    )
    def post(self, request):
        from django.contrib.auth import get_user_model

        payload = SupportSessionCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data

        company = self.get_company_or_404(data["company"])
        target_user = get_user_model().objects.filter(pk=data["target_user"]).first()
        if target_user is None:
            raise err.NotFound("Корбар ёфт нашуд.")

        session, access, refresh = services_support.start_support_session(
            actor=request.user,
            actor_membership=getattr(request, MEMBERSHIP_ATTR, None),
            company=company,
            target_user=target_user,
            reason=data.get("reason", ""),
            consent_ref=data.get("consent_ref", ""),
            read_only=data.get("read_only", True),
            ttl_minutes=data.get("ttl_minutes"),
            request=request,
        )

        body = SupportSessionTokenSerializer(
            {
                "session": SupportSessionSerializer(session).data,
                "access": access,
                "refresh": refresh,
                "expires_at": session.expires_at,
                "max_ttl_minutes": SUPPORT_SESSION_MAX_TTL_MINUTES,
            }
        ).data
        response = Response(body, status=201)
        set_support_cookies(response, refresh)
        return response


class SupportSessionEndView(PlatformBaseView):
    """``POST /api/v1/platform/support-sessions/{id}/end/`` — бастани сессия.

    Ҳам сатри ``SupportSession`` ва ҳам ``UserSession``-и он баста мешаванд,
    бинобар ин токени бароварда фавран кор намекунад — ду қулф барои як дар.
    Такрори дархост бехатар аст (идемпотент).

    *** КАДОМ ``UserSession`` БАСТА МЕШАВАД ***

    МАҲЗ ҳамоне, ки ``start_support_session`` барои токени impersonation сохта
    буд ва он ба корбари ҲАДАФ тааллуқ дорад. ``issue_tokens`` ҳар дафъа сатри
    НАВи ``UserSession`` месозад (``apps/authentication/services.py``), яъне
    сессияи худи оператор дар ``/platform/**`` ва сессияҳои дигари корбари
    ҳадаф даст намехӯранд. Ин ваъда бо тест мехкӯб шудааст.

    *** КӢ ҲАҚИ БАСТАН ДОРАД ***

    Соҳиби сессия (``session.actor``) ё ``super_admin``. Танҳо коди
    ``platform.impersonate`` кофӣ нест: он коди КУШОДАН аст ва бо он ҳар оператор
    метавонист сессияи ЗИНДАИ ҳамкори худро дар мобайни кор бибуррад — ҳеҷ
    сабаби корӣ барои ин вуҷуд надорад. Клапани бехатарӣ нигоҳ дошта шуд:
    ``super_admin`` ҳар сессияи саркашро мебурад.
    """

    required_platform_permission = PlatformPermission.IMPERSONATE
    throttle_scope = PlatformThrottleScope.IMPERSONATE

    @staticmethod
    def _require_end_rights(request, session: SupportSession) -> None:
        """Соҳиб ё ``super_admin`` — вагарна 403.

        ``is_super_admin`` танҳо ҳангоми зарурат даъват мешавад (кӯтоҳбандии
        ``or``): дар роҳи маъмулӣ, ки оператор сессияи ХУДРО мебандад, ҳеҷ
        дархости иловагӣ ба база намеравад.
        """
        if session.actor_id == getattr(request.user, "pk", None):
            return
        if services_platform.is_super_admin(request.user):
            return
        raise err.PermissionDenied(details={"reason": "not_session_owner"})

    # `request=` ошкоро эълон мешавад: бе он drf-spectacular баданро тахмин
    # карда наметавонад ва бо `--fail-on-warn` схема сохта намешавад. Сабаб
    # ихтиёрист (пешфарз `manual`), бинобар ин ҳамон serializer-и
    # `suspend`/`reactivate` кор мекунад — он `reason`-ро ҳатмӣ намекунад.
    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformReasonSerializer,
        responses=SupportSessionSerializer,
    )
    def post(self, request, session_id):
        session = SupportSession.objects.filter(pk=session_id).first()
        if session is None:
            raise err.NotFound("Сессияи дастгирӣ ёфт нашуд.")
        self._require_end_rights(request, session)

        services_support.end_support_session(
            session,
            actor=request.user,
            reason=str(request.data.get("reason", "") or "manual"),
            request=request,
        )
        response = Response(SupportSessionSerializer(session).data)
        clear_support_cookies(response)
        return response
