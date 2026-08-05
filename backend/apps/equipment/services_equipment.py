"""Қабати service-и таҷҳизот (Phase 6.8) — ҳамаи гузаришҳо зери қулф.

*** ЧАРО ASSIGN АЗ СЕ ДАРВОЗА МЕГУЗАРАД ***

1. Таъини фаъол ё статуси assigned/in_use -> 409 `equipment_already_assigned`
   (дархост бо объекти банд бархӯрд — клиент бояд ҳолати наверо гирад).
2. Ҳар статуси дигари ғайр аз available -> 422 `equipment_not_available`
   (амал имконнопазир аст, на бархӯрд — таъмир, аз кор баромада, retired).
3. Мӯҳлати хизматрасонӣ расидааст -> 422 `equipment_maintenance_due`
   (таҷҳизоти хизмат-накарда ба майдон намеравад — қоидаи бехатарӣ).

Ҳимояи охирини (1) UniqueConstraint-и шартии `models_equipment` аст.

*** ЧАРО ҲИСОБКУНАК ТАНҲО ИН ҶО ПЕШ МЕРАВАД ***

`log_usage` қимати навро зери қулфи сатри Equipment месанҷад (монотонӣ) ва
дар як transaction ҳам `meter_value`-ро нав мекунад, ҳам `EquipmentMeterReading`
месозад — кэш ва изи таърихӣ ҳеҷ гоҳ аз ҳам ҷудо намемонанд.
"""

from __future__ import annotations

from datetime import date as date_type
from datetime import timedelta
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from . import events, notifications
from .models_equipment import (
    Equipment,
    EquipmentAssignment,
    EquipmentDowntime,
    EquipmentMaintenancePlan,
    EquipmentMaintenanceRecord,
    EquipmentMeterReading,
    EquipmentUsageLog,
)

ENTITY_EQUIPMENT = "equipment"
ENTITY_ASSIGNMENT = "equipment_assignment"
ENTITY_USAGE_LOG = "equipment_usage_log"
ENTITY_MAINTENANCE_RECORD = "equipment_maintenance_record"
ENTITY_DOWNTIME = "equipment_downtime"

EquipmentStatus = Equipment.Status
AssignmentStatus = EquipmentAssignment.Status
RecordStatus = EquipmentMaintenanceRecord.Status
DowntimeStatus = EquipmentDowntime.Status

#: Матритсаи гузариши сабти хизматрасонӣ — нуқтаи ягонаи ҳақиқат.
RECORD_TRANSITIONS: dict[str, set[str]] = {
    RecordStatus.PLANNED: {
        RecordStatus.SCHEDULED,
        RecordStatus.IN_PROGRESS,
        RecordStatus.CANCELLED,
    },
    RecordStatus.SCHEDULED: {RecordStatus.IN_PROGRESS, RecordStatus.CANCELLED},
    RecordStatus.IN_PROGRESS: {RecordStatus.COMPLETED, RecordStatus.CANCELLED},
    RecordStatus.COMPLETED: set(),
    RecordStatus.CANCELLED: set(),
}


def _record_audit(action: str, instance, *, actor, entity_type: str, request: Any = None, **values):
    audit.record(
        action,
        company=instance.company,
        actor=actor,
        entity_type=entity_type,
        entity_id=instance.pk,
        entity_label=str(instance)[:255],
        new_values=values or None,
        severity="notice",
        request=request,
    )


