"""API-и analytics-и CRM — ҳашт endpoint-и танҳо-хониш.

Се қоидаи ин файл:

1. **Ҳеҷ мантиқи ҳисоб дар view нест.** Тамоми aggregate-ҳо дар
   ``apps.crm.analytics_crm`` мемонанд; view танҳо иҷозат, тафтиши параметрҳо,
   ҳалли истинодҳои филтр ва render.
2. **Permission scope дар ЯК ҷо.** ``get_required_permission`` баландтарин
   иҷозати мавҷударо бармегардонад (``view_company`` > ``view_team`` >
   ``view``); доираи маълумот баъдан бо ``analytics_crm.resolve_scope`` ҳисоб
   ва дар ҷавоб (майдони ``scope``) ошкор мешавад. Корбари бе ягон иҷозат
   403-и ошкоро бо рӯйхати пурраи вариантҳо мегирад.
3. **Истиноди филтр танҳо аз ҳамон tenant.** ``project``/``building``/
   ``sales_team`` бо ``for_company`` ва ``lead_source``/``deal_stage`` бо
   ``dictionary_queryset`` (глобалӣ + ширкат) ҳал мешаванд; ID-и бегона 404
   медиҳад, на натиҷаи холии гумроҳкунанда.
"""

from __future__ import annotations

from typing import Any, ClassVar

from drf_spectacular.utils import extend_schema
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.crm import meta as crm_meta
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresAdvancedAnalytics, RequiresFeature

from . import analytics_crm as analytics
from .models import DealStage, LeadSource, SalesTeam
from .serializers_analytics import (
    AnalyticsActivitiesSerializer,
    AnalyticsAgentsSerializer,
    AnalyticsFunnelSerializer,
    AnalyticsPipelineSerializer,
    AnalyticsQuerySerializer,
    AnalyticsReservationsSerializer,
    AnalyticsShowingsSerializer,
    AnalyticsSourcesSerializer,
    AnalyticsSummarySerializer,
)
from .services_dictionaries import dictionary_queryset


class _BaseCRMAnalyticsView(APIView):
    """Асоси ҳамаи endpoint-ҳои analytics: иҷозат, throttle, филтрҳо."""

    # `advanced_analytics` дар паҳлӯи дарвозаи МОДУЛ: нархнома `professional`-ро
    # маҳз бо «Ҳамаи модулҳо, содирот ва ТАҲЛИЛИ АМИҚ» мефурӯшад, дар ҳоле ки
    # `starter` модулҳои худро пурра мегирад. Сабаби пурра — docstring-и
    # `RequiresAdvancedAnalytics`.
    permission_classes = [HasPermission, RequiresFeature, RequiresAdvancedAnalytics]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.CRM_READ
    #: Функсияи ҳисоб аз ``analytics_crm`` — зерсинф ҳатман эълон мекунад.
    compute: ClassVar[Any] = None

    def get_required_permission(self, request: Request) -> str:
        """Баландтарин иҷозати analytics-и мавҷуда — яке кофист.

        Худи КОД танҳо дарвозаи вуруд аст; доираи маълумот дар
        ``resolve_scope`` маҳдуд мешавад, бинобар ин корбари танҳо-``view``
        ҳатто бо ин endpoint-ҳо фақат сатрҳои худашро мебинад.
        """
        from apps.permissions.services import authz

        for code in analytics.SCOPE_PERMISSIONS:
            if authz.has_permission(request.membership, code):
                return code
        raise err.PermissionDenied(
            details={
                "required_permission": analytics.VIEW_PERMISSION,
                "required_any_of": list(analytics.SCOPE_PERMISSIONS),
            }
        )

    # --- ҳалли истинодҳои филтр ----------------------------------------------
    @staticmethod
    def _resolve_tenant(model: Any, raw_id: Any, company: Any) -> Any:
        """Истинод ба модели tenant-дор; ID-и бегона/нобуда -> 404."""
        if raw_id is None:
            return None
        row = model.objects.for_company(company).filter(pk=raw_id).first()
        if row is None:
            raise err.NotFound()
        return row

    @staticmethod
    def _resolve_dictionary(model: Any, raw_id: Any, company: Any) -> Any:
        """Истинод ба луғат (глобалӣ + ширкат); ғайрифаъол ҳам қабул мешавад —
        сабтҳои кӯҳна ба он истинод мекунанд."""
        if raw_id is None:
            return None
        row = dictionary_queryset(model, company, include_inactive=True).filter(pk=raw_id).first()
        if row is None:
            raise err.NotFound()
        return row

    def _build_query(self, request: Request) -> analytics.AnalyticsQuery:
        from apps.projects.models import Project
        from apps.properties.models import Building

        params = AnalyticsQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        company = request.company

        from apps.permissions.services import authz

        scope, user_ids = analytics.resolve_scope(
            company,
            request.user,
            has_permission=lambda code: authz.has_permission(request.membership, code),
        )
        return analytics.build_query(
            company,
            scope=scope,
            user_ids=user_ids,
            date_from=data.get("date_from"),
            date_to=data.get("date_to"),
            project=self._resolve_tenant(Project, data.get("project"), company),
            building=self._resolve_tenant(Building, data.get("building"), company),
            sales_team=self._resolve_tenant(SalesTeam, data.get("sales_team"), company),
            assigned_to=data.get("assigned_to"),
            lead_source=self._resolve_dictionary(LeadSource, data.get("lead_source"), company),
            deal_stage=self._resolve_dictionary(DealStage, data.get("deal_stage"), company),
            # Локал ба ҳисоб ва филтр ҳеҷ таъсир надорад — танҳо номи марҳила
            # аз он вобаста аст (`crm_meta.deal_stage_name`).
            locale=crm_meta.resolve_locale(request),
        )

    def _respond(self, request: Request) -> Response:
        query = self._build_query(request)
        return Response(type(self).compute(query))


