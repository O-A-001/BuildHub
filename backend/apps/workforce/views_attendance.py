"""API-и 8.5: қолиби баст, баст, ҳозирӣ ва роҳҳои собити check-in/out.

Се қоидаи ҳатмии viewset-ҳои лоиҳа (ҳамон услуби 8.1–8.4):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update`` меравад.**
3. **DELETE = soft-delete бо version.**

*** РОҲҲОИ СОБИТ ***

``/workforce/attendance/check-in|check-out|today|presence|
daily-report-comparison/`` — APIView-ҳо, на action-ҳои viewset: захираи pk
надоранд ва дар ``urls.py`` ҲАТМАН пеш аз ``router.urls`` меистанд (доми
DefaultRouter-pk-и Phase 4/5).

*** ИҶОЗАТҲО ***

view_attendance — хондан; manage_attendance — check-in/out ва нақшаи баст;
correct_attendance — ислоҳи сабти аслӣ (танҳо тавассути correction).
"""

from __future__ import annotations

import datetime as dt

from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import safe_json
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_attendance
from .models_attendance import AttendanceRecord, ShiftTemplate, WorkShift
from .serializers_attendance import (
    AttendanceCheckInSerializer,
    AttendanceCheckOutSerializer,
    AttendanceCorrectionRequestSerializer,
    AttendanceCorrectionSerializer,
    AttendanceRecordSerializer,
    ShiftBulkScheduleSerializer,
    ShiftTemplateSerializer,
    WorkShiftSerializer,
    WorkShiftWriteSerializer,
)
from .views_worker import _PERMISSION_DENY_ALL

VIEW_ATTENDANCE = "workforce.view_attendance"
MANAGE_ATTENDANCE = "workforce.manage_attendance"
CORRECT_ATTENDANCE = "workforce.correct_attendance"


class ShiftTemplateViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Қолиби баст: CRUD-и одӣ (валидатсияи соатҳо дар serializer)."""

    queryset = ShiftTemplate.objects.all()
    serializer_class = ShiftTemplateSerializer
    detail_serializer_class = ShiftTemplateSerializer
    audit_entity = services_attendance.SHIFT_TEMPLATE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["crosses_midnight"]
    search_fields = ["name"]
    ordering_fields = ["name", "start_time", "created_at"]
    ordering = ["name"]
    required_permissions = {
        "list": VIEW_ATTENDANCE,
        "retrieve": VIEW_ATTENDANCE,
        "create": MANAGE_ATTENDANCE,
        "update": MANAGE_ATTENDANCE,
        "partial_update": MANAGE_ATTENDANCE,
        "destroy": MANAGE_ATTENDANCE,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(tags=["workforce-attendance"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class WorkShiftViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Баст: сохтан аз service (planned_* ҳисобшуда) + bulk-schedule."""

    queryset = WorkShift.objects.select_related("worker", "team", "project", "template").all()
    serializer_class = WorkShiftSerializer
    detail_serializer_class = WorkShiftSerializer
    audit_entity = services_attendance.WORK_SHIFT_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "worker", "team", "project", "template", "date"]
    search_fields: list[str] = []
    ordering_fields = ["date", "planned_start", "status", "created_at"]
    ordering = ["-date", "-created_at"]
    required_permissions = {
        "list": VIEW_ATTENDANCE,
        "retrieve": VIEW_ATTENDANCE,
        "create": MANAGE_ATTENDANCE,
        "update": MANAGE_ATTENDANCE,
        "partial_update": MANAGE_ATTENDANCE,
        "destroy": MANAGE_ATTENDANCE,
        "bulk_schedule": MANAGE_ATTENDANCE,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return WorkShiftWriteSerializer
        return WorkShiftSerializer

    @extend_schema(
        tags=["workforce-attendance"],
        request=WorkShiftWriteSerializer,
        responses=WorkShiftSerializer,
    )
    @idempotent("work_shift_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        shift = services_attendance.schedule_shift(
            request.company,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        rendered = safe_json(self._render(shift))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def update(self, request, *args, **kwargs):
        """PATCH бо қулф + ре-валидатсия (XOR, дубликат, planned-и нав)."""
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            kwargs_save = self._actor_kwargs(creating=False)
            kwargs_save["row_version"] = instance.row_version + 1
            updated = write.save(**kwargs_save)
            # Хато ин ҷо тамоми transaction-ро бармегардонад.
            services_attendance.revalidate_shift_update(updated)
            self._record("updated", updated, new={"fields": sorted(write.validated_data.keys())})
            data = safe_json(self._render(updated))
        return Response(data)

    @extend_schema(tags=["workforce-attendance"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=["workforce-attendance"],
        request=ShiftBulkScheduleSerializer,
        responses={200: None},
    )
    @action(detail=False, methods=["post"], url_path="bulk-schedule")
    @idempotent("work_shift_bulk_schedule", required=False)
    def bulk_schedule(self, request):
        payload = ShiftBulkScheduleSerializer(data=request.data, context={"request": request})
        payload.is_valid(raise_exception=True)
        result = services_attendance.bulk_schedule_team(
            request.company,
            membership=request.membership,
            team=payload.validated_data["team"],
            project=payload.validated_data["project"],
            template=payload.validated_data["template"],
            dates=payload.validated_data["dates"],
            request=request,
        )
        return Response(safe_json(result))


class AttendanceRecordViewSet(
    AuditContextMixin, InventoryViewSetMixin, viewsets.ReadOnlyModelViewSet
):
    """Сабти ҳозирӣ: танҳо хондан + action-и ``correct``.

    POST/PATCH-и бевосита ҚАСДАН нест — сабти аслӣ танҳо аз check-in/out
    (service) пайдо мешавад ва танҳо тавассути correction тағйир меёбад.
    """

    queryset = AttendanceRecord.objects.select_related(
        "worker", "project", "shift", "shift__template"
    ).all()
    serializer_class = AttendanceRecordSerializer
    detail_serializer_class = AttendanceRecordSerializer
    audit_entity = services_attendance.ATTENDANCE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    filterset_fields = ["status", "source", "worker", "project", "shift", "date"]
    search_fields: list[str] = []
    ordering_fields = ["date", "check_in", "status", "created_at"]
    ordering = ["-date", "-created_at"]
    required_permissions = {
        "list": VIEW_ATTENDANCE,
        "retrieve": VIEW_ATTENDANCE,
        "correct": CORRECT_ATTENDANCE,
        "corrections": VIEW_ATTENDANCE,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=["workforce-attendance"],
        request=AttendanceCorrectionRequestSerializer,
        responses=AttendanceRecordSerializer,
    )
    @action(detail=True, methods=["post"])
    def correct(self, request, pk=None):
        payload = AttendanceCorrectionRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            record = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            services_attendance.correct_attendance(
                record,
                field=payload.validated_data["field"],
                new_value=payload.validated_data["new_value"],
                reason=payload.validated_data["reason"],
                membership=request.membership,
                request=request,
            )
        return Response(safe_json(self._render(record)))

    @extend_schema(
        tags=["workforce-attendance"], responses=AttendanceCorrectionSerializer(many=True)
    )
    @action(detail=True, methods=["get"])
    def corrections(self, request, pk=None):
        record = self.get_object()
        rows = record.corrections.order_by("-created_at")
        return Response(safe_json(AttendanceCorrectionSerializer(rows, many=True).data))


# =============================================================================
# Роҳҳои собит (пеш аз router!)
# =============================================================================
def _resolve_project(request) -> Project:
    """``?project=`` -> объекти лоиҳа; бегона/носанҷида 404 (tenant isolation)."""
    project_id = request.query_params.get("project")
    if not project_id:
        raise err.ValidationError("Параметри project ҳатмист.", details={"field": "project"})
    project = Project.objects.for_company(request.company).filter(pk=project_id).first()
    if project is None:
        raise err.NotFound("Лоиҳа ёфт нашуд.", details={"project_id": str(project_id)})
    return project


class AttendanceCheckInView(APIView):
    """POST /workforce/attendance/check-in/ — оғози ҳозирӣ."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = MANAGE_ATTENDANCE

    @extend_schema(
        tags=["workforce-attendance"],
        request=AttendanceCheckInSerializer,
        responses={201: AttendanceRecordSerializer},
    )
    def post(self, request):
        payload = AttendanceCheckInSerializer(data=request.data, context={"request": request})
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        record = services_attendance.check_in(
            data["worker"],
            data["project"],
            data.get("shift"),
            source=data["source"],
            membership=request.membership,
            request=request,
            moment=data.get("at"),
        )
        return Response(safe_json(AttendanceRecordSerializer(record).data), status=201)


class AttendanceCheckOutView(APIView):
    """POST /workforce/attendance/check-out/ — анҷоми ҳозирӣ (idempotent)."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = MANAGE_ATTENDANCE

    @extend_schema(
        tags=["workforce-attendance"],
        request=AttendanceCheckOutSerializer,
        responses=AttendanceRecordSerializer,
    )
    @idempotent("attendance_check_out", required=False)
    def post(self, request):
        payload = AttendanceCheckOutSerializer(data=request.data, context={"request": request})
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        record = services_attendance.check_out(
            data["worker"],
            data["project"],
            membership=request.membership,
            request=request,
            moment=data.get("at"),
        )
        return Response(safe_json(AttendanceRecordSerializer(record).data))


class AttendanceTodayView(APIView):
    """GET /workforce/attendance/today/ — сабтҳои имрӯза (localdate).

    Филтрҳои ихтиёрӣ: ``?project=`` ва ``?worker=``.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = VIEW_ATTENDANCE

    @extend_schema(tags=["workforce-attendance"], responses=AttendanceRecordSerializer(many=True))
    def get(self, request):
        today = timezone.localdate()
        rows = (
            AttendanceRecord.objects.for_company(request.company)
            .filter(date=today)
            .select_related("worker", "project", "shift")
            .order_by("worker__worker_number", "pk")
        )
        project_id = request.query_params.get("project")
        if project_id:
            rows = rows.filter(project_id=project_id)
        worker_id = request.query_params.get("worker")
        if worker_id:
            rows = rows.filter(worker_id=worker_id)
        return Response(
            safe_json(
                {
                    "date": today.isoformat(),
                    "results": AttendanceRecordSerializer(rows, many=True).data,
                }
            )
        )


class SitePresenceView(APIView):
    """GET /workforce/attendance/presence/?project= — ҳозир дар объект."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = VIEW_ATTENDANCE

    @extend_schema(tags=["workforce-attendance"], responses={200: None})
    def get(self, request):
        project = _resolve_project(request)
        rows = services_attendance.site_presence(project, moment=timezone.now())
        return Response(safe_json({"project_id": str(project.pk), "results": rows}))


class DailyReportComparisonView(APIView):
    """GET .../daily-report-comparison/?project=&date= — ТАНҲО огоҳӣ."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = VIEW_ATTENDANCE

    @extend_schema(tags=["workforce-attendance"], responses={200: None})
    def get(self, request):
        project = _resolve_project(request)
        raw_date = request.query_params.get("date")
        if not raw_date:
            raise err.ValidationError("Параметри date ҳатмист.", details={"field": "date"})
        try:
            day = dt.date.fromisoformat(raw_date)
        except ValueError:
            raise err.ValidationError(
                "Санаи нодуруст (YYYY-MM-DD).", details={"field": "date", "received": raw_date}
            ) from None
        return Response(safe_json(services_attendance.daily_report_comparison(project, day)))
