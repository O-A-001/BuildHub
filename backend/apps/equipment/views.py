"""API-и модули таҷҳизот (Phase 6.8).

Се қоидаи ҳатмии viewset-ҳо ҳамон қоидаҳои `warehouse.views_*` мебошанд:
ҳар action калиди худро дар ``required_permissions`` дорад (``default`` —
коди «ҳеҷ кас надорад»), ҳар mutation бо ``expected_version`` зери қулф
меравад, DELETE = soft-delete бо version.

*** ЧАРО ИҶОЗАТҲО АЗ `warehouse.*` ҲАСТАНД ***

Реестри permissions файли муштараки ҳамаи мавҷҳост — коди нави `equipment.*`
он ҷо илова намешавад (қарори W3). Таҷҳизот амалан дороии анбор аст:
дидан — `warehouse.view`, идора — `warehouse.manage`, додан ба лоиҳа
(assignment) — ҳамон `warehouse.issue`, ки мавод медиҳад.

*** ДОИРАИ ЛОИҲА — ҚАБАТИ ДУЮМ ПАС АЗ TENANT ***

То ин тағйир ҳар viewset-и ин модул танҳо ба саволи «кадом ШИРКАТ?» ҷавоб
медод: мудири лоиҳае, ки МАҲЗ ба як лоиҳа таъин шудааст, дар
``/equipment/equipment/`` техникаи ҲАМАИ лоиҳаҳоро мегирифт (ҳамон камбудӣ,
ки дар молия бо ``invoices owner=9 pm=9 engineer=9`` чен шуда буд).

*** ЧАРО РОҲ АЗ ``warehouse``, ВА НА АЗ ``current_project`` ***

Кӯшиши аввал ``current_project_id`` буд — ва он ПАНҶ тести МАВҶУДАРО сурх
кард. Ин рақамҳо ҳадс нестанд, балки иҷрои воқеии
``tests/test_equipment.py`` мебошанд::

    test_return_makes_available                        404 != 200
    test_double_assignment_conflict                    404 != 409
    test_equipment_destroy_with_active_assignment…     404 != 409
    test_maintenance_record_start_blocked_when_assigned 404 != 409
    test_assignments_read_only_endpoint            count 0 != 1

Сабаб ЯК ҷумла аст: ``current_project`` ҶОЙГИРШАВИИ МУВАҚҚАТист, на
соҳибият. Анбордор техникаро ба лоиҳа медиҳад (``/assign/`` маҳз ҳамин
майдонро мегузорад) — ва ҳамон лаҳза онро ГУМ мекунад, зеро худаш ба ҳеҷ
лоиҳа таъин нашудааст. Яъне ӯ метавонад техника ДИҲАД, вале ҳеҷ гоҳ
ПАС ГИРИФТА наметавонад. Ин на «сиёсати сахт», балки шикастани корҷараён аст.

Соҳибияти техника дар ``warehouse`` аст — ҳамон майдоне, ки docstring-и боло
«дороии анбор» меномад ва ҳамон роҳе, ки ``apps/warehouse/views_stock.py``
барои захира интихоб кардааст (``warehouse__project_id`` +
``nullable=True``). Аз ин рӯ ТАМОМИ модул ЯК роҳ дорад:

* ``warehouse__project_id`` — худи техника;
* ``equipment__warehouse__project_id`` — ҳар чизи ба техника баста (таъин,
  сабти соат, нақша/сабти хизматрасонӣ, корношоямӣ, ҳуҷҷат). Касе, ки
  таҷҳизотро мебинад, таърихи онро низ мебинад, ва баръакс — нусхабардории
  лоиҳа ба ҳар ҷадвал ду манбаи ҳақиқат месохт.

``project_scope_nullable = True`` дар ҳама ҷо: анбори МАРКАЗӢ
(``warehouse.project IS NULL``) ва техникаи ҳанӯз ба ҳеҷ анбор набаста
дороии УМУМИШИРКАТӢ мебошанд ва ба ҳама намоён мемонанд.

⚠️ **ҚАРЗИ ОШКОР.** Техникаи ба анбори лоиҳаи B баста, вале ҲОЗИР дар
майдони лоиҳаи A кор карда истода, ба мудири A намоён НЕСТ. Барои ин шарти
дуюм (``current_project_id IN scope``) лозим аст ва он ``Q``-и ду-шохаро
талаб мекунад, ки ``ProjectScopedViewSetMixin`` (дар ``apps/common``, берун
аз доираи ин мавҷ) ҳоло надорад. Дар маълумоти ҳозира ин ҳолат вуҷуд надорад:
ҳар техника ё анбори марказӣ дорад, ё умуман анбор надорад.
"""

