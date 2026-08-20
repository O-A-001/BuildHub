"""Корҳои даврии портали муштарӣ (Phase 9.4).

Ду вазифа, ҳарду дар навбати ``maintenance``:

1. ``mark_overdue_installments`` — сатрҳои муҳлаташон гузашта ба ``overdue``;
2. ``notify_installments_due_soon`` — ёддиҳонии 7 рӯз пеш аз муҳлат.

*** ЧАРО ЁРИДИҲАНДАҲО АЗ ``apps.construction.tasks_maintenance`` ***

Ҳастаи механикӣ (лаҳзаи корӣ, дафтари идемпотентӣ, батчи tenant, қулфи сатрӣ
бо ``skip_locked``) дар Phase 5 навишта ва бо тест мустаҳкам шудааст; Phase
6/7/8 маҳз ҳаминро reuse карданд. Нусхабардорӣ маънои ду ҳақиқат дошт.

*** ФАРҚИ АСОСӢ АЗ ФАЗАҲОИ ПЕШИН: ГИРАНДА МУШТАРӢ АСТ ***

Дар Phase 5–8 гиранда КОРМАНД буд ва аз рӯи иҷозати RBAC интихоб мешуд. Ин
ҷо гиранда ХУДИ муштарист ва ӯ ҳеҷ иҷозат надорад — интихоб аз рӯи ЭГАДОРӢ
мегузарад. Аз ин рӯ ба ҷои ``permission_holder_ids`` дарвозаи
``notifications.customer_wants`` истода аст: ҳисоби фаъол + канали in-app +
рӯйхати рӯйдодҳои худи муштарӣ.

*** ЧАРО ``mark_overdue_installments`` ҲОЛАТРО ТАҒЙИР МЕДИҲАД ***

Дар ``notify_overdue_invoices``-и Phase 7 ҳолат даст намехӯрад — «мӯҳлат
гузашт» натиҷаи соат аст. Ин ҷо баръакс: ``overdue`` ҳолати РАСМИИ қист аст,
ки дар кабинети муштарӣ, дар ҳисобот ва дар шарти ҷаримаи шартнома истифода
мешавад. Гузариш идемпотентӣ аст (сатри аллакай ``overdue`` номзад нест) ва
``recalc_item_paid``-и баъдӣ онро ба ``paid`` бармегардонад.

*** ИДЕМПОТЕНТӢ ***

Калиди ҲАРРӮЗА (``<event>:<pk>:<сана>``) — қисти мӯҳлатгузашта то пардохт
бояд ҳар рӯз як бор ёдрас шавад, вале ду иҷрои ҳамон рӯз огоҳиномаи дуюм
намесозад. Мисли Phase 5–8, дафтари муштарак калиди ``dedup_key``-ро мехонад.
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any

from celery import shared_task
from django.db import OperationalError
from django.db.models import F
from django.utils import timezone

from apps.construction.tasks_maintenance import (
    company_of,
    day_start,
    notification_key_exists,
    notification_ledger,
    resolve_moment,
    run_batch,
    run_for_tenants,
)

from . import events, notifications

log = logging.getLogger("buildhub.portal")

RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

NOTIFY_DUE_SOON = events.INSTALLMENT_DUE_SOON
NOTIFY_OVERDUE = events.INSTALLMENT_OVERDUE

#: Тирезаи дафтари калиди ҳаррӯза — ду рӯз кофист ва пурсишро кӯтоҳ мекунад.
DAILY_LEDGER_WINDOW_DAYS = 2

#: Марзи «муҳлат наздик аст» — ҳамон 7 рӯзи ТЗ.
DUE_SOON_DAYS = 7

DEFAULT_ROW_BATCH = 200
DEFAULT_TENANT_BATCH = 100


def _empty() -> dict[str, int]:
    return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}


def _open_statuses() -> tuple[str, ...]:
    """Ҳолатҳое, ки ҳанӯз қарз доранд.

    ФУНКСИЯ аст, на константаи модул — ҳамон ҳиллаи Phase 5: модул набояд
    моделҳоро дар вақти import кашад, зеро task метавонад пеш аз тайёр шудани
    реестри app бор шавад.
    """
    from .models_installment import InstallmentItemStatus

    return (
        InstallmentItemStatus.UPCOMING,
        InstallmentItemStatus.DUE,
        InstallmentItemStatus.PARTIALLY_PAID,
    )


def _active_plan_statuses() -> tuple[str, ...]:
    from .models_installment import InstallmentPlanStatus

    return (InstallmentPlanStatus.ACTIVE,)


def _customer_of(item) -> Any:
    return item.plan.customer


# =============================================================================
# 1) Тамғаи «муҳлат гузашт»
# =============================================================================
@shared_task(
    bind=True,
    name="apps.portal.tasks.mark_overdue_installments",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def mark_overdue_installments(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Сатрҳои кушодаи муҳлатгузаштаро ба ``overdue`` мегузаронад.

    Танҳо нақшаи ``active`` ба ҳисоб меравад: ҷадвали лоиҳавӣ ҳанӯз ба
    муштарӣ фиристода нашудааст ва «муҳлати гузашта»-и он маъно надорад.
    """
    from .models_installment import InstallmentItemStatus, InstallmentScheduleItem

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or DEFAULT_ROW_BATCH)

    criteria: dict[str, Any] = {
        "status__in": _open_statuses(),
        "due_date__lt": today,
        # Қарзи боқимондаи МУСБАТ: сатри пурра пардохтшуда мӯҳлат надорад.
        "amount__gt": F("paid_amount"),
        "plan__status__in": _active_plan_statuses(),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        _sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_OVERDUE, since=since
        )
        row_ids = list(
            InstallmentScheduleItem.objects.filter(company_id=company_id, **criteria)
            .order_by("due_date", "pk")
            .values_list("pk", flat=True)[:size]
        )

        def handle(item: Any) -> int | None:
            item.status = InstallmentItemStatus.OVERDUE
            item.bump_version()
            item.save(update_fields=["status", "row_version", "updated_at"])

            key = f"{NOTIFY_OVERDUE}:{item.pk}:{today.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_OVERDUE, since=since, key=key
            ):
                # Ҳолат аллакай гузаронида шуд — сатр «коркардшуда» аст,
                # вале огоҳиномаи дуюм лозим нест.
                return 0
            payload = {
                "item_id": str(item.pk),
                "plan_id": str(item.plan_id),
                "due_date": item.due_date.isoformat(),
                "days_overdue": (today - item.due_date).days,
                "installment_index": item.sequence,
                "dedup_key": key,
            }
            sent = _notify(company=company, item=item, event=NOTIFY_OVERDUE, payload=payload)
            sent_keys.add(key)
            return sent

        return run_batch(
            model=InstallmentScheduleItem,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_OVERDUE,
            select_related=("plan", "plan__customer", "plan__customer__preference"),
        )

    result = run_for_tenants(
        scope=InstallmentScheduleItem.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=NOTIFY_OVERDUE,
    )
    if result.get("processed") or result.get("failed"):
        log.info("portal_installments_overdue", extra={"event": NOTIFY_OVERDUE, **result})
    return result


