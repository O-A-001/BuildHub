"""API-и санҷиш ва назорати сифат (Phase 5.6).

Се қоидаи ҳатмии ин файл (ҳамон қоидаҳои ``crm.views_attachments``):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди
   набуда маънои «БЕ санҷиш»-ро дорад, бинобар ин рӯйхатҳо пурраанд.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload месанҷад ва ба
   ``services_inspection`` медиҳад: қулф, матритсаи гузариш, таърих ва audit
   маҳз он ҷоянд.
3. **``DELETE`` вуҷуд надорад (405).** Санҷиш ва сертификат ҳуҷҷатанд — ба ҷои
   ҳазф ``cancel``/``revoke``/``archive``; ``http_method_names`` инро дар сатҳи
   транспорт мебандад.
"""

from __future__ import annotations

import uuid

from django.db.models import Prefetch
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.mixins import (
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
)
from apps.common.permissions_drf import HasPermission
from apps.common.versioning import LockedVersionMixin
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_inspection as services
from .api_json import jsonable
from .filters_field import InspectionFieldFilter
from .models_inspection import (
    Inspection,
    InspectionEvidence,
    InspectionItemResult,
    InspectionTemplate,
    QualityCertificate,
)
from .serializers_inspection import (
    CertificateCreatedSerializer,
    CertificateRevokeSerializer,
    CertificateUploadRequestSerializer,
    DownloadUrlSerializer,
    EvidenceCreatedSerializer,
    EvidenceUploadRequestSerializer,
    InspectionApprovalSerializer,
    InspectionApproveResponseSerializer,
    InspectionApproveSerializer,
    InspectionCreateSerializer,
    InspectionEvidenceSerializer,
    InspectionExpectedVersionSerializer,
    InspectionListSerializer,
    InspectionScheduleSerializer,
    InspectionSerializer,
    InspectionSubmitResultsSerializer,
    InspectionTemplateCreateSerializer,
    InspectionTemplateSerializer,
    InspectionTemplateUpdateSerializer,
    InspectionUpdateSerializer,
    OptionalReasonSerializer,
    QualityCertificateCreateSerializer,
    QualityCertificateSerializer,
    ReasonSerializer,
    UploadCompleteSerializer,
)

#: Қиматҳои «ҳа»-и query param.
_TRUTHY = ("1", "true", "True", "yes")

#: Scope-и ЯГОНАи идемпотентии оилаи санҷиш (Phase 15) — ниг.
#: ``views_task._MUTATE_SCOPE``.
_MUTATE_SCOPE = "construction_inspection_mutate"


