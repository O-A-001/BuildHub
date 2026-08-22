"""View-ҳои панели платформа — ``/api/v1/platform/…`` (§16, §17, §18).

*** ҚОИДАИ ЯГОНАИ ИН ФАЙЛ ***

Ҳар view бояд СЕ чизро ошкоро эълон кунад:

1. ``permission_classes = [HasPlatformPermission]`` — занҷири ҷудои платформа;
2. ``required_platform_permission`` — вагарна дарвоза худаш рад мекунад
   (fail-closed, ниг. ``permissions_platform``);
3. ``throttle_scope`` — вагарна панели платформа бемаҳдудият мемонад.

Ҳеҷ view-и ин файл ``request.company``-ро истифода намебарад: контексти
tenant ин ҷо умуман ҳал намешавад. Ҳамаи дастрасӣ cross-tenant ва ҚАСДАН
чунин аст — ниг. docstring-и ``services_dashboard``.
"""

from __future__ import annotations

from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.models import AuditEvent
from apps.audit.serializers import AuditActionSerializer
from apps.audit.services_actions import action_options
from apps.common import exceptions as err
from apps.common.pagination import DefaultPageNumberPagination
from apps.common.throttling import UserScopedRateThrottle
from apps.companies.models import Company

from . import services_companies, services_dashboard, services_platform
from .constants import PlatformPermission, PlatformThrottleScope
from .models import PlatformMembership
from .permissions_platform import HasPlatformPermission
from .serializers_platform import (
    CompanySuspensionSerializer,
    PlatformAuditEventSerializer,
    PlatformCompanyDetailSerializer,
    PlatformCompanyRowSerializer,
    PlatformDashboardSerializer,
    PlatformMembershipCreateSerializer,
    PlatformMembershipSerializer,
    PlatformReasonSerializer,
)

PLATFORM_TAG = "platform"


class PlatformBaseView(APIView):
    """Асоси ҳамаи view-ҳои платформа — дарвоза + throttle дар ЯК ҷо."""

    permission_classes = [HasPlatformPermission]
    throttle_classes = [UserScopedRateThrottle]
    throttle_scope = PlatformThrottleScope.READ

    def get_company_or_404(self, company_id) -> Company:
        """Ширкат аз ``all_objects`` — боздошта ва архившуда низ дида мешаванд.

        ``objects`` кор намекард: панели платформа маҳз барои идораи
        ширкатҳои МУШКИЛДОР аст ва сатри soft-delete-шуда низ бояд дида
        шавад, вагарна оператор ҳеҷ гоҳ намефаҳмид, ки чаро ширкат «нест».
        """
        try:
            company = Company.all_objects.filter(pk=company_id).first()
        except (ValueError, TypeError):
            company = None
        if company is None:
            raise err.NotFound("Ширкат ёфт нашуд.")
        return company


class PlatformDashboardView(PlatformBaseView):
    """``GET /api/v1/platform/dashboard/`` — метрикаҳои умумии платформа.

    MRR/ARR аз ``services_dashboard`` меоянд; формулаи ҳисоб (плани солона ба
    12 тақсим мешавад) он ҷо ҳуҷҷат шудааст ва тести ошкор дорад.
    """

    required_platform_permission = PlatformPermission.ACCESS

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformDashboardSerializer)
    def get(self, request):
        snapshot = services_dashboard.dashboard_snapshot()
        return Response(PlatformDashboardSerializer(snapshot).data)


class PlatformCompanyListView(PlatformBaseView):
    """``GET /api/v1/platform/companies/`` — рӯйхати ҳамаи ширкатҳо."""

    required_platform_permission = PlatformPermission.COMPANY_VIEW

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformCompanyRowSerializer(many=True))
    def get(self, request):
        queryset = services_companies.company_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = services_companies.company_rows(page or [])
        return paginator.get_paginated_response(PlatformCompanyRowSerializer(rows, many=True).data)


class PlatformCompanyDetailView(PlatformBaseView):
    """``GET /api/v1/platform/companies/{id}/`` — тафсилот бо шаш бахш."""

    required_platform_permission = PlatformPermission.COMPANY_VIEW

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformCompanyDetailSerializer)
    def get(self, request, company_id):
        company = self.get_company_or_404(company_id)
        return Response(
            PlatformCompanyDetailSerializer(services_companies.company_detail(company)).data
        )


