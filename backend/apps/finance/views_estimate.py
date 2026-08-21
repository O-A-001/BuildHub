"""API-и смета/BOQ (Phase 7.3).

Ҳамон қоидаҳои ``views_budget``. Ду нуктаи хоси иҷозат, ки бояд ҲУҶҶАТӢ бошад:

1. **Тасдиқи смета ``finance.approve_budget``-ро истифода мебарад.** Дар
   реестри иҷозатҳои Phase 7 (``apps/permissions/constants.py``) иҷозати
   ҷудогонаи ``approve_estimate`` НЕСТ. Илова кардани он ба ҳамаи қолабҳои
   нақш ва ба тестҳои матритсаи иҷозат мерасид, бинобар ин смета ҳамон
   ваколати молиявиро истифода мебарад, ки буҷет: ``approve_budget``.
   Таҳрир вале ``finance.manage_estimate``-и худро дорад.
2. **``create-budget-draft`` ``finance.manage_budget`` мехоҳад**, на
   ``manage_estimate``: он ҲУҶҶАТИ БУҶЕТ месозад. Сметачие, ки ҳуқуқи буҷет
   надорад, набояд буҷети нав ба вуҷуд оварад.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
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

from . import services_estimate
from .filters_scope import SCOPED_FILTER_BACKENDS
from .models_estimate import Estimate, EstimateItem, EstimateSection
from .serializers_budget import ProjectBudgetSerializer
from .serializers_estimate import (
    EstimateBudgetDraftSerializer,
    EstimateCreateSerializer,
    EstimateItemSerializer,
    EstimateItemUpdateSerializer,
    EstimateItemWriteSerializer,
    EstimateRejectSerializer,
    EstimateSectionSerializer,
    EstimateSerializer,
    EstimateTransitionSerializer,
    EstimateUpdateSerializer,
)
from .views_budget import (
    _PERMISSION_DENY_ALL,
    APPROVE_BUDGET,
    MANAGE_BUDGET,
    VIEW_PERMISSION,
)

MANAGE_ESTIMATE = "finance.manage_estimate"

_ESTIMATE_CRUD: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_ESTIMATE,
    "update": MANAGE_ESTIMATE,
    "partial_update": MANAGE_ESTIMATE,
    "destroy": MANAGE_ESTIMATE,
    "default": _PERMISSION_DENY_ALL,
}


class EstimateViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Смета/BOQ: CRUD, lifecycle, муқоиса ва табдил ба буҷети draft."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    queryset = (
        Estimate.objects.select_related("project", "prepared_by", "reviewed_by", "approved_by")
        .prefetch_related("items", "sections")
        .all()
    )
    serializer_class = EstimateSerializer
    detail_serializer_class = EstimateSerializer
    audit_entity = services_estimate.ESTIMATE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["status", "project", "kind", "currency", "version"]
    search_fields = ["number", "name"]
    ordering_fields = ["number", "version", "status", "total", "created_at"]
    ordering = ["-created_at"]
    required_permissions = {
        **_ESTIMATE_CRUD,
        "submit": MANAGE_ESTIMATE,
        # Ниг. docstring-и модул: иҷозати ҷудогонаи тасдиқи смета нест.
        "approve": APPROVE_BUDGET,
        "reject": APPROVE_BUDGET,
        "cancel": APPROVE_BUDGET,
        "compare": VIEW_PERMISSION,
        "create_budget_draft": MANAGE_BUDGET,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return EstimateCreateSerializer
        if self.action in {"update", "partial_update"}:
            return EstimateUpdateSerializer
        if self.action in {"reject", "cancel"}:
            return EstimateRejectSerializer
        if self.action == "create_budget_draft":
            return EstimateBudgetDraftSerializer
        if self.action in {"submit", "approve"}:
            return EstimateTransitionSerializer
        return EstimateSerializer

    # --- CRUD ----------------------------------------------------------------
    @extend_schema(
        tags=["finance-estimates"], request=EstimateCreateSerializer, responses=EstimateSerializer
    )
    @idempotent("finance_estimate_create", required=False)
    def create(self, request, *args, **kwargs):
        services_estimate.reject_client_totals(request.data)
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        items = [dict(item) for item in data.pop("items", [])]
        with transaction.atomic():
            estimate = services_estimate.create_estimate(
                request.company,
                actor=request.user,
                membership=request.membership,
                items=items,
                request=request,
                **data,
            )
        rendered = json_safe(self._render(estimate))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-estimates"], request=EstimateUpdateSerializer, responses=EstimateSerializer
    )
    def update(self, request, *args, **kwargs):
        services_estimate.reject_client_totals(request.data)
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            estimate = self.locked_instance(expected_version=expected)
            services_estimate.update_header(
                estimate,
                membership=request.membership,
                request=request,
                **dict(write.validated_data),
            )
            data = self._render(estimate)
        return Response(data)

    @extend_schema(tags=["finance-estimates"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            estimate = self.locked_instance(expected_version=expected)
            if estimate.status != Estimate.Status.DRAFT:
                raise err.EstimateVersionInvalid(
                    "Танҳо сметаи draft ҳазф мешавад — боқимондаро бекор кунед.",
                    details={"estimate_id": str(estimate.pk), "status": estimate.status},
                )
            estimate.soft_delete(by=request.user)
            self._record("deleted", estimate, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- lifecycle -----------------------------------------------------------
    def _transition(self, request, service, *, serializer_class, with_reason: bool = True):
        payload = serializer_class(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            estimate = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            kwargs = {"membership": request.membership, "request": request}
            if with_reason:
                kwargs["reason"] = payload.validated_data.get("reason", "")
            service(estimate, **kwargs)
            estimate.refresh_from_db()
            data = self._render(estimate)
        return Response(data)

    @extend_schema(
        tags=["finance-estimates"],
        request=EstimateTransitionSerializer,
        responses=EstimateSerializer,
    )
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        return self._transition(
            request,
            services_estimate.submit,
            serializer_class=EstimateTransitionSerializer,
            with_reason=False,
        )

    @extend_schema(
        tags=["finance-estimates"],
        request=EstimateTransitionSerializer,
        responses=EstimateSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._transition(
            request, services_estimate.approve, serializer_class=EstimateTransitionSerializer
        )

    @extend_schema(
        tags=["finance-estimates"], request=EstimateRejectSerializer, responses=EstimateSerializer
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._transition(
            request, services_estimate.reject, serializer_class=EstimateRejectSerializer
        )

    @extend_schema(
        tags=["finance-estimates"], request=EstimateRejectSerializer, responses=EstimateSerializer
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(
            request, services_estimate.cancel, serializer_class=EstimateRejectSerializer
        )

    # --- муқоиса -------------------------------------------------------------
    @extend_schema(
        tags=["finance-estimates"],
        parameters=[
            OpenApiParameter(
                name="other",
                required=True,
                description="ID-и сметаи дуюм барои муқоиса (ҳамон лоиҳа).",
            )
        ],
        responses=OpenApiResponse(description="Тафовути миқдор/нарх/маблағ аз рӯи cost_code."),
    )
    @action(detail=True, methods=["get"])
    def compare(self, request, pk=None):
        """``GET estimates/{id}/compare/?other=<uuid>`` — фарқи ду версия."""
        other_id = request.query_params.get("other")
        if not other_id:
            raise err.ValidationError("Параметри ``other`` ҳатмист.", details={"field": "other"})
        first = self.get_object()
        # `get_queryset()` доираи tenant-ро татбиқ мекунад: сметаи ширкати
        # бегона ҳамон 404-ро мегирад, ки сметаи набуда.
        second = self.get_queryset().filter(pk=other_id).first()
        if second is None:
            raise err.EstimateNotFound(details={"estimate_id": str(other_id)})
        return Response(services_estimate.compare(first, second))

    # --- смета -> буҷет ------------------------------------------------------
    @extend_schema(
        tags=["finance-estimates"],
        request=EstimateBudgetDraftSerializer,
        responses=ProjectBudgetSerializer,
    )
    @action(detail=True, methods=["post"], url_path="create-budget-draft")
    def create_budget_draft(self, request, pk=None):
        """Буҷети ``draft`` аз смета — ҲЕҶ ГОҲ approved (ниг. services_estimate)."""
        payload = self.get_serializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            estimate = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            budget = services_estimate.create_budget_draft(
                estimate,
                membership=request.membership,
                name=payload.validated_data.get("name", ""),
                request=request,
            )
            data = json_safe(
                ProjectBudgetSerializer(budget, context=self.get_serializer_context()).data
            )
        return Response(data, status=201)


class EstimateSectionViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Бахшҳои смета — CRUD-и оддии versioned бо дарвозаи таҳриршавандагӣ."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "estimate__project_id"
    queryset = EstimateSection.objects.select_related("estimate").all()
    serializer_class = EstimateSectionSerializer
    detail_serializer_class = EstimateSectionSerializer
    audit_entity = services_estimate.SECTION_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["estimate"]
    search_fields = ["code", "name"]
    ordering_fields = ["sort_order", "code", "created_at"]
    ordering = ["sort_order", "code"]
    required_permissions = _ESTIMATE_CRUD

    def _locked_parent(self, estimate_id):
        return services_estimate.locked_estimate(self.request.company, estimate_id)

    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            parent = self._locked_parent(write.validated_data["estimate"].pk)
            services_estimate.ensure_editable(parent)
            self.perform_create(write)
            data = self._render(write.instance)
        return Response(data, status=201, headers=self.get_success_headers(data))

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            section = self.locked_instance(expected_version=expected)
            parent = self._locked_parent(section.estimate_id)
            services_estimate.ensure_editable(parent)
            write = self.get_serializer(section, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            new_parent = write.validated_data.get("estimate")
            if new_parent is not None and new_parent.pk != parent.pk:
                raise err.ValidationError(
                    "Бахш ба сметаи дигар кӯчонида намешавад.", details={"field": "estimate"}
                )
            self.perform_update(write)
            data = self._render(write.instance)
        return Response(data)

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            section = self.locked_instance(expected_version=expected)
            parent = self._locked_parent(section.estimate_id)
            services_estimate.ensure_editable(parent)
            section.soft_delete(by=request.user)
            self._record("deleted", section, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class EstimateItemViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Сатрҳои смета — ҳар mutation сарлавҳаро қулф ва ``total``-ро аз нав ҳисоб мекунад."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "estimate__project_id"
    queryset = EstimateItem.objects.select_related(
        "estimate", "section", "cost_code", "building", "wbs_node"
    ).all()
    serializer_class = EstimateItemSerializer
    detail_serializer_class = EstimateItemSerializer
    audit_entity = services_estimate.ITEM_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["estimate", "section", "cost_code", "building", "wbs_node"]
    search_fields = ["description"]
    ordering_fields = ["sort_order", "amount", "created_at"]
    ordering = ["sort_order", "created_at"]
    required_permissions = _ESTIMATE_CRUD

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return EstimateItemWriteSerializer
        if self.action in {"update", "partial_update"}:
            return EstimateItemUpdateSerializer
        return EstimateItemSerializer

    @extend_schema(
        tags=["finance-estimates"],
        request=EstimateItemWriteSerializer,
        responses=EstimateItemSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        with transaction.atomic():
            estimate = services_estimate.locked_estimate(request.company, data.pop("estimate").pk)
            item = services_estimate.add_item(estimate, actor=request.user, **data)
            services_estimate.recalc(estimate)
            self._record("created", item, new=safe_json(self._render(item)), severity="notice")
            rendered = json_safe(self._render(item))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-estimates"],
        request=EstimateItemUpdateSerializer,
        responses=EstimateItemSerializer,
    )
    def update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        fields = dict(write.validated_data)
        with transaction.atomic():
            item = self.locked_instance(expected_version=expected)
            estimate = services_estimate.locked_estimate(request.company, item.estimate_id)
            before = safe_json(self._render(item))
            services_estimate.update_item(item, estimate, actor=request.user, **fields)
            services_estimate.recalc(estimate)
            item.refresh_from_db()
            self._record("updated", item, old=before, new=safe_json(self._render(item)))
            rendered = json_safe(self._render(item))
        return Response(rendered)

    @extend_schema(tags=["finance-estimates"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            item = self.locked_instance(expected_version=expected)
            estimate = services_estimate.locked_estimate(request.company, item.estimate_id)
            services_estimate.ensure_editable(estimate)
            item.soft_delete(by=request.user)
            services_estimate.recalc(estimate)
            self._record("deleted", item, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)