# =============================================================================
# 2) Ёддиҳонии «муҳлат наздик аст»
# =============================================================================
@shared_task(
    bind=True,
    name="apps.portal.tasks.notify_installments_due_soon",
    queue="notifications",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_installments_due_soon(
    self,
    *,
    now: dt.datetime | str | None = None,
    days: int | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Қистҳое, ки дар ``DUE_SOON_DAYS`` рӯзи оянда мерасанд.

    Ҳолати сатр ДАСТ НАМЕХӮРАД: ёддиҳонӣ ҳодисаи иттилоотист ва ҳеҷ
    инварианти доменро тағйир намедиҳад.
    """
    from .models_installment import InstallmentScheduleItem

    moment = resolve_moment(now)
    today = timezone.localdate(moment)
    horizon = today + dt.timedelta(days=int(days or DUE_SOON_DAYS))
    since = day_start(moment) - dt.timedelta(days=DAILY_LEDGER_WINDOW_DAYS)
    size = int(batch_size or DEFAULT_ROW_BATCH)

    criteria: dict[str, Any] = {
        "status__in": _open_statuses(),
        "due_date__gte": today,
        "due_date__lte": horizon,
        "amount__gt": F("paid_amount"),
        "plan__status__in": _active_plan_statuses(),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        _sent_ids, sent_keys = notification_ledger(
            company_id=company_id, event=NOTIFY_DUE_SOON, since=since
        )
        row_ids = list(
            InstallmentScheduleItem.objects.filter(company_id=company_id, **criteria)
            .order_by("due_date", "pk")
            .values_list("pk", flat=True)[:size]
        )

        def handle(item: Any) -> int | None:
            key = f"{NOTIFY_DUE_SOON}:{item.pk}:{today.isoformat()}"
            if key in sent_keys or notification_key_exists(
                company_id=company_id, event=NOTIFY_DUE_SOON, since=since, key=key
            ):
                return None
            payload = {
                "item_id": str(item.pk),
                "plan_id": str(item.plan_id),
                "due_date": item.due_date.isoformat(),
                "days_left": (item.due_date - today).days,
                "installment_index": item.sequence,
                "dedup_key": key,
            }
            sent = _notify(company=company, item=item, event=NOTIFY_DUE_SOON, payload=payload)
            if sent == 0:
                # Гиранда нест ё огоҳиномаро намехоҳад — калид сабт намешавад,
                # то фардо ҳамон сатр аз нав номзад бошад.
                return None
            sent_keys.add(key)
            return sent

        return run_batch(
            model=InstallmentScheduleItem,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=NOTIFY_DUE_SOON,
            select_related=("plan", "plan__customer", "plan__customer__preference"),
        )

    result = run_for_tenants(
        scope=InstallmentScheduleItem.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=NOTIFY_DUE_SOON,
    )
    if result.get("processed") or result.get("failed"):
        log.info("portal_installments_due_soon", extra={"event": NOTIFY_DUE_SOON, **result})
    return result


# =============================================================================
# Фиристодан
# =============================================================================
def _notify(*, company: Any, item: Any, event: str, payload: dict[str, Any]) -> int:
    """Сатри огоҳинома барои МУШТАРӢ + пахши realtime.

    Дафтари Phase 5 калиди идемпотентиро аз ``Notification.data`` мехонад,
    бинобар ин ``payload`` онро ошкоро мебарад — вале ба ``Notification`` он
    НА аз ``data``, балки аз аргументи ``dedupe_key``-и ``notify_customer``
    мерасад (ниг. эзоҳи поёнтар: ``scrub_payload`` калидро мепартояд).
    Маблағ дар ҳеҷ ҷои payload нест — ниг. ``events.py``.
    """
    customer = _customer_of(item)
    live_payload = {
        "customer_id": str(customer.pk),
        "plan_id": payload["plan_id"],
        "due_date": payload["due_date"],
        "installment_index": payload["installment_index"],
    }
    events.broadcast_portal(company.id, event, live_payload)
    # Webhook ПЕШ аз се дарвозаи муштарӣ меравад: он интегратсияи ШИРКАТ аст
    # ва набояд аз он вобаста бошад, ки муштарӣ ҳисоби портал дорад ё
    # огоҳиномаро хомӯш кардааст (ҳамон қарори ``broadcast_after_commit``).
    notifications.publish_webhook(company.id, event, live_payload)
    if customer.user_id is None or not customer.is_portal_active:
        return 0
    # *** ЧАРО ``notify_customer``, НА ``notify``-и хом ***
    #
    # Ин ягона ҷои портал буд, ки сатри огоҳиномаро ДАСТӢ менавишт. Натиҷа:
    # ёдоварии қист дар рӯйхати in-app пайдо мешуд ва ба почта ҲЕҶ ГОҲ
    # намерафт — маҳз он паёме, ки бештар аз ҳама ба почта лозим аст.
    #
    # ``notify_customer`` маҷмӯи қатъии қавитар аст: ҳамон сарлавҳа аз
    # ``EVENT_TITLES``, ҳамон ``body`` холӣ, ҳамон ``scrub_payload`` — плюс
    # қарори КАНАЛ ба КАНАЛ, ``hidden_in_app`` ва ``queue_delivery`` пас аз
    # commit. Дарвозаи марказии Phase 19 ``portal.*``-ро қасдан истисно
    # мекунад (танзимоти муштарӣ дар ``CustomerPreference`` аст, на дар
    # ``NotificationPreference``), бинобар ин ин ҷо роҳи ПОРТАЛ дуруст аст.
    #
    # 【ЧАРО ҲИСОБ АЗ ``customer_decisions``, НА ``customer_wants``】
    # ``customer_wants`` танҳо ``in_app``-ро мепурсид. Муштарие, ки in-app-ро
    # хомӯш ва почтаро фаъол кардааст, мактуб мегирад — вале ҳисобкунак ӯро
    # намешумурд ва логи ``processed`` камтар аз ҳақиқат медод.
    decisions = notifications.customer_decisions(customer, event)
    if not any(decision.allowed for decision in decisions):
        return 0
    # 【ЧАРО КАЛИД АРГУМЕНТИ ҶУДО АСТ, НА ТАНҲО САТРИ ``payload``】
    # ``notify_customer`` ``data``-ро аз ``events.scrub_payload`` мегузаронад ва
    # он рӯйхати САФЕД аст: ``dedup_key`` дар ``ALLOWED_PAYLOAD_KEYS`` нест ва
    # ХОМӮШОНА партофта мешавад. Пас аз он ``notification_ledger`` дар
    # ``Notification.data`` ҳеҷ калид намеёфт — яъне дафтари идемпотентӣ
    # МУРДА буд ва ҳамон ёддиҳонӣ дар як рӯз ҳар иҷро такрор мерафт.
    # ``dedupe_key=`` калидро ПАС аз филтр, бо имлои канонӣ, бармегардонад.
    notifications.notify_customer(
        customer=customer,
        event=event,
        data=payload,
        dedupe_key=str(payload.get("dedup_key") or ""),
    )
    return 1


__all__ = [
    "DUE_SOON_DAYS",
    "mark_overdue_installments",
    "notify_installments_due_soon",
]
