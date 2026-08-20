"""API-и ҷадвал, marra, вобастагӣ, baseline ва тақвим (Phase 5.2).

*** ЧАРО РОҲҲО ИН ҶО ЭЪЛОН МЕШАВАНД, ВАЛЕ САБТ НЕ ***

`apps/construction/urls.py` ба оркестратор тааллуқ дорад (ҳашт агент якҷоя кор
мекунанд). Барои он ки ҳар агент ба як файл нанависад, ин модул рӯйхати
тайёри `SCHEDULE_URLPATTERNS`-ро содир мекунад ва оркестратор онро ЯК сатр
дохил мекунад. Тартиби дохили рӯйхат аллакай дуруст аст: сегментҳои СОБИТ
(`critical-path`, `change-status`, `compare`) пеш аз роҳҳои параметрдор
меистанд, вагарна `critical-path` ҳамчун `pk` гирифта мешавад — маҳз ҳамон
камбудии `filter-options` дар Phase 4.

*** ЧАРО ROUTER ИСТИФОДА НАМЕШАВАД ***

Роҳҳои ин домен ду сатҳ доранд (`projects/{id}/…`), ки `DefaultRouter` онро бе
пакети иловагӣ намедиҳад. `ViewSet.as_view({...})` ҳамон ViewSet-ро бе
router кор мефармояд ва `self.action`-ро дуруст мегузорад, бинобар ин
`HasPermission` ва audit бетағйир кор мекунанд.
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from django.db import IntegrityError, transaction
from django.urls import path
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import ProjectScopedViewSetMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.versioning import lock_and_check, parse_expected_version
from apps.permissions.services import authz
from apps.projects.models import Project
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_calendar as cal
from . import services_schedule as svc
from .models_schedule import (
    ConstructionMilestone,
    ConstructionSchedule,
    NonWorkingDay,
    ScheduleBaseline,
    ScheduleEntry,
    TaskDependency,
    WorkingCalendar,
)
from .serializers_schedule import (
    BaselineCompareResponseSerializer,
    ConstructionMilestoneSerializer,
    ConstructionMilestoneWriteSerializer,
    ConstructionScheduleSerializer,
    ConstructionScheduleWriteSerializer,
    CriticalPathResponseSerializer,
    MilestoneStatusChangeSerializer,
    NonWorkingDaySerializer,
    NonWorkingDayWriteSerializer,
    ScheduleBaselineCaptureSerializer,
    ScheduleBaselineDetailSerializer,
    ScheduleBaselineSerializer,
    ScheduleEntryCreateSerializer,
    ScheduleEntrySerializer,
    ScheduleEntryUpdateSerializer,
    ScheduleGraphVersionSerializer,
    ScheduleStatusChangeSerializer,
    TaskDependencyCreateSerializer,
    TaskDependencySerializer,
    WorkingCalendarPreviewSerializer,
    WorkingCalendarSerializer,
    WorkingCalendarWriteSerializer,
)

TAG = "construction-schedule"


class ProjectScopedMixin:
    """Лоиҳаро аз URL мегирад ва ба ширкати ҷорӣ маҳдуд мекунад.

    Лоиҳаи ширкати дигар 404 медиҳад, на 403 — вагарна худи ҷавоб мавҷудияти
    захираи tenant-и бегонаро тасдиқ мекард.
    """

    kwargs: dict
    request: Any
    _project_cache: Project | None = None

    def get_project(self) -> Project:
        cached = self._project_cache
        if cached is not None:
            return cached
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        project = Project.objects.for_company(company).filter(pk=self.kwargs["project_id"]).first()
        if project is None:
            raise err.ConstructionProjectNotFound()
        # *** ДАРВОЗАИ ЯГОНАИ ДОИРАИ ЛОИҲА БАРОИ ТАМОМИ 5.2 ***
        # Ҷадвал, сатрҳо, marra, вобастагиҳо ва baseline лоиҳаро аз URL
        # мегиранд, на аз ``get_queryset`` — филтри ``ProjectScopedViewSetMixin``
        # ба онҳо ҲЕҶ ГОҲ намерасад. Ҳамаи ~20 амалиёти ``SCHEDULE_URLPATTERNS``
        # маҳз аз ҳамин як функсия мегузаранд, бинобар ин доира ин ҷо як бор
        # гузошта мешавад ва ҳеҷ роҳи гурез намемонад.
        # Ҷавоб ҳамон ``ConstructionProjectNotFound`` аст, ки барои лоиҳаи
        # набуда: 403 худаш мавҷудияти лоиҳаро тасдиқ мекард.
        if not authz.project_in_scope(getattr(self.request, "membership", None), project.pk):
            raise err.ConstructionProjectNotFound()
        self._project_cache = project
        return project

    def get_schedule(self, *, required: bool = True) -> ConstructionSchedule | None:
        project = self.get_project()
        schedule = (
            ConstructionSchedule.objects.for_company(self.request.company)
            .filter(project=project)
            .select_related("project", "calendar")
            .first()
        )
        if schedule is None and required:
            raise err.NotFound(
                "Барои ин лоиҳа ҷадвал сохта нашудааст.",
                details={"reason": "schedule_missing", "project_id": str(project.pk)},
            )
        return schedule


def _schedule_payload(schedule: ConstructionSchedule) -> dict[str, Any]:
    return dict(ConstructionScheduleSerializer(schedule).data)


# =============================================================================
# Ҷадвали лоиҳа
# =============================================================================
class ProjectScheduleViewSet(ProjectScopedMixin, viewsets.ViewSet):
    """Ҷадвали як лоиҳа — сохтан, навсозӣ, ҳолат ва critical path."""

    # `queryset` танҳо барои `drf-spectacular` аст — ин ViewSet-и оддӣ аст ва
    # генератори схема бе он навъи параметрҳои роҳро дарёфта наметавонад
    # («could not derive type of path parameter»). Бо ин атрибут вай навъи
    # UUID-ро аз калиди аслии модел мегирад.
    #
    # ЭЗОҲ: пештар ин шарҳ ба `router.register("schedules")` ишора мекард. Он
    # сабт ХОРИҶ ШУД (ниг. `urls.py`, банди 5.2): роҳи ҳамвори `schedules/{id}/`
    # `project_id` надошт ва ҳамеша 500 медод. Роҳҳои ЯГОНАИ ҳақиқӣ дар
    # `SCHEDULE_URLPATTERNS`-и поёнанд ва ҳамаашон `projects/{project_id}/…`.
    queryset = ConstructionSchedule.objects.all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "retrieve": "construction.view",
        "create": "construction.plan",
        "partial_update": "construction.plan",
        "change_status": "construction.plan",
        "critical_path": "construction.view",
    }

    @extend_schema(tags=[TAG], responses=ConstructionScheduleSerializer)
    def retrieve(self, request, project_id=None):
        schedule = self.get_schedule()
        assert schedule is not None
        return Response(_schedule_payload(schedule))

    @extend_schema(
        tags=[TAG],
        request=ConstructionScheduleWriteSerializer,
        responses=ConstructionScheduleSerializer,
    )
    def create(self, request, project_id=None):
        """Ҷадвалро месозад ё мавҷударо бармегардонад (идемпотент)."""
        project = self.get_project()
        existing = (
            ConstructionSchedule.objects.for_company(request.company)
            .filter(project=project)
            .first()
        )
        if existing is not None:
            return Response(_schedule_payload(existing), status=200)
        write = ConstructionScheduleWriteSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        schedule = svc.create_schedule(
            request.company,
            project,
            actor=request.user,
            request=request,
            **write.validated_data,
        )
        return Response(_schedule_payload(schedule), status=201)

    @extend_schema(
        tags=[TAG],
        request=ConstructionScheduleWriteSerializer,
        responses=ConstructionScheduleSerializer,
    )
    def partial_update(self, request, project_id=None):
        expected = parse_expected_version(request.data)
        schedule = self.get_schedule()
        assert schedule is not None
        write = ConstructionScheduleWriteSerializer(
            data=request.data, partial=True, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        updated = svc.update_schedule(
            schedule,
            expected_version=expected,
            actor=request.user,
            request=request,
            **write.validated_data,
        )
        return Response(_schedule_payload(updated))

    @extend_schema(
        tags=[TAG],
        request=ScheduleStatusChangeSerializer,
        responses=ConstructionScheduleSerializer,
    )
    def change_status(self, request, project_id=None):
        schedule = self.get_schedule()
        assert schedule is not None
        payload = ScheduleStatusChangeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = svc.change_schedule_status(
            schedule,
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            reason=payload.validated_data.get("reason", ""),
            actor=request.user,
            request=request,
        )
        return Response(_schedule_payload(updated))

    @extend_schema(tags=[TAG], responses=CriticalPathResponseSerializer)
    def critical_path(self, request, project_id=None):
        schedule = self.get_schedule()
        assert schedule is not None
        result = svc.critical_path(schedule)
        return Response(
            CriticalPathResponseSerializer(
                {
                    "project_start": result.project_start,
                    "project_finish": result.project_finish,
                    "critical_path": result.critical_path,
                    "nodes": [node.__dict__ for node in result.nodes],
                }
            ).data
        )

    def get_serializer_context(self) -> dict[str, Any]:
        return {"request": self.request, "view": self}


# =============================================================================
# Сатрҳои ҷадвал
# =============================================================================
class ScheduleEntryViewSet(ProjectScopedMixin, TenantScopedViewSetMixin, viewsets.GenericViewSet):
    """Санаҳои гиреҳҳои WBS дар ҷадвали лоиҳа."""

    queryset = ScheduleEntry.objects.all()
    serializer_class = ScheduleEntrySerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    audit_entity = "construction_schedule_entry"
    required_permissions = {
        "list": "construction.view",
        "retrieve": "construction.view",
        "create": "construction.plan",
        "partial_update": "construction.plan",
        "destroy": "construction.archive",
    }
    ordering = ["planned_start", "id"]

    def get_queryset(self):
        queryset = super().get_queryset().select_related("node", "schedule")
        schedule = self.get_schedule(required=False)
        if schedule is None:
            return queryset.none()
        return queryset.filter(schedule=schedule).order_by("node__code", "id")

    @extend_schema(tags=[TAG], responses=ScheduleEntrySerializer(many=True))
    def list(self, request, project_id=None):
        page = self.paginate_queryset(self.get_queryset())
        serializer = ScheduleEntrySerializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    @extend_schema(tags=[TAG], responses=ScheduleEntrySerializer)
    def retrieve(self, request, project_id=None, pk=None):
        return Response(ScheduleEntrySerializer(self.get_object()).data)

    @extend_schema(
        tags=[TAG], request=ScheduleEntryCreateSerializer, responses=ScheduleEntrySerializer
    )
    def create(self, request, project_id=None):
        schedule = self.get_schedule()
        assert schedule is not None
        payload = ScheduleEntryCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        node = data.pop("node")
        entry = svc.create_entry(schedule, node=node, actor=request.user, request=request, **data)
        return Response(ScheduleEntrySerializer(entry).data, status=201)

    @extend_schema(
        tags=[TAG], request=ScheduleEntryUpdateSerializer, responses=ScheduleEntrySerializer
    )
    def partial_update(self, request, project_id=None, pk=None):
        entry = self.get_object()
        # `partial=True` ин ҷо ҚАСДАН нест: он `expected_version`-ро низ
        # ихтиёрӣ мекард ва қулфи optimistic хомӯшона хомӯш мешуд.
        payload = ScheduleEntryUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        expected = data.pop("expected_version")
        updated = svc.update_entry(
            entry,
            expected_version=expected,
            actor=request.user,
            request=request,
            **data,
        )
        return Response(ScheduleEntrySerializer(updated).data)

    @extend_schema(tags=[TAG], request=ScheduleGraphVersionSerializer, responses=None)
    def destroy(self, request, project_id=None, pk=None):
        expected = parse_expected_version(request.data)
        entry = self.get_object()
        # Ҳазфи сатр ҳам тағйири СОХТОРИ нақша аст — ҳамон дарвозаи `create`.
        svc.assert_plan_editable(entry.schedule, action="delete_entry")
        with transaction.atomic():
            locked = lock_and_check(
                ScheduleEntry,
                pk=entry.pk,
                company=request.company,
                expected_version=expected,
                entity_type=self.audit_entity,
            )
            locked.soft_delete(by=request.user)
        return Response(status=204)


# =============================================================================
# Marraҳо
# =============================================================================
class ConstructionMilestoneViewSet(
    ProjectScopedMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Marraҳои лоиҳа. Ҳолат ТАНҲО тавассути `change-status` иваз мешавад."""

    queryset = ConstructionMilestone.objects.all()
    serializer_class = ConstructionMilestoneWriteSerializer
    detail_serializer_class = ConstructionMilestoneSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    audit_entity = "construction_milestone"
    required_permissions = {
        "list": "construction.view",
        "retrieve": "construction.view",
        "create": "construction.plan",
        "partial_update": "construction.plan",
        "change_status": "construction.manage",
        "destroy": "construction.archive",
    }
    # PUT қасдан манъ аст: marra майдонҳои ҳисобшуда дорад (`status` танҳо
    # тавассути `change-status` иваз мешавад) ва навсозии ПУРРА онҳоро
    # хомӯшона нест мекард. Бе ин сатр router `put -> update`-ро васл мекард ва
    # он ЯГОНА амали навишти БЕ иҷозат мемонд — гейти
    # `tests/test_construction_routing.py` маҳз ҳаминро гирифт.
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "is_critical"]
    ordering_fields = ["planned_date", "name", "status"]
    ordering = ["planned_date", "name"]

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .filter(project=self.get_project())
            .select_related("owner", "node")
        )

    def get_serializer_class(self):
        if self.action in ("list", "retrieve"):
            return ConstructionMilestoneSerializer
        return ConstructionMilestoneWriteSerializer

    def get_serializer_context(self) -> dict[str, Any]:
        context = super().get_serializer_context()
        context["project"] = self.get_project()
        return context

    @extend_schema(tags=[TAG], responses=ConstructionMilestoneSerializer(many=True))
    def list(self, request, project_id=None):
        return super().list(request)

    @extend_schema(tags=[TAG], responses=ConstructionMilestoneSerializer)
    def retrieve(self, request, project_id=None, pk=None):
        return Response(ConstructionMilestoneSerializer(self.get_object()).data)

    @extend_schema(
        tags=[TAG],
        request=ConstructionMilestoneWriteSerializer,
        responses=ConstructionMilestoneSerializer,
    )
    def create(self, request, project_id=None):
        return super().create(request)

    @extend_schema(
        tags=[TAG],
        request=ConstructionMilestoneWriteSerializer,
        responses=ConstructionMilestoneSerializer,
    )
    def partial_update(self, request, project_id=None, pk=None):
        return super().update(request, partial=True)

    @extend_schema(tags=[TAG], request=ScheduleGraphVersionSerializer, responses=None)
    def destroy(self, request, project_id=None, pk=None):
        expected = parse_expected_version(request.data)
        with transaction.atomic():
            milestone = self.locked_instance(expected_version=expected)
            milestone.soft_delete(by=request.user)
        self._record("deleted", milestone, severity="warning")
        return Response(status=204)

    @extend_schema(
        tags=[TAG],
        request=MilestoneStatusChangeSerializer,
        responses=ConstructionMilestoneSerializer,
    )
    def change_status(self, request, project_id=None, pk=None):
        milestone = self.get_object()
        payload = MilestoneStatusChangeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = svc.change_milestone_status(
            milestone,
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            reason=payload.validated_data.get("reason", ""),
            actual_date=payload.validated_data.get("actual_date"),
            actor=request.user,
            request=request,
        )
        return Response(ConstructionMilestoneSerializer(updated).data)

    def perform_create(self, serializer):
        project = self.get_project()
        schedule = self.get_schedule(required=False)
        # `owner` FK ба `User` аст — queryset-и tenant-scoped онро НАМЕПӮШАД
        # (ниг. `services_schedule.assert_milestone_owner`).
        svc.assert_milestone_owner(self.request.company, serializer.validated_data.get("owner"))
        instance = serializer.save(
            company=self.request.company,
            project=project,
            schedule=schedule,
            created_by=self.request.user,
            updated_by=self.request.user,
        )
        self._record("created", instance, new={"name": instance.name}, severity="notice")

    def perform_update(self, serializer):
        svc.assert_milestone_owner(self.request.company, serializer.validated_data.get("owner"))
        super().perform_update(serializer)


