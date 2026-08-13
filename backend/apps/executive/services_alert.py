"""Муҳаррики огоҳӣ (Phase 10.6, §64, §65, §111, §132).

*** ЯК ПУРСИШ БАРОИ ҲАМАИ ЛОИҲАҲО, НА N+1 (§116) ***

``evaluate_rules`` ``services_engine.project_kpi_rows`` -ро ЯК бор даъват
мекунад (буҷети собити 25 пурсиш, новобаста ба шумораи лоиҳа) ва пас аз он
ҲАМАИ қоидаҳо рӯи ҳамон сатрҳо дар ХОТИРА ҳисоб мешаванд. Роҳи «оддӣ» —
пурсиш ба ҳар (қоида × лоиҳа) — дар ширкати 50-лоиҳагӣ бо 20 қоида ҳазор
пурсиш медод.

*** ЧАРО МУҲАРРИК БЕ ``membership`` КОР МЕКУНАД ***

Он аз Celery меояд ва ҳеҷ корбари ҷорӣ надорад. ``build_query`` бошад
``membership`` талаб мекунад (он дарвозаи иҷозат аст). Бинобар ин ин ҷо
``system_query`` ``ExecutiveQuery``-и ОШКОРО месозад бо ҳамаи иҷозатҳо ва
бе маҳдудияти лоиҳа. Ин бехатар аст, зеро натиҷа ба ҳеҷ корбар БЕВОСИТА
намеравад: он сатри ``ExecutiveAlert`` месозад ва ҳар хониши он аз қабати
view бо scope ва иҷозати ХУДИ корбар мегузарад.

*** ИДЕМПОТЕНТӢ ***

Ду иҷрои пайдарпайи ``evaluate_rules`` бо ҳамон маълумот ЯК огоҳӣ медиҳанд:
дедупликатсия аз рӯи ``fingerprint`` (§64) ва ``uq_executive_alert_open_
fingerprint``-и партиалӣ. Такрори шароит танҳо ``occurrence_count``-ро
мебардорад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any, Final

from django.db import IntegrityError, transaction
from django.db.models import Q, QuerySet
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.permissions.services import authz

from . import events, notifications
from . import services_engine as engine
from .alert_metrics import ALERT_METRICS, get_metric
from .models_alert import (
    OPEN_ALERT_STATUSES,
    RESOLVED_REASON_CONDITION_CLEARED,
    RESOLVED_REASON_MANUAL,
    AlertSeverity,
    AlertStatus,
    ExecutiveAlert,
    ExecutiveAlertAcknowledgement,
    ExecutiveAlertAssignment,
    ExecutiveAlertRule,
    alert_fingerprint,
    compare,
)

__all__ = [
    "ALERT_ENTITY",
    "ALERT_TRANSITIONS",
    "acknowledge_alert",
    "alert_queryset",
    "assign_alert",
    "create_manual_alert",
    "dismiss_alert",
    "evaluate_rules",
    "resolve_alert",
    "rule_queryset",
    "system_query",
    "transition_alert",
    "validate_metric",
]

ALERT_ENTITY: Final = "executive_alert"

#: Матритсаи гузариш. ``dismissed`` аз ҳар ҳолати ЗИНДА дастрас аст; ду
#: ҳолати ниҳоӣ (``resolved``, ``dismissed``) роҳи баргашт надоранд.
ALERT_TRANSITIONS: Final[dict[str, frozenset[str]]] = {
    AlertStatus.OPEN: frozenset({AlertStatus.ACKNOWLEDGED, AlertStatus.DISMISSED}),
    AlertStatus.ACKNOWLEDGED: frozenset({AlertStatus.IN_PROGRESS, AlertStatus.DISMISSED}),
    AlertStatus.IN_PROGRESS: frozenset({AlertStatus.RESOLVED, AlertStatus.DISMISSED}),
    AlertStatus.RESOLVED: frozenset(),
    AlertStatus.DISMISSED: frozenset(),
}

_ZERO: Final = Decimal("0")


# =============================================================================
# Хониш
# =============================================================================
def rule_queryset(company) -> QuerySet[ExecutiveAlertRule]:
    return ExecutiveAlertRule.objects.for_company(company)


def alert_queryset(company, *, scope_ids: tuple[Any, ...] | None) -> QuerySet[ExecutiveAlert]:
    """Огоҳиҳои ДАСТРАС. Огоҳии бе лоиҳа ба ҳама намоён аст (сатҳи ширкат)."""
    queryset = ExecutiveAlert.objects.for_company(company)
    if scope_ids is not None:
        queryset = queryset.filter(
            Q(project__isnull=True) | authz.project_scope_q(scope_ids, "project_id")
        )
    return queryset


def validate_metric(code: str) -> None:
    """Метрикаи берун аз рӯйхати сафед → 422 (§111)."""
    if code not in ALERT_METRICS:
        raise err.ValidationError(
            "Метрикаи огоҳӣ дар реестр нест.",
            details={"metric": code, "allowed": sorted(ALERT_METRICS)},
        )


# =============================================================================
# Контексти системавӣ
# =============================================================================
def system_query(company, *, now: dt.datetime | None = None) -> engine.ExecutiveQuery:
    """``ExecutiveQuery``-и муҳаррик — бе корбар, бо ҳамаи иҷозатҳо.

    Ниг. docstring-и модул: натиҷа ба ҳеҷ корбар бевосита намеравад.
    """
    moment = now or timezone.now()
    today = timezone.localtime(moment).date()
    start, end = engine.period_bounds(engine.DEFAULT_PERIOD, today, date_from=None, date_to=None)
    return engine.ExecutiveQuery(
        company=company,
        company_id=getattr(company, "pk", company),
        now=moment,
        today=today,
        date_from=start,
        date_to=end,
        dt_from=timezone.make_aware(dt.datetime.combine(start, dt.time.min)),
        dt_to=timezone.make_aware(dt.datetime.combine(end, dt.time.max)),
        project_ids=None,
        portfolio_id=None,
        project_id=None,
        period_code=engine.DEFAULT_PERIOD,
        permissions=frozenset(engine.EXECUTIVE_PERMISSION_CODES),
    )


# =============================================================================
# Муҳаррик
# =============================================================================
def evaluate_rules(company, *, now: dt.datetime | None = None) -> dict[str, int]:
    """Қоидаҳои фаъолро арзёбӣ мекунад: месозад / навсозӣ / ҳал мекунад.

    Бармегардонад ҳисобкунакҳо: ``rules``, ``rows``, ``created``,
    ``updated``, ``resolved``, ``flagged`` (шароит бартараф шуд, вале қоида
    ``auto_resolve`` надорад), ``skipped`` (метрикаи ношинос).

    Ҳамаи қиматҳо аз ЯК маҷмӯаи сатрҳо меоянд — ниг. docstring-и модул.
    """
    moment = now or timezone.now()
    stats = {
        "rules": 0,
        "rows": 0,
        "created": 0,
        "updated": 0,
        "resolved": 0,
        "flagged": 0,
        "skipped": 0,
    }
    rules = list(rule_queryset(company).filter(is_active=True).order_by("code"))
    if not rules:
        return stats

    query = system_query(company, now=moment)
    rows = engine.project_kpi_rows(query)
    stats["rows"] = len(rows)
    if not rows:
        return stats

    company_id = getattr(company, "pk", company)
    open_alerts = {
        row.fingerprint: row
        for row in ExecutiveAlert.objects.for_company(company).filter(
            status__in=OPEN_ALERT_STATUSES
        )
    }
    # Огоҳиҳои ҳалшуда — танҳо барои ``cooldown``. ЯК пурсиш барои ҳама.
    resolved_at_by_fingerprint: dict[str, dt.datetime] = {}
    for fingerprint, resolved_at in (
        ExecutiveAlert.objects.for_company(company)
        .filter(status=AlertStatus.RESOLVED, resolved_at__isnull=False)
        .order_by("fingerprint", "-resolved_at")
        .values_list("fingerprint", "resolved_at")
    ):
        resolved_at_by_fingerprint.setdefault(fingerprint, resolved_at)

    for rule in rules:
        metric = get_metric(rule.metric)
        if metric is None:
            # Қоидаи вайрон (метрика аз реестр бароварда шуд) — ҳисоб
            # намешавад, вале хомӯш ҳам намемонад: ҳисобкунак онро мебинад.
            stats["skipped"] += 1
            continue
        stats["rules"] += 1
        for row in rows:
            value = metric.resolver(row)
            fingerprint = alert_fingerprint(
                company_id=company_id,
                project_id=row["project_id"],
                rule_code=rule.code,
                source_key="",
            )
            existing = open_alerts.get(fingerprint)
            if compare(value, rule.operator, rule.threshold):
                if existing is not None:
                    _touch(existing, value=value, moment=moment)
                    stats["updated"] += 1
                    continue
                if _in_cooldown(rule, resolved_at_by_fingerprint.get(fingerprint), moment):
                    continue
                alert = _create_from_rule(
                    company=company,
                    rule=rule,
                    row=row,
                    value=value,
                    fingerprint=fingerprint,
                    moment=moment,
                )
                if alert is not None:
                    open_alerts[fingerprint] = alert
                    stats["created"] += 1
            elif existing is not None:
                if rule.auto_resolve:
                    _auto_resolve(existing, moment=moment)
                    open_alerts.pop(fingerprint, None)
                    stats["resolved"] += 1
                elif not existing.ready_for_review:
                    existing.ready_for_review = True
                    existing.row_version += 1
                    existing.save(update_fields=["ready_for_review", "row_version", "updated_at"])
                    stats["flagged"] += 1
    return stats


def _in_cooldown(
    rule: ExecutiveAlertRule, resolved_at: dt.datetime | None, moment: dt.datetime
) -> bool:
    """Оё аз ҳалли охирин ҳанӯз ``cooldown_hours`` нагузаштааст.

    Бе ин метрикаи МАРЗӢ (қимате, ки дар атрофи остона меларзад) ҳар соат
    огоҳии нав месохт ва рӯйхатро бо як мушкил пур мекард.
    """
    if not rule.cooldown_hours or resolved_at is None:
        return False
    return resolved_at > moment - dt.timedelta(hours=int(rule.cooldown_hours))


def _touch(alert: ExecutiveAlert, *, value: Decimal | None, moment: dt.datetime) -> None:
    """Дедупликатсия (§64): сатри нав НЕ — танҳо навсозии ҳисобкунак."""
    alert.last_seen_at = moment
    alert.occurrence_count += 1
    alert.metric_value = value
    # Шароит боз ҳаст — нишонаи «тайёр барои бознигарӣ» бекор мешавад.
    alert.ready_for_review = False
    alert.row_version += 1
    alert.save(
        update_fields=[
            "last_seen_at",
            "occurrence_count",
            "metric_value",
            "ready_for_review",
            "row_version",
            "updated_at",
        ]
    )


def _create_from_rule(
    *,
    company,
    rule: ExecutiveAlertRule,
    row: dict[str, Any],
    value: Decimal | None,
    fingerprint: str,
    moment: dt.datetime,
) -> ExecutiveAlert | None:
    """Огоҳии нав аз қоида. ``IntegrityError`` = иҷрои ҳамзамон ғолиб омад."""
    try:
        with transaction.atomic():
            alert = ExecutiveAlert.objects.create(
                company=company,
                rule=rule,
                rule_code=rule.code,
                category=rule.category,
                severity=rule.severity,
                title_key=f"executive.alert.rule.{rule.code}",
                detail={
                    "metric": rule.metric,
                    "operator": rule.operator,
                    "value": None if value is None else str(value),
                    "threshold": str(rule.threshold),
                    "project_code": row.get("project_code", ""),
                },
                project_id=row["project_id"],
                fingerprint=fingerprint,
                status=AlertStatus.OPEN,
                metric_value=value,
                threshold_value=rule.threshold,
                first_seen_at=moment,
                last_seen_at=moment,
                occurrence_count=1,
                # §132 — банд ҳамеша ба саҳифаи лоиҳа мебарад.
                source_type="project",
                source_id=str(row["project_id"]),
            )
    except IntegrityError:
        return None
    _after_create(alert)
    return alert


def _after_create(alert: ExecutiveAlert) -> None:
    """Пахш + огоҳиномаи in-app (танҳо ``critical``) + audit."""
    audit.record(
        f"{ALERT_ENTITY}.created",
        company=alert.company,
        actor=None,
        entity_type=ALERT_ENTITY,
        entity_id=alert.pk,
        entity_label=str(alert)[:255],
        new_values={
            "rule_code": alert.rule_code,
            "severity": alert.severity,
            "category": alert.category,
            "metric_value": None if alert.metric_value is None else str(alert.metric_value),
        },
        severity="warning" if alert.severity in ("high", "critical") else "notice",
        source="system",
    )
    events.broadcast_executive(alert.company_id, events.ALERT_CREATED, _payload(alert))
    notifications.publish_webhook(alert.company_id, events.ALERT_CREATED, _payload(alert))
    if alert.severity == AlertSeverity.CRITICAL:
        notifications.emit_critical_alert(alert)


def _auto_resolve(alert: ExecutiveAlert, *, moment: dt.datetime) -> None:
    """§65 — шароит бартараф шуд ва қоида ``auto_resolve`` дорад."""
    alert.status = AlertStatus.RESOLVED
    alert.resolved_at = moment
    alert.resolved_reason = RESOLVED_REASON_CONDITION_CLEARED
    alert.ready_for_review = False
    alert.row_version += 1
    alert.save(
        update_fields=[
            "status",
            "resolved_at",
            "resolved_reason",
            "ready_for_review",
            "row_version",
            "updated_at",
        ]
    )
    audit.record(
        f"{ALERT_ENTITY}.resolved",
        company=alert.company,
        actor=None,
        entity_type=ALERT_ENTITY,
        entity_id=alert.pk,
        entity_label=str(alert)[:255],
        new_values={"status": alert.status, "resolved_reason": alert.resolved_reason},
        severity="notice",
        source="system",
    )
    events.broadcast_executive(alert.company_id, events.ALERT_RESOLVED, _payload(alert))
    notifications.publish_webhook(alert.company_id, events.ALERT_RESOLVED, _payload(alert))


# =============================================================================
# Амалҳои корбар
# =============================================================================
@transaction.atomic
def create_manual_alert(
    *,
    company,
    actor,
    membership=None,
    request=None,
    category: str,
    severity: str,
    title_key: str,
    detail: dict[str, Any] | None = None,
    project=None,
    source_type: str = "",
    source_id: str = "",
    source_key: str = "",
) -> ExecutiveAlert:
    """Огоҳии ДАСТӢ (бе қоида).

    ``rule`` ``NULL`` мемонад, вале ``fingerprint`` ҳамоно ҳисоб мешавад:
    огоҳии дастии такрорӣ бо ҳамон калид сатри дуюм намесозад, балки
    ``occurrence_count``-ро мебардорад — ҳамон қоидаи §64.

    ``source_type``/``source_id`` ҲАТМӢ мебошанд (§132): огоҳии «мурда», ки
    ба ҳеҷ ҷо намебарад, дар як ҳафта нодида гирифта мешавад.
    """
    if not source_type or not source_id:
        raise err.BusinessRuleViolation(
            "Огоҳӣ бояд истиноди объекти манбаъ дошта бошад (§132).",
            details={"source_type": source_type, "source_id": source_id},
        )
    moment = timezone.now()
    company_id = getattr(company, "pk", company)
    fingerprint = alert_fingerprint(
        company_id=company_id,
        project_id=getattr(project, "pk", None),
        rule_code=f"manual:{title_key}",
        source_key=source_key or f"{source_type}:{source_id}",
    )
    existing = (
        ExecutiveAlert.objects.for_company(company)
        .filter(fingerprint=fingerprint, status__in=OPEN_ALERT_STATUSES)
        .first()
    )
    if existing is not None:
        _touch(existing, value=existing.metric_value, moment=moment)
        return existing

    alert = ExecutiveAlert.objects.create(
        company=company,
        rule=None,
        rule_code="",
        category=category,
        severity=severity,
        title_key=title_key,
        detail=detail or {},
        project=project,
        fingerprint=fingerprint,
        status=AlertStatus.OPEN,
        first_seen_at=moment,
        last_seen_at=moment,
        occurrence_count=1,
        source_type=source_type,
        source_id=str(source_id),
        created_by=actor,
        updated_by=actor,
    )
    _record(
        "created",
        alert,
        actor=actor,
        membership=membership,
        request=request,
        new={"severity": alert.severity, "category": alert.category},
    )
    events.broadcast_executive(alert.company_id, events.ALERT_CREATED, _payload(alert))
    notifications.publish_webhook(alert.company_id, events.ALERT_CREATED, _payload(alert))
    if alert.severity == AlertSeverity.CRITICAL:
        notifications.emit_critical_alert(alert, actor=actor)
    return alert


@transaction.atomic
def acknowledge_alert(
    *, alert: ExecutiveAlert, actor, membership=None, request=None, note: str = ""
) -> ExecutiveAlert:
    """«Ман инро дидам». Такрори ҳамон корбар IDEMPOTENT аст.

    Гузариш ``open -> acknowledged`` танҳо як бор рух медиҳад; эътирофи
    корбари ДУЮМ сатри худро мегирад, вале ҳолатро дигар намекунад.
    """
    _require_not_terminal(alert)
    moment = timezone.now()
    ExecutiveAlertAcknowledgement.objects.get_or_create(
        company=alert.company,
        alert=alert,
        user=actor,
        defaults={
            "at": moment,
            "note": note or "",
            "created_by": actor,
            "updated_by": actor,
        },
    )
    if alert.status == AlertStatus.OPEN:
        _set_status(alert, AlertStatus.ACKNOWLEDGED, actor=actor)
        alert.acknowledged_at = moment
        alert.save(update_fields=["acknowledged_at"])
    _record("acknowledged", alert, actor=actor, membership=membership, request=request)
    return alert


@transaction.atomic
def assign_alert(
    *, alert: ExecutiveAlert, user, actor, membership=None, request=None, note: str = ""
) -> ExecutiveAlert:
    """Огоҳиро ба корбар месупорад — манбаи бахши «интизори қарори ман»."""
    _require_not_terminal(alert)
    _require_same_company(alert, user)
    ExecutiveAlertAssignment.objects.update_or_create(
        company=alert.company,
        alert=alert,
        user=user,
        defaults={
            "at": timezone.now(),
            "note": note or "",
            "created_by": actor,
            "updated_by": actor,
        },
    )
    _record(
        "assigned",
        alert,
        actor=actor,
        membership=membership,
        request=request,
        new={"assignee_id": str(getattr(user, "pk", user))},
    )
    return alert


@transaction.atomic
def transition_alert(
    *,
    alert: ExecutiveAlert,
    to_status: str,
    actor,
    membership=None,
    request=None,
    reason: str = "",
) -> ExecutiveAlert:
    """Гузариши ҳолат аз рӯи матритса — ЯГОНА роҳи ивази ``status``."""
    if to_status == AlertStatus.RESOLVED:
        return resolve_alert(
            alert=alert, actor=actor, membership=membership, request=request, reason=reason
        )
    if to_status == AlertStatus.DISMISSED:
        return dismiss_alert(
            alert=alert, actor=actor, membership=membership, request=request, reason=reason
        )
    allowed = ALERT_TRANSITIONS.get(alert.status, frozenset())
    if to_status not in allowed:
        raise err.AlertTransitionInvalid(
            details={"from": alert.status, "to": to_status, "allowed": sorted(allowed)}
        )
    from_status = alert.status
    _set_status(alert, to_status, actor=actor)
    if to_status == AlertStatus.ACKNOWLEDGED and alert.acknowledged_at is None:
        alert.acknowledged_at = timezone.now()
        alert.save(update_fields=["acknowledged_at"])
    _record(
        "acknowledged" if to_status == AlertStatus.ACKNOWLEDGED else "updated",
        alert,
        actor=actor,
        membership=membership,
        request=request,
        old={"status": from_status},
        new={"status": to_status},
    )
    return alert


@transaction.atomic
def resolve_alert(
    *, alert: ExecutiveAlert, actor, membership=None, request=None, reason: str = ""
) -> ExecutiveAlert:
    """Ҳалли ДАСТӢ. Такрор → ``ALERT_ALREADY_RESOLVED`` (409).

    409, на 200-и idempotent: «ман инро ҳал кардам» қарори одам аст ва ду
    қарори мустақил бо ду сабаби гуногун набояд хомӯшона якеро гум кунад.
    """
    if alert.status == AlertStatus.RESOLVED:
        raise err.AlertAlreadyResolved(
            details={"alert": str(alert.pk), "resolved_at": _iso(alert.resolved_at)}
        )
    allowed = ALERT_TRANSITIONS.get(alert.status, frozenset())
    if AlertStatus.RESOLVED not in allowed:
        raise err.AlertTransitionInvalid(
            details={
                "from": alert.status,
                "to": AlertStatus.RESOLVED,
                "allowed": sorted(allowed),
            }
        )
    from_status = alert.status
    _set_status(alert, AlertStatus.RESOLVED, actor=actor)
    alert.resolved_at = timezone.now()
    alert.resolved_reason = RESOLVED_REASON_MANUAL
    alert.ready_for_review = False
    alert.save(update_fields=["resolved_at", "resolved_reason", "ready_for_review"])
    _record(
        "resolved",
        alert,
        actor=actor,
        membership=membership,
        request=request,
        old={"status": from_status},
        new={"status": alert.status, "resolved_reason": alert.resolved_reason},
        reason=reason,
    )
    events.broadcast_executive(alert.company_id, events.ALERT_RESOLVED, _payload(alert))
    notifications.publish_webhook(alert.company_id, events.ALERT_RESOLVED, _payload(alert))
    return alert


@transaction.atomic
def dismiss_alert(
    *, alert: ExecutiveAlert, actor, membership=None, request=None, reason: str = ""
) -> ExecutiveAlert:
    """Рад кардани огоҳӣ. САБАБ ҲАТМИСТ.

    Бе сабаб «рад» амалан ҳазфи хомӯш мешуд: пас аз ду ҳафта ҳеҷ кас
    намедонист, чаро огоҳии критикӣ аз рӯйхат нест шуд.
    """
    cleaned = (reason or "").strip()
    if not cleaned:
        raise err.BusinessRuleViolation(
            "Барои рад кардани огоҳӣ сабаб ҳатмист.", details={"field": "reason"}
        )
    if alert.status in (AlertStatus.RESOLVED, AlertStatus.DISMISSED):
        raise err.AlertTransitionInvalid(
            details={"from": alert.status, "to": AlertStatus.DISMISSED, "allowed": []}
        )
    from_status = alert.status
    _set_status(alert, AlertStatus.DISMISSED, actor=actor)
    alert.dismissed_reason = cleaned[:255]
    alert.ready_for_review = False
    alert.save(update_fields=["dismissed_reason", "ready_for_review"])
    _record(
        "dismissed",
        alert,
        actor=actor,
        membership=membership,
        request=request,
        old={"status": from_status},
        new={"status": alert.status},
        reason=cleaned,
    )
    return alert


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _require_not_terminal(alert: ExecutiveAlert) -> None:
    if alert.status in (AlertStatus.RESOLVED, AlertStatus.DISMISSED):
        raise err.AlertTransitionInvalid(
            details={"from": alert.status, "reason": "terminal_status"}
        )


def _require_same_company(alert: ExecutiveAlert, user) -> None:
    """Гиранда бояд узви ФАЪОЛИ ҳамон ширкат бошад.

    Бе ин санҷиш ҳар ``user_id``-и система ба огоҳӣ баста мешуд — роҳи
    оромонаи санҷидани мавҷудияти корбарони ширкатҳои дигар.
    """
    from apps.memberships.models import Membership

    exists = Membership.objects.filter(
        company_id=alert.company_id, user=user, status=Membership.Status.ACTIVE
    ).exists()
    if not exists:
        raise err.BusinessRuleViolation(
            "Корбар узви фаъоли ин ширкат нест.",
            details={"user": str(getattr(user, "pk", user))},
        )


def _set_status(alert: ExecutiveAlert, to_status: str, *, actor) -> None:
    alert.status = to_status
    alert.updated_by = actor
    alert.row_version += 1
    alert.save(update_fields=["status", "updated_by", "row_version", "updated_at"])


def _iso(value: dt.datetime | None) -> str | None:
    return None if value is None else value.isoformat()


def _payload(alert: ExecutiveAlert) -> dict[str, Any]:
    """Payload-и realtime — БЕ қимати метрика ва бе матни озод (§106)."""
    return {
        "alert_id": str(alert.pk),
        "project_id": str(alert.project_id) if alert.project_id else None,
        "severity": alert.severity,
        "category": alert.category,
        "status": alert.status,
        "resolved_at": alert.resolved_at,
    }


def _record(
    action: str,
    alert: ExecutiveAlert,
    *,
    actor,
    membership,
    request,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
) -> None:
    audit.record(
        f"{ALERT_ENTITY}.{action}",
        company=alert.company,
        actor=actor,
        membership=membership,
        entity_type=ALERT_ENTITY,
        entity_id=alert.pk,
        entity_label=str(alert)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity="warning" if alert.severity in ("high", "critical") else "notice",
        request=request,
    )
