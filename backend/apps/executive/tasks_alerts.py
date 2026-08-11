"""Корҳои даврии Маркази назорат (Phase 10, §99).

Ҳамон қарордоди ``apps/construction/tasks_maintenance.py``: сканкунӣ →
батчи tenant → коркарди ҳар ширкат дар кӯшиши ҶУДО → ҳисобкунакҳо.

*** ЧАРО ДАФТАРИ ИДЕМПОТЕНТӢ ЛОЗИМ НЕСТ ***

Дар модули сохтмон ҳар вазифа калиди ``dedup_key``-и худро дошт, зеро он
огоҳинома мефиристод ва такрори иҷро огоҳиномаи дуюм медод. Ин ҷо ҳарду
вазифа ХУДАШОН идемпотентанд:

* ``evaluate_executive_alert_rules`` — дедупликатсия дар ``fingerprint``
  (§64) ва ``uq_executive_alert_open_fingerprint``; такрори иҷро танҳо
  ``occurrence_count``-ро мебардорад;
* ``refresh_project_health`` — кэши детерминистӣ (як калид → як қимат).

*** ЧАРО ``run_for_tenants`` АЗ ``construction`` ГИРИФТА МЕШАВАД ***

Он ба домен вобаста нест (ҳалқаи батчи tenant + маҳдуд кардани хатои як
ширкат) ва аз Phase 5 бо тест мустаҳкам аст — ҳамон далели
``procurement/tasks_maintenance.py`` ва ``finance/notifications.py``.

*** ЛОГ БЕ PII ***

Дар лог танҳо ``company_id`` ва ҳисобкунакҳо мераванд.
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any

from celery import shared_task
from django.db import OperationalError

from apps.construction.tasks_maintenance import (
    company_of,
    resolve_moment,
    run_for_tenants,
    tenant_ids,
)

log = logging.getLogger("buildhub.executive")

#: Хатоҳои ГУЗАРОи база — маҳз инҳо retry-и худкорро сазоворанд.
RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

#: Пешфарзи батчи tenant. ``getattr(settings, ...)`` дар
#: ``construction._tenant_batch`` мемонад; ин ҷо рақами ошкор кофист, зеро
#: ҳарду вазифа сабуканд (як маҷмӯаи пурсиши ҷамъбастӣ ба ҳар ширкат).
DEFAULT_TENANT_BATCH = 100

__all__ = [
    "evaluate_executive_alert_rules",
    "refresh_project_health",
]


def _empty() -> dict[str, int]:
    return {"companies": 0, "created": 0, "updated": 0, "resolved": 0, "flagged": 0, "failed": 0}


# =============================================================================
# 1) Арзёбии қоидаҳои огоҳӣ — ҳар СОАТ
# =============================================================================
@shared_task(
    bind=True,
    name="apps.executive.tasks.evaluate_executive_alert_rules",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def evaluate_executive_alert_rules(
    self,
    *,
    now: dt.datetime | str | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Қоидаҳои фаъоли ҳар ширкатро арзёбӣ мекунад (§64, §65).

    Номзад — ширкате, ки ақаллан ЯК қоидаи фаъол дорад. Ширкати бе қоида
    умуман сканкунӣ намешавад: муҳаррик ``project_kpi_rows``-и вазнинро
    даъват мекунад ва иҷрои он барои ширкати бе қоида кори холӣ мебуд.
    """
    from .models_alert import ExecutiveAlertRule
    from .services_alert import evaluate_rules

    moment = resolve_moment(now)
    total = _empty()

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        stats = evaluate_rules(company, now=moment)
        return {
            "companies": 1,
            "created": stats["created"],
            "updated": stats["updated"],
            "resolved": stats["resolved"],
            "flagged": stats["flagged"],
            "failed": 0,
        }

    result = run_for_tenants(
        scope=ExecutiveAlertRule.objects.filter(is_active=True, deleted_at__isnull=True),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event="executive_alert_rules",
    )
    total.update({key: result.get(key, 0) for key in total})
    if total["created"] or total["resolved"] or total["failed"]:
        log.info("executive_alert_rules_evaluated", extra={"event": "executive_alerts", **total})
    return total


# =============================================================================
# 2) Гарм кардани кэши саломатии лоиҳа — ҳар 4 СОАТ
# =============================================================================
@shared_task(
    bind=True,
    name="apps.executive.tasks.refresh_project_health",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def refresh_project_health(
    self,
    *,
    now: dt.datetime | str | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Сатрҳои KPI-и ҳар ширкатро аз нав ҳисоб ва КЭШ мекунад.

    *** ЧАРО ИН ЛОЗИМ АСТ ***
    ``project_kpi_rows`` буҷети собити 25 пурсиш дорад — арзон нест. Мизи
    кории роҳбар субҳ якбора кушода мешавад ва бе кэши гарм ҳар кас ҳамон
    ҳисобро аз нав меронд. Ин вазифа кэшро ПЕШАКӢ пур мекунад.

    Ҳисоб бо ҳамаи иҷозатҳо меравад (``services_alert.system_query``), яъне
    калиди кэши он ба калиди корбари ``owner`` рост меояд. Корбари бе
    ``view_financial`` калиди ДИГАР дорад (набори иҷозат ҷузъи калид аст) ва
    кэши гарми ӯро НАМЕГИРАД — маҳз ҳамин сӯрохи §107-ро мебандад.
    """
    from apps.projects.models import Project

    from . import services_engine as engine
    from .services_alert import system_query

    moment = resolve_moment(now)
    total = {"companies": 0, "projects": 0, "failed": 0}

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return {"companies": 0, "projects": 0, "failed": 0}
        query = system_query(company, now=moment)
        rows = engine.project_kpi_rows(query, use_cache=True)
        return {"companies": 1, "projects": len(rows), "failed": 0}

    scope = Project.objects.filter(
        deleted_at__isnull=True, status__in=list(engine.PROJECT_UNIVERSE_STATUSES)
    )
    for company_id in tenant_ids(scope, limit=int(tenant_limit or DEFAULT_TENANT_BATCH)):
        try:
            part = process(company_id)
            for key, value in part.items():
                total[key] += value
        except Exception:
            total["failed"] += 1
            log.warning(
                "executive_health_refresh_failed",
                extra={"event": "executive_health", "company_id": str(company_id)},
                exc_info=True,
            )
    if total["companies"] or total["failed"]:
        log.info("executive_health_refreshed", extra={"event": "executive_health", **total})
    return total