# =============================================================================
# Мӯҳлати хизматрасонӣ
# =============================================================================
def maintenance_due(equipment: Equipment, *, now=None) -> bool:
    """Оё мӯҳлати хизматрасонӣ расидааст? (интервали рӯз/метр + нақшаҳо).

    - интервали рӯзҳо: аз `last_maintenance_at` ҳисоб мешавад;
    - интервали метр: аз ҳисобкунаки лаҳзаи хизмати охирин (хониши охирини
      то `last_maintenance_at`; агар хизмат ҳанӯз набуд — аз сифр);
    - нақшаҳои фаъол: `next_due_at`/`next_due_meter`-и худро доранд.
    """
    now = now or timezone.now()
    if (
        equipment.maintenance_interval_days is not None
        and equipment.last_maintenance_at is not None
        and now
        >= equipment.last_maintenance_at + timedelta(days=equipment.maintenance_interval_days)
    ):
        return True

    if equipment.maintenance_interval_value is not None:
        baseline = Decimal("0")
        if equipment.last_maintenance_at is not None:
            last_reading = (
                EquipmentMeterReading.objects.for_company(equipment.company)
                .filter(equipment=equipment, read_at__lte=equipment.last_maintenance_at)
                .order_by("-read_at")
                .values_list("reading", flat=True)
                .first()
            )
            baseline = last_reading if last_reading is not None else Decimal("0")
        if equipment.meter_value - baseline >= equipment.maintenance_interval_value:
            return True

    plans = EquipmentMaintenancePlan.objects.for_company(equipment.company).filter(
        equipment=equipment, is_active=True
    )
    for plan in plans:
        if plan.next_due_at is not None and plan.next_due_at <= now:
            return True
        if plan.next_due_meter is not None and equipment.meter_value >= plan.next_due_meter:
            return True
    return False


# =============================================================================
# Таъин ва баргардонӣ
# =============================================================================
def assign(
    equipment: Equipment,
    *,
    actor,
    expected_version: int,
    project,
    responsible,
    task=None,
    started_at=None,
    expected_return_at=None,
    condition_out: str = "",
    request: Any = None,
) -> EquipmentAssignment:
    """Таъин — танҳо аз ҳолати available ва бе мӯҳлати хизмати расида."""
    # Дарвозаи tenant барои корбар: User модели ГЛОБАЛИСТ (company_id надорад),
    # пас serializer-и `_check_tenant` онро санҷида наметавонад — бе ин дарвоза
    # масъул корбари ширкати ДИГАР шуда метавонист (истиноди cross-tenant).
    # Reuse-и ҳамон нуқтаи ягонаи ҳақиқати Phase 5 (construction).
    from apps.construction.services_task import guard_active_member

    guard_active_member(company=equipment.company, user=responsible, field="responsible")
    with transaction.atomic():
        equipment = lock_and_check(
            Equipment,
            pk=equipment.pk,
            company=equipment.company,
            expected_version=expected_version,
            entity_type=ENTITY_EQUIPMENT,
        )
        active_exists = (
            EquipmentAssignment.objects.for_company(equipment.company)
            .filter(equipment=equipment, status=AssignmentStatus.ACTIVE)
            .exists()
        )
        if active_exists or equipment.status in {
            EquipmentStatus.ASSIGNED,
            EquipmentStatus.IN_USE,
        }:
            raise err.EquipmentAlreadyAssigned(details={"equipment": str(equipment.pk)})
        if equipment.status != EquipmentStatus.AVAILABLE:
            raise err.EquipmentNotAvailable(
                details={"equipment": str(equipment.pk), "status": equipment.status}
            )
        if maintenance_due(equipment):
            raise err.EquipmentMaintenanceDue(details={"equipment": str(equipment.pk)})

        assignment = EquipmentAssignment.objects.create(
            company=equipment.company,
            equipment=equipment,
            project=project,
            task=task,
            responsible=responsible,
            started_at=started_at or timezone.now(),
            expected_return_at=expected_return_at,
            condition_out=condition_out,
            status=AssignmentStatus.ACTIVE,
            created_by=actor,
            updated_by=actor,
        )
        equipment.status = EquipmentStatus.ASSIGNED
        equipment.current_project = project
        equipment.updated_by = actor
        equipment.bump_version()
        equipment.save(
            update_fields=["status", "current_project", "updated_by", "row_version", "updated_at"]
        )
        _record_audit(
            "equipment.assigned",
            equipment,
            actor=actor,
            entity_type=ENTITY_EQUIPMENT,
            request=request,
            assignment=str(assignment.pk),
            project=str(project.pk),
            status=equipment.status,
        )
        # Рӯйдод пас аз commit — ҳамон қарордоди Phase 5 (best-effort).
        transaction.on_commit(
            lambda: notifications.emit_assignment(assignment, events.ASSIGNED, actor=actor)
        )
    return assignment