class PlatformCompanySuspendView(PlatformBaseView):
    """``POST …/companies/{id}/suspend/`` — боздоштани ширкат (§18).

    Ҳеҷ маълумот ҳазф намешавад: танҳо ``Company.status`` иваз мешавад ва
    дарвозаи марказии ``apps/common/tenancy.py`` тамоми API-и ин ширкатро
    мебандад.
    """

    required_platform_permission = PlatformPermission.COMPANY_SUSPEND
    throttle_scope = PlatformThrottleScope.SUSPEND

    @extend_schema(
        tags=[PLATFORM_TAG], request=PlatformReasonSerializer, responses=CompanySuspensionSerializer
    )
    def post(self, request, company_id):
        company = self.get_company_or_404(company_id)
        payload = PlatformReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_platform.suspend_company(
            company,
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            metadata=payload.validated_data.get("metadata"),
            request=request,
        )
        return Response(CompanySuspensionSerializer(row).data, status=201)


class PlatformCompanyReactivateView(PlatformBaseView):
    """``POST …/companies/{id}/reactivate/`` — барқарор кардани ширкат."""

    required_platform_permission = PlatformPermission.COMPANY_SUSPEND
    throttle_scope = PlatformThrottleScope.SUSPEND

    @extend_schema(
        tags=[PLATFORM_TAG], request=PlatformReasonSerializer, responses=CompanySuspensionSerializer
    )
    def post(self, request, company_id):
        company = self.get_company_or_404(company_id)
        payload = PlatformReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_platform.reactivate_company(
            company,
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            metadata=payload.validated_data.get("metadata"),
            request=request,
        )
        return Response(CompanySuspensionSerializer(row).data, status=201)


class PlatformMemberListView(PlatformBaseView):
    """``GET|POST /api/v1/platform/members/`` — идораи узвияти платформа.

    Ин ягона роҳи додани ҳақи платформа аст ва он ``platform.company_manage``
    талаб мекунад, ки танҳо ``super_admin`` дорад. Яъне ``support`` ва
    ``billing`` наметавонанд ҳақи худро баланд бардоранд — сарҳади асосии
    зидди эскалатсияи имтиёз.
    """

    required_platform_permission = PlatformPermission.COMPANY_MANAGE
    throttle_scope = PlatformThrottleScope.WRITE

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformMembershipSerializer(many=True))
    def get(self, request):
        queryset = PlatformMembership.objects.select_related("user").order_by("-granted_at")
        if request.query_params.get("active") == "true":
            queryset = queryset.filter(is_active=True, revoked_at__isnull=True)
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response(
            PlatformMembershipSerializer(page or [], many=True).data
        )

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformMembershipCreateSerializer,
        responses=PlatformMembershipSerializer,
    )
    def post(self, request):
        from django.contrib.auth import get_user_model

        payload = PlatformMembershipCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)

        user = get_user_model().objects.filter(pk=payload.validated_data["user_id"]).first()
        if user is None:
            raise err.NotFound("Корбар ёфт нашуд.")

        membership = services_platform.grant_membership(
            user=user,
            role=payload.validated_data["role"],
            granted_by=request.user,
            note=payload.validated_data.get("note", ""),
            request=request,
        )
        return Response(PlatformMembershipSerializer(membership).data, status=201)


class PlatformMemberDetailView(PlatformBaseView):
    """``DELETE /api/v1/platform/members/{id}/`` — бекор кардани узвият."""

    required_platform_permission = PlatformPermission.COMPANY_MANAGE
    throttle_scope = PlatformThrottleScope.WRITE

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformMembershipSerializer)
    def delete(self, request, membership_id):
        membership = PlatformMembership.objects.filter(pk=membership_id).first()
        if membership is None:
            raise err.NotFound("Узвияти платформа ёфт нашуд.")
        services_platform.revoke_membership(
            membership,
            actor=request.user,
            reason=str(request.data.get("reason", "") or "revoked"),
            request=request,
        )
        return Response(PlatformMembershipSerializer(membership).data)