class InspectionTemplateViewSet(
    AuditContextMixin,
    LockedVersionMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Шаблонҳои санҷиш — рӯйхати бандҳои такроршаванда."""

    audit_entity = services.ENTITY_TEMPLATE
    # *** ЧАРО ИН ҶО ДОИРАИ ЛОИҲА НЕСТ ***
    # Шаблони санҷиш (чек-листи ҚАБУЛИ бетон, гидроизолятсия ва ғ.) стандарти
    # УМУМИШИРКАТӢ аст ва майдони ``project`` надорад. Худи САНҶИШ
    # (``InspectionViewSet``) доира мегирад.
    queryset = InspectionTemplate.objects.prefetch_related("items").all()
    serializer_class = InspectionTemplateSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.TEMPLATE_PERMISSION,
        "partial_update": services.TEMPLATE_PERMISSION,
        "archive": services.ARCHIVE_PERMISSION,
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_fields = ["inspection_type", "is_active"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at", "version"]
    ordering = ["code"]

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == "list" and self.request.query_params.get("include_archived") not in (
            _TRUTHY
        ):
            queryset = queryset.filter(archived_at__isnull=True)
        return queryset

    def _render(self, template: InspectionTemplate, *, status_code: int = 200) -> Response:
        template = (
            InspectionTemplate.objects.prefetch_related("items").filter(pk=template.pk).first()
            or template
        )
        return Response(
            InspectionTemplateSerializer(template, context=self.get_serializer_context()).data,
            status=status_code,
        )

    @extend_schema(
        tags=["construction-inspections"],
        request=InspectionTemplateCreateSerializer,
        responses=InspectionTemplateSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Шаблони нав бо бандҳояш."""
        payload = InspectionTemplateCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        items = [dict(item) for item in data.pop("items")]
        template = services.create_template(
            company=request.company, actor=request.user, data=data, items=items, request=request
        )
        return self._render(template, status_code=201)

    @extend_schema(
        tags=["construction-inspections"],
        request=InspectionTemplateUpdateSerializer,
        responses=InspectionTemplateSerializer,
    )
    def partial_update(self, request, *args, **kwargs):
        """Навсозии шаблон; ивази бандҳо ``version``-ро зиёд мекунад."""
        template = self.get_object()
        payload = InspectionTemplateUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        expected = data.pop("expected_version")
        items = [dict(item) for item in data.pop("items")] if "items" in data else None
        template = services.update_template(
            template=template,
            actor=request.user,
            data=data,
            items=items,
            expected_version=expected,
            request=request,
        )
        return self._render(template)

    @extend_schema(
        tags=["construction-inspections"],
        request=OptionalReasonSerializer,
        responses=InspectionTemplateSerializer,
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Шаблонро ба бойгонӣ мебарад — санҷишҳои гузашта даст намехӯранд."""
        template = self.get_object()
        payload = OptionalReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        template = services.archive_template(
            template=template,
            actor=request.user,
            expected_version=data["expected_version"],
            reason=data.get("reason", ""),
            request=request,
        )
        return self._render(template)


class InspectionViewSet(
    AuditContextMixin,
    LockedVersionMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Санҷишҳо: нақша, оғоз, натиҷа, тасдиқ, бозкушоӣ ва далелҳо."""

    audit_entity = services.ENTITY_INSPECTION
    #: САНҶИШИ СИФАТ дар объекти лоиҳа гузаронида мешавад.
    project_scope_field = "project_id"
    queryset = Inspection.objects.select_related("project", "location", "template").all()
    serializer_class = InspectionSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "history": services.VIEW_PERMISSION,
        "evidence_download_url": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "partial_update": services.MANAGE_PERMISSION,
        "start": services.MANAGE_PERMISSION,
        "submit_results": services.MANAGE_PERMISSION,
        "cancel": services.MANAGE_PERMISSION,
        "request_evidence_upload": services.MANAGE_PERMISSION,
        "complete_evidence_upload": services.MANAGE_PERMISSION,
        "schedule": services.ASSIGN_PERMISSION,
        "approve": services.APPROVE_PERMISSION,
        "reopen": services.APPROVE_PERMISSION,
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    # Ҳамон майдонҳои кӯҳна + ``scheduled_at__gte/lte`` («санҷишҳои имрӯза»).
    filterset_class = InspectionFieldFilter
    search_fields = ["title"]
    ordering_fields = ["scheduled_at", "created_at", "status", "completed_at"]
    ordering = ["-scheduled_at", "-created_at"]

    def get_serializer_class(self):
        if self.action == "list":
            return InspectionListSerializer
        return InspectionSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action in ("retrieve", "create", "partial_update"):
            queryset = queryset.prefetch_related(
                Prefetch(
                    "item_results",
                    queryset=InspectionItemResult.objects.order_by("sort_order", "item_key"),
                ),
                Prefetch("evidence", queryset=InspectionEvidence.objects.select_related("file")),
                "approvals",
            )
        return queryset

    def _payload(self, inspection: Inspection) -> dict:
        """Санҷишро бо ҳамаи фарзандонаш аз нав мехонад ва рендер мекунад.

        Хониши такрорӣ қасдан аст: service метавонад даҳҳо сатри натиҷаро
        иваз карда бошад ва объекти дар хотира буда кӯҳна аст.

        Натиҷа аз ``jsonable`` мегузарад — ``@idempotent`` ҳамин баданро ба
        ``JSONField`` менависад ва ``UUID``-и хом он ҷо 500 медод. Маҳз ин ҷо
        ``safe_json`` кор НАМЕКУНАД: ``template_snapshot`` калиди воқеии
        ``code`` дорад ва ниқобпӯшии аудит онро ба ``***`` табдил медод (ниг.
        ``api_json``).
        """
        loaded = (
            Inspection.objects.select_related("project", "location", "template")
            .prefetch_related("item_results", "evidence__file", "approvals")
            .filter(pk=inspection.pk)
            .first()
            or inspection
        )
        return dict(
            jsonable(InspectionSerializer(loaded, context=self.get_serializer_context()).data)
        )

    def _render(self, inspection: Inspection, *, status_code: int = 200) -> Response:
        return Response(self._payload(inspection), status=status_code)

    # --- сохтан ва навсозӣ ---------------------------------------------------
    @extend_schema(
        tags=["construction-inspections"],
        request=InspectionCreateSerializer,
        responses=InspectionSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Санҷиши нав дар ҳолати ``draft`` бо snapshot-и шаблон."""
        payload = InspectionCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        inspection = services.create_inspection(
            company=request.company,
            actor=request.user,
            project=data["project"],
            template=data.get("template"),
            location=data.get("location"),
            inspector=data.get("inspector"),
            title=data["title"],
            inspection_type=data.get("inspection_type", ""),
            scheduled_at=data.get("scheduled_at"),
            notes=data.get("notes", ""),
            request=request,
        )
        return self._render(inspection, status_code=201)

    @extend_schema(
        tags=["construction-inspections"],
        request=InspectionUpdateSerializer,
        responses=InspectionSerializer,
    )
    def partial_update(self, request, *args, **kwargs):
        """Навсозии майдонҳои таҳриршаванда — санҷиши анҷомёфта рад мешавад."""
        inspection = self.get_object()
        payload = InspectionUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        expected = data.pop("expected_version")
        inspection = services.update_inspection(
            inspection=inspection,
            actor=request.user,
            data=data,
            expected_version=expected,
            request=request,
        )
        return self._render(inspection)

    # --- гузаришҳои ҳолат ----------------------------------------------------
    @extend_schema(
        tags=["construction-inspections"],
        request=InspectionScheduleSerializer,
        responses=InspectionSerializer,
    )
    @action(detail=True, methods=["post"])
    def schedule(self, request, pk=None):
        """Ба нақша мегузорад: сана + инспектори узви фаъол."""
        inspection = self.get_object()
        payload = InspectionScheduleSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        inspection = services.schedule_inspection(
            inspection=inspection,
            actor=request.user,
            scheduled_at=data["scheduled_at"],
            inspector=data.get("inspector"),
            expected_version=data["expected_version"],
            request=request,
        )
        return self._render(inspection)

    @extend_schema(
        tags=["construction-inspections"],
        request=InspectionExpectedVersionSerializer,
        responses=InspectionSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def start(self, request, pk=None):
        """Санҷишро оғоз мекунад ва бандҳои snapshot-ро моддӣ мегардонад."""
        inspection = self.get_object()
        payload = InspectionExpectedVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        inspection = services.start_inspection(
            inspection=inspection,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return self._render(inspection)

    @extend_schema(
        tags=["construction-inspections"],
        request=InspectionSubmitResultsSerializer,
        responses=InspectionSerializer,
    )
    @action(detail=True, methods=["post"], url_path="submit-results")
    @idempotent(_MUTATE_SCOPE, required=False)
    def submit_results(self, request, pk=None):
        """Натиҷаҳоро сабт мекунад ва санҷишро ҷамъбаст мекунад."""
        inspection = self.get_object()
        payload = InspectionSubmitResultsSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        inspection = services.submit_results(
            inspection=inspection,
            actor=request.user,
            items=[dict(item) for item in data["items"]],
            outcome=data.get("outcome"),
            notes=data.get("notes", ""),
            conditions_due_at=data.get("conditions_due_at"),
            expected_version=data["expected_version"],
            request=request,
        )
        return self._render(inspection)

    @extend_schema(
        tags=["construction-inspections"],
        request=InspectionApproveSerializer,
        responses=InspectionApproveResponseSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def approve(self, request, pk=None):
        """Тасдиқ ё радди санҷиш — ҳатман аз ҷониби шахси дигар."""
        inspection = self.get_object()
        payload = InspectionApproveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        inspection, approval = services.approve_inspection(
            inspection=inspection,
            actor=request.user,
            decision=data["decision"],
            comment=data.get("comment", ""),
            expected_version=data["expected_version"],
            request=request,
        )
        return Response(
            {
                "inspection": self._payload(inspection),
                "approval": jsonable(
                    InspectionApprovalSerializer(
                        approval, context=self.get_serializer_context()
                    ).data
                ),
            }
        )

    @extend_schema(
        tags=["construction-inspections"],
        request=ReasonSerializer,
        responses=InspectionSerializer,
    )
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        """Санҷиши анҷомёфтаро бо сабаб аз нав мекушояд."""
        inspection = self.get_object()
        payload = ReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        inspection = services.reopen_inspection(
            inspection=inspection,
            actor=request.user,
            reason=data["reason"],
            expected_version=data["expected_version"],
            request=request,
        )
        return self._render(inspection)

    @extend_schema(
        tags=["construction-inspections"],
        request=ReasonSerializer,
        responses=InspectionSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Санҷишро бекор мекунад — ҳолати ниҳоӣ, сабаб ҳатмист."""
        inspection = self.get_object()
        payload = ReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        inspection = services.cancel_inspection(
            inspection=inspection,
            actor=request.user,
            reason=data["reason"],
            expected_version=data["expected_version"],
            request=request,
        )
        return self._render(inspection)

    # --- далелҳо -------------------------------------------------------------
    @extend_schema(
        tags=["construction-inspections"],
        request=EvidenceUploadRequestSerializer,
        responses=EvidenceCreatedSerializer,
    )
    @action(detail=True, methods=["post"], url_path="request-evidence-upload")
    def request_evidence_upload(self, request, pk=None):
        """Боркунии далелро оғоз мекунад (файли ПРИВАТ + presigned PUT)."""
        inspection = self.get_object()
        payload = EvidenceUploadRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        evidence, presign = services.request_evidence_upload(
            inspection=inspection,
            actor=request.user,
            filename=data["filename"],
            content_type=data["content_type"],
            size=data["size"],
            expected_version=data["expected_version"],
            item_key=data.get("item_key", ""),
            caption=data.get("caption", ""),
            request=request,
        )
        body = InspectionEvidenceSerializer(evidence, context=self.get_serializer_context()).data
        return Response({"evidence": body, "upload": presign}, status=201)

    @extend_schema(
        tags=["construction-inspections"],
        request=UploadCompleteSerializer,
        responses=InspectionEvidenceSerializer,
        parameters=[OpenApiParameter("evidence_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path=r"evidence/(?P<evidence_id>[^/.]+)/complete",
    )
    @idempotent(_MUTATE_SCOPE, required=False)
    def complete_evidence_upload(self, request, pk=None, evidence_id=None):
        """Боркунии далелро анҷом медиҳад — файл ``ready`` мешавад."""
        inspection = self.get_object()
        evidence = self._evidence_or_404(inspection, evidence_id)
        payload = UploadCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        evidence = services.complete_evidence_upload(
            evidence=evidence,
            actor=request.user,
            checksum=data.get("checksum", ""),
            expected_version=data["expected_version"],
            request=request,
        )
        return Response(
            jsonable(
                InspectionEvidenceSerializer(evidence, context=self.get_serializer_context()).data
            )
        )

    @extend_schema(
        tags=["construction-inspections"],
        request=None,
        responses=DownloadUrlSerializer,
        parameters=[OpenApiParameter("evidence_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path=r"evidence/(?P<evidence_id>[^/.]+)/download-url",
    )
    def evidence_download_url(self, request, pk=None, evidence_id=None):
        """URL-и имзошудаи кӯтоҳумр барои далел."""
        inspection = self.get_object()
        evidence = self._evidence_or_404(inspection, evidence_id)
        url, expires_in = services.evidence_download_url(
            evidence=evidence, actor=request.user, request=request
        )
        return Response({"url": url, "expires_in": expires_in})

    def _evidence_or_404(self, inspection: Inspection, evidence_id) -> InspectionEvidence:
        """Далелро дар доираи ҳамон санҷиш ва ҳамон ширкат меёбад."""
        try:
            pk = uuid.UUID(str(evidence_id))
        except (TypeError, ValueError) as exc:
            raise err.NotFound() from exc
        evidence = (
            InspectionEvidence.objects.for_company(self.request.company)
            .select_related("file", "item_result")
            .filter(inspection=inspection, pk=pk)
            .first()
        )
        if evidence is None:
            raise err.NotFound()
        return evidence

    # --- таърих --------------------------------------------------------------
    @extend_schema(tags=["construction-inspections"], responses=None)
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Таърихи гузаришҳои ҳолат аз ``ConstructionStatusHistory``.

        Тартиб ХРОНОЛОГӢ ва ОШКОР аст. Ду сабаб: таърих аз боло ба поён хонда
        мешавад (``draft`` → … → ҳолати ҷорӣ), ва ``Meta.ordering``-и
        ``ConstructionStatusHistory`` дар файли МУШТАРАКи домен аст — такя ба
        он маънои онро дошт, ки тағйири бегона тартиби ҷавоби ин endpoint-ро
        хомӯшона чаппа мекунад.
        """
        from .models import ConstructionStatusHistory

        inspection = self.get_object()
        rows = (
            ConstructionStatusHistory.objects.for_company(request.company)
            .filter(entity_type=services.ENTITY_INSPECTION, entity_id=inspection.pk)
            .order_by("occurred_at", "id")
        )
        return Response(
            [
                {
                    "from_status": row.from_status,
                    "to_status": row.to_status,
                    "reason": row.reason,
                    "changed_by": str(row.changed_by_id or ""),
                    "occurred_at": row.occurred_at,
                    "metadata": row.metadata,
                }
                for row in rows
            ]
        )


class QualityCertificateViewSet(
    AuditContextMixin,
    LockedVersionMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Сертификатҳои сифат — сабти ҳуҷҷатҳои БЕРУНАи воқеӣ.

    *** ЧАРО PATCH ВУҶУД НАДОРАД ***

    Сертификат нусхаи ҳуҷҷати беруна аст. «Ислоҳи» рақам ё санаи он маънои
    иваз кардани ҳуҷҷати расмиро дошт — бинобар ин роҳи ягона ``revoke`` бо
    сабаб ва сабти НАВ аст. Мӯҳлат низ таҳрир намешавад: он аз худи ҳуҷҷат
    меояд.
    """

    audit_entity = services.ENTITY_CERTIFICATE
    #: Сертификати сифат ба лоиҳа дода мешавад (``project`` ҳатмист).
    project_scope_field = "project_id"
    queryset = QualityCertificate.objects.select_related("project", "inspection", "file").all()
    serializer_class = QualityCertificateSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "download_url": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "request_upload": services.MANAGE_PERMISSION,
        "complete_upload": services.MANAGE_PERMISSION,
        "issue": services.APPROVE_PERMISSION,
        "revoke": services.APPROVE_PERMISSION,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["project", "status", "certificate_type", "inspection"]
    search_fields = ["number", "issuer"]
    ordering_fields = ["issue_date", "expires_at", "number", "created_at"]
    ordering = ["-issue_date", "number"]

    def _render(self, certificate: QualityCertificate, *, status_code: int = 200) -> Response:
        return Response(
            QualityCertificateSerializer(certificate, context=self.get_serializer_context()).data,
            status=status_code,
        )

    @extend_schema(
        tags=["construction-inspections"],
        request=QualityCertificateCreateSerializer,
        responses=QualityCertificateSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Сертификатро дар ҳолати ``draft`` сабт мекунад (файл баъд меояд)."""
        payload = QualityCertificateCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        certificate = services.create_certificate(
            company=request.company,
            actor=request.user,
            project=data.pop("project"),
            inspection=data.pop("inspection", None),
            data=data,
            request=request,
        )
        return self._render(certificate, status_code=201)

    @extend_schema(
        tags=["construction-inspections"],
        request=CertificateUploadRequestSerializer,
        responses=CertificateCreatedSerializer,
    )
    @action(detail=True, methods=["post"], url_path="request-upload")
    def request_upload(self, request, pk=None):
        """Боркунии скани ҳуҷҷатро оғоз мекунад (файли ПРИВАТ)."""
        certificate = self.get_object()
        payload = CertificateUploadRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        certificate, presign = services.request_certificate_upload(
            certificate=certificate,
            actor=request.user,
            filename=data["filename"],
            content_type=data["content_type"],
            size=data["size"],
            expected_version=data["expected_version"],
            request=request,
        )
        body = QualityCertificateSerializer(certificate, context=self.get_serializer_context()).data
        return Response({"certificate": body, "upload": presign}, status=201)

    @extend_schema(
        tags=["construction-inspections"],
        request=UploadCompleteSerializer,
        responses=QualityCertificateSerializer,
    )
    @action(detail=True, methods=["post"], url_path="complete-upload")
    def complete_upload(self, request, pk=None):
        """Боркуниро анҷом медиҳад — файл ``ready`` мешавад (idempotent)."""
        certificate = self.get_object()
        payload = UploadCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        certificate = services.complete_certificate_upload(
            certificate=certificate,
            actor=request.user,
            checksum=data.get("checksum", ""),
            expected_version=data["expected_version"],
            request=request,
        )
        return self._render(certificate)

    @extend_schema(
        tags=["construction-inspections"],
        request=InspectionExpectedVersionSerializer,
        responses=QualityCertificateSerializer,
    )
    @action(detail=True, methods=["post"])
    def issue(self, request, pk=None):
        """Ба ``issued`` мебарад — ТАНҲО бо файли воқеии боркардашуда."""
        certificate = self.get_object()
        payload = InspectionExpectedVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        certificate = services.issue_certificate(
            certificate=certificate,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return self._render(certificate)

    @extend_schema(
        tags=["construction-inspections"],
        request=CertificateRevokeSerializer,
        responses=QualityCertificateSerializer,
    )
    @action(detail=True, methods=["post"])
    def revoke(self, request, pk=None):
        """Сертификатро бо сабаб бекор мекунад — ҳолати ниҳоӣ."""
        certificate = self.get_object()
        payload = CertificateRevokeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        certificate = services.revoke_certificate(
            certificate=certificate,
            actor=request.user,
            reason=data["reason"],
            expected_version=data["expected_version"],
            request=request,
        )
        return self._render(certificate)

    @extend_schema(tags=["construction-inspections"], request=None, responses=DownloadUrlSerializer)
    @action(detail=True, methods=["post"], url_path="download-url")
    def download_url(self, request, pk=None):
        """URL-и имзошудаи кӯтоҳумр барои скани сертификат."""
        certificate = self.get_object()
        url, expires_in = services.certificate_download_url(
            certificate=certificate, actor=request.user, request=request
        )
        return Response({"url": url, "expires_in": expires_in})
