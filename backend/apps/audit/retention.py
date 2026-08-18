"""Нигоҳдорӣ ва тозакунии журнали audit (§16).

Журнали audit append-only аст ва бо дасти касе тоза намешавад; ягона роҳи
ҳазфи сабтҳои кӯҳна ҳамин ҷост. Бинобар ин ин ҷо якчанд «предохранитель»
гузошта шудааст:

* **Пешфарз ХОМӮШ.** ``AUDIT_RETENTION_ENABLED`` бояд ба таври возеҳ ``True``
  карда шавад; вагарна task ҳисоб мекунад, лог менависад ва ҳеҷ чиз ҳазф
  намекунад.
* **``dry_run``.** Ҳисоботи пурра бармегардонад — «чӣ ҳазф МЕШУД» — бе тағйири
  маълумот. Барои санҷиши сиёсат пеш аз фаъол кардани он.
* **Сабтҳои муҳофизатшуда.** Ҳодисаҳои бо severity-и ``critical`` ва ҳодисаҳое,
  ки action-и онҳо бо префикси муҳофизатшуда (``auth.``, ``role.``,
  ``membership.``) сар мешавад, ҲЕҶ ГОҲ ҳазф намешаванд — онҳо далели
  ҳуқуқӣ/амниятӣ мебошанд. ``AUDIT_PROTECTED_ACTIONS`` ва
  ``AUDIT_RETENTION_PROTECTED_SEVERITIES`` ин рӯйхатҳоро танҳо ДАРОЗ карда
  метавонанд — кӯтоҳ кардани онҳо аз тарафи settings ғайриимкон аст.
* **Санҷиши муҳлат.** ``retention_days`` бояд мусбат бошад; 0 ё манфӣ рад
  мешавад, то танзимоти нодуруст тамоми журналро несту нобуд накунад.
* **Ҳазфи дастаҷамъӣ (batch).** Бо порчаҳо ҳазф мешавад, то транзаксияи азим ва
  қулфи дарози ҷадвал ба вуҷуд наояд.

Сиёсат метавонад глобалӣ (ҳамаи ширкатҳо) ё барои як ширкат (``company_id``)
иҷро шавад; шумораи рӯзҳоро барои ширкати мушаххас ``AUDIT_RETENTION_COMPANY_DAYS``
иваз карда метавонад.
"""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from celery import shared_task
from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from .models import AuditEvent

log = logging.getLogger("buildhub.audit.retention")

#: Префиксҳои action, ки ҳеҷ гоҳ ҳазф намешаванд (агар settings онро иваз накунад).
DEFAULT_PROTECTED_ACTIONS: tuple[str, ...] = ("auth.", "role.", "membership.")

#: Severity-ҳое, ки ҳеҷ гоҳ ҳазф намешаванд.
DEFAULT_PROTECTED_SEVERITIES: tuple[str, ...] = (AuditEvent.Severity.CRITICAL,)

#: Муҳлати пешфарз, агар settings онро надиҳад (1 сол).
DEFAULT_RETENTION_DAYS = 365

#: Андозаи порчаи ҳазф.
DEFAULT_BATCH_SIZE = 1_000


def _normalize_prefix(raw: Any) -> str:
    """``"auth.*"`` / ``"auth"`` / ``"auth."`` -> префикси ягонаи ``"auth."``."""
    value = str(raw or "").strip()
    if value.endswith("*"):
        value = value[:-1]
    if value and not value.endswith("."):
        value = f"{value}."
    return value


def get_protected_actions() -> tuple[str, ...]:
    """Префиксҳои муҳофизатшуда: settings ба пешфарз ИЛОВА мекунад, на ИВАЗ.

    Ҳамон қоидаи ``get_protected_severities`` дар поён. Варианти пешинаи
    ``return prefixes or DEFAULT_PROTECTED_ACTIONS`` рӯйхатро пурра иваз мекард,
    яъне ``AUDIT_PROTECTED_ACTIONS = ["auth"]`` ҳимояи ``role.`` ва
    ``membership.``-ро ХОМӮШОНА мебардошт — дар ҳоле ки docstring-и модул онҳоро
    «ҲЕҶ ГОҲ ҳазф намешаванд» эълон мекунад. Танзимот метавонад рӯйхатро танҳо
    ДАРОЗ кунад; кӯтоҳ кардани он қарори як сатри `.env` набояд бошад.
    """
    raw = getattr(settings, "AUDIT_PROTECTED_ACTIONS", None) or ()
    merged = list(DEFAULT_PROTECTED_ACTIONS)
    for prefix in (_normalize_prefix(item) for item in raw):
        if prefix and prefix not in merged:
            merged.append(prefix)
    return tuple(merged)


def get_protected_severities() -> tuple[str, ...]:
    """Severity-ҳои муҳофизатшуда; ``critical`` ҳамеша дар рӯйхат мемонад."""
    raw = getattr(settings, "AUDIT_RETENTION_PROTECTED_SEVERITIES", None)
    values = tuple(str(item) for item in raw) if raw else ()
    if AuditEvent.Severity.CRITICAL not in values:
        values = (*values, AuditEvent.Severity.CRITICAL)
    return values


