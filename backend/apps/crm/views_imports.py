"""API-и воридоти CRM (``CRMImportJob``) — contacts ва leads аз CSV/XLSX.

Қоидаҳои ҳатмӣ (ҳамон мактаби ``views_attachments``):

1. **Иҷозат аз рӯи target.** Воридоти контакт (``crm_contact.import``) ва
   воридоти lead (``crm_lead.import``) ду хатари гуногунанд, бинобар ин ҳар
   амали job маҳз бо иҷозати ҳамон target санҷида мешавад; рӯйхат танҳо
   job-ҳои target-ҳои иҷозатдодашударо нишон медиҳад.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload месанҷад ва ба
   ``services_imports`` медиҳад.
3. **DELETE вуҷуд надорад (405).** Танҳо ``cancel`` — job ҳисоботи воридот
   аст ва нест карда намешавад.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_imports as services
from .import_models import CRMImportJob
from .serializers_imports import (
    CRMImportCancelSerializer,
    CRMImportConfirmSerializer,
    CRMImportErrorsUrlSerializer,
    CRMImportJobListSerializer,
    CRMImportJobSerializer,
    CRMImportPreviewSerializer,
    CRMImportUploadSerializer,
)

#: Ҳар action ошкоро номбар шудааст — калиди набуда маънои «бе маҳдудият».
CRM_IMPORT_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "errors": ThrottleScope.CRM_READ,
    "create": ThrottleScope.CRM_WRITE,
    "preview": ThrottleScope.CRM_WRITE,
    "confirm": ThrottleScope.CRM_WRITE,
    "cancel": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}


class CRMImportJobViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Воридоти CRM: upload -> preview -> confirm -> progress/errors."""

    queryset = CRMImportJob.objects.select_related("file", "errors_file").all()
    serializer_class = CRMImportJobSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = CRM_IMPORT_THROTTLE_SCOPES
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["status", "target"]
    ordering_fields = ["created_at", "status"]
    ordering = ["-created_at"]

    def get_required_permission(self, request) -> str | None:
        """Иҷозат динамикӣ ҳал мешавад — аз рӯи target-и job/дархост.

        ``None`` маънои «санҷиш дар дохили handler» дорад: ``list`` ҳадди ақал
        яке аз ду иҷозатро мехоҳад ва queryset-ро мувофиқи он танг мекунад,
        амалҳои object-дор бошад иҷозати target-и ҲАМОН job-ро месанҷанд.
        """
        return None

    # --- ёрирасонҳо ----------------------------------------------------------
    def _has_permission(self, code: str) -> bool:
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _allowed_targets(self) -> list[str]:
        return [
            target
            for target, code in services.IMPORT_PERMISSIONS.items()
            if self._has_permission(code)
        ]

    def _require_target_permission(self, target: str) -> None:
        code = services.IMPORT_PERMISSIONS.get(target)
        if code is None:
            raise err.ValidationError(
                "target бояд contacts ё leads бошад.",
                details={"field": "target", "allowed": sorted(services.IMPORT_PERMISSIONS)},
            )
        if not self._has_permission(code):
            raise err.PermissionDenied(details={"required_permission": code})

    def get_queryset(self):
        """*** ЧАРО ТАНҲО JOB-ҲОИ ХУДӢ ***

        `CRMImportJob` файли боркардашударо ДАРУНИ худ нигоҳ медорад
        (`source_rows`) — яъне сатри job маълумоти хоми шахсиро дар бар
        мегирад: ном, телефон, email-и даҳҳо тамос.

        То ин ҷо доира танҳо аз рӯи `target` танг мешуд, на аз рӯи СОҲИБ.
        Дар стеки зинда чунин чен шуд: ду директори ҲАМОН ширкат, ҳарду бо
        `crm_contact.import` — директори дуюм job-и якумро мехонд, `preview`
        мекард ва маълумоти боркардаи ӯро мегирифт, ва метавонист `confirm`
        ё `cancel` кунад. Актёри бе иҷозати `import` (`sales_agent`) `404`
        мегирифт — яъне дарвозаи иҷозат кор мекард, вале марзи ЭГАДОРӢ
        умуман набуд.

        `CRMExportJobViewSet` дар ҳамин домен аллакай `created_by`-ро филтр
        мекунад, ва модел барои ҳамин индекси `(company, created_by,
        created_at)` дорад. Яъне ин истисно буд, на қарор.

        Филтр ба ҲАМАИ амалҳо зада мешавад, на танҳо ба `list`: job-и каси
        дигар набояд на хонда шавад, на ҳолаташ иваз карда шавад.
        """
        queryset = super().get_queryset().filter(created_by=self.request.user)
        if self.action == "list":
            allowed = self._allowed_targets()
            if not allowed:
                raise err.PermissionDenied(
                    details={"required_permission": sorted(services.IMPORT_PERMISSIONS.values())}
                )
            queryset = queryset.filter(target__in=allowed)
        return queryset

    def get_serializer_class(self):
        return CRMImportJobListSerializer if self.action == "list" else CRMImportJobSerializer

    def get_object(self):
        job = super().get_object()
        # Иҷозати target-и ҲАМОН job; набудани иҷозат = сатр умуман «нест».
        code = services.IMPORT_PERMISSIONS.get(job.target)
        if code is not None and not self._has_permission(code):
            raise err.NotFound()
        return job

    def _render(self, job: CRMImportJob, *, status_code: int = 200) -> Response:
        return Response(
            CRMImportJobSerializer(job, context=self.get_serializer_context()).data,
            status=status_code,
        )

    # --- upload --------------------------------------------------------------
    @extend_schema(
        tags=["crm-imports"],
        request=CRMImportUploadSerializer,
        responses=CRMImportJobSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Файлро қабул мекунад (multipart) ва job-и ``uploaded`` месозад."""
        payload = CRMImportUploadSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        target = payload.validated_data["target"]
        self._require_target_permission(target)
        job = services.create_import_job(
            company=request.company,
            actor=request.user,
            upload=payload.validated_data["file"],
            target=target,
            request=request,
        )
        return self._render(job, status_code=201)

    # --- preview -------------------------------------------------------------
    @extend_schema(
        tags=["crm-imports"],
        request=CRMImportPreviewSerializer,
        responses=CRMImportJobSerializer,
    )
    @action(detail=True, methods=["post"])
    def preview(self, request, pk=None):
        """10 сатри аввал + таҳлили дубликат + пешниҳоди mapping -> ``ready``."""
        job = self.get_object()
        payload = CRMImportPreviewSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        job = services.prepare_preview(
            job,
            actor=request.user,
            column_mapping=payload.validated_data.get("column_mapping"),
            request=request,
        )
        return self._render(job)

    # --- confirm -------------------------------------------------------------
    @extend_schema(
        tags=["crm-imports"],
        request=CRMImportConfirmSerializer,
        responses=CRMImportJobSerializer,
    )
    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        """Mapping + стратегияи дубликат -> task-и Celery (навбати files)."""
        job = self.get_object()
        payload = CRMImportConfirmSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        job = services.confirm_import(
            job=job,
            actor=request.user,
            column_mapping=payload.validated_data.get("column_mapping"),
            duplicate_strategy=payload.validated_data.get("duplicate_strategy", ""),
            request=request,
        )
        # Дар ҳолати eager (тест/дev) task аллакай иҷро шуд — ҳолати навро хон.
        job.refresh_from_db()
        return self._render(job)

    # --- errors --------------------------------------------------------------
    @extend_schema(tags=["crm-imports"], responses=CRMImportErrorsUrlSerializer)
    @action(detail=True, methods=["get"])
    def errors(self, request, pk=None):
        """URL-и имзошудаи кӯтоҳумри файли CSV-и хатоҳо."""
        job = self.get_object()
        url, expires_in = services.issue_errors_download(
            job=job, actor=request.user, request=request
        )
        return Response({"url": url, "expires_in": expires_in})

    # --- cancel --------------------------------------------------------------
    @extend_schema(
        tags=["crm-imports"],
        request=CRMImportCancelSerializer,
        responses=CRMImportJobSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Бекоркунӣ — танҳо то оғози коркард (processing 409 медиҳад)."""
        job = self.get_object()
        payload = CRMImportCancelSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        job = services.cancel_import(
            job=job,
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return self._render(job)
