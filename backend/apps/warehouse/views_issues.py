"""API-и додан/истеъмол/баргардонӣ/партов (Phase 6.7, Agent G).

Қоидаҳои иҷозат (интихобҳо ҳуҷҷатӣ):

- дидан — `warehouse.view`;
- сохтан/пешниҳод/додан/бастан — `warehouse.issue`;
- ТАСДИҚ (issue, consumption, return) — `warehouse.manage`, на
  `construction.approve`: тасдиқ ин ҷо қарори ИДОРАИ АНБОР аст (захира
  медиҳем ё не), на қабули ҳаҷми кор; ролҳои роҳбарии Phase 6
  (`director`, `warehouse_manager`) маҳз `warehouse.manage` доранд, дар
  ҳоле ки `construction.approve` дар прорабҳо ҳам ҳаст — ба онҳо ҳуқуқи
  худтасдиқи гирифтани мавод додан сӯрохи назорат мебуд;
- қабули баргардонӣ — `warehouse.receive` (мол ба анбор МЕДАРОЯД);
- партов — `warehouse.adjust`: ҳамон дараҷаи хатари ислоҳи захира.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework import status as http_status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_issues
from .models_issues import MaterialConsumption, MaterialIssue, MaterialReturn, MaterialWaste
from .serializers_issues import (
    MaterialConsumptionCreateSerializer,
    MaterialConsumptionSerializer,
    MaterialIssueCreateSerializer,
    MaterialIssueSerializer,
    MaterialReturnCreateSerializer,
    MaterialReturnSerializer,
    MaterialWasteCreateSerializer,
    MaterialWasteSerializer,
)
from .serializers_stock import MovementActionSerializer

VIEW_PERMISSION = "warehouse.view"
MANAGE_PERMISSION = "warehouse.manage"
RECEIVE_PERMISSION = "warehouse.receive"
ISSUE_PERMISSION = "warehouse.issue"
ADJUST_PERMISSION = "warehouse.adjust"

#: Коди «ҳеҷ кас надорад» — action-и фаромӯшшуда пӯшида мемонад.
_PERMISSION_DENY_ALL = "warehouse.__unmapped_action__"


class _IssueDocViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Асоси умумӣ: GET + амалҳои POST, бе PATCH/DELETE — флоу танҳо амалҳост.

    Доираи ЛОИҲА ин ҷо мешинад, вале ``project_scope_field`` ҚАСДАН пешфарз
    надорад: роҳи лоиҳа дар ҳар чор ҳуҷҷат дигар аст (додан ва истеъмол
    майдони худро доранд, баргардонӣ аз рӯи ҳуҷҷати додан меравад). Ҳар
    зерсинф онро ошкоро эълон мекунад — вагарна ``ImproperlyConfigured``.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WAREHOUSE
    http_method_names = ["get", "post", "head", "options"]

    def _versioned(self, request, service_func, action_name: str):
        payload = MovementActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        instance = self.get_object()
        result = service_func(
            instance,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
        )
        self._record(action_name, result, severity="notice")
        return Response(self._render(result))


class MaterialIssueViewSet(_IssueDocViewSet):
    #: Додан ҳамеша лоиҳа дорад (FK ҳатмист) — доираи мустақим.
    project_scope_field = "project_id"

    queryset = (
        MaterialIssue.objects.select_related("warehouse", "project", "movement")
        .prefetch_related("lines")
        .all()
    )
    serializer_class = MaterialIssueSerializer
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": ISSUE_PERMISSION,
        "submit": ISSUE_PERMISSION,
        "approve": MANAGE_PERMISSION,
        "issue": ISSUE_PERMISSION,
        "close": ISSUE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    filterset_fields = ["warehouse", "project", "task", "status"]
    ordering_fields = ["created_at", "number"]
    ordering = ["-created_at"]
    audit_entity = services_issues.AUDIT_ENTITY_ISSUE
    detail_serializer_class = MaterialIssueSerializer

    @extend_schema(
        tags=["warehouse-issues"],
        request=MaterialIssueCreateSerializer,
        responses=MaterialIssueSerializer,
    )
    @idempotent("material_issue_create", required=False)
    def create(self, request, *args, **kwargs):
        write = MaterialIssueCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        issue = services_issues.create_issue(
            request.company,
            actor=request.user,
            warehouse=data["warehouse"],
            project=data["project"],
            lines=data["lines"],
            task=data.get("task"),
            wbs_node=data.get("wbs_node"),
            reservation=data.get("reservation"),
        )
        self._record("created", issue, severity="notice")
        return Response(self._render(issue), status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialIssueSerializer,
    )
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        return self._versioned(request, services_issues.submit_issue, "requested")

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialIssueSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._versioned(request, services_issues.approve_issue, "approved")

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialIssueSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("material_issue_issue", required=False)
    def issue(self, request, pk=None):
        return self._versioned(request, services_issues.issue_materials, "issued")

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialIssueSerializer,
    )
    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        return self._versioned(request, services_issues.close_issue, "closed")


class MaterialConsumptionViewSet(_IssueDocViewSet):
    #: Истеъмол низ майдони ҳатмии лоиҳа дорад.
    project_scope_field = "project_id"

    queryset = (
        MaterialConsumption.objects.select_related("issue", "project").prefetch_related("lines")
    ).all()
    serializer_class = MaterialConsumptionSerializer
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": ISSUE_PERMISSION,
        "submit": ISSUE_PERMISSION,
        "approve": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    filterset_fields = ["issue", "project", "status"]
    ordering_fields = ["created_at", "consumed_at"]
    ordering = ["-created_at"]
    audit_entity = services_issues.AUDIT_ENTITY_CONSUMPTION
    detail_serializer_class = MaterialConsumptionSerializer

    @extend_schema(
        tags=["warehouse-issues"],
        request=MaterialConsumptionCreateSerializer,
        responses=MaterialConsumptionSerializer,
    )
    @idempotent("material_consumption_create", required=False)
    def create(self, request, *args, **kwargs):
        write = MaterialConsumptionCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        consumption = services_issues.create_consumption(
            data["issue"],
            actor=request.user,
            lines=data["lines"],
            task=data.get("task"),
            consumed_at=data.get("consumed_at"),
        )
        self._record("created", consumption, severity="notice")
        return Response(self._render(consumption), status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialConsumptionSerializer,
    )
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        return self._versioned(request, services_issues.submit_consumption, "submitted")

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialConsumptionSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._versioned(request, services_issues.approve_consumption, "approved")


class MaterialReturnViewSet(_IssueDocViewSet):
    #: Баргардонӣ майдони лоиҳа надорад — вай ҳамеша ба ҳуҷҷати ДОДАН
    #: баста аст ва лоиҳаро аз ҳамон ҷо мегирад.
    project_scope_field = "issue__project_id"

    queryset = (
        MaterialReturn.objects.select_related("issue", "warehouse", "movement")
        .prefetch_related("lines")
        .all()
    )
    serializer_class = MaterialReturnSerializer
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": ISSUE_PERMISSION,
        "approve": MANAGE_PERMISSION,
        "receive": RECEIVE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    filterset_fields = ["issue", "warehouse", "status", "condition"]
    ordering_fields = ["created_at"]
    ordering = ["-created_at"]
    audit_entity = services_issues.AUDIT_ENTITY_RETURN
    detail_serializer_class = MaterialReturnSerializer

    @extend_schema(
        tags=["warehouse-issues"],
        request=MaterialReturnCreateSerializer,
        responses=MaterialReturnSerializer,
    )
    @idempotent("material_return_create", required=False)
    def create(self, request, *args, **kwargs):
        write = MaterialReturnCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        material_return = services_issues.create_material_return(
            data["issue"],
            actor=request.user,
            warehouse=data["warehouse"],
            lines=data["lines"],
            condition=data["condition"],
        )
        self._record("created", material_return, severity="notice")
        return Response(self._render(material_return), status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialReturnSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._versioned(request, services_issues.approve_material_return, "approved")

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialReturnSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("material_return_receive", required=False)
    def receive(self, request, pk=None):
        return self._versioned(request, services_issues.receive_material_return, "received")


class MaterialWasteViewSet(_IssueDocViewSet):
    #: Партов метавонад БЕ лоиҳа бошад (талафоти анбори марказӣ) — чунин
    #: сатр умумиширкатӣ мемонад.
    project_scope_field = "project_id"
    project_scope_nullable = True

    queryset = MaterialWaste.objects.select_related("warehouse", "material", "movement").all()
    serializer_class = MaterialWasteSerializer
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": ADJUST_PERMISSION,
        "approve": ADJUST_PERMISSION,
        "post_waste": ADJUST_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    filterset_fields = ["warehouse", "material", "project", "status"]
    ordering_fields = ["created_at"]
    ordering = ["-created_at"]
    audit_entity = services_issues.AUDIT_ENTITY_WASTE
    detail_serializer_class = MaterialWasteSerializer

    @extend_schema(
        tags=["warehouse-issues"],
        request=MaterialWasteCreateSerializer,
        responses=MaterialWasteSerializer,
    )
    @idempotent("material_waste_create", required=False)
    def create(self, request, *args, **kwargs):
        write = MaterialWasteCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        waste = services_issues.create_waste(
            request.company,
            actor=request.user,
            warehouse=data["warehouse"],
            material=data["material"],
            quantity=data["quantity"],
            reason=data["reason"],
            project=data.get("project"),
        )
        self._record("created", waste, severity="notice")
        return Response(self._render(waste), status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialWasteSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._versioned(request, services_issues.approve_waste, "approved")

    @extend_schema(
        tags=["warehouse-issues"],
        request=MovementActionSerializer,
        responses=MaterialWasteSerializer,
    )
    @action(detail=True, methods=["post"], url_path="post")
    @idempotent("material_waste_post", required=False)
    def post_waste(self, request, pk=None):
        return self._versioned(request, services_issues.post_waste, "posted")
