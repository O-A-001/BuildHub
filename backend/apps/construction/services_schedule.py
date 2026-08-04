"""Қоидаҳои домении ҷадвал, marra, вобастагӣ ва baseline (Phase 5.2).

*** ЧАРО ҲАМА ЧИЗ ИН ҶОСТ, НА ДАР SERIALIZER ***

Ҷадвал се даромадгоҳ дорад: API, воридкунӣ ва ҳисоби critical path. Агар
матритсаи гузариш ва санҷиши давра дар serializer мебуданд, ду даромадгоҳи
дигар онҳоро тамоман намедиданд — маҳз ҳамин камбудӣ дар Phase 3 ба ҳолати
ғайримумкини «фурӯхташуда → банд» роҳ дода буд.

*** ЧАРО ВАЛИДАТСИЯИ ВОБАСТАГӢ ҚУЛФ МЕХОҲАД ***

Санҷиши давра ҳолати ТАМОМИ графро мехонад. Ду дархости ҳамзамон метавонанд
ҳар яке алоҳида «давра нест» бинанд ва ҳарду навишта шаванд — натиҷа граф бо
давра. Бинобар ин ҳар тағйири граф сатри `ConstructionSchedule`-ро бо
`SELECT ... FOR UPDATE` қулф мекунад: ҳамаи тағйироти графи як лоиҳа пай дар
пай мешаванд ва `row_version`-и ҷадвал версияи ГРАФ мегардад.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import date
from typing import Any
from uuid import UUID

from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from . import events, notifications
from . import services_calendar as cal
from .models import ConstructionStatusHistory, WorkBreakdownNode
from .models_schedule import (
    ConstructionMilestone,
    ConstructionSchedule,
    ScheduleBaseline,
    ScheduleBaselineEntry,
    ScheduleEntry,
    TaskDependency,
    WorkingCalendar,
)

#: Ҳудуди «қариб критикӣ» дар рӯзҳои корӣ. Се рӯз аз таҷрибаи сохтмон меояд:
#: як рӯзи борон + як рӯзи интизори маводд гиреҳро аллакай ба роҳи критикӣ
#: мебарорад.
NEAR_CRITICAL_DAYS = 3

MILESTONE_ENTITY = "construction_milestone"
SCHEDULE_ENTITY = "construction_schedule"

#: Танзимоти ҷадвал, ки тавассути PATCH иваз мешаванд.
SCHEDULE_SETTING_FIELDS: tuple[str, ...] = ("name", "calendar", "data_date", "notes")

#: Майдонҳое, ки дар ҷадвали ҚУЛФШУДА ҳам навсозӣ мешаванд. Маҳз ҳамин ваъдаи
#: ҳолати `locked` аст: нақша яхбаста мешавад, вале ҳаёти воқеии объект давом
#: мекунад ва `forecast_end` барои ҳамин ҳаст, ки лағжиш БЕ дасти нақша сабт
#: шавад (ниг. `models_schedule.ScheduleEntry.forecast_end`).
LOCKED_EDITABLE_DATE_FIELDS: frozenset[str] = frozenset(
    {"actual_start", "actual_end", "forecast_end"}
)

#: Матритсаи гузариши marra. `achieved` ниҳоист: марраи расида боз кушода
#: намешавад — вагарна таърихи KPI маънои худро гум мекунад. Хатои воқеиро
#: тавассути сохтани marra-и нав ислоҳ мекунанд.
MILESTONE_TRANSITIONS: dict[str, frozenset[str]] = {
    ConstructionMilestone.Status.PLANNED: frozenset(
        {
            ConstructionMilestone.Status.AT_RISK,
            ConstructionMilestone.Status.ACHIEVED,
            ConstructionMilestone.Status.MISSED,
            ConstructionMilestone.Status.CANCELLED,
        }
    ),
    ConstructionMilestone.Status.AT_RISK: frozenset(
        {
            ConstructionMilestone.Status.PLANNED,
            ConstructionMilestone.Status.ACHIEVED,
            ConstructionMilestone.Status.MISSED,
            ConstructionMilestone.Status.CANCELLED,
        }
    ),
    ConstructionMilestone.Status.ACHIEVED: frozenset(),
    # Марраи гузашта метавонад дертар расад ё бекор шавад.
    ConstructionMilestone.Status.MISSED: frozenset(
        {
            ConstructionMilestone.Status.ACHIEVED,
            ConstructionMilestone.Status.CANCELLED,
        }
    ),
    ConstructionMilestone.Status.CANCELLED: frozenset({ConstructionMilestone.Status.PLANNED}),
}

#: Ҳолатҳое, ки вуруд ё баромад аз онҳо сабабро ҳатмӣ мекунад.
_REASON_STATES = frozenset(
    {ConstructionMilestone.Status.MISSED, ConstructionMilestone.Status.CANCELLED}
)

#: Гузаришҳои marra, ки рӯйдоди realtime + огоҳинома мефиристанд (§19).
#: ``planned`` ва ``cancelled`` хабари фаврӣ намехоҳанд.
MILESTONE_STATUS_EVENTS: dict[str, str] = {
    ConstructionMilestone.Status.AT_RISK: events.MILESTONE_AT_RISK,
    ConstructionMilestone.Status.ACHIEVED: events.MILESTONE_ACHIEVED,
    ConstructionMilestone.Status.MISSED: events.MILESTONE_MISSED,
}

#: Матритсаи гузариши худи ҷадвал. `locked` ҳолати «нақша қулф» аст: санаҳои
#: воқеӣ навсозӣ мешаванд, вале нақша не.
SCHEDULE_TRANSITIONS: dict[str, frozenset[str]] = {
    ConstructionSchedule.Status.DRAFT: frozenset(
        {ConstructionSchedule.Status.ACTIVE, ConstructionSchedule.Status.ARCHIVED}
    ),
    ConstructionSchedule.Status.ACTIVE: frozenset(
        {ConstructionSchedule.Status.LOCKED, ConstructionSchedule.Status.ARCHIVED}
    ),
    ConstructionSchedule.Status.LOCKED: frozenset(
        {ConstructionSchedule.Status.ACTIVE, ConstructionSchedule.Status.ARCHIVED}
    ),
    ConstructionSchedule.Status.ARCHIVED: frozenset({ConstructionSchedule.Status.DRAFT}),
}


# =============================================================================
# Ёрирасонҳои муштарак
# =============================================================================
def _record_history(
    *,
    company: Any,
    project: Any,
    entity_type: str,
    entity_id: Any,
    from_status: str,
    to_status: str,
    reason: str = "",
    actor: Any = None,
    metadata: dict | None = None,
) -> ConstructionStatusHistory:
    """Сатри таърихи ЯГОНАИ модули сохтмон (append-only)."""
    return ConstructionStatusHistory.objects.create(
        company=company,
        project=project,
        entity_type=entity_type,
        entity_id=entity_id,
        from_status=from_status or "",
        to_status=to_status,
        reason=reason or "",
        changed_by=actor,
        metadata=metadata or {},
    )


def calendar_for(schedule: ConstructionSchedule) -> cal.CalendarSpec:
    """Тақвими ҷадвал: тақвими ошкорои он, вагарна қоидаи умумии лоиҳа."""
    if schedule.calendar_id is not None and schedule.calendar is not None:
        return cal.spec_from_calendar(schedule.calendar)
    return cal.resolve_calendar(schedule.company, schedule.project)


def ensure_schedule(company: Any, project: Any, *, actor: Any = None) -> ConstructionSchedule:
    """Ҷадвали лоиҳаро мегирад ё месозад (идемпотент).

    Сохтани худкор қасдан аст: ҳар лоиҳа дер ё зуд ҷадвал мехоҳад ва «аввал
    ҷадвал созед» як қадами беҳудаи UI мебуд.
    """
    schedule = ConstructionSchedule.objects.for_company(company).filter(project=project).first()
    if schedule is not None:
        return schedule
    with transaction.atomic():
        schedule, created = ConstructionSchedule.objects.get_or_create(
            company=company,
            project=project,
            defaults={
                "name": f"{project.name} — ҷадвал",
                "created_by": actor,
                "updated_by": actor,
            },
        )
        if created:
            _record_history(
                company=company,
                project=project,
                entity_type=SCHEDULE_ENTITY,
                entity_id=schedule.pk,
                from_status="",
                to_status=schedule.status,
                reason="Ҷадвали лоиҳа сохта шуд.",
                actor=actor,
            )
    return schedule


def assert_milestone_owner(company: Any, user: Any) -> None:
    """Соҳиби marra бояд узви ФАЪОЛи ҳамин ширкат бошад.

    Санҷиш маҳз дар қабати service аст, на дар serializer: ID-и корбар — бар
    хилофи объекти tenant-owned — дар queryset-и филтршуда «худ аз худ» ноаён
    намешавад. Бе ин дарвоза UUID-и корбари ширкати БЕГОНА қабул мешуд ва
    ҷавоби тафсилот почтаи ӯро ошкор мекард (ҳамон қарордоди
    `services_task.py` ва `services_inspection.py`).
    """
    if user is None:
        return
    from apps.memberships.models import Membership

    is_member = Membership.objects.filter(
        company=company,
        user=user,
        status=Membership.Status.ACTIVE,
        deleted_at__isnull=True,
    ).exists()
    if not is_member:
        raise err.CrossTenantReference(
            "Соҳиби marra бояд узви фаъоли ҳамин ширкат бошад.",
            details={"field": "owner", "entity": "user", "user_id": str(user.pk)},
        )


def _plan_frozen_conflict(status: str, *, action: str, **extra: Any) -> err.Conflict:
    if status == ConstructionSchedule.Status.ARCHIVED:
        return err.Conflict(
            "Ҷадвали бойгонӣ тағйир дода намешавад.",
            details={"reason": "schedule_archived", "action": action, "status": status, **extra},
        )
    return err.Conflict(
        "Нақшаи қулфшуда танҳо санаҳои воқеиро қабул мекунад.",
        details={
            "reason": "schedule_locked",
            "action": action,
            "status": status,
            "editable_fields": sorted(LOCKED_EDITABLE_DATE_FIELDS),
            **extra,
        },
    )


def assert_plan_editable(schedule: ConstructionSchedule, *, action: str) -> None:
    """Сохтори нақша танҳо дар `draft`/`active` тағйир меёбад.

    Бе ин дарвоза `status` танҳо як тамға буд: модел «нақша қулф шуд» мегуфт,
    вале сатри нав, вобастагии нав ва ҳазфи вобастагӣ озодона мегузаштанд —
    яъне қоидаи домен фақат дар шарҳ вуҷуд дошт.
    """
    status = schedule.status
    if status in (ConstructionSchedule.Status.LOCKED, ConstructionSchedule.Status.ARCHIVED):
        raise _plan_frozen_conflict(status, action=action)


def assert_entry_dates_editable(
    schedule: ConstructionSchedule, *, fields: Iterable[str], action: str = "update_entry"
) -> None:
    """Дар ҷадвали қулфшуда танҳо санаҳои ВОҚЕӢ ва пешбинӣ навсозӣ мешаванд."""
    status = schedule.status
    if status == ConstructionSchedule.Status.ARCHIVED:
        raise _plan_frozen_conflict(status, action=action)
    if status != ConstructionSchedule.Status.LOCKED:
        return
    blocked = sorted(set(fields) - LOCKED_EDITABLE_DATE_FIELDS)
    if blocked:
        raise _plan_frozen_conflict(status, action=action, fields=blocked)


def _assert_node_usable(node: WorkBreakdownNode, project: Any) -> None:
    """Гиреҳ бояд ба ҳамин лоиҳа тааллуқ дошта бошад ва бойгонӣ набошад."""
    if node.project_id != project.id:
        raise err.DependencyCrossProject(
            details={"node_id": str(node.pk), "expected_project": str(project.id)}
        )
    if node.archived_at is not None or node.status == WorkBreakdownNode.Status.ARCHIVED:
        raise err.WbsMoveInvalid(
            "Гиреҳи бойгонӣ дар нақша иштирок карда наметавонад.",
            details={"node_id": str(node.pk), "reason": "archived"},
        )


# =============================================================================
# Тақвим — ягонагӣ
# =============================================================================
_CALENDAR_TABLE = "construction_working_calendar"

#: `(номи constraint, сутунҳои он, майдони ҷавоб, паём)`.
#:
#: Ду шакли паём нигоҳ дошта мешавад, зеро дар PostgreSQL хатои база НОМИ
#: constraint-ро дорад, дар SQLite бошад — танҳо рӯйхати сутунҳоро. Агар танҳо
#: ном санҷида мешуд, дар SQLite ҳамон 500-и кӯҳна бармегашт.
_CALENDAR_CONSTRAINTS: tuple[tuple[str, frozenset[str], str, str], ...] = (
    (
        "uq_working_calendar_project_override",
        frozenset({"company_id", "project_id"}),
        "project",
        "Барои ин лоиҳа тақвими алоҳида аллакай мавҷуд аст.",
    ),
    (
        "uq_working_calendar_code",
        frozenset({"company_id", "code"}),
        "code",
        "Тақвим бо ин код аллакай мавҷуд аст.",
    ),
    (
        "uq_working_calendar_company_default",
        frozenset({"company_id"}),
        "is_default",
        "Дар ширкат танҳо ЯК тақвими пешфарз мешавад.",
    ),
)


def _unique_columns(text: str) -> frozenset[str] | None:
    """Сутунҳои SQLite-ро аз паёми `UNIQUE constraint failed: …` мебарорад."""
    marker = "UNIQUE constraint failed: "
    if marker not in text:
        return None
    tail = text.split(marker, 1)[1].splitlines()[0]
    columns: set[str] = set()
    for chunk in tail.split(","):
        table, _, column = chunk.strip().rpartition(".")
        if table != _CALENDAR_TABLE:
            return None
        columns.add(column)
    return frozenset(columns)


def map_calendar_integrity_error(exc: Exception) -> err.Conflict | None:
    """`IntegrityError`-и тақвимро ба 409-и домен табдил медиҳад.

    Constraint-и база манбаи ниҳоии ҳақиқат аст (ду transaction-и ҳамзамон),
    вале ба корбар бояд паёми фаҳмо расад, на 500 — ҳамон қарордоди
    `apps/properties/services.map_floor_integrity_error`.
    """
    text = str(exc)
    columns = _unique_columns(text)
    for name, expected_columns, field_name, message in _CALENDAR_CONSTRAINTS:
        if name in text or (columns is not None and columns == expected_columns):
            return err.Conflict(
                message,
                details={"reason": "duplicate", "field": field_name, "constraint": name},
            )
    return None


def assert_calendar_unique(
    company: Any,
    *,
    code: str,
    project: Any = None,
    is_default: bool = False,
    exclude_pk: Any = None,
) -> None:
    """Ҳар СЕ маҳдудияти ягонагии тақвимро ПЕШ аз навиштан месанҷад.

    Пешсанҷиш паёми фаҳмо медиҳад; маҳдудияти база ҳимояи охирин мемонад
    (ниг. `map_calendar_integrity_error`).
    """
    base = WorkingCalendar.objects.for_company(company)
    if exclude_pk is not None:
        base = base.exclude(pk=exclude_pk)
    if code and base.filter(code=code).exists():
        raise err.Conflict(
            "Тақвим бо ин код аллакай мавҷуд аст.",
            details={
                "reason": "duplicate",
                "field": "code",
                "code": code,
                "constraint": "uq_working_calendar_code",
            },
        )
    if project is not None and base.filter(project=project).exists():
        raise err.Conflict(
            "Барои ин лоиҳа тақвими алоҳида аллакай мавҷуд аст.",
            details={
                "reason": "duplicate",
                "field": "project",
                "project_id": str(project.pk),
                "constraint": "uq_working_calendar_project_override",
            },
        )
    if (
        is_default
        and project is None
        and base.filter(is_default=True, project__isnull=True).exists()
    ):
        raise err.Conflict(
            "Дар ширкат танҳо ЯК тақвими пешфарз мешавад.",
            details={
                "reason": "duplicate",
                "field": "is_default",
                "constraint": "uq_working_calendar_company_default",
            },
        )


# =============================================================================
# Ҳолати ҷадвал
# =============================================================================
def change_schedule_status(
    schedule: ConstructionSchedule,
    *,
    to_status: str,
    expected_version: int,
    actor: Any = None,
    reason: str = "",
    request: Any = None,
) -> ConstructionSchedule:
    """Ҳолати ҷадвалро бо қулф, матритса ва таърих иваз мекунад."""
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionSchedule,
            pk=schedule.pk,
            company=schedule.company,
            expected_version=expected_version,
            entity_type=SCHEDULE_ENTITY,
        )
        current = locked.status
        allowed = SCHEDULE_TRANSITIONS.get(current, frozenset())
        if to_status not in allowed:
            raise err.InvalidStatusTransition(
                details={"from": current, "to": to_status, "allowed": sorted(allowed)}
            )
        if to_status == ConstructionSchedule.Status.ARCHIVED and not (reason or "").strip():
            raise err.ValidationError(
                "Барои бойгонии ҷадвал сабаб ҳатмист.",
                details={"field": "reason", "from": current, "to": to_status},
            )
        locked.status = to_status
        locked.archived_at = (
            timezone.now() if to_status == ConstructionSchedule.Status.ARCHIVED else None
        )
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["status", "archived_at", "updated_by", "row_version", "updated_at"]
        )
        _record_history(
            company=locked.company,
            project=locked.project,
            entity_type=SCHEDULE_ENTITY,
            entity_id=locked.pk,
            from_status=current,
            to_status=to_status,
            reason=reason,
            actor=actor,
        )
    audit.record(
        "construction_schedule.status_changed",
        company=locked.company,
        actor=actor,
        entity_type=SCHEDULE_ENTITY,
        entity_id=locked.pk,
        entity_label=str(locked)[:255],
        old_values={"status": current},
        new_values={"status": to_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return locked


def _setting_value(value: Any) -> Any:
    """Қимати танзимот дар шакли барои audit хондашаванда."""
    if value is None or isinstance(value, str | int | bool):
        return value
    if isinstance(value, date):
        return value.isoformat()
    return str(getattr(value, "pk", value))


def create_schedule(
    company: Any, project: Any, *, actor: Any = None, request: Any = None, **fields: Any
) -> ConstructionSchedule:
    """Ҷадвали лоиҳаро месозад ва танзимоти аввалро ҳамон ҷо менависад.

    Сохтани ҷадвал қарори нақшавист (кадом тақвим, кадом `data_date`), бинобар
    ин сатри audit ҳатмист — бе он ин қадами аввал дар ҳеҷ ҷо намемонд.
    """
    changes = {name: value for name, value in fields.items() if name in SCHEDULE_SETTING_FIELDS}
    with transaction.atomic():
        schedule = ensure_schedule(company, project, actor=actor)
        if changes:
            for name, value in changes.items():
                setattr(schedule, name, value)
            schedule.updated_by = actor
            schedule.save(update_fields=[*changes, "updated_by", "updated_at"])
    audit.record(
        f"{SCHEDULE_ENTITY}.created",
        company=company,
        actor=actor,
        entity_type=SCHEDULE_ENTITY,
        entity_id=schedule.pk,
        entity_label=str(schedule)[:255],
        new_values={
            "project_id": str(project.pk),
            "status": schedule.status,
            **{name: _setting_value(value) for name, value in changes.items()},
        },
        severity="notice",
        request=request,
    )
    return schedule


def update_schedule(
    schedule: ConstructionSchedule,
    *,
    expected_version: int,
    actor: Any = None,
    request: Any = None,
    **fields: Any,
) -> ConstructionSchedule:
    """Танзимоти ҷадвалро бо қулф, дарвозаи қулфи нақша ва audit иваз мекунад."""
    changes = {name: value for name, value in fields.items() if name in SCHEDULE_SETTING_FIELDS}
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionSchedule,
            pk=schedule.pk,
            company=schedule.company,
            expected_version=expected_version,
            entity_type=SCHEDULE_ENTITY,
        )
        if locked.status == ConstructionSchedule.Status.ARCHIVED:
            raise _plan_frozen_conflict(locked.status, action="update_schedule")
        # Иваз кардани тақвим ҲАР давомнокӣ ва ҳар санаи critical path-ро аз нав
        # ҳисоб мекунад — яъне ин тағйири НАҚША аст, на танзими зоҳирӣ.
        if locked.status == ConstructionSchedule.Status.LOCKED and "calendar" in changes:
            raise _plan_frozen_conflict(
                locked.status, action="update_schedule", fields=["calendar"]
            )
        before = {name: _setting_value(getattr(locked, name)) for name in changes}
        for name, value in changes.items():
            setattr(locked, name, value)
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=[*changes, "updated_by", "row_version", "updated_at"])
    audit.record(
        f"{SCHEDULE_ENTITY}.updated",
        company=locked.company,
        actor=actor,
        entity_type=SCHEDULE_ENTITY,
        entity_id=locked.pk,
        entity_label=str(locked)[:255],
        old_values=before,
        new_values={name: _setting_value(getattr(locked, name)) for name in changes},
        request=request,
    )
    return locked


# =============================================================================
# Санаҳои сатри ҷадвал
# =============================================================================
@dataclass(frozen=True)
class EntryDates:
    """Маҷмӯаи санаҳои санҷидашуда ва давомнокии ҳисобшуда."""

    planned_start: date | None
    planned_end: date | None
    actual_start: date | None
    actual_end: date | None
    forecast_end: date | None
    deadline: date | None
    duration_days: int


def validate_entry_dates(
    spec: cal.CalendarSpec,
    *,
    planned_start: date | None = None,
    planned_end: date | None = None,
    actual_start: date | None = None,
    actual_end: date | None = None,
    forecast_end: date | None = None,
    deadline: date | None = None,
) -> EntryDates:
    """Қоидаҳои санаҳоро месанҷад ва давомнокии тақвим-огоҳро бармегардонад.

    Санаи ВОҚЕӢ дар оянда манъ аст ва маҳз ин ҷо «имрӯз» аз минтақаи вақти
    ТАҚВИМ гирифта мешавад: сервер дар UTC аст ва дар Душанбе баъд аз соати
    19:00 санаи фардо аллакай сар мешавад — бе ин санҷиш ҳисоботи дирӯза
    «оянда» ҳисоб мешуд.
    """
    if planned_start and planned_end and planned_end < planned_start:
        raise err.ScheduleDateInvalid(
            "Санаи анҷоми нақша аз санаи оғоз пештар буда наметавонад.",
            details={
                "field": "planned_end",
                "planned_start": planned_start.isoformat(),
                "planned_end": planned_end.isoformat(),
            },
        )
    if actual_end and not actual_start:
        raise err.ScheduleDateInvalid(
            "Санаи анҷоми воқеӣ бе санаи оғози воқеӣ манъ аст.",
            details={"field": "actual_start", "reason": "actual_end_without_start"},
        )
    if actual_start and actual_end and actual_end < actual_start:
        raise err.ScheduleDateInvalid(
            "Санаи анҷоми воқеӣ аз санаи оғози воқеӣ пештар буда наметавонад.",
            details={
                "field": "actual_end",
                "actual_start": actual_start.isoformat(),
                "actual_end": actual_end.isoformat(),
            },
        )
    if deadline and planned_start and deadline < planned_start:
        raise err.ScheduleDateInvalid(
            "Мӯҳлат пеш аз оғози нақша буда наметавонад.",
            details={"field": "deadline", "planned_start": planned_start.isoformat()},
        )
    if forecast_end and actual_start and forecast_end < actual_start:
        raise err.ScheduleDateInvalid(
            "Санаи пешбинии анҷом аз оғози воқеӣ пештар буда наметавонад.",
            details={"field": "forecast_end", "actual_start": actual_start.isoformat()},
        )

    now = cal.today(spec)
    for field_name, value in (("actual_start", actual_start), ("actual_end", actual_end)):
        if value and value > now:
            raise err.ScheduleDateInvalid(
                "Санаи воқеӣ дар оянда буда наметавонад.",
                details={"field": field_name, "value": value.isoformat(), "today": now.isoformat()},
            )

    return EntryDates(
        planned_start=planned_start,
        planned_end=planned_end,
        actual_start=actual_start,
        actual_end=actual_end,
        forecast_end=forecast_end,
        deadline=deadline,
        duration_days=cal.duration_from_dates(spec, planned_start, planned_end),
    )


def create_entry(
    schedule: ConstructionSchedule,
    *,
    node: WorkBreakdownNode,
    actor: Any = None,
    request: Any = None,
    **dates: Any,
) -> ScheduleEntry:
    """Сатри нави ҷадвал барои як гиреҳи WBS."""
    assert_plan_editable(schedule, action="create_entry")
    _assert_node_usable(node, schedule.project)
    spec = calendar_for(schedule)
    checked = validate_entry_dates(spec, **dates)
    exists = (
        ScheduleEntry.objects.for_company(schedule.company)
        .filter(schedule=schedule, node=node)
        .exists()
    )
    if exists:
        raise err.Conflict(
            "Барои ин гиреҳ сатри ҷадвал аллакай мавҷуд аст.",
            details={"reason": "duplicate", "node_id": str(node.pk)},
        )
    entry = ScheduleEntry.objects.create(
        company=schedule.company,
        schedule=schedule,
        node=node,
        planned_start=checked.planned_start,
        planned_end=checked.planned_end,
        actual_start=checked.actual_start,
        actual_end=checked.actual_end,
        forecast_end=checked.forecast_end,
        deadline=checked.deadline,
        duration_days=checked.duration_days,
        created_by=actor,
        updated_by=actor,
    )
    audit.record(
        "construction_schedule_entry.created",
        company=schedule.company,
        actor=actor,
        entity_type="construction_schedule_entry",
        entity_id=entry.pk,
        entity_label=str(node)[:255],
        new_values={"node_id": str(node.pk), "duration_days": entry.duration_days},
        severity="notice",
        request=request,
    )
    return entry


def update_entry(
    entry: ScheduleEntry,
    *,
    expected_version: int,
    actor: Any = None,
    request: Any = None,
    **changes: Any,
) -> ScheduleEntry:
    """Санаҳои сатрро бо қулф ва санҷиши version навсозӣ мекунад."""
    assert_entry_dates_editable(entry.schedule, fields=changes.keys())
    spec = calendar_for(entry.schedule)
    date_fields = (
        "planned_start",
        "planned_end",
        "actual_start",
        "actual_end",
        "forecast_end",
        "deadline",
    )
    with transaction.atomic():
        locked = lock_and_check(
            ScheduleEntry,
            pk=entry.pk,
            company=entry.company,
            expected_version=expected_version,
            entity_type="construction_schedule_entry",
        )
        merged = {name: changes.get(name, getattr(locked, name)) for name in date_fields}
        before = dict(merged)
        checked = validate_entry_dates(spec, **merged)
        for name in date_fields:
            setattr(locked, name, getattr(checked, name))
        locked.duration_days = checked.duration_days
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                *date_fields,
                "duration_days",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
    audit.record(
        "construction_schedule_entry.updated",
        company=locked.company,
        actor=actor,
        entity_type="construction_schedule_entry",
        entity_id=locked.pk,
        old_values={k: v.isoformat() if v else None for k, v in before.items()},
        new_values={"duration_days": locked.duration_days},
        request=request,
    )
    return locked


# =============================================================================
# Вобастагиҳо
# =============================================================================
def _graph(company: Any, project: Any) -> dict[UUID, list[UUID]]:
    """Графи вобастагӣ ҳамчун `predecessor -> [successor]` бо тартиби собит."""
    rows = (
        TaskDependency.objects.for_company(company)
        .filter(project=project)
        .values_list("predecessor_id", "successor_id")
    )
    graph: dict[UUID, list[UUID]] = {}
    for predecessor, successor in sorted(rows, key=lambda pair: (str(pair[0]), str(pair[1]))):
        graph.setdefault(predecessor, []).append(successor)
    return graph


def find_path(graph: dict[UUID, list[UUID]], start: UUID, goal: UUID) -> list[UUID] | None:
    """DFS-и итеративии ДЕТЕРМИНИСТӢ: роҳ аз `start` ба `goal` ё `None`.

    Рекурсия қасдан истифода намешавад: графи вобастагии лоиҳаи бузург аз
    ҳудуди рекурсияи Python мегузарад ва хатои техникӣ ба ҷои ҷавоби домен
    мебаромад.
    """
    stack: list[tuple[UUID, list[UUID]]] = [(start, [start])]
    seen: set[UUID] = set()
    while stack:
        current, path = stack.pop()
        if current == goal and len(path) > 1:
            return path
        if current in seen:
            continue
        seen.add(current)
        # Тартиби баръакс, то `pop()` фарзандонро бо тартиби афзоянда гирад.
        for neighbour in reversed(graph.get(current, [])):
            if neighbour == goal:
                return [*path, neighbour]
            if neighbour not in seen:
                stack.append((neighbour, [*path, neighbour]))
    return None


def create_dependency(
    schedule: ConstructionSchedule,
    *,
    predecessor: WorkBreakdownNode,
    successor: WorkBreakdownNode,
    dependency_type: str = TaskDependency.DependencyType.FINISH_TO_START,
    lag_days: int = 0,
    notes: str = "",
    expected_version: int,
    actor: Any = None,
    request: Any = None,
) -> TaskDependency:
    """Вобастагии нав — бо қулфи графи лоиҳа ва санҷиши давра."""
    project = schedule.project
    if predecessor.pk == successor.pk:
        raise err.DependencyCycleDetected(
            "Гиреҳ ба худаш вобаста шуда наметавонад.",
            details={"reason": "self_dependency", "node_id": str(predecessor.pk)},
        )
    _assert_node_usable(predecessor, project)
    _assert_node_usable(successor, project)

    with transaction.atomic():
        # Қулфи ҷадвал = қулфи ГРАФ. Ду вобастагии ҳамзамон, ки алоҳида давра
        # намесозанд, вале якҷоя месозанд, маҳз ин ҷо пай дар пай мешаванд.
        locked_schedule = lock_and_check(
            ConstructionSchedule,
            pk=schedule.pk,
            company=schedule.company,
            expected_version=expected_version,
            entity_type=SCHEDULE_ENTITY,
        )
        # Дарвоза БАЪД аз қулф: ҳолати сатри қулфшуда манбаи ҳақиқат аст, на
        # нусхаи дар view хондашуда.
        assert_plan_editable(locked_schedule, action="create_dependency")
        duplicate = (
            TaskDependency.objects.for_company(schedule.company)
            .filter(predecessor=predecessor, successor=successor)
            .exists()
        )
        if duplicate:
            raise err.Conflict(
                "Ин вобастагӣ аллакай мавҷуд аст.",
                details={
                    "reason": "duplicate",
                    "predecessor": str(predecessor.pk),
                    "successor": str(successor.pk),
                },
            )
        graph = _graph(schedule.company, project)
        back_path = find_path(graph, successor.pk, predecessor.pk)
        if back_path is not None:
            raise err.DependencyCycleDetected(
                details={
                    "reason": "cycle",
                    "path": [str(node_id) for node_id in [*back_path, successor.pk]],
                }
            )
        dependency = TaskDependency.objects.create(
            company=schedule.company,
            project=project,
            predecessor=predecessor,
            successor=successor,
            dependency_type=dependency_type,
            lag_days=lag_days,
            notes=notes or "",
            created_by=actor,
            updated_by=actor,
        )
        locked_schedule.row_version += 1
        locked_schedule.updated_by = actor
        locked_schedule.save(update_fields=["row_version", "updated_by", "updated_at"])
    audit.record(
        "construction_dependency.created",
        company=schedule.company,
        actor=actor,
        entity_type="construction_dependency",
        entity_id=dependency.pk,
        entity_label=str(dependency)[:255],
        new_values={
            "predecessor": str(predecessor.pk),
            "successor": str(successor.pk),
            "dependency_type": dependency_type,
            "lag_days": lag_days,
        },
        severity="notice",
        request=request,
    )
    return dependency


def delete_dependency(
    schedule: ConstructionSchedule,
    dependency: TaskDependency,
    *,
    expected_version: int,
    actor: Any = None,
    request: Any = None,
) -> None:
    """Вобастагиро soft-delete мекунад — низ таҳти қулфи ҳамон граф."""
    with transaction.atomic():
        locked_schedule = lock_and_check(
            ConstructionSchedule,
            pk=schedule.pk,
            company=schedule.company,
            expected_version=expected_version,
            entity_type=SCHEDULE_ENTITY,
        )
        assert_plan_editable(locked_schedule, action="delete_dependency")
        dependency.soft_delete(by=actor)
        locked_schedule.row_version += 1
        locked_schedule.updated_by = actor
        locked_schedule.save(update_fields=["row_version", "updated_by", "updated_at"])
    audit.record(
        "construction_dependency.deleted",
        company=schedule.company,
        actor=actor,
        entity_type="construction_dependency",
        entity_id=dependency.pk,
        old_values={
            "predecessor": str(dependency.predecessor_id),
            "successor": str(dependency.successor_id),
        },
        severity="warning",
        request=request,
    )


# =============================================================================
# Marraҳо
# =============================================================================
def allowed_milestone_targets(current: str) -> list[str]:
    return sorted(MILESTONE_TRANSITIONS.get(current, frozenset()))


def milestone_reason_required(from_status: str, to_status: str) -> bool:
    """Сабаб ҳангоми вуруд ба ҳолати «бад» ё баромад аз он ҳатмист."""
    return to_status in _REASON_STATES or from_status in _REASON_STATES


def change_milestone_status(
    milestone: ConstructionMilestone,
    *,
    to_status: str,
    expected_version: int,
    actor: Any = None,
    reason: str = "",
    actual_date: date | None = None,
    request: Any = None,
) -> ConstructionMilestone:
    """Ҳолати marra-ро бо қулф, матритса, сабаб ва таърих иваз мекунад."""
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionMilestone,
            pk=milestone.pk,
            company=milestone.company,
            expected_version=expected_version,
            entity_type=MILESTONE_ENTITY,
        )
        current = locked.status
        allowed = MILESTONE_TRANSITIONS.get(current, frozenset())
        if to_status not in allowed:
            raise err.MilestoneTransitionInvalid(
                details={"from": current, "to": to_status, "allowed": sorted(allowed)}
            )
        if milestone_reason_required(current, to_status) and not (reason or "").strip():
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details={"field": "reason", "from": current, "to": to_status},
            )

        spec = cal.resolve_calendar(locked.company, locked.project)
        if to_status == ConstructionMilestone.Status.ACHIEVED:
            resolved = actual_date or locked.actual_date
            if resolved is None:
                raise err.MilestoneTransitionInvalid(
                    "Барои «расид» санаи воқеӣ ҳатмист.",
                    details={"field": "actual_date", "to": to_status},
                )
            if resolved > cal.today(spec):
                raise err.ScheduleDateInvalid(
                    "Санаи расидан дар оянда буда наметавонад.",
                    details={"field": "actual_date", "value": resolved.isoformat()},
                )
            locked.actual_date = resolved
        elif actual_date is not None:
            locked.actual_date = actual_date

        locked.status = to_status
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["status", "actual_date", "updated_by", "row_version", "updated_at"]
        )
        _record_history(
            company=locked.company,
            project=locked.project,
            entity_type=MILESTONE_ENTITY,
            entity_id=locked.pk,
            from_status=current,
            to_status=to_status,
            reason=reason,
            actor=actor,
            metadata={
                "planned_date": locked.planned_date.isoformat(),
                "actual_date": locked.actual_date.isoformat() if locked.actual_date else None,
            },
        )
        # Рӯйдод ПАС АЗ commit — ниг. ``services_task``.
        milestone_event = MILESTONE_STATUS_EVENTS.get(to_status)
        if milestone_event is not None:
            transaction.on_commit(
                lambda: notifications.emit_milestone(locked, milestone_event, actor=actor)
            )
    audit.record(
        "construction_milestone.status_changed",
        company=locked.company,
        actor=actor,
        entity_type=MILESTONE_ENTITY,
        entity_id=locked.pk,
        entity_label=str(locked)[:255],
        old_values={"status": current},
        new_values={"status": to_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return locked


# =============================================================================
# Baseline
# =============================================================================
def capture_baseline(
    schedule: ConstructionSchedule,
    *,
    name: str,
    reason: str,
    expected_version: int,
    supersede: bool = False,
    actor: Any = None,
    request: Any = None,
) -> ScheduleBaseline:
    """Snapshot-и нақшаро мегирад.

    Baseline-и фаъоли мавҷуд ХОМӮШОНА иваз намешавад: бе `supersede=True`
    дархост 409 мегирад. Ин қасдан аст — «нақшаи аслӣ»-и хомӯшона ивазшуда
    маънои назорати лағжишро тамоман нест мекунад.
    """
    clean_reason = (reason or "").strip()
    if not clean_reason:
        raise err.ValidationError(
            "Барои baseline сабаб ҳатмист.",
            details={"field": "reason", "reason": "required"},
        )
    with transaction.atomic():
        locked_schedule = lock_and_check(
            ConstructionSchedule,
            pk=schedule.pk,
            company=schedule.company,
            expected_version=expected_version,
            entity_type=SCHEDULE_ENTITY,
        )
        # `locked` snapshot-ро МАНЪ намекунад: baseline нақшаро тағйир намедиҳад,
        # балки онро сурат мегирад — қулф кардан ва баъд baseline гирифтан маҳз
        # тартиби кории нақшакаш аст. Ҷадвали БОЙГОНӢ бошад мурда аст.
        if locked_schedule.status == ConstructionSchedule.Status.ARCHIVED:
            raise _plan_frozen_conflict(locked_schedule.status, action="capture_baseline")
        active = (
            ScheduleBaseline.objects.for_company(schedule.company)
            .filter(schedule=locked_schedule, is_active=True)
            .first()
        )
        if active is not None and not supersede:
            raise err.Conflict(
                "Baseline-и фаъол аллакай мавҷуд аст.",
                details={
                    "reason": "active_baseline_exists",
                    "active_baseline_id": str(active.pk),
                    "hint": "supersede=true",
                },
            )
        entries = list(
            ScheduleEntry.objects.for_company(schedule.company)
            .filter(schedule=locked_schedule)
            .select_related("node")
            .order_by("node__code", "id")
        )
        if not entries:
            raise err.ValidationError(
                "Ҷадвали холӣ baseline гирифта наметавонад.",
                details={"reason": "empty_schedule"},
            )
        now = timezone.now()
        if active is not None:
            active.is_active = False
            active.superseded_at = now
            active.row_version += 1
            active.save(update_fields=["is_active", "superseded_at", "row_version", "updated_at"])

        # `entry_count` пеш аз сохтан ҳисоб мешавад, зеро сатри baseline пас аз
        # `INSERT` тағйирнопазир аст (ниг. `ScheduleBaseline.save`).
        baseline = ScheduleBaseline.objects.create(
            company=schedule.company,
            schedule=locked_schedule,
            name=name or f"Baseline {now:%Y-%m-%d}",
            reason=clean_reason,
            is_active=True,
            captured_at=now,
            captured_by=actor,
            entry_count=len(entries),
            created_by=actor,
            updated_by=actor,
        )
        ScheduleBaselineEntry.objects.bulk_create(
            [
                ScheduleBaselineEntry(
                    company=schedule.company,
                    baseline=baseline,
                    node=entry.node,
                    node_code=entry.node.code,
                    node_name=entry.node.name,
                    planned_start=entry.planned_start,
                    planned_end=entry.planned_end,
                    deadline=entry.deadline,
                    duration_days=entry.duration_days,
                )
                for entry in entries
            ]
        )
        locked_schedule.row_version += 1
        locked_schedule.updated_by = actor
        locked_schedule.save(update_fields=["row_version", "updated_by", "updated_at"])
    audit.record(
        "construction_baseline.captured",
        company=schedule.company,
        actor=actor,
        entity_type="construction_baseline",
        entity_id=baseline.pk,
        entity_label=str(baseline)[:255],
        new_values={"entry_count": baseline.entry_count, "superseded": active is not None},
        reason=clean_reason,
        severity="notice",
        request=request,
    )
    return baseline


#: Ҳолати сатр дар муқоисаи baseline.
COMPARE_ON_TRACK = "on_track"
COMPARE_DELAYED = "delayed"
COMPARE_AHEAD = "ahead"
COMPARE_REMOVED = "removed"
COMPARE_ADDED = "added"


def compare_baseline(baseline: ScheduleBaseline) -> dict[str, Any]:
    """Нақшаи ҷорӣ бо snapshot муқоиса мешавад — варианс дар рӯзҳои КОРӢ.

    Варианс маҳз дар рӯзҳои корӣ ҳисоб мешавад: «панҷ рӯз лағжид» дар
    ҳисоботи роҳбарӣ бояд панҷ рӯзи КОР бошад, на се рӯзи кор + истироҳат.
    """
    schedule = baseline.schedule
    spec = calendar_for(schedule)
    snapshot = list(baseline.entries.all().order_by("node_code"))
    current = {
        entry.node_id: entry
        for entry in ScheduleEntry.objects.for_company(schedule.company)
        .filter(schedule=schedule)
        .select_related("node")
    }

    rows: list[dict[str, Any]] = []
    summary = {
        COMPARE_ON_TRACK: 0,
        COMPARE_DELAYED: 0,
        COMPARE_AHEAD: 0,
        COMPARE_REMOVED: 0,
        COMPARE_ADDED: 0,
    }
    max_slip = 0
    seen: set[Any] = set()

    for snap in snapshot:
        entry = current.get(snap.node_id) if snap.node_id else None
        if entry is None:
            summary[COMPARE_REMOVED] += 1
            rows.append(
                {
                    "node_id": str(snap.node_id) if snap.node_id else None,
                    "node_code": snap.node_code,
                    "node_name": snap.node_name,
                    "baseline_start": snap.planned_start,
                    "baseline_end": snap.planned_end,
                    "current_start": None,
                    "current_end": None,
                    "start_variance_days": 0,
                    "finish_variance_days": 0,
                    "status": COMPARE_REMOVED,
                }
            )
            continue
        seen.add(snap.node_id)
        start_variance = _variance(spec, snap.planned_start, entry.planned_start)
        finish_variance = _variance(spec, snap.planned_end, entry.planned_end)
        if finish_variance > 0:
            status = COMPARE_DELAYED
            max_slip = max(max_slip, finish_variance)
        elif finish_variance < 0:
            status = COMPARE_AHEAD
        else:
            status = COMPARE_ON_TRACK
        summary[status] += 1
        rows.append(
            {
                "node_id": str(snap.node_id) if snap.node_id else None,
                "node_code": snap.node_code,
                "node_name": snap.node_name,
                "baseline_start": snap.planned_start,
                "baseline_end": snap.planned_end,
                "current_start": entry.planned_start,
                "current_end": entry.planned_end,
                "start_variance_days": start_variance,
                "finish_variance_days": finish_variance,
                "status": status,
            }
        )

    for node_id, entry in sorted(current.items(), key=lambda item: item[1].node.code):
        if node_id in seen:
            continue
        summary[COMPARE_ADDED] += 1
        rows.append(
            {
                "node_id": str(node_id),
                "node_code": entry.node.code,
                "node_name": entry.node.name,
                "baseline_start": None,
                "baseline_end": None,
                "current_start": entry.planned_start,
                "current_end": entry.planned_end,
                "start_variance_days": 0,
                "finish_variance_days": 0,
                "status": COMPARE_ADDED,
            }
        )

    return {
        "baseline_id": str(baseline.pk),
        "baseline_name": baseline.name,
        "captured_at": baseline.captured_at,
        "is_active": baseline.is_active,
        "summary": {**summary, "total": len(rows), "max_finish_slip_days": max_slip},
        "rows": rows,
    }


def _variance(spec: cal.CalendarSpec, baseline_day: date | None, current_day: date | None) -> int:
    if baseline_day is None or current_day is None:
        return 0
    return cal.signed_working_days(spec, baseline_day, current_day)


# =============================================================================
# Critical path
# =============================================================================
@dataclass(frozen=True)
class _Task:
    node_id: UUID
    code: str
    name: str
    duration: int
    planned_start: date | None
    deadline: date | None
    actual_start: date | None
    actual_end: date | None
    forecast_end: date | None


@dataclass
class CriticalPathNode:
    """Натиҷаи ҳисоб барои як гиреҳ."""

    node_id: UUID
    code: str
    name: str
    duration_days: int
    early_start: date
    early_finish: date
    late_start: date
    late_finish: date
    total_float_days: int
    is_critical: bool
    is_near_critical: bool
    is_blocked: bool
    blocked_by: list[UUID] = field(default_factory=list)
    deadline: date | None = None
    is_late: bool = False
    days_late: int = 0


@dataclass(frozen=True)
class CriticalPathResult:
    project_start: date | None
    project_finish: date | None
    nodes: list[CriticalPathNode]
    critical_path: list[UUID]


def _topological_order(
    task_ids: list[UUID],
    edges: list[tuple[UUID, UUID]],
    codes: dict[UUID, str],
) -> list[UUID]:
    """Тартиби топологӣ бо ҳалли ДЕТЕРМИНИСТИИ баробарӣ (аз рӯи `code`).

    Бе тартиби собит ҳамон граф дар ду иҷро ду роҳи критикии гуногун медод ва
    тест ноустувор мешуд.
    """
    indegree = dict.fromkeys(task_ids, 0)
    outgoing: dict[UUID, list[UUID]] = {node_id: [] for node_id in task_ids}
    for predecessor, successor in edges:
        outgoing[predecessor].append(successor)
        indegree[successor] += 1

    ready = sorted(
        (node_id for node_id, degree in indegree.items() if degree == 0),
        key=lambda node_id: (codes[node_id], str(node_id)),
    )
    order: list[UUID] = []
    while ready:
        current = ready.pop(0)
        order.append(current)
        for successor in sorted(outgoing[current], key=lambda nid: (codes[nid], str(nid))):
            indegree[successor] -= 1
            if indegree[successor] == 0:
                ready.append(successor)
        ready.sort(key=lambda node_id: (codes[node_id], str(node_id)))

    if len(order) != len(task_ids):
        stuck = sorted(codes[nid] for nid in task_ids if nid not in set(order))
        raise err.DependencyCycleDetected(details={"reason": "cycle", "nodes": stuck})
    return order


def critical_path(
    schedule: ConstructionSchedule, *, near_critical_days: int = NEAR_CRITICAL_DAYS
) -> CriticalPathResult:
    """CPM-и оддӣ, вале пурра: гузашти пеш, гузашти қафо ва захираи вақт.

    Ин ҷо Primavera сохта намешавад — маҳз чор чизи амалӣ ҳисоб мешавад:
    санаҳои барвақттарин, захираи вақт (float), гиреҳҳои басташуда ва
    гузаштани мӯҳлат. Ҳамаи ҳисобҳо аз тақвим мегузаранд.
    """
    spec = calendar_for(schedule)
    entries = list(
        ScheduleEntry.objects.for_company(schedule.company)
        .filter(schedule=schedule)
        .select_related("node")
        .order_by("node__code", "id")
    )
    tasks: dict[UUID, _Task] = {}
    for entry in entries:
        node = entry.node
        if node.archived_at is not None or node.status == WorkBreakdownNode.Status.ARCHIVED:
            continue
        tasks[node.pk] = _Task(
            node_id=node.pk,
            code=node.code,
            name=node.name,
            # Гиреҳи бе давомнокӣ ҳамчун як рӯз ҳисоб мешавад: сифр гиреҳро
            # аз занҷир берун мекард ва роҳи критикӣ канда мешуд.
            duration=max(int(entry.duration_days or 0), 1),
            planned_start=entry.planned_start,
            deadline=entry.deadline,
            actual_start=entry.actual_start,
            actual_end=entry.actual_end,
            forecast_end=entry.forecast_end,
        )
    if not tasks:
        return CriticalPathResult(
            project_start=None, project_finish=None, nodes=[], critical_path=[]
        )

    dependencies = [
        dep
        for dep in TaskDependency.objects.for_company(schedule.company)
        .filter(project=schedule.project)
        .order_by("predecessor__code", "successor__code", "id")
        if dep.predecessor_id in tasks and dep.successor_id in tasks
    ]
    codes = {node_id: task.code for node_id, task in tasks.items()}
    order = _topological_order(
        list(tasks), [(dep.predecessor_id, dep.successor_id) for dep in dependencies], codes
    )

    incoming: dict[UUID, list[TaskDependency]] = {node_id: [] for node_id in tasks}
    outgoing: dict[UUID, list[TaskDependency]] = {node_id: [] for node_id in tasks}
    for dep in dependencies:
        incoming[dep.successor_id].append(dep)
        outgoing[dep.predecessor_id].append(dep)

    known_starts = [task.planned_start for task in tasks.values() if task.planned_start]
    project_start = cal.next_working_day(
        spec, min(known_starts) if known_starts else cal.today(spec)
    )

    # --- гузашти пеш ---------------------------------------------------------
    early_start: dict[UUID, date] = {}
    early_finish: dict[UUID, date] = {}
    for node_id in order:
        task = tasks[node_id]
        candidate = cal.next_working_day(spec, task.planned_start or project_start)
        for dep in incoming[node_id]:
            candidate = max(
                candidate, _successor_earliest(spec, dep, task, early_start, early_finish)
            )
        early_start[node_id] = candidate
        early_finish[node_id] = cal.add_working_days(spec, candidate, task.duration - 1)

    project_finish = max(early_finish.values())

    # --- гузашти қафо --------------------------------------------------------
    late_finish: dict[UUID, date] = {}
    late_start: dict[UUID, date] = {}
    for node_id in reversed(order):
        task = tasks[node_id]
        limit = project_finish if task.deadline is None else min(project_finish, task.deadline)
        for dep in outgoing[node_id]:
            limit = min(limit, _predecessor_latest(spec, dep, task, late_start, late_finish))
        late_finish[node_id] = limit
        late_start[node_id] = cal.add_working_days(spec, limit, -(task.duration - 1))

    # --- натиҷа --------------------------------------------------------------
    nodes: list[CriticalPathNode] = []
    for node_id in order:
        task = tasks[node_id]
        total_float = cal.signed_working_days(spec, early_finish[node_id], late_finish[node_id])
        blocked_by = _blocking_predecessors(task, incoming[node_id], tasks)
        reference = task.actual_end or task.forecast_end or early_finish[node_id]
        is_late = task.deadline is not None and reference > task.deadline
        nodes.append(
            CriticalPathNode(
                node_id=node_id,
                code=task.code,
                name=task.name,
                duration_days=task.duration,
                early_start=early_start[node_id],
                early_finish=early_finish[node_id],
                late_start=late_start[node_id],
                late_finish=late_finish[node_id],
                total_float_days=total_float,
                is_critical=total_float <= 0,
                is_near_critical=0 < total_float <= near_critical_days,
                is_blocked=bool(blocked_by),
                blocked_by=blocked_by,
                deadline=task.deadline,
                is_late=is_late,
                days_late=(
                    cal.signed_working_days(spec, task.deadline, reference)
                    if is_late and task.deadline
                    else 0
                ),
            )
        )

    chain = sorted(
        (node for node in nodes if node.is_critical),
        key=lambda node: (node.early_start, node.code),
    )
    return CriticalPathResult(
        project_start=project_start,
        project_finish=project_finish,
        nodes=nodes,
        critical_path=[node.node_id for node in chain],
    )


def _successor_earliest(
    spec: cal.CalendarSpec,
    dep: TaskDependency,
    successor: _Task,
    early_start: dict[UUID, date],
    early_finish: dict[UUID, date],
) -> date:
    """Санаи барвақттарини оғози ворис аз рӯи як вобастагӣ."""
    kind = dep.dependency_type
    lag = dep.lag_days
    predecessor_id = dep.predecessor_id
    if kind == TaskDependency.DependencyType.FINISH_TO_START:
        return cal.next_working_day(
            spec, cal.add_working_days(spec, early_finish[predecessor_id], lag + 1)
        )
    if kind == TaskDependency.DependencyType.START_TO_START:
        return cal.next_working_day(
            spec, cal.add_working_days(spec, early_start[predecessor_id], lag)
        )
    # FF ва SF анҷомро маҳдуд мекунанд — онро ба оғоз бармегардонем.
    anchor = (
        early_finish[predecessor_id]
        if kind == TaskDependency.DependencyType.FINISH_TO_FINISH
        else early_start[predecessor_id]
    )
    required_finish = cal.add_working_days(spec, anchor, lag)
    return cal.next_working_day(
        spec, cal.add_working_days(spec, required_finish, -(successor.duration - 1))
    )


def _predecessor_latest(
    spec: cal.CalendarSpec,
    dep: TaskDependency,
    predecessor: _Task,
    late_start: dict[UUID, date],
    late_finish: dict[UUID, date],
) -> date:
    """Санаи дертарини анҷоми пешрав аз рӯи як вобастагӣ."""
    kind = dep.dependency_type
    lag = dep.lag_days
    successor_id = dep.successor_id
    if kind == TaskDependency.DependencyType.FINISH_TO_START:
        return cal.add_working_days(spec, late_start[successor_id], -(lag + 1))
    if kind == TaskDependency.DependencyType.FINISH_TO_FINISH:
        return cal.add_working_days(spec, late_finish[successor_id], -lag)
    anchor = (
        late_start[successor_id]
        if kind == TaskDependency.DependencyType.START_TO_START
        else late_finish[successor_id]
    )
    latest_start = cal.add_working_days(spec, anchor, -lag)
    return cal.add_working_days(spec, latest_start, predecessor.duration - 1)


def _blocking_predecessors(
    task: _Task, incoming: list[TaskDependency], tasks: dict[UUID, _Task]
) -> list[UUID]:
    """Пешравҳое, ки оғози ин гиреҳро воқеан баста истодаанд.

    Танҳо вобастагиҳои ОҒОЗро маҳдудкунанда ба ҳисоб мераванд (FS ва SS):
    FF/SF анҷомро маҳдуд мекунанд ва оғози корро намебанданд.
    """
    if task.actual_start is not None:
        return []
    #: Кадом санаи пешрав барои ҳар навъи вобастагӣ «озод кардан»-ро месанҷад.
    unmet: dict[str, Callable[[_Task], bool]] = {
        TaskDependency.DependencyType.FINISH_TO_START: lambda p: p.actual_end is None,
        TaskDependency.DependencyType.START_TO_START: lambda p: p.actual_start is None,
    }
    blockers: list[UUID] = []
    for dep in incoming:
        check = unmet.get(dep.dependency_type)
        predecessor = tasks[dep.predecessor_id]
        if check is not None and check(predecessor):
            blockers.append(predecessor.node_id)
    return sorted(set(blockers), key=str)
