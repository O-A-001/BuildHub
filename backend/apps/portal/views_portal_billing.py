"""Сарҳади МУШТАРӢ барои 9.3–9.5 — ``/api/v1/portal/…``.

Ҳама viewset-ҳо ТАНҲО ХОНДАН доранд, ба ҷуз ``payment-proofs/``: он ягона
ҷоест, ки муштарӣ чизе менависад — ва он ба тавозун ҲЕҶ таъсир надорад
(``PaymentProof`` танҳо файли эъломшуда аст, тасдиқи молиявӣ кори корманд).

``http_method_names`` дар ҳар синф ошкоро маҳдуд аст, то action-и нав
тасодуфан навиштанро накушояд (дарси ``views_portal_property``).

*** ЧАРО ФИЛТРИ ҲОЛАТ ДАР ``get_queryset`` АСТ, НА ДАР SERIALIZER ***

Шартномаи ``draft`` барои муштарӣ бояд УМУМАН вуҷуд надошта бошад: 404, на
403 ва на «сатри холӣ». Агар филтр дар serializer мебуд, ``retrieve`` сатрро
меёфт ва мавҷудияти онро бо коди статус тасдиқ мекард.
"""

from __future__ import annotations

from typing import Any

from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.utils import json_safe

from . import services_contract, services_installment, services_payment, services_upload
from .mixins import CustomerScopedViewSetMixin
from .models_contract import CustomerContract, CustomerContractDocument
from .models_installment import (
    ACTIVE_SCHEDULE_STATUSES,
    InstallmentPlan,
    InstallmentPlanStatus,
    InstallmentScheduleItem,
)
from .models_payment import CustomerPayment, CustomerReceipt, PaymentProof
from .models_property import CustomerProperty
from .serializers_portal_billing import (
    PortalBalanceSerializer,
    PortalContractDetailSerializer,
    PortalContractListSerializer,
    PortalDocumentDownloadSerializer,
    PortalDocumentSerializer,
    PortalInstallmentPlanSerializer,
    PortalPaymentProofCreateSerializer,
    PortalPaymentProofSerializer,
    PortalPaymentSerializer,
    PortalReceiptSerializer,
    build_contract_detail,
    build_contract_row,
    build_document_row,
    build_payment_row,
    build_plan_row,
    build_proof_row,
)

PORTAL_CONTRACTS_TAG = "portal-contracts"
PORTAL_DOCUMENTS_TAG = "portal-documents"
PORTAL_INSTALLMENTS_TAG = "portal-installments"
PORTAL_PAYMENTS_TAG = "portal-payments"

#: Ҳолатҳои нақша, ки муштарӣ мебинад. ``draft`` ҳанӯз ҳуҷҷати ДОХИЛӢ аст ва
#: ``cancelled`` таърихи дохилист — ҳарду барои муштарӣ вуҷуд надоранд.
CUSTOMER_VISIBLE_PLAN_STATUSES: frozenset[str] = frozenset(
    {
        InstallmentPlanStatus.ACTIVE,
        InstallmentPlanStatus.COMPLETED,
        InstallmentPlanStatus.RESTRUCTURED,
    }
)


