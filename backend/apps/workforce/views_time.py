"""API-и 8.6–8.7: корвақт, изофакорӣ, рухсатӣ ва дастрасӣ.

Се қоидаи ҳатмии viewset-ҳои лоиҳа (ҳамон услуби 8.1–8.4):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update`` меравад.**
3. **DELETE = soft-delete бо version.**

*** ЧАРО САТРИ КОРВАҚТ ПАДАРИ ХУДРО ҲАМ ҚУЛФ МЕКУНАД ***

Қоидаҳои «ҷамъи рӯз <= 1440» ва «дубликат» аз болои ТАМОМИ сатрҳои varaqa
ҳисоб мешаванд. Бе қулфи varaqa ду сохтани параллел ҳарду мегузаштанд.
Тартиби қулф детерministӣ аст: ҲАМЕША аввал varaqa (падар), баъд сатр —
deadlock имконнопазир. Пас аз ҳар мутатсияи сатр ҷамъҳои varaqa аз нав
ҳисоб мешаванд (кэши серверӣ).

*** AVAILABILITY ***

``GET /workforce/availability/?date=`` — APIView, на ViewSet: захира надорад.
Роҳи СОБИТ аст ва дар ``urls.py`` ҲАТМАН пеш аз ``router.urls`` меистад
(доми DefaultRouter-pk-и Phase 4/5).
"""

from __future__ import annotations

import datetime as dt
import uuid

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
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.common.versioning import lock_and_check
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_time
from .models_time import (
    LeaveRequest,
    LeaveStatus,
    LeaveType,
    OvertimeRequest,
    OvertimeStatus,
    Timesheet,
    TimesheetEntry,
    TimesheetStatus,
)
from .models_worker import WorkerProfile
from .scope import DistinctProjectScopedViewSetMixin
from .serializers_time import (
    LeaveRequestSerializer,
    LeaveRequestWriteSerializer,
    LeaveTypeSerializer,
    OvertimeRequestSerializer,
    OvertimeRequestWriteSerializer,
    TimesheetEntrySerializer,
    TimesheetEntryWriteSerializer,
    TimesheetSerializer,
    TimesheetWriteSerializer,
    TimeTransitionSerializer,
)
from .views_worker import _PERMISSION_DENY_ALL, VIEW_PERMISSION

VIEW_TIMESHEETS_PERMISSION = "workforce.view_timesheets"
MANAGE_TIMESHEETS_PERMISSION = "workforce.manage_timesheets"
APPROVE_TIMESHEETS_PERMISSION = "workforce.approve_timesheets"
MANAGE_LEAVE_PERMISSION = "workforce.manage_leave"
APPROVE_LEAVE_PERMISSION = "workforce.approve_leave"