def get_retention_days(company_id: Any = None) -> int:
    """Муҳлати нигоҳдорӣ бо рӯз — сиёсати ширкат бар сиёсати глобалӣ бартарӣ дорад."""
    per_company = getattr(settings, "AUDIT_RETENTION_COMPANY_DAYS", None) or {}
    if company_id is not None and per_company:
        for key, value in per_company.items():
            if str(key) == str(company_id):
                return int(value)
    return int(getattr(settings, "AUDIT_RETENTION_DAYS", DEFAULT_RETENTION_DAYS))


def protected_filter() -> Q:
    """``Q``-и ҳодисаҳое, ки ҳазфи онҳо мамнӯъ аст (severity ё префикси action)."""
    condition = Q(severity__in=get_protected_severities())
    for prefix in get_protected_actions():
        condition |= Q(action__startswith=prefix)
    return condition


def build_querysets(*, cutoff, company_id: Any = None):
    """Се queryset бармегардонад: номзадҳо, муҳофизатшудаҳо, ҳазфшавандаҳо."""
    candidates = AuditEvent.objects.filter(occurred_at__lt=cutoff)
    if company_id is not None:
        candidates = candidates.filter(company_id=company_id)
    guard = protected_filter()
    return candidates, candidates.filter(guard), candidates.exclude(guard)


def _delete_in_batches(queryset, batch_size: int) -> int:
    """Ҳазфи порча-порча; ``QuerySet.delete()`` ``Model.delete()``-ро даъват намекунад.

    Ин муҳим аст: ``AuditEvent.delete()`` барои append-only будан истисно
    мепартояд, вале ҳазфи оммавӣ дар сатҳи queryset иҷозат дода мешавад ва
    ягона роҳи расмии тозакунӣ ҳамин task аст.
    """
    total = 0
    while True:
        batch_ids = list(queryset.values_list("pk", flat=True)[:batch_size])
        if not batch_ids:
            break
        deleted, _ = AuditEvent.objects.filter(pk__in=batch_ids).delete()
        total += deleted
        if len(batch_ids) < batch_size:
            break
    return total


@shared_task(name="apps.audit.retention.cleanup_audit_events", queue="maintenance")
def cleanup_audit_events(
    company_id: Any = None,
    days: int | None = None,
    dry_run: bool | None = None,
    batch_size: int | None = None,
) -> dict:
    """Ҳодисаҳои audit-и кӯҳнаро тибқи сиёсати нигоҳдорӣ тоза мекунад.

    Аргументҳо (ҳама ихтиёрӣ, барои иҷрои дастӣ ё beat):
        company_id: танҳо ҳамин ширкат тоза шавад; ``None`` — сиёсати глобалӣ.
        days: муҳлати нигоҳдорӣ бо рӯз; ``None`` — аз settings гирифта мешавад.
        dry_run: танҳо ҳисоб кун, ҳазф накун; ``None`` —
            ``AUDIT_RETENTION_DRY_RUN`` (пешфарз ``False``).
        batch_size: андозаи порчаи ҳазф.

    Бармегардонад: dict-и JSON-safe бо ҳисобҳо (``scanned``, ``protected``,
    ``deletable``, ``deleted``, ``would_delete``) — ҳам барои Celery result ва
    ҳам барои тестҳо. Ҳангоми хомӯш будан ``deleted == 0`` ва
    ``reason == "disabled"``.
    """
    enabled = bool(getattr(settings, "AUDIT_RETENTION_ENABLED", False))
    if dry_run is None:
        dry_run = bool(getattr(settings, "AUDIT_RETENTION_DRY_RUN", False))
    retention_days = int(days) if days is not None else get_retention_days(company_id)
    settings_batch: int = getattr(settings, "AUDIT_RETENTION_BATCH_SIZE", DEFAULT_BATCH_SIZE)
    batch = int(batch_size or settings_batch)

    result: dict = {
        "enabled": enabled,
        "dry_run": bool(dry_run),
        "retention_days": retention_days,
        "company_id": str(company_id) if company_id is not None else None,
        "scanned": 0,
        "protected": 0,
        "deletable": 0,
        "would_delete": 0,
        "deleted": 0,
        "cutoff": None,
        "reason": None,
    }

    # Муҳлати нодуруст — беҳтараш ҳеҷ чиз накунем, то журнал нобуд нашавад.
    if retention_days <= 0:
        result["reason"] = "invalid_retention_days"
        log.warning("audit_retention_invalid_days", extra={"event": "audit_retention", **result})
        return result

    cutoff = timezone.now() - timedelta(days=retention_days)
    result["cutoff"] = cutoff.isoformat()

    candidates, protected_qs, deletable_qs = build_querysets(cutoff=cutoff, company_id=company_id)
    result["scanned"] = candidates.count()
    result["protected"] = protected_qs.count()
    result["deletable"] = deletable_qs.count()

    # Хомӯш — ҳеҷ гоҳ ҳазф намекунем, вале ҳисобро барои мониторинг медиҳем.
    if not enabled:
        result["reason"] = "disabled"
        result["would_delete"] = result["deletable"]
        log.info("audit_retention_disabled", extra={"event": "audit_retention", **result})
        return result

    if dry_run:
        result["reason"] = "dry_run"
        result["would_delete"] = result["deletable"]
        log.info("audit_retention_dry_run", extra={"event": "audit_retention", **result})
        return result

    result["deleted"] = _delete_in_batches(deletable_qs, batch)
    log.info("audit_retention_completed", extra={"event": "audit_retention", **result})
    return result
