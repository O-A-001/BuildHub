"""API-и замимаҳои CRM (``CRMAttachment``).

Се қоидаи ҳатмии ин файл (ҳамон қоидаҳои ``views_interests``):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди
   набуда маънои «БЕ санҷиш»-ро дорад, бинобар ин рӯйхат пурра аст.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload месанҷад ва ба
   ``services_attachments`` медиҳад; қулф, audit ва қоидаҳо дар service.
3. **``DELETE`` вуҷуд надорад (405).** Замима ҳазф намешавад — танҳо
   ``archive``/``restore``; ``http_method_names`` инро дар сатҳи транспорт
   мебандад.

Махфият: сатрҳои ``is_confidential`` барои корбари БЕ
``crm_attachment.view_confidential`` аз queryset ТАМОМАН хориҷанд — рӯйхат
онҳоро намедиҳад ва detail 404 мешавад (на 403), то мавҷудият ошкор нашавад.
"""

from __future__ import annotations

import uuid

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.common.versioning import parse_expected_version
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_attachments as services
from .attachment_models import CRMAttachment
from .serializers_attachments import (
    CRMAttachmentArchiveSerializer,
    CRMAttachmentCompleteSerializer,
    CRMAttachmentCreatedSerializer,
    CRMAttachmentDownloadSerializer,
    CRMAttachmentDownloadUrlSerializer,
    CRMAttachmentRequestUploadSerializer,
    CRMAttachmentSerializer,
)

#: Ҳар action ошкоро номбар шудааст — калиди набуда маънои «бе маҳдудият».
CRM_ATTACHMENT_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "request_upload": ThrottleScope.CRM_WRITE,
    "complete": ThrottleScope.CRM_WRITE,
    "download_url": ThrottleScope.CRM_WRITE,
    "archive": ThrottleScope.CRM_WRITE,
    "restore": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}

#: Қиматҳои «ҳа»-и query param (``include_archived=true``).
_TRUTHY = ("1", "true", "True", "yes")


class CRMAttachmentViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Замимаҳои CRM: request-upload, complete, рӯйхат, download-url, archive."""

    queryset = CRMAttachment.objects.select_related(
        "file", "contact", "lead", "opportunity", "activity", "showing"
    ).all()
    serializer_class = CRMAttachmentSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = CRM_ATTACHMENT_THROTTLE_SCOPES
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "request_upload": services.UPLOAD_PERMISSION,
        "complete": services.UPLOAD_PERMISSION,
        "download_url": services.DOWNLOAD_PERMISSION,
        "archive": services.ARCHIVE_PERMISSION,
        "restore": services.ARCHIVE_PERMISSION,
    }
    # ``delete``/``put``/``patch`` умуман нестанд — DELETE 405 медиҳад.
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = [
        "contact",
        "lead",
        "opportunity",
        "activity",
        "showing",
        "attachment_type",
        "is_confidential",
    ]
    ordering_fields = ["created_at", "attachment_type"]
    ordering = ["-created_at"]

    # --- ёрирасонҳо ----------------------------------------------------------
    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад (барои махфият ва service)."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def get_queryset(self):
        queryset = super().get_queryset()
        if not self._has_permission(services.CONFIDENTIAL_PERMISSION):
            # На ниқоб — сатр ТАМОМАН нест: рӯйхат намедиҳад, detail 404.
            queryset = queryset.filter(is_confidential=False)
        if self.action == "list":
            params = self.request.query_params
            if params.get("include_archived") not in _TRUTHY:
                queryset = queryset.filter(archived_at__isnull=True)
            reservation = params.get("reservation")
            if reservation:
                try:
                    queryset = queryset.filter(reservation_id=uuid.UUID(reservation))
                except ValueError as exc:
                    raise err.ValidationError(
                        "Қимати reservation UUID нест.", details={"field": "reservation"}
                    ) from exc
        return queryset

    def _render(self, attachment: CRMAttachment, *, status_code: int = 200) -> Response:
        return Response(
            CRMAttachmentSerializer(attachment, context=self.get_serializer_context()).data,
            status=status_code,
        )

    # --- боркунӣ -------------------------------------------------------------
    @extend_schema(
        tags=["crm-attachments"],
        request=CRMAttachmentRequestUploadSerializer,
        responses=CRMAttachmentCreatedSerializer,
    )
    @action(detail=False, methods=["post"], url_path="request-upload")
    def request_upload(self, request):
        """Боркуниро оғоз мекунад: presigned PUT + сатри pending."""
        payload = CRMAttachmentRequestUploadSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        entity_kwargs = {
            key: data.get(key)
            for key in ("contact", "lead", "opportunity", "activity", "showing", "reservation_id")
        }
        attachment, presign = services.request_upload(
            company=request.company,
            actor=request.user,
            entity_kwargs=entity_kwargs,
            attachment_type=data["attachment_type"],
            filename=data["filename"],
            content_type=data["content_type"],
            size=data["size"],
            is_confidential=data.get("is_confidential", False),
            title=data.get("title", ""),
            note=data.get("note", ""),
            request=request,
        )
        body = CRMAttachmentSerializer(attachment, context=self.get_serializer_context()).data
        return Response({"attachment": body, "upload": presign}, status=201)

    @extend_schema(
        tags=["crm-attachments"],
        request=CRMAttachmentCompleteSerializer,
        responses=CRMAttachmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        """Боркуниро анҷом медиҳад (idempotent) — файл ``ready`` мешавад."""
        attachment = self.get_object()
        expected = parse_expected_version(request.data, required=True)
        payload = CRMAttachmentCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        attachment = services.complete_upload(
            attachment=attachment,
            actor=request.user,
            checksum=payload.validated_data.get("checksum", ""),
            expected_version=expected,
            request=request,
        )
        return self._render(attachment)

    # --- боркашӣ -------------------------------------------------------------
    @extend_schema(
        tags=["crm-attachments"],
        request=CRMAttachmentDownloadSerializer,
        responses=CRMAttachmentDownloadUrlSerializer,
    )
    @action(detail=True, methods=["post"], url_path="download-url")
    def download_url(self, request, pk=None):
        """URL-и имзошудаи кӯтоҳумр — ҳар боркашӣ audit мешавад."""
        attachment = self.get_object()
        expected = parse_expected_version(request.data, required=False)
        url, expires_in = services.issue_download_url(
            attachment=attachment,
            actor=request.user,
            has_permission=self._has_permission,
            expected_version=expected,
            request=request,
        )
        return Response({"url": url, "expires_in": expires_in})

    # --- бойгонӣ / барқарор --------------------------------------------------
    @extend_schema(
        tags=["crm-attachments"],
        request=CRMAttachmentArchiveSerializer,
        responses=CRMAttachmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Замимаро ба бойгонӣ мебарад (барқароршаванда; DELETE вуҷуд надорад)."""
        attachment = self.get_object()
        expected = parse_expected_version(request.data, required=True)
        payload = CRMAttachmentArchiveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        attachment = services.archive_attachment(
            attachment=attachment,
            actor=request.user,
            expected_version=expected,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return self._render(attachment)

    @extend_schema(
        tags=["crm-attachments"],
        request=CRMAttachmentArchiveSerializer,
        responses=CRMAttachmentSerializer,
    )
    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        """Замимаи бойгонишударо бармегардонад."""
        attachment = self.get_object()
        expected = parse_expected_version(request.data, required=True)
        payload = CRMAttachmentArchiveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        attachment = services.restore_attachment(
            attachment=attachment,
            actor=request.user,
            expected_version=expected,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return self._render(attachment)