# =============================================================================
# Timesheet
# =============================================================================
class TimesheetViewSet(
    AuditContextMixin,
    DistinctProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    viewsets.ModelViewSet,
):
    """Varaqaи корвақт: CRUD + generate + гузаришҳо (матритса дар service)."""

    #: *** ТАБЕЛ — ЧАРО РОҲ АЗ ``entries`` МЕГУЗАРАД, НА АЗ ``worker`` ***
    #: Худи ``Timesheet`` майдони ``project`` надорад: он давраи як корманд
    #: аст ва метавонад кори чанд объектро дар бар гирад. Ду роҳ буд:
    #: ``worker__assignments__project_id`` (кӣ корманди ман аст) ва
    #: ``entries__project_id`` (кори кадом объект дар ин табел ҳисоб шудааст).
    #: Дуюм интихоб шуд, зеро он ДАЛЕЛИ мустақим аст: мудир маҳз ҳамон
    #: табелеро мебинад, ки соатҳои объекти ӯ дар он навишта шудаанд.
    project_scope_field = "entries__project_id"
    #: *** ТАБЕЛИ ХОЛӢ ЛОИҲА НАДОРАД — ВА ОН ҲОЛАТИ СЕВВУМ АСТ ***
    #: Табел аввал ҲОЛӢ сохта мешавад (``generate``/сохтани даврӣ) ва танҳо
    #: баъдтар сатр мегирад. То он лаҳза вай ба ҳеҷ объект тааллуқ надорад:
    #: ин на «маълумоти лоиҳаи бегона», балки варақаи давраи корманд аст —
    #: ҳамон қоидаи ``WorkTeam``-и бе лоиҳа. Бе ин парчам чунин табел на танҳо
    #: аз мудири лоиҳа, балки аз ШӮЪБАИ КАДРҲО низ пинҳон мешуд ва раванди
    #: «сохтан → пур кардан → супоридан» дар ҳамон қадами аввал мешикаст.
    #:
    #: ``__isnull`` маҳз ба худи алоқа зада мешавад
    #: (``entries__project__isnull=True``), яъне LEFT JOIN-и БЕ сатр — табеле,
    #: ки сатраш дар лоиҳаи БЕГОНА аст, ба ин шарт НАМЕАФТАД.
    project_scope_nullable = True
    queryset = Timesheet.objects.select_related("worker", "approved_by").all()
    serializer_class = TimesheetSerializer
    detail_serializer_class = TimesheetSerializer
    audit_entity = services_time.TIMESHEET_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "worker"]
    search_fields: list[str] = []
    ordering_fields = ["period_start", "period_end", "status", "created_at"]
    ordering = ["-period_start", "-created_at"]
    required_permissions = {
        "list": VIEW_TIMESHEETS_PERMISSION,
        "retrieve": VIEW_TIMESHEETS_PERMISSION,
        "create": MANAGE_TIMESHEETS_PERMISSION,
        "update": MANAGE_TIMESHEETS_PERMISSION,
        "partial_update": MANAGE_TIMESHEETS_PERMISSION,
        "destroy": MANAGE_TIMESHEETS_PERMISSION,
        "generate_from_attendance": MANAGE_TIMESHEETS_PERMISSION,
        "submit": MANAGE_TIMESHEETS_PERMISSION,
        "reopen": MANAGE_TIMESHEETS_PERMISSION,
        "approve": APPROVE_TIMESHEETS_PERMISSION,
        "reject": APPROVE_TIMESHEETS_PERMISSION,
        "lock": APPROVE_TIMESHEETS_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return TimesheetWriteSerializer
        return TimesheetSerializer

    @extend_schema(
        tags=["workforce-time"],
        request=TimesheetWriteSerializer,
        responses=TimesheetSerializer,
    )
    @idempotent("timesheet_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        timesheet = services_time.create_timesheet(
            request.company,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        rendered = json_safe(self._render(timesheet))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def update(self, request, *args, **kwargs):
        """PATCH бо қулф: locked-дарвоза + ре-валидатсияи давра/overlap/сатрҳо."""
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            services_time.ensure_timesheet_mutable(instance)
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            kwargs_save = self._actor_kwargs(creating=False)
            kwargs_save["row_version"] = instance.row_version + 1
            updated = write.save(**kwargs_save)
            # Хато ин ҷо тамоми transaction-ро бармегардонад.
            services_time.ensure_period_valid(updated.period_start, updated.period_end)
            services_time.check_timesheet_overlap(
                request.company,
                updated.worker,
                period_start=updated.period_start,
                period_end=updated.period_end,
                exclude_pk=updated.pk,
            )
            out_of_period = (
                TimesheetEntry.objects.for_company(request.company)
                .filter(timesheet=updated)
                .exclude(date__gte=updated.period_start, date__lte=updated.period_end)
                .exists()
            )
            if out_of_period:
                raise err.ValidationError(
                    "Давраи нав сатрҳои мавҷударо берун мемонад.",
                    details={"field": "period_start", "reason": "entries_out_of_period"},
                )
            self._record("updated", updated, new={"fields": sorted(write.validated_data.keys())})
            data = json_safe(self._render(updated))
        return Response(data)

    @extend_schema(tags=["workforce-time"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            services_time.ensure_timesheet_mutable(instance)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- generate ва гузаришҳои ҳолат ----------------------------------------
    @extend_schema(
        tags=["workforce-time"],
        request=TimeTransitionSerializer,
        responses=TimesheetSerializer,
    )
    @action(detail=True, methods=["post"], url_path="generate-from-attendance")
    def generate_from_attendance(self, request, pk=None):
        payload = TimeTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            timesheet = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            services_time.generate_from_attendance(
                timesheet, membership=request.membership, request=request
            )
        return Response(json_safe(self._render(timesheet)))

    def _transition(self, request, new_status: str):
        payload = TimeTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            timesheet = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            services_time.timesheet_transition(
                timesheet,
                new_status,
                membership=request.membership,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(timesheet)))

    @extend_schema(
        tags=["workforce-time"], request=TimeTransitionSerializer, responses=TimesheetSerializer
    )
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        return self._transition(request, TimesheetStatus.SUBMITTED)

    @extend_schema(
        tags=["workforce-time"], request=TimeTransitionSerializer, responses=TimesheetSerializer
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._transition(request, TimesheetStatus.APPROVED)

    @extend_schema(
        tags=["workforce-time"], request=TimeTransitionSerializer, responses=TimesheetSerializer
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._transition(request, TimesheetStatus.REJECTED)

    @extend_schema(
        tags=["workforce-time"], request=TimeTransitionSerializer, responses=TimesheetSerializer
    )
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        return self._transition(request, TimesheetStatus.REOPENED)

    @extend_schema(
        tags=["workforce-time"], request=TimeTransitionSerializer, responses=TimesheetSerializer
    )
    @action(detail=True, methods=["post"])
    def lock(self, request, pk=None):
        return self._transition(request, TimesheetStatus.LOCKED)


class TimesheetEntryViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Сатрҳои varaqa; падар ҳамеша аввал қулф мешавад (ниг. шарҳи модул)."""

    #: Сатри табел ``project``-и ХУДРО дорад (ҳатмист) — доира бевосита.
    project_scope_field = "project_id"
    queryset = TimesheetEntry.objects.select_related("timesheet", "project", "task").all()
    serializer_class = TimesheetEntrySerializer
    detail_serializer_class = TimesheetEntrySerializer
    audit_entity = services_time.TIMESHEET_ENTRY_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["timesheet", "project", "task", "date", "source"]
    search_fields: list[str] = []
    ordering_fields = ["date", "created_at"]
    ordering = ["date", "created_at"]
    required_permissions = {
        "list": VIEW_TIMESHEETS_PERMISSION,
        "retrieve": VIEW_TIMESHEETS_PERMISSION,
        "create": MANAGE_TIMESHEETS_PERMISSION,
        "update": MANAGE_TIMESHEETS_PERMISSION,
        "partial_update": MANAGE_TIMESHEETS_PERMISSION,
        "destroy": MANAGE_TIMESHEETS_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return TimesheetEntryWriteSerializer
        return TimesheetEntrySerializer

    def _locked_parent(self, timesheet: Timesheet) -> Timesheet:
        """Падарро зери қулф аз нав мехонад — ҳамеша ПЕШ аз сатр."""
        return (
            Timesheet.objects.for_company(self.request.company)
            .order_by()
            .select_for_update()
            .get(pk=timesheet.pk)
        )

    @extend_schema(
        tags=["workforce-time"],
        request=TimesheetEntryWriteSerializer,
        responses=TimesheetEntrySerializer,
    )
    @idempotent("timesheet_entry_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = write.validated_data
        with transaction.atomic():
            timesheet = self._locked_parent(data["timesheet"])
            services_time.validate_entry_rules(
                timesheet,
                date=data["date"],
                regular_minutes=data.get("regular_minutes", 0),
                overtime_minutes=data.get("overtime_minutes", 0),
                project=data["project"],
                source=data.get("source", "manual"),
            )
            entry = write.save(
                company=request.company, timesheet=timesheet, **self._actor_kwargs(creating=True)
            )
            services_time.recompute_timesheet_totals(timesheet)
            self._record("created", entry, new={"date": entry.date.isoformat()}, severity="notice")
            rendered = json_safe(self._render(entry))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def update(self, request, *args, **kwargs):
        """PATCH: аввал падар, баъд сатр қулф мешавад; баъд ре-валидатсия."""
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            current = self.get_object()
            timesheet = self._locked_parent(current.timesheet)
            instance = lock_and_check(
                TimesheetEntry,
                pk=current.pk,
                company=request.company,
                expected_version=expected,
                entity_type=self.audit_entity,
            )
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            data = write.validated_data
            target_timesheet = data.get("timesheet", timesheet)
            if target_timesheet.pk != timesheet.pk:
                raise err.ValidationError(
                    "Сатр ба varaqaи дигар кӯчонда намешавад.",
                    details={"field": "timesheet"},
                )
            services_time.validate_entry_rules(
                timesheet,
                date=data.get("date", instance.date),
                regular_minutes=data.get("regular_minutes", instance.regular_minutes),
                overtime_minutes=data.get("overtime_minutes", instance.overtime_minutes),
                project=data.get("project", instance.project),
                source=data.get("source", instance.source),
                exclude_pk=instance.pk,
            )
            kwargs_save = self._actor_kwargs(creating=False)
            kwargs_save["row_version"] = instance.row_version + 1
            updated = write.save(**kwargs_save)
            services_time.recompute_timesheet_totals(timesheet)
            self._record("updated", updated, new={"fields": sorted(data.keys())})
            rendered = json_safe(self._render(updated))
        return Response(rendered)

    @extend_schema(tags=["workforce-time"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            current = self.get_object()
            timesheet = self._locked_parent(current.timesheet)
            services_time.ensure_timesheet_mutable(timesheet)
            instance = lock_and_check(
                TimesheetEntry,
                pk=current.pk,
                company=request.company,
                expected_version=expected,
                entity_type=self.audit_entity,
            )
            instance.soft_delete(by=request.user)
            services_time.recompute_timesheet_totals(timesheet)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


# =============================================================================
# Изофакорӣ
# =============================================================================
# Дархости изофакорӣ ва рухсатӣ ҷузъи парвандаи КАДРианд (``project``
# надоранд) — доира намегиранд; ниг. ``views_worker.py``.
class OvertimeRequestViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Дархости изофакорӣ: CRUD (танҳо draft) + submit/approve/reject/cancel."""

    queryset = OvertimeRequest.objects.select_related("worker", "approver").all()
    serializer_class = OvertimeRequestSerializer
    detail_serializer_class = OvertimeRequestSerializer
    audit_entity = services_time.OVERTIME_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "worker", "date"]
    search_fields: list[str] = []
    ordering_fields = ["date", "status", "created_at"]
    ordering = ["-date", "-created_at"]
    required_permissions = {
        "list": VIEW_TIMESHEETS_PERMISSION,
        "retrieve": VIEW_TIMESHEETS_PERMISSION,
        "create": MANAGE_TIMESHEETS_PERMISSION,
        "update": MANAGE_TIMESHEETS_PERMISSION,
        "partial_update": MANAGE_TIMESHEETS_PERMISSION,
        "destroy": MANAGE_TIMESHEETS_PERMISSION,
        "submit": MANAGE_TIMESHEETS_PERMISSION,
        "cancel": MANAGE_TIMESHEETS_PERMISSION,
        "approve": APPROVE_TIMESHEETS_PERMISSION,
        "reject": APPROVE_TIMESHEETS_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return OvertimeRequestWriteSerializer
        return OvertimeRequestSerializer

    @extend_schema(
        tags=["workforce-time"],
        request=OvertimeRequestWriteSerializer,
        responses=OvertimeRequestSerializer,
    )
    @idempotent("overtime_request_create", required=False)
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        """Таҳрир танҳо дар draft — вагарна 422 ``overtime_invalid``."""
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            services_time.ensure_overtime_editable(instance)
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            kwargs_save = self._actor_kwargs(creating=False)
            kwargs_save["row_version"] = instance.row_version + 1
            updated = write.save(**kwargs_save)
            self._record("updated", updated, new={"fields": sorted(write.validated_data.keys())})
            data = json_safe(self._render(updated))
        return Response(data)

    @extend_schema(tags=["workforce-time"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            services_time.ensure_overtime_editable(instance)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    def _transition(self, request, new_status: str):
        payload = TimeTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            overtime = self.locked_instance(
                expected_version=payload.validated_data["expected_version"]
            )
            services_time.overtime_transition(
                overtime,
                new_status,
                membership=request.membership,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(overtime)))

    @extend_schema(
        tags=["workforce-time"],
        request=TimeTransitionSerializer,
        responses=OvertimeRequestSerializer,
    )
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        return self._transition(request, OvertimeStatus.SUBMITTED)

    @extend_schema(
        tags=["workforce-time"],
        request=TimeTransitionSerializer,
        responses=OvertimeRequestSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._transition(request, OvertimeStatus.APPROVED)

    @extend_schema(
        tags=["workforce-time"],
        request=TimeTransitionSerializer,
        responses=OvertimeRequestSerializer,
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._transition(request, OvertimeStatus.REJECTED)

    @extend_schema(
        tags=["workforce-time"],
        request=TimeTransitionSerializer,
        responses=OvertimeRequestSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, OvertimeStatus.CANCELLED)


# =============================================================================
# Рухсатӣ
# =============================================================================
# *** ЧАРО ``LeaveType`` ДОИРА НАМЕГИРАД ***
# Навъи рухсатӣ («меҳнатӣ», «беруз», «беморӣ») сиёсати КАДРИИ ширкат аст ва
# майдони ``project`` надорад. Худи ДАРХОСТИ рухсатӣ доира мегирад.
class LeaveTypeViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Луғати навъҳои рухсатӣ — CRUD-и оддӣ бо version-lock."""

    queryset = LeaveType.objects.all()
    serializer_class = LeaveTypeSerializer
    detail_serializer_class = LeaveTypeSerializer
    audit_entity = services_time.LEAVE_TYPE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["kind"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_LEAVE_PERMISSION,
        "update": MANAGE_LEAVE_PERMISSION,
        "partial_update": MANAGE_LEAVE_PERMISSION,
        "destroy": MANAGE_LEAVE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(tags=["workforce-time"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class LeaveRequestViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Дархости рухсатӣ: CRUD (танҳо draft) + submit/approve/reject/cancel."""

    queryset = LeaveRequest.objects.select_related("worker", "leave_type", "approved_by").all()
    serializer_class = LeaveRequestSerializer
    detail_serializer_class = LeaveRequestSerializer
    audit_entity = services_time.LEAVE_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "worker", "leave_type"]
    search_fields: list[str] = []
    ordering_fields = ["start_date", "end_date", "status", "created_at"]
    ordering = ["-start_date", "-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_LEAVE_PERMISSION,
        "update": MANAGE_LEAVE_PERMISSION,
        "partial_update": MANAGE_LEAVE_PERMISSION,
        "destroy": MANAGE_LEAVE_PERMISSION,
        "submit": MANAGE_LEAVE_PERMISSION,
        "cancel": MANAGE_LEAVE_PERMISSION,
        "approve": APPROVE_LEAVE_PERMISSION,
        "reject": APPROVE_LEAVE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return LeaveRequestWriteSerializer
        return LeaveRequestSerializer

    @extend_schema(
        tags=["workforce-time"],
        request=LeaveRequestWriteSerializer,
        responses=LeaveRequestSerializer,
    )
    @idempotent("leave_request_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        leave = services_time.create_leave_request(
            request.company,
            membership=request.membership,
            request=request,
            **write.validated_data,
        )
        rendered = json_safe(self._render(leave))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def update(self, request, *args, **kwargs):
        """Таҳрир танҳо дар draft — вагарна 422 ``leave_transition_invalid``."""
        partial = kwargs.pop("partial", False)
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            services_time.ensure_leave_editable(instance)
            write = self.get_serializer(instance, data=request.data, partial=partial)
            write.is_valid(raise_exception=True)
            kwargs_save = self._actor_kwargs(creating=False)
            kwargs_save["row_version"] = instance.row_version + 1
            updated = write.save(**kwargs_save)
            if updated.end_date < updated.start_date:
                raise err.ValidationError(
                    "Анҷоми рухсатӣ аз оғозаш пештар буда наметавонад.",
                    details={"field": "end_date"},
                )
            self._record("updated", updated, new={"fields": sorted(write.validated_data.keys())})
            data = json_safe(self._render(updated))
        return Response(data)

    @extend_schema(tags=["workforce-time"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            services_time.ensure_leave_editable(instance)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    def _payload(self, request) -> dict:
        payload = TimeTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        return payload.validated_data

    @extend_schema(
        tags=["workforce-time"], request=TimeTransitionSerializer, responses=LeaveRequestSerializer
    )
    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        data = self._payload(request)
        with transaction.atomic():
            leave = self.locked_instance(expected_version=data["expected_version"])
            services_time.leave_transition(
                leave,
                LeaveStatus.SUBMITTED,
                membership=request.membership,
                reason=data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(leave)))

    @extend_schema(
        tags=["workforce-time"], request=TimeTransitionSerializer, responses=LeaveRequestSerializer
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        data = self._payload(request)
        with transaction.atomic():
            leave = self.locked_instance(expected_version=data["expected_version"])
            services_time.approve_leave(leave, membership=request.membership, request=request)
        return Response(json_safe(self._render(leave)))

    @extend_schema(
        tags=["workforce-time"], request=TimeTransitionSerializer, responses=LeaveRequestSerializer
    )
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        data = self._payload(request)
        with transaction.atomic():
            leave = self.locked_instance(expected_version=data["expected_version"])
            services_time.leave_transition(
                leave,
                LeaveStatus.REJECTED,
                membership=request.membership,
                reason=data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(leave)))

    @extend_schema(
        tags=["workforce-time"], request=TimeTransitionSerializer, responses=LeaveRequestSerializer
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        data = self._payload(request)
        with transaction.atomic():
            leave = self.locked_instance(expected_version=data["expected_version"])
            services_time.cancel_leave(
                leave,
                membership=request.membership,
                reason=data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(leave)))


# =============================================================================
# Дастрасӣ (availability)
# =============================================================================
class WorkerAvailabilityView(APIView):
    """``GET /workforce/availability/?date=YYYY-MM-DD[&worker=<id>]``.

    Ҳисоби серверии шаш ҳолат (ниг. ``services_time.worker_availability``).
    Бе ``date`` — имрӯз (Asia/Dushanbe, ``timezone.localdate``). ID-и
    worker-и бегона 404 мегирад (tenant isolation), на сатри холӣ.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permission = VIEW_PERMISSION

    @extend_schema(tags=["workforce-time"], responses={200: dict})
    def get(self, request):
        raw_date = request.query_params.get("date", "")
        if raw_date:
            try:
                on_date = dt.date.fromisoformat(raw_date)
            except ValueError as exc:
                raise err.ValidationError(
                    "Санаи нодуруст — формати YYYY-MM-DD лозим аст.",
                    details={"field": "date", "received": raw_date},
                ) from exc
        else:
            on_date = timezone.localdate()

        # ``availability/`` феҳристи КАДРист (кӣ имрӯз озод аст) — ҳамон
        # қоидаи ``WorkerViewSet``: доира намегирад.
        workers = (
            WorkerProfile.objects.for_company(request.company)
            .select_related("primary_trade")
            .order_by("worker_number")
        )
        raw_worker = request.query_params.get("worker", "")
        if raw_worker:
            try:
                worker_pk = uuid.UUID(raw_worker)
            except ValueError as exc:
                raise err.ValidationError(
                    "ID-и корманд нодуруст аст.",
                    details={"field": "worker", "received": raw_worker},
                ) from exc
            workers = workers.filter(pk=worker_pk)
            if not workers.exists():
                # Tenant isolation: ID-и бегона 404, на рӯйхати холии гумроҳкунанда.
                raise err.NotFound("Корманд ёфт нашуд.", details={"worker_id": raw_worker})
        results = [services_time.worker_availability(worker, on_date) for worker in workers]
        return Response(json_safe({"date": on_date.isoformat(), "results": results}))
