"""Мизи кории КОРМАНД барои 9.3–9.5 — ``/api/v1/customers/…``.

Се қоидаи ҳатмии viewset-ҳои лоиҳа (услуби Phase 6/7/8):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст.
2. **Ҳар mutation бо ``expected_version``** — санҷиш дар дохили ҳамон
   транзаксия, ки менависад (``lock_and_check`` дар қабати сервис).
3. **DELETE = soft-delete** ва танҳо дар ҳолати ҲАНӮЗ БЕТАЪСИР
   (``draft``/``pending``). Шартномаи имзошуда, нақшаи фаъол ва пардохти
   тасдиқшуда нест НАМЕШАВАНД: ҳуҷҷати ҳуқуқӣ ва сатри тавозун бо
   ``DELETE`` нопадид намешаванд — барои онҳо ``cancel``/``reverse`` ҳаст.

*** ЧАРО ТАСДИҚИ ПАРДОХТ ИҶОЗАТИ ҶУДОГОНА ДОРАД ***

``customers.manage_payments`` ба оператори маркази хидматрасонӣ дода мешавад:
ӯ выпискаро ворид мекунад ва тақсим месозад. ``customers.confirm_payments``
бошад амали МОЛИЯВИСТ — маҳз он тавозунро тағйир медиҳад. Як калид барои
ҳарду маънои онро дошт, ки ҳар оператор метавонист қарзи ҳар муштариро сифр
кунад.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.protocols import GenericViewProtocol
from apps.common.utils import safe_json
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_contract, services_installment, services_payment
from .models_contract import (
    CustomerContract,
    CustomerContractDocument,
    CustomerContractStatus,
)
from .models_installment import (
    InstallmentPlan,
    InstallmentPlanStatus,
    InstallmentScheduleItem,
)
from .models_payment import CustomerPayment, CustomerPaymentStatus, PaymentProof
from .serializers_staff_billing import (
    AdjustItemSerializer,
    CancelPlanSerializer,
    ContractApprovalSerializer,
    ContractPartySerializer,
    ContractVersionRequestSerializer,
    CustomerContractCreateSerializer,
    CustomerContractSerializer,
    CustomerContractTransitionSerializer,
    CustomerContractUpdateSerializer,
    CustomerDocumentCreateSerializer,
    CustomerDocumentSerializer,
    CustomerPaymentAllocateSerializer,
    CustomerPaymentCreateSerializer,
    CustomerPaymentSerializer,
    DocumentVisibilitySerializer,
    GenerateScheduleSerializer,
    InstallmentPlanCreateSerializer,
    InstallmentPlanSerializer,
    InstallmentScheduleItemSerializer,
    PaymentProofReviewSerializer,
    PaymentProofSerializer,
    PaymentReasonActionSerializer,
    PaymentVersionActionSerializer,
    PlanVersionActionSerializer,
    RestructureSerializer,
    SetScheduleSerializer,
)

VIEW_PERMISSION = "customers.view"
SENSITIVE_PERMISSION = "customers.view_sensitive"
MANAGE_CONTRACTS = "customers.manage_contracts"
MANAGE_DOCUMENTS = "customers.manage_documents"
MANAGE_INSTALLMENTS = "customers.manage_installments"
MANAGE_PAYMENTS = "customers.manage_payments"
CONFIRM_PAYMENTS = "customers.confirm_payments"

#: Коди «ҳеҷ кас надорад» — action-и ба ``required_permissions``
#: илованашуда бо он ПӮШИДА мемонад (доми Phase 5).
_PERMISSION_DENY_ALL = "customers.__unmapped_action__"

STAFF_TAG = "customers"

# ``GenericViewProtocol`` танҳо барои type checker: бе он mypy даъвати
# ``super().get_serializer_context()``-и mixin-ро «дар синфи асосӣ нест»
# мешуморад (ҳамон қарордоди ``apps/common/mixins.py``).
if TYPE_CHECKING:
    _ViewBase = GenericViewProtocol
else:
    _ViewBase = object


class _PiiContextMixin(_ViewBase):
    """Флаги ``pii_visible`` ЯК БОР дар context — ҳамон ``views_staff_customer``."""

    def get_serializer_context(self) -> dict[str, Any]:
        context = super().get_serializer_context()
        from apps.permissions.services import authz

        context["pii_visible"] = authz.has_permission(
            context.get("membership"), SENSITIVE_PERMISSION
        )
        return context


# =============================================================================
# 9.3 — шартномаҳо
# =============================================================================
class CustomerContractViewSet(
    _PiiContextMixin, AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """CRUD-и шартномаҳои муштарӣ + гузариш + версия."""

    queryset = CustomerContract.objects.select_related(
        "customer", "property", "property__unit", "property__project"
    ).all()
    serializer_class = CustomerContractSerializer
    detail_serializer_class = CustomerContractSerializer
    audit_entity = services_contract.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "contract_type", "customer", "property"]
    search_fields = ["contract_number", "external_number"]
    ordering_fields = ["contract_number", "status", "created_at", "signed_date"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_CONTRACTS,
        "update": MANAGE_CONTRACTS,
        "partial_update": MANAGE_CONTRACTS,
        "destroy": MANAGE_CONTRACTS,
        "transition": MANAGE_CONTRACTS,
        "version": MANAGE_CONTRACTS,
        "parties": MANAGE_CONTRACTS,
        "approve": MANAGE_CONTRACTS,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"update", "partial_update"}:
            return CustomerContractUpdateSerializer
        return CustomerContractSerializer

    @extend_schema(
        tags=[STAFF_TAG],
        request=CustomerContractCreateSerializer,
        responses={201: CustomerContractSerializer},
    )
    @idempotent("customer_contract_create", required=False)
    def create(self, request, *args, **kwargs):
        write = CustomerContractCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        contract = services_contract.create_contract(
            company=request.company,
            customer=write.validated_data["customer"],
            property=write.validated_data["property"],
            contract_type=write.validated_data["contract_type"],
            contract_value=write.validated_data["contract_value"],
            currency=write.validated_data["currency"],
            external_number=write.validated_data["external_number"],
            effective_date=write.validated_data["effective_date"],
            internal_note=write.validated_data["internal_note"],
            actor=request.user,
            request=request,
        )
        body = safe_json(self._render(contract))
        return Response(body, status=201, headers=self.get_success_headers(body))

    def perform_update(self, serializer):
        """Дарвозаи ``ensure_contract_editable`` — ЯГОНА ҷои таҳрири мустақим."""
        services_contract.ensure_contract_editable(serializer.instance)
        super().perform_update(serializer)

    @extend_schema(tags=[STAFF_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            if instance.status != CustomerContractStatus.DRAFT:
                raise err.Conflict(
                    "Танҳо шартномаи лоиҳавӣ нест мешавад — вагарна бекор кунед.",
                    details={"status": instance.status},
                )
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Гузариши ҳолати шартнома",
        request=CustomerContractTransitionSerializer,
        responses={200: CustomerContractSerializer},
    )
    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request, pk=None):
        payload = CustomerContractTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = services_contract.transition_contract(
            contract=self.get_object(),
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            reason=payload.validated_data["reason"],
            signed_date=payload.validated_data["signed_date"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(updated)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Версияи нави шартнома",
        request=ContractVersionRequestSerializer,
        responses={201: CustomerContractSerializer},
    )
    @action(detail=True, methods=["post"], url_path="version")
    def version(self, request, pk=None):
        payload = ContractVersionRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        fresh = services_contract.create_version(
            contract=self.get_object(),
            reason=payload.validated_data["reason"],
            changes=payload.validated_data["changes"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(fresh)), status=201)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Илова кардани тарафи шартнома",
        request=ContractPartySerializer,
        responses={201: CustomerContractSerializer},
    )
    @action(detail=True, methods=["post"], url_path="parties")
    def parties(self, request, pk=None):
        payload = ContractPartySerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        contract = self.get_object()
        services_contract.add_party(
            contract=contract,
            party_role=payload.validated_data["party_role"],
            customer=payload.validated_data["customer"],
            full_name=payload.validated_data["full_name"],
            note=payload.validated_data["note"],
            actor=request.user,
            request=request,
        )
        contract.refresh_from_db()
        return Response(safe_json(self._render(contract)), status=201)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Сабти қарори тасдиқи дохилӣ",
        request=ContractApprovalSerializer,
        responses={201: CustomerContractSerializer},
    )
    @action(detail=True, methods=["post"], url_path="approve")
    @idempotent("customer_contract_decide", required=False)
    def approve(self, request, pk=None):
        payload = ContractApprovalSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        contract = self.get_object()
        services_contract.record_approval(
            contract=contract,
            decision=payload.validated_data["decision"],
            reason=payload.validated_data["reason"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(contract)), status=201)


class CustomerDocumentViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Ҳуҷҷатҳои муштарӣ — боркунӣ, намоён кардан, нест кардан."""

    queryset = CustomerContractDocument.objects.select_related("customer", "contract", "file").all()
    serializer_class = CustomerDocumentSerializer
    detail_serializer_class = CustomerDocumentSerializer
    audit_entity = services_contract.DOCUMENT_ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["document_type", "visibility", "customer", "contract"]
    search_fields = ["title"]
    ordering_fields = ["created_at", "issued_at"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_DOCUMENTS,
        "destroy": MANAGE_DOCUMENTS,
        "visibility": MANAGE_DOCUMENTS,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_TAG],
        request=CustomerDocumentCreateSerializer,
        responses={201: CustomerDocumentSerializer},
    )
    @idempotent("customer_document_create", required=False)
    def create(self, request, *args, **kwargs):
        write = CustomerDocumentCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        document = services_contract.attach_document(
            company=request.company,
            customer=write.validated_data["customer"],
            file=write.validated_data["file"],
            title=write.validated_data["title"],
            document_type=write.validated_data["document_type"],
            visibility=write.validated_data["visibility"],
            contract=write.validated_data["contract"],
            property=write.validated_data["property"],
            issued_at=write.validated_data["issued_at"],
            actor=request.user,
            request=request,
        )
        body = safe_json(self._render(document))
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Тағйири намоёнии ҳуҷҷат",
        request=DocumentVisibilitySerializer,
        responses={200: CustomerDocumentSerializer},
    )
    @action(detail=True, methods=["post"], url_path="visibility")
    def visibility(self, request, pk=None):
        payload = DocumentVisibilitySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = services_contract.set_document_visibility(
            document=self.get_object(),
            visibility=payload.validated_data["visibility"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(updated)))