def return_equipment(
    equipment: Equipment,
    *,
    actor,
    expected_version: int,
    condition_in: str = "",
    returned_at=None,
    request: Any = None,
) -> EquipmentAssignment:
    """Баргардонӣ: таъини фаъол баста мешавад, таҷҳизот боз available."""
    with transaction.atomic():
        equipment = lock_and_check(
            Equipment,
            pk=equipment.pk,
            company=equipment.company,
            expected_version=expected_version,
            entity_type=ENTITY_EQUIPMENT,
        )
        assignment = (
            EquipmentAssignment.objects.for_company(equipment.company)
            .filter(equipment=equipment, status=AssignmentStatus.ACTIVE)
            .order_by()
            .select_for_update()
            .first()
        )
        if assignment is None:
            raise err.Conflict(
                "Таҷҳизот таъини фаъол надорад.", details={"equipment": str(equipment.pk)}
            )
        assignment.status = AssignmentStatus.RETURNED
        assignment.returned_at = returned_at or timezone.now()
        assignment.condition_in = condition_in
        assignment.updated_by = actor
        assignment.bump_version()
        assignment.save(
            update_fields=[
                "status",
                "returned_at",
                "condition_in",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        equipment.status = EquipmentStatus.AVAILABLE
        equipment.current_project = None
        equipment.updated_by = actor
        equipment.bump_version()
        equipment.save(
            update_fields=["status", "current_project", "updated_by", "row_version", "updated_at"]
        )
        _record_audit(
            "equipment.returned",
            equipment,
            actor=actor,
            entity_type=ENTITY_EQUIPMENT,
            request=request,
            assignment=str(assignment.pk),
            status=equipment.status,
        )
    return assignment


# =============================================================================
# Хизматрасонӣ
# =============================================================================
def start_maintenance(
    equipment: Equipment,
    *,
    actor,
    expected_version: int,
    kind: str,
    plan: EquipmentMaintenancePlan | None = None,
    notes: str = "",
    request: Any = None,
) -> EquipmentMaintenanceRecord:
    """Таҷҳизотро ба таъмир мегузаронад ва сабти in_progress месозад.

    Таъини фаъол монеъ аст — аввал баргардонӣ, баъд таъмир: изи «кӣ дошт»
    набояд бо таъмир хомӯшона канда шавад.
    """
    with transaction.atomic():
        equipment = lock_and_check(
            Equipment,
            pk=equipment.pk,
            company=equipment.company,
            expected_version=expected_version,
            entity_type=ENTITY_EQUIPMENT,
        )
        active_exists = (
            EquipmentAssignment.objects.for_company(equipment.company)
            .filter(equipment=equipment, status=AssignmentStatus.ACTIVE)
            .exists()
        )
        if active_exists or equipment.status in {
            EquipmentStatus.ASSIGNED,
            EquipmentStatus.IN_USE,
        }:
            raise err.EquipmentAlreadyAssigned(details={"equipment": str(equipment.pk)})
        if equipment.status not in {EquipmentStatus.AVAILABLE, EquipmentStatus.OUT_OF_SERVICE}:
            raise err.EquipmentNotAvailable(
                details={"equipment": str(equipment.pk), "status": equipment.status}
            )

        record = EquipmentMaintenanceRecord.objects.create(
            company=equipment.company,
            equipment=equipment,
            plan=plan,
            kind=kind,
            status=RecordStatus.IN_PROGRESS,
            started_at=timezone.now(),
            notes=notes,
            created_by=actor,
            updated_by=actor,
        )
        equipment.status = EquipmentStatus.MAINTENANCE
        equipment.updated_by = actor
        equipment.bump_version()
        equipment.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        _record_audit(
            "equipment.maintenance_started",
            equipment,
            actor=actor,
            entity_type=ENTITY_EQUIPMENT,
            request=request,
            record=str(record.pk),
            kind=kind,
        )
    return record


def _transition_record(record: EquipmentMaintenanceRecord, new_status: str) -> None:
    allowed = RECORD_TRANSITIONS.get(record.status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_MAINTENANCE_RECORD,
                "from": record.status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )


def schedule_maintenance(
    record: EquipmentMaintenanceRecord,
    *,
    actor,
    expected_version: int,
    scheduled_at,
    request: Any = None,
) -> EquipmentMaintenanceRecord:
    with transaction.atomic():
        record = lock_and_check(
            EquipmentMaintenanceRecord,
            pk=record.pk,
            company=record.company,
            expected_version=expected_version,
            entity_type=ENTITY_MAINTENANCE_RECORD,
        )
        _transition_record(record, RecordStatus.SCHEDULED)
        record.status = RecordStatus.SCHEDULED
        record.scheduled_at = scheduled_at
        record.updated_by = actor
        record.bump_version()
        record.save(
            update_fields=["status", "scheduled_at", "updated_by", "row_version", "updated_at"]
        )
        _record_audit(
            "equipment_maintenance.scheduled",
            record,
            actor=actor,
            entity_type=ENTITY_MAINTENANCE_RECORD,
            request=request,
            status=record.status,
        )
    return record


def start_maintenance_record(
    record: EquipmentMaintenanceRecord,
    *,
    actor,
    expected_version: int,
    request: Any = None,
) -> EquipmentMaintenanceRecord:
    """Сабти мавҷударо ба in_progress мегузаронад ва таҷҳизотро блок мекунад."""
    with transaction.atomic():
        record = lock_and_check(
            EquipmentMaintenanceRecord,
            pk=record.pk,
            company=record.company,
            expected_version=expected_version,
            entity_type=ENTITY_MAINTENANCE_RECORD,
        )
        _transition_record(record, RecordStatus.IN_PROGRESS)
        equipment = (
            Equipment.objects.for_company(record.company)
            .order_by()
            .select_for_update()
            .get(pk=record.equipment_id)
        )
        active_exists = (
            EquipmentAssignment.objects.for_company(record.company)
            .filter(equipment=equipment, status=AssignmentStatus.ACTIVE)
            .exists()
        )
        if active_exists or equipment.status in {
            EquipmentStatus.ASSIGNED,
            EquipmentStatus.IN_USE,
        }:
            raise err.EquipmentAlreadyAssigned(details={"equipment": str(equipment.pk)})

        record.status = RecordStatus.IN_PROGRESS
        record.started_at = timezone.now()
        record.updated_by = actor
        record.bump_version()
        record.save(
            update_fields=["status", "started_at", "updated_by", "row_version", "updated_at"]
        )
        if equipment.status != EquipmentStatus.MAINTENANCE:
            equipment.status = EquipmentStatus.MAINTENANCE
            equipment.updated_by = actor
            equipment.bump_version()
            equipment.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        _record_audit(
            "equipment_maintenance.started",
            record,
            actor=actor,
            entity_type=ENTITY_MAINTENANCE_RECORD,
            request=request,
            status=record.status,
        )
    return record


def complete_maintenance(
    record: EquipmentMaintenanceRecord,
    *,
    actor,
    expected_version: int,
    cost: Decimal | None = None,
    performed_by: str = "",
    notes: str = "",
    request: Any = None,
) -> EquipmentMaintenanceRecord:
    """Анҷоми таъмир: last_maintenance_at + ҳисоби нави next_due-и нақша."""
    with transaction.atomic():
        record = lock_and_check(
            EquipmentMaintenanceRecord,
            pk=record.pk,
            company=record.company,
            expected_version=expected_version,
            entity_type=ENTITY_MAINTENANCE_RECORD,
        )
        _transition_record(record, RecordStatus.COMPLETED)
        now = timezone.now()
        record.status = RecordStatus.COMPLETED
        record.completed_at = now
        if cost is not None:
            record.cost = cost
        if performed_by:
            record.performed_by = performed_by
        if notes:
            record.notes = notes
        record.updated_by = actor
        record.bump_version()
        record.save(
            update_fields=[
                "status",
                "completed_at",
                "cost",
                "performed_by",
                "notes",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )

        equipment = (
            Equipment.objects.for_company(record.company)
            .order_by()
            .select_for_update()
            .get(pk=record.equipment_id)
        )
        equipment.last_maintenance_at = now
        update_fields = ["last_maintenance_at", "updated_by", "row_version", "updated_at"]
        if equipment.status == EquipmentStatus.MAINTENANCE:
            equipment.status = EquipmentStatus.AVAILABLE
            update_fields.append("status")
        equipment.updated_by = actor
        equipment.bump_version()
        equipment.save(update_fields=update_fields)

        # Хизмат анҷом ёфт — мӯҳлатҳои навбатии нақша аз ҲАМИН лаҳза ҳисоб
        # мешаванд: рӯз аз `now`, метр аз қимати ҷории ҳисобкунак.
        plan = record.plan
        if plan is not None and plan.is_active:
            plan_fields = ["updated_by", "row_version", "updated_at"]
            if plan.interval_days is not None:
                plan.next_due_at = now + timedelta(days=plan.interval_days)
                plan_fields.append("next_due_at")
            if plan.interval_meter is not None:
                plan.next_due_meter = equipment.meter_value + plan.interval_meter
                plan_fields.append("next_due_meter")
            plan.updated_by = actor
            plan.bump_version()
            plan.save(update_fields=plan_fields)

        _record_audit(
            "equipment_maintenance.completed",
            record,
            actor=actor,
            entity_type=ENTITY_MAINTENANCE_RECORD,
            request=request,
            status=record.status,
            equipment_status=equipment.status,
        )
    return record


def cancel_maintenance(
    record: EquipmentMaintenanceRecord,
    *,
    actor,
    expected_version: int,
    request: Any = None,
) -> EquipmentMaintenanceRecord:
    """Бекоркунӣ; агар таъмир идома медошт, таҷҳизот боз available мешавад."""
    with transaction.atomic():
        record = lock_and_check(
            EquipmentMaintenanceRecord,
            pk=record.pk,
            company=record.company,
            expected_version=expected_version,
            entity_type=ENTITY_MAINTENANCE_RECORD,
        )
        was_in_progress = record.status == RecordStatus.IN_PROGRESS
        _transition_record(record, RecordStatus.CANCELLED)
        record.status = RecordStatus.CANCELLED
        record.updated_by = actor
        record.bump_version()
        record.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

        if was_in_progress:
            equipment = (
                Equipment.objects.for_company(record.company)
                .order_by()
                .select_for_update()
                .get(pk=record.equipment_id)
            )
            other_in_progress = (
                EquipmentMaintenanceRecord.objects.for_company(record.company)
                .filter(equipment=equipment, status=RecordStatus.IN_PROGRESS)
                .exclude(pk=record.pk)
                .exists()
            )
            if equipment.status == EquipmentStatus.MAINTENANCE and not other_in_progress:
                equipment.status = EquipmentStatus.AVAILABLE
                equipment.updated_by = actor
                equipment.bump_version()
                equipment.save(update_fields=["status", "updated_by", "row_version", "updated_at"])

        _record_audit(
            "equipment_maintenance.cancelled",
            record,
            actor=actor,
            entity_type=ENTITY_MAINTENANCE_RECORD,
            request=request,
            status=record.status,
        )
    return record


# =============================================================================
# Истифода ва ҳисобкунак
# =============================================================================
def log_usage(
    equipment: Equipment,
    *,
    actor,
    date: date_type,
    hours: Decimal | None = None,
    meter_reading: Decimal | None = None,
    operator_label: str = "",
    project=None,
    task=None,
    notes: str = "",
    request: Any = None,
) -> EquipmentUsageLog:
    """Сабти истифода; ҳисобкунак монотонист — камтар аз пешина 422."""
    with transaction.atomic():
        equipment = (
            Equipment.objects.for_company(equipment.company)
            .order_by()
            .select_for_update()
            .get(pk=equipment.pk)
        )
        if meter_reading is not None:
            if equipment.meter_type == Equipment.MeterType.NONE:
                raise err.ValidationError(
                    "Таҷҳизот ҳисобкунак надорад (meter_type=none).",
                    details={"equipment": str(equipment.pk)},
                )
            if meter_reading < equipment.meter_value:
                raise err.BusinessRuleViolation(
                    "Қимати ҳисобкунак аз қимати пешина кам буда наметавонад.",
                    details={
                        "equipment": str(equipment.pk),
                        "previous": str(equipment.meter_value),
                        "received": str(meter_reading),
                    },
                )

        usage = EquipmentUsageLog.objects.create(
            company=equipment.company,
            equipment=equipment,
            date=date,
            hours=hours,
            meter_reading=meter_reading,
            operator_label=operator_label,
            project=project,
            task=task,
            notes=notes,
            created_by=actor,
            updated_by=actor,
        )
        if meter_reading is not None:
            EquipmentMeterReading.objects.create(
                company=equipment.company,
                equipment=equipment,
                reading=meter_reading,
                read_at=timezone.now(),
                source=EquipmentMeterReading.Source.USAGE_LOG,
                created_by=actor,
                updated_by=actor,
            )
            equipment.meter_value = meter_reading
            equipment.updated_by = actor
            equipment.bump_version()
            equipment.save(update_fields=["meter_value", "updated_by", "row_version", "updated_at"])
        _record_audit(
            "equipment.usage_logged",
            usage,
            actor=actor,
            entity_type=ENTITY_USAGE_LOG,
            request=request,
            equipment=str(equipment.pk),
            meter_reading=str(meter_reading) if meter_reading is not None else None,
        )
    return usage


# =============================================================================
# Корношоямӣ (downtime)
# =============================================================================
def open_downtime(
    equipment: Equipment,
    *,
    actor,
    reason: str,
    severity: str,
    started_at=None,
    maintenance: EquipmentMaintenanceRecord | None = None,
    request: Any = None,
) -> EquipmentDowntime:
    if not reason.strip():
        raise err.ValidationError("Сабаби корношоямӣ ҳатмист.", details={"field": "reason"})
    downtime = EquipmentDowntime.objects.create(
        company=equipment.company,
        equipment=equipment,
        started_at=started_at or timezone.now(),
        reason=reason,
        severity=severity,
        maintenance=maintenance,
        status=DowntimeStatus.OPEN,
        created_by=actor,
        updated_by=actor,
    )
    _record_audit(
        "equipment_downtime.opened",
        downtime,
        actor=actor,
        entity_type=ENTITY_DOWNTIME,
        request=request,
        severity=severity,
    )
    transaction.on_commit(
        lambda: notifications.emit_downtime(downtime, events.DOWNTIME_STARTED, actor=actor)
    )
    return downtime


def resolve_downtime(
    downtime: EquipmentDowntime,
    *,
    actor,
    expected_version: int,
    ended_at=None,
    request: Any = None,
) -> EquipmentDowntime:
    with transaction.atomic():
        downtime = lock_and_check(
            EquipmentDowntime,
            pk=downtime.pk,
            company=downtime.company,
            expected_version=expected_version,
            entity_type=ENTITY_DOWNTIME,
        )
        if downtime.status != DowntimeStatus.OPEN:
            raise err.InvalidStatusTransition(
                details={
                    "entity": ENTITY_DOWNTIME,
                    "from": downtime.status,
                    "to": DowntimeStatus.RESOLVED,
                }
            )
        downtime.status = DowntimeStatus.RESOLVED
        downtime.ended_at = ended_at or timezone.now()
        downtime.updated_by = actor
        downtime.bump_version()
        downtime.save(
            update_fields=["status", "ended_at", "updated_by", "row_version", "updated_at"]
        )
        _record_audit(
            "equipment_downtime.resolved",
            downtime,
            actor=actor,
            entity_type=ENTITY_DOWNTIME,
            request=request,
            status=downtime.status,
        )
    return downtime
