"""Муҳаррики analytics-и модули таҷҳизот (Phase 6.9).

Ҳамон қарордоди ``apps/procurement/services_analytics.py`` (ва Phase 5):
функсияи холис, ҳама чиз aggregate, ``Decimal`` ҳамчун сатр, кэш бо TTL-и
муштараки ``CONSTRUCTION_ANALYTICS_CACHE_TTL`` (setting-и нав нест).

Эндпоинт ЯКТО аст (``GET /equipment/analytics/``): парки таҷҳизот аз ҳашт
домени сохтмон хурдтар аст ва тақсим ба чор endpoint танҳо чор бор permission
ва чор бор serializer медод.

*** ДОИРАИ ЛОИҲА: АВВАЛ ФИЛТР, БАЪД ҶАМЪБАНДӢ ***

То ин тағйир ``overview`` ҳар панҷ ``aggregate``-ро рӯи ТАМОМИ ширкат ҳисоб
мекард: мудири як лоиҳа ҳамон ``fleet_total``/``utilization_rate``-и соҳибро
мегирифт. Ҳоло ``AnalyticsQuery`` майдони ``project_scope``-и ҷудо дорад ва
ҳар панҷ пурсиш маҳз аз ``_scope_q`` мегузарад — яъне «филтр пеш аз ҷамъ» на
қоидаи иродавӣ, балки хосияти сохторист (ҳамон намунаи
``apps/finance/services_analytics.py::_project_q``).

``project_id`` (филтри ихтиёрии ``?project=``) ва ``project_scope`` (доираи
авторизатсия) ДУ чизи гуногунанд ва бо ``AND`` мепайванданд — ва онҳо ҳатто
аз майдонҳои ГУНОГУН мехонанд. Филтри корбар ``current_project`` (ҷойгиршавии
ҲОЗИРА) аст, доираи авторизатсия бошад ``warehouse.project`` (соҳибият).
Сабаби пурраи ин ҷудоӣ дар docstring-и ``views.py`` — интихоби
``current_project`` барои доира панҷ тести мавҷударо сурх карда буд.

**Кэш.** ``project_scope`` ҷузъи КАЛИДи кэш аст. Бе он ҷавоби соҳиб дар кэш
меафтод ва мудири лоиҳа ҳамон сатрро мегирифт — роҳи хомӯши гузаштан аз
тамоми қабати доира.
"""

from __future__ import annotations

import datetime as dt
import hashlib
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from django.conf import settings as django_settings
from django.core.cache import cache
from django.db.models import Count, DurationField, ExpressionWrapper, F, Q, Sum
from django.utils import timezone

from apps.permissions.services import authz

from .models_equipment import (
    Equipment,
    EquipmentAssignment,
    EquipmentDowntime,
    EquipmentMaintenancePlan,
    EquipmentMaintenanceRecord,
)

#: Ҳамон коди мавҷудаи иҷозат (қарори W3 — таҷҳизот дороии анбор аст).
VIEW_PERMISSION = "warehouse.view"

#: TTL-и кэш — reuse-и setting-и Phase 5.
CACHE_TTL = int(getattr(django_settings, "CONSTRUCTION_ANALYTICS_CACHE_TTL", 60))
CACHE_VERSION = 1

_ZERO = Decimal("0")
_RATE_Q = Decimal("0.0001")
_UNIT_Q = Decimal("0.01")
_HOUR_SECONDS = 3_600

#: Ҳолатҳое, ки ба МАХРАҶИ utilization медароянд — retired парки корӣ нест.
COUNTABLE_STATUSES: tuple[str, ...] = (
    Equipment.Status.AVAILABLE,
    Equipment.Status.ASSIGNED,
    Equipment.Status.IN_USE,
    Equipment.Status.MAINTENANCE,
    Equipment.Status.OUT_OF_SERVICE,
)

#: Ҳолатҳои «дар кор» — сурати utilization.
UTILIZED_STATUSES: tuple[str, ...] = (
    Equipment.Status.ASSIGNED,
    Equipment.Status.IN_USE,
)

#: Сабти хизматрасонии ҳанӯз иҷронашуда.
OPEN_MAINTENANCE_STATUSES: tuple[str, ...] = (
    EquipmentMaintenanceRecord.Status.PLANNED,
    EquipmentMaintenanceRecord.Status.SCHEDULED,
)


def _rate(numerator: int, denominator: int) -> str:
    if not denominator:
        return str(_ZERO.quantize(_RATE_Q))
    return str((Decimal(numerator) / Decimal(denominator)).quantize(_RATE_Q))


def _hours(delta: dt.timedelta | None) -> str | None:
    if delta is None:
        return None
    seconds = Decimal(str(delta.total_seconds()))
    return str((seconds / Decimal(_HOUR_SECONDS)).quantize(_UNIT_Q))


