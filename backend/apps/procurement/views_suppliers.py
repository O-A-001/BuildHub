"""API-и таъминкунандагон (Phase 6.2).

Се қоидаи ҳатмии viewset-ҳои лоиҳа (ҳамон услуби 6.3/W1):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст — action-и фаромӯшшуда
   пӯшида мемонад, на кушода.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update`` меравад.**
3. **DELETE = soft-delete бо version**; барои Supplier он танҳо то пайдо
   шудани ҳуҷҷат/шартнома иҷозат аст — баъд роҳи ягона бойгонист.

*** PII ***

Дар list/retrieve-и оддӣ рақами ҳисоб МАСКшуда меояд (nested serializer).
Шакли пурра танҳо аз ``GET/POST /suppliers/<id>/bank-details/`` бо
``procurement.manage``. Audit-и сохтани реквизит низ танҳо шакли маскшударо
сабт мекунад — рақами пурра ба ҳеҷ log намеравад.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_suppliers
from .models_suppliers import (
    Supplier,
    SupplierAddress,
    SupplierBankDetail,
    SupplierCategory,
    SupplierContact,
    SupplierContract,
    SupplierDocument,
    SupplierEvaluation,
)
from .serializers_suppliers import (
    SupplierAddressSerializer,
    SupplierBankDetailFullSerializer,
    SupplierBankDetailWriteSerializer,
    SupplierCategorySerializer,
    SupplierContactSerializer,
    SupplierContractSerializer,
    SupplierDocumentSerializer,
    SupplierEvaluationSerializer,
    SupplierSerializer,
    SupplierTransitionSerializer,
    SupplierWriteSerializer,
)

VIEW_PERMISSION = "procurement.view"
MANAGE_PERMISSION = "procurement.manage"
APPROVE_PERMISSION = "procurement.approve"

#: Коди «ҳеҷ кас надорад» — ниг. шарҳи модул (ҳамон доми Phase 5).
_PERMISSION_DENY_ALL = "procurement.__unmapped_action__"

_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_PERMISSION,
    "update": MANAGE_PERMISSION,
    "partial_update": MANAGE_PERMISSION,
    "destroy": MANAGE_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}


class _SupplierChildViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и умумии сатрҳои тобеи Supplier: tenant-scope, version, audit."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
    required_permissions = _CRUD_PERMISSIONS
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def check_destroy_allowed(self, instance) -> None:
        """Hook — синфи мушаххас метавонад ҳазфро маҳдуд кунад."""

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            self.check_destroy_allowed(instance)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class SupplierCategoryViewSet(_SupplierChildViewSet):
    queryset = SupplierCategory.objects.all()
    serializer_class = SupplierCategorySerializer
    audit_entity = "supplier_category"
    filterset_fields: list[str] = []
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]


class SupplierViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Таъминкунанда: CRUD + гузаришҳои ҳолат + реквизити бонкӣ.

    Ҳолат танҳо аз action-ҳо тағйир меёбад; PATCH-и одӣ statusро намебинад
    (write serializer онро надорад) — матритсаи гузариш дар қабати service
    ягона нуқтаи ҳақиқат аст.
    """

    queryset = Supplier.objects.prefetch_related("categories", "bank_details").all()
    serializer_class = SupplierSerializer
    detail_serializer_class = SupplierSerializer
    audit_entity = "supplier"
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "categories", "risk_status"]
    search_fields = ["supplier_code", "legal_name", "display_name", "tax_id"]
    ordering_fields = ["supplier_code", "legal_name", "status", "rating", "created_at"]
    ordering = ["supplier_code"]
    required_permissions = {
        **_CRUD_PERMISSIONS,
        "submit_for_review": MANAGE_PERMISSION,
        # Тасдиқ ваколати молиявист — manage кофӣ НЕСТ (ниг. permissions).
        "approve": APPROVE_PERMISSION,
        "suspend": MANAGE_PERMISSION,
        "block": MANAGE_PERMISSION,
        "archive": MANAGE_PERMISSION,
        "bank_details": MANAGE_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return SupplierWriteSerializer
        return SupplierSerializer

    @extend_schema(
        tags=["procurement-suppliers"],
        request=SupplierWriteSerializer,
        responses=SupplierSerializer,
    )
    @idempotent("supplier_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        categories = data.pop("categories", None)
        supplier = services_suppliers.create_supplier(
            request.company,
            actor=request.user,
            categories=categories,
            request=request,
            **data,
        )
        # ``json_safe``: ҷавоб метавонад дар IdempotencyRecord (JSONField) захира
        # шавад — UUID/Decimal-ҳои хоми serializer он ҷо TypeError медоданд.
        # Ин ҷо ``safe_json`` (ниқоби аудит) НЕСТ: он ``code``-и таъминкунандаро
        # ба ``***`` табдил медод ва такрори идемпотентӣ маълумоти ДИГАР медод.
        rendered = json_safe(self._render(supplier))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            services_suppliers.check_destroy_allowed(instance)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- гузаришҳои ҳолат -----------------------------------------------------
    def _transition(self, request, new_status: str):
        payload = SupplierTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reason = payload.validated_data.get("reason", "")
        expected = payload.validated_data["expected_version"]
        with transaction.atomic():
            supplier = self.locked_instance(expected_version=expected)
            if new_status == Supplier.Status.ARCHIVED:
                services_suppliers.archive_supplier(
                    supplier, membership=request.membership, reason=reason, request=request
                )
            else:
                services_suppliers.transition(
                    supplier,
                    new_status,
                    membership=request.membership,
                    reason=reason,
                    request=request,
                )
        # Ҳамон сабаби ``json_safe``-и create: submit-for-review idempotent аст
        # ва ҷавобаш ба JSONField-и IdempotencyRecord меравад.
        return Response(json_safe(self._render(supplier)))

    @extend_schema(
        tags=["procurement-suppliers"],
        request=SupplierTransitionSerializer,
        responses=SupplierSerializer,
    )
    @action(detail=True, methods=["post"], url_path="submit-for-review")
    @idempotent("supplier_submit_review", required=False)
    def submit_for_review(self, request, pk=None):
        return self._transition(request, Supplier.Status.PENDING_REVIEW)

    @extend_schema(
        tags=["procurement-suppliers"],
        request=SupplierTransitionSerializer,
        responses=SupplierSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        """pending_review -> approved (бо занҷири тасдиқ, агар policy бошад)
        ё suspended -> approved (реактиватсия)."""
        return self._transition(request, Supplier.Status.APPROVED)

    @extend_schema(
        tags=["procurement-suppliers"],
        request=SupplierTransitionSerializer,
        responses=SupplierSerializer,
    )
    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        return self._transition(request, Supplier.Status.SUSPENDED)

    @extend_schema(
        tags=["procurement-suppliers"],
        request=SupplierTransitionSerializer,
        responses=SupplierSerializer,
    )
    @action(detail=True, methods=["post"])
    def block(self, request, pk=None):
        return self._transition(request, Supplier.Status.BLOCKED)

    @extend_schema(
        tags=["procurement-suppliers"],
        request=SupplierTransitionSerializer,
        responses=SupplierSerializer,
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        return self._transition(request, Supplier.Status.ARCHIVED)

    # --- PII: реквизити бонкӣ --------------------------------------------------
    @extend_schema(
        tags=["procurement-suppliers"],
        request=SupplierBankDetailWriteSerializer,
        responses=SupplierBankDetailFullSerializer(many=True),
    )
    @action(detail=True, methods=["get", "post"], url_path="bank-details")
    def bank_details(self, request, pk=None):
        """Шакли ПУРРАИ реквизитҳо — танҳо бо ``procurement.manage``.

        GET рӯйхати пурраро медиҳад; POST реквизити нав месозад. Audit танҳо
        рақами МАСКшударо сабт мекунад — рақами пурра ба ҳеҷ log намеравад.
        """
        supplier = self.get_object()
        if request.method == "GET":
            rows = SupplierBankDetail.objects.for_company(request.company).filter(supplier=supplier)
            return Response(SupplierBankDetailFullSerializer(rows, many=True).data)

        write = SupplierBankDetailWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        row = SupplierBankDetail.objects.create(
            company=request.company,
            supplier=supplier,
            created_by=request.user,
            updated_by=request.user,
            **write.validated_data,
        )
        self._record(
            "bank_detail_added",
            supplier,
            new={
                "bank_name": row.bank_name,
                "account_number": services_suppliers.mask_account(row.account_number),
            },
            severity="notice",
        )
        return Response(
            SupplierBankDetailFullSerializer(row).data, status=http_status.HTTP_201_CREATED
        )


class SupplierContactViewSet(_SupplierChildViewSet):
    queryset = SupplierContact.objects.select_related("supplier").all()
    serializer_class = SupplierContactSerializer
    audit_entity = "supplier_contact"
    filterset_fields = ["supplier", "is_primary"]
    search_fields = ["name", "phone", "email"]
    ordering_fields = ["name", "created_at"]
    ordering = ["-is_primary", "name"]


class SupplierAddressViewSet(_SupplierChildViewSet):
    queryset = SupplierAddress.objects.select_related("supplier").all()
    serializer_class = SupplierAddressSerializer
    audit_entity = "supplier_address"
    filterset_fields = ["supplier", "kind"]
    search_fields = ["address_line", "city"]
    ordering_fields = ["created_at"]
    ordering = ["kind", "created_at"]


class SupplierDocumentViewSet(_SupplierChildViewSet):
    queryset = SupplierDocument.objects.select_related("supplier", "file").all()
    serializer_class = SupplierDocumentSerializer
    audit_entity = "supplier_document"
    filterset_fields = ["supplier", "kind"]
    search_fields = ["title"]
    ordering_fields = ["created_at", "expires_at"]
    ordering = ["-created_at"]


class SupplierEvaluationViewSet(_SupplierChildViewSet):
    queryset = SupplierEvaluation.objects.select_related("supplier").all()
    serializer_class = SupplierEvaluationSerializer
    audit_entity = "supplier_evaluation"
    filterset_fields = ["supplier", "period", "manual"]
    search_fields: list[str] = []
    ordering_fields = ["created_at", "period"]
    ordering = ["-created_at"]


class SupplierContractViewSet(_SupplierChildViewSet):
    queryset = SupplierContract.objects.select_related("supplier", "file").all()
    serializer_class = SupplierContractSerializer
    audit_entity = "supplier_contract"
    filterset_fields = ["supplier", "status"]
    search_fields = ["contract_number"]
    ordering_fields = ["start_date", "contract_number", "created_at"]
    ordering = ["-start_date", "contract_number"]
