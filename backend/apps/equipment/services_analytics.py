"""Муҳаррики analytics-и модули таҷҳизот (Phase 6.9).

Ҳамон қарордоди ``apps/procurement/services_analytics.py`` (ва Phase 5):
функсияи холис, ҳама чиз aggregate, ``Decimal`` ҳамчун сатр, кэш бо TTL-и
муштараки ``CONSTRUCTION_ANALYTICS_CACHE_TTL`` (setting-и нав нест).

Эндпоинт ЯКТО аст (``GET /equipment/analytics/``): парки таҷҳизот аз ҳашт
домени сохтмон хурдтар аст ва тақсим ба чор endpoint танҳо чор бор permission
ва чор бор serializer медод.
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


def build_query(
    company: Any,
    *,
    now: dt.datetime | None = None,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    project: Any = None,
    category: Any = None,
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
    )


def filters_echo(query: AnalyticsQuery) -> dict[str, Any]:
    return {
        "project": str(query.project_id) if query.project_id else None,
        "category": str(query.category_id) if query.category_id else None,
    }


def overview_cache_key(query: AnalyticsQuery) -> str:
    raw = "|".join(
        (
            "equipment-overview",
            str(CACHE_VERSION),
            str(query.company_id),
            str(query.project_id),
            str(query.category_id),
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
    equipment_scope = Q()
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

    assignment_scope = Q()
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

    downtime_scope = Q()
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

    plan_scope = Q(is_active=True)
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
    record_scope = Q(status__in=OPEN_MAINTENANCE_STATUSES)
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
