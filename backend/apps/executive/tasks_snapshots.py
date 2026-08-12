"""Суратгирии ҳаррӯзаи Маркази назорат (Phase 10.9, §99).

Ҳамон қарордоди ``tasks_alerts.py``: сканкунии tenant → коркарди ҳар ширкат
дар кӯшиши ҶУДО → ҳисобкунакҳо. Хатои як ширкат набояд суратҳои ширкатҳои
дигарро аз байн барад.

*** ЧАРО СОАТИ 01:15 ***

Сурат ҳолати РӮЗИ ГУЗАШТАро мебандад ва бояд пас аз он иҷро шавад, ки
вазифаҳои ҳаррӯзаи домен кори худро тамом карданд (``portal-mark-overdue-
installments`` дар 00:35). Пеш аз он суратгирӣ қистҳои ҳанӯз тамғанашударо
ҳамчун «дар вақт» ях мекард ва графики қарзи мӯҳлатгузашта абадан паст
мебуд.

Дар айни замон он аз ``executive-evaluate-alert-rules`` (дақиқаи 25-и ҳар
соат) ҷудо гирифта шудааст: ҳарду ``project_kpi_rows``-и вазнинро меронанд
ва ҳамзамонии онҳо базаро бесабаб бор мекард.

*** ИДЕМПОТЕНТӢ ***

``capture_executive_snapshots`` upsert аст: такрори иҷро сатри дуюм
намесозад ва сурати рӯзи ГУЗАШТАро бознависӣ намекунад. Аз ин рӯ ин ҷо
дафтари идемпотентӣ (``dedup_key``) лозим нест — ҳамон далели
``tasks_alerts``.

*** ЛОГ БЕ PII ***

Дар лог танҳо ``company_id`` ва ҳисобкунакҳо мераванд.
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any

from celery import shared_task
from django.db import OperationalError

from apps.construction.tasks_maintenance import company_of, resolve_moment, tenant_ids

log = logging.getLogger("buildhub.executive")

#: Хатоҳои ГУЗАРОи база — маҳз инҳо retry-и худкорро сазоворанд.
RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

#: Пешфарзи батчи tenant — ҳамон рақами ``tasks_alerts``.
DEFAULT_TENANT_BATCH = 100

__all__ = ["refresh_executive_snapshots"]


@shared_task(
    bind=True,
    name="apps.executive.tasks.refresh_executive_snapshots",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def refresh_executive_snapshots(
    self,
    *,
    now: dt.datetime | str | None = None,
    as_of: str | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Суратҳои рӯзро барои ҳар ширкати дорои лоиҳа мебандад (§81).

    Номзад — ширкате, ки ақаллан ЯК лоиҳаи оламро дорад
    (``PROJECT_UNIVERSE_STATUSES``). Ширкати бе лоиҳа умуман сканкунӣ
    намешавад: сурати холӣ ҳеҷ маълумот надорад ва ҷадвалро бесабаб пур
    мекунад.

    ``run_for_tenants`` ин ҷо истифода намешавад ва ин ҳамон сабаби
    ``refresh_project_health`` аст: калидҳои ҳисобкунаки ин вазифа
    (``snapshots``) аз ``_empty_stats``-и ``construction`` фарқ мекунанд.
    """
    from apps.projects.models import Project

    from . import services_engine as engine
    from .services_trends import capture_executive_snapshots

    moment = resolve_moment(now)
    day = dt.date.fromisoformat(as_of) if as_of else None
    total = {"companies": 0, "snapshots": 0, "failed": 0}

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return {"companies": 0, "snapshots": 0, "failed": 0}
        rows = capture_executive_snapshots(company, as_of=day)
        return {"companies": 1, "snapshots": len(rows), "failed": 0}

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
                "executive_snapshot_failed",
                extra={
                    "event": "executive_snapshots",
                    "company_id": str(company_id),
                    "as_of": str(day or ""),
                },
                exc_info=True,
            )
    if total["companies"] or total["failed"]:
        log.info(
            "executive_snapshots_captured",
            extra={"event": "executive_snapshots", "moment": moment.isoformat(), **total},
        )
    return total