from __future__ import annotations

import uuid

from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework import status as http_status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_downtime_attachments, services_equipment
from .models_equipment import (
    Equipment,
    EquipmentAssignment,
    EquipmentCategory,
    EquipmentDocument,
    EquipmentDowntime,
    EquipmentDowntimeAttachment,
    EquipmentMaintenancePlan,
    EquipmentMaintenanceRecord,
    EquipmentUsageLog,
)
from .serializers import (
    ActionSerializer,
    DowntimeAttachmentCompleteSerializer,
    DowntimeAttachmentDownloadUrlSerializer,
    DowntimeAttachmentUploadResponseSerializer,
    DowntimeAttachmentUploadSerializer,
    DowntimeResolveSerializer,
    EquipmentAssignmentSerializer,
    EquipmentAssignSerializer,
    EquipmentCategorySerializer,
    EquipmentDocumentSerializer,
    EquipmentDowntimeAttachmentSerializer,
    EquipmentDowntimeSerializer,
    EquipmentMaintenancePlanSerializer,
    EquipmentMaintenanceRecordSerializer,
    EquipmentReturnSerializer,
    EquipmentSerializer,
    EquipmentStartMaintenanceSerializer,
    EquipmentUsageLogSerializer,
    MaintenanceCompleteSerializer,
    MaintenanceScheduleSerializer,
)

VIEW_PERMISSION = "warehouse.view"
MANAGE_PERMISSION = "warehouse.manage"
ISSUE_PERMISSION = "warehouse.issue"

#: Коди «ҳеҷ кас надорад» — action-и фаромӯшшуда пӯшида мемонад.
_PERMISSION_DENY_ALL = "warehouse.__unmapped_action__"

_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_PERMISSION,
    "update": MANAGE_PERMISSION,
    "partial_update": MANAGE_PERMISSION,
    "destroy": MANAGE_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}


class _EquipmentCrudViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и умумӣ: tenant-scope, version-lock, audit, soft-delete."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EQUIPMENT
    required_permissions = _CRUD_PERMISSIONS
    # PUT нест — қарордоди лоиҳа PATCH-и қисмист.
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def check_destroy_allowed(self, instance) -> None:
        """Hook — синфи мушаххас истифодаи сатрро месанҷад (пешфарз: озод)."""

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            self.check_destroy_allowed(instance)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class _ReadOnlyViewSet(
    AuditContextMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EQUIPMENT
    # «default» ин ҷо ҚАСДАН view аст, на deny-all: viewset сирф хониш аст
    # (http_method_names танҳо GET) ва deny-all методи нораворо ба 403
    # мебурд, дар ҳоле ки ҷавоби дуруст 405 аст — «чунин амал вуҷуд надорад»
    # (ҳамон қарори StockItemViewSet-и warehouse).
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "default": VIEW_PERMISSION,
    }
    http_method_names = ["get", "head", "options"]


# =============================================================================
# Категория
# =============================================================================
class EquipmentCategoryViewSet(_EquipmentCrudViewSet):
    queryset = EquipmentCategory.objects.all()
    serializer_class = EquipmentCategorySerializer
    audit_entity = "equipment_category"
    filterset_fields: list[str] = []
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]

    def check_destroy_allowed(self, instance: EquipmentCategory) -> None:
        if instance.equipment.exists():
            raise err.Conflict(
                "Категорияи дорои таҷҳизот ҳазф намешавад.",
                details={"category": str(instance.pk)},
            )


