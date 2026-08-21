"""API-и фармоиши тағйирот (Phase 7.8).

Ҳамон се қоидаи ҳатмии viewset-ҳои молия (ниг. ``views_foundation``):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад**, ва
   ``default`` ба коди «ҳеҷ кас надорад» баста аст — ``HasPermission`` қимати
   холиро ҳамчун ИҶОЗАТ мешуморад, бинобар ин action-и нави фаромӯшшуда бе ин
   пешфарз кушода мемонд.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update``.**
3. **View лоғар аст** — ҳар қоида як даъвати ``services_change_order``.

*** ЧАРО ``apply`` ИҶОЗАТИ ТАСДИҚРО МЕХОҲАД, НА ``manage`` ***

``apply`` маҳз он амалест, ки пулро ҳаракат медиҳад: буҷети лоиҳа, маблағи
шартнома ва ledger-и ӯҳдадорӣ дар як лаҳза иваз мешаванд. Агар он бо
``manage_change_order`` мегузашт, ҳар корманде, ки ҳуҷҷат месозад,
метавонист онро худаш ба буҷет занад — ва имзои тасдиқкунанда танҳо ороиш
мешуд. Ҳамон дарси ``revise``-и Phase 7.4.

*** ЧАРО ``ChangeOrderImpactViewSet`` ТАНҲО ХОНДАН АСТ ***

Сатри impact далели таърихист, ки ``apply`` онро месозад. POST/PATCH-и
мустақим маънои онро дошт, ки «чӣ иваз шуд» бе ҳеҷ тағйири воқеӣ навишта
шавад — ва тафтиши баъдӣ ба ҳикояи дилхоҳ такя мекард.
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

from . import services_change_order
from .filters_scope import SCOPED_FILTER_BACKENDS
from .models_change_order import ChangeOrder, ChangeOrderImpact, ChangeOrderLine
from .serializers_change_order import (
    ChangeOrderCreateSerializer,
    ChangeOrderImpactSerializer,
    ChangeOrderLineCreateSerializer,
    ChangeOrderLineSerializer,
    ChangeOrderLineUpdateSerializer,
    ChangeOrderReasonRequiredSerializer,
    ChangeOrderSerializer,
    ChangeOrderTransitionSerializer,
    ChangeOrderUpdateSerializer,
)

VIEW_PERMISSION = "finance.view"
MANAGE_PERMISSION = "finance.manage_change_order"
APPROVE_PERMISSION = "finance.approve_change_order"

#: Коди «ҳеҷ кас надорад» — ниг. шарҳи модул.
_PERMISSION_DENY_ALL = "finance.__unmapped_action__"

_CHANGE_ORDER_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_PERMISSION,
    "update": MANAGE_PERMISSION,
    "partial_update": MANAGE_PERMISSION,
    "destroy": MANAGE_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}


class ChangeOrderViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Фармоиши тағйирот: CRUD-и draft + lifecycle + ТАТБИҚ."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    queryset = (
        ChangeOrder.objects.select_related("project", "contract", "requested_by", "approved_by")
        .prefetch_related("lines", "impacts")
        .all()
    )
    serializer_class = ChangeOrderSerializer
    detail_serializer_class = ChangeOrderSerializer
    audit_entity = services_change_order.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["status", "project", "contract", "change_type", "currency"]
    search_fields = ["number", "title", "reason"]
    ordering_fields = ["number", "status", "cost_impact", "effective_date", "created_at"]
    ordering = ["-created_at", "number"]
    required_permissions = {
        **_CHANGE_ORDER_CRUD_PERMISSIONS,
        "submit": MANAGE_PERMISSION,
        "reopen": MANAGE_PERMISSION,
        "cancel": MANAGE_PERMISSION,
        # Тасдиқ, рад ва ТАТБИҚ ваколати молиявианд — manage кофӣ НЕСТ.
        "approve": APPROVE_PERMISSION,
        "reject": APPROVE_PERMISSION,
        "apply_change": APPROVE_PERMISSION,
        "summary": VIEW_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ChangeOrderCreateSerializer
        if self.action in {"update", "partial_update"}:
            return ChangeOrderUpdateSerializer
        if self.action in {"reject", "cancel"}:
            return ChangeOrderReasonRequiredSerializer
        if self.action in {"submit", "approve", "reopen", "apply_change"}:
            return ChangeOrderTransitionSerializer
        return ChangeOrderSerializer

    # --- CRUD ----------------------------------------------------------------
    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderCreateSerializer,
        responses=ChangeOrderSerializer,
    )
    @idempotent("finance_change_order_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        lines = [dict(line) for line in data.pop("lines", [])]
        change_order = services_change_order.create_change_order(
            request.company,
            actor=request.user,
            membership=request.membership,
            lines=lines,
            request=request,
            **data,
        )
        rendered = json_safe(self._render(change_order))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderUpdateSerializer,
        responses=ChangeOrderSerializer,
    )
    def update(self, request, *args, **kwargs):
        """PATCH-и мустақим — ТАНҲО дар ``draft``."""
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            change_order = self.locked_instance(expected_version=expected)
            services_change_order.update_change_order(
                change_order,
                actor=request.user,
                membership=request.membership,
                request=request,
                **write.validated_data,
            )
        return Response(json_safe(self._render(change_order)))

    @extend_schema(tags=["finance-change-orders"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        """Ҳазфи нарм — танҳо CO-и ``draft``; боқимондаро бекор кунед."""
        expected = self.get_expected_version()
        with transaction.atomic():
            change_order = self.locked_instance(expected_version=expected)
            services_change_order.ensure_editable(change_order)
            change_order.soft_delete(by=request.user)
            self._record("deleted", change_order, severity="notice")
        return Response(status=204)

    # --- lifecycle -----------------------------------------------------------
    def _transition(self, request, service, *, serializer_class=None):
        payload = (serializer_class or ChangeOrderTransitionSerializer)(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            change_order = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            service(
                change_order,
                membership=request.membership,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(change_order)))

    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderTransitionSerializer,
        responses=ChangeOrderSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("finance_change_order_submit", required=False)
    def submit(self, request, pk=None):
        return self._transition(request, services_change_order.submit)

    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderTransitionSerializer,
        responses=ChangeOrderSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("finance_change_order_approve", required=False)
    def approve(self, request, pk=None):
        return self._transition(request, services_change_order.approve)

    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderReasonRequiredSerializer,
        responses=ChangeOrderSerializer,
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._transition(
            request,
            services_change_order.reject,
            serializer_class=ChangeOrderReasonRequiredSerializer,
        )

    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderReasonRequiredSerializer,
        responses=ChangeOrderSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(
            request,
            services_change_order.cancel,
            serializer_class=ChangeOrderReasonRequiredSerializer,
        )

    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderTransitionSerializer,
        responses=ChangeOrderSerializer,
    )
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        """``rejected/submitted -> draft`` барои коркарди дубора."""
        return self._transition(request, services_change_order.reopen)

    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderTransitionSerializer,
        responses=ChangeOrderSerializer,
    )
    @action(detail=True, methods=["post"], url_path="apply")
    @idempotent("finance_change_order_apply", required=False)
    def apply_change(self, request, pk=None):
        """ТАТБИҚ: буҷет + шартнома + ӯҳдадорӣ дар ЯК транзаксия, ЯК бор.

        Номи метод ``apply_change`` аст, зеро ``apply`` дар Python номи
        историкии сохта аст ва ``url_path`` роҳро ``…/apply/`` нигоҳ медорад.
        """
        payload = ChangeOrderTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            change_order = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            services_change_order.apply_change_order(
                change_order,
                membership=request.membership,
                request=request,
            )
        return Response(json_safe(self._render(change_order)))

    @extend_schema(tags=["finance-change-orders"], responses=None)
    @action(detail=True, methods=["get"])
    def summary(self, request, pk=None):
        """Ҷамъбасти СЕРВЕР: таъсир + буҷети аслӣ/ҷорӣ."""
        return Response(json_safe(services_change_order.change_order_summary(self.get_object())))


class ChangeOrderLineViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Сатрҳои CO: mutation танҳо дар ``draft``; ``amount`` СЕРВЕР-ҳисоб."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "change_order__project_id"
    queryset = ChangeOrderLine.objects.select_related("change_order", "cost_code", "wbs_node").all()
    serializer_class = ChangeOrderLineSerializer
    detail_serializer_class = ChangeOrderLineSerializer
    audit_entity = services_change_order.LINE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = _CHANGE_ORDER_CRUD_PERMISSIONS
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["change_order", "cost_code", "wbs_node"]
    search_fields = ["description"]
    ordering_fields = ["amount", "created_at"]
    ordering = ["created_at"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ChangeOrderLineCreateSerializer
        if self.action in {"update", "partial_update"}:
            return ChangeOrderLineUpdateSerializer
        return ChangeOrderLineSerializer

    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderLineCreateSerializer,
        responses=ChangeOrderLineSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        change_order = services_change_order.load_change_order(
            request.company, data.pop("change_order")
        )
        with transaction.atomic():
            line = services_change_order.add_line(
                change_order,
                actor=request.user,
                membership=request.membership,
                request=request,
                **data,
            )
        rendered = json_safe(self._render(line))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-change-orders"],
        request=ChangeOrderLineUpdateSerializer,
        responses=ChangeOrderLineSerializer,
    )
    def update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            line = self.locked_instance(expected_version=expected)
            services_change_order.update_line(
                line,
                actor=request.user,
                membership=request.membership,
                request=request,
                **write.validated_data,
            )
        return Response(json_safe(self._render(line)))

    @extend_schema(tags=["finance-change-orders"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            line = self.locked_instance(expected_version=expected)
            services_change_order.remove_line(
                line, actor=request.user, membership=request.membership, request=request
            )
        return Response(status=204)


class ChangeOrderImpactViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Реестри таъсирҳо — ПУРРА хонданӣ (ниг. шарҳи модул)."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "change_order__project_id"
    queryset = ChangeOrderImpact.objects.select_related("change_order").all()
    serializer_class = ChangeOrderImpactSerializer
    detail_serializer_class = ChangeOrderImpactSerializer
    audit_entity = services_change_order.IMPACT_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "head", "options"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["change_order", "target_type", "target_id"]
    ordering_fields = ["applied_at", "created_at"]
    ordering = ["applied_at", "created_at"]
