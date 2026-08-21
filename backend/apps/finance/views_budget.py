"""API-и буҷети лоиҳа (Phase 7.2).

Се қоидаи ҳатмии viewset-ҳои лоиҳа (ниг. ``views_foundation``) + ду қоидаи
хоси ин файл:

- **Ҳар mutation-и сатр сарлавҳаро қулф мекунад.** Сатри буҷет ва ҷамъи
  сарлавҳа як инварианти ягона доранд; агар қулф танҳо ба САТР мебуд, ду
  илова/ҳазфи ҳамзамон ду ``recalc``-и мустақил мекарданд ва ғолиб ҷамъи
  нодурустро менавишт.
- **Ҷамъи клиент рад мешавад, на нодида гирифта.** ``reject_client_totals``
  дар ҳар воридот — ниг. docstring-и ``serializers_budget``.

*** ИҶОЗАТҲО ***

view -> ``finance.view``; таҳрир -> ``finance.manage_budget``; тасдиқ/рад ->
``finance.approve_budget``. Импорт ``manage_budget`` мехоҳад: он сатр
менависад, на тасдиқ мекунад.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe, safe_json
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_budget
from .filters_scope import SCOPED_FILTER_BACKENDS
from .models_budget import BudgetLine, BudgetSnapshot, ProjectBudget
from .serializers_budget import (
    BudgetImportSerializer,
    BudgetLineSerializer,
    BudgetLineUpdateSerializer,
    BudgetLineWriteSerializer,
    BudgetRejectSerializer,
    BudgetSnapshotSerializer,
    BudgetTransitionSerializer,
    ProjectBudgetCreateSerializer,
    ProjectBudgetSerializer,
    ProjectBudgetUpdateSerializer,
)

VIEW_PERMISSION = "finance.view"
MANAGE_BUDGET = "finance.manage_budget"
APPROVE_BUDGET = "finance.approve_budget"

#: Коди «ҳеҷ кас надорад» — action-и нави фаромӯшшуда набояд кушода монад.
_PERMISSION_DENY_ALL = "finance.__unmapped_action__"

_BUDGET_CRUD: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_BUDGET,
    "update": MANAGE_BUDGET,
    "partial_update": MANAGE_BUDGET,
    "destroy": MANAGE_BUDGET,
    "default": _PERMISSION_DENY_ALL,
}


class ProjectBudgetViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Буҷет: CRUD, lifecycle, ревизия, импорт ва snapshot-ҳо."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    queryset = (
        ProjectBudget.objects.select_related("project", "approved_by")
        .prefetch_related("lines")
        .all()
    )
    serializer_class = ProjectBudgetSerializer
    detail_serializer_class = ProjectBudgetSerializer
    audit_entity = services_budget.BUDGET_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["status", "project", "currency", "version"]
    search_fields = ["number", "name"]
    ordering_fields = ["number", "version", "status", "total_budget", "created_at"]
    ordering = ["-created_at"]
    required_permissions = {
        **_BUDGET_CRUD,
        "submit": MANAGE_BUDGET,
        "approve": APPROVE_BUDGET,
        "reject": APPROVE_BUDGET,
        "cancel": APPROVE_BUDGET,
        "create_revision": MANAGE_BUDGET,
        "import_preview": MANAGE_BUDGET,
        "import_commit": MANAGE_BUDGET,
        "snapshot": VIEW_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ProjectBudgetCreateSerializer
        if self.action in {"update", "partial_update"}:
            return ProjectBudgetUpdateSerializer
        if self.action == "reject":
            return BudgetRejectSerializer
        if self.action in {"import_preview", "import_commit"}:
            return BudgetImportSerializer
        if self.action in {"submit", "approve", "cancel", "create_revision"}:
            return BudgetTransitionSerializer
        return ProjectBudgetSerializer

    # --- CRUD ----------------------------------------------------------------
    @extend_schema(
        tags=["finance-budgets"],
        request=ProjectBudgetCreateSerializer,
        responses=ProjectBudgetSerializer,
    )
    @idempotent("finance_budget_create", required=False)
    def create(self, request, *args, **kwargs):
        services_budget.reject_client_totals(request.data)
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        lines = [dict(line) for line in data.pop("lines", [])]
        with transaction.atomic():
            budget = services_budget.create_budget(
                request.company,
                actor=request.user,
                membership=request.membership,
                lines=lines,
                request=request,
                **data,
            )
        rendered = json_safe(self._render(budget))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-budgets"],
        request=ProjectBudgetUpdateSerializer,
        responses=ProjectBudgetSerializer,
    )
    def update(self, request, *args, **kwargs):
        services_budget.reject_client_totals(request.data)
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            budget = self.locked_instance(expected_version=expected)
            services_budget.update_header(
                budget,
                membership=request.membership,
                request=request,
                **dict(write.validated_data),
            )
            data = self._render(budget)
        return Response(data)

    @extend_schema(tags=["finance-budgets"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        """Ҳазфи мулоим — танҳо ``draft``. Тасдиқшуда таърих аст."""
        expected = self.get_expected_version()
        with transaction.atomic():
            budget = self.locked_instance(expected_version=expected)
            if budget.status != ProjectBudget.Status.DRAFT:
                raise err.BudgetAlreadyApproved(
                    "Танҳо буҷети draft ҳазф мешавад — боқимондаро бекор кунед.",
                    details={"budget_id": str(budget.pk), "status": budget.status},
                )
            budget.soft_delete(by=request.user)
            self._record("deleted", budget, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- lifecycle -----------------------------------------------------------
    def _transition(self, request, service, *, serializer_class, with_reason: bool = True):
        payload = serializer_class(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            budget = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            kwargs = {"membership": request.membership, "request": request}
            if with_reason:
                kwargs["reason"] = payload.validated_data.get("reason", "")
            service(budget, **kwargs)
            budget.refresh_from_db()
            data = self._render(budget)
        return Response(data)

    @extend_schema(
        tags=["finance-budgets"],
        request=BudgetTransitionSerializer,
        responses=ProjectBudgetSerializer,
    )
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        return self._transition(
            request,
            services_budget.submit,
            serializer_class=BudgetTransitionSerializer,
            with_reason=False,
        )

    @extend_schema(
        tags=["finance-budgets"],
        request=BudgetTransitionSerializer,
        responses=ProjectBudgetSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._transition(
            request, services_budget.approve, serializer_class=BudgetTransitionSerializer
        )

    @extend_schema(
        tags=["finance-budgets"],
        request=BudgetRejectSerializer,
        responses=ProjectBudgetSerializer,
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._transition(
            request, services_budget.reject, serializer_class=BudgetRejectSerializer
        )

    @extend_schema(
        tags=["finance-budgets"],
        request=BudgetRejectSerializer,
        responses=ProjectBudgetSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(
            request, services_budget.cancel, serializer_class=BudgetRejectSerializer
        )

    @extend_schema(
        tags=["finance-budgets"],
        request=BudgetTransitionSerializer,
        responses=ProjectBudgetSerializer,
    )
    @action(detail=True, methods=["post"], url_path="create-revision")
    def create_revision(self, request, pk=None):
        payload = BudgetTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            budget = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            revision = services_budget.create_revision(
                budget,
                membership=request.membership,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
            data = json_safe(self._render(revision))
        return Response(data, status=201)

    # --- импорт --------------------------------------------------------------
    def _import(self, request, *, commit: bool):
        payload = BudgetImportSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            budget = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            report = services_budget.import_lines(
                budget,
                list(payload.validated_data["rows"]),
                commit=commit,
                actor=request.user,
                membership=request.membership,
                request=request,
            )
        return Response(report, status=201 if commit else 200)

    @extend_schema(
        tags=["finance-budgets"],
        request=BudgetImportSerializer,
        responses=OpenApiResponse(description="Ҳисоботи таҳлил — ҳеҷ сатр навишта намешавад."),
    )
    @action(detail=True, methods=["post"], url_path="import-preview")
    def import_preview(self, request, pk=None):
        return self._import(request, commit=False)

    @extend_schema(
        tags=["finance-budgets"],
        request=BudgetImportSerializer,
        responses=OpenApiResponse(description="Ҳисоботи импорт бо шумораи сатрҳои сохташуда."),
    )
    @action(detail=True, methods=["post"], url_path="import-commit")
    def import_commit(self, request, pk=None):
        return self._import(request, commit=True)

    # --- snapshot ------------------------------------------------------------
    @extend_schema(tags=["finance-budgets"], responses=BudgetSnapshotSerializer(many=True))
    @action(detail=True, methods=["get"])
    def snapshot(self, request, pk=None):
        """Нусхаҳои яхзадаи ин буҷет — навтарин аввал."""
        budget = self.get_object()
        rows = BudgetSnapshot.objects.for_company(request.company).filter(budget=budget)
        return Response(BudgetSnapshotSerializer(rows, many=True).data)


class BudgetLineViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Сатрҳои буҷет — ҳар mutation сарлавҳаро қулф ва ҷамъро аз нав ҳисоб мекунад."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "budget__project_id"
    queryset = BudgetLine.objects.select_related(
        "budget", "cost_code", "category", "building", "wbs_node"
    ).all()
    serializer_class = BudgetLineSerializer
    detail_serializer_class = BudgetLineSerializer
    audit_entity = services_budget.LINE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["budget", "cost_code", "category", "building", "wbs_node", "source"]
    search_fields = ["description"]
    ordering_fields = ["sort_order", "amount", "created_at"]
    ordering = ["sort_order", "created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_BUDGET,
        "update": MANAGE_BUDGET,
        "partial_update": MANAGE_BUDGET,
        "destroy": MANAGE_BUDGET,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return BudgetLineWriteSerializer
        if self.action in {"update", "partial_update"}:
            return BudgetLineUpdateSerializer
        return BudgetLineSerializer

    @extend_schema(
        tags=["finance-budgets"],
        request=BudgetLineWriteSerializer,
        responses=BudgetLineSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        with transaction.atomic():
            budget = services_budget.locked_budget(request.company, data.pop("budget").pk)
            line = services_budget.add_line(budget, actor=request.user, **data)
            services_budget.recalc_totals(budget)
            self._record("created", line, new=safe_json(self._render(line)), severity="notice")
            rendered = json_safe(self._render(line))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-budgets"],
        request=BudgetLineUpdateSerializer,
        responses=BudgetLineSerializer,
    )
    def update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        fields = dict(write.validated_data)
        with transaction.atomic():
            line = self.locked_instance(expected_version=expected)
            budget = services_budget.locked_budget(request.company, line.budget_id)
            before = safe_json(self._render(line))
            services_budget.update_line(line, budget, actor=request.user, **fields)
            services_budget.recalc_totals(budget)
            line.refresh_from_db()
            self._record("updated", line, old=before, new=safe_json(self._render(line)))
            rendered = json_safe(self._render(line))
        return Response(rendered)

    @extend_schema(tags=["finance-budgets"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            line = self.locked_instance(expected_version=expected)
            budget = services_budget.locked_budget(request.company, line.budget_id)
            services_budget.ensure_editable(budget)
            line.soft_delete(by=request.user)
            services_budget.recalc_totals(budget)
            self._record("deleted", line, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)
