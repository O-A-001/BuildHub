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
from django.db.models import QuerySet
from django.utils import timezone
from django_filters import rest_framework as filters
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.permissions.services import authz
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_attendance
from .models_attendance import (
    AttendanceRecord,
    AttendanceSource,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
)
from .scope import require_project_in_scope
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


# *** ЧАРО ``ShiftTemplateViewSet`` ДОИРА НАМЕГИРАД ***
# Шаблони баст («смена 08:00–17:00») танзимоти УМУМИШИРКАТӢ аст ва майдони
# ``project`` надорад. Худи БАСТ (``WorkShift``) доира мегирад.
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


class WorkShiftViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Баст: сохтан аз service (planned_* ҳисобшуда) + bulk-schedule."""

    #: Басти нақшавӣ ҳамеша дар ЯК объект аст — ``project`` ҳатмист.
    project_scope_field = "project_id"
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
        rendered = json_safe(self._render(shift))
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
            data = json_safe(self._render(updated))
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
        return Response(json_safe(result))


class AttendanceRecordFilter(filters.FilterSet):
    """Филтри феҳристи ҳозирӣ — саволҳои экрани саҳроӣ, на «ҳар майдон филтр шавад».

    Синф дар ҳамин файл аст (намунаи ``DefectFilter``-и
    ``apps/construction/views_defect.py``): workforce модули ҷудогонаи филтр
    надорад ва сохтани он барои ЯК feature ҷараёни такрории файл медод.

    *** ЧАРО ``date`` ҲОЛО ДИАПАЗОН ДОРАД ***

    То ин мавҷ ``date`` танҳо ``exact`` буд. Экрани мобилии «ҳафтаи ман» бо
    ин ё ҳафт дархост мефиристод, ё саҳифаи пурраро мекашид ва дар телефон
    филтр мекард — ҳарду роҳ дар шабакаи объект гарон аст. ``date__gte``/
    ``date__lte`` ҳамон қарордоди реестри ҳуҷҷат (``document_date__gte``)-и
    Phase 13 аст, бинобар ин мизоҷ ду услуби ном намебинад.

    *** ЧАРО ``status``/``source`` ОШКОРО ЭЪЛОН ШУДААНД ***

    Ҳамон қарори ``apps/notifications/filters.py``: ``?status=leit`` набояд
    рӯйхати ХОЛИи «200-и боварибахш» диҳад. ``ChoiceFilter`` онро ба ``400``
    бо номи майдон табдил медиҳад. Эълони ошкор рафтори сарҳадро аз ҷузъиёти
    дохилии ``django_filters`` ҷудо мекунад.
    """

    status = filters.ChoiceFilter(choices=AttendanceStatus.choices)
    source = filters.ChoiceFilter(choices=AttendanceSource.choices)
    #: «Аз они ман»: экрани саҳроӣ ID-и корманди худро аз ``/auth/me/``
    #: намеҷӯяд ва онро дар клиент нигоҳ намедорад — сервер онро аз
    #: ``WorkerProfile.user`` мегирад. ``TypedChoiceFilter``, на
    #: ``BooleanFilter``: ``NullBooleanField``-и охирин ``?mine=hatman``-ро
    #: ХОМӮШОНА ба ``None`` табдил медиҳад ва филтр умуман татбиқ намешавад —
    #: боз ҳамон ҷавоби «200-и дурӯғ». Ин ҷо чунин қимат ``400`` мегирад.
    mine = filters.TypedChoiceFilter(
        choices=[("true", "true"), ("false", "false")],
        coerce=lambda raw: raw == "true",
        method="filter_mine",
    )

    class Meta:
        model = AttendanceRecord
        fields = {
            "worker": ["exact"],
            "project": ["exact"],
            "shift": ["exact"],
            "date": ["exact", "gte", "lte"],
        }

    def filter_mine(self, queryset: QuerySet, name: str, value: bool) -> QuerySet:
        """``?mine=true`` -> танҳо сабтҳои профилҳои бо корбари ҷорӣ вобаста.

        ``mine=false`` ҚАСДАН no-op аст, на «сабтҳои дигарон»: экрани саҳроӣ
        танҳо «аз они ман»-ро мепурсад ва маънои «ҳама ба ҷуз ман» ҳеҷ
        истифодабаранда надорад, вале дар роҳи муздгирӣ хатои хатарнок медод.

        Пайванди ``user`` ихтиёрист: агар корбар профили worker надошта
        бошад, ҷавоб ХОЛӢ мешавад (``worker__user`` ҳеҷ сатрро намеёбад) —
        на «ҳама сатрҳо». Изолятсияи ширкат аз ``get_queryset`` меояд, пас
        корбари душиркатӣ дар ҳар ширкат танҳо сабтҳои ҳамон ҷоро мебинад.

        *** ЧАРО ``value: bool`` ЭЪЛОН ШУДААСТ ***

        Ин на танҳо ҳуҷҷат аст: ``drf-spectacular`` барои филтри методӣ аввал
        маҳз ҳамин hint-ро мехонад ва танҳо ҳангоми набудани он кӯшиш мекунад
        майдони моделро аз рӯи номи ``mine`` ёбад. Он роҳ ба ``get_queryset``
        мерасад, ки берун аз дархост ``company_required`` мепартояд —
        ``test_schema_generates_without_any_warning`` маҳз ҳамин огоҳиро
        мегирад.
        """
        if not value:
            return queryset
        user = getattr(self.request, "user", None)
        if user is None or not user.is_authenticated:
            return queryset.none()
        return queryset.filter(worker__user=user)


class AttendanceRecordViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    viewsets.ReadOnlyModelViewSet,
):
    """Сабти ҳозирӣ: танҳо хондан + action-и ``correct``.

    POST/PATCH-и бевосита ҚАСДАН нест — сабти аслӣ танҳо аз check-in/out
    (service) пайдо мешавад ва танҳо тавассути correction тағйир меёбад.
    """

    #: ҲОЗИРИИ КОРГАР — вақти омад/рафт, яъне PII-и рӯзона. Сабт ҳамеша ба
    #: як объект баста аст, бинобар ин роҳ бевосита ``project_id``.
    project_scope_field = "project_id"
    queryset = AttendanceRecord.objects.select_related(
        "worker", "project", "shift", "shift__template"
    ).all()
    serializer_class = AttendanceRecordSerializer
    detail_serializer_class = AttendanceRecordSerializer
    audit_entity = services_attendance.ATTENDANCE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    filterset_class = AttendanceRecordFilter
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
        return Response(json_safe(self._render(record)))

    @extend_schema(
        tags=["workforce-attendance"], responses=AttendanceCorrectionSerializer(many=True)
    )
    @action(detail=True, methods=["get"])
    def corrections(self, request, pk=None):
        record = self.get_object()
        rows = record.corrections.order_by("-created_at")
        return Response(json_safe(AttendanceCorrectionSerializer(rows, many=True).data))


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
    # ``?project=`` аз ПАРАМЕТР меояд — ``get_queryset`` ба ``presence/`` ва
    # ``daily-report-comparison/`` намерасад. Ҳарду рӯйхати номи коргаронро
    # медиҳанд, бинобар ин доира ҳамин ҷо гузошта мешавад.
    require_project_in_scope(request, project)
    return project


class AttendanceCheckInView(APIView):
    """POST /workforce/attendance/check-in/ — оғози ҳозирӣ (idempotent).

    ``Idempotency-Key`` ихтиёрист, вале ба check-out МУВОФИҚ аст: то Phase 15
    check-out калид қабул мекард ва check-in НЕ. Маҳз check-in дар шабакаи
    объект такрор мешавад (телефон ҷавобро нагирифта, дархостро дубора
    мефиристад) — ва такрори он далели пардохт месохт. Ҳимояи дуюм дар қабати
    service аст (``_lock_worker_for_attendance``): дархости БЕ калид низ сатри
    дуюм намесозад.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = MANAGE_ATTENDANCE

    @extend_schema(
        tags=["workforce-attendance"],
        request=AttendanceCheckInSerializer,
        responses={201: AttendanceRecordSerializer},
    )
    @idempotent("attendance_check_in", required=False)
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
        return Response(json_safe(AttendanceRecordSerializer(record).data), status=201)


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
        return Response(json_safe(AttendanceRecordSerializer(record).data))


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
        # ``today/`` рӯйхати сабтҳои ҳозирист (номи коргар + вақти омад).
        # Он ``?project=``-ро ИХТИЁРӢ мегирад, яъне бе доира рӯйхати ПУРРАИ
        # ширкатро медод. Доира аз ҳамон эвалюатори ягона гирифта мешавад.
        scope_q = authz.project_scope_q(
            authz.project_scope_ids(getattr(request, "membership", None))
        )
        rows = (
            AttendanceRecord.objects.for_company(request.company)
            .filter(scope_q)
            .filter(date=today)
            # `shift__template` барои `shift_name` — бе он ҳар сатр як дархости
            # иловагӣ мезад, ва маҳз ин рӯйхат дар PWA-и саҳроӣ дар як экран
            # даҳҳо сатр нишон медиҳад.
            .select_related("worker", "project", "shift", "shift__template")
            .order_by("worker__worker_number", "pk")
        )
        project_id = request.query_params.get("project")
        if project_id:
            rows = rows.filter(project_id=project_id)
        worker_id = request.query_params.get("worker")
        if worker_id:
            rows = rows.filter(worker_id=worker_id)
        return Response(
            json_safe(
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
        return Response(json_safe({"project_id": str(project.pk), "results": rows}))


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
        return Response(json_safe(services_attendance.daily_report_comparison(project, day)))
