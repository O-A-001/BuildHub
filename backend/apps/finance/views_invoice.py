"""API-и ҳисобномаи таъминкунанда, мутобиқат ва пардохт (Phase 7.5).

Ҳамон се қоидаи ҳатмии viewset-ҳои молия (ниг. ``views_contract``):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад**, ва
   ``default`` ба коди «ҳеҷ кас надорад» баста аст — ``HasPermission`` қимати
   холиро ҳамчун ИҶОЗАТ мешуморад, бинобар ин action-и нави фаромӯшшуда бе ин
   пешфарз кушода мемонд.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update``**.
3. **View лоғар аст** — ҳар қоида як даъвати ``services_invoice``/
   ``services_payment``.

*** ЧАРО ``approve``/``reject``/``dispute`` ИҶОЗАТИ ҶУДО МЕХОҲАНД ***

Тасдиқи ҳисобнома дарвозаи ПУЛ аст: пас аз он пардохт кушода мешавад. Агар он
бо ``manage_invoice`` мегузашт, ҳамон як муҳосиб ҳам ҳуҷҷат месохт, ҳам онро
тасдиқ мекард ва ҳам пардохтро мебаст — тақсими вазифаҳо (segregation of
duties) тамоман нест мешуд. ``record_payment`` боз як зина боло аст.

*** ЧАРО ``attachments`` ДУ ИҶОЗАТИ ГУНОГУН ДОРАД ***

Дидани рӯйхати сканҳо кори ҳар касест, ки ҳисобномаро мебинад; илова/ҳазфи
онҳо — таҳрири ҳуҷҷат. Як action бо ду метод, бинобар ин коди иҷозат аз
``get_required_permission`` аз рӯи МЕТОД интихоб мешавад — ҷои ягонаи RBAC
дар view нигоҳ дошта мешавад.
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
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_invoice, services_payment
from .filters_scope import SCOPED_FILTER_BACKENDS
from .models_invoice import (
    InvoiceAttachment,
    PaymentAllocation,
    PaymentRecord,
    VendorInvoice,
    VendorInvoiceLine,
)
from .serializers_invoice import (
    InvoiceAttachmentRemoveSerializer,
    InvoiceAttachmentSerializer,
    InvoiceAttachmentWriteSerializer,
    InvoiceTransitionSerializer,
    PaymentAllocateSerializer,
    PaymentAllocationSerializer,
    PaymentRecordCreateSerializer,
    PaymentRecordSerializer,
    PaymentTransitionSerializer,
    VendorInvoiceCreateSerializer,
    VendorInvoiceLineCreateSerializer,
    VendorInvoiceLineSerializer,
    VendorInvoiceLineUpdateSerializer,
    VendorInvoiceSerializer,
    VendorInvoiceUpdateSerializer,
)

VIEW_PERMISSION = "finance.view"
MANAGE_PERMISSION = "finance.manage_invoice"
APPROVE_PERMISSION = "finance.approve_invoice"
PAYMENT_PERMISSION = "finance.record_payment"

#: Коди «ҳеҷ кас надорад» — ниг. шарҳи модул.
_PERMISSION_DENY_ALL = "finance.__unmapped_action__"

_INVOICE_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_PERMISSION,
    "update": MANAGE_PERMISSION,
    "partial_update": MANAGE_PERMISSION,
    "destroy": MANAGE_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}


class VendorInvoiceViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Ҳисобномаи таъминкунанда: CRUD-и draft + lifecycle + мутобиқат."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    queryset = (
        VendorInvoice.objects.select_related("project", "supplier", "contract", "purchase_order")
        .prefetch_related("lines", "attachments")
        .all()
    )
    serializer_class = VendorInvoiceSerializer
    detail_serializer_class = VendorInvoiceSerializer
    audit_entity = services_invoice.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = [
        "status",
        "match_status",
        "project",
        "supplier",
        "contract",
        "purchase_order",
        "currency",
    ]
    search_fields = ["number", "invoice_number", "counterparty_name", "notes"]
    ordering_fields = ["number", "invoice_date", "due_date", "total_amount", "status", "created_at"]
    ordering = ["-invoice_date", "number"]
    required_permissions = {
        **_INVOICE_CRUD_PERMISSIONS,
        "submit": MANAGE_PERMISSION,
        "reopen": MANAGE_PERMISSION,
        # Дарвозаи пул — ниг. шарҳи модул.
        "approve": APPROVE_PERMISSION,
        "reject": APPROVE_PERMISSION,
        "dispute": APPROVE_PERMISSION,
        "cancel": MANAGE_PERMISSION,
        "match": VIEW_PERMISSION,
        "attachments": VIEW_PERMISSION,
        "summary": VIEW_PERMISSION,
    }

    def get_required_permission(self, request) -> str:
        """RBAC-и ягона; ``attachments`` аз рӯи МЕТОД фарқ мекунад."""
        if self.action == "attachments" and request.method in {"POST", "DELETE"}:
            return MANAGE_PERMISSION
        perms = self.required_permissions
        return perms.get(self.action) or perms["default"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return VendorInvoiceCreateSerializer
        if self.action in {"update", "partial_update"}:
            return VendorInvoiceUpdateSerializer
        if self.action == "attachments":
            return InvoiceAttachmentWriteSerializer
        if self.action in {"submit", "approve", "reject", "dispute", "cancel", "reopen"}:
            return InvoiceTransitionSerializer
        return VendorInvoiceSerializer

    @extend_schema(
        tags=["finance-invoices"],
        request=VendorInvoiceCreateSerializer,
        responses=VendorInvoiceSerializer,
    )
    @idempotent("finance_invoice_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        lines = [dict(line) for line in data.pop("lines", [])]
        claimed_total = data.pop("claimed_total", None)
        invoice = services_invoice.create_invoice(
            request.company,
            actor=request.user,
            membership=request.membership,
            lines=lines,
            claimed_total=claimed_total,
            request=request,
            **data,
        )
        rendered = json_safe(self._render(invoice))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-invoices"],
        request=VendorInvoiceUpdateSerializer,
        responses=VendorInvoiceSerializer,
    )
    def update(self, request, *args, **kwargs):
        """PATCH-и мустақим — ТАНҲО дар ``draft``; вагарна 422."""
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        claimed_total = data.pop("claimed_total", None)
        with transaction.atomic():
            invoice = self.locked_instance(expected_version=expected)
            services_invoice.update_invoice(
                invoice,
                actor=request.user,
                membership=request.membership,
                claimed_total=claimed_total,
                request=request,
                **data,
            )
        return Response(json_safe(self._render(invoice)))

    @extend_schema(tags=["finance-invoices"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        """Ҳазфи нарм — танҳо ҳисобномаи ``draft``; боқимондаро бекор кунед."""
        expected = self.get_expected_version()
        with transaction.atomic():
            invoice = self.locked_instance(expected_version=expected)
            services_invoice.ensure_invoice_editable(invoice)
            invoice.soft_delete(by=request.user)
            self._record("deleted", invoice, severity="notice")
        return Response(status=204)

    # --- lifecycle -----------------------------------------------------------
    def _transition(self, request, service):
        payload = InvoiceTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            invoice = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            service(
                invoice,
                membership=request.membership,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(invoice)))

    @extend_schema(
        tags=["finance-invoices"],
        request=InvoiceTransitionSerializer,
        responses=VendorInvoiceSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("finance_invoice_submit", required=False)
    def submit(self, request, pk=None):
        return self._transition(request, services_invoice.submit_invoice)

    @extend_schema(
        tags=["finance-invoices"],
        request=InvoiceTransitionSerializer,
        responses=VendorInvoiceSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("finance_invoice_approve", required=False)
    def approve(self, request, pk=None):
        return self._transition(request, services_invoice.approve_invoice)

    @extend_schema(
        tags=["finance-invoices"],
        request=InvoiceTransitionSerializer,
        responses=VendorInvoiceSerializer,
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._transition(request, services_invoice.reject_invoice)

    @extend_schema(
        tags=["finance-invoices"],
        request=InvoiceTransitionSerializer,
        responses=VendorInvoiceSerializer,
    )
    @action(detail=True, methods=["post"])
    def dispute(self, request, pk=None):
        return self._transition(request, services_invoice.dispute_invoice)

    @extend_schema(
        tags=["finance-invoices"],
        request=InvoiceTransitionSerializer,
        responses=VendorInvoiceSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, services_invoice.cancel_invoice)

    @extend_schema(
        tags=["finance-invoices"],
        request=InvoiceTransitionSerializer,
        responses=VendorInvoiceSerializer,
    )
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        """``submitted/rejected -> draft`` барои ислоҳи ҳуҷҷат."""
        return self._transition(request, services_invoice.reopen_invoice)

    @extend_schema(tags=["finance-invoices"], request=None, responses=None)
    @action(detail=True, methods=["post"])
    def match(self, request, pk=None):
        """Мутобиқати сеҷонибаро аз нав медавонад ва натиҷаро сабт мекунад.

        POST аст, на GET: он ``match_status``/``match_flags``-и ҳуҷҷатро
        МЕНАВИСАД. GET-и навишткунанда қоидаи idempotency-и HTTP-ро мешикаст
        ва ҳар кэши миёнаравӣ метавонист онро такрор кунад.
        """
        invoice = self.get_object()  # tenant scope: cross-tenant -> 404
        result = services_invoice.match(invoice)
        return Response(json_safe(result))

    @extend_schema(tags=["finance-invoices"], responses=None)
    @action(detail=True, methods=["get"])
    def summary(self, request, pk=None):
        """Ҷамъбасти СЕРВЕР: ҷамъҳо, қарзи боқимонда ва натиҷаи мутобиқат."""
        return Response(json_safe(services_invoice.invoice_summary(self.get_object())))

    @extend_schema(
        tags=["finance-invoices"],
        request=InvoiceAttachmentWriteSerializer,
        responses=InvoiceAttachmentSerializer,
    )
    @action(detail=True, methods=["get", "post", "delete"])
    def attachments(self, request, pk=None):
        """Сканҳои ҳуҷҷат: GET рӯйхат, POST илова, DELETE ҳазф."""
        invoice = self.get_object()  # tenant scope: cross-tenant -> 404
        if request.method == "GET":
            rows = InvoiceAttachment.objects.for_company(request.company).filter(invoice=invoice)
            return Response(json_safe(InvoiceAttachmentSerializer(rows, many=True).data))

        if request.method == "DELETE":
            remove = InvoiceAttachmentRemoveSerializer(data=request.data)
            remove.is_valid(raise_exception=True)
            existing = (
                InvoiceAttachment.objects.for_company(request.company)
                .filter(invoice=invoice, pk=remove.validated_data["attachment"])
                .first()
            )
            if existing is None:
                raise err.NotFound("Замима ёфт нашуд.")
            services_invoice.remove_attachment(
                existing,
                actor=request.user,
                membership=request.membership,
                request=request,
            )
            return Response(status=204)

        write = InvoiceAttachmentWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        attachment = services_invoice.add_attachment(
            invoice,
            file=write.validated_data["file"],
            title=write.validated_data.get("title", ""),
            actor=request.user,
            membership=request.membership,
            request=request,
        )
        return Response(json_safe(InvoiceAttachmentSerializer(attachment).data), status=201)


class VendorInvoiceLineViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Сатрҳои ҳисобнома: mutation танҳо дар ``draft``; ``amount`` СЕРВЕР-ҳисоб."""

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "invoice__project_id"
    queryset = VendorInvoiceLine.objects.select_related(
        "invoice", "cost_code", "po_line", "contract_line", "goods_receipt_line", "wbs_node"
    ).all()
    serializer_class = VendorInvoiceLineSerializer
    detail_serializer_class = VendorInvoiceLineSerializer
    audit_entity = services_invoice.LINE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    required_permissions = _INVOICE_CRUD_PERMISSIONS
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["invoice", "cost_code", "po_line", "wbs_node"]
    search_fields = ["description"]
    ordering_fields = ["amount", "created_at"]
    ordering = ["created_at"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return VendorInvoiceLineCreateSerializer
        if self.action in {"update", "partial_update"}:
            return VendorInvoiceLineUpdateSerializer
        return VendorInvoiceLineSerializer

    @extend_schema(
        tags=["finance-invoices"],
        request=VendorInvoiceLineCreateSerializer,
        responses=VendorInvoiceLineSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        # Сериализатор аллакай объекти БА ДОИРА маҳдудшударо баргардонд;
        # ``load_invoice`` барои қулф/404-и tenant ҳамон тавр даъват мешавад.
        invoice = services_invoice.load_invoice(request.company, data.pop("invoice").pk)
        with transaction.atomic():
            line = services_invoice.add_line(
                invoice,
                actor=request.user,
                membership=request.membership,
                recalc=True,
                request=request,
                **data,
            )
        rendered = json_safe(self._render(line))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["finance-invoices"],
        request=VendorInvoiceLineUpdateSerializer,
        responses=VendorInvoiceLineSerializer,
    )
    def update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = self.get_serializer(data=request.data, partial=kwargs.pop("partial", False))
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            line = self.locked_instance(expected_version=expected)
            services_invoice.update_line(
                line,
                actor=request.user,
                membership=request.membership,
                request=request,
                **write.validated_data,
            )
        return Response(json_safe(self._render(line)))

    @extend_schema(tags=["finance-invoices"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            line = self.locked_instance(expected_version=expected)
            services_invoice.remove_line(
                line, actor=request.user, membership=request.membership, request=request
            )
        return Response(status=204)


class PaymentRecordViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Пардохт: сабт, пост, сторно ва тақсим.

    PATCH/DELETE НЕСТ: пардохт ҳуҷҷати молиявист. Draft бо ``cancel`` баста
    мешавад, постшуда бо ``reverse`` сторно мегардад — ҳарду изи аудит
    мемонанд, дар ҳоле ки PATCH таърихи пулро хомӯшона иваз мекард.
    """

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "project_id"
    queryset = (
        PaymentRecord.objects.select_related("project", "supplier", "invoice", "reversed_by")
        .prefetch_related("allocations")
        .all()
    )
    serializer_class = PaymentRecordSerializer
    detail_serializer_class = PaymentRecordSerializer
    audit_entity = services_payment.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.FINANCE
    http_method_names = ["get", "post", "head", "options"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": PAYMENT_PERMISSION,
        "post_payment": PAYMENT_PERMISSION,
        "reverse": PAYMENT_PERMISSION,
        "cancel": PAYMENT_PERMISSION,
        "allocations": VIEW_PERMISSION,
        "summary": VIEW_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    # Рӯйхати интихоби ҳар FK-и филтр низ ба ширкат ва доираи лоиҳа бурида
    # мешавад — вагарна ``?<fk>=<id>`` оракули мавҷудият мемонд
    # (ниг. ``filters_scope``).
    filter_backends = SCOPED_FILTER_BACKENDS
    filterset_fields = ["status", "project", "supplier", "invoice", "method", "currency"]
    search_fields = ["number", "counterparty_name"]
    ordering_fields = ["number", "payment_date", "amount", "status", "created_at"]
    ordering = ["-payment_date", "number"]

    def get_required_permission(self, request) -> str:
        """``allocations``: GET хондан аст, POST — навиштани тақсим."""
        if self.action == "allocations" and request.method == "POST":
            return PAYMENT_PERMISSION
        perms = self.required_permissions
        return perms.get(self.action) or perms["default"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return PaymentRecordCreateSerializer
        if self.action == "allocations":
            return PaymentAllocateSerializer
        if self.action in {"post_payment", "reverse", "cancel"}:
            return PaymentTransitionSerializer
        return PaymentRecordSerializer

    @extend_schema(
        tags=["finance-payments"],
        request=PaymentRecordCreateSerializer,
        responses=PaymentRecordSerializer,
    )
    @idempotent("finance_payment_create", required=False)
    def create(self, request, *args, **kwargs):
        """Сабти пардохт; ``auto_post=true`` (пешфарз) фавран мебандад."""
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        allocations = [dict(row) for row in data.pop("allocations", [])] or None
        auto_post = data.pop("auto_post", True)
        service = services_payment.record_payment if auto_post else services_payment.create_payment
        payment = service(
            request.company,
            actor=request.user,
            membership=request.membership,
            allocations=allocations,
            request=request,
            **data,
        )
        # ``get_success_headers`` аз ``CreateModelMixin`` меояд, ки ин viewset
        # қасдан НАДОРАД: пардохт танҳо аз ин як роҳ сохта мешавад.
        return Response(json_safe(self._render(payment)), status=201)

    def _transition(self, request, service):
        payload = PaymentTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            payment = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            service(
                payment,
                membership=request.membership,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(payment)))

    @extend_schema(
        tags=["finance-payments"],
        request=PaymentTransitionSerializer,
        responses=PaymentRecordSerializer,
    )
    @action(detail=True, methods=["post"], url_path="post")
    @idempotent("finance_payment_post", required=False)
    def post_payment(self, request, pk=None):
        """``draft -> posted``: пул ба ҳисобномаҳо баста мешавад."""
        return self._transition(request, services_payment.post_payment)

    @extend_schema(
        tags=["finance-payments"],
        request=PaymentTransitionSerializer,
        responses=PaymentRecordSerializer,
    )
    @action(detail=True, methods=["post"])
    def reverse(self, request, pk=None):
        """Сторнои пардохти постшуда — сабаб ҲАТМӢ."""
        return self._transition(request, services_payment.reverse_payment)

    @extend_schema(
        tags=["finance-payments"],
        request=PaymentTransitionSerializer,
        responses=PaymentRecordSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Бекоркунии пардохти ``draft`` — сабаб ҲАТМӢ."""
        return self._transition(request, services_payment.cancel_payment)

    @extend_schema(
        tags=["finance-payments"],
        request=PaymentAllocateSerializer,
        responses=PaymentAllocationSerializer,
    )
    @action(detail=True, methods=["get", "post"])
    def allocations(self, request, pk=None):
        """GET — тақсими ҷорӣ; POST — аз нав навиштани он (танҳо ``draft``)."""
        if request.method == "GET":
            payment = self.get_object()  # tenant scope: cross-tenant -> 404
            existing = PaymentAllocation.objects.for_company(request.company).filter(
                payment=payment
            )
            return Response(json_safe(PaymentAllocationSerializer(existing, many=True).data))

        payload = PaymentAllocateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            payment = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            written = services_payment.allocate(
                payment,
                [dict(row) for row in payload.validated_data["allocations"]],
                actor=request.user,
                membership=request.membership,
                request=request,
            )
        return Response(json_safe(PaymentAllocationSerializer(written, many=True).data), status=201)

    @extend_schema(tags=["finance-payments"], responses=None)
    @action(detail=True, methods=["get"])
    def summary(self, request, pk=None):
        """Ҷамъбасти СЕРВЕР — бе ҳеҷ маълумоти махфӣ."""
        return Response(json_safe(services_payment.payment_summary(self.get_object())))


class PaymentAllocationViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Реестри тақсим — ПУРРА хонданӣ.

    Сатри тақсим танҳо аз худи пардохт таваллуд мешавад. POST/PATCH-и мустақим
    маънои он мебуд, ки ``paid_amount``-и ҳисобнома бе ҳеҷ пардохти воқеӣ
    тағйир ёбад — ва қарзи таъминкунанда аз ҳаракати пул ҷудо мешуд.
    """

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``).
    project_scope_field = "payment__project_id"
    queryset = PaymentAllocation.objects.select_related("payment", "invoice").all()
    serializer_class = PaymentAllocationSerializer
    detail_serializer_class = PaymentAllocationSerializer
    audit_entity = services_payment.ALLOCATION_ENTITY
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
    filterset_fields = ["payment", "invoice"]
    ordering_fields = ["amount", "created_at"]
    ordering = ["created_at"]
