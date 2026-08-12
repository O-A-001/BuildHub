"""View-ҳои пойдевори Маркази назорати роҳбарият (Phase 10 W0).

*** ДАРВОЗАИ ИҶОЗАТ — ҚОИДАИ АСОСИИ ИН ФАЙЛ ***

``HasPermission`` дар ``apps/common/permissions_drf.py`` қоидаи хатарнок
дорад: ``if not code: return True``. Яъне ҳар action-и ба
``required_permissions`` ИЛОВА НАШУДА КУШОДА мемонад — доми Phase 5, ки ҳанӯз
дар код нишастааст. Аз ин рӯ ҲАР viewset-и Phase 10 калиди ``"default"`` бо
коди БЕСОҲИБ (``_PERMISSION_DENY_ALL``) дорад: чунин код дар реестр нест,
ҳеҷ нақш онро надорад ва ҳатто ``owner``-и ``*``-дор... — не, ``owner``
short-circuit дорад ва мегузарад; вале ҳар корбари дигар 403 мегирад ва
action-и фаромӯшшуда дар review ошкор мешавад.

``allow_customer_membership`` ин ҷо ЭЪЛОН НАМЕШАВАД — пешфарзи
``HasActiveCompany`` узвияти муштариро рад мекунад ва Маркази назорат ҳеҷ
гоҳ набояд истиснои он шавад.

*** SCOPE ***

Ҳар view-и ин файл scope-ро аз ``authz.accessible_project_ids`` мегирад — на
аз нақш ва на аз ``MembershipScope``. Ниг. эзоҳи муфассал дар худи
``apps/permissions/services/authz.py``.
"""

from __future__ import annotations

from typing import Any, ClassVar

from django.db import transaction
from django.db.models import Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import safe_json
from apps.permissions.services import authz
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_kpi
from .kpi_registry import KPI_REGISTRY
from .models_foundation import (
    ExecutiveDashboardPreference,
    ExecutiveKPITarget,
    ExecutiveSavedView,
    SavedViewScope,
)
from .serializers_foundation import (
    ExecutiveKPIDetailSerializer,
    ExecutiveKPISerializer,
    ExecutivePreferenceSerializer,
    ExecutivePreferenceWriteSerializer,
    ExecutiveSavedViewSerializer,
    ExecutiveSavedViewWriteSerializer,
    KPITargetSerializer,
    KPITargetWriteSerializer,
)

__all__ = [
    "ExecutiveKPIViewSet",
    "ExecutivePreferenceView",
    "ExecutiveSavedViewViewSet",
    "ExecutiveTargetViewSet",
]

VIEW_PERMISSION = "executive.view"
MANAGE_TARGETS = "executive.manage_targets"

#: Коди «ҳеҷ кас надорад» — action-и ба ``required_permissions``
#: илованашуда бо он пӯшида мемонад (ниг. docstring-и модул).
_PERMISSION_DENY_ALL = "executive.__unmapped_action__"

EXECUTIVE_TAG = "executive"


def _resolve_scope(request) -> tuple[Any, ...] | None:
    """Scope-и лоиҳаи дархосткунанда (``None`` = тамоми ширкат).

    Ҳамин як сатр дарвозаи ``executive.view``-ро низ иҷро мекунад: бе он
    ``accessible_project_ids`` ``PermissionDenied`` меандозад.
    """
    return authz.accessible_project_ids(request.membership)


def _require_project_in_scope(request, project):
    """Лоиҳаи берун аз scope → 404 (на 403).

    Мавҷудияти лоиҳа худаш маълумоти тиҷоратист: агар мо 403 медодем, корбар
    метавонист бо тахмини ID рӯйхати лоиҳаҳои ширкатро ҷамъ кунад.
    """
    if project is None:
        return
    allowed = _resolve_scope(request)
    if allowed is None:
        return
    if project.pk not in set(allowed):
        raise err.ExecutiveProjectNotFound(details={"project": str(project.pk)})