class CRMAnalyticsSummaryView(_BaseCRMAnalyticsView):
    """``GET /crm/analytics/summary/`` — рақамҳои асосии dashboard."""

    compute = staticmethod(analytics.summary)

    @extend_schema(
        tags=["crm-analytics"],
        parameters=[AnalyticsQuerySerializer],
        responses=AnalyticsSummarySerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Давраи пешфарз — 90 рӯзи охир; давраи амалкунанда дар ҷавоб аст."""
        return self._respond(request)


class CRMAnalyticsFunnelView(_BaseCRMAnalyticsView):
    """``GET /crm/analytics/funnel/`` — воронка аз ҷадвалҳои ТАЪРИХ."""

    compute = staticmethod(analytics.funnel)

    @extend_schema(
        tags=["crm-analytics"],
        parameters=[AnalyticsQuerySerializer],
        responses=AnalyticsFunnelSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Ҳар қадам: count, конверсияҳо, drop-off ва вақти миёнаи гузариш."""
        return self._respond(request)


class CRMAnalyticsPipelineView(_BaseCRMAnalyticsView):
    """``GET /crm/analytics/pipeline/`` — арзиш ва синну соли ҳар марҳила."""

    compute = staticmethod(analytics.pipeline)

    @extend_schema(
        tags=["crm-analytics"],
        parameters=[AnalyticsQuerySerializer],
        responses=AnalyticsPipelineSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Таърифи stale дар ҷавоб (``stale_definition``) ошкор мешавад."""
        return self._respond(request)


class CRMAnalyticsSourcesView(_BaseCRMAnalyticsView):
    """``GET /crm/analytics/sources/`` — самаранокии ҳар манбаи lead."""

    compute = staticmethod(analytics.sources)

    @extend_schema(
        tags=["crm-analytics"],
        parameters=[AnalyticsQuerySerializer],
        responses=AnalyticsSourcesSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Lead-и бе манбаъ дар сатри ``code="unknown"`` ҷамъ мешавад."""
        return self._respond(request)


class CRMAnalyticsAgentsView(_BaseCRMAnalyticsView):
    """``GET /crm/analytics/agents/`` — самаранокии ҳар agent."""

    compute = staticmethod(analytics.agents)

    @extend_schema(
        tags=["crm-analytics"],
        parameters=[AnalyticsQuerySerializer],
        responses=AnalyticsAgentsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Рӯйхати agent-ҳо маҳз доираи permission scope-и actor аст."""
        return self._respond(request)


class CRMAnalyticsActivitiesView(_BaseCRMAnalyticsView):
    """``GET /crm/analytics/activities/`` — фаъолият: анҷомшуда/мӯҳлатгузашта."""

    compute = staticmethod(analytics.activities)

    @extend_schema(
        tags=["crm-analytics"],
        parameters=[AnalyticsQuerySerializer],
        responses=AnalyticsActivitiesSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``overdue_now`` snapshot аст ва ба филтри сана итоат намекунад."""
        return self._respond(request)


class CRMAnalyticsShowingsView(_BaseCRMAnalyticsView):
    """``GET /crm/analytics/showings/`` — намоишҳо аз рӯи ҳолат ва натиҷа."""

    compute = staticmethod(analytics.showings)

    @extend_schema(
        tags=["crm-analytics"],
        parameters=[AnalyticsQuerySerializer],
        responses=AnalyticsShowingsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``upcoming_7_days`` snapshot аст — 7 рӯзи оянда аз ҳозира."""
        return self._respond(request)


class CRMAnalyticsReservationsView(_BaseCRMAnalyticsView):
    """``GET /crm/analytics/reservations/`` — бандҳо: ҷорӣ ва таърихӣ."""

    compute = staticmethod(analytics.reservations)

    @extend_schema(
        tags=["crm-analytics"],
        parameters=[AnalyticsQuerySerializer],
        responses=AnalyticsReservationsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """Snapshot (``current``) ва давра (``period``) ҷудо бармегарданд."""
        return self._respond(request)
