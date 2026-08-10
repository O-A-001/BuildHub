"""Супоридан ва кафолат дар портали МУШТАРӢ (Phase 9.8).

``/api/v1/portal/handover/`` — ТАНҲО хониш + як амали ``accept/``.
``/api/v1/portal/warranty/`` — хониш + сохтани даъво + васли далел.

*** ЧАРО МУШТАРӢ ГУЗАРИШИ ДИГАР НАДОРАД ***

Ҳамаи гузаришҳои раванди супоридан қарори ширкатанд: «омода», «санҷиш оғоз
шуд», «нуқс ёфтем». Муштарӣ метавонад ЯК чизро тасдиқ кунад — ки объектро
қабул кард. Ҳар гузариши дигар аз портал маънои онро дошт, ки муштарӣ
метавонад ҳисоботи корӣ ва SLA-и ширкатро таъсир расонад (ҳамон қарори
``CUSTOMER_TRANSITIONS``-и 9.7).

*** ЧАРО ``uploads/`` ҶУДОСТ ***

Далели даъво тавассути ``/portal/uploads/presign/`` бор мешавад ва баъд ID-и
он ба ``warranty/{id}/evidence/`` дода мешавад. Боркунии мустақим ба ин
endpoint маънои онро дошт, ки файл ва сатри домен дар ЯК транзаксия ҷойгиранд
ва нокомии S3 даъвои муштариро гум мекунад.
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.common.utils import safe_json

from . import services_handover, services_upload, services_warranty
from .mixins import CustomerScopedViewSetMixin
from .models_handover import (
    CUSTOMER_VISIBLE_HANDOVER_DOCUMENTS,
    HandoverAcceptance,
    HandoverChecklistItem,
    HandoverDefectReporter,
    HandoverDocument,
    PropertyHandover,
)
from .models_property import CustomerProperty
from .models_warranty import WarrantyRequest
from .serializers_portal_handover import (
    PortalHandoverAcceptSerializer,
    PortalHandoverDetailSerializer,
    PortalHandoverListSerializer,
    PortalWarrantyEvidenceCreateSerializer,
    PortalWarrantyPeriodSerializer,
    PortalWarrantyRequestCreateSerializer,
    PortalWarrantyRequestSerializer,
    build_handover_detail,
    build_handover_row,
    build_warranty_period_row,
)

PORTAL_HANDOVER_TAG = "portal-handover"
PORTAL_WARRANTY_TAG = "portal-warranty"


class PortalHandoverViewSet(
    CustomerScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/portal/handover/`` — рӯйхат, тафсилот, қабул."""

    queryset = services_handover.handover_queryset()
    serializer_class = PortalHandoverListSerializer
    http_method_names = ["get", "post", "head", "options"]
    customer_field = "customer"
    filterset_fields = ["status"]
    ordering_fields = ["created_at", "status"]
    ordering = ["-created_at"]
    throttle_classes = [CompanyScopedRateThrottle]
    #: Танҳо навиштан маҳдуд мешавад — ҳамон қарори ``PortalRequestViewSet``.
    throttle_scope_map = {"accept": ThrottleScope.PORTAL_REQUEST}

    @extend_schema(
        tags=[PORTAL_HANDOVER_TAG],
        summary="Равандҳои супоридани объекти ман",
        responses={200: PortalHandoverListSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalHandoverListSerializer(
            [
                build_handover_row(row, summary=services_handover.handover_summary(row))
                for row in source
            ],
            many=True,
        ).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(safe_json(data))

    @extend_schema(
        tags=[PORTAL_HANDOVER_TAG],
        summary="Тафсилоти супоридан",
        responses={200: PortalHandoverDetailSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        handover = self.get_object()
        return Response(safe_json(self._detail(handover)))

    def _detail(self, handover: PropertyHandover) -> dict[str, Any]:
        # Кэши нуқсҳо ҳамин ҷо нав мешавад: муштарӣ саҳифаро мекушояд ва
        # ҳамон лаҳза ҳолати воқеиро мебинад, бе ягон Celery beat.
        services_handover.sync_handover_defects(handover)
        checklist = getattr(handover, "checklist", None)
        items = (
            HandoverChecklistItem.objects.for_company_id(handover.company_id)
            .filter(checklist=checklist)
            .order_by("sort_order", "created_at")
            if checklist is not None
            else []
        )
        defects = handover.defects.filter(deleted_at__isnull=True).order_by("-created_at")
        documents = (
            HandoverDocument.objects.for_company_id(handover.company_id)
            .filter(
                handover=handover,
                visibility__in=sorted(CUSTOMER_VISIBLE_HANDOVER_DOCUMENTS),
            )
            .order_by("-created_at")
        )
        acceptance = (
            HandoverAcceptance.objects.for_company_id(handover.company_id)
            .filter(handover=handover)
            .first()
        )
        return PortalHandoverDetailSerializer(
            build_handover_detail(
                handover,
                summary=services_handover.handover_summary(handover),
                checklist_items=list(items),
                defects=list(defects),
                documents=list(documents),
                acceptance=acceptance,
            )
        ).data

    @extend_schema(
        tags=[PORTAL_HANDOVER_TAG],
        summary="Қабули объект аз ҷониби муштарӣ",
        request=PortalHandoverAcceptSerializer,
        responses={200: PortalHandoverDetailSerializer},
    )
    @action(detail=True, methods=["post"], url_path="accept")
    def accept(self, request, pk=None):
        payload = PortalHandoverAcceptSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        handover = services_handover.accept_handover(
            handover=self.get_object(),
            expected_version=payload.validated_data["expected_version"],
            side=HandoverDefectReporter.CUSTOMER,
            actor=request.user,
            note=payload.validated_data.get("note", ""),
            request=request,
        )
        return Response(safe_json(self._detail(handover)))


class PortalWarrantyRequestViewSet(
    CustomerScopedViewSetMixin,
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/portal/warranty/`` — даъвоҳои кафолатии ман.

    ``PUT``/``PATCH``/``DELETE`` ҚАСДАН нестанд: даъвои фиристодашуда
    таърих аст ва корманд аллакай онро мебинад.
    """

    queryset = services_warranty.request_queryset()
    serializer_class = PortalWarrantyRequestSerializer
    http_method_names = ["get", "post", "head", "options"]
    customer_field = "customer"
    filterset_fields = ["status", "category"]
    ordering_fields = ["created_at", "status"]
    ordering = ["-created_at"]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = {
        "create": ThrottleScope.PORTAL_REQUEST,
        "evidence": ThrottleScope.PORTAL_UPLOAD,
    }

    @extend_schema(
        tags=[PORTAL_WARRANTY_TAG],
        summary="Даъвоҳои кафолатии муштарӣ",
        responses={200: PortalWarrantyRequestSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalWarrantyRequestSerializer(
            [services_warranty.request_summary(row) for row in source], many=True
        ).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(safe_json(data))

    @extend_schema(
        tags=[PORTAL_WARRANTY_TAG],
        summary="Тафсилоти даъво",
        responses={200: PortalWarrantyRequestSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        row = self.get_object()
        return Response(
            safe_json(PortalWarrantyRequestSerializer(services_warranty.request_summary(row)).data)
        )

    @extend_schema(
        tags=[PORTAL_WARRANTY_TAG],
        summary="Сохтани даъвои кафолатӣ",
        request=PortalWarrantyRequestCreateSerializer,
        responses={201: PortalWarrantyRequestSerializer},
    )
    def create(self, request, *args, **kwargs):
        profile = self.get_customer_profile()
        write = PortalWarrantyRequestCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)

        # Эгадорӣ ҲАМИН ҶО: объекти муштарии дигар ба queryset намеояд ва
        # 404 медиҳад, на 403.
        link = (
            CustomerProperty.objects.for_company(request.company)
            .select_related("unit", "project")
            .filter(pk=write.validated_data["property"], customer=profile)
            .first()
        )
        if link is None:
            raise err.CustomerPropertyNotFound()

        row = services_warranty.create_request(
            company=request.company,
            customer=profile,
            property=link,
            description=write.validated_data["description"],
            category=write.validated_data["category"],
            location_note=write.validated_data.get("location_note", ""),
            preferred_contact=write.validated_data.get("preferred_contact", ""),
            actor=request.user,
            # Портал ҲЕҶ ГОҲ мӯҳлати гузаштаро намекушояд — ниг.
            # docstring-и ``services_warranty``.
            allow_expired=False,
            request=request,
        )
        return Response(
            safe_json(PortalWarrantyRequestSerializer(services_warranty.request_summary(row)).data),
            status=201,
        )

    @extend_schema(
        tags=[PORTAL_WARRANTY_TAG],
        summary="Васли далел ба даъво",
        request=PortalWarrantyEvidenceCreateSerializer,
        responses={201: PortalWarrantyRequestSerializer},
    )
    @action(detail=True, methods=["post"], url_path="evidence")
    def evidence(self, request, pk=None):
        row: WarrantyRequest = self.get_object()
        write = PortalWarrantyEvidenceCreateSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        files = _resolve_evidence_files(request, write.validated_data["file_ids"])
        services_warranty.add_evidence(
            row=row,
            files=files,
            captions={str(item.pk): write.validated_data.get("caption", "") for item in files},
            actor=request.user,
            request=request,
        )
        row.refresh_from_db()
        return Response(
            safe_json(PortalWarrantyRequestSerializer(services_warranty.request_summary(row)).data),
            status=201,
        )

    @extend_schema(
        tags=[PORTAL_WARRANTY_TAG],
        summary="Давраҳои кафолати объектҳои ман",
        responses={200: PortalWarrantyPeriodSerializer(many=True)},
    )
    @action(detail=False, methods=["get"], url_path="periods")
    def periods(self, request):
        profile = self.get_customer_profile()
        links = CustomerProperty.objects.for_company(request.company).filter(customer=profile)
        rows: list[dict[str, Any]] = []
        seen: set[Any] = set()
        for link in links:
            active = services_warranty.active_period(link)
            for period in services_warranty.periods_for_property(link):
                if period.pk in seen:
                    continue
                seen.add(period.pk)
                rows.append(
                    build_warranty_period_row(
                        period, is_active=active is not None and active.pk == period.pk
                    )
                )
        return Response(safe_json(PortalWarrantyPeriodSerializer(rows, many=True).data))


def _resolve_evidence_files(request, file_ids) -> list[Any]:
    """Файлҳои далел — ТАНҲО tenant + муаллиф + категорияи иҷозатдодашуда.

    Функсияи сатҳи МОДУЛ аст (ҳамон сабаби ``resolve_tenant_files``: номи
    ``list``-и built-in дар бадани синф бо action-и ``list`` бархӯрд мекунад).
    """
    from apps.files.models import FileObject

    rows = list(FileObject.objects.for_company(request.company).filter(pk__in=file_ids))
    if len(rows) != len(set(file_ids)):
        raise err.CustomerDocumentNotFound(details={"file_ids": [str(item) for item in file_ids]})
    for row in rows:
        services_upload.ensure_customer_file(
            company=request.company,
            user=request.user,
            file=row,
            categories=frozenset({services_upload.CATEGORY_WARRANTY_EVIDENCE}),
        )
    return rows


__all__ = [
    "PORTAL_HANDOVER_TAG",
    "PORTAL_WARRANTY_TAG",
    "PortalHandoverViewSet",
    "PortalWarrantyRequestViewSet",
]
