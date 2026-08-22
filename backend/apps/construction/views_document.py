"""API-и ҳуҷҷатҳо ва нақшаҳои сохтмон (Phase 5.8).

Се қоидаи ҳатмии ин файл (ҳамон қоидаҳои `views_attachments`):

1. **Ҳар action калиди худро дар `required_permissions` дорад.** Калиди набуда
   маънои «БЕ санҷиш»-ро дорад, бинобар ин рӯйхат ПУРРА аст.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload месанҷад ва ба
   `services_document` медиҳад; матритсаи гузариш, қулф, таърих ва audit дар
   қабати service.
3. **`DELETE` вуҷуд надорад (405).** Ҳуҷҷат ҳазф намешавад — танҳо `archive`;
   `http_method_names` инро дар сатҳи транспорт мебандад.

Махфият: сатрҳои болои сатҳи иҷозати корбар аз queryset ТАМОМАН хориҷанд —
рӯйхат онҳоро намедиҳад ва detail 404 мешавад (на 403), то мавҷудияти ҳуҷҷати
махфӣ ошкор нашавад.

Ревизияҳо router-и ҷудогона надоранд: онҳо ҳамчун action-ҳои ҳуҷҷат бо
`url_path`-и параметрдор кор мекунанд. Ин қасдан аст — ревизия берун аз
ҳуҷҷати худ маъно надорад ва роҳи мустақил ба он қабати дуюми санҷиши tenant
талаб мекард.
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.idempotency import idempotent
from apps.common.mixins import (
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
)
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.common.versioning import parse_expected_version
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_document as services
from .models_document import (
    ConstructionDocument,
    ConstructionDocumentApproval,
    ConstructionDocumentDistribution,
    ConstructionDocumentRevision,
    DocumentTransmittal,
)
from .serializers_document import (
    ApproveSerializer,
    ArchiveSerializer,
    ConstructionDocumentApprovalSerializer,
    ConstructionDocumentCreateSerializer,
    ConstructionDocumentDistributionSerializer,
    ConstructionDocumentListSerializer,
    ConstructionDocumentRevisionSerializer,
    ConstructionDocumentSerializer,
    ConstructionDocumentUpdateSerializer,
    ConstructionStatusHistorySerializer,
    DocumentTransmittalListSerializer,
    DocumentTransmittalSerializer,
    DownloadUrlSerializer,
    ExpectedVersionSerializer,
    IssueSerializer,
    RejectSerializer,
    RevisionCompleteSerializer,
    RevisionCreatedSerializer,
    RevisionCreateSerializer,
    SubmitReviewSerializer,
    SupersedeSerializer,
    TransmittalCreateSerializer,
)

#: Қиматҳои «ҳа»-и query param (`include_archived=true`).
_TRUTHY = ("1", "true", "True", "yes")

#: Scope-и якхелаи `approve` ВА `reject` — қасдан ЯК аст. Ҳарду як қарори
#: ҳамон ревизияанд ва бо як `Idempotency-Key` фиристодани онҳо маънои
#: «ман тасмимамро иваз кардам»-ро надорад, балки такрори дархости
#: гумшуда/дубора-пахшшуда аст: scope-и ягона барои ҳамин ҳолат
#: `idempotency_key_conflict` (409) медиҳад, на сатри дуюми қарор. Бо ду
#: scope-и ҷудо ҳамон калид дар ду роҳ ду навиштаро мегузаронд.
_DECIDE_SCOPE = "construction_document_decide"


class _PermissionCheckMixin:
    """Санҷиши иҷозати корбари ҷорӣ — барои махфият ва қабати service."""

    def has_construction_permission(self, code: str) -> bool:
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)  # type: ignore[attr-defined]


class ConstructionDocumentViewSet(
    _PermissionCheckMixin,
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Ҳуҷҷатҳои сохтмон: ревизия, баррасӣ, тасдиқ, барорад ва боркашӣ."""

    #: Ҳуҷҷати иҷроия (нақша, схема, акт) ба лоиҳа мебандад.
    project_scope_field = "project_id"
    queryset = ConstructionDocument.objects.all()
    serializer_class = ConstructionDocumentSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "history": services.VIEW_PERMISSION,
        "approvals": services.VIEW_PERMISSION,
        "distributions": services.VIEW_PERMISSION,
        "revision_download_url": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "partial_update": services.MANAGE_PERMISSION,
        "revisions": services.MANAGE_PERMISSION,
        "complete_revision": services.MANAGE_PERMISSION,
        "submit_review": services.MANAGE_PERMISSION,
        "approve": services.APPROVE_PERMISSION,
        "reject": services.APPROVE_PERMISSION,
        "issue": services.APPROVE_PERMISSION,
        "supersede": services.APPROVE_PERMISSION,
        "archive": services.ARCHIVE_PERMISSION,
    }
    # `delete`/`put` умуман нестанд — DELETE 405 медиҳад.
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_fields = [
        "project",
        "location",
        "status",
        "doc_type",
        "discipline",
        "confidentiality",
    ]
    search_fields = ["document_number", "title"]
    ordering_fields = ["document_number", "created_at", "updated_at", "status", "effective_date"]
    ordering = ["document_number"]

    def get_required_permission(self, request) -> str | None:
        """`revisions` ҳам GET аст, ҳам POST — ва ин ду хатари гуногун доранд.

        Хондани рӯйхати ревизия ҳамон сатҳи `construction.view`-ро мехоҳад, вале
        боркунии ревизияи нав `construction.manage`-ро. Бе ин ҷудокунӣ як калиди
        харита ҳарду-ро ба сатҳи баландтар мебаст ва пудратчии танҳо-хонанда
        рӯйхати ревизияҳоро дида наметавонист.
        """
        if self.action == "revisions" and request.method in ("GET", "HEAD", "OPTIONS"):
            return services.VIEW_PERMISSION
        return self.required_permissions.get(self.action)

    def get_queryset(self):
        queryset = (
            super()
            .get_queryset()
            .select_related("project", "location", "current_revision", "current_revision__file")
        )
        include_archived = (
            self.action == "list" and self.request.query_params.get("include_archived") in _TRUTHY
        )
        return services.restrict_visible(
            queryset,
            has_permission=self.has_construction_permission,
            # Detail-и ҳуҷҷати бойгонишуда бояд боз ҳам хонда шавад: таърихи он
            # маҳз баъди бойгонӣ лозим мешавад. Танҳо `list` онро пинҳон мекунад.
            include_archived=self.action != "list" or include_archived,
        )

    def get_serializer_class(self):
        if self.action == "list":
            return ConstructionDocumentListSerializer
        return ConstructionDocumentSerializer

    def _render(self, document: ConstructionDocument, *, status_code: int = 200) -> Response:
        """Ҷавоби ҳуҷҷат — ҲАМЕША аз `json_safe` мегузарад.

        `ModelSerializer` барои FK-ҳо объекти хоми `UUID` бармегардонад: барои
        renderer-и JSON фарқ надорад, вале `@idempotent` ҳамин `response.data`-ро
        ба `JSONField` менависад ва он ҷо `UUID` `TypeError` медод (500 ба ҷои
        такрори ҷавоб). `json_safe` ҳамон қарордоди `procurement`/`finance`/
        `portal` аст ва мазмуни ҷавобро тағйир намедиҳад.

        Маҳз `json_safe`, на `safe_json`: дуюмӣ ниқобкунандаи АУДИТ аст ва
        калиди `code`-ро ба `***` табдил медод — яъне бадани ҷавобро вайрон
        мекард (ниг. `apps/common/utils/masking.py`).
        """
        return Response(
            json_safe(
                ConstructionDocumentSerializer(document, context=self.get_serializer_context()).data
            ),
            status=status_code,
        )

    def _revision(self, document: ConstructionDocument, revision_id: Any):
        """Ревизия ҲАТМАН аз ҳамин ҳуҷҷат ва ҳамин ширкат — вагарна 404."""
        from apps.common import exceptions as err

        revision = (
            ConstructionDocumentRevision.objects.for_company(self.request.company)
            .select_related("file", "document")
            .filter(pk=revision_id, document=document)
            .first()
        )
        if revision is None:
            raise err.NotFound()
        return revision

    # --- сохтан ва навсозӣ ---------------------------------------------------
    @extend_schema(
        tags=["construction-documents"],
        request=ConstructionDocumentCreateSerializer,
        responses=ConstructionDocumentSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Ҳуҷҷати нав — ҳамеша `draft`, бе ревизия."""
        payload = ConstructionDocumentCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        document = services.create_document(
            company=request.company,
            actor=request.user,
            data=payload.validated_data,
            request=request,
        )
        return self._render(document, status_code=201)

    @extend_schema(
        tags=["construction-documents"],
        request=ConstructionDocumentUpdateSerializer,
        responses=ConstructionDocumentSerializer,
    )
    def partial_update(self, request, *args, **kwargs):
        """Метаданнаро иваз мекунад — ҳолат ва ревизия ин ҷо тағйир намеёбанд."""
        document = self.get_object()
        expected = parse_expected_version(request.data, required=True)
        payload = ConstructionDocumentUpdateSerializer(data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        document = services.update_document(
            document=document,
            actor=request.user,
            data=payload.validated_data,
            expected_version=expected,
            request=request,
        )
        return self._render(document)

    # --- ревизияҳо -----------------------------------------------------------
    @extend_schema(
        tags=["construction-documents"],
        request=RevisionCreateSerializer,
        responses=RevisionCreatedSerializer,
    )
    @action(detail=True, methods=["get", "post"], url_path="revisions")
    def revisions(self, request, pk=None):
        """GET — рӯйхати ревизияҳо; POST — ревизияи НАВ бо presigned PUT."""
        document = self.get_object()
        if request.method in ("GET", "HEAD"):
            rows = (
                ConstructionDocumentRevision.objects.for_company(request.company)
                .select_related("file")
                .filter(document=document)
                .order_by("-created_at")
            )
            return Response(
                ConstructionDocumentRevisionSerializer(
                    rows, many=True, context=self.get_serializer_context()
                ).data
            )
        payload = RevisionCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        revision, presign = services.add_revision(
            document=document,
            actor=request.user,
            revision_code=data["revision_code"],
            filename=data["filename"],
            content_type=data["content_type"],
            size=data["size"],
            checksum=data["checksum"],
            notes=data.get("notes", ""),
            expected_version=data["expected_version"],
            request=request,
        )
        body = ConstructionDocumentRevisionSerializer(
            revision, context=self.get_serializer_context()
        ).data
        return Response({"revision": body, "upload": presign}, status=201)

    @extend_schema(
        tags=["construction-documents"],
        request=RevisionCompleteSerializer,
        responses=ConstructionDocumentRevisionSerializer,
        parameters=[OpenApiParameter("revision_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path=r"revisions/(?P<revision_id>[^/.]+)/complete",
    )
    def complete_revision(self, request, pk=None, revision_id=None):
        """Боркуниро анҷом медиҳад ва ревизияро `current` мекунад (idempotent)."""
        document = self.get_object()
        revision = self._revision(document, revision_id)
        payload = RevisionCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        revision = services.complete_revision(
            revision=revision,
            actor=request.user,
            checksum=payload.validated_data.get("checksum", ""),
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return Response(
            ConstructionDocumentRevisionSerializer(
                revision, context=self.get_serializer_context()
            ).data
        )

    @extend_schema(
        tags=["construction-documents"],
        responses=DownloadUrlSerializer,
        parameters=[OpenApiParameter("revision_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["get"],
        url_path=r"revisions/(?P<revision_id>[^/.]+)/download-url",
    )
    def revision_download_url(self, request, pk=None, revision_id=None):
        """URL-и имзошудаи кӯтоҳумр — ҳар боркашӣ audit мешавад."""
        document = self.get_object()
        revision = self._revision(document, revision_id)
        url, expires_in = services.issue_revision_download_url(
            revision=revision,
            actor=request.user,
            has_permission=self.has_construction_permission,
            request=request,
        )
        return Response({"url": url, "expires_in": expires_in})

    # --- ҷараёни тасдиқ ------------------------------------------------------
    @extend_schema(
        tags=["construction-documents"],
        request=SubmitReviewSerializer,
        responses=ConstructionDocumentSerializer,
    )
    @action(detail=True, methods=["post"], url_path="submit-review")
    def submit_review(self, request, pk=None):
        """Ба баррасӣ мефиристад ва сатрҳои қарори интизориро месозад."""
        document = self.get_object()
        payload = SubmitReviewSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        document = services.submit_review(
            document=document,
            actor=request.user,
            approver_ids=data["approver_ids"],
            expected_version=data["expected_version"],
            reason=data.get("reason", ""),
            request=request,
        )
        return self._render(document)

    @extend_schema(
        tags=["construction-documents"],
        request=ApproveSerializer,
        responses=ConstructionDocumentSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_DECIDE_SCOPE, required=False)
    def approve(self, request, pk=None):
        """Қарори мусбати як тасдиқкунанда."""
        document = self.get_object()
        payload = ApproveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        document = services.approve_document(
            document=document,
            actor=request.user,
            expected_version=data["expected_version"],
            comment=data.get("comment", ""),
            with_comments=data.get("with_comments", False),
            request=request,
        )
        return self._render(document)

    @extend_schema(
        tags=["construction-documents"],
        request=RejectSerializer,
        responses=ConstructionDocumentSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_DECIDE_SCOPE, required=False)
    def reject(self, request, pk=None):
        """Рад — сабаб ҳатмист."""
        document = self.get_object()
        payload = RejectSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        document = services.reject_document(
            document=document,
            actor=request.user,
            expected_version=data["expected_version"],
            reason=data["reason"],
            request=request,
        )
        return self._render(document)

    @extend_schema(
        tags=["construction-documents"],
        request=IssueSerializer,
        responses=ConstructionDocumentSerializer,
    )
    @action(detail=True, methods=["post"])
    def issue(self, request, pk=None):
        """Расман мебарорад — танҳо аз `approved`; ревизия тағйирнопазир мешавад."""
        document = self.get_object()
        payload = IssueSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        document = services.issue_document(
            document=document,
            actor=request.user,
            expected_version=data["expected_version"],
            effective_date=data.get("effective_date"),
            reason=data.get("reason", ""),
            request=request,
        )
        return self._render(document)

    @extend_schema(
        tags=["construction-documents"],
        request=SupersedeSerializer,
        responses=ConstructionDocumentSerializer,
    )
    @action(detail=True, methods=["post"])
    def supersede(self, request, pk=None):
        """Ҳуҷҷати бароваршударо бекор мекунад ва ба ивазкунанда ишора мекунад."""
        document = self.get_object()
        payload = SupersedeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        document = services.supersede_document(
            document=document,
            actor=request.user,
            expected_version=data["expected_version"],
            superseded_by=data.get("superseded_by"),
            reason=data.get("reason", ""),
            request=request,
        )
        return self._render(document)

    @extend_schema(
        tags=["construction-documents"],
        request=ArchiveSerializer,
        responses=ConstructionDocumentSerializer,
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Ба бойгонӣ мебарад — ҳазф вуҷуд надорад."""
        document = self.get_object()
        payload = ArchiveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        document = services.archive_document(
            document=document,
            actor=request.user,
            expected_version=data["expected_version"],
            reason=data.get("reason", ""),
            request=request,
        )
        return self._render(document)

    # --- хонишҳои ёрирасон ---------------------------------------------------
    @extend_schema(
        tags=["construction-documents"], responses=ConstructionStatusHistorySerializer(many=True)
    )
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Таърихи гузаришҳои ҳолат (append-only)."""
        document = self.get_object()
        rows = services.document_history(document)
        return Response(ConstructionStatusHistorySerializer(rows, many=True).data)

    @extend_schema(
        tags=["construction-documents"],
        responses=ConstructionDocumentApprovalSerializer(many=True),
    )
    @action(detail=True, methods=["get"])
    def approvals(self, request, pk=None):
        """Сатрҳои қарори тасдиқ барои ҳамаи ревизияҳои ҳуҷҷат."""
        document = self.get_object()
        rows = ConstructionDocumentApproval.objects.for_company(request.company).filter(
            document=document
        )
        return Response(ConstructionDocumentApprovalSerializer(rows, many=True).data)

    @extend_schema(
        tags=["construction-documents"],
        responses=ConstructionDocumentDistributionSerializer(many=True),
    )
    @action(detail=True, methods=["get"])
    def distributions(self, request, pk=None):
        """Кӣ ва кадом ревизияро гирифт — таърихи тақсимоти ҳамин ҳуҷҷат."""
        document = self.get_object()
        rows = ConstructionDocumentDistribution.objects.for_company(request.company).filter(
            document=document
        )
        return Response(ConstructionDocumentDistributionSerializer(rows, many=True).data)


class DocumentTransmittalViewSet(
    _PermissionCheckMixin,
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Мактубҳои ҳамроҳӣ — ЯГОНА роҳи расмии тақсимоти ҳуҷҷат."""

    #: Мактуби фиристодани ҳуҷҷат низ сатри лоиҳавист.
    project_scope_field = "project_id"
    queryset = DocumentTransmittal.objects.all()
    serializer_class = DocumentTransmittalSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "issue": services.MANAGE_PERMISSION,
        # Тасдиқи гирифтан амали ХУДИ гиранда аст: ҳар кас, ки ҳуҷҷатро дида
        # метавонад, тасдиқи худро гузошта метавонад — сатрҳои каси дигарро не.
        "acknowledge": services.VIEW_PERMISSION,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["project", "status", "purpose"]
    search_fields = ["transmittal_number", "subject"]
    ordering_fields = ["transmittal_number", "created_at", "issued_at", "status"]
    ordering = ["-created_at"]

    def get_queryset(self):
        # Мактуб рӯйхати ҳуҷҷатҳояшро (UUID-и ҳуҷҷат ва ревизия) ошкоро нишон
        # медиҳад, бинобар ин ҳамон филтри махфияти `documents/` ин ҷо низ ҳатмист
        # — вагарна ҳуҷҷати confidential аз ин роҳ «пайдо» мешуд.
        return services.restrict_visible_transmittals(
            super().get_queryset().select_related("project"),
            has_permission=self.has_construction_permission,
        )

    def get_serializer_class(self):
        if self.action == "list":
            return DocumentTransmittalListSerializer
        return DocumentTransmittalSerializer

    def _render(self, transmittal: DocumentTransmittal, *, status_code: int = 200) -> Response:
        return Response(
            DocumentTransmittalSerializer(transmittal, context=self.get_serializer_context()).data,
            status=status_code,
        )

    @extend_schema(
        tags=["construction-transmittals"],
        request=TransmittalCreateSerializer,
        responses=DocumentTransmittalSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Transmittal-и `draft` бо сатрҳои тақсимот дар ЯК дархост."""
        payload = TransmittalCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        # Ҳуҷҷатҳо аз доираи НАМОЁНИ худи корбар гирифта мешаванд: касе
        # наметавонад ҳуҷҷати барояш пинҳонро ба каси дигар фиристад.
        documents = list(
            services.visible_documents(
                company=request.company,
                has_permission=self.has_construction_permission,
                include_archived=True,
            ).filter(pk__in=data["document_ids"])
        )
        found = {str(document.pk) for document in documents}
        missing = [str(value) for value in data["document_ids"] if str(value) not in found]
        if missing:
            from apps.common import exceptions as err

            raise err.ConstructionWrongTenant(details={"entity": "document", "missing": missing})
        transmittal = services.create_transmittal(
            company=request.company,
            actor=request.user,
            data=data,
            documents=documents,
            recipient_ids=data["recipient_ids"],
            request=request,
        )
        return self._render(transmittal, status_code=201)

    @extend_schema(
        tags=["construction-transmittals"],
        request=ExpectedVersionSerializer,
        responses=DocumentTransmittalSerializer,
    )
    @action(detail=True, methods=["post"])
    def issue(self, request, pk=None):
        """Мефиристад: `issued_at` + огоҳиномаи дохилӣ ба ҳар гиранда."""
        transmittal = self.get_object()
        payload = ExpectedVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        transmittal = services.issue_transmittal(
            transmittal=transmittal,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return self._render(transmittal)

    @extend_schema(
        tags=["construction-transmittals"],
        request=ExpectedVersionSerializer,
        responses=DocumentTransmittalSerializer,
    )
    @action(detail=True, methods=["post"])
    def acknowledge(self, request, pk=None):
        """Гиранда гирифтани ҳуҷҷатро тасдиқ мекунад (идемпотент)."""
        transmittal = self.get_object()
        payload = ExpectedVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        transmittal = services.acknowledge_transmittal(
            transmittal=transmittal,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return self._render(transmittal)
