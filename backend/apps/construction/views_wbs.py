"""API-и WBS, ҷойгиршавӣ ва шаблон (Phase 5.1).

*** ЧАРО VIEW-ҲО ИН ҚАДАР ЛОҒАРАНД ***

Ҳар mutation як даъвати service аст. Ин на «услуби тоза», балки талаботи
амниятист: ҳамон амалро Celery (навсозии шабона), import ва API даъват
мекунанд, ва агар қоида дар view мебуд, ду роҳи дигар онро гум мекарданд.
View танҳо се кор мекунад — доираи tenant (`TenantScopedViewSetMixin` →
cross-tenant 404), иҷозат (`HasPermission`) ва табдили шакл.

*** ЧАРО РОҲҲО ДУ ҶОЙ ДОРАНД ***

`projects/{id}/wbs/` барои кор бо дарахти як лоиҳа (рӯйхат ва сохтан) ва
`wbs/{id}/` барои амалҳои сатҳи гиреҳ. Ҷудокунӣ қасдан аст: сохтани гиреҳ бе
лоиҳа маъно надорад, вале кӯчонидан ва бойгонӣ ба лоиҳа ниёз надоранд ва
такрори `projectId` дар URL ду манбаи ҳақиқат месохт.

*** ЧАРО `ConstructionProjectWbsViewSet` @action НАДОРАД ***

`apps/construction/urls.py` ин viewset-ро НЕ ба router месабад, балки бо
`path(... as_view({"get": "list", "post": "create"}))` васл мекунад ва калиди
URL-и он `project_id` аст, на `pk`. Номи метод ҳамон ҷо қарордод мешавад:
агар ин ҷо `@action def wbs` мебуд, DRF дар лаҳзаи дархост
`AttributeError: no attribute 'list'` мепартофт ва endpoint 500 медод — маҳз
ҳамон камбудӣ, ки тестҳои бо URLconf-и ХУСУСӢ навишташуда намебинанд.
"""

from __future__ import annotations

from typing import Any

from django.db.models import Count, Q
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import ProjectScopedViewSetMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.permissions.services import authz
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_location, services_wbs
from .models import ConstructionLocation, WorkBreakdownNode
from .models_template import WbsTemplate
from .serializers_wbs import (
    ConstructionLocationSerializer,
    ConstructionLocationWriteSerializer,
    WbsArchiveSerializer,
    WbsMoveSerializer,
    WbsNodeCreateSerializer,
    WbsNodeSerializer,
    WbsNodeUpdateSerializer,
    WbsReorderSerializer,
    WbsStatusSerializer,
    WbsTemplateApplyResultSerializer,
    WbsTemplateApplySerializer,
    WbsTemplateDetailSerializer,
    WbsTemplateSerializer,
)

_TRUTHY = {"1", "true", "yes", "on"}

#: Иҷозати ҳар action-и `ConstructionProjectWbsViewSet`. Калидҳо МАҲЗ ҳамон
#: номҳоянд, ки `apps/construction/urls.py` дар `as_view({...})` месабад.
_PROJECT_WBS_PERMISSIONS: dict[str, str] = {
    "list": "construction.view",
    "create": "construction.plan",
    "reorder": "construction.plan",
}

#: Коди «ҳеҷ кас надорад». `authz.has_permission` барои коди номаълум ҳамеша
#: `False` медиҳад, бинобар ин пешфарзи харитаи боло БАСТА аст. Ин муҳим аст:
#: `HasPermission` қимати холиро ҳамчун ИҶОЗАТ мешуморад
#: (`apps/common/permissions_drf.py`), яъне `return None`-и пешфарз ҳар action-и
#: навро бе ягон санҷиш мекушод.
_PERMISSION_DENY_ALL = "construction.__unmapped_action__"


def _wants_archived(request: Any) -> bool:
    # Ҳангоми сохтани схемаи OpenAPI дархост вуҷуд надорад — бе ин муҳофизат
    # генератсияи схема бо `AttributeError` меафтад.
    if request is None:
        return False
    return str(request.query_params.get("include_archived", "")).lower() in _TRUTHY


