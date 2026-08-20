"""API-и содироти CRM (``CRMExportJob``).

Се қоидаи ҳатмии ин файл (ҳамон қоидаҳои ``views_attachments``):

1. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload месанҷад ва ба
   ``services_exports`` медиҳад; гейт, филтрҳо, audit ва давраи ҳаёт дар
   service.
2. **Танҳо job-ҳои ХУДИи корбар намоёнанд.** ``get_queryset`` ба
   ``created_by=request.user`` маҳдуд аст (болои scoping-и tenant), бинобар ин
   job-и корбари дигар — 404, job-и ширкати дигар — 404.
3. **Навиштан танҳо ``create`` ва ``download-url``.** Таҳрир/ҳазфи job вуҷуд
   надорад — давраи ҳаётро танҳо worker ва task-и тозакунӣ пеш мебаранд.

Иҷозатҳо: ``create`` дар сатҳи view бо коди АСОСИИ гейти target месанҷад
(``get_required_permission``) ва service гейти ПУРРАро (аз ҷумла гейти умумии
opportunity/activity/showing) такрор месанҷад; ``download-url`` низ гейтро дар
service аз нав месанҷад. ``list``/``retrieve`` коди ҷудогона надоранд — онҳо
танҳо метаданни job-ҳои ХУДИи корбарро нишон медиҳанд, ки ҳар кадомаш аллакай
аз гейти export гузашта сохта шудааст.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import require_feature_gate
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_exports as services
from .export_models import CRMExportJob
from .serializers_exports import (
    CRMExportDownloadUrlSerializer,
    CRMExportJobCreateSerializer,
    CRMExportJobSerializer,
)
from .tasks_exports import run_export_job

#: Ҳар action ошкоро номбар шудааст — калиди набуда маънои «бе маҳдудият».
CRM_EXPORT_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "create": ThrottleScope.CRM_WRITE,
    "download_url": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}


class CRMExportJobViewSet(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Содироти CRM: сохтани job, ҳолат, рӯйхати худӣ, download-url."""

    queryset = CRMExportJob.objects.select_related("result_file").all()
    serializer_class = CRMExportJobSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = CRM_EXPORT_THROTTLE_SCOPES
    # Таҳрир/ҳазф умуман нест — танҳо GET ва POST.
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["target", "format", "status"]
    ordering_fields = ["created_at", "expires_at"]
    ordering = ["-created_at"]

    def get_required_permission(self, request) -> str | None:
        """Коди асосии гейт барои ``create``; боқимонда дар service/queryset.

        Барои ``create`` коди аввалини гейти target бармегардад (масалан
        ``crm_contact.export``), то 403-и сатҳи HTTP ҳарчи барвақттар ояд;
        санҷиши ПУРРА (гейти дуқисмаи opportunity/activity/showing) дар
        ``services.check_export_gate`` аст. ``list``/``retrieve``/``download-url``
        коди ягона надоранд — намоёнӣ бо ``created_by`` маҳдуд аст ва боркашӣ
        гейтро дар service аз нав месанҷад.
        """
        if getattr(self, "action", None) == "create":
            target = (request.data or {}).get("target")
            return services.primary_gate_permission(target)
        return None

    def get_queryset(self):
        """Танҳо job-ҳои худӣ — ниг. ``services.visible_export_jobs``."""
        return super().get_queryset().filter(created_by=self.request.user)

    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад (барои қабати service)."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    # --- сохтан --------------------------------------------------------------
    @extend_schema(
        tags=["crm-exports"],
        request=CRMExportJobCreateSerializer,
        responses=CRMExportJobSerializer,
    )
    # *** ЧАРО ДАРВОЗАИ ДУЮМ ДАР `create` ***
    #
    # `required_feature = Feature.CRM` МОДУЛРО месанҷад. Худи СОДИРОТ имконияти
    # ҷудогонаи фурӯхташаванда аст: `starter` (490 сомонӣ) онро НАДОРАД, ва
    # `professional` (1490 сомонӣ) маҳз бо «содирот ва таҳлили амиқ» фурӯхта
    # мешавад.
    #
    # 【ЧЕНИ ВОҚЕӢ】`Feature.EXPORTS` дар тамоми `apps/` ЯК истифода дошт ва он
    # дар docstring-и намуна буд — яъне ҳеҷ дарвозаи воқеӣ вуҷуд надошт.
    #
    # Дарвоза дар `create` аст, на дар `list`/`retrieve`: ширкате, ки планашро
    # паст кардааст, бояд корҳои АЛЛАКАЙ сохтаи худро бинад ва боргирӣ кунад,
    # вале кори НАВ созад — не. Ҳамон қоидаи `downgrade`-и обуна.
    @require_feature_gate(Feature.EXPORTS)
    def create(self, request, *args, **kwargs):
        """Job-и содирот месозад ва онро ба навбати ``files`` мефиристад."""
        payload = CRMExportJobCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        job = services.create_export_job(
            company=request.company,
            actor=request.user,
            target=data["target"],
            export_format=data["format"],
            filters=data.get("filters") or {},
            has_permission=self._has_permission,
            request=request,
        )
        run_export_job.delay(str(job.pk))
        job.refresh_from_db()  # дар ҳолати eager task аллакай иҷро шудааст
        return Response(
            CRMExportJobSerializer(job, context=self.get_serializer_context()).data,
            status=201,
        )

    # --- боркашӣ -------------------------------------------------------------
    @extend_schema(
        tags=["crm-exports"],
        request=None,
        responses=CRMExportDownloadUrlSerializer,
    )
    @action(detail=True, methods=["post"], url_path="download-url")
    def download_url(self, request, pk=None):
        """URL-и имзошудаи кӯтоҳумр; баъди ``expires_at`` — 410 бо коди возеҳ."""
        job = self.get_object()
        url, expires_in = services.issue_export_download_url(
            job=job,
            actor=request.user,
            has_permission=self._has_permission,
            request=request,
        )
        return Response({"url": url, "expires_in": expires_in})
