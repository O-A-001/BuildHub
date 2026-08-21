"""API-и шартномаи лоиҳа ва ledger-и ӯҳдадорӣ (Phase 7.4).

Ҳамон се қоидаи ҳатмии viewset-ҳои лоиҳа (ниг. ``views_foundation``):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад**, ва
   ``default`` ба коди «ҳеҷ кас надорад» баста аст — ``HasPermission`` қимати
   холиро ҳамчун ИҶОЗАТ мешуморад, бинобар ин action-и нави фаромӯшшуда бе ин
   пешфарз кушода мемонд.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update``**.
3. **View лоғар аст** — ҳар қоида як даъвати ``services_contract``/
   ``services_commitment``.

*** ЧАРО ``revise`` ИҶОЗАТИ ТАСДИҚРО МЕХОҲАД, НА ``manage`` ***

Revision маблағи ӯҳдадории аллакай тасдиқшударо иваз мекунад — яъне маҳз
ҳамон чизеро, ки тасдиқкунанда имзо карда буд. Агар он бо ``manage_contract``
мегузашт, ҳар корманди амалиётӣ метавонист шартномаи 100 000-ро баъди тасдиқ
то 900 000 «ислоҳ» кунад ва ҳадди сиёсати тасдиқро давр занад — ҳамон дарси
``amend_order``-и Phase 6.

*** ЧАРО ``CommitmentViewSet`` ТАНҲО ХОНДАН + ``release`` ***

Сатри ledger аз ҳуҷҷати манбаъ (PO/шартнома) таваллуд мешавад. POST/PATCH-и
мустақим маънои он мебуд, ки ӯҳдадорӣ бе ҳуҷҷат пайдо шавад ва ҳисоби
«ваъда/факт» аз ҳуҷҷатҳо ҷудо шавад. ``release`` истиснои қасдан аст: бастани
ӯҳдадории кушода амалиёти дастии қонунист (ҳуҷҷат аслан иҷро нашуд).
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_commitment, services_contract
from .filters_scope import SCOPED_FILTER_BACKENDS
from .models_contract import (
    Commitment,
    ContractMilestone,
    ContractRevision,
    ProjectContract,
    ProjectContractLine,
)
from .serializers_contract import (
    CommitmentReleaseSerializer,
    CommitmentSerializer,
    ContractMilestoneSerializer,
    ContractMilestoneUpdateSerializer,
    ContractMilestoneWriteSerializer,
    ContractReviseSerializer,
    ContractRevisionCreateSerializer,
    ContractRevisionSerializer,
    ContractTransitionSerializer,
    ProjectContractCreateSerializer,
    ProjectContractLineCreateSerializer,
    ProjectContractLineSerializer,
    ProjectContractLineUpdateSerializer,
    ProjectContractSerializer,
    ProjectContractUpdateSerializer,
)

VIEW_PERMISSION = "finance.view"
MANAGE_PERMISSION = "finance.manage_contract"
APPROVE_PERMISSION = "finance.approve_contract"

#: Коди «ҳеҷ кас надорад» — ниг. шарҳи модул.
_PERMISSION_DENY_ALL = "finance.__unmapped_action__"

_CONTRACT_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_PERMISSION,
    "update": MANAGE_PERMISSION,
    "partial_update": MANAGE_PERMISSION,
    "destroy": MANAGE_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}


class ProjectContractViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Шартномаи лоиҳа: CRUD-и draft + lifecycle + revision."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    queryset = (
        ProjectContract.objects.select_related(
            "project", "counterparty_supplier", "file", "source_supplier_contract"
        )
        .prefetch_related("lines", "retentions")
        .all()
    )
    serializer_class = ProjectContractSerializer
    detail_serializer_class = ProjectContractSerializer
    audit_entity = services_contract.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["status", "project", "contract_type", "counterparty_supplier", "currency"]
    search_fields = ["number", "contract_number", "title", "counterparty_name"]
    ordering_fields = ["number", "start_date", "current_value", "status", "created_at"]
    ordering = ["-start_date", "number"]
    required_permissions = {
        **_CONTRACT_CRUD_PERMISSIONS,
        "submit": MANAGE_PERMISSION,
        # Тасдиқ ва revision ваколати молиявианд — manage кофӣ НЕСТ.
        "approve": APPROVE_PERMISSION,
        "revise": APPROVE_PERMISSION,
        "activate": MANAGE_PERMISSION,
        "suspend": MANAGE_PERMISSION,
        "complete": MANAGE_PERMISSION,
        "terminate": APPROVE_PERMISSION,
        "cancel": MANAGE_PERMISSION,
        "summary": VIEW_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ProjectContractCreateSerializer
        if self.action in {"update", "partial_update"}:
            return ProjectContractUpdateSerializer
        if self.action == "revise":
            return ContractReviseSerializer
        if self.action in {
            "submit",
            "approve",
            "activate",
            "suspend",
            "complete",
            "terminate",
            "cancel",
        }:
            return ContractTransitionSerializer
        return ProjectContractSerializer

    @extend_schema(
        tags=["finance-contracts"],
        request=ProjectContractCreateSerializer,
        responses=ProjectContractSerializer,
    )
    @idempotent("finance_contract_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        lines = [dict(line) for line in data.pop("lines", [])]
        contract = services_contract.create_contract(
            request.company,
            actor=request.user,
            membership=request.membership,
            lines=lines,
            request=request,
            **data,
        )
        rendered = json_safe(self._render(contract))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-contracts"],
        request=ProjectContractUpdateSerializer,
        responses=ProjectContractSerializer,
    )
    def update(self, request, *args, **kwargs):
        """PATCH-и мустақим — ТАНҲО дар ``draft``; вагарна 422 бо ишора ба revision."""
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            contract = self.locked_instance(expected_version=expected)
            services_contract.update_contract(
                contract,
                actor=request.user,
                membership=request.membership,
                request=request,
                **write.validated_data,
            )
        return Response(json_safe(self._render(contract)))

    @extend_schema(tags=["finance-contracts"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        """Ҳазфи нарм — танҳо шартномаи ``draft``; боқимондаро бекор кунед."""
        expected = self.get_expected_version()
        with transaction.atomic():
            contract = self.locked_instance(expected_version=expected)
            services_contract.ensure_contract_editable(contract)
            contract.soft_delete(by=request.user)
            self._record("deleted", contract, severity="notice")
        return Response(status=204)

    # --- lifecycle -----------------------------------------------------------
    def _transition(self, request, service, *, with_reason: bool = True):
        payload = ContractTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            contract = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            kwargs = {"membership": request.membership, "request": request}
            if with_reason:
                kwargs["reason"] = payload.validated_data.get("reason", "")
            service(contract, **kwargs)
        return Response(json_safe(self._render(contract)))

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractTransitionSerializer,
        responses=ProjectContractSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("finance_contract_submit", required=False)
    def submit(self, request, pk=None):
        return self._transition(request, services_contract.submit_contract)

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractTransitionSerializer,
        responses=ProjectContractSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("finance_contract_approve", required=False)
    def approve(self, request, pk=None):
        return self._transition(request, services_contract.approve_contract)

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractTransitionSerializer,
        responses=ProjectContractSerializer,
    )
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        return self._transition(request, services_contract.activate_contract)

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractTransitionSerializer,
        responses=ProjectContractSerializer,
    )
    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        return self._transition(request, services_contract.suspend_contract)

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractTransitionSerializer,
        responses=ProjectContractSerializer,
    )
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        return self._transition(request, services_contract.complete_contract)

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractTransitionSerializer,
        responses=ProjectContractSerializer,
    )
    @action(detail=True, methods=["post"])
    def terminate(self, request, pk=None):
        return self._transition(request, services_contract.terminate_contract)

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractTransitionSerializer,
        responses=ProjectContractSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, services_contract.cancel_contract)

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractReviseSerializer,
        responses=ContractRevisionSerializer,
    )
    @action(detail=True, methods=["post"])
    def revise(self, request, pk=None):
        """ЯГОНА роҳи тағйири маблағи шартномаи тасдиқшуда."""
        payload = ContractReviseSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            contract = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            revision = services_contract.revise_contract(
                contract,
                membership=request.membership,
                reason=payload.validated_data["reason"],
                value_delta=payload.validated_data["value_delta"],
                request=request,
            )
        return Response(
            json_safe(
                {
                    "revision": ContractRevisionSerializer(revision).data,
                    "contract": self._render(contract),
                }
            ),
            status=201,
        )

    @extend_schema(tags=["finance-contracts"], responses=None)
    @action(detail=True, methods=["get"])
    def summary(self, request, pk=None):
        """Ҷамъбасти СЕРВЕР: ҷамъи сатрҳо/марҳилаҳо ва ӯҳдадории кушода."""
        return Response(json_safe(services_contract.contract_summary(self.get_object())))


class ProjectContractLineViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Сатрҳои шартнома: mutation танҳо дар ``draft``; ``amount`` СЕРВЕР-ҳисоб."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "contract__project_id"
    queryset = ProjectContractLine.objects.select_related("contract", "cost_code", "wbs_node").all()
    serializer_class = ProjectContractLineSerializer
    detail_serializer_class = ProjectContractLineSerializer
    audit_entity = services_contract.LINE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = _CONTRACT_CRUD_PERMISSIONS
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["contract", "cost_code", "wbs_node"]
    search_fields = ["description"]
    ordering_fields = ["amount", "created_at"]
    ordering = ["created_at"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ProjectContractLineCreateSerializer
        if self.action in {"update", "partial_update"}:
            return ProjectContractLineUpdateSerializer
        return ProjectContractLineSerializer

    def _contract(self, pk):
        return services_contract.load_contract(self.request.company, pk)

    @extend_schema(
        tags=["finance-contracts"],
        request=ProjectContractLineCreateSerializer,
        responses=ProjectContractLineSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        contract = self._contract(data.pop("contract"))
        with transaction.atomic():
            line = services_contract.add_line(
                contract,
                actor=request.user,
                membership=request.membership,
                request=request,
                **data,
            )
        rendered = json_safe(self._render(line))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-contracts"],
        request=ProjectContractLineUpdateSerializer,
        responses=ProjectContractLineSerializer,
    )
    def update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            line = self.locked_instance(expected_version=expected)
            services_contract.update_line(
                line,
                actor=request.user,
                membership=request.membership,
                request=request,
                **write.validated_data,
            )
        return Response(json_safe(self._render(line)))

    @extend_schema(tags=["finance-contracts"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            line = self.locked_instance(expected_version=expected)
            services_contract.remove_line(
                line, actor=request.user, membership=request.membership, request=request
            )
        return Response(status=204)


class ContractRevisionViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Реестри revision-ҳо: хондан + сохтан.

    PATCH/DELETE НЕСТ: revision сабти ТАҒЙИРНОПАЗИРи таърих аст. Агар онро
    таҳрир кардан мумкин мебуд, «чаро маблағ иваз шуд» пас аз як сол ба
    ҳикояи дилхоҳ табдил меёфт.
    """

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "contract__project_id"
    queryset = ContractRevision.objects.select_related("contract", "approved_by").all()
    serializer_class = ContractRevisionSerializer
    detail_serializer_class = ContractRevisionSerializer
    audit_entity = services_contract.REVISION_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "head", "options"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": APPROVE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["contract", "applied"]
    ordering_fields = ["sequence", "created_at"]
    ordering = ["contract", "sequence"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ContractRevisionCreateSerializer
        return ContractRevisionSerializer

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractRevisionCreateSerializer,
        responses=ContractRevisionSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = write.validated_data
        contract = services_contract.load_contract(request.company, data["contract"])
        with transaction.atomic():
            locked = services_contract.locked_contract(
                contract, expected_version=data["expected_version"]
            )
            revision = services_contract.revise_contract(
                locked,
                membership=request.membership,
                reason=data["reason"],
                value_delta=data["value_delta"],
                request=request,
            )
        rendered = json_safe(ContractRevisionSerializer(revision).data)
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))


class ContractMilestoneViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Ҷадвали марҳилаҳои пардохт; ``status`` аз матритсаи гузариш мегузарад."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "contract__project_id"
    queryset = ContractMilestone.objects.select_related("contract").all()
    serializer_class = ContractMilestoneSerializer
    detail_serializer_class = ContractMilestoneSerializer
    audit_entity = services_contract.MILESTONE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = _CONTRACT_CRUD_PERMISSIONS
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["contract", "status"]
    search_fields = ["name"]
    ordering_fields = ["due_date", "amount", "status", "created_at"]
    ordering = ["due_date", "created_at"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ContractMilestoneWriteSerializer
        if self.action in {"update", "partial_update"}:
            return ContractMilestoneUpdateSerializer
        return ContractMilestoneSerializer

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractMilestoneWriteSerializer,
        responses=ContractMilestoneSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        contract = services_contract.load_contract(request.company, data.pop("contract"))
        with transaction.atomic():
            milestone = services_contract.add_milestone(
                contract,
                actor=request.user,
                membership=request.membership,
                request=request,
                **data,
            )
        rendered = json_safe(self._render(milestone))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-contracts"],
        request=ContractMilestoneUpdateSerializer,
        responses=ContractMilestoneSerializer,
    )
    def update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        reason = data.pop("reason", "")
        with transaction.atomic():
            milestone = self.locked_instance(expected_version=expected)
            services_contract.update_milestone(
                milestone,
                membership=request.membership,
                reason=reason,
                request=request,
                **data,
            )
        return Response(json_safe(self._render(milestone)))

    @extend_schema(tags=["finance-contracts"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            milestone = self.locked_instance(expected_version=expected)
            milestone.soft_delete(by=request.user)
            self._record("deleted", milestone, severity="notice")
        return Response(status=204)


class CommitmentViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Ledger-и ӯҳдадорӣ — хондан + ``release`` (ниг. шарҳи модул)."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    queryset = Commitment.objects.select_related("project", "cost_code").all()
    serializer_class = CommitmentSerializer
    detail_serializer_class = CommitmentSerializer
    audit_entity = services_commitment.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "head", "options"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "release": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["project", "cost_code", "source_type", "status", "currency"]
    ordering_fields = ["committed_at", "current_amount", "status", "created_at"]
    ordering = ["-committed_at", "created_at"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "release":
            return CommitmentReleaseSerializer
        return CommitmentSerializer

    @extend_schema(
        tags=["finance-commitments"],
        request=CommitmentReleaseSerializer,
        responses=CommitmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def release(self, request, pk=None):
        payload = CommitmentReleaseSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        commitment = self.get_object()  # tenant scope: cross-tenant -> 404
        updated = services_commitment.release(
            commitment,
            payload.validated_data["amount"],
            payload.validated_data.get("reason", ""),
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(json_safe(self._render(updated)))