# =============================================================================
# Дархост
# =============================================================================
@dataclass(frozen=True)
class AnalyticsQuery:
    """Контексти тағйирнопазир; ``now`` ошкоро — тестҳо детерминистӣ (Phase 5)."""

    company_id: Any
    now: dt.datetime
    today: dt.date
    date_from: dt.date | None = None
    date_to: dt.date | None = None
    project_id: Any | None = None
    category_id: Any | None = None
    #: Доираи авторизатсия — ``authz.project_scope_ids``. ``None`` = тамоми
    #: ширкат, ``tuple`` = маҳз ҳамин лоиҳаҳо, ``()`` = ҲЕҶ лоиҳа (ҷамъи сифр).
    project_scope: tuple[Any, ...] | None = None


def build_query(
    company: Any,
    *,
    now: dt.datetime | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    project: Any = None,
    category: Any = None,
    project_scope: tuple[Any, ...] | None = None,
) -> AnalyticsQuery:
    moment = now or timezone.now()
    return AnalyticsQuery(
        company_id=getattr(company, "pk", company),
        now=moment,
        today=timezone.localtime(moment).date(),
        date_from=date_from,
        date_to=date_to,
        project_id=getattr(project, "pk", project),
        category_id=getattr(category, "pk", category),
        project_scope=project_scope,
    )


def _scope_q(query: AnalyticsQuery, field: str, *, nullable: bool) -> Q:
    """Доираи авторизатсия ҳамчун ``Q`` — ЯГОНА ҷои маҳдудкунӣ дар модул.

    ``nullable=True`` он ҷо гузошта мешавад, ки сатри БЕ лоиҳа воқеан
    умумиширкатӣ бошад (техникаи анбор ва ҳар чизи ба он баста) — ҳамон
    қарори ``apps/equipment/views.py``.

    ДОМ: ``authz.project_scope_q(None)`` ``Q()``-и ХОЛӢ медиҳад, ва
    ``Q() | Q(...__isnull=True)`` дар Django ба ҳамон ``isnull`` фурӯ мерафт —
    яъне корбари БЕ маҳдудият танҳо техникаи анборро медид ва тамоми парки
    лоиҳаҳо хомӯшона нопадид мешуд. Барои ҳамин ``None`` ин ҷо ошкоро зудтар
    бармегардад (ҳамон доме, ки ``executive/services_search.py::risk_scope_q``
    ҳуҷҷат кардааст).
    """
    if query.project_scope is None:
        return Q()
    condition = authz.project_scope_q(query.project_scope, field)
    if nullable:
        relation = field[:-3] if field.endswith("_id") else field
        condition |= Q(**{f"{relation}__isnull": True})
    return condition


def filters_echo(query: AnalyticsQuery) -> dict[str, Any]:
    return {
        "project": str(query.project_id) if query.project_id else None,
        "category": str(query.category_id) if query.category_id else None,
    }


def overview_cache_key(query: AnalyticsQuery) -> str:
    """Доира ҷузъи КАЛИД аст — вагарна ҷавоби соҳиб ба мудири лоиҳа мерасид."""
    scope = (
        "all"
        if query.project_scope is None
        else ",".join(sorted(str(pk) for pk in query.project_scope))
    )
    raw = "|".join(
        (
            "equipment-overview",
            str(CACHE_VERSION),
            str(query.company_id),
            str(query.project_id),
            str(query.category_id),
            scope,
        )
    )
    return f"equipment:analytics:{hashlib.sha256(raw.encode()).hexdigest()}"


# =============================================================================
# Overview
# =============================================================================
def overview(query: AnalyticsQuery, *, use_cache: bool = False) -> dict[str, Any]:
    """Utilization, корношоямӣ, хизматрасонии дермонда ва таъинҳо.

    БУҶЕТИ ПУРСИШ: 5 (парк, таъинҳо, корношоямӣ, нақшаҳо, сабтҳо).
    ``overdue_maintenance`` = нақшаҳои фаъоли ``next_due_at < now`` + сабтҳои
    кушодаи ``scheduled_at < now`` — интервали «ҳар N соат» дар вазифаи даврӣ
    (`notify_due_maintenance`) месанҷад, зеро он хониши охирини ҳисобкунакро
    мехоҳад ва дар як aggregate ифода намешавад.
    """
    if use_cache:
        hit = cache.get(overview_cache_key(query))
        if hit is not None:
            return {**hit, "cached": True}
    data = _overview_fresh(query)
    if use_cache:
        cache.set(overview_cache_key(query), data, CACHE_TTL)
    return {**data, "cached": False}