# =============================================================================
# 1. Реестри KPI
# =============================================================================
class ExecutiveKPIViewSet(viewsets.ViewSet):
    """``GET /executive/kpis/`` ва ``GET /executive/kpis/{code}/``.

    Манбаъ — реестри КОД (``kpi_registry``), на база. Ҷавоб ҳадафи
    амалкунандаро низ дар бар мегирад, то мизоҷ ду дархост нафиристад.

    ҚИМАТИ KPI дар ин мавҷ ҳисоб НАМЕШАВАД (ниг. эзоҳи
    ``ExecutiveKPISerializer``).
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    lookup_field = "code"
    #: Коди KPI нуқта дорад (``sales.win_rate``) — ``[^/.]+``-и пешфарзи DRF
    #: онро дар нимаи роҳ мебурид.
    lookup_value_regex = "[^/]+"
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def _project(self, request):
        """Лоиҳаи ихтиёрии ``?project=`` — бо санҷиши tenant ва scope."""
        raw = request.query_params.get("project")
        if not raw:
            return None
        from apps.projects.models import Project

        project = Project.objects.for_company(request.company).filter(pk=raw).first()
        if project is None:
            raise err.ExecutiveProjectNotFound(details={"project": raw})
        _require_project_in_scope(request, project)
        return project

    def _row(self, definition, request, project):
        target = services_kpi.resolve_target(request.company, definition.code, project=project)
        return {
            "code": definition.code,
            "name_key": definition.name_key,
            "domain": definition.domain,
            "unit": definition.unit,
            "direction": definition.direction,
            "source_domain": definition.source_domain,
            "description_key": definition.description_key,
            "accepts_target": definition.direction != "informational",
            "target": target,
        }

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Реестри KPI + ҳадафҳои ҷорӣ",
        parameters=[
            OpenApiParameter("project", str, description="Ҳадафҳоро барои ин лоиҳа ҳал кун"),
            OpenApiParameter("domain", str, description="Филтр аз рӯи домени KPI"),
        ],
        responses={200: ExecutiveKPISerializer(many=True)},
    )
    def list(self, request):
        # Дарвозаи scope ҳатто барои реестри статикӣ иҷро мешавад: корбари бе
        # ``executive.view`` набояд сохтори мизи кориро бинад.
        _resolve_scope(request)
        project = self._project(request)
        domain = request.query_params.get("domain")
        definitions = [d for d in KPI_REGISTRY.values() if not domain or d.domain == domain]
        rows = [self._row(d, request, project) for d in definitions]
        return Response(ExecutiveKPISerializer(rows, many=True).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Таърифи як KPI + ҳадафи он",
        parameters=[OpenApiParameter("project", str, description="Ҳадафро барои ин лоиҳа ҳал кун")],
        responses={200: ExecutiveKPIDetailSerializer},
    )
    def retrieve(self, request, code=None):
        _resolve_scope(request)
        definition = KPI_REGISTRY.get(code or "")
        if definition is None:
            raise err.KPINotFound(details={"kpi_code": code})
        project = self._project(request)
        return Response(ExecutiveKPIDetailSerializer(self._row(definition, request, project)).data)


# =============================================================================
# 2. Ҳадафҳои KPI
# =============================================================================
class ExecutiveTargetViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и ҳадафҳои KPI.

    *** ЧАРО ХОНИШ ``executive.view`` АСТ, НА ``manage_targets`` ***
    Ҳадаф дар ҳар корти мизи корӣ намоён аст (``/executive/kpis/`` онро дар
    бар мегирад). Агар хониш ҳам ``manage_targets`` мехост, ҳар корбари
    оддии Марказ ду ҷавоби мухталиф мегирифт: корт бо ҳадаф ва рӯйхати
    ҳадафҳо бо 403. НАВИШТАН бошад ҳатман ``manage_targets`` мехоҳад.
    """

    queryset = ExecutiveKPITarget.objects.all()
    serializer_class = KPITargetSerializer
    detail_serializer_class = KPITargetSerializer
    audit_entity = "executive_kpi_target"
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ["kpi_code", "project"]
    ordering_fields = ["kpi_code", "effective_from", "created_at"]
    ordering = ["kpi_code", "-effective_from"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_TARGETS,
        "update": MANAGE_TARGETS,
        "partial_update": MANAGE_TARGETS,
        "destroy": MANAGE_TARGETS,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return KPITargetWriteSerializer
        return KPITargetSerializer

    def get_queryset(self):  # type: ignore[override]
        """Scope-и лоиҳа + ҳадафҳои умумии ширкат.

        Ҳадафи бе лоиҳа (``project IS NULL``) ба ҳама намоён аст — он
        пешфарзи тамоми ширкат аст ва ҳеҷ маълумоти лоиҳаи бегонаро ошкор
        намекунад.
        """
        queryset = super().get_queryset()
        allowed = _resolve_scope(self.request)
        if allowed is None:
            return queryset
        return queryset.filter(
            Q(project__isnull=True) | authz.project_scope_q(allowed, "project_id")
        )

    @extend_schema(tags=[EXECUTIVE_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


# =============================================================================
# 3. Танзимоти мизи корӣ — сатри ЯГОНАИ корбари ҷорӣ
# =============================================================================
class ExecutivePreferenceView(APIView):
    """``GET``/``PUT /executive/preferences/`` барои корбари ДАРХОСТКУНАНДА.

    *** ЧАРО ``APIView``, НА ``ViewSet`` ***
    Ин захира ``pk`` надорад ва дошта наметавонад: он ҳамеша сатри ХУДИ
    дархосткунанда аст. ID дар роҳ танҳо як роҳи кӯшиши хондани танзимоти
    каси дигар мешуд (ҳамон қарори ``PortalBalanceViewSet``-и Phase 9).

    ДИҚҚАТ: ``APIView`` атрибути ``action`` НАДОРАД, бинобар ин луғати
    ``required_permissions`` ин ҷо кор намекунад — он ҳамеша ба ``"default"``
    меафтод. Иҷозат тавассути ``get_required_permission`` аз рӯи МЕТОД ҳал
    мешавад ва методи ношинос коди бесоҳиб мегирад (ҳамон қоидаи «пешфарз
    рад кун»).
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE

    #: Метод -> коди иҷозат. ``HEAD`` ба ``GET`` баробар аст (доми Phase 2).
    _METHOD_PERMISSIONS: ClassVar[dict[str, str]] = {
        "GET": VIEW_PERMISSION,
        "HEAD": VIEW_PERMISSION,
        "OPTIONS": VIEW_PERMISSION,
        "PUT": VIEW_PERMISSION,
    }

    def get_required_permission(self, request: Request) -> str:
        return self._METHOD_PERMISSIONS.get(request.method or "", _PERMISSION_DENY_ALL)

    def _get_or_create(self, request) -> ExecutiveDashboardPreference:
        row = (
            ExecutiveDashboardPreference.objects.for_company(request.company)
            .filter(user=request.user)
            .first()
        )
        if row is None:
            row = ExecutiveDashboardPreference.objects.create(
                company=request.company, user=request.user
            )
        return row

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Танзимоти мизи кории роҳбарият",
        responses={200: ExecutivePreferenceSerializer},
    )
    def get(self, request: Request) -> Response:
        _resolve_scope(request)
        row = self._get_or_create(request)
        return Response(ExecutivePreferenceSerializer(row).data)

    @extend_schema(
        tags=[EXECUTIVE_TAG],
        summary="Навсозии танзимоти мизи корӣ",
        request=ExecutivePreferenceWriteSerializer,
        responses={200: ExecutivePreferenceSerializer},
    )
    def put(self, request: Request) -> Response:
        _resolve_scope(request)
        with transaction.atomic():
            row = self._get_or_create(request)
            write = ExecutivePreferenceWriteSerializer(
                row,
                data=request.data,
                partial=True,
                context={"request": request, "company": request.company},
            )
            write.is_valid(raise_exception=True)
            # ``expected_version`` ин ҷо ҲАТМӢ НЕСТ ва ин қарори қасдан аст:
            # сатр ба ЯК корбар тааллуқ дорад ва ду сессияи ҳамон корбар
            # ҳамдигарро «гум» карда наметавонанд — охирин чиниш ғолиб аст.
            write.save(row_version=row.row_version + 1)
        return Response(ExecutivePreferenceSerializer(row).data)


# =============================================================================
# 4. Намудҳои нигоҳдошташуда
# =============================================================================
class ExecutiveSavedViewViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и намудҳо бо СОҲИБӢ.

    Хониш: намудҳои ХУДИ корбар + намудҳои ``scope="company"``.
    Навиштан: ТАНҲО намудҳои худи корбар — намуди умумии каси дигар барои
    таҳрир 404 медиҳад (сатр дар queryset-и навиштан умуман нест).
    """

    queryset = ExecutiveSavedView.objects.all()
    serializer_class = ExecutiveSavedViewSerializer
    detail_serializer_class = ExecutiveSavedViewSerializer
    audit_entity = "executive_saved_view"
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EXECUTIVE
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ["scope"]
    search_fields = ["name", "slug"]
    ordering_fields = ["name", "created_at"]
    ordering = ["name"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": VIEW_PERMISSION,
        "update": VIEW_PERMISSION,
        "partial_update": VIEW_PERMISSION,
        "destroy": VIEW_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return ExecutiveSavedViewWriteSerializer
        return ExecutiveSavedViewSerializer

    def get_queryset(self):  # type: ignore[override]
        queryset = super().get_queryset()
        _resolve_scope(self.request)  # дарвозаи ``executive.view``
        user = self.request.user
        if self.action in {"update", "partial_update", "destroy"}:
            # Танҳо соҳиб таҳрир мекунад — намуди умумии каси дигар 404.
            return queryset.filter(user=user)
        return queryset.filter(Q(user=user) | Q(scope=SavedViewScope.COMPANY))

    def perform_create(self, serializer):
        serializer.save(company=self.request.company, user=self.request.user)
        self._record(
            "created", serializer.instance, new=safe_json(serializer.data), severity="notice"
        )

    @extend_schema(tags=[EXECUTIVE_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)