def _company_project(request: Any, project_id: Any) -> Project:
    """Лоиҳаро дар доираи ширкат ВА доираи ТАЪИНОТИ корбар меёбад.

    Лоиҳаи ширкати бегона ҳамон хаторо мегирад, ки лоиҳаи набуда — ҷавоб
    мавҷудияти ресурси tenant-и дигарро ошкор намекунад.

    *** ЧАРО ИН ҶО ``authz`` ЛОЗИМ АСТ ***

    Лоиҳа аз ПАРАМЕТРИ роҳ/бадан меояд, на аз ``get_queryset`` — филтри
    ``ProjectScopedViewSetMixin`` ба ин се даъват ҲЕҶ ГОҲ намерасад. Бе ин
    сатр муҳандиси як лоиҳа ``POST /construction/templates/<id>/apply/`` бо
    ``project=<лоиҳаи бегона>`` дарахти WBS-и он лоиҳаро месохт.

    Ҷавоб маҳз ҳамон 404-и «лоиҳа нест» аст, на 403: 403 тасдиқ мекард, ки
    лоиҳаи бо ин ID вуҷуд дорад (қарордоди 06-api/errors.md §14).
    """
    project = Project.objects.for_company(request.company).filter(pk=project_id).first()
    if project is None:
        raise err.ConstructionProjectNotFound()
    if not authz.project_in_scope(getattr(request, "membership", None), project.pk):
        raise err.ConstructionProjectNotFound()
    return project


class ConstructionProjectWbsViewSet(TenantScopedViewSetMixin, viewsets.GenericViewSet):
    """Дарахти WBS дар доираи як лоиҳа: рӯйхат, сохтан ва тартиб.

    Номҳои action (`list`/`create`/`reorder`) қарордоди `urls.py` мебошанд —
    ниг. шарҳи модул.
    """

    queryset = Project.objects.all()
    serializer_class = WbsNodeSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    # Backend-ҳои филтр барои `Project` танзим шудаанд, вале ин ҷо `queryset`-и
    # гиреҳҳо бармегардад — истифодаи онҳо тартиби дарахтро вайрон мекард.
    filter_backends: list = []
    http_method_names = ["get", "post", "head", "options"]

    def get_required_permission(self, request) -> str:
        action_name = getattr(self, "action", None)
        mapped = _PROJECT_WBS_PERMISSIONS.get(action_name or "")
        if mapped:
            return mapped
        # `action is None` танҳо барои OPTIONS рух медиҳад (дар `action_map`
        # калиди `options` нест) — он хониши метадода аст ва ҳамон иҷозати
        # хонишро мегирад. Ҳар чизи дигар БАСТА мемонад.
        if action_name is None and request.method in SAFE_METHODS:
            return "construction.view"
        return _PERMISSION_DENY_ALL

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return WbsNodeCreateSerializer
        if self.action == "reorder":
            return WbsReorderSerializer
        return WbsNodeSerializer

    def _project(self) -> Project:
        """Лоиҳаи URL дар доираи ширкат.

        Калид `project_id` аст (роҳи собити `projects/<uuid:project_id>/wbs/`);
        `pk` ҳамчун захира мемонад, то васли router-ӣ низ кор кунад.
        """
        raw = self.kwargs.get("project_id", self.kwargs.get("pk"))
        return _company_project(self.request, raw)

    @extend_schema(
        tags=["construction-wbs"],
        responses=WbsNodeSerializer(many=True),
    )
    def list(self, request, *args, **kwargs):
        project = self._project()
        queryset = services_wbs.project_nodes(project)
        if not _wants_archived(request):
            queryset = queryset.filter(archived_at__isnull=True).exclude(
                status=WorkBreakdownNode.Status.ARCHIVED
            )
        parent = request.query_params.get("parent")
        if parent == "null":
            queryset = queryset.filter(parent__isnull=True)
        elif parent:
            queryset = queryset.filter(parent_id=parent)
        page = self.paginate_queryset(queryset)
        if page is not None:
            return self.get_paginated_response(WbsNodeSerializer(page, many=True).data)
        return Response(WbsNodeSerializer(queryset, many=True).data)

    @extend_schema(
        tags=["construction-wbs"],
        request=WbsNodeCreateSerializer,
        responses=WbsNodeSerializer,
    )
    def create(self, request, *args, **kwargs):
        project = self._project()
        write = WbsNodeCreateSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        node = services_wbs.create_node(
            project,
            actor=request.user,
            request=request,
            **{
                key: value
                for key, value in write.validated_data.items()
                if not (key == "weight" and value is None)
            },
        )
        return Response(WbsNodeSerializer(node).data, status=201)

    @extend_schema(
        tags=["construction-wbs"],
        request=WbsReorderSerializer,
        responses=WbsNodeSerializer(many=True),
    )
    def reorder(self, request, *args, **kwargs):
        project = self._project()
        write = WbsReorderSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        parent_id = write.validated_data["parent"]
        parent = None
        if parent_id is not None:
            parent = (
                WorkBreakdownNode.objects.for_company(request.company)
                .filter(pk=parent_id, project_id=project.id)
                .first()
            )
            if parent is None:
                raise err.WbsNodeNotFound()
        ordered = services_wbs.reorder(
            parent,
            list(write.validated_data["ordered_ids"]),
            project=project,
            actor=request.user,
            request=request,
        )
        return Response(WbsNodeSerializer(ordered, many=True).data)


