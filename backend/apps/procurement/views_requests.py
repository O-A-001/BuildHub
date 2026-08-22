"""API-и PR/RFQ/Quotation (Phase 6.5 — Agent P).

Се қоидаи ҳатмии viewset-ҳои лоиҳа (ҳамон услуби W1/W2):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update`` меравад** — аз ҷумла award, ки маҳз бо қулфи RFQ
   concurrency-safe мешавад.
3. **DELETE = soft-delete бо version** ва танҳо барои ҳуҷҷати draft.

Мутатсияи сатрҳои PR волидайнро ҲАМЕША зери қулф мегирад ва пас аз тағйир
``apply_line_change`` ҳуҷҷатро ошкоро ба draft бармегардонад (approval
invalidated) + ҷамъро аз нав ҳисоб мекунад.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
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

from . import services_requests
from .models_requests import (
    MaterialRequirement,
    PurchaseRequest,
    PurchaseRequestLine,
    RequestForQuotation,
    SupplierQuotation,
    SupplierQuotationLine,
)
from .serializers_requests import (
    MaterialRequirementSerializer,
    ProcurementTransitionSerializer,
    PurchaseRequestCreateSerializer,
    PurchaseRequestLineSerializer,
    PurchaseRequestSerializer,
    PurchaseRequestUpdateSerializer,
    RFQAwardSerializer,
    RFQCreateSerializer,
    RFQRecordResponseSerializer,
    RFQSerializer,
    SupplierQuotationCreateSerializer,
    SupplierQuotationSerializer,
)

VIEW_PERMISSION = "procurement.view"
REQUEST_PERMISSION = "procurement.request"
MANAGE_PERMISSION = "procurement.manage"
APPROVE_PERMISSION = "procurement.approve"
CANCEL_PERMISSION = "procurement.cancel"

#: Коди «ҳеҷ кас надорад» — action-и фаромӯшшуда пӯшида мемонад.
_PERMISSION_DENY_ALL = "procurement.__unmapped_action__"

#: CRUD барои ҳуҷҷатҳои дархосткунанда (прораб метавонад созад).
_REQUEST_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": REQUEST_PERMISSION,
    "update": REQUEST_PERMISSION,
    "partial_update": REQUEST_PERMISSION,
    "destroy": REQUEST_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}

#: CRUD барои ҳуҷҷатҳои идорашаванда (RFQ/нархнома).
_MANAGE_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_PERMISSION,
    "update": MANAGE_PERMISSION,
    "partial_update": MANAGE_PERMISSION,
    "destroy": MANAGE_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}


class _ProcurementChildViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и умумӣ: tenant-scope, version, audit, soft-delete (услуби W2)."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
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


class MaterialRequirementViewSet(ProjectScopedViewSetMixin, _ProcurementChildViewSet):
    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``). FK ихтиёрист —
    #: талаботи БЕ лоиҳа захираи умумиширкатист (пуркунии анбори марказӣ) ва
    #: ба ҳама дида мешавад, ҳамон тавре ки ``finance.CostCenter``.
    project_scope_field = "project_id"
    project_scope_nullable = True

    queryset = MaterialRequirement.objects.select_related("material", "unit").all()
    serializer_class = MaterialRequirementSerializer
    audit_entity = "material_requirement"
    required_permissions = _REQUEST_CRUD_PERMISSIONS
    filterset_fields = ["status", "project", "material", "priority", "source"]
    search_fields = ["specification"]
    ordering_fields = ["required_date", "priority", "created_at"]
    ordering = ["-created_at"]


class PurchaseRequestViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """PR: create бо сатрҳои nested + гузаришҳои lifecycle.

    Ҳолат танҳо аз action-ҳо тағйир меёбад; PATCH-и одӣ statusро намебинад
    ва танҳо дар draft/rejected иҷозат аст.
    """

    #: Доираи лоиҳа (ниг. ``ProjectScopedViewSetMixin``). Дар стеки зинда то
    #: ин ислоҳ ``/procurement/purchase-requests/`` барои соҳиб, мудири лоиҳа
    #: ва корбари БЕ ягон таъинот ЯК ХЕЛ рӯйхат медод.
    project_scope_field = "project_id"
    project_scope_nullable = True

    queryset = PurchaseRequest.objects.prefetch_related("lines").all()
    serializer_class = PurchaseRequestSerializer
    detail_serializer_class = PurchaseRequestSerializer
    audit_entity = services_requests.PR_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "project", "priority"]
    search_fields = ["number"]
    ordering_fields = ["number", "required_date", "status", "created_at"]
    ordering = ["-created_at"]
    required_permissions = {
        **_REQUEST_CRUD_PERMISSIONS,
        "submit": REQUEST_PERMISSION,
        # Тасдиқу рад ваколати молиявист — manage кофӣ НЕСТ.
        "approve": APPROVE_PERMISSION,
        "reject": APPROVE_PERMISSION,
        "cancel": CANCEL_PERMISSION,
        "close": MANAGE_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return PurchaseRequestCreateSerializer
        if self.action in {"update", "partial_update"}:
            return PurchaseRequestUpdateSerializer
        return PurchaseRequestSerializer

    @extend_schema(
        tags=["procurement-requests"],
        request=PurchaseRequestCreateSerializer,
        responses=PurchaseRequestSerializer,
    )
    @idempotent("purchase_request_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        lines = [dict(line) for line in data.pop("lines", [])]
        with transaction.atomic():
            request_doc = services_requests.create_purchase_request(
                request.company, actor=request.user, lines=lines, request=request, **data
            )
        rendered = json_safe(self._render(request_doc))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def update(self, request, *args, **kwargs):
        """Header танҳо дар draft/rejected — вагарна 422 (на хомӯшона)."""
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            if instance.status not in {
                PurchaseRequest.Status.DRAFT,
                PurchaseRequest.Status.REJECTED,
            }:
                raise err.PurchaseRequestTransitionInvalid(
                    "Дархост дар ин ҳолат таҳрир намешавад.",
                    details={"request_id": str(instance.pk), "status": instance.status},
                )
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            self.perform_update(write)
            data = self._render(write.instance)
        return Response(data)

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            if instance.status != PurchaseRequest.Status.DRAFT:
                raise err.Conflict(
                    "Танҳо дархости draft ҳазф мешавад — боқимондаро бекор кунед.",
                    details={"status": instance.status},
                )
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- lifecycle -----------------------------------------------------------
    def _transition(self, request, service, *, reason_from_payload: bool = True):
        payload = ProcurementTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reason = payload.validated_data.get("reason", "")
        expected = payload.validated_data["expected_version"]
        with transaction.atomic():
            request_doc = self.locked_instance(expected_version=expected)
            kwargs = {"membership": request.membership, "request": request}
            if reason_from_payload:
                kwargs["reason"] = reason
            service(request_doc, **kwargs)
        return Response(json_safe(self._render(request_doc)))

    @extend_schema(
        tags=["procurement-requests"],
        request=ProcurementTransitionSerializer,
        responses=PurchaseRequestSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("purchase_request_submit", required=False)
    def submit(self, request, pk=None):
        return self._transition(
            request, services_requests.submit_request, reason_from_payload=False
        )

    @extend_schema(
        tags=["procurement-requests"],
        request=ProcurementTransitionSerializer,
        responses=PurchaseRequestSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("purchase_request_approve", required=False)
    def approve(self, request, pk=None):
        return self._transition(request, services_requests.approve_request)

    @extend_schema(
        tags=["procurement-requests"],
        request=ProcurementTransitionSerializer,
        responses=PurchaseRequestSerializer,
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._transition(request, services_requests.reject_request)

    @extend_schema(
        tags=["procurement-requests"],
        request=ProcurementTransitionSerializer,
        responses=PurchaseRequestSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, services_requests.cancel_request)

    @extend_schema(
        tags=["procurement-requests"],
        request=ProcurementTransitionSerializer,
        responses=PurchaseRequestSerializer,
    )
    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        return self._transition(request, services_requests.close_request)


class PurchaseRequestLineViewSet(ProjectScopedViewSetMixin, _ProcurementChildViewSet):
    """Сатрҳои PR: ҳар mutation волидайнро қулф карда, ба draft бармегардонад."""

    #: Роҳи ВОБАСТА то лоиҳа — сатр майдони худ надорад.
    project_scope_field = "request__project_id"
    project_scope_nullable = True

    queryset = PurchaseRequestLine.objects.select_related("request", "material", "unit").all()
    serializer_class = PurchaseRequestLineSerializer
    audit_entity = "purchase_request_line"
    required_permissions = _REQUEST_CRUD_PERMISSIONS
    filterset_fields = ["request", "material"]
    search_fields: list[str] = []
    ordering_fields = ["created_at"]
    ordering = ["created_at"]

    def _locked_parent(self, parent: PurchaseRequest) -> PurchaseRequest:
        return (
            PurchaseRequest.objects.for_company(self.request.company)
            .order_by()
            .select_for_update()
            .get(pk=parent.pk)
        )

    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        with transaction.atomic():
            parent = self._locked_parent(write.validated_data["request"])
            services_requests.ensure_lines_editable(parent)
            self.perform_create(write)
            services_requests.apply_line_change(
                parent, membership=request.membership, request=request
            )
        data = self._render(write.instance)
        return Response(data, status=201, headers=self.get_success_headers(data))

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            parent = self._locked_parent(instance.request)
            services_requests.ensure_lines_editable(parent)
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            new_parent = write.validated_data.get("request")
            if new_parent is not None and new_parent.pk != parent.pk:
                raise err.ValidationError(
                    "Сатр ба дархости дигар кӯчонида намешавад.",
                    details={"field": "request"},
                )
            self.perform_update(write)
            services_requests.apply_line_change(
                parent, membership=request.membership, request=request
            )
            data = self._render(write.instance)
        return Response(data)

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            parent = self._locked_parent(instance.request)
            services_requests.ensure_lines_editable(parent)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
            services_requests.apply_line_change(
                parent, membership=request.membership, request=request
            )
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class RFQViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """RFQ: create бо сатрҳо/даъватҳо, issue, record-response, award, comparison.

    Award маҳз аз рӯи қулфи RFQ concurrency-safe аст: ду award-и ҳамзамон
    паси ҳам мегузаранд ва дуюмӣ ҷамъи awarded-и наверо мебинад (over-award
    422). Comparison ТАНҲО маълумот аст — auto-award вуҷуд надорад.

    *** ЧАРО ИН ҶО ``ProjectScopedViewSetMixin`` НЕСТ ***

    ``RequestForQuotation`` ченаки лоиҳа НАДОРАД: он ҳуҷҷати ХАРИДИ ширкат
    аст ва як RFQ метавонад сатрҳои чанд дархости лоиҳаҳои гуногунро якҷоя
    кунад (маҳз барои ҳамин нархи беҳтар мегирад). Ягона роҳи ғайримустақим
    ``lines__source_request_line__request__project_id`` мебуд — ва он ду
    камбудӣ меовард: (1) FK ихтиёрист, яъне RFQ-и мустақим (бе PR) ҳамеша
    берун мемонд; (2) JOIN-и many-to-one рӯйхатро fan-out мекард ва
    ``ProjectScopedViewSetMixin`` ``.distinct()`` намегузорад — як RFQ дар
    саҳифа чанд бор пайдо мешуд. Ин ҳолатро mixin ифода карда наметавонад,
    бинобар ин ин ҷо ҚАСДАН доира нест ва ин холигоҳи ҲУҶҶАТШУДА аст.
    Маълумоти ҳассоси лоиҳа (нарх/маблағи он лоиҳа) дар PR ва PO аст —
    ҳарду доира гирифтаанд.
    """

    queryset = RequestForQuotation.objects.prefetch_related("lines", "suppliers__supplier").all()
    serializer_class = RFQSerializer
    detail_serializer_class = RFQSerializer
    audit_entity = services_requests.RFQ_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["status"]
    search_fields = ["number"]
    ordering_fields = ["number", "status", "created_at"]
    ordering = ["-created_at"]
    required_permissions = {
        **_MANAGE_CRUD_PERMISSIONS,
        "issue": MANAGE_PERMISSION,
        "record_response": MANAGE_PERMISSION,
        "award": MANAGE_PERMISSION,
        "comparison": VIEW_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return RFQCreateSerializer
        return RFQSerializer

    @extend_schema(tags=["procurement-rfq"], request=RFQCreateSerializer, responses=RFQSerializer)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        lines = [dict(line) for line in data.pop("lines", [])]
        suppliers = data.pop("suppliers", [])
        with transaction.atomic():
            rfq = services_requests.create_rfq(
                request.company,
                actor=request.user,
                lines=lines,
                suppliers=suppliers,
                request=request,
                **data,
            )
        rendered = json_safe(self._render(rfq))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def check_destroy_allowed(self, instance) -> None:
        if instance.status != RequestForQuotation.Status.DRAFT:
            raise err.Conflict(
                "Танҳо RFQ-и draft ҳазф мешавад.", details={"status": instance.status}
            )

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            self.check_destroy_allowed(instance)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=["procurement-rfq"],
        request=ProcurementTransitionSerializer,
        responses=RFQSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("rfq_issue", required=False)
    def issue(self, request, pk=None):
        payload = ProcurementTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            rfq = self.locked_instance(expected_version=payload.validated_data["expected_version"])
            services_requests.issue_rfq(rfq, membership=request.membership, request=request)
        return Response(json_safe(self._render(rfq)))

    @extend_schema(
        tags=["procurement-rfq"],
        request=RFQRecordResponseSerializer,
        responses=RFQSerializer,
    )
    @action(detail=True, methods=["post"], url_path="record-response")
    def record_response(self, request, pk=None):
        payload = RFQRecordResponseSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            rfq = self.locked_instance(expected_version=payload.validated_data["expected_version"])
            services_requests.record_response(
                rfq,
                membership=request.membership,
                supplier=payload.validated_data["supplier"],
                quotation=payload.validated_data.get("quotation"),
                request=request,
            )
        return Response(json_safe(self._render(rfq)))

    @extend_schema(tags=["procurement-rfq"], request=RFQAwardSerializer, responses=RFQSerializer)
    @action(detail=True, methods=["post"])
    @idempotent("rfq_award", required=False)
    def award(self, request, pk=None):
        payload = RFQAwardSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            rfq = self.locked_instance(expected_version=payload.validated_data["expected_version"])
            orders = services_requests.award_rfq(
                rfq,
                membership=request.membership,
                selections=[dict(item) for item in payload.validated_data["selections"]],
                warehouse=payload.validated_data["warehouse"],
                request=request,
            )
        return Response(
            json_safe(
                {
                    "rfq": self._render(rfq),
                    # Танҳо маълумоти асосии PO — намояндагии пурра дар
                    # /purchase-orders/ аст (вобастагии яктарафа нигоҳ дошта шуд).
                    "orders": [
                        {
                            "id": str(order.pk),
                            "number": order.number,
                            "supplier": str(order.supplier_id),
                            "status": order.status,
                            "total_amount": str(order.total_amount),
                        }
                        for order in orders
                    ],
                }
            )
        )

    @extend_schema(tags=["procurement-rfq"])
    @action(detail=True, methods=["get"])
    def comparison(self, request, pk=None):
        """Ҷадвали муқоиса — read-only, score-и шаффоф, ҳеҷ auto-award."""
        rfq = self.get_object()
        return Response(services_requests.build_comparison(rfq))


class SupplierQuotationViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Нархномаҳо: create бо сатрҳо; ҳолат аз флоуи RFQ идора мешавад.

    Доираи лоиҳа НЕСТ бо ҳамон сабаби ``RFQViewSet`` (ниг. docstring-и он):
    нархнома ҷавоби таъминкунанда ба RFQ аст ва ба лоиҳа не, балки ба RFQ
    баста мешавад.
    """

    queryset = (
        SupplierQuotation.objects.select_related("rfq", "supplier").prefetch_related("lines").all()
    )
    serializer_class = SupplierQuotationSerializer
    detail_serializer_class = SupplierQuotationSerializer
    audit_entity = services_requests.QUOTATION_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["rfq", "supplier", "status"]
    search_fields = ["quotation_number"]
    ordering_fields = ["quote_date", "total", "created_at"]
    ordering = ["-created_at"]
    required_permissions = _MANAGE_CRUD_PERMISSIONS

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return SupplierQuotationCreateSerializer
        return SupplierQuotationSerializer

    @extend_schema(
        tags=["procurement-rfq"],
        request=SupplierQuotationCreateSerializer,
        responses=SupplierQuotationSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        lines = [dict(line) for line in data.pop("lines", [])]
        with transaction.atomic():
            quotation = SupplierQuotation.objects.create(
                company=request.company,
                created_by=request.user,
                updated_by=request.user,
                **data,
            )
            for line in lines:
                SupplierQuotationLine.objects.create(
                    company=request.company,
                    quotation=quotation,
                    created_by=request.user,
                    updated_by=request.user,
                    **line,
                )
            services_requests.recalc_quotation(quotation)
        self._record("created", quotation, severity="notice")
        rendered = json_safe(self._render(quotation))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def check_destroy_allowed(self, instance) -> None:
        if instance.status != SupplierQuotation.Status.DRAFT:
            raise err.Conflict(
                "Танҳо нархномаи draft ҳазф мешавад.", details={"status": instance.status}
            )

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            self.check_destroy_allowed(instance)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)