def _overview_fresh(query: AnalyticsQuery) -> dict[str, Any]:
    company_id = query.company_id
    equipment_scope = _scope_q(query, "warehouse__project_id", nullable=True)
    if query.project_id is not None:
        equipment_scope &= Q(current_project_id=query.project_id)
    if query.category_id is not None:
        equipment_scope &= Q(category_id=query.category_id)

    fleet = (  # пурсиши №1
        Equipment.objects.for_company(company_id)
        .filter(equipment_scope)
        .aggregate(
            total=Count("pk"),
            countable=Count("pk", filter=Q(status__in=COUNTABLE_STATUSES)),
            utilized=Count("pk", filter=Q(status__in=UTILIZED_STATUSES)),
            **{status: Count("pk", filter=Q(status=status)) for status in Equipment.Status.values},
        )
    )

    # Доира аз АНБОРИ техника меояд, на аз ``EquipmentAssignment.project``:
    # лоиҳаи таъин ҷойгиршавии МУВАҚҚАТист (ниг. docstring-и ``views.py``).
    assignment_scope = _scope_q(query, "equipment__warehouse__project_id", nullable=True)
    if query.project_id is not None:
        assignment_scope &= Q(project_id=query.project_id)
    if query.category_id is not None:
        assignment_scope &= Q(equipment__category_id=query.category_id)
    assignments = (  # пурсиши №2
        EquipmentAssignment.objects.for_company(company_id)
        .filter(assignment_scope)
        .aggregate(
            active=Count("pk", filter=Q(status=EquipmentAssignment.Status.ACTIVE)),
            overdue=Count(
                "pk",
                filter=Q(status=EquipmentAssignment.Status.ACTIVE)
                & Q(expected_return_at__isnull=False)
                & Q(expected_return_at__lt=query.now),
            ),
            returned=Count("pk", filter=Q(status=EquipmentAssignment.Status.RETURNED)),
        )
    )

    # Корношоямӣ/нақша/сабт майдони лоиҳа НАДОРАНД — онҳо доираи ТЕХНИКА-и
    # худро мегиранд, ҳамон қарори viewset-ҳо (ниг. docstring-и ``views.py``).
    downtime_scope = _scope_q(query, "equipment__warehouse__project_id", nullable=True)
    if query.project_id is not None:
        downtime_scope &= Q(equipment__current_project_id=query.project_id)
    if query.category_id is not None:
        downtime_scope &= Q(equipment__category_id=query.category_id)
    duration = ExpressionWrapper(F("ended_at") - F("started_at"), output_field=DurationField())
    downtimes = (  # пурсиши №3
        EquipmentDowntime.objects.for_company(company_id)
        .filter(downtime_scope)
        .aggregate(
            open=Count("pk", filter=Q(status=EquipmentDowntime.Status.OPEN)),
            open_high=Count(
                "pk",
                filter=Q(status=EquipmentDowntime.Status.OPEN)
                & Q(severity=EquipmentDowntime.Severity.HIGH),
            ),
            resolved=Count("pk", filter=Q(status=EquipmentDowntime.Status.RESOLVED)),
            resolved_hours=Sum(
                duration,
                filter=Q(status=EquipmentDowntime.Status.RESOLVED) & Q(ended_at__isnull=False),
            ),
        )
    )

    plan_scope = Q(is_active=True) & _scope_q(
        query, "equipment__warehouse__project_id", nullable=True
    )
    if query.project_id is not None:
        plan_scope &= Q(equipment__current_project_id=query.project_id)
    if query.category_id is not None:
        plan_scope &= Q(equipment__category_id=query.category_id)
    plans = (  # пурсиши №4
        EquipmentMaintenancePlan.objects.for_company(company_id)
        .filter(plan_scope)
        .aggregate(
            total=Count("pk"),
            overdue=Count("pk", filter=Q(next_due_at__isnull=False) & Q(next_due_at__lt=query.now)),
        )
    )
    record_scope = Q(status__in=OPEN_MAINTENANCE_STATUSES) & _scope_q(
        query, "equipment__warehouse__project_id", nullable=True
    )
    if query.project_id is not None:
        record_scope &= Q(equipment__current_project_id=query.project_id)
    if query.category_id is not None:
        record_scope &= Q(equipment__category_id=query.category_id)
    records = (  # пурсиши №5
        EquipmentMaintenanceRecord.objects.for_company(company_id)
        .filter(record_scope)
        .aggregate(
            open=Count("pk"),
            overdue=Count(
                "pk", filter=Q(scheduled_at__isnull=False) & Q(scheduled_at__lt=query.now)
            ),
        )
    )

    return {
        "generated_at": query.now,
        "filters": filters_echo(query),
        "fleet_total": fleet["total"],
        "by_status": {status: fleet[status] for status in Equipment.Status.values},
        "utilization_rate": _rate(fleet["utilized"], fleet["countable"]),
        "available": fleet[Equipment.Status.AVAILABLE.value],
        "assignments_active": assignments["active"],
        "assignments_overdue": assignments["overdue"],
        "assignments_returned": assignments["returned"],
        "downtime_open": downtimes["open"],
        "downtime_open_high": downtimes["open_high"],
        "downtime_resolved": downtimes["resolved"],
        "downtime_resolved_hours": _hours(downtimes["resolved_hours"]),
        "maintenance_plans_active": plans["total"],
        "maintenance_plans_overdue": plans["overdue"],
        "maintenance_records_open": records["open"],
        "maintenance_records_overdue": records["overdue"],
        "overdue_maintenance": plans["overdue"] + records["overdue"],
    }


__all__ = [
    "CACHE_TTL",
    "CACHE_VERSION",
    "COUNTABLE_STATUSES",
    "OPEN_MAINTENANCE_STATUSES",
    "UTILIZED_STATUSES",
    "VIEW_PERMISSION",
    "AnalyticsQuery",
    "build_query",
    "filters_echo",
    "overview",
    "overview_cache_key",
]
