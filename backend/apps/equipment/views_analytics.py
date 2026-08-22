"""API-и analytics-и модули таҷҳизот (Phase 6.9).

Ҳамон қарордоди ``apps/procurement/views_analytics.py`` (ва Phase 5).
Эндпоинт ЯКТО аст — ниг. docstring-и ``services_analytics``.

*** ДОИРАИ ЛОИҲА ***

Ин ҷо ду кор ҷудо иҷро мешавад ва ҳарду ҳатмист:

1. доираи даъваткунанда ба ``AnalyticsQuery`` дода мешавад, то ҳар панҷ
   ``aggregate`` ПАС аз филтр ҳисоб шавад (мантиқ дар ``services_analytics``);
2. ``?project=`` бо ҳамон доира санҷида мешавад — берун аз доира **404**.

Банди 2-ро ``get_queryset`` иҷро карда НАМЕТАВОНАД: ин ``APIView`` аст ва
лоиҳа аз ПАРАМЕТР меояд, на аз queryset.
"""

from __future__ import annotations

from typing import Any

from django.urls import path
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission
from apps.permissions.services import authz
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresAdvancedAnalytics, RequiresFeature

from . import services_analytics as analytics
from .models_equipment import EquipmentCategory

TAG = "equipment-analytics"


# =============================================================================
# Serializer-ҳо (танҳо барои схемаи OpenAPI)
# =============================================================================
class EquipmentAnalyticsQuerySerializer(serializers.Serializer):
    """Филтрҳои ихтиёрӣ; давра нест — overview ҳолати ҲОЗИРА аст."""

    project = serializers.UUIDField(required=False)
    category = serializers.UUIDField(required=False)


class EquipmentAnalyticsFiltersSerializer(serializers.Serializer):
    project = serializers.CharField(allow_null=True)
    category = serializers.CharField(allow_null=True)


class EquipmentAnalyticsSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    filters = EquipmentAnalyticsFiltersSerializer()
    cached = serializers.BooleanField()
    fleet_total = serializers.IntegerField()
    by_status = serializers.DictField(child=serializers.IntegerField())
    utilization_rate = serializers.CharField()
    available = serializers.IntegerField()
    assignments_active = serializers.IntegerField()
    assignments_overdue = serializers.IntegerField()
    assignments_returned = serializers.IntegerField()
    downtime_open = serializers.IntegerField()
    downtime_open_high = serializers.IntegerField()
    downtime_resolved = serializers.IntegerField()
    downtime_resolved_hours = serializers.CharField(allow_null=True)
    maintenance_plans_active = serializers.IntegerField()
    maintenance_plans_overdue = serializers.IntegerField()
    maintenance_records_open = serializers.IntegerField()
    maintenance_records_overdue = serializers.IntegerField()
    overdue_maintenance = serializers.IntegerField()


# =============================================================================
# View
# =============================================================================
class EquipmentAnalyticsView(APIView):
    """``GET /equipment/analytics/`` — utilization/downtime/maintenance (кэшдор)."""

    # `advanced_analytics` дар паҳлӯи дарвозаи МОДУЛ — ниг. docstring-и
    # `RequiresAdvancedAnalytics`.
    permission_classes = [HasPermission, RequiresFeature, RequiresAdvancedAnalytics]
    required_feature = Feature.EQUIPMENT
    required_permission = analytics.VIEW_PERMISSION

    def _resolve(self, model: Any, raw_id: Any) -> Any:
        """Истиноди tenant-дор; ID-и бегона ё нобуда → ЯК ҷавоби 404."""
        if raw_id is None:
            return None
        row = model.objects.for_company(self.request.company).filter(pk=raw_id).first()
        if row is None:
            raise err.NotFound()
        return row

    def project_scope(self) -> tuple[Any, ...] | None:
        """Доираи лоиҳаи даъваткунанда — ``None`` = тамоми ширкат."""
        return authz.project_scope_ids(getattr(self.request, "membership", None))

    def _resolve_project(self, raw_id: Any, scope: tuple[Any, ...] | None) -> Any:
        """``?project=`` дар доираи даъваткунанда; берун аз доира → **404**.

        *** ЧАРО 404, НА 403 ***
        Ҳамон қарордоди ҷудокунии tenant (06-api/errors.md §14): 403 тасдиқ
        мекард, ки лоиҳаи бо ин ID ВУҶУД ДОРАД. Лоиҳаи ширкати бегона ва
        лоиҳаи ҳамин ширкат, вале берун аз таъиноти корбар, бояд ЯК ҷавоб
        диҳанд.

        ``detail=False`` аст ва лоиҳа рост аз ПАРАМЕТР меояд — ҳеҷ
        ``get_queryset`` ба он даст намерасонад. Бе ин санҷиш ҳамон холигоҳе
        мемонд, ки дар молия чен шуда буд: ``?project=<лоиҳаи бегона>``
        **200** бо рақамҳои ҳамон лоиҳа медод.
        """
        project = self._resolve(Project, raw_id)
        if project is not None and not authz.scope_contains(scope, project.pk):
            raise err.NotFound()
        return project

    def build_query(self, request: Request) -> analytics.AnalyticsQuery:
        scope = self.project_scope()
        params = EquipmentAnalyticsQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        return analytics.build_query(
            request.company,
            project=self._resolve_project(data.get("project"), scope),
            category=self._resolve(EquipmentCategory, data.get("category")),
            project_scope=scope,
        )

    @extend_schema(
        tags=[TAG],
        parameters=[EquipmentAnalyticsQuerySerializer],
        responses=EquipmentAnalyticsSerializer,
    )
    def get(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``overdue_maintenance`` = нақшаҳои гузашта + сабтҳои дермонда."""
        return Response(analytics.overview(self.build_query(request), use_cache=True))


#: Роҳи СОБИТ — ``urls.py`` онро ПЕШ аз ``router.urls`` дохил мекунад.
ANALYTICS_URLPATTERNS = [
    path("analytics/", EquipmentAnalyticsView.as_view(), name="equipment-analytics"),
]
