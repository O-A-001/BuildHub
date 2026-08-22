"""API-и хароҷоти воқеӣ, тақсим ва интиқол (Phase 7.6).

Ҳамон се қоидаи ҳатмии viewset-ҳои молия (ниг. ``views_contract``):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад**, ва
   ``default`` ба коди «ҳеҷ кас надорад» баста аст — ``HasPermission`` қимати
   холиро ҳамчун ИҶОЗАТ мешуморад, бинобар ин action-и нави фаромӯшшуда бе ин
   пешфарз кушода мемонад.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update``**.
3. **View лоғар аст** — ҳар қоида як даъвати ``services_cost``.

*** ЧАРО ТАСДИҚИ ИНТИҚОЛ ``approve_budget`` МЕХОҲАД, НА ``manage_cost`` ***

Интиқоли хароҷот воситаи қонунии ислоҳи коди нодуруст аст, вале ҳамчунин роҳи
осонтарини пинҳон кардани аз буҷет гузаштани як код: хароҷот аз коди пуршуда
ба коди озод мекӯчад ва ҳеҷ ҳадде вайрон намешавад. Агар он бо ``manage_cost``
мегузашт, ҳамон корманде, ки хароҷотро сабт мекунад, метавонист онро худаш ба
ҷои дигар барад — ҳамон дарси ``revise``-и 7.4 ва ``amend_order``-и Phase 6.
Барои ҳамин тасдиқ ба ваколати БУҶЕТ баста аст.

*** ЧАРО ``post``/``reverse`` ACTION-АНД, НА PATCH-и ``status`` ***

Гузариш ба ledger ва сторно ҳар кадом қоидаҳои худро доранд (давраи молиявӣ,
ҳисоби дукарата, сабаби ҳатмӣ). ``PATCH {"status": "posted"}`` онҳоро ба як
майдони оддӣ мубаддал мекард ва фаромӯш кардани яке аз санҷишҳо ногузир мешуд.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.permissions.services import authz
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_cost
from .filters_scope import SCOPED_FILTER_BACKENDS
from .models_cost import CostAllocation, CostTransfer, ProjectCostTransaction
from .serializers_cost import (
    CostAllocateSerializer,
    CostAllocationCreateSerializer,
    CostAllocationSerializer,
    CostAllocationUpdateSerializer,
    CostReverseSerializer,
    CostTransferCreateSerializer,
    CostTransferSerializer,
    CostVersionSerializer,
    ProjectCostTransactionCreateSerializer,
    ProjectCostTransactionSerializer,
    ProjectCostTransactionUpdateSerializer,
)

VIEW_PERMISSION = "finance.view"
MANAGE_PERMISSION = "finance.manage_cost"
#: Тасдиқи интиқол — ниг. шарҳи модул.
APPROVE_PERMISSION = "finance.approve_budget"

#: Коди «ҳеҷ кас надорад» — ниг. шарҳи модул.
_PERMISSION_DENY_ALL = "finance.__unmapped_action__"

_COST_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_PERMISSION,
    "update": MANAGE_PERMISSION,
    "partial_update": MANAGE_PERMISSION,
    "destroy": MANAGE_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}


class ProjectCostTransactionViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Ledger-и хароҷот: CRUD-и ``pending`` + ``post``/``reverse``/``allocations``."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    queryset = (
        ProjectCostTransaction.objects.select_related(
            "project", "cost_code", "category", "wbs_node", "building", "reversed_by"
        )
        .prefetch_related("allocations")
        .all()
    )
    serializer_class = ProjectCostTransactionSerializer
    detail_serializer_class = ProjectCostTransactionSerializer
    audit_entity = services_cost.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = [
        "project",
        "cost_code",
        "category",
        "basis",
        "source_type",
        "status",
        "currency",
        "wbs_node",
        "building",
    ]
    search_fields = ["description"]
    ordering_fields = ["transaction_date", "amount", "status", "basis", "created_at"]
    ordering = ["-transaction_date", "-created_at"]
    required_permissions = {
        **_COST_CRUD_PERMISSIONS,
        "post_to_ledger": MANAGE_PERMISSION,
        "reverse": MANAGE_PERMISSION,
        "allocations": MANAGE_PERMISSION,
        "summary": VIEW_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ProjectCostTransactionCreateSerializer
        if self.action in {"update", "partial_update"}:
            return ProjectCostTransactionUpdateSerializer
        if self.action == "reverse":
            return CostReverseSerializer
        if self.action == "allocations":
            return CostAllocateSerializer
        if self.action == "post_to_ledger":
            return CostVersionSerializer
        return ProjectCostTransactionSerializer

    @extend_schema(
        tags=["finance-costs"],
        request=ProjectCostTransactionCreateSerializer,
        responses=ProjectCostTransactionSerializer,
    )
    @idempotent("finance_cost_transaction_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        txn = services_cost.create_transaction(
            request.company,
            actor=request.user,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        rendered = json_safe(self._render(txn))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-costs"],
        request=ProjectCostTransactionUpdateSerializer,
        responses=ProjectCostTransactionSerializer,
    )
    def update(self, request, *args, **kwargs):
        """PATCH — ТАНҲО дар ``pending``; сатри ledger сторно мехоҳад."""
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        txn = self.get_object()
        updated = services_cost.update_transaction(
            txn,
            expected_version=expected,
            actor=request.user,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        return Response(json_safe(self._render(updated)))

    @extend_schema(tags=["finance-costs"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        """Ҳазфи нарм — танҳо сатри ``pending``.

        Сатри ledger ҳазф намешавад ҳатто нарм: ҳисоботи додашуда бояд ҳамеша
        аз нав сохта шавад. Барои он ``reverse`` ҳаст.
        """
        expected = self.get_expected_version()
        with transaction.atomic():
            txn = self.locked_instance(expected_version=expected)
            if txn.status != ProjectCostTransaction.Status.PENDING:
                raise err.ImmutableRecord(
                    "Сабти постшуда ҳазф намешавад — сторно лозим.",
                    details={
                        "transaction_id": str(txn.pk),
                        "status": txn.status,
                        "reason": "cost_transaction_immutable",
                    },
                )
            txn.soft_delete(by=request.user)
            self._record("deleted", txn, severity="notice")
        return Response(status=204)

    @extend_schema(
        tags=["finance-costs"],
        request=CostVersionSerializer,
        responses=ProjectCostTransactionSerializer,
    )
    @action(detail=True, methods=["post"], url_path="post")
    @idempotent("finance_cost_transaction_post", required=False)
    def post_to_ledger(self, request, pk=None):
        """``pending`` -> ``posted``: сатр ба ledger медарояд.

        【ЧАРО МЕТОД ``post`` НОМ НАДОРАД】 ``APIView.dispatch`` handler-ро бо
        ``getattr(self, request.method.lower())`` меёбад. Методи синфии
        ``post`` дар роҳи detail (``/{pk}/``) ҳамчун handler-и POST гирифта
        мешуд — action-и нодуруст бо ``self.action = None``. ``url_path``
        роҳро ҳамон ``…/{pk}/post/`` нигоҳ медорад.
        """
        payload = CostVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        txn = self.get_object()  # tenant scope: cross-tenant -> 404
        posted = services_cost.post_transaction(
            txn,
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(json_safe(self._render(posted)))

    @extend_schema(
        tags=["finance-costs"],
        request=CostReverseSerializer,
        responses=ProjectCostTransactionSerializer,
    )
    @action(detail=True, methods=["post"])
    def reverse(self, request, pk=None):
        """Сторно — сатри НАВи баръакс; аслӣ даст намехӯрад (танҳо ``reversed``)."""
        payload = CostReverseSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        txn = self.get_object()
        reversal = services_cost.reverse_transaction(
            txn,
            reason=payload.validated_data["reason"],
            reversal_date=payload.validated_data.get("reversal_date"),
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(
            json_safe(
                {
                    "reversal": self._render(reversal),
                    "transaction": self._render(
                        services_cost.load_transaction(request.company, txn.pk)
                    ),
                }
            ),
            status=201,
        )

    @extend_schema(
        tags=["finance-costs"],
        request=CostAllocateSerializer,
        responses=ProjectCostTransactionSerializer,
    )
    @action(detail=True, methods=["post"])
    def allocations(self, request, pk=None):
        """Тақсими яквақтаи чанд сатр дар ЯК транзаксия.

        ТАНҲО POST аст: хондан аллакай ду роҳи худро дорад — майдони
        ``allocations``-и худи транзаксия ва ``/cost-allocations/?transaction=``.
        Роҳи сеюми хониш маънои он мебуд, ки як action ду ваколати гуногун
        (``view`` ва ``manage_cost``) талаб кунад, ва калиди ягонаи
        ``required_permissions`` маҷбур мешуд сусттаринашро гирад.
        """
        txn = self.get_object()
        payload = CostAllocateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        services_cost.allocate(
            txn,
            [dict(row) for row in payload.validated_data["allocations"]],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        fresh = services_cost.load_transaction(request.company, txn.pk)
        return Response(json_safe(self._render(fresh)), status=201)

    @extend_schema(tags=["finance-costs"], responses=None)
    @action(detail=False, methods=["get"])
    def summary(self, request):
        """Чор ченаки ҶУДОи лоиҳа — ``?project=<uuid>`` ҳатмист.

        Ҳеҷ калиди «ҷамъи умумӣ» надорад: ниг.
        ``services_cost.project_cost_summary``.
        """
        project_id = request.query_params.get("project")
        if not project_id:
            raise err.ValidationError("Параметри project ҳатмист.", details={"field": "project"})
        project = Project.objects.for_company(request.company).filter(pk=project_id).first()
        if project is None:
            raise err.FinanceWrongTenant()
        # ``detail=False`` аст ва бинобар ин ``get_queryset`` ба он ҲЕҶ
        # даст намерасонад: лоиҳа рост аз параметр меояд. Бе ин санҷиш
        # ҳамон холигоҳе мемонд, ки дар analytics буд — рақамҳои лоиҳаи
        # бегона бо ЯК параметр.
        if not authz.project_in_scope(getattr(request, "membership", None), project.pk):
            raise err.FinanceWrongTenant()
        return Response(json_safe(services_cost.project_cost_summary(project)))


class CostAllocationViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Реестри тақсимҳо: mutation танҳо то пости транзаксия (гейт дар service)."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "transaction__project_id"
    queryset = CostAllocation.objects.select_related(
        "transaction", "cost_code", "wbs_node", "building", "task"
    ).all()
    serializer_class = CostAllocationSerializer
    detail_serializer_class = CostAllocationSerializer
    audit_entity = services_cost.ALLOCATION_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = _COST_CRUD_PERMISSIONS
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["transaction", "cost_code", "wbs_node", "building", "task"]
    ordering_fields = ["amount", "created_at"]
    ordering = ["created_at"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return CostAllocationCreateSerializer
        if self.action in {"update", "partial_update"}:
            return CostAllocationUpdateSerializer
        return CostAllocationSerializer

    @extend_schema(
        tags=["finance-costs"],
        request=CostAllocationCreateSerializer,
        responses=CostAllocationSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        txn = services_cost.load_transaction(request.company, data.pop("transaction"))
        created = services_cost.allocate(
            txn,
            [data],
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        rendered = json_safe(self._render(created[0]))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-costs"],
        request=CostAllocationUpdateSerializer,
        responses=CostAllocationSerializer,
    )
    def update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        allocation = self.get_object()
        updated = services_cost.update_allocation(
            allocation,
            expected_version=expected,
            actor=request.user,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        return Response(json_safe(self._render(updated)))

    @extend_schema(tags=["finance-costs"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        allocation = self.get_object()
        services_cost.remove_allocation(
            allocation,
            expected_version=expected,
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(status=204)


class CostTransferViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Интиқоли хароҷот: сохтан + ``approve`` + ``apply``.

    PATCH/DELETE НЕСТ: ҳуҷҷати интиқол сабти сабабнок аст ва пас аз тасдиқ ду
    сатри ledger месозад. Таҳрири он маънои иваз кардани сабабе мебуд, ки
    тасдиқкунанда дида буд. Интиқоли нодуруст бо интиқоли БАРЪАКС ислоҳ
    мешавад — ҳамон мантиқи сторно.
    """

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    queryset = CostTransfer.objects.select_related(
        "project",
        "from_cost_code",
        "to_cost_code",
        "from_wbs",
        "to_wbs",
        "approved_by",
        "from_transaction",
        "to_transaction",
    ).all()
    serializer_class = CostTransferSerializer
    detail_serializer_class = CostTransferSerializer
    audit_entity = services_cost.TRANSFER_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "head", "options"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_PERMISSION,
        # Тасдиқ ваколати БУҶЕТ аст — ниг. шарҳи модул.
        "approve": APPROVE_PERMISSION,
        "apply": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["project", "status", "from_cost_code", "to_cost_code", "currency"]
    search_fields = ["reason"]
    ordering_fields = ["transfer_date", "amount", "status", "created_at"]
    ordering = ["-transfer_date", "-created_at"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return CostTransferCreateSerializer
        if self.action in {"approve", "apply"}:
            return CostVersionSerializer
        return CostTransferSerializer

    @extend_schema(
        tags=["finance-costs"],
        request=CostTransferCreateSerializer,
        responses=CostTransferSerializer,
    )
    @idempotent("finance_cost_transfer_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        transfer = services_cost.create_transfer(
            request.company,
            actor=request.user,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        rendered = json_safe(self._render(transfer))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-costs"], request=CostVersionSerializer, responses=CostTransferSerializer
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        payload = CostVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        transfer = self.get_object()
        approved = services_cost.approve_transfer(
            transfer,
            expected_version=payload.validated_data["expected_version"],
            membership=request.membership,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(json_safe(self._render(approved)))

    @extend_schema(
        tags=["finance-costs"], request=CostVersionSerializer, responses=CostTransferSerializer
    )
    @action(detail=True, methods=["post"])
    @idempotent("finance_cost_transfer_apply", required=False)
    def apply(self, request, pk=None):
        """Ду сатри НАВи ledger месозад; сатри аслӣ ҳеҷ гоҳ даст намехӯрад."""
        payload = CostVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        transfer = self.get_object()
        applied = services_cost.apply_transfer(
            transfer,
            expected_version=payload.validated_data["expected_version"],
            membership=request.membership,
            request=request,
        )
        return Response(json_safe(self._render(applied)))
