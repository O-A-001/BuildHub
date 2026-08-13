"""Қабати service-и феҳристи хатар (Phase 10.5).

*** СЕ ҚОИДАИ ОҲАНИНИ ИН ФАЙЛ ***

1. **``exposure`` ва ``level`` ҳамеша СЕРВЕРӢ.** Ҳеҷ роҳи навиштани онҳо аз
   берун нест: ``ProjectRisk.apply_scores`` ягона дарвоза аст ва база бо
   ``CheckConstraint`` онро мебандад.
2. **Гузариш танҳо аз матритса (§110).** Ҳеҷ ҷо ``risk.status = ...``
   навишта намешавад — ``transition_risk`` матритса, сабаби ҳатмӣ, таърих ва
   audit-ро дар ЯК ҷо нигоҳ медорад.
3. **Хатари системавӣ идемпотентӣ (§53, §54).** Барои ҳар (лоиҳа, қоида)
   ЯК хатари кушода. Санҷиши ошкор + ``uq_executive_risk_system_rule``-и
   партиалӣ — ду қабат, зеро ду worker-и ҳамзамон санҷиши Python-ро гузашта
   метавонанд.

*** SCOPE ВА §108 ***

``risk_queryset`` ду филтри бехатарӣ дорад ва ҲАРДУ дар имзо НАМОЁНанд
(``scope_ids``, ``include_restricted``) — ҳамон дарси ``services_portfolio``:
даъваткунанда наметавонад филтрро «фаромӯш кунад».

* хатари лоиҳаи берун аз scope умуман дар queryset нест → 404, на 403;
* хатари ``visibility=restricted`` бе ``executive.view_sensitive`` низ дар
  queryset нест → рӯйхат онро надорад ва бо ID 404 медиҳад.

Хатари БЕ лоиҳа (сатҳи ширкат) ҳамеша намоён аст: он ҳеҷ маълумоти лоиҳаи
бегонаро ошкор намекунад.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Callable, Iterable
from decimal import Decimal, InvalidOperation
from typing import Any, Final

from django.db import IntegrityError, transaction
from django.db.models import Q, QuerySet
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.permissions.services import authz

from . import events, notifications
from .models_risk import (
    OPEN_RISK_STATUSES,
    SYSTEM_RISK_CATEGORY_CODES,
    MitigationStatus,
    ProjectRisk,
    RiskAssessment,
    RiskCategory,
    RiskCategoryCode,
    RiskMitigationAction,
    RiskReview,
    RiskSource,
    RiskStatus,
    RiskStatusHistory,
    RiskVisibility,
    risk_level_for,
)

__all__ = [
    "MATRIX_SIZE",
    "REASON_REQUIRED_STATUSES",
    "RISK_ENTITY",
    "RISK_TRANSITIONS",
    "SYSTEM_COST_VAC_RATIO",
    "SYSTEM_PROCUREMENT_OVERDUE_ORDERS",
    "SYSTEM_QUALITY_CRITICAL_DEFECTS",
    "SYSTEM_RISK_RULES",
    "SYSTEM_SCHEDULE_DELAY_DAYS",
    "VIEW_SENSITIVE",
    "assess_risk",
    "category_queryset",
    "complete_mitigation",
    "create_mitigation",
    "create_risk",
    "ensure_system_categories",
    "resolve_category",
    "risk_matrix",
    "risk_queryset",
    "suggest_system_risks",
    "transition_risk",
    "update_mitigation",
    "update_risk",
]

RISK_ENTITY: Final = "risk"
MITIGATION_ENTITY: Final = "risk_mitigation"
VIEW_SENSITIVE: Final = "executive.view_sensitive"

#: Андозаи матритса (§58). Ҳарду тира 1..5 — ҳамон миқёси классикӣ.
MATRIX_SIZE: Final = 5

_ZERO: Final = Decimal("0")


# =============================================================================
# Матритсаи гузариш (§110)
# =============================================================================
#: ``cancelled`` аз ҳама ғайр аз ``closed`` дастрас аст — сатри пӯшидашуда
#: дигар «бекор» намешавад, вагарна ду ҳолати ниҳоӣ бо ҳам мубодила мешуданд
#: ва ҳисоботи «чанд хатар баста шуд» ноустувор мегашт.
RISK_TRANSITIONS: Final[dict[str, frozenset[str]]] = {
    RiskStatus.IDENTIFIED: frozenset({RiskStatus.ASSESSING, RiskStatus.CANCELLED}),
    RiskStatus.ASSESSING: frozenset({RiskStatus.MITIGATING, RiskStatus.CANCELLED}),
    RiskStatus.MITIGATING: frozenset({RiskStatus.MONITORING, RiskStatus.CANCELLED}),
    RiskStatus.MONITORING: frozenset(
        {RiskStatus.ACCEPTED, RiskStatus.CLOSED, RiskStatus.CANCELLED}
    ),
    RiskStatus.ACCEPTED: frozenset({RiskStatus.CLOSED, RiskStatus.CANCELLED}),
    RiskStatus.CLOSED: frozenset(),
    RiskStatus.CANCELLED: frozenset(),
}

#: Гузаришҳое, ки САБАБ талаб мекунанд. «Қабул кардем» ҳам дар рӯйхат аст:
#: пас аз шаш моҳ ҳеҷ кас намедонад, чаро хатари ``critical`` қабул шуд.
REASON_REQUIRED_STATUSES: Final[frozenset[str]] = frozenset(
    {RiskStatus.ACCEPTED, RiskStatus.CLOSED, RiskStatus.CANCELLED}
)

#: Ҳолатҳои ниҳоӣ — ``closed_at`` маҳз дар онҳо гузошта мешавад.
TERMINAL_STATUSES: Final[frozenset[str]] = frozenset({RiskStatus.CLOSED, RiskStatus.CANCELLED})


# =============================================================================
# Луғати категория
# =============================================================================
def category_queryset(company) -> QuerySet[RiskCategory]:
    return RiskCategory.objects.for_company(company)


def ensure_system_categories(company) -> None:
    """Категорияҳои системавии §48-ро (агар набошанд) месозад — idempotent.

    Ҳамон намунаи ``crm.services_opportunities.ensure_system_deal_stages``:
    луғат ҳангоми provisioning seed НАМЕШАВАД, вале аввалин хатар бе категория
    сохта намешавад. Ба ҷои он ки корбар пеш аз аввалин сатр луғатро дастӣ
    пур кунад, набудани онро ҳамин ҷо ислоҳ мекунем.

    ``get_or_create`` бо калиди ``(company, code)`` такрорро намедиҳад,
    бинобар ин даъвати такрорӣ бехатар аст.
    """
    for index, code in enumerate(SYSTEM_RISK_CATEGORY_CODES):
        RiskCategory.objects.get_or_create(
            company=company,
            code=code,
            defaults={
                "name": code.replace("_", " ").title(),
                "is_system": True,
                "sort_order": index * 10,
            },
        )


def resolve_category(company, code: str) -> RiskCategory:
    """Категорияро бо код меёбад; набошад — луғатро seed мекунад ва такрор."""
    row = category_queryset(company).filter(code=code).first()
    if row is not None:
        return row
    ensure_system_categories(company)
    row = category_queryset(company).filter(code=code).first()
    if row is None:  # pragma: no cover — коди берун аз луғати системавӣ
        raise err.ValidationError("Категорияи хатар ёфт нашуд.", details={"category_code": code})
    return row


# =============================================================================
# Хониш
# =============================================================================
def risk_queryset(
    company,
    *,
    scope_ids: tuple[Any, ...] | None,
    include_restricted: bool,
) -> QuerySet[ProjectRisk]:
    """Хатарҳои ДАСТРАСи як ширкат.

    ``scope_ids``: ``None`` = маҳдудияти лоиҳа нест; ``tuple`` = маҳз ҳамин
    лоиҳаҳо (+ хатари бе лоиҳа). ``()`` ҳам маънои «ҳеҷ лоиҳа» дорад ва
    ҳамоно хатари сатҳи ширкатро мемонад — он ба лоиҳа баста нест.
    """
    queryset = ProjectRisk.objects.for_company(company)
    if scope_ids is not None:
        queryset = queryset.filter(
            Q(project__isnull=True) | authz.project_scope_q(scope_ids, "project_id")
        )
    if not include_restricted:
        queryset = queryset.filter(visibility=RiskVisibility.NORMAL)
    return queryset


def can_see_restricted(membership) -> bool:
    """Оё узвият ба хатари ``restricted`` роҳ дорад (§108)."""
    return authz.has_permission(membership, VIEW_SENSITIVE)


# =============================================================================
# Навиштан
# =============================================================================
def _validate_scores(probability: Any, impact: Any) -> tuple[int, int]:
    """1..5 барои ҳарду тира; вагарна ``RISK_ASSESSMENT_INVALID`` (422)."""
    try:
        prob = int(probability)
        imp = int(impact)
    except (TypeError, ValueError) as exc:
        raise err.RiskAssessmentInvalid(
            details={"probability": probability, "impact": impact}
        ) from exc
    if not (1 <= prob <= MATRIX_SIZE) or not (1 <= imp <= MATRIX_SIZE):
        raise err.RiskAssessmentInvalid(
            "Эҳтимол ва таъсир бояд аз 1 то 5 бошанд.",
            details={"probability": prob, "impact": imp, "max": MATRIX_SIZE},
        )
    return prob, imp


@transaction.atomic
def create_risk(
    *,
    company,
    actor,
    membership=None,
    request=None,
    title: str,
    category: RiskCategory,
    probability: int,
    impact: int,
    description: str = "",
    project=None,
    portfolio=None,
    owner=None,
    identified_at: dt.date | None = None,
    review_date: dt.date | None = None,
    due_date: dt.date | None = None,
    source: str = RiskSource.MANUAL,
    rule_code: str = "",
    visibility: str = RiskVisibility.NORMAL,
) -> ProjectRisk:
    """Хатари нав. ``exposure``/``level`` ҳамеша аз ду тира ҳисоб мешаванд."""
    prob, imp = _validate_scores(probability, impact)
    if project is not None and project.company_id != getattr(company, "pk", company):
        raise err.ExecutiveProjectNotFound(details={"project": str(project.pk)})

    risk = ProjectRisk(
        company=company,
        project=project,
        portfolio=portfolio,
        title=title,
        description=description or "",
        category=category,
        status=RiskStatus.IDENTIFIED,
        owner=owner,
        identified_at=identified_at or timezone.localdate(),
        review_date=review_date,
        due_date=due_date,
        source=source,
        rule_code=rule_code or "",
        visibility=visibility,
        created_by=actor,
        updated_by=actor,
    )
    risk.apply_scores(probability=prob, impact=imp)
    risk.save()

    # Баҳогузории АВВАЛИН ҳамроҳи худи хатар сохта мешавад: бе он графики
    # «хатар чӣ тавр ҳаракат кард» аз нуқтаи дуюм оғоз мешуд.
    RiskAssessment.objects.create(
        company=company,
        risk=risk,
        probability=prob,
        impact=imp,
        exposure=risk.exposure,
        comment="",
        assessed_by=actor,
        assessed_at=timezone.now(),
        created_by=actor,
        updated_by=actor,
    )
    _history(risk, from_status="", to_status=RiskStatus.IDENTIFIED, reason="", actor=actor)
    _audit(
        "created",
        risk,
        actor=actor,
        membership=membership,
        request=request,
        new={
            "title": risk.title,
            "level": risk.level,
            "exposure": risk.exposure,
            "source": risk.source,
        },
    )
    _broadcast(risk, events.RISK_CREATED)
    return risk


#: Майдонҳое, ки таҳрири ОДДӢ иҷозат дорад. ``probability``/``impact``
#: ҚАСДАН ин ҷо НЕСТАНД: онҳо танҳо аз ``assess_risk`` мегузаранд, то ҳар
#: тағйири баҳо сатри таърих ва бознигарии худро гирад.
_UPDATABLE_FIELDS: Final[frozenset[str]] = frozenset(
    {
        "title",
        "description",
        "category",
        "owner",
        "portfolio",
        "review_date",
        "due_date",
        "visibility",
    }
)


@transaction.atomic
def update_risk(
    *,
    risk: ProjectRisk,
    actor,
    membership=None,
    request=None,
    **fields: Any,
) -> ProjectRisk:
    """Таҳрири майдонҳои ТАВСИФӢ. Баҳо ва ҳолат роҳи худро доранд."""
    unknown = set(fields) - _UPDATABLE_FIELDS
    if unknown:
        raise err.ValidationError(details={"unknown_fields": sorted(unknown)})
    before = {key: _plain(getattr(risk, key)) for key in fields}
    for key, value in fields.items():
        setattr(risk, key, value)
    risk.updated_by = actor
    risk.row_version += 1
    risk.save()
    _audit(
        "updated",
        risk,
        actor=actor,
        membership=membership,
        request=request,
        old=before,
        new={key: _plain(getattr(risk, key)) for key in fields},
    )
    _broadcast(risk, events.RISK_UPDATED)
    return risk


@transaction.atomic
def assess_risk(
    *,
    risk: ProjectRisk,
    probability: int,
    impact: int,
    actor,
    membership=None,
    request=None,
    comment: str = "",
) -> ProjectRisk:
    """Баҳогузории нав: ``RiskAssessment`` + ``RiskReview`` + сатри ҷорӣ (§56).

    ҲАР СЕ дар як транзаксия. Агар танҳо сатри ҷорӣ навишта мешуд, таърих
    сӯрох мемонд; агар танҳо таърих — рӯйхат ва матритса рақами кӯҳнаро
    нишон медоданд.

    Хатари БАСТА баҳогузорӣ қабул намекунад: он дигар зинда нест ва баҳои нав
    ҳисоботи «дар лаҳзаи бастан чӣ буд»-ро вайрон мекард.
    """
    if risk.status in TERMINAL_STATUSES:
        raise err.RiskTransitionInvalid(
            "Хатари басташуда баҳогузорӣ қабул намекунад.",
            details={"status": risk.status},
        )
    prob, imp = _validate_scores(probability, impact)
    old_probability = risk.probability
    old_impact = risk.impact
    moment = timezone.now()

    risk.apply_scores(probability=prob, impact=imp)
    risk.updated_by = actor
    risk.row_version += 1
    risk.save()

    RiskAssessment.objects.create(
        company=risk.company,
        risk=risk,
        probability=prob,
        impact=imp,
        exposure=risk.exposure,
        comment=comment or "",
        assessed_by=actor,
        assessed_at=moment,
        created_by=actor,
        updated_by=actor,
    )
    RiskReview.objects.create(
        company=risk.company,
        risk=risk,
        old_probability=old_probability,
        new_probability=prob,
        old_impact=old_impact,
        new_impact=imp,
        comment=comment or "",
        reviewed_by=actor,
        reviewed_at=moment,
        created_by=actor,
        updated_by=actor,
    )
    _audit(
        "assessed",
        risk,
        actor=actor,
        membership=membership,
        request=request,
        old={"probability": old_probability, "impact": old_impact},
        new={"probability": prob, "impact": imp, "exposure": risk.exposure, "level": risk.level},
    )
    _broadcast(risk, events.RISK_UPDATED)
    return risk


@transaction.atomic
def transition_risk(
    *,
    risk: ProjectRisk,
    to_status: str,
    actor,
    membership=None,
    request=None,
    reason: str = "",
) -> ProjectRisk:
    """Гузариши ҳолат аз рӯи матритсаи §110 — ЯГОНА роҳи ивази ``status``."""
    allowed = RISK_TRANSITIONS.get(risk.status)
    if allowed is None or to_status not in allowed:
        raise err.RiskTransitionInvalid(
            details={
                "from": risk.status,
                "to": to_status,
                "allowed": sorted(allowed or ()),
            }
        )
    cleaned = (reason or "").strip()
    if to_status in REASON_REQUIRED_STATUSES and not cleaned:
        raise err.RiskTransitionInvalid(
            "Барои ин гузариш сабаб ҳатмист.",
            details={"to": to_status, "field": "reason"},
        )

    from_status = risk.status
    risk.status = to_status
    if to_status in TERMINAL_STATUSES:
        risk.closed_at = timezone.now()
        risk.close_reason = cleaned
    risk.updated_by = actor
    risk.row_version += 1
    risk.save()

    _history(risk, from_status=from_status, to_status=to_status, reason=cleaned, actor=actor)
    _audit(
        "closed" if to_status in TERMINAL_STATUSES else "updated",
        risk,
        actor=actor,
        membership=membership,
        request=request,
        old={"status": from_status},
        new={"status": to_status},
        reason=cleaned,
    )
    _broadcast(risk, events.RISK_UPDATED)
    return risk


# =============================================================================
# Чораҳои коҳиш
# =============================================================================
@transaction.atomic
def create_mitigation(
    *,
    risk: ProjectRisk,
    actor,
    membership=None,
    request=None,
    action: str,
    owner=None,
    due_date: dt.date | None = None,
    status: str = MitigationStatus.PLANNED,
    progress_percent: int = 0,
    note: str = "",
) -> RiskMitigationAction:
    row = RiskMitigationAction.objects.create(
        company=risk.company,
        risk=risk,
        action=action,
        owner=owner,
        due_date=due_date,
        status=status,
        progress_percent=_validate_progress(progress_percent),
        note=note or "",
        completed_at=timezone.now() if status == MitigationStatus.COMPLETED else None,
        created_by=actor,
        updated_by=actor,
    )
    _audit_mitigation(
        "created",
        row,
        actor=actor,
        membership=membership,
        request=request,
        new={"status": row.status, "risk_id": str(risk.pk)},
    )
    return row


@transaction.atomic
def update_mitigation(
    *,
    mitigation: RiskMitigationAction,
    actor,
    membership=None,
    request=None,
    **fields: Any,
) -> RiskMitigationAction:
    """Таҳрири чора. Гузариш ба ``completed`` ``completed_at``-ро мегузорад.

    ``completed_at`` дастӣ қабул НАМЕШАВАД: «кай тамом шуд» ФАКТи сервер аст
    ва вуруди озод онро ба соли гузашта бурда метавонист.
    """
    allowed = {"action", "owner", "due_date", "status", "progress_percent", "note"}
    unknown = set(fields) - allowed
    if unknown:
        raise err.ValidationError(details={"unknown_fields": sorted(unknown)})
    if "progress_percent" in fields:
        fields["progress_percent"] = _validate_progress(fields["progress_percent"])

    before_status = mitigation.status
    for key, value in fields.items():
        setattr(mitigation, key, value)
    became_complete = (
        mitigation.status == MitigationStatus.COMPLETED
        and before_status != MitigationStatus.COMPLETED
    )
    if became_complete:
        mitigation.completed_at = timezone.now()
        # Чораи иҷрошуда 100% аст — вагарна ҳисоботи «фоизи иҷро» аз ҳолат
        # ҷудо мешуд ва ду рақами носозгор медод.
        mitigation.progress_percent = 100
    mitigation.updated_by = actor
    mitigation.row_version += 1
    mitigation.save()

    _audit_mitigation(
        "completed" if became_complete else "updated",
        mitigation,
        actor=actor,
        membership=membership,
        request=request,
        old={"status": before_status},
        new={"status": mitigation.status, "progress_percent": mitigation.progress_percent},
    )
    return mitigation


def complete_mitigation(
    *, mitigation: RiskMitigationAction, actor, membership=None, request=None
) -> RiskMitigationAction:
    return update_mitigation(
        mitigation=mitigation,
        actor=actor,
        membership=membership,
        request=request,
        status=MitigationStatus.COMPLETED,
    )


def _validate_progress(value: Any) -> int:
    try:
        percent = int(value)
    except (TypeError, ValueError) as exc:
        raise err.ValidationError(details={"progress_percent": value}) from exc
    if not (0 <= percent <= 100):
        raise err.ValidationError(
            "Фоизи иҷро бояд аз 0 то 100 бошад.", details={"progress_percent": percent}
        )
    return percent


# =============================================================================
# Матритсаи 5×5 (§58)
# =============================================================================
def risk_matrix(risks: Iterable[ProjectRisk]) -> dict[str, Any]:
    """Матритсаи ``probability × impact`` бо шумора ва ID-ҳо барои клик.

    ҲАМАИ 25 хона ҳамеша ҳастанд, ҳатто холӣ: диаграммаи frontend набояд ҳар
    бор сохтори дигар гирад (ҳамон қарори ``health_counts``).

    Танҳо хатари КУШОДА ба матритса меравад: сатри басташуда «хатари ҷорӣ»
    нест ва ҳисоби роҳбарро бардурӯғ калон мекард.
    """
    cells: dict[tuple[int, int], dict[str, Any]] = {}
    for impact in range(MATRIX_SIZE, 0, -1):
        for probability in range(1, MATRIX_SIZE + 1):
            exposure = probability * impact
            cells[(probability, impact)] = {
                "probability": probability,
                "impact": impact,
                "exposure": exposure,
                "level": risk_level_for(exposure),
                "count": 0,
                "risk_ids": [],
            }
    levels: dict[str, int] = {}
    total = 0
    for risk in risks:
        if risk.status not in OPEN_RISK_STATUSES:
            continue
        key = (int(risk.probability), int(risk.impact))
        cell = cells.get(key)
        if cell is None:  # pragma: no cover — база 1..5-ро кафолат медиҳад
            continue
        cell["count"] += 1
        cell["risk_ids"].append(str(risk.pk))
        levels[risk.level] = levels.get(risk.level, 0) + 1
        total += 1
    return {
        "size": MATRIX_SIZE,
        "total": total,
        "levels": {level: levels.get(level, 0) for level in ("low", "medium", "high", "critical")},
        "cells": list(cells.values()),
    }


# =============================================================================
# Хатари ХУДКОР (§53, §54)
# =============================================================================
#: Остонаҳои қоидаҳои детерминистӣ. ҲАР РАҚАМИ СИЁСАТ ИН ҶОСТ — ҳеҷ адади
#: ҷодугарӣ дар дохили ``if`` нест (ҳамон қарордоди ``services_health``).
SYSTEM_SCHEDULE_DELAY_DAYS: Final = 14
SYSTEM_COST_VAC_RATIO: Final = Decimal("-0.05")  # −5% аз буҷет
SYSTEM_QUALITY_CRITICAL_DEFECTS: Final = 3
SYSTEM_PROCUREMENT_OVERDUE_ORDERS: Final = 3


def _dec(value: Any) -> Decimal:
    if value is None:
        return _ZERO
    if isinstance(value, Decimal):
        return value
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError):  # pragma: no cover — вуруди ношинос
        return _ZERO


def _over_threshold(field: str, threshold: int) -> Callable[[dict[str, Any]], dict | None]:
    """Қоидаи «майдон аз остона зиёд» — ``None`` = кор намекунад."""

    def check(row: dict[str, Any]) -> dict | None:
        if field not in row:
            # Майдон маскшуда аст (иҷозати домен нест) — қоида хомӯш мемонад.
            return None
        value = _dec(row[field])
        if value <= Decimal(threshold):
            return None
        return {"metric": field, "value": str(value), "threshold": str(threshold)}

    return check


def _vac_below_ratio(ratio: Decimal) -> Callable[[dict[str, Any]], dict | None]:
    """``VAC / буҷет < ratio`` — фоизи баромадан аз буҷет."""

    def check(row: dict[str, Any]) -> dict | None:
        if "vac" not in row or "current_budget" not in row:
            return None
        budget = _dec(row["current_budget"])
        if budget <= _ZERO:
            return None
        actual_ratio = _dec(row["vac"]) / budget
        if actual_ratio >= ratio:
            return None
        return {
            "metric": "vac_ratio",
            "value": str(actual_ratio.quantize(Decimal("0.0001"))),
            "threshold": str(ratio),
        }

    return check


#: Қоидаҳои ДЕТЕРМИНИСТӢ. ``code`` ба ``ProjectRisk.rule_code`` меравад ва
#: маҳз ӯ идемпотентиро таъмин мекунад.
SYSTEM_RISK_RULES: Final[tuple[dict[str, Any], ...]] = (
    {
        "code": "schedule_delay",
        "category": RiskCategoryCode.SCHEDULE,
        "source": RiskSource.SCHEDULE,
        "probability": 4,
        "impact": 4,
        "title": "Қафомонии ҷадвал аз остона гузашт",
        "check": _over_threshold("schedule_delay_days", SYSTEM_SCHEDULE_DELAY_DAYS),
    },
    {
        "code": "cost_overrun",
        "category": RiskCategoryCode.COST,
        "source": RiskSource.FINANCE,
        "probability": 4,
        "impact": 5,
        "title": "Аз буҷет баромадан (VAC манфӣ)",
        "check": _vac_below_ratio(SYSTEM_COST_VAC_RATIO),
    },
    {
        "code": "quality_critical_defects",
        "category": RiskCategoryCode.QUALITY,
        "source": RiskSource.QUALITY,
        "probability": 3,
        "impact": 5,
        "title": "Нуқсҳои критикии кушода аз остона зиёданд",
        "check": _over_threshold("defects_critical_open", SYSTEM_QUALITY_CRITICAL_DEFECTS),
    },
    {
        "code": "procurement_overdue_orders",
        "category": RiskCategoryCode.PROCUREMENT,
        "source": RiskSource.PROCUREMENT,
        "probability": 3,
        "impact": 4,
        "title": "Фармоишҳои мӯҳлатгузашта аз остона зиёданд",
        "check": _over_threshold("procurement_orders_overdue", SYSTEM_PROCUREMENT_OVERDUE_ORDERS),
    },
)


def suggest_system_risks(query, *, actor=None, membership=None, request=None) -> list[ProjectRisk]:
    """Хатари системавиро аз рӯи қоидаҳои детерминистӣ месозад (§53, §54).

    *** ИДЕМПОТЕНТӢ ***
    Барои ҳар (лоиҳа, қоида) ЯК хатари КУШОДА. Ду қабат:

    1. пурсиши ЯГОНА, ки ҳамаи ``(project_id, rule_code)``-и кушодаро мегирад
       (на пурсиш ба ҳар сатр — ҳамон §116);
    2. ``IntegrityError`` аз ``uq_executive_risk_system_rule`` — барои ду
       иҷрои ҲАМЗАМОН.

    Хатари сохташуда ҳамеша ``status=identified`` мегирад ва ``source``-и
    домени худро; ``rule_code`` онро ҳамчун СИСТЕМАВӢ нишон медиҳад ва UI
    метавонад нишони «худкор» гузорад. Қарор ҳамеша аз ОДАМ аст: ӯ хатарро
    review/accept/close мекунад.
    """
    from . import services_engine as engine

    rows = engine.project_kpi_rows(query)
    if not rows:
        return []
    company = query.company

    # Калид ҳамеша ``(str(project_id), rule_code)`` аст: дар PostgreSQL
    # ``values_list`` ``UUID`` медиҳад, дар SQLite сатр, ва сатри
    # ``project_kpi_rows`` ҳамеша ``str`` мебошад. Бе ин ба сатр овардан
    # санҷиши идемпотентӣ дар яке аз ду база хомӯшона кор намекард.
    existing = {
        (str(project_id), rule_code)
        for project_id, rule_code in ProjectRisk.objects.for_company(company)
        .filter(status__in=OPEN_RISK_STATUSES)
        .exclude(rule_code="")
        .values_list("project_id", "rule_code")
    }
    categories = {row.code: row for row in category_queryset(company)}
    if not categories:
        ensure_system_categories(company)
        categories = {row.code: row for row in category_queryset(company)}

    created: list[ProjectRisk] = []
    for row in rows:
        project = None
        for rule in SYSTEM_RISK_RULES:
            detail = rule["check"](row)
            if detail is None:
                continue
            if (str(row["project_id"]), rule["code"]) in existing:
                continue
            if project is None:
                project = _project(company, row["project_id"])
                if project is None:  # pragma: no cover — сатр аз ҳамон пурсиш меояд
                    break
            category = categories.get(rule["category"]) or resolve_category(
                company, rule["category"]
            )
            try:
                with transaction.atomic():
                    risk = create_risk(
                        company=company,
                        actor=actor,
                        membership=membership,
                        request=request,
                        title=rule["title"],
                        description=(
                            f"{rule['title']}: {detail['metric']}={detail['value']} "
                            f"(остона {detail['threshold']})."
                        ),
                        category=category,
                        probability=rule["probability"],
                        impact=rule["impact"],
                        project=project,
                        source=rule["source"],
                        rule_code=rule["code"],
                    )
            except IntegrityError:
                # Иҷрои ҲАМЗАМОН ғолиб омад — ин ҳолати муқаррарист ва
                # хато нест: хатари кушода аллакай ҳаст.
                continue
            existing.add((str(risk.project_id), rule["code"]))
            created.append(risk)
    return created


def _project(company, project_id):
    from apps.projects.models import Project

    return Project.objects.for_company(company).filter(pk=project_id).first()


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _plain(value: Any) -> Any:
    """Қиматро барои ``old_values``/``new_values``-и audit бехатар мекунад."""
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, (dt.date, dt.datetime)):
        return value.isoformat()
    return str(getattr(value, "pk", value))


def _history(
    risk: ProjectRisk, *, from_status: str, to_status: str, reason: str, actor
) -> RiskStatusHistory:
    return RiskStatusHistory.objects.create(
        company=risk.company,
        risk=risk,
        from_status=from_status,
        to_status=to_status,
        reason=reason[:255],
        actor=actor,
        created_by=actor,
        updated_by=actor,
    )


def _audit(
    action: str,
    risk: ProjectRisk,
    *,
    actor,
    membership,
    request,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
) -> None:
    audit.record(
        f"{RISK_ENTITY}.{action}",
        company=risk.company,
        actor=actor,
        membership=membership,
        entity_type=RISK_ENTITY,
        entity_id=risk.pk,
        entity_label=str(risk)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity="warning" if risk.level in ("high", "critical") else "notice",
        request=request,
    )


def _audit_mitigation(
    action: str,
    mitigation: RiskMitigationAction,
    *,
    actor,
    membership,
    request,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
) -> None:
    audit.record(
        f"{MITIGATION_ENTITY}.{action}",
        company=mitigation.company,
        actor=actor,
        membership=membership,
        entity_type=MITIGATION_ENTITY,
        entity_id=mitigation.pk,
        entity_label=str(mitigation)[:255],
        old_values=old,
        new_values=new,
        severity="notice",
        request=request,
    )


def _broadcast(risk: ProjectRisk, event: str) -> None:
    """Пахши realtime — БЕ матни хатар ва бе ҳеҷ рақами молиявӣ (§106).

    Ҳатто ``title`` намеравад: хатари ``restricted`` метавонад номи ҳуҷҷати
    судӣ дошта бошад ва гурӯҳи ``company.<id>`` иҷозатро НАМЕСАНҶАД.
    """
    payload = {
        "risk_id": str(risk.pk),
        "project_id": str(risk.project_id) if risk.project_id else None,
        "status": risk.status,
        "level": risk.level,
        "category_id": str(risk.category_id),
    }
    events.broadcast_executive(risk.company_id, event, payload)
    # Ҳамон payload ба webhook-и берунӣ — филтри рӯйхати сафед ва рӯйхати
    # сиёҳи канали берунӣ дар ``integrations.hooks`` як ҷо мемонанд.
    notifications.publish_webhook(risk.company_id, event, payload)