# =============================================================================
# 9.4 — нақшаҳои қистҳо
# =============================================================================
class InstallmentPlanViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и нақшаи қистҳо + ҷадвал + фаъолсозӣ + реструктуризатсия."""

    queryset = InstallmentPlan.objects.select_related(
        "customer", "property", "property__unit", "contract"
    ).all()
    serializer_class = InstallmentPlanSerializer
    detail_serializer_class = InstallmentPlanSerializer
    audit_entity = services_installment.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["status", "customer", "property", "frequency"]
    search_fields = ["plan_number"]
    ordering_fields = ["plan_number", "status", "created_at", "start_date"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "items": VIEW_PERMISSION,
        "create": MANAGE_INSTALLMENTS,
        "destroy": MANAGE_INSTALLMENTS,
        "generate_schedule": MANAGE_INSTALLMENTS,
        "set_schedule": MANAGE_INSTALLMENTS,
        "activate": MANAGE_INSTALLMENTS,
        "restructure": MANAGE_INSTALLMENTS,
        "cancel": MANAGE_INSTALLMENTS,
        "adjust": MANAGE_INSTALLMENTS,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_TAG],
        request=InstallmentPlanCreateSerializer,
        responses={201: InstallmentPlanSerializer},
    )
    @idempotent("installment_plan_create", required=False)
    def create(self, request, *args, **kwargs):
        write = InstallmentPlanCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        plan = services_installment.create_plan(
            company=request.company,
            customer=write.validated_data["customer"],
            property=write.validated_data["property"],
            contract=write.validated_data["contract"],
            total_amount=write.validated_data["total_amount"],
            down_payment=write.validated_data["down_payment"],
            currency=write.validated_data["currency"],
            frequency=write.validated_data["frequency"],
            start_date=write.validated_data["start_date"],
            note=write.validated_data["note"],
            actor=request.user,
            request=request,
        )
        body = safe_json(self._render(plan))
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            if instance.status != InstallmentPlanStatus.DRAFT:
                raise err.Conflict(
                    "Танҳо нақшаи лоиҳавӣ нест мешавад — вагарна бекор кунед.",
                    details={"status": instance.status},
                )
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Сатрҳои ҷадвали нақша",
        responses={200: InstallmentScheduleItemSerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="items")
    def items(self, request, pk=None):
        plan = self.get_object()
        queryset = (
            InstallmentScheduleItem.objects.for_company(request.company)
            .filter(plan=plan)
            .order_by("sequence")
        )
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = InstallmentScheduleItemSerializer(source, many=True).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Сохтани ҷадвали худкор",
        request=GenerateScheduleSerializer,
        responses={200: InstallmentPlanSerializer},
    )
    @action(detail=True, methods=["post"], url_path="generate-schedule")
    def generate_schedule(self, request, pk=None):
        payload = GenerateScheduleSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        plan = services_installment.generate_schedule(
            plan=self.get_object(),
            count=payload.validated_data["count"],
            first_due_date=payload.validated_data["first_due_date"],
            frequency=payload.validated_data["frequency"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(plan)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Ҷадвали ДАСТӢ (§35)",
        request=SetScheduleSerializer,
        responses={200: InstallmentPlanSerializer},
    )
    @action(detail=True, methods=["post"], url_path="set-schedule")
    def set_schedule(self, request, pk=None):
        payload = SetScheduleSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        plan = services_installment.set_schedule(
            plan=self.get_object(),
            rows=list(payload.validated_data["items"]),
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(plan)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Фаъолсозии нақша",
        request=PlanVersionActionSerializer,
        responses={200: InstallmentPlanSerializer},
    )
    @action(detail=True, methods=["post"], url_path="activate")
    def activate(self, request, pk=None):
        payload = PlanVersionActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        plan = services_installment.activate_plan(
            plan=self.get_object(),
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(plan)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Реструктуризатсияи нақша (v2)",
        request=RestructureSerializer,
        responses={201: InstallmentPlanSerializer},
    )
    @action(detail=True, methods=["post"], url_path="restructure")
    def restructure(self, request, pk=None):
        payload = RestructureSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        fresh = services_installment.restructure_plan(
            plan=self.get_object(),
            reason=payload.validated_data["reason"],
            new_items=list(payload.validated_data["items"]),
            effective_date=payload.validated_data["effective_date"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(fresh)), status=201)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Бекор кардани нақша",
        request=CancelPlanSerializer,
        responses={200: InstallmentPlanSerializer},
    )
    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        payload = CancelPlanSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        plan = services_installment.cancel_plan(
            plan=self.get_object(),
            reason=payload.validated_data["reason"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(plan)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Ислоҳи нуқтавии сатри ҷадвал",
        request=AdjustItemSerializer,
        responses={200: InstallmentScheduleItemSerializer},
    )
    @action(detail=True, methods=["post"], url_path="adjust")
    def adjust(self, request, pk=None):
        payload = AdjustItemSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        plan = self.get_object()
        item = (
            InstallmentScheduleItem.objects.for_company(request.company)
            .filter(pk=payload.validated_data["item"], plan=plan)
            .first()
        )
        if item is None:
            raise err.InstallmentPlanNotFound(
                "Сатри ҷадвал ёфт нашуд.",
                details={"item_id": str(payload.validated_data["item"])},
            )
        updated = services_installment.adjust_schedule_item(
            item=item,
            kind=payload.validated_data["kind"],
            reason=payload.validated_data["reason"],
            due_date=payload.validated_data["due_date"],
            amount=payload.validated_data["amount"],
            effective_date=payload.validated_data["effective_date"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(InstallmentScheduleItemSerializer(updated).data))


# =============================================================================
# 9.5 — пардохтҳо
# =============================================================================
class CustomerPaymentViewSet(
    _PiiContextMixin, AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Сабт, тақсим, тасдиқ, рад ва сторнои пардохти муштарӣ."""

    queryset = CustomerPayment.objects.select_related(
        "customer", "property", "contract", "plan"
    ).all()
    serializer_class = CustomerPaymentSerializer
    detail_serializer_class = CustomerPaymentSerializer
    audit_entity = services_payment.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["status", "method", "customer", "plan", "property"]
    #: ``reference`` дар ҷустуҷӯ ҚАСДАН НЕСТ: вагарна ҳар корманд метавонист
    #: мавҷудияти рақами супоришномаро бе иҷозати ҳассос тасдиқ кунад.
    search_fields = ["payment_number"]
    ordering_fields = ["payment_date", "created_at", "status"]
    ordering = ["-payment_date", "-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_PAYMENTS,
        "destroy": MANAGE_PAYMENTS,
        "allocate": MANAGE_PAYMENTS,
        "reject": MANAGE_PAYMENTS,
        # Ҷудо ва ҚАСДАН — ниг. docstring-и модул.
        "confirm": CONFIRM_PAYMENTS,
        "reverse": CONFIRM_PAYMENTS,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_TAG],
        request=CustomerPaymentCreateSerializer,
        responses={201: CustomerPaymentSerializer},
    )
    @idempotent("customer_payment_create", required=False)
    def create(self, request, *args, **kwargs):
        write = CustomerPaymentCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        payment = services_payment.record_payment(
            company=request.company,
            customer=write.validated_data["customer"],
            amount=write.validated_data["amount"],
            payment_date=write.validated_data["payment_date"],
            method=write.validated_data["method"],
            currency=write.validated_data["currency"],
            reference=write.validated_data["reference"],
            property=write.validated_data["property"],
            contract=write.validated_data["contract"],
            plan=write.validated_data["plan"],
            allocations=self._resolve_allocations(request, write.validated_data["allocations"]),
            auto_allocate=write.validated_data["auto_allocate"],
            notes=write.validated_data["notes"],
            actor=request.user,
            request=request,
        )
        body = safe_json(self._render(payment))
        return Response(body, status=201, headers=self.get_success_headers(body))

    def _resolve_allocations(self, request, rows) -> list[dict[str, Any]]:
        """UUID-ҳои сатрҳоро ба объектҳои ҲАМИН tenant табдил медиҳад."""
        resolved: list[dict[str, Any]] = []
        for row in rows or []:
            item = (
                InstallmentScheduleItem.objects.for_company(request.company)
                .filter(pk=row["item"])
                .first()
            )
            if item is None:
                raise err.InstallmentPlanNotFound(
                    "Сатри ҷадвал ёфт нашуд.", details={"item_id": str(row["item"])}
                )
            resolved.append({"item": item, "amount": row["amount"]})
        return resolved

    @extend_schema(tags=[STAFF_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            if instance.status != CustomerPaymentStatus.PENDING:
                raise err.Conflict(
                    "Танҳо пардохти интизорӣ нест мешавад — вагарна сторно кунед.",
                    details={"status": instance.status},
                )
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Тақсими пардохт ба қистҳо",
        request=CustomerPaymentAllocateSerializer,
        responses={200: CustomerPaymentSerializer},
    )
    @action(detail=True, methods=["post"], url_path="allocate")
    def allocate(self, request, pk=None):
        payload = CustomerPaymentAllocateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        payment = self.get_object()
        if payload.validated_data["auto_allocate"]:
            if payment.plan is None:
                raise err.CustomerPaymentInvalid(
                    "Барои тақсими худкор нақшаи қистҳо лозим аст.",
                    details={"reason": "plan_required"},
                )
            rows = services_payment.plan_auto_allocation(plan=payment.plan, amount=payment.amount)
        else:
            rows = self._resolve_allocations(request, payload.validated_data["allocations"])
        updated = services_payment.set_allocations(
            payment=payment,
            rows=rows,
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(updated)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Тасдиқи пардохт",
        request=PaymentVersionActionSerializer,
        responses={200: CustomerPaymentSerializer},
    )
    @action(detail=True, methods=["post"], url_path="confirm")
    @idempotent("customer_payment_confirm", required=False)
    def confirm(self, request, pk=None):
        payload = PaymentVersionActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = services_payment.confirm_payment(
            payment=self.get_object(),
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(updated)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Рад кардани пардохт",
        request=PaymentReasonActionSerializer,
        responses={200: CustomerPaymentSerializer},
    )
    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        payload = PaymentReasonActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = services_payment.reject_payment(
            payment=self.get_object(),
            reason=payload.validated_data["reason"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(updated)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Сторнои пардохт",
        request=PaymentReasonActionSerializer,
        responses={200: CustomerPaymentSerializer},
    )
    @action(detail=True, methods=["post"], url_path="reverse")
    def reverse(self, request, pk=None):
        payload = PaymentReasonActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = services_payment.reverse_payment(
            payment=self.get_object(),
            reason=payload.validated_data["reason"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(updated)))


class PaymentProofViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Далелҳои пардохти боркардаи муштарӣ — баррасии корманд."""

    queryset = PaymentProof.objects.select_related("customer", "file", "payment").all()
    serializer_class = PaymentProofSerializer
    detail_serializer_class = PaymentProofSerializer
    audit_entity = services_payment.PROOF_ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["status", "customer"]
    ordering_fields = ["created_at", "paid_at_claimed"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "review": MANAGE_PAYMENTS,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Баррасии далели пардохт",
        request=PaymentProofReviewSerializer,
        responses={200: PaymentProofSerializer},
    )
    @action(detail=True, methods=["post"], url_path="review")
    def review(self, request, pk=None):
        payload = PaymentProofReviewSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        updated = services_payment.review_proof(
            proof=self.get_object(),
            decision=payload.validated_data["decision"],
            note=payload.validated_data["review_note"],
            create_payment=payload.validated_data["create_payment"],
            payment=payload.validated_data["payment"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(updated)))
