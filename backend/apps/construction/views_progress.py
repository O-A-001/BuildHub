"""ViewSet-ҳои пешрафт, ченкунӣ ва далел (Phase 5.5).

View танҳо се кор мекунад: payload-ро бо serializer месанҷад, иҷозат ва
tenant-ро таъмин мекунад ва ба ``services_progress`` мегузарад. Ҳеҷ қоидаи
домен ин ҷо такрор намешавад.

*** ЧАРО РОҲҲО ИН ҶО САБТ НАМЕШАВАНД ***

``apps/construction/urls.py`` файли муштараки оркестратор аст (ниг. docstring-и
он). Сатрҳои сабти зарурӣ дар ҳисоботи агент оварда шудаанд ва тестҳо то васл
шудан ҳамон роҳҳоро тавассути URLconf-и тестӣ мезананд — яъне пас аз васл ҳеҷ
тест тағйир намеёбад.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Callable
from typing import TYPE_CHECKING

from django.db.models import Prefetch
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import ProjectScopedViewSetMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.protocols import GenericViewProtocol
from apps.permissions.services import authz
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_progress as services
from . import services_rollup as rollup
from .api_json import jsonable
from .filters_field import ProgressMeasurementFieldFilter, ProgressUpdateFieldFilter
from .models_progress import (
    ProgressEvidence,
    ProgressMeasurement,
    ProgressSnapshot,
    ProgressStatus,
    ProgressUpdate,
)
from .serializers_progress import (
    ProgressApproveSerializer,
    ProgressDownloadResponseSerializer,
    ProgressEvidenceCompleteSerializer,
    ProgressEvidenceSerializer,
    ProgressEvidenceUploadResponseSerializer,
    ProgressEvidenceUploadSerializer,
    ProgressMeasurementCreateSerializer,
    ProgressMeasurementSerializer,
    ProgressRejectSerializer,
    ProgressReverseSerializer,
    ProgressSnapshotSerializer,
    ProgressUpdateCreateSerializer,
    ProgressUpdateEditSerializer,
    ProgressUpdateSerializer,
    ProjectProgressReportSerializer,
)

if TYPE_CHECKING:
    # Дар runtime синфи асосӣ ``object`` мемонад — ҳамон намунаи
    # ``apps/common/mixins.py``: protocol танҳо ба type checker мегӯяд, ки
    # mixin ҳамеша дар якҷоягӣ бо viewset истифода мешавад.
    _ViewBase = GenericViewProtocol
else:
    _ViewBase = object

#: Scope-и ЯГОНАи идемпотентии оилаи пешрафт (Phase 15).
#:
#: Эълон, ченкунӣ ва далел ЯК scope доранд: барои навбати офлайн онҳо як
#: «бастаи кор»-и телефонанд ва ҳамон калид набояд дар ду роҳ ду навишти
#: гуногун созад — ниг. ``views_task._MUTATE_SCOPE``.
_MUTATE_SCOPE = "construction_progress_mutate"


class _PermissionCheckMixin(_ViewBase):
    """Callable-и ягонаи иҷозат барои қабати service.

    Service набояд ба ``request`` вобаста бошад (онро Celery ва воридкунии
    оммавӣ ҳам даъват мекунанд), бинобар ин ба ҷои объекти дархост функсияи
    содда дода мешавад.
    """

    def permission_checker(self) -> Callable[[str], bool]:
        membership = self.request.membership
        return lambda code: bool(authz.has_permission(membership, code))


def _parse_as_of(value: str | None) -> dt.date | None:
    """``?as_of=YYYY-MM-DD``-ро месанҷад — формати нодуруст 400 медиҳад."""
    if not value:
        return None
    try:
        return dt.date.fromisoformat(value)
    except (TypeError, ValueError) as exc:
        raise err.ValidationError(
            "Санаи `as_of` нодуруст аст (YYYY-MM-DD).", details={"field": "as_of"}
        ) from exc


class ProgressUpdateViewSet(
    _PermissionCheckMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """`/api/v1/construction/progress-updates/` — эълони пешрафт."""

    audit_entity = services.ENTITY_UPDATE
    #: Эълони пешрафт ба лоиҳа мебандад.
    project_scope_field = "project_id"
    queryset = ProgressUpdate.objects.all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "partial_update": services.MANAGE_PERMISSION,
        "submit": services.MANAGE_PERMISSION,
        "reject": services.MANAGE_PERMISSION,
        # Тасдиқ ва бозгардонӣ иҷозати ҷудогона доранд — ҳамон ҷудоии
        # «иҷрокунанда ≠ қабулкунанда».
        "approve": services.APPROVE_PERMISSION,
        "reverse": services.APPROVE_PERMISSION,
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    # Ҳамон майдонҳои кӯҳна + ``reported_at__gte/lte`` ва ``reported_by``.
    filterset_class = ProgressUpdateFieldFilter
    ordering_fields = ["reported_at", "created_at", "percent", "status"]
    ordering = ["-reported_at"]

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .select_related("wbs_node", "reported_by", "location")
            .prefetch_related(
                Prefetch(
                    "evidence", queryset=ProgressEvidence.objects.only("id", "progress_update")
                )
            )
        )

    def get_serializer_class(self):
        if self.action == "create":
            return ProgressUpdateCreateSerializer
        if self.action == "partial_update":
            return ProgressUpdateEditSerializer
        return ProgressUpdateSerializer

    def _render(self, instance):
        """``jsonable`` ҲАТМист: ``@idempotent`` ин баданро нигоҳ медорад."""
        return jsonable(
            ProgressUpdateSerializer(instance, context=self.get_serializer_context()).data
        )

    @extend_schema(
        tags=["construction"],
        request=ProgressUpdateCreateSerializer,
        responses=ProgressUpdateSerializer,
    )
    @idempotent(_MUTATE_SCOPE, required=False)
    def create(self, request, *args, **kwargs):
        write = ProgressUpdateCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = write.validated_data
        node = data["wbs_node"]
        instance = services.record_progress_update(
            company=request.company,
            project=node.project,
            wbs_node=node,
            actor=request.user,
            percent=data.get("percent"),
            method=data["method"],
            note=data.get("note", ""),
            task_id=data.get("task_id"),
            location=data.get("location"),
            reported_at=data.get("reported_at"),
            request=request,
        )
        return Response(self._render(instance), status=201)

    @extend_schema(
        tags=["construction"],
        request=ProgressUpdateEditSerializer,
        responses=ProgressUpdateSerializer,
    )
    def partial_update(self, request, *args, **kwargs):
        write = ProgressUpdateEditSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        instance = self.get_object()
        updated = services.edit_progress_update(
            instance=instance,
            expected_version=write.validated_data["expected_version"],
            actor=request.user,
            percent=write.validated_data.get("percent"),
            note=write.validated_data.get("note"),
            request=request,
        )
        return Response(self._render(updated))

    def _transition_response(self, request, to_status: str, serializer_class):
        write = serializer_class(data=request.data)
        write.is_valid(raise_exception=True)
        instance = self.get_object()
        updated = services.transition_progress_update(
            instance=instance,
            to_status=to_status,
            expected_version=write.validated_data["expected_version"],
            actor=request.user,
            reason=write.validated_data.get("reason", ""),
            has_permission=self.permission_checker(),
            request=request,
        )
        return Response(self._render(updated))

    @extend_schema(
        tags=["construction"],
        request=ProgressApproveSerializer,
        responses=ProgressUpdateSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def submit(self, request, pk=None):
        """Эълонро ба тасдиқ мефиристад."""
        return self._transition_response(
            request, ProgressStatus.SUBMITTED, ProgressApproveSerializer
        )

    @extend_schema(
        tags=["construction"],
        request=ProgressApproveSerializer,
        responses=ProgressUpdateSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def approve(self, request, pk=None):
        """Эълонро тасдиқ мекунад — аз ин лаҳза он ба ҷамъбаст меравад."""
        return self._transition_response(
            request, ProgressStatus.APPROVED, ProgressApproveSerializer
        )

    @extend_schema(
        tags=["construction"],
        request=ProgressRejectSerializer,
        responses=ProgressUpdateSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def reject(self, request, pk=None):
        """Эълонро рад мекунад — сабаб ҳатмист."""
        return self._transition_response(request, ProgressStatus.REJECTED, ProgressRejectSerializer)

    @extend_schema(
        tags=["construction"],
        request=ProgressReverseSerializer,
        responses=ProgressUpdateSerializer,
    )
    @action(detail=True, methods=["post"])
    def reverse(self, request, pk=None):
        """Эълони тасдиқшударо бо сатри ислоҳии нав бекор мекунад."""
        write = ProgressReverseSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        instance = self.get_object()
        original, reversal = services.reverse_progress_update(
            instance=instance,
            expected_version=write.validated_data["expected_version"],
            reason=write.validated_data["reason"],
            actor=request.user,
            has_permission=self.permission_checker(),
            request=request,
        )
        return Response({"original": self._render(original), "reversal": self._render(reversal)})


class ProgressMeasurementViewSet(
    _PermissionCheckMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """`/api/v1/construction/measurements/` — леджери миқдор.

    ``PATCH`` қасдан вуҷуд надорад: сатри леджер таҳрир намешавад — ё рад
    мешавад (то тасдиқ), ё бо бозгардонӣ ботил мегардад.
    """

    audit_entity = services.ENTITY_MEASUREMENT
    #: Сатри леджери миқдор ба лоиҳа мебандад.
    project_scope_field = "project_id"
    queryset = ProgressMeasurement.objects.all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "submit": services.MANAGE_PERMISSION,
        "reject": services.MANAGE_PERMISSION,
        "approve": services.APPROVE_PERMISSION,
        "reverse": services.APPROVE_PERMISSION,
    }
    http_method_names = ["get", "post", "head", "options"]
    # Ҳамон майдонҳои кӯҳна + ``measured_at__gte/lte`` ва ``measured_by``.
    filterset_class = ProgressMeasurementFieldFilter
    ordering_fields = ["measured_at", "created_at", "increment", "status"]
    ordering = ["-measured_at"]

    def get_queryset(self):
        return super().get_queryset().select_related("wbs_node", "measured_by", "location")

    def get_serializer_class(self):
        if self.action == "create":
            return ProgressMeasurementCreateSerializer
        return ProgressMeasurementSerializer

    def _render(self, instance):
        """``jsonable`` ҲАТМист: ``@idempotent`` ин баданро нигоҳ медорад."""
        return jsonable(
            ProgressMeasurementSerializer(instance, context=self.get_serializer_context()).data
        )

    @extend_schema(
        tags=["construction"],
        request=ProgressMeasurementCreateSerializer,
        responses=ProgressMeasurementSerializer,
    )
    # ЭЗОҲ: ин ҷо ДУ қабати идемпотентӣ ҳаст ва ҳарду лозиманд.
    # ``idempotency_key``-и домен сатри ТАКРОРИИ леджерро пешгирӣ мекунад
    # (ҳатто аз Celery ё воридоти оммавӣ), сарлавҳаи ``Idempotency-Key`` бошад
    # ҷавоби ҲАМОН дархости HTTP-ро такрор медиҳад — қабати транспорт.
    @idempotent(_MUTATE_SCOPE, required=False)
    def create(self, request, *args, **kwargs):
        write = ProgressMeasurementCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = write.validated_data
        node = data["wbs_node"]
        instance, created = services.record_measurement(
            company=request.company,
            project=node.project,
            wbs_node=node,
            unit=data["unit"],
            planned_quantity=data["planned_quantity"],
            completed_quantity=data["completed_quantity"],
            actor=request.user,
            note=data.get("note", ""),
            task_id=data.get("task_id"),
            location=data.get("location"),
            measured_at=data.get("measured_at"),
            idempotency_key=data.get("idempotency_key", ""),
            allow_over_plan=data.get("allow_over_plan", False),
            has_permission=self.permission_checker(),
            request=request,
        )
        # Такрори идемпотентӣ 200 мегирад, на 201: клиент бояд фарқи «сохта шуд»
        # ва «аллакай буд»-ро бидонад, вале хато набояд бигирад.
        return Response(self._render(instance), status=201 if created else 200)

    def _transition_response(self, request, to_status: str, serializer_class):
        write = serializer_class(data=request.data)
        write.is_valid(raise_exception=True)
        instance = self.get_object()
        updated = services.transition_measurement(
            instance=instance,
            to_status=to_status,
            expected_version=write.validated_data["expected_version"],
            actor=request.user,
            reason=write.validated_data.get("reason", ""),
            has_permission=self.permission_checker(),
            request=request,
        )
        return Response(self._render(updated))

    @extend_schema(
        tags=["construction"],
        request=ProgressApproveSerializer,
        responses=ProgressMeasurementSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def submit(self, request, pk=None):
        """Ченкуниро ба тасдиқ мефиристад."""
        return self._transition_response(
            request, ProgressStatus.SUBMITTED, ProgressApproveSerializer
        )

    @extend_schema(
        tags=["construction"],
        request=ProgressApproveSerializer,
        responses=ProgressMeasurementSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        """Ченкуниро тасдиқ мекунад — пас аз ин сатр тағйирнопазир мешавад."""
        return self._transition_response(
            request, ProgressStatus.APPROVED, ProgressApproveSerializer
        )

    @extend_schema(
        tags=["construction"],
        request=ProgressRejectSerializer,
        responses=ProgressMeasurementSerializer,
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        """Ченкуниро рад мекунад — сабаб ҳатмист."""
        return self._transition_response(request, ProgressStatus.REJECTED, ProgressRejectSerializer)

    @extend_schema(
        tags=["construction"],
        request=ProgressReverseSerializer,
        responses=ProgressMeasurementSerializer,
    )
    @action(detail=True, methods=["post"])
    def reverse(self, request, pk=None):
        """Ченкунии тасдиқшударо бо сатри МАНФИИ нав ботил мекунад."""
        write = ProgressReverseSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        instance = self.get_object()
        original, reversal = services.reverse_measurement(
            instance=instance,
            expected_version=write.validated_data["expected_version"],
            reason=write.validated_data["reason"],
            actor=request.user,
            has_permission=self.permission_checker(),
            request=request,
        )
        return Response({"original": self._render(original), "reversal": self._render(reversal)})


class ProgressEvidenceViewSet(
    _PermissionCheckMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """`/api/v1/construction/progress-evidence/` — далели PRIVATE."""

    audit_entity = services.ENTITY_EVIDENCE
    #: Далели PRIVATE (акс/видео аз объект) — сатри лоиҳавӣ.
    project_scope_field = "project_id"
    queryset = ProgressEvidence.objects.all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "complete": services.MANAGE_PERMISSION,
        "download": services.VIEW_PERMISSION,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["project", "kind", "progress_update", "measurement"]
    ordering_fields = ["created_at", "captured_at"]
    ordering = ["-created_at"]

    def get_queryset(self):
        return super().get_queryset().select_related("file", "location")

    def get_serializer_class(self):
        if self.action == "create":
            return ProgressEvidenceUploadSerializer
        return ProgressEvidenceSerializer

    @extend_schema(
        tags=["construction"],
        request=ProgressEvidenceUploadSerializer,
        responses=ProgressEvidenceUploadResponseSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = ProgressEvidenceUploadSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = write.validated_data
        evidence, presign = services.request_evidence_upload(
            company=request.company,
            actor=request.user,
            progress_update=data.get("progress_update"),
            measurement=data.get("measurement"),
            kind=data["kind"],
            filename=data["filename"],
            content_type=data["content_type"],
            size=data["size"],
            caption=data.get("caption", ""),
            captured_at=data.get("captured_at"),
            location=data.get("location"),
            request=request,
        )
        payload = {
            "evidence": ProgressEvidenceSerializer(
                evidence, context=self.get_serializer_context()
            ).data,
            "upload": presign,
        }
        return Response(payload, status=201)

    @extend_schema(
        tags=["construction"],
        request=ProgressEvidenceCompleteSerializer,
        responses=ProgressEvidenceSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def complete(self, request, pk=None):
        """Боркуниро анҷом медиҳад — идемпотент."""
        write = ProgressEvidenceCompleteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        evidence = self.get_object()
        updated = services.complete_evidence_upload(
            evidence=evidence,
            actor=request.user,
            expected_version=write.validated_data["expected_version"],
            checksum=write.validated_data.get("checksum", ""),
            request=request,
        )
        return Response(
            jsonable(
                ProgressEvidenceSerializer(updated, context=self.get_serializer_context()).data
            )
        )

    @extend_schema(
        tags=["construction"], request=None, responses=ProgressDownloadResponseSerializer
    )
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        """URL-и имзошудаи кӯтоҳумр барои далел."""
        evidence = self.get_object()
        url, ttl = services.evidence_download_url(
            evidence=evidence, actor=request.user, request=request
        )
        return Response({"url": url, "expires_in": ttl})


class ProjectProgressViewSet(
    ProjectScopedViewSetMixin, TenantScopedViewSetMixin, viewsets.GenericViewSet
):
    """`/api/v1/construction/projects/{id}/progress/` — ҷамъбасти лоиҳа.

    ViewSet-и БЕ ``list``/``retrieve``: рӯйхати лоиҳаҳо аллакай дар
    ``apps.projects`` вуҷуд дорад ва такрори он ду манбаи ҳақиқат медод. Ин ҷо
    танҳо роҳҳои иловагии домени сохтмон сабт мешаванд.

    *** ЧАРО ``lookup_url_kwarg = "project_id"`` ***

    Ин viewset дар router сабт НАМЕШАВАД — ``apps/construction/urls.py`` онро
    бо ``path("projects/<uuid:project_id>/progress/", …)`` васл мекунад, яъне
    kwarg-и URL ``project_id`` аст, на ``pk``. Бе ин ду сатр endpoint дар
    production ``TypeError: progress() got an unexpected keyword argument
    'project_id'`` (500) медод, дар ҳоле ки тестҳо бо URLconf-и худсохт сабз
    буданд. Ҳоло сигнатураи ҳар action ва ``get_object`` ҳарду ҳамон номи
    kwarg-и роҳи ВОҚЕИРО мегиранд.
    """

    #: *** ИН ҶО QUERYSET ХУДИ ``Project`` АСТ ***
    #: Бинобар ин роҳи доира на ``project_id``, балки ``id``-и худи сатр аст.
    #: ``get_object`` аз ҳамин queryset мегузарад, яъне
    #: ``/projects/<лоиҳаи бегона>/progress/`` **404** мегирад, на 403.
    project_scope_field = "id"
    queryset = Project.objects.all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    lookup_url_kwarg = "project_id"
    required_permissions = {
        "progress": services.VIEW_PERMISSION,
        "snapshots": services.VIEW_PERMISSION,
        "capture_snapshot": services.MANAGE_PERMISSION,
    }

    @extend_schema(tags=["construction"], responses=ProjectProgressReportSerializer)
    @action(detail=True, methods=["get"])
    def progress(self, request, project_id=None):
        """Ҷамъбасти дарахт + нақша бар зидди воқеӣ."""
        project = self.get_object()
        report = rollup.project_progress_report(
            project, as_of=_parse_as_of(request.query_params.get("as_of"))
        )
        return Response(ProjectProgressReportSerializer(report).data)

    @extend_schema(tags=["construction"], responses=ProgressSnapshotSerializer(many=True))
    @action(detail=True, methods=["get"])
    def snapshots(self, request, project_id=None):
        """Суратҳои таърихии ҷамъбаст (танҳо сатҳи лоиҳа)."""
        project = self.get_object()
        rows = (
            ProgressSnapshot.objects.for_company(request.company)
            .filter(project=project, wbs_node__isnull=True)
            .order_by("-snapshot_date")[:365]
        )
        return Response(ProgressSnapshotSerializer(rows, many=True).data)

    @extend_schema(
        tags=["construction"],
        request=None,
        responses=ProgressSnapshotSerializer(many=True),
        operation_id="construction_project_capture_snapshot",
    )
    @action(detail=True, methods=["post"], url_path="capture-snapshot")
    def capture_snapshot(self, request, project_id=None):
        """Ҷамъбасти имрӯзро дар сурати таърихӣ мебандад."""
        project = self.get_object()
        rows = rollup.capture_snapshots(
            project,
            as_of=_parse_as_of(request.query_params.get("as_of")),
            actor=request.user,
        )
        return Response(ProgressSnapshotSerializer(rows, many=True).data, status=201)