# =============================================================================
# Таҷҳизот + actions
# =============================================================================
class EquipmentViewSet(ProjectScopedViewSetMixin, _EquipmentCrudViewSet):
    #: Доираи лоиҳа — аз АНБОРИ ХОНАГӢ, на аз ҷойгиршавии ҷорӣ.
    #: Ниг. блоки «ДОИРАИ ЛОИҲА» дар docstring-и модул: ``current_project``
    #: ҳолати МУВАҚҚАТист ва техникаро аз худи анбордор пинҳон мекард.
    #: ``nullable=True`` — анбори марказӣ (``warehouse.project IS NULL``) ва
    #: техникаи бе анбор дороии УМУМИШИРКАТианд.
    project_scope_field = "warehouse__project_id"
    project_scope_nullable = True
    queryset = Equipment.objects.select_related("category", "warehouse", "current_project").all()
    serializer_class = EquipmentSerializer
    audit_entity = services_equipment.ENTITY_EQUIPMENT
    filterset_fields = ["status", "category", "ownership", "warehouse", "current_project"]
    search_fields = ["code", "name", "manufacturer", "model_name", "serial_number"]
    ordering_fields = ["code", "name", "status", "created_at"]
    ordering = ["code"]
    required_permissions = {
        **_CRUD_PERMISSIONS,
        "assign": ISSUE_PERMISSION,
        "return_equipment": ISSUE_PERMISSION,
        "start_maintenance": MANAGE_PERMISSION,
    }

    def check_destroy_allowed(self, instance: Equipment) -> None:
        if EquipmentAssignment.objects.filter(
            equipment=instance, status=EquipmentAssignment.Status.ACTIVE
        ).exists():
            raise err.Conflict(
                "Таҷҳизоти дорои таъини фаъол ҳазф намешавад.",
                details={"equipment": str(instance.pk)},
            )

    @extend_schema(
        tags=["equipment"],
        request=EquipmentAssignSerializer,
        responses=EquipmentAssignmentSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("equipment_assign", required=False)
    def assign(self, request, pk=None):
        payload = EquipmentAssignSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        equipment = self.get_object()
        assignment = services_equipment.assign(
            equipment,
            actor=request.user,
            expected_version=data["expected_version"],
            project=data["project"],
            responsible=data["responsible"],
            task=data.get("task"),
            started_at=data.get("started_at"),
            expected_return_at=data.get("expected_return_at"),
            condition_out=data.get("condition_out", ""),
            request=request,
        )
        return Response(
            EquipmentAssignmentSerializer(assignment, context=self.get_serializer_context()).data,
            status=http_status.HTTP_201_CREATED,
        )

    @extend_schema(
        tags=["equipment"],
        request=EquipmentReturnSerializer,
        responses=EquipmentAssignmentSerializer,
    )
    @action(detail=True, methods=["post"], url_path="return")
    @idempotent("equipment_return", required=False)
    def return_equipment(self, request, pk=None):
        payload = EquipmentReturnSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        equipment = self.get_object()
        assignment = services_equipment.return_equipment(
            equipment,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            condition_in=payload.validated_data.get("condition_in", ""),
            returned_at=payload.validated_data.get("returned_at"),
            request=request,
        )
        return Response(
            EquipmentAssignmentSerializer(assignment, context=self.get_serializer_context()).data
        )

    @extend_schema(
        tags=["equipment"],
        request=EquipmentStartMaintenanceSerializer,
        responses=EquipmentMaintenanceRecordSerializer,
    )
    @action(detail=True, methods=["post"], url_path="start-maintenance")
    def start_maintenance(self, request, pk=None):
        payload = EquipmentStartMaintenanceSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        equipment = self.get_object()
        record = services_equipment.start_maintenance(
            equipment,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            kind=payload.validated_data["kind"],
            plan=payload.validated_data.get("plan"),
            notes=payload.validated_data.get("notes", ""),
            request=request,
        )
        return Response(
            EquipmentMaintenanceRecordSerializer(
                record, context=self.get_serializer_context()
            ).data,
            status=http_status.HTTP_201_CREATED,
        )


# =============================================================================
# Таъинҳо — танҳо хониш (сохтан аз тариқи assign)
# =============================================================================
class EquipmentAssignmentViewSet(ProjectScopedViewSetMixin, _ReadOnlyViewSet):
    """Таъин танҳо аз `/equipment/{id}/assign/` пайдо мешавад — ин ҷо хониш."""

    #: Доира аз ХУДИ ТЕХНИКА меояд, на аз ``EquipmentAssignment.project``.
    #:
    #: ``project`` ин ҷо ҳатмист, вале он ҳамон ҷойгиршавии муваққатист —
    #: филтр аз рӯи он рӯйхати «кӣ чиро гирифт»-ро барои АНБОРДОР холӣ
    #: мекард (``test_assignments_read_only_endpoint``: 0 ба ҷои 1). Сабаби
    #: пурра дар docstring-и модул.
    project_scope_field = "equipment__warehouse__project_id"
    project_scope_nullable = True
    queryset = EquipmentAssignment.objects.select_related(
        "equipment", "project", "task", "responsible"
    ).all()
    serializer_class = EquipmentAssignmentSerializer
    audit_entity = services_equipment.ENTITY_ASSIGNMENT
    filterset_fields = ["equipment", "project", "task", "responsible", "status"]
    ordering_fields = ["started_at", "returned_at", "created_at"]
    ordering = ["-started_at"]


# =============================================================================
# Сабти истифода
# =============================================================================
class EquipmentUsageLogViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Изи append-only: сохтан ҳаст, таҳрир/ҳазф нест (ҳамон қоидаи ledger)."""

    #: Ҳамон қарори ``EquipmentAssignmentViewSet``: сабти соат ба ТЕХНИКА
    #: тааллуқ дорад. ``EquipmentUsageLog.project`` ихтиёрист ва танҳо
    #: маълумоти иловагист — доира аз анбори худи техника меояд.
    project_scope_field = "equipment__warehouse__project_id"
    project_scope_nullable = True
    queryset = EquipmentUsageLog.objects.select_related("equipment", "project", "task").all()
    serializer_class = EquipmentUsageLogSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EQUIPMENT
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": ISSUE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["equipment", "project", "task", "date"]
    ordering_fields = ["date", "created_at"]
    ordering = ["-date", "-created_at"]
    audit_entity = services_equipment.ENTITY_USAGE_LOG

    @extend_schema(
        tags=["equipment"],
        request=EquipmentUsageLogSerializer,
        responses=EquipmentUsageLogSerializer,
    )
    @idempotent("equipment_usage_log_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        usage = services_equipment.log_usage(
            data["equipment"],
            actor=request.user,
            date=data["date"],
            hours=data.get("hours"),
            meter_reading=data.get("meter_reading"),
            operator_label=data.get("operator_label", ""),
            project=data.get("project"),
            task=data.get("task"),
            notes=data.get("notes", ""),
            request=request,
        )
        return Response(self._render(usage), status=http_status.HTTP_201_CREATED)


# =============================================================================
# Нақшаҳои хизматрасонӣ — CRUD
# =============================================================================
class EquipmentMaintenancePlanViewSet(ProjectScopedViewSetMixin, _EquipmentCrudViewSet):
    #: Нақша лоиҳа НАДОРАД — он ба ТЕХНИКА баста аст. Доира ҳамон доираи
    #: техника аст (ниг. docstring-и модул); ``nullable=True``, зеро анбори
    #: марказӣ лоиҳа надорад ва нақшаи чунин техника умумиширкатист.
    project_scope_field = "equipment__warehouse__project_id"
    project_scope_nullable = True
    queryset = EquipmentMaintenancePlan.objects.select_related("equipment").all()
    serializer_class = EquipmentMaintenancePlanSerializer
    audit_entity = "equipment_maintenance_plan"
    filterset_fields = ["equipment", "kind", "is_active"]
    ordering_fields = ["next_due_at", "created_at"]
    ordering = ["created_at"]


# =============================================================================
# Сабтҳои хизматрасонӣ + lifecycle
# =============================================================================
class EquipmentMaintenanceRecordViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    #: Ҳамон қарори ``EquipmentMaintenancePlanViewSet`` — сабт ба техника
    #: баста аст, на ба лоиҳа.
    project_scope_field = "equipment__warehouse__project_id"
    project_scope_nullable = True
    queryset = EquipmentMaintenanceRecord.objects.select_related("equipment", "plan").all()
    serializer_class = EquipmentMaintenanceRecordSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EQUIPMENT
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_PERMISSION,
        "schedule": MANAGE_PERMISSION,
        "start": MANAGE_PERMISSION,
        "complete": MANAGE_PERMISSION,
        "cancel": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["equipment", "plan", "kind", "status"]
    ordering_fields = ["scheduled_at", "completed_at", "created_at"]
    ordering = ["-created_at"]
    audit_entity = services_equipment.ENTITY_MAINTENANCE_RECORD

    @extend_schema(
        tags=["equipment"],
        request=ActionSerializer,
        responses=EquipmentMaintenanceRecordSerializer,
    )
    @action(detail=True, methods=["post"])
    def schedule(self, request, pk=None):
        payload = MaintenanceScheduleSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        record = self.get_object()
        result = services_equipment.schedule_maintenance(
            record,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            scheduled_at=payload.validated_data["scheduled_at"],
            request=request,
        )
        return Response(self._render(result))

    @extend_schema(
        tags=["equipment"],
        request=ActionSerializer,
        responses=EquipmentMaintenanceRecordSerializer,
    )
    @action(detail=True, methods=["post"])
    def start(self, request, pk=None):
        payload = ActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        record = self.get_object()
        result = services_equipment.start_maintenance_record(
            record,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return Response(self._render(result))

    @extend_schema(
        tags=["equipment"],
        request=ActionSerializer,
        responses=EquipmentMaintenanceRecordSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("equipment_maintenance_complete", required=False)
    def complete(self, request, pk=None):
        payload = MaintenanceCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        record = self.get_object()
        result = services_equipment.complete_maintenance(
            record,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            cost=payload.validated_data.get("cost"),
            performed_by=payload.validated_data.get("performed_by", ""),
            notes=payload.validated_data.get("notes", ""),
            request=request,
        )
        return Response(self._render(result))

    @extend_schema(
        tags=["equipment"],
        request=ActionSerializer,
        responses=EquipmentMaintenanceRecordSerializer,
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        payload = ActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        record = self.get_object()
        result = services_equipment.cancel_maintenance(
            record,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            request=request,
        )
        return Response(self._render(result))


# =============================================================================
# Корношоямӣ + resolve
# =============================================================================
class EquipmentDowntimeViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    InventoryViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    #: Корношоямӣ ҳодисаи ТЕХНИКА аст — ҳамон қарори нақша/сабт.
    project_scope_field = "equipment__warehouse__project_id"
    project_scope_nullable = True
    queryset = (
        EquipmentDowntime.objects.select_related("equipment", "maintenance")
        .prefetch_related("attachments__file")
        .all()
    )
    serializer_class = EquipmentDowntimeSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.EQUIPMENT
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_PERMISSION,
        "resolve": MANAGE_PERMISSION,
        # Акси шикаст ҳамон амали идораи корношоямист — `warehouse.manage`;
        # боркашии он хониш аст — `warehouse.view`.
        "attachments": MANAGE_PERMISSION,
        "complete_attachment": MANAGE_PERMISSION,
        "attachment_download_url": VIEW_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["equipment", "severity", "status"]
    ordering_fields = ["started_at", "ended_at", "created_at"]
    ordering = ["-started_at"]
    audit_entity = services_equipment.ENTITY_DOWNTIME

    @extend_schema(
        tags=["equipment"],
        request=EquipmentDowntimeSerializer,
        responses=EquipmentDowntimeSerializer,
    )
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = dict(write.validated_data)
        downtime = services_equipment.open_downtime(
            data["equipment"],
            actor=request.user,
            reason=data["reason"],
            severity=data.get("severity", EquipmentDowntime.Severity.MEDIUM),
            started_at=data.get("started_at"),
            maintenance=data.get("maintenance"),
            request=request,
        )
        return Response(self._render(downtime), status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["equipment"],
        request=DowntimeResolveSerializer,
        responses=EquipmentDowntimeSerializer,
    )
    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        payload = DowntimeResolveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        downtime = self.get_object()
        result = services_equipment.resolve_downtime(
            downtime,
            actor=request.user,
            expected_version=payload.validated_data["expected_version"],
            ended_at=payload.validated_data.get("ended_at"),
            request=request,
        )
        return Response(self._render(result))

    # --- аксҳои шикаст (Phase 15) --------------------------------------------
    # Ҳамон қарордоди домении мавҷуд: presign -> PUT-и мустақим -> complete.
    @extend_schema(
        tags=["equipment"],
        request=DowntimeAttachmentUploadSerializer,
        responses=DowntimeAttachmentUploadResponseSerializer,
    )
    @action(detail=True, methods=["post"])
    @idempotent("equipment_downtime_attachment_upload", required=False)
    def attachments(self, request, pk=None):
        """Presign барои акси шикаст — файл ҳамеша ПРИВАТ."""
        downtime = self.get_object()
        payload = DowntimeAttachmentUploadSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        attachment, presign = services_downtime_attachments.request_attachment_upload(
            downtime,
            actor=request.user,
            filename=data["filename"],
            content_type=data["content_type"],
            size=data["size"],
            photo_kind=data["photo_kind"],
            caption=data.get("caption", ""),
            request=request,
        )
        body = {"attachment": self._attachment_payload(attachment), "upload": presign}
        return Response(body, status=http_status.HTTP_201_CREATED)

    @extend_schema(
        tags=["equipment"],
        request=DowntimeAttachmentCompleteSerializer,
        responses=EquipmentDowntimeAttachmentSerializer,
        parameters=[OpenApiParameter("attachment_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path=r"attachments/(?P<attachment_id>[^/.]+)/complete",
        url_name="complete-attachment",
    )
    @idempotent("equipment_downtime_attachment_complete", required=False)
    def complete_attachment(self, request, pk=None, attachment_id=None):
        """Тасдиқи анҷоми боркунӣ — `expected_version`-и ХУДИ замима."""
        downtime = self.get_object()
        attachment = self._attachment_or_404(downtime, attachment_id)
        payload = DowntimeAttachmentCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        attachment = services_downtime_attachments.complete_attachment_upload(
            attachment,
            actor=request.user,
            expected_version=data["expected_version"],
            checksum=data.get("checksum", ""),
            request=request,
        )
        attachment.refresh_from_db()
        return Response(self._attachment_payload(attachment))

    @extend_schema(
        tags=["equipment"],
        request=None,
        responses=DowntimeAttachmentDownloadUrlSerializer,
        parameters=[OpenApiParameter("attachment_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path=r"attachments/(?P<attachment_id>[^/.]+)/download-url",
        url_name="attachment-download-url",
    )
    def attachment_download_url(self, request, pk=None, attachment_id=None):
        """URL-и имзошудаи кӯтоҳумр — ҳар боркашӣ audit мешавад."""
        downtime = self.get_object()
        attachment = self._attachment_or_404(downtime, attachment_id)
        url, expires_in = services_downtime_attachments.attachment_download_url(
            attachment, actor=request.user, request=request
        )
        return Response({"url": url, "expires_in": expires_in})

    def _attachment_payload(self, attachment: EquipmentDowntimeAttachment) -> dict:
        return dict(
            EquipmentDowntimeAttachmentSerializer(
                attachment, context=self.get_serializer_context()
            ).data
        )

    def _attachment_or_404(
        self, downtime: EquipmentDowntime, attachment_id
    ) -> EquipmentDowntimeAttachment:
        """Замимаро дар доираи ҲАМОН шикаст ва ҲАМОН ширкат меёбад."""
        try:
            pk = uuid.UUID(str(attachment_id))
        except (TypeError, ValueError) as exc:
            raise err.NotFound() from exc
        attachment = (
            EquipmentDowntimeAttachment.objects.for_company(self.request.company)
            .select_related("file")
            .filter(downtime=downtime, pk=pk)
            .first()
        )
        if attachment is None:
            raise err.NotFound()
        return attachment


# =============================================================================
# Ҳуҷҷатҳо
# =============================================================================
class EquipmentDocumentViewSet(ProjectScopedViewSetMixin, _EquipmentCrudViewSet):
    #: Ҳуҷҷати техника (шиноснома, суғурта, иҷозатнома) ба ТЕХНИКА тааллуқ
    #: дорад — ҳамон қарори нақша/сабт/корношоямӣ.
    project_scope_field = "equipment__warehouse__project_id"
    project_scope_nullable = True
    queryset = EquipmentDocument.objects.select_related("equipment", "file").all()
    serializer_class = EquipmentDocumentSerializer
    audit_entity = "equipment_document"
    filterset_fields = ["equipment", "kind"]
    search_fields = ["title"]
    ordering_fields = ["expires_at", "created_at"]
    ordering = ["-created_at"]
