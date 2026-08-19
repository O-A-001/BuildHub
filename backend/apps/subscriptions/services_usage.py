"""Ҳисоб ва суратгирии истифодаи ҳудудҳо (Phase 11 W0).

Ду амал:

* ``recompute_usage`` — counter-и намоишро аз ҲАҚИҚАТ (resolver-ҳо) нав
  мекунад. Онро задачаи фонӣ ва endpoint-и dashboard даъват мекунанд.
* ``capture_usage_snapshot`` — сатри РӮЗОНАИ таърих месозад (UPSERT аз рӯи
  ``snapshot_date``).

ЧАРО ``recompute_usage`` метрикаи ``counter_backed``-ро ДАСТ НАМЕРАСОНАД.
``api_requests_month`` ҳақиқати худро дар ҳамон counter дорад (ниг.
``limit_registry``). Агар онро «аз нав ҳисоб» мекардем, resolver қимати
ҳамон сатрро мехонд ва онро ба худаш менавишт — амали бефоида, ки ҳангоми
хатои дурусткунӣ метавонист рақами воқеиро нест кунад. Аз ин рӯ он ошкоро
партофта мешавад.
"""

from __future__ import annotations

from collections.abc import Iterable

from django.db import transaction
from django.utils import timezone

from .limit_registry import LIMIT_CODES, get_limit_definition
from .models_usage import CompanyUsage, UsageSnapshot

__all__ = ["capture_usage_snapshot", "recompute_usage"]


def _resolve_metrics(metrics: Iterable[str] | None) -> tuple[str, ...]:
    """Рӯйхати метрикаҳо (пешфарз — ҳамаи реестр), бо санҷиши калид."""
    if metrics is None:
        return LIMIT_CODES
    selected = tuple(metrics)
    for key in selected:
        get_limit_definition(key)  # калиди ношинос → UsageMetricUnknown (422)
    return selected


@transaction.atomic
def recompute_usage(company, *, metrics: Iterable[str] | None = None) -> dict[str, int]:
    """Counter-ҳоро аз ҳақиқат нав мекунад ва ҳолати ҷориро бармегардонад.

    Ҷавоб ҲАМАИ метрикаҳои дархостшударо дар бар мегирад — ҳатто онҳоеро, ки
    ``counter_backed`` буда, нав НАШУДАНД: даъваткунанда сурати пурраи
    истифодаро мегирад ва ҳеҷ гоҳ калиди нопурраро тафсир намекунад.
    """
    now = timezone.now()
    result: dict[str, int] = {}
    for key in _resolve_metrics(metrics):
        definition = get_limit_definition(key)
        value = int(definition.resolver(company))
        result[key] = value
        if definition.counter_backed:
            continue
        CompanyUsage.objects.update_or_create(
            company=company,
            metric=key,
            defaults={"value": value, "computed_at": now},
        )
    return result


@transaction.atomic
def capture_usage_snapshot(company, *, as_of=None) -> UsageSnapshot:
    """Сатри рӯзонаи таърихро месозад ё нав мекунад (идемпотентӣ дар як рӯз).

    ``as_of`` ``date`` ё ``datetime`` қабул мекунад — задачаи шабона санаро
    ошкоро медиҳад, то дар марзи нисфи шаб сатр ба рӯзи нодуруст наафтад.
    """
    snapshot_date = as_of or timezone.localdate()
    if hasattr(snapshot_date, "date"):
        snapshot_date = snapshot_date.date()
    metrics = recompute_usage(company)
    snapshot, _created = UsageSnapshot.objects.update_or_create(
        company=company,
        snapshot_date=snapshot_date,
        defaults={"metrics": metrics},
    )
    # *** ЧАРО ПАРЧАМИ «АЗ ҲАД БОЛОТАР» МАҲЗ ИН ҶО НАВ МЕШАВАД (P1-3) ***
    #
    # Ин ЯГОНА роҳест, ки истифодаи ҲАМАИ метрикаҳоро аз ҳақиқат аз нав
    # мешуморад (``recompute_usage`` бе филтр) ва задачаи шабона онро барои
    # ҳар ширкат даъват мекунад. Ҳар нуқтаи дигар нопурра мебуд:
    #
    #   * ``consume_slot`` гузаштанро УМУМАН намемонад (вай 409 медиҳад),
    #     яъне ҳолати органикии «аз ҳад болотар»-ро дида наметавонад;
    #   * ``reconcile_storage_usage`` танҳо ЯК метрикаро мешуморад ва
    #     хулосаи он дар бораи метрикаҳои дигар ҳеҷ чиз намегӯяд;
    #   * ``UsageView`` дархости ХОНИШ аст — навиштан аз ``GET`` шакли
    #     нодуруст мебуд ва ҳар кушодани саҳифа ба ``UPDATE`` табдил меёфт.
    #
    # Import-и танбал ҳатмист: ``services_subscription`` худаш
    # ``services_entitlements``-ро мебарорад ва он ``limit_registry``-ро, ки
    # resolver-ҳо аз он ба модели ҳар модул мераванд — import-и сатҳи модул
    # ҳалқа месохт.
    from . import services_subscription as lifecycle

    lifecycle.sync_over_limit_state(company)
    return snapshot