class PlatformAuditView(PlatformBaseView):
    """``GET /api/v1/platform/audit/`` — рӯйдодҳои сатҳи ПЛАТФОРМА.

    Ду манбаъ: рӯйдодҳои бе ширкат (``company IS NULL``) ва рӯйдодҳое, ки
    худи панели платформа ё сессияи дастгирӣ сохтааст (``source``). Журнали
    дохилии ширкат ин ҷо намеояд — барои он endpoint-и худи ``apps.audit``
    ҳаст ва он дарвозаи tenant-ро талаб мекунад.
    """

    required_platform_permission = PlatformPermission.AUDIT_VIEW

    #: Кадом ``source``-ҳо «сатҳи платформа» ҳисоб мешаванд.
    PLATFORM_SOURCES = (
        services_platform.AUDIT_SOURCE_PLATFORM,
        "impersonation",
    )

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformAuditEventSerializer(many=True))
    def get(self, request):
        queryset = AuditEvent.objects.filter(
            Q(company__isnull=True) | Q(source__in=self.PLATFORM_SOURCES)
        ).order_by("-occurred_at")

        action = request.query_params.get("action")
        if action:
            queryset = queryset.filter(action=action)
        severity = request.query_params.get("severity")
        if severity:
            queryset = queryset.filter(severity=severity)
        company_id = request.query_params.get("company")
        if company_id:
            queryset = queryset.filter(company_id=company_id)

        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response(
            PlatformAuditEventSerializer(page or [], many=True).data
        )

    @classmethod
    def platform_queryset(cls):
        """Ҳамон ду манбаи ``get`` — то каталоги амалҳо аз ҳамон сатрҳо сохта шавад.

        Агар каталог queryset-и ХУДРО месохт, ду таъриф пайдо мешуд ва рӯзи
        иловашавии манбаи сеюм интихобкунанда коде нишон медод, ки худи журнал
        онро ҳеҷ гоҳ намебарорад — филтри «холӣ» бе ҳеҷ сабаби намоён.
        """
        return AuditEvent.objects.filter(
            Q(company__isnull=True) | Q(source__in=cls.PLATFORM_SOURCES)
        )


class PlatformAuditActionListView(PlatformBaseView):
    """``GET /api/v1/platform/audit/actions/`` — каталоги филтри «Амал».

    *** ЧАРО ИН ҶО ТАКРОР МЕШАВАД, НА АЗ ``/audit-events/actions/`` ГИРИФТА ***

    Он сарҳад дарвозаи tenant-ро талаб мекунад ва ТАНҲО рӯйдодҳои ЯК ширкатро
    мебинад. Ин ҷо бошад сатрҳои ``company IS NULL`` ва сессияи дастгирӣ аз
    ТАМОМИ ширкатҳо ҷамъ меоянд — ду маҷмӯи тамоман ҷудо. Оператори платформа
    ҳеҷ ширкати ҷорӣ надорад ва аз он сарҳад 403 мегирифт.

    *** ЧАРО САРЛАВҲАИ ФАЙЛ ЭЪЛОН МЕКАРД, КИ РАМЗ ХОМ МЕМОНАД ***

    Қарори пешин («луғати амалҳо КУШОДА аст, луғати нопурра бадтар аз набудани
    он») дуруст буд — то он даме, ки ёвари fallback пайдо шуд. Ҳоло ҳар код
    матни хондашаванда мегирад (ибораи пурра → «объект + феъл» → шакли инсонии
    худи код), пас ҳолати «як қисми сатрҳо тарҷума, қисми дигар не» вуҷуд
    надорад. Эътирози дуюм — «матни тарҷумашуда бо қимати филтр рост намеояд»
    — низ баста шуд: интихобкунанда ``value``-и КАНОНИКӢ мефиристад ва танҳо
    матни намоишро тарҷума мекунад.
    """

    required_platform_permission = PlatformPermission.AUDIT_VIEW

    @extend_schema(tags=[PLATFORM_TAG], responses=AuditActionSerializer(many=True))
    def get(self, request):
        return Response(action_options(PlatformAuditView.platform_queryset()))