class WbsNodeViewSet(
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Амалҳои сатҳи гиреҳ: хондан, PATCH, кӯчонидан, ҳолат ва бойгонӣ."""

    #: Гиреҳи WBS = НАҚШАИ КОРҲО. Он мустақиман ба лоиҳа мебандад, бинобар ин
    #: роҳ бевосита ``project_id`` аст.
    project_scope_field = "project_id"
    queryset = WorkBreakdownNode.objects.select_related(
        "project", "parent", "stage", "responsible_user"
    ).all()
    serializer_class = WbsNodeSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": "construction.view",
        "retrieve": "construction.view",
        "partial_update": "construction.plan",
        "move": "construction.plan",
        "change_status": "construction.plan",
        "archive": "construction.archive",
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_fields = ["project", "parent", "status", "node_type", "stage"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "sort_order", "depth", "created_at"]
    ordering = ["path", "sort_order", "code"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "partial_update":
            return WbsNodeUpdateSerializer
        if self.action == "move":
            return WbsMoveSerializer
        if self.action == "change_status":
            return WbsStatusSerializer
        if self.action == "archive":
            return WbsArchiveSerializer
        return WbsNodeSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == "list" and not _wants_archived(getattr(self, "request", None)):
            queryset = queryset.filter(archived_at__isnull=True).exclude(
                status=WorkBreakdownNode.Status.ARCHIVED
            )
        return queryset

    @extend_schema(
        tags=["construction-wbs"], request=WbsNodeUpdateSerializer, responses=WbsNodeSerializer
    )
    def partial_update(self, request, *args, **kwargs):
        node = self.get_object()
        # `partial=True` дода НАМЕшавад: он `expected_version`-ро низ ихтиёрӣ
        # мекард ва қулфи optimistic-ро хомӯшона мекушт. Ҳамаи майдонҳои дигар
        # аллакай `required=False` мебошанд.
        write = WbsNodeUpdateSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        payload = dict(write.validated_data)
        expected = payload.pop("expected_version")
        updated = services_wbs.update_node(
            node,
            expected_version=expected,
            actor=request.user,
            request=request,
            **payload,
        )
        return Response(WbsNodeSerializer(updated).data)

    @extend_schema(
        tags=["construction-wbs"], request=WbsMoveSerializer, responses=WbsNodeSerializer
    )
    @action(detail=True, methods=["post"])
    def move(self, request, pk=None):
        node = self.get_object()
        write = WbsMoveSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        moved = services_wbs.move_node(
            node,
            write.validated_data["new_parent"],
            expected_version=write.validated_data["expected_version"],
            actor=request.user,
            reason=write.validated_data["reason"],
            request=request,
        )
        return Response(WbsNodeSerializer(moved).data)

    @extend_schema(
        tags=["construction-wbs"], request=WbsStatusSerializer, responses=WbsNodeSerializer
    )
    @action(detail=True, methods=["post"], url_path="status")
    def change_status(self, request, pk=None):
        node = self.get_object()
        write = WbsStatusSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        updated, _history = services_wbs.change_status(
            node,
            to_status=write.validated_data["to_status"],
            expected_version=write.validated_data["expected_version"],
            actor=request.user,
            reason=write.validated_data["reason"],
            request=request,
        )
        return Response(WbsNodeSerializer(updated).data)

    @extend_schema(
        tags=["construction-wbs"], request=WbsArchiveSerializer, responses=WbsNodeSerializer
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        node = self.get_object()
        write = WbsArchiveSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        archived, _history = services_wbs.archive_node(
            node,
            expected_version=write.validated_data["expected_version"],
            actor=request.user,
            reason=write.validated_data["reason"],
            request=request,
        )
        return Response(WbsNodeSerializer(archived).data)


class ConstructionLocationViewSet(
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Ҷойгиршавии кор — сохтан ҳамеша идемпотент аст."""

    #: Ҷойгиршавӣ (бино/ошёна/хона) сатри лоиҳавист — ``project`` ҳатмист.
    project_scope_field = "project_id"
    queryset = ConstructionLocation.objects.select_related(
        "project", "building", "block", "entrance", "floor", "unit"
    ).all()
    serializer_class = ConstructionLocationSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": "construction.view",
        "retrieve": "construction.view",
        "create": "construction.manage",
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["project", "kind", "building", "floor", "unit"]
    search_fields = ["label"]
    ordering_fields = ["label", "kind", "created_at"]
    ordering = ["kind", "label"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ConstructionLocationWriteSerializer
        return ConstructionLocationSerializer

    @extend_schema(
        tags=["construction-locations"],
        request=ConstructionLocationWriteSerializer,
        responses=ConstructionLocationSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = ConstructionLocationWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        payload = dict(write.validated_data)
        project = _company_project(request, payload.pop("project"))
        kind = payload.pop("kind")
        location, created = services_location.get_or_create_location(
            project,
            kind,
            actor=request.user,
            request=request,
            **payload,
        )
        # Такрори ҳамон дархост 200 медиҳад, на 201: ҳеҷ сатри нав насохта шуд
        # ва клиент бояд фарқи «сохтам» ва «аллакай буд»-ро бидонад.
        return Response(
            ConstructionLocationSerializer(location).data, status=201 if created else 200
        )


class WbsTemplateViewSet(
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Шаблонҳои WBS — хондан ва татбиқ (сохтан/таҳрир дар ин фаза нест)."""

    # *** ЧАРО ИН ҶО ДОИРАИ ЛОИҲА НЕСТ ***
    # ``WbsTemplate`` майдони ``project`` НАДОРАД: шаблон маҳз барои он
    # сохта мешавад, ки ба ҲАР лоиҳаи нав татбиқ шавад (методологияи
    # ширкат, на маълумоти объект). Маҳдуд кардани он мудири лоиҳаро аз
    # эҷоди дарахти WBS маҳрум мекард. Дарвозаи хатарнок ТАТБИҚи шаблон
    # аст — он лоиҳаро аз бадан мегирад ва тавассути ``_company_project``
    # доира мегирад (ниг. ``apply``).
    queryset = WbsTemplate.objects.all()
    serializer_class = WbsTemplateSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": "construction.view",
        "retrieve": "construction.view",
        "apply": "construction.template_manage",
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["scope", "is_active", "is_system"]
    search_fields = ["code", "name"]
    ordering_fields = ["name", "code", "version", "created_at"]
    ordering = ["name"]

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .annotate(node_count=Count("nodes", filter=Q(nodes__deleted_at__isnull=True)))
        )

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "retrieve":
            return WbsTemplateDetailSerializer
        if self.action == "apply":
            return WbsTemplateApplySerializer
        return WbsTemplateSerializer

    @extend_schema(
        tags=["construction-templates"],
        request=WbsTemplateApplySerializer,
        responses=WbsTemplateApplyResultSerializer,
    )
    @action(detail=True, methods=["post"])
    def apply(self, request, pk=None):
        template = self.get_object()
        write = WbsTemplateApplySerializer(data=request.data)
        write.is_valid(raise_exception=True)
        payload = dict(write.validated_data)
        project = _company_project(request, payload.pop("project"))
        result = services_wbs.apply_template(
            template,
            project,
            dry_run=payload["dry_run"],
            parent=payload["parent"],
            stage=payload["stage"],
            idempotency_key=payload["idempotency_key"],
            actor=request.user,
            request=request,
        )
        return Response(WbsTemplateApplyResultSerializer(result).data)