# =============================================================================
# Вобастагиҳо
# =============================================================================
class TaskDependencyViewSet(ProjectScopedMixin, TenantScopedViewSetMixin, viewsets.GenericViewSet):
    """Граф вобастагиҳои лоиҳа. Ҳар тағйир графро қулф мекунад."""

    queryset = TaskDependency.objects.all()
    serializer_class = TaskDependencySerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    audit_entity = "construction_dependency"
    required_permissions = {
        "list": "construction.view",
        "retrieve": "construction.view",
        "create": "construction.plan",
        "destroy": "construction.plan",
    }
    ordering = ["id"]

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .filter(project=self.get_project())
            .select_related("predecessor", "successor")
            .order_by("predecessor__code", "successor__code", "id")
        )

    @extend_schema(tags=[TAG], responses=TaskDependencySerializer(many=True))
    def list(self, request, project_id=None):
        page = self.paginate_queryset(self.get_queryset())
        return self.get_paginated_response(TaskDependencySerializer(page, many=True).data)

    @extend_schema(tags=[TAG], responses=TaskDependencySerializer)
    def retrieve(self, request, project_id=None, pk=None):
        return Response(TaskDependencySerializer(self.get_object()).data)

    @extend_schema(
        tags=[TAG], request=TaskDependencyCreateSerializer, responses=TaskDependencySerializer
    )
    def create(self, request, project_id=None):
        schedule = self.get_schedule()
        assert schedule is not None
        payload = TaskDependencyCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        dependency = svc.create_dependency(
            schedule,
            predecessor=data["predecessor"],
            successor=data["successor"],
            dependency_type=data["dependency_type"],
            lag_days=data["lag_days"],
            notes=data.get("notes", ""),
            expected_version=data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(TaskDependencySerializer(dependency).data, status=201)

    @extend_schema(tags=[TAG], request=ScheduleGraphVersionSerializer, responses=None)
    def destroy(self, request, project_id=None, pk=None):
        schedule = self.get_schedule()
        assert schedule is not None
        payload = ScheduleGraphVersionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        svc.delete_dependency(
            schedule,
            self.get_object(),
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(status=204)


# =============================================================================
# Baseline
# =============================================================================
class ScheduleBaselineViewSet(
    ProjectScopedMixin, TenantScopedViewSetMixin, viewsets.GenericViewSet
):
    """Snapshot-ҳои нақша ва муқоисаи онҳо бо ҳолати ҷорӣ."""

    queryset = ScheduleBaseline.objects.all()
    serializer_class = ScheduleBaselineSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    audit_entity = "construction_baseline"
    required_permissions = {
        "list": "construction.view",
        "retrieve": "construction.view",
        "create": "construction.plan",
        "compare": "construction.view",
    }
    ordering = ["-captured_at"]

    def get_queryset(self):
        queryset = super().get_queryset().select_related("captured_by", "schedule")
        schedule = self.get_schedule(required=False)
        if schedule is None:
            return queryset.none()
        return queryset.filter(schedule=schedule).order_by("-captured_at")

    @extend_schema(tags=[TAG], responses=ScheduleBaselineSerializer(many=True))
    def list(self, request, project_id=None):
        page = self.paginate_queryset(self.get_queryset())
        return self.get_paginated_response(ScheduleBaselineSerializer(page, many=True).data)

    @extend_schema(tags=[TAG], responses=ScheduleBaselineDetailSerializer)
    def retrieve(self, request, project_id=None, pk=None):
        return Response(ScheduleBaselineDetailSerializer(self.get_object()).data)

    @extend_schema(
        tags=[TAG],
        request=ScheduleBaselineCaptureSerializer,
        responses=ScheduleBaselineSerializer,
    )
    def create(self, request, project_id=None):
        schedule = self.get_schedule()
        assert schedule is not None
        payload = ScheduleBaselineCaptureSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        baseline = svc.capture_baseline(
            schedule,
            name=payload.validated_data.get("name", ""),
            reason=payload.validated_data["reason"],
            expected_version=payload.validated_data["expected_version"],
            supersede=payload.validated_data.get("supersede", False),
            actor=request.user,
            request=request,
        )
        return Response(ScheduleBaselineSerializer(baseline).data, status=201)

    @extend_schema(tags=[TAG], request=None, responses=BaselineCompareResponseSerializer)
    def compare(self, request, project_id=None, pk=None):
        baseline = self.get_object()
        return Response(BaselineCompareResponseSerializer(svc.compare_baseline(baseline)).data)


# =============================================================================
# Тақвим
# =============================================================================
@contextmanager
def _calendar_integrity_guard() -> Iterator[None]:
    """Маҳдудияти ягонагии тақвим бояд 409 диҳад, на 500.

    `transaction.atomic()` ин ҷо ҲАТМИСТ: пас аз `IntegrityError` transaction
    вайроншуда мемонад ва бе savepoint ҳар пурсиши минбаъда низ хато медод —
    яъне ҷавоби «фаҳмо» умуман сохта намешуд.
    """
    try:
        with transaction.atomic():
            yield
    except IntegrityError as exc:
        mapped = svc.map_calendar_integrity_error(exc)
        if mapped is None:
            raise
        raise mapped from exc


class WorkingCalendarViewSet(
    ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Тақвимҳои корӣ ва рӯзҳои истиснои онҳо."""

    #: ``WorkingCalendar.project`` ИХТИЁРӢ аст (``null=True``): тақвими бе
    #: лоиҳа тақвими УМУМИШИРКАТӢ аст (иди миллӣ, рӯзи истироҳат) ва ҳар
    #: лоиҳа онро мерос мегирад. Аз ин рӯ ``nullable`` — вагарна мудири лоиҳа
    #: тақвими асосии ширкатро гум мекард ва ҷадвали ӯ рӯзҳои иди миллиро
    #: корӣ мешумурд.
    project_scope_field = "project_id"
    project_scope_nullable = True
    queryset = WorkingCalendar.objects.all()
    serializer_class = WorkingCalendarWriteSerializer
    detail_serializer_class = WorkingCalendarSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    audit_entity = "construction_calendar"
    required_permissions = {
        "list": "construction.view",
        "retrieve": "construction.view",
        "create": "construction.plan",
        "partial_update": "construction.plan",
        "destroy": "construction.archive",
    }
    filterset_fields = ["project", "is_default"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]

    def get_serializer_class(self):
        if self.action in ("list", "retrieve"):
            return WorkingCalendarSerializer
        return WorkingCalendarWriteSerializer

    def get_required_permission(self, request):
        # Роҳҳои иловагӣ дар `required_permissions` нестанд ва бе ин харита
        # `HasPermission` онҳоро БЕ ягон иҷозат мегузаронд.
        if self.action == "non_working_days":
            return "construction.view" if request.method == "GET" else "construction.plan"
        if self.action == "non_working_day_delete":
            return "construction.plan"
        if self.action == "preview":
            return "construction.view"
        return self.required_permissions.get(self.action)

    def perform_create(self, serializer):
        data = serializer.validated_data
        svc.assert_calendar_unique(
            self.request.company,
            code=data.get("code", ""),
            project=data.get("project"),
            is_default=data.get("is_default", False),
        )
        super().perform_create(serializer)

    def perform_update(self, serializer):
        instance = serializer.instance
        data = serializer.validated_data
        svc.assert_calendar_unique(
            self.request.company,
            code=data.get("code", instance.code),
            project=data.get("project", instance.project),
            is_default=data.get("is_default", instance.is_default),
            exclude_pk=instance.pk,
        )
        super().perform_update(serializer)

    @extend_schema(tags=[TAG], responses=WorkingCalendarSerializer(many=True))
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(tags=[TAG], responses=WorkingCalendarSerializer)
    def retrieve(self, request, *args, **kwargs):
        return super().retrieve(request, *args, **kwargs)

    @extend_schema(
        tags=[TAG], request=WorkingCalendarWriteSerializer, responses=WorkingCalendarSerializer
    )
    def create(self, request, *args, **kwargs):
        with _calendar_integrity_guard():
            return super().create(request, *args, **kwargs)

    @extend_schema(
        tags=[TAG], request=WorkingCalendarWriteSerializer, responses=WorkingCalendarSerializer
    )
    def partial_update(self, request, *args, **kwargs):
        with _calendar_integrity_guard():
            return super().update(request, partial=True)

    @extend_schema(tags=[TAG], request=ScheduleGraphVersionSerializer, responses=None)
    def destroy(self, request, *args, **kwargs):
        expected = parse_expected_version(request.data)
        with transaction.atomic():
            calendar = self.locked_instance(expected_version=expected)
            calendar.soft_delete(by=request.user)
        self._record("deleted", calendar, severity="warning")
        return Response(status=204)

    @extend_schema(
        tags=[TAG],
        methods=["GET"],
        responses=NonWorkingDaySerializer(many=True),
    )
    @extend_schema(
        tags=[TAG],
        methods=["POST"],
        request=NonWorkingDayWriteSerializer,
        responses=NonWorkingDaySerializer,
    )
    def non_working_days(self, request, pk=None):
        """Рӯзи истисно маънои ТАМОМИ тақвимро иваз мекунад.

        Бинобар ин он ҳамон қоидаи mutation-и муҳимро дорад: `expected_version`
        + қулфи сатри тақвим + бумпи `row_version`. Бе бумп клиенте, ки версияи
        тақвимро кеш кардааст, тағйири маънои онро умуман намедид, ва ду
        нақшакаш метавонистанд ҳамзамон рӯзи идона илова кунанд.
        """
        if request.method != "POST":
            calendar = self.get_object()
            days = NonWorkingDay.objects.for_company(request.company).filter(calendar=calendar)
            return Response(NonWorkingDaySerializer(days.order_by("day"), many=True).data)

        expected = parse_expected_version(request.data)
        write = NonWorkingDayWriteSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        calendar = self.get_object()
        with transaction.atomic():
            locked = lock_and_check(
                WorkingCalendar,
                pk=calendar.pk,
                company=request.company,
                expected_version=expected,
                entity_type=self.audit_entity,
            )
            existing = (
                NonWorkingDay.objects.for_company(request.company)
                .filter(calendar=locked, day=write.validated_data["day"])
                .exists()
            )
            if existing:
                raise err.Conflict(
                    "Барои ин сана истиснои тақвим аллакай ҳаст.",
                    details={"reason": "duplicate", "day": str(write.validated_data["day"])},
                )
            day = write.save(company=request.company, calendar=locked)
            self._bump_calendar(locked)
        self._record("exception_added", locked, new={"day": str(day.day)})
        return Response(NonWorkingDaySerializer(day).data, status=201)

    @extend_schema(tags=[TAG], request=ScheduleGraphVersionSerializer, responses=None)
    def non_working_day_delete(self, request, pk=None, day_id=None):
        expected = parse_expected_version(request.data)
        calendar = self.get_object()
        with transaction.atomic():
            locked = lock_and_check(
                WorkingCalendar,
                pk=calendar.pk,
                company=request.company,
                expected_version=expected,
                entity_type=self.audit_entity,
            )
            day = (
                NonWorkingDay.objects.for_company(request.company)
                .filter(calendar=locked, pk=day_id)
                .first()
            )
            if day is None:
                raise err.NotFound()
            day.soft_delete(by=request.user)
            self._bump_calendar(locked)
        self._record("exception_removed", locked, old={"day": str(day.day)})
        return Response(status=204)

    def _bump_calendar(self, calendar: WorkingCalendar) -> None:
        calendar.row_version += 1
        calendar.updated_by = self.request.user
        calendar.save(update_fields=["row_version", "updated_by", "updated_at"])

    @extend_schema(tags=[TAG], responses=WorkingCalendarPreviewSerializer)
    def preview(self, request, pk=None):
        """Тақвими ҳалшуда — барои санҷиши танзимот пеш аз нақшакашӣ."""
        calendar = self.get_object()
        spec = cal.spec_from_calendar(calendar)
        return Response(
            WorkingCalendarPreviewSerializer(
                {
                    "calendar_id": calendar.pk,
                    "timezone": spec.timezone_name,
                    "today": cal.today(spec),
                    "working_days": sorted(spec.working_weekdays),
                    "holidays": sorted(spec.holidays),
                    "extra_working": sorted(spec.extra_working),
                }
            ).data
        )


# =============================================================================
# Роҳҳо — оркестратор ин рӯйхатро ЯК сатр дохил мекунад.
# =============================================================================
_PROJECT = "projects/<uuid:project_id>/"

SCHEDULE_URLPATTERNS = [
    # --- тақвим (роҳҳои собит аввал) ---
    path(
        "calendars/",
        WorkingCalendarViewSet.as_view({"get": "list", "post": "create"}, detail=False),
        name="construction-calendar-list",
    ),
    path(
        "calendars/<uuid:pk>/non-working-days/<uuid:day_id>/",
        WorkingCalendarViewSet.as_view({"delete": "non_working_day_delete"}, detail=True),
        name="construction-calendar-exception-detail",
    ),
    path(
        "calendars/<uuid:pk>/non-working-days/",
        WorkingCalendarViewSet.as_view(
            {"get": "non_working_days", "post": "non_working_days"}, detail=True
        ),
        name="construction-calendar-exceptions",
    ),
    path(
        "calendars/<uuid:pk>/preview/",
        WorkingCalendarViewSet.as_view({"get": "preview"}, detail=True),
        name="construction-calendar-preview",
    ),
    path(
        "calendars/<uuid:pk>/",
        WorkingCalendarViewSet.as_view(
            {"get": "retrieve", "patch": "partial_update", "delete": "destroy"}, detail=True
        ),
        name="construction-calendar-detail",
    ),
    # --- ҷадвали лоиҳа ---
    path(
        f"{_PROJECT}schedule/critical-path/",
        ProjectScheduleViewSet.as_view({"get": "critical_path"}, detail=False),
        name="construction-schedule-critical-path",
    ),
    path(
        f"{_PROJECT}schedule/change-status/",
        ProjectScheduleViewSet.as_view({"post": "change_status"}, detail=False),
        name="construction-schedule-change-status",
    ),
    path(
        f"{_PROJECT}schedule/entries/<uuid:pk>/",
        ScheduleEntryViewSet.as_view(
            {"get": "retrieve", "patch": "partial_update", "delete": "destroy"}, detail=True
        ),
        name="construction-schedule-entry-detail",
    ),
    path(
        f"{_PROJECT}schedule/entries/",
        ScheduleEntryViewSet.as_view({"get": "list", "post": "create"}, detail=False),
        name="construction-schedule-entry-list",
    ),
    path(
        f"{_PROJECT}schedule/",
        ProjectScheduleViewSet.as_view(
            {"get": "retrieve", "post": "create", "patch": "partial_update"}, detail=False
        ),
        name="construction-schedule-detail",
    ),
    # --- marraҳо ---
    path(
        f"{_PROJECT}milestones/<uuid:pk>/change-status/",
        ConstructionMilestoneViewSet.as_view({"post": "change_status"}, detail=True),
        name="construction-milestone-change-status",
    ),
    path(
        f"{_PROJECT}milestones/<uuid:pk>/",
        ConstructionMilestoneViewSet.as_view(
            {"get": "retrieve", "patch": "partial_update", "delete": "destroy"}, detail=True
        ),
        name="construction-milestone-detail",
    ),
    path(
        f"{_PROJECT}milestones/",
        ConstructionMilestoneViewSet.as_view({"get": "list", "post": "create"}, detail=False),
        name="construction-milestone-list",
    ),
    # --- вобастагиҳо ---
    path(
        f"{_PROJECT}dependencies/<uuid:pk>/",
        TaskDependencyViewSet.as_view({"get": "retrieve", "delete": "destroy"}, detail=True),
        name="construction-dependency-detail",
    ),
    path(
        f"{_PROJECT}dependencies/",
        TaskDependencyViewSet.as_view({"get": "list", "post": "create"}, detail=False),
        name="construction-dependency-list",
    ),
    # --- baseline ---
    path(
        f"{_PROJECT}baselines/<uuid:pk>/compare/",
        ScheduleBaselineViewSet.as_view({"post": "compare"}, detail=True),
        name="construction-baseline-compare",
    ),
    path(
        f"{_PROJECT}baselines/<uuid:pk>/",
        ScheduleBaselineViewSet.as_view({"get": "retrieve"}, detail=True),
        name="construction-baseline-detail",
    ),
    path(
        f"{_PROJECT}baselines/",
        ScheduleBaselineViewSet.as_view({"get": "list", "post": "create"}, detail=False),
        name="construction-baseline-list",
    ),
]