class PortalContractViewSet(CustomerScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """``GET /api/v1/portal/contracts/`` ва ``…/{id}/``."""

    queryset = CustomerContract.objects.select_related(
        "property", "property__unit", "property__project", "customer"
    ).all()
    serializer_class = PortalContractListSerializer
    http_method_names = ["get", "head", "options"]
    customer_field = "customer"
    filterset_fields = ["status", "contract_type"]
    ordering_fields = ["created_at", "signed_date"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return services_contract.customer_visible_contracts(super().get_queryset())

    @extend_schema(
        tags=[PORTAL_CONTRACTS_TAG],
        summary="Рӯйхати шартномаҳои муштарӣ",
        responses={200: PortalContractListSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalContractListSerializer(
            [build_contract_row(row) for row in source], many=True
        ).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[PORTAL_CONTRACTS_TAG],
        summary="Тафсилоти шартнома",
        responses={200: PortalContractDetailSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        contract = self.get_object()
        documents = (
            services_contract.customer_visible_documents(
                CustomerContractDocument.objects.for_company(request.company).filter(
                    customer=self.get_customer_profile(), contract=contract
                )
            )
        ).count()
        payload = build_contract_detail(contract, documents_count=documents)
        return Response(json_safe(PortalContractDetailSerializer(payload).data))


class PortalDocumentViewSet(CustomerScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """``GET /api/v1/portal/documents/`` + ``…/{id}/download/``."""

    queryset = CustomerContractDocument.objects.select_related("file", "customer").all()
    serializer_class = PortalDocumentSerializer
    http_method_names = ["get", "head", "options"]
    customer_field = "customer"
    filterset_fields = ["document_type", "contract"]
    ordering_fields = ["created_at", "issued_at"]
    ordering = ["-created_at"]

    def get_queryset(self):
        # ``internal`` барои муштарӣ ВУҶУД НАДОРАД — ниг. docstring-и модул.
        return services_contract.customer_visible_documents(super().get_queryset())

    @extend_schema(
        tags=[PORTAL_DOCUMENTS_TAG],
        summary="Рӯйхати ҳуҷҷатҳои муштарӣ",
        responses={200: PortalDocumentSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalDocumentSerializer([build_document_row(row) for row in source], many=True).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[PORTAL_DOCUMENTS_TAG],
        summary="Тафсилоти ҳуҷҷат",
        responses={200: PortalDocumentSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        return Response(PortalDocumentSerializer(build_document_row(self.get_object())).data)

    @extend_schema(
        tags=[PORTAL_DOCUMENTS_TAG],
        summary="URL-и имзошудаи боргирӣ",
        responses={200: PortalDocumentDownloadSerializer},
    )
    @action(detail=True, methods=["get"], url_path="download")
    def download(self, request, pk=None):
        """URL-и кӯтоҳмуддат — ТАНҲО пас аз санҷиши эгадорӣ.

        ``get_object()`` аллакай ҳам ``for_company``, ҳам
        ``filter(customer=profile)``, ҳам филтри намоёниро гузаштааст: ҳуҷҷати
        муштарии дигар ё ҳуҷҷати ``internal`` то ин ҷо НАМЕРАСАД (404).
        """
        document = self.get_object()
        url = services_contract.document_download_url(document)
        payload = {
            "url": url,
            "expires_in": int(getattr(settings, "FILE_SIGNED_URL_TTL", 300)),
            "filename": getattr(document.file, "original_filename", "") or "",
        }
        # URL дар ҳеҷ log сабт намешавад — ҳатто дар сатҳи debug.
        return Response(PortalDocumentDownloadSerializer(payload).data)


class PortalInstallmentViewSet(CustomerScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """``GET /api/v1/portal/installments/`` — нақша + ҷадвал + ҷамъбаст."""

    queryset = InstallmentPlan.objects.select_related(
        "property", "property__unit", "property__project", "customer"
    ).all()
    serializer_class = PortalInstallmentPlanSerializer
    http_method_names = ["get", "head", "options"]
    customer_field = "customer"
    filterset_fields = ["status"]
    ordering_fields = ["created_at", "start_date"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return super().get_queryset().filter(status__in=sorted(CUSTOMER_VISIBLE_PLAN_STATUSES))

    def _payload(self, plan) -> dict[str, Any]:
        items = (
            InstallmentScheduleItem.objects.for_company_id(plan.company_id)
            .filter(plan=plan, status__in=sorted(ACTIVE_SCHEDULE_STATUSES))
            .order_by("sequence")
        )
        return build_plan_row(plan, summary=services_installment.plan_summary(plan), items=items)

    @extend_schema(
        tags=[PORTAL_INSTALLMENTS_TAG],
        summary="Нақшаҳои қистҳои муштарӣ",
        responses={200: PortalInstallmentPlanSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalInstallmentPlanSerializer(
            [self._payload(plan) for plan in source], many=True
        ).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[PORTAL_INSTALLMENTS_TAG],
        summary="Тафсилоти нақшаи қистҳо",
        responses={200: PortalInstallmentPlanSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        return Response(
            json_safe(PortalInstallmentPlanSerializer(self._payload(self.get_object())).data)
        )


class PortalPaymentViewSet(CustomerScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """``GET /api/v1/portal/payments/`` + ``…/{id}/receipt/`` + ``balance/``."""

    queryset = CustomerPayment.objects.select_related("customer", "property").all()
    serializer_class = PortalPaymentSerializer
    http_method_names = ["get", "head", "options"]
    customer_field = "customer"
    filterset_fields = ["status", "method"]
    ordering_fields = ["payment_date", "created_at"]
    ordering = ["-payment_date", "-created_at"]

    def _receipt_ids(self, payments) -> set[str]:
        return {
            str(pk)
            for pk in CustomerReceipt.objects.for_company(self.request.company)
            .filter(payment__in=[row.pk for row in payments])
            .values_list("payment_id", flat=True)
        }

    @extend_schema(
        tags=[PORTAL_PAYMENTS_TAG],
        summary="Пардохтҳои муштарӣ",
        responses={200: PortalPaymentSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = list(page if page is not None else queryset)
        receipts = self._receipt_ids(source)
        data = PortalPaymentSerializer(
            [build_payment_row(row, has_receipt=str(row.pk) in receipts) for row in source],
            many=True,
        ).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[PORTAL_PAYMENTS_TAG],
        summary="Тафсилоти пардохт",
        responses={200: PortalPaymentSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        payment = self.get_object()
        receipts = self._receipt_ids([payment])
        return Response(
            PortalPaymentSerializer(
                build_payment_row(payment, has_receipt=str(payment.pk) in receipts)
            ).data
        )

    @extend_schema(
        tags=[PORTAL_PAYMENTS_TAG],
        summary="Расиди пардохт (барои чоп)",
        responses={200: PortalReceiptSerializer},
    )
    @action(detail=True, methods=["get"], url_path="receipt")
    def receipt(self, request, pk=None):
        """Расид ТАНҲО барои пардохти тасдиқшуда.

        Расид ҳангоми тасдиқ ХУДКОР дода мешавад (ниг. ``confirm_payment``):
        ин ҷо он танҳо хонда мешавад, то муштарӣ рақами ҳуҷҷатро сарф карда
        натавонад.
        """
        payment = self.get_object()
        receipt = (
            CustomerReceipt.objects.for_company(request.company).filter(payment=payment).first()
        )
        if receipt is None:
            raise err.CustomerDocumentNotFound(
                "Барои ин пардохт расид дода нашудааст.",
                details={"payment_id": str(payment.pk), "status": payment.status},
            )
        document = services_payment.receipt_document(receipt)
        return Response(json_safe(PortalReceiptSerializer(document).data))


class PortalBalanceViewSet(CustomerScopedViewSetMixin, viewsets.GenericViewSet):
    """``GET /api/v1/portal/balance/`` — тавозун аз СЕРВЕР (§42).

    Viewset аст, на ``APIView``, то ``CustomerScopedViewSetMixin`` ҳамон
    дарвозаи ягона (``IsCustomerMembership`` + ҳалли профил) бошад.
    ``queryset`` танҳо барои қарордоди ``GenericViewSet`` лозим аст ва ҳеҷ
    гоҳ list намешавад.
    """

    queryset = CustomerProperty.objects.all()
    serializer_class = PortalBalanceSerializer
    http_method_names = ["get", "head", "options"]
    customer_field = "customer"

    @extend_schema(
        tags=[PORTAL_PAYMENTS_TAG],
        summary="Тавозуни муштарӣ",
        responses={200: PortalBalanceSerializer},
    )
    def list(self, request, *args, **kwargs):
        profile = self.get_customer_profile()
        balance = services_payment.customer_balance(profile)
        return Response(json_safe(PortalBalanceSerializer(balance).data))


class PortalPaymentProofViewSet(
    CustomerScopedViewSetMixin,
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """``GET/POST /api/v1/portal/payment-proofs/``.

    ЯГОНА ҷои навиштани муштарӣ дар ин домен. ``PUT``/``PATCH``/``DELETE``
    ҚАСДАН нестанд: далели фиристодашуда таърих аст ва таҳрири он маънои
    иваз кардани ҳуҷҷатеро дошт, ки корманд аллакай дида истодааст.
    """

    queryset = PaymentProof.objects.select_related("file", "customer").all()
    serializer_class = PortalPaymentProofSerializer
    http_method_names = ["get", "post", "head", "options"]
    customer_field = "customer"
    filterset_fields = ["status"]
    ordering_fields = ["created_at"]
    ordering = ["-created_at"]

    @extend_schema(
        tags=[PORTAL_PAYMENTS_TAG],
        summary="Далелҳои пардохти муштарӣ",
        responses={200: PortalPaymentProofSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalPaymentProofSerializer(
            [build_proof_row(row) for row in source], many=True
        ).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[PORTAL_PAYMENTS_TAG],
        summary="Тафсилоти далели пардохт",
        responses={200: PortalPaymentProofSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        return Response(PortalPaymentProofSerializer(build_proof_row(self.get_object())).data)

    @extend_schema(
        tags=[PORTAL_PAYMENTS_TAG],
        summary="Боркунии далели пардохт",
        request=PortalPaymentProofCreateSerializer,
        responses={201: PortalPaymentProofSerializer},
    )
    def create(self, request, *args, **kwargs):
        profile = self.get_customer_profile()
        write = PortalPaymentProofCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)

        link = None
        property_id = write.validated_data.get("property")
        if property_id is not None:
            # Эгадорӣ ҲАМИН ҶО санҷида мешавад: объекти муштарии дигар ба
            # queryset намеояд ва 404 медиҳад, на 403.
            link = (
                CustomerProperty.objects.for_company(request.company)
                .filter(pk=property_id, customer=profile)
                .first()
            )
            if link is None:
                raise err.CustomerPropertyNotFound()

        # *** ЧАРО САНҶИШИ ФАЙЛ ИН ҶО (ислоҳи Phase 9.8) ***
        # ``TenantPrimaryKeyRelatedField`` файлро танҳо дар доираи ширкат
        # маҳдуд мекунад. Вале дар як ширкат даҳҳо муштарӣ ҳастанд ва бе
        # санҷиши ``uploaded_by`` муштарии A метавонист ID-и файли муштарии
        # B-ро тахмин зада, расиди ӯро ҳамчун далели ХУДИ худ пешниҳод кунад.
        proof_file = services_upload.ensure_customer_file(
            company=request.company,
            user=request.user,
            file=write.validated_data["file"],
            categories=frozenset({services_upload.CATEGORY_PAYMENT_PROOF}),
        )
        proof = services_payment.submit_proof(
            company=request.company,
            customer=profile,
            file=proof_file,
            amount_claimed=write.validated_data["amount_claimed"],
            paid_at_claimed=write.validated_data["paid_at_claimed"],
            property=link,
            actor=request.user,
            request=request,
        )
        return Response(
            json_safe(PortalPaymentProofSerializer(build_proof_row(proof)).data), status=201
        )
