"""API-и ҳисоботи рӯзонаи объект (Phase 5.4).

Се қоидаи ҳатмии ин файл (ҳамон қоидаҳои ``crm.views_attachments``):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди
   набуда маънои «БЕ санҷиш»-ро дорад, бинобар ин рӯйхат пурра аст.
2. **Ҳеҷ мантиқи домен дар view нест.** View payload месанҷад ва ба
   ``services_daily`` медиҳад: қулф, матритса, ҷудоии вазифа, таърих ва audit
   ҳамагӣ он ҷоянд.
3. **``DELETE`` вуҷуд надорад (405).** Ҳисобот ҳуҷҷати ҳуқуқист — ҳазфи он
   таърихро мешиканад. Роҳи ягона ``reopen`` ва таҳрир аст.

Иҷозати ``construction.approve`` ду маротиба санҷида мешавад: дар ин ҷо (то
дархост ба service расад) ва дар худи ``services_daily.transition``. Такрор
қасдан аст — service метавонад аз task ё management command ҳам даъват шавад,
ки дар он ҷо ``HasPermission`` умуман кор намекунад.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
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
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_daily as services
from .api_json import jsonable
from .filters_field import DailySiteReportFieldFilter
from .models_daily import DailyReportAttachment, DailySiteReport
from .serializers_daily import (
    DailyReportAttachmentCompleteSerializer,
    DailyReportAttachmentCreatedSerializer,
    DailyReportAttachmentRemoveSerializer,
    DailyReportAttachmentSerializer,
    DailyReportAttachmentUploadSerializer,
    DailyReportDownloadUrlSerializer,
    DailyReportDuplicateSerializer,
    DailyReportHistorySerializer,
    DailyReportTransitionSerializer,
    DailySiteReportCreateSerializer,
    DailySiteReportListSerializer,
    DailySiteReportSerializer,
    DailySiteReportUpdateSerializer,
)

#: Коллексияҳои сатрҳо — ҳамон калидҳои ``services.CHILD_MODELS``.
_COLLECTION_KEYS: tuple[str, ...] = tuple(services.CHILD_MODELS)

#: Scope-и ЯГОНАи идемпотентии оилаи ҳисоботи рӯзона (Phase 15) — ниг.
#: ``views_task._MUTATE_SCOPE``: як калид = як навишт, дар кадом роҳе, ки
#: набошад.
#:
#: ``create`` ин ҷо НЕСТ, зеро он аллакай дарвозаи худро дорад: маҳдудияти
#: ягонагии ``(project, report_date, shift)`` дархости такрориро дар сатҳи база
#: рад мекунад, на ду ҳисоботи ҳамсон месозад.
_MUTATE_SCOPE = "construction_daily_report_mutate"


class DailySiteReportViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Ҳисоботи рӯзона: сохтан, таҳрир, супоридан, тасдиқ, рад, кушодан, нусха."""

    #: Ҳисоботи рӯзона ҳамеша ба ЯК объект (лоиҳа) тааллуқ дорад.
    project_scope_field = "project_id"
    queryset = DailySiteReport.objects.select_related("project", "author", "supervisor").all()
    serializer_class = DailySiteReportSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "history": services.VIEW_PERMISSION,
        "attachment_download_url": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "partial_update": services.MANAGE_PERMISSION,
        "submit": services.MANAGE_PERMISSION,
        "duplicate": services.MANAGE_PERMISSION,
        "request_attachment": services.MANAGE_PERMISSION,
        "complete_attachment": services.MANAGE_PERMISSION,
        "remove_attachment": services.MANAGE_PERMISSION,
        "approve": services.APPROVE_PERMISSION,
        "reject": services.APPROVE_PERMISSION,
        "reopen": services.APPROVE_PERMISSION,
    }
    # ``delete``/``put`` умуман нестанд — DELETE 405 медиҳад.
    http_method_names = ["get", "post", "patch", "head", "options"]
    # Ҳамон майдонҳои кӯҳна + тирезаи ``report_date__gte/lte`` барои экрани
    # саҳроӣ (ниг. ``filters_field``).
    filterset_class = DailySiteReportFieldFilter
    ordering_fields = ["report_date", "created_at", "status"]
    ordering = ["-report_date"]

    # --- ёрирасонҳо ----------------------------------------------------------
    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action in ("list",):
            return queryset
        # Сатрҳо танҳо барои detail кашида мешаванд: дар рӯйхати 25-сатра
        # prefetch-и шаш коллексия шаш дархости иловагӣ мезад ва ҳеҷ як аз
        # онҳо намоиш дода намешуд.
        return queryset.prefetch_related(
            "work_entries",
            "worker_entries",
            "equipment_entries",
            "material_notes",
            "issues",
            "attachments__file",
        )

    def get_serializer_class(self):
        if self.action == "list":
            return DailySiteReportListSerializer
        if self.action == "create":
            return DailySiteReportCreateSerializer
        if self.action == "partial_update":
            return DailySiteReportUpdateSerializer
        return DailySiteReportSerializer

    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷорӣ — ба service ҳамчун callable дода мешавад."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _render(self, report: DailySiteReport, *, status_code: int = 200) -> Response:
        """Ҳисоботро аз нав мехонад, то сатрҳои навишташуда ҷавобро пур кунанд.

        Натиҷа аз ``jsonable`` мегузарад: ``@idempotent`` ҳамин баданро ба
        ``JSONField`` менависад ва ``UUID``-и хом он ҷо 500 медод (ниг.
        ``api_json``).
        """
        fresh = self.get_queryset().filter(pk=report.pk).first()
        return Response(
            jsonable(
                DailySiteReportSerializer(
                    fresh or report, context=self.get_serializer_context()
                ).data
            ),
            status=status_code,
        )

    def _split(self, data: dict) -> tuple[dict, dict]:
        """Payload-и тасдиқшударо ба сарлавҳа ва коллексияҳо ҷудо мекунад."""
        children = {key: data[key] for key in _COLLECTION_KEYS if key in data}
        header = {
            key: value
            for key, value in data.items()
            if key not in _COLLECTION_KEYS
            and key not in ("project", "report_date", "expected_version")
        }
        return header, children

    def _transition(self, request, to_status: str) -> Response:
        """Ҳамаи чор амали гузариш ҳамин ҷо ҷамъ мешаванд."""
        report = self.get_object()
        payload = DailyReportTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = services.transition(
            report=report,
            to_status=to_status,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            reason=payload.validated_data.get("reason", ""),
            has_permission=self._has_permission,
            request=request,
        )
        return self._render(updated)

    # --- сохтан ва таҳрир ----------------------------------------------------
    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailySiteReportCreateSerializer,
        responses=DailySiteReportSerializer,
    )
    def create(self, request, *args, **kwargs):
        """Ҳисоботи нав ҳамчун ``draft``."""
        payload = DailySiteReportCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        header, children = self._split(data)
        report = services.create_report(
            company=request.company,
            actor=request.user,
            project=data["project"],
            report_date=data["report_date"],
            header=header,
            children=children,
            request=request,
        )
        return self._render(report, status_code=201)

    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailySiteReportUpdateSerializer,
        responses=DailySiteReportSerializer,
    )
    def partial_update(self, request, *args, **kwargs):
        """Таҳрири сарлавҳа ва коллексияҳо — танҳо дар ҳолати кушода."""
        report = self.get_object()
        payload = DailySiteReportUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        header, children = self._split(data)
        updated = services.update_report(
            report=report,
            actor=request.user,
            expected_version=data["expected_version"],
            header=header,
            children=children,
            request=request,
        )
        return self._render(updated)

    # --- гузаришҳо -----------------------------------------------------------
    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailyReportTransitionSerializer,
        responses=DailySiteReportSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def submit(self, request, pk=None):
        """Ҳисоботро месупорад — сатр қулф мешавад."""
        return self._transition(request, services.Status.SUBMITTED)

    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailyReportTransitionSerializer,
        responses=DailySiteReportSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def approve(self, request, pk=None):
        """Тасдиқ — муаллиф ҳисоботи ХУДРО тасдиқ карда наметавонад."""
        return self._transition(request, services.Status.APPROVED)

    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailyReportTransitionSerializer,
        responses=DailySiteReportSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def reject(self, request, pk=None):
        """Рад — сабаб ҲАТМист."""
        return self._transition(request, services.Status.REJECTED)

    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailyReportTransitionSerializer,
        responses=DailySiteReportSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def reopen(self, request, pk=None):
        """Кушодани ҳисобот барои таҳрир — сабаб ва иҷозати тасдиқ ҳатмист."""
        return self._transition(request, services.Status.REOPENED)

    # --- нусха ---------------------------------------------------------------
    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailyReportDuplicateSerializer,
        responses=DailySiteReportSerializer,
    )
    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        """Нусхаи ҳисоботи қаблӣ барои санаи нав ҳамчун ``draft``."""
        source = self.get_object()
        payload = DailyReportDuplicateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        copy = services.duplicate_report(
            source=source,
            actor=request.user,
            report_date=payload.validated_data["report_date"],
            shift=payload.validated_data.get("shift"),
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return self._render(copy, status_code=201)

    # --- таърих --------------------------------------------------------------
    @extend_schema(
        tags=["construction-daily-reports"], responses=DailyReportHistorySerializer(many=True)
    )
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Таърихи гузаришҳо аз ҷадвали ЯГОНАИ домен."""
        report = self.get_object()
        rows = services.history_for(report)
        return Response(DailyReportHistorySerializer(rows, many=True).data)

    # --- замимаҳо ------------------------------------------------------------
    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailyReportAttachmentUploadSerializer,
        responses=DailyReportAttachmentCreatedSerializer,
    )
    @action(detail=True, methods=["post"], url_path="attachments")
    def request_attachment(self, request, pk=None):
        """Боркунии замимаро оғоз мекунад (presigned PUT, файли ХУСУСӢ)."""
        report = self.get_object()
        payload = DailyReportAttachmentUploadSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        attachment, presign = services.request_attachment_upload(
            report=report,
            actor=request.user,
            expected_version=data["expected_version"],
            filename=data["filename"],
            content_type=data["content_type"],
            size=data["size"],
            kind=data.get("kind", DailyReportAttachment.Kind.PHOTO),
            caption=data.get("caption", ""),
            issue_id=data.get("issue"),
            request=request,
        )
        body = DailyReportAttachmentSerializer(
            attachment, context=self.get_serializer_context()
        ).data
        return Response({"attachment": body, "upload": presign}, status=201)

    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailyReportAttachmentCompleteSerializer,
        responses=DailyReportAttachmentSerializer,
    )
    @action(detail=True, methods=["post"], url_path="attachments-complete")
    @idempotent(_MUTATE_SCOPE, required=False)
    def complete_attachment(self, request, pk=None):
        """Боркуниро анҷом медиҳад (idempotent) — файл ``ready`` мешавад."""
        report = self.get_object()
        payload = DailyReportAttachmentCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        attachment = self._attachment(report, payload.validated_data["attachment"])
        updated = services.complete_attachment_upload(
            attachment=attachment,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            checksum=payload.validated_data.get("checksum", ""),
            request=request,
        )
        return Response(
            jsonable(
                DailyReportAttachmentSerializer(updated, context=self.get_serializer_context()).data
            )
        )

    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailyReportAttachmentRemoveSerializer,
        responses=DailySiteReportSerializer,
    )
    @action(detail=True, methods=["post"], url_path="attachments-remove")
    def remove_attachment(self, request, pk=None):
        """Замимаро мебардорад — танҳо аз ҳисоботи КУШОДА.

        ``POST``, на ``DELETE``: дар ин viewset ``DELETE`` умуман хомӯш аст
        (ҳисобот ҳуҷҷати ҳуқуқист) ва бардоштани замима ``expected_version``
        мехоҳад, ки дар body меояд.
        """
        report = self.get_object()
        payload = DailyReportAttachmentRemoveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        attachment = self._attachment(report, payload.validated_data["attachment"])
        updated = services.remove_attachment(
            attachment=attachment,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return self._render(updated)

    @extend_schema(
        tags=["construction-daily-reports"],
        request=DailyReportAttachmentCompleteSerializer,
        responses=DailyReportDownloadUrlSerializer,
    )
    @action(detail=True, methods=["post"], url_path="attachments-download-url")
    def attachment_download_url(self, request, pk=None):
        """URL-и имзошудаи кӯтоҳумр — ҳар боркашӣ audit мешавад."""
        report = self.get_object()
        attachment_id = request.data.get("attachment")
        if not attachment_id:
            raise err.ValidationError("ID-и замима ҳатмист.", details={"field": "attachment"})
        attachment = self._attachment(report, attachment_id)
        url, expires_in = services.attachment_download_url(
            attachment=attachment, actor=request.user, request=request
        )
        return Response({"url": url, "expires_in": expires_in})

    def _attachment(self, report: DailySiteReport, attachment_id) -> DailyReportAttachment:
        """Замимаи ҲАМИН ҳисобот — вагарна 404 (на 403).

        Ҷустуҷӯ ҳамеша бо ``report`` маҳдуд аст: ID-и замимаи ҳисоботи дигар
        (ҳатто дар ҳамон ширкат) набояд аз ин роҳ дастрас бошад.
        """
        attachment = (
            DailyReportAttachment.objects.for_company(report.company)
            .select_related("file")
            .filter(report=report, pk=attachment_id)
            .first()
        )
        if attachment is None:
            raise err.NotFound(details={"entity": "daily_report_attachment"})
        return attachment
