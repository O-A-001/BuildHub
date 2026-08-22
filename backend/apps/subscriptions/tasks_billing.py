"""Корҳои даврии платформа: trial, ҳисобнома, қарз, истифода (Phase 11.31).

*** ЧАРО ЁРИДИҲАНДАҲО АЗ ``apps.construction.tasks_maintenance`` ***

Ҳастаи механикӣ (лаҳзаи корӣ, батчи tenant, қулфи сатрӣ бо ``skip_locked``,
маҳдуд кардани хатои як сатр) дар Phase 5 навишта ва бо тест мустаҳкам
шудааст; Phase 6/7/8/9 ҳамонро reuse карданд. Нусхабардорӣ маънои ду ҳақиқат
дошт — ва ислоҳи дарвозаи tenant дар як нусха мемонд.

*** ВАҚТИ МАҲАЛЛИИ ШИРКАТ — ХАТАРИ АСОСИИ ИН МАВҶ (§33) ***

Ҳамаи вазифаҳои ин ҷо ба саволи «имрӯз кадом рӯз аст?» такя мекунанд. Дар
Phase 5–9 ин савол як ҷавоб дошт: «имрӯзи сервер». Он ҷо ин дуруст буд —
маълумот ба ЛОИҲА тааллуқ дошт ва тақвими лоиҳа аллакай минтақаи худро дошт.

Ин ҷо ҳар сатр ба ШИРКАТ тааллуқ дорад ва ширкатҳо дар минтақаҳои гуногунанд.
``timezone.localdate()``-и хом trial-и ширкати ғарбиро ЯК РӮЗ ПЕШ аз мӯҳлат
мебаст (яъне муштарӣ пули пардохтаашро намегирифт) ва ба ширкати шарқӣ як
рӯзи ройгон медод. Бинобар ин ҳар «имрӯз» аз ``company_time.company_localdate``
мегузарад ва ``timezone.localdate()`` дар ин модул МАНЪ аст.

Қоидаи мӯҳлат ҳам аз ҳамин ҷо меояд ва ошкоро КАРИМОНА аст: trial танҳо он
вақт тамом мешавад, ки рӯзи МАҲАЛЛИИ ширкат аз рӯзи маҳаллии ``trial_ends_at``
ГУЗАШТА бошад. Яъне муштарӣ рӯзи охиринро ПУРРА мегирад. Роҳи дигар
(муқоисаи лаҳза бо лаҳза) мӯҳлатро дар нимаи рӯзи корӣ мебаст.

*** ИДЕМПОТЕНТӢ (§32) ***

Ҳар вазифа роҳи худро дорад, ва ҳеҷ кадоми онҳо ба «беҳтараш ду бор
нафиристем» такя намекунад:

* ``expire_trials``/``process_past_due`` — аз ХУДИ ҲОЛАТ: сатри ``expired``
  дигар номзад нест (матритсаи ``services_subscription``);
* ``generate_recurring_invoices`` — аз МАҲДУДИЯТИ БАЗА
  (``uq_billing_invoice_period``): иҷрои дуюм ``IntegrityError`` мегирад ва
  онро ҳамчун «аллакай ҳаст» мехонад. Санҷиши пешакии Python кофӣ набуд — ду
  worker-и ҳамзамон ҳарду онро мегузаронданд;
* ``notify_*``/ҳудуди 80–100% — аз ДАФТАРИ огоҳинома
  (``notifications.notification_exists`` бо ``dedupe_key``);
* ``capture_usage_snapshots`` — ``update_or_create`` аз рӯи (ширкат, сана).

*** ЛОГ БЕ PII ***

Танҳо идентификатор ва ҳисобкунак. На ном, на почта, на маблағ.
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any

from celery import shared_task
from django.db import IntegrityError, OperationalError, transaction
from django.utils import timezone

from apps.construction.tasks_maintenance import (
    company_of,
    resolve_moment,
    run_batch,
    run_for_tenants,
    tenant_ids,
)

from . import notifications as saas_notify
from . import services_billing, services_email, services_subscription, services_usage
from .company_time import company_localdate
from .limit_registry import LIMIT_CODES
from .models import Subscription
from .models_billing import BillingInvoice, InvoiceStatus

log = logging.getLogger("buildhub.subscriptions")

RETRYABLE_ERRORS = (OperationalError, ConnectionError, TimeoutError)

#: Чанд рӯз пеш аз хотимаи trial ёддиҳонӣ меравад — ДУ марҳила.
#:
#: 【ЧАРО ДУ, НА ЯК】Ҳафт рӯз вақт медиҳад, ки муштарӣ бо роҳбарият сӯҳбат
#: кунад; се рӯз ёддиҳонии охирин аст. Як ёддиҳонӣ ё хеле барвақт мешуд (ва
#: фаромӯш мегардид), ё хеле дер (ва вақт намемонд).
TRIAL_REMINDER_DAYS: tuple[int, ...] = (7, 3)

#: Чанд рӯз пеш аз мӯҳлати ҳисобнома ёддиҳонӣ меравад.
INVOICE_DUE_LEAD_DAYS = 5

#: Фоизҳое, ки огоҳиномаи ҳудуд мегиранд.
LIMIT_WARNING_PERCENT = 80

DEFAULT_TENANT_BATCH = 200
DEFAULT_ROW_BATCH = 200


def _empty() -> dict[str, int]:
    return {"scanned": 0, "processed": 0, "notified": 0, "skipped": 0, "failed": 0}


def _log(event: str, result: dict[str, int]) -> None:
    if result.get("processed") or result.get("failed"):
        log.info(event, extra={"event": event, **result})


def _company_scope(queryset, limit: int) -> list[Any]:
    return tenant_ids(queryset, limit=limit)


# =============================================================================
# 1. Хотимаи trial
# =============================================================================
@shared_task(
    bind=True,
    name="apps.subscriptions.tasks.expire_trials",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def expire_trials(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Trial-ҳои мӯҳлатгузаштаро ба ``expired`` мебарорад.

    Филтри SQL ҚАСДАН фарох аст (``trial_ends_at <= now + 1 рӯз``): рӯзи
    маҳаллии ширкат метавонад то 26 соат аз рӯзи сервер фарқ кунад ва филтри
    танг ширкатҳои шарқиро аз батч мебаровард. Қарори ҲАҚИҚӢ дар ``handle``
    бо ``company_localdate`` қабул мешавад — ниг. docstring-и модул.
    """
    moment = resolve_moment(now)
    size = int(batch_size or DEFAULT_ROW_BATCH)
    criteria: dict[str, Any] = {
        "status": Subscription.Status.TRIAL,
        "trial_ends_at__isnull": False,
        "trial_ends_at__lte": moment + dt.timedelta(days=1),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        today = company_localdate(company, moment)
        row_ids = list(
            Subscription.objects.filter(company_id=company_id, **criteria)
            .order_by("trial_ends_at", "pk")
            .values_list("pk", flat=True)[:size]
        )

        def handle(subscription: Subscription) -> int | None:
            # Каримона: рӯзи ОХИРИН пурра ба муштарӣ тааллуқ дорад.
            if today <= company_localdate(company, subscription.trial_ends_at):
                return None
            services_subscription.expire(subscription, reason="trial_over")
            return 0

        return run_batch(
            model=Subscription,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event="saas.trial_expired",
            select_related=("company", "plan"),
        )

    result = run_for_tenants(
        scope=Subscription.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event="saas.trial_expired",
    )
    _log("saas_trials_expired", result)
    return result


# =============================================================================
# 1b. Иҷрои ВОҚЕИИ бекоркунии «дар охири давра»
# =============================================================================
@shared_task(
    bind=True,
    name="apps.subscriptions.tasks.expire_subscriptions",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def expire_subscriptions(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Обунаҳои ``cancel_at_period_end``-ро пас аз хотимаи давра хотима медиҳад.

    *** ЧАРО ИН ВАЗИФА УМУМАН ЛОЗИМ ШУД ***

    ``cancel(at_period_end=True)`` роҳи ПЕШФАРЗи бекоркунист ва то ин мавҷ он
    дар тамоми система ҲЕҶ ИҶРОКУНАНДА надошт. Парчам гузошта мешуд ва баъд
    ҳеҷ сатри код онро НАМЕХОНД, то обунаро хотима диҳад: ``is_active`` онро
    умуман намебинад, ҳеҷ як аз 7 вазифаи SaaS-и ``CELERY_BEAT_SCHEDULE`` ба
    он нигоҳ намекард, ва ягона ҷои истифодаи он — филтри
    ``generate_recurring_invoices`` — маҳз барои ХОРИҶ кардани чунин обуна буд.
    Натиҷа ҳалқаи худтақвиятдиҳанда: ҳисобнома бароварда намешуд → ҳисобномаи
    мӯҳлатгузашта пайдо намешуд → ``process_past_due`` ҳеҷ гоҳ зина
    намегузошт. Обунаи бо давраи 65 рӯз дар ГУЗАШТА дар stack-и зинда ҳамоно
    ``active`` бо ҳамаи 14 entitlement-и кушода мемонд.

    *** ЧАРО ДУ МУДОФИА, ВА ЧАРО ҲАРДУ ЛОЗИМАНД ***

    Мудофиаи АВВАЛ ``ends_at``-и худи ``cancel`` аст: он ДАСТРАСИРО дар лаҳзаи
    дақиқи хотимаи давра мебандад, бе ҳеҷ вазифаи фонӣ. Мудофиаи ДУЮМ ҳамин
    вазифа аст: он ``status``-ро ба ҳақиқат меорад, то ҳисоботи churn/MRR
    обунаи мурдаро ҳамчун зинда нашуморад ва то сатрҳои ПЕШ аз ин ислоҳ
    бекоршуда (онҳо ``ends_at`` надоранд) низ пӯшида шаванд. Якум бе дуюм
    ҳисоботро дурӯғ мемонад; дуюм бе якум то иҷрои навбатии beat як тирезаи
    дастрасии ноҳақ мекушояд.

    *** ЧАРО ФИЛТР ФАРОХ АСТ ВА ҚАРОР ДАР ``handle`` ***

    Ҳамон қоидаи ``expire_trials`` (§33): рӯзи маҳаллии ширкат то 26 соат аз
    рӯзи сервер фарқ мекунад, бинобар ин SQL фарох мегирад ва қарори ҳақиқӣ бо
    ``company_localdate`` қабул мешавад — муштарӣ рӯзи ОХИРИНи давраи
    пардохтаашро ПУРРА мегирад.

    ``status__in`` танҳо ``LIVE_STATUSES``: ``past_due``/``grace_period``-и
    қарздор кори занҷири ``process_past_due`` аст ва ду вазифа набояд як сатрро
    ба ду самт кашанд. Идемпотентӣ аз ХУДИ ҳолат меояд — сатри ``expired``
    дигар номзад нест.
    """
    moment = resolve_moment(now)
    size = int(batch_size or DEFAULT_ROW_BATCH)
    criteria: dict[str, Any] = {
        "cancel_at_period_end": True,
        "status__in": tuple(Subscription.LIVE_STATUSES),
        "current_period_end__isnull": False,
        "current_period_end__lte": moment + dt.timedelta(days=1),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        today = company_localdate(company, moment)
        row_ids = list(
            Subscription.objects.filter(company_id=company_id, **criteria)
            .order_by("current_period_end", "pk")
            .values_list("pk", flat=True)[:size]
        )

        def handle(subscription: Subscription) -> int | None:
            # Каримона: рӯзи ОХИРИН пурра ба муштарӣ тааллуқ дорад.
            if today <= company_localdate(company, subscription.current_period_end):
                return None
            services_subscription.expire(subscription, reason="cancel_at_period_end")
            return 0

        return run_batch(
            model=Subscription,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event="saas.subscription_expired",
            select_related=("company", "plan"),
        )

    result = run_for_tenants(
        scope=Subscription.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event="saas.subscription_expired",
    )
    _log("saas_subscriptions_expired", result)
    return result


@shared_task(
    bind=True,
    name="apps.subscriptions.tasks.notify_trials_ending",
    queue="notifications",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_trials_ending(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Ёддиҳонии 7 ва 3 рӯз пеш аз хотимаи trial.

    Калид ``<event>:<subscription_id>:<рӯзи боқимонда>`` аст — маҳз ду
    ёддиҳонӣ меравад ва ҳеҷ кадоми онҳо такрор намешавад. Калиди бе рақами
    рӯз ёддиҳонии дуюмро мебаст; калиди бо САНА бошад ҳар рӯз як паём медод.
    """
    moment = resolve_moment(now)
    size = int(batch_size or DEFAULT_ROW_BATCH)
    horizon = max(TRIAL_REMINDER_DAYS)
    criteria: dict[str, Any] = {
        "status": Subscription.Status.TRIAL,
        "trial_ends_at__isnull": False,
        "trial_ends_at__lte": moment + dt.timedelta(days=horizon + 1),
        "trial_ends_at__gte": moment - dt.timedelta(days=1),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        today = company_localdate(company, moment)
        row_ids = list(
            Subscription.objects.filter(company_id=company_id, **criteria)
            .order_by("trial_ends_at", "pk")
            .values_list("pk", flat=True)[:size]
        )

        def handle(subscription: Subscription) -> int | None:
            days_left = (company_localdate(company, subscription.trial_ends_at) - today).days
            if days_left not in TRIAL_REMINDER_DAYS:
                return None
            key = f"{saas_notify.TRIAL_ENDING}:{subscription.pk}:{days_left}"
            if saas_notify.notification_exists(
                company_id=company_id, event=saas_notify.TRIAL_ENDING, dedupe_key=key
            ):
                return None
            saas_notify.notify_company(
                company=company,
                event=saas_notify.TRIAL_ENDING,
                data={"subscription_id": str(subscription.pk), "days_left": days_left},
                dedupe_key=key,
            )
            profile = services_billing.get_profile(company)
            if profile and profile.billing_email:
                # Забон аз ҳамон суроға ҳисоб мешавад, ки мактуб ба он меравад —
                # ниг. ``services_billing.billing_locale``. Бе ин аргумент
                # ``render_email`` ба ``tg`` мефаромад ва тарҷумаҳои қолаб коди
                # мурда мемонданд.
                services_email.send_email_after_commit(
                    template_code=services_email.EmailTemplate.TRIAL_ENDING,
                    to=profile.billing_email,
                    context={"company_name": company.name, "days_left": days_left},
                    locale=services_billing.billing_locale(company, profile.billing_email),
                )
            return 1

        return run_batch(
            model=Subscription,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=saas_notify.TRIAL_ENDING,
            select_related=("company",),
        )

    result = run_for_tenants(
        scope=Subscription.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=saas_notify.TRIAL_ENDING,
    )
    _log("saas_trials_ending", result)
    return result


# =============================================================================
# 2. Ҳисобномаи даврӣ
# =============================================================================
@shared_task(
    bind=True,
    name="apps.subscriptions.tasks.generate_recurring_invoices",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def generate_recurring_invoices(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Барои давраи нави ҳар обунаи фаъол ҳисобнома мебарорад.

    Идемпотентӣ дар САТҲИ БАЗА аст: ``uq_billing_invoice_period`` калиди
    ``(company, subscription, period_start)``-ро ягона мекунад. Иҷрои дуюм
    ``IntegrityError`` мегирад ва онро ҳамчун «аллакай ҳаст» мехонад. Санҷиши
    пешакии ``exists()`` кофӣ НАБУД: ду worker-и ҳамзамон ҳарду онро
    мегузаронданд ва муштарӣ ду ҳисобнома мегирифт.

    ``cancel_at_period_end`` дар филтр НЕСТ: обунае, ки муштарӣ бекор
    кардааст, ҳисобномаи нав намегирад — вагарна мо аз ӯ барои давраи
    нахостааш пул металабидем.
    """
    moment = resolve_moment(now)
    size = int(batch_size or DEFAULT_ROW_BATCH)
    criteria: dict[str, Any] = {
        "status__in": (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE),
        "cancel_at_period_end": False,
        "plan__isnull": False,
        "current_period_end__isnull": False,
        "current_period_end__lte": moment + dt.timedelta(days=1),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        today = company_localdate(company, moment)
        row_ids = list(
            Subscription.objects.filter(company_id=company_id, **criteria)
            .order_by("current_period_end", "pk")
            .values_list("pk", flat=True)[:size]
        )

        def handle(subscription: Subscription) -> int | None:
            if today < company_localdate(company, subscription.current_period_end):
                return None
            plan = subscription.plan
            if plan is None:  # pragma: no cover — филтр инро мебандад
                return None
            period_start = subscription.current_period_end
            period_end = services_subscription._period_end(plan, period_start)
            price = (
                plan.annual_price if str(plan.billing_period) == "annual" else plan.monthly_price
            )
            try:
                with transaction.atomic():
                    services_billing.create_invoice(
                        company,
                        subscription=subscription,
                        plan_code=plan.code,
                        period_start=period_start,
                        period_end=period_end,
                        lines=[
                            {
                                "description": f"{plan.name} ({plan.billing_period})",
                                "quantity": "1",
                                "unit_price": price,
                                "amount": price,
                            }
                        ],
                        currency=plan.currency or "TJS",
                    )
            except IntegrityError:
                # ТАКРОР — ҳисобномаи ҳамин давра аллакай ҳаст.
                return None
            # Давра фақат ПАС аз сохтани ҳисобнома пеш меравад: агар тартиб
            # баръакс мешуд, нокомии сохтан давраро мебурд ва ҳисобнома ҲЕҶ
            # ГОҲ бароварда намешуд.
            subscription.current_period_start = period_start
            subscription.current_period_end = period_end
            subscription.bump_version()
            subscription.save(
                update_fields=[
                    "current_period_start",
                    "current_period_end",
                    "row_version",
                    "updated_at",
                ]
            )
            return 1

        return run_batch(
            model=Subscription,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=saas_notify.INVOICE_ISSUED,
            select_related=("company", "plan"),
        )

    result = run_for_tenants(
        scope=Subscription.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=saas_notify.INVOICE_ISSUED,
    )
    _log("saas_recurring_invoices", result)
    return result


@shared_task(
    bind=True,
    name="apps.subscriptions.tasks.notify_invoices_due",
    queue="notifications",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def notify_invoices_due(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Ёддиҳонии мӯҳлати ҳисобномаи кушода (``INVOICE_DUE_LEAD_DAYS`` рӯз пеш).

    Калид ``<event>:<invoice_id>`` — ЯК ёддиҳонӣ ба ҳар ҳисобнома. Такрори
    ҳаррӯза танҳо садо мебуд; ҳисобномаи мӯҳлатгузашта сигнали ХУДРО дорад
    (``process_past_due``).
    """
    moment = resolve_moment(now)
    size = int(batch_size or DEFAULT_ROW_BATCH)
    criteria: dict[str, Any] = {
        "status": InvoiceStatus.OPEN,
        "due_date__isnull": False,
        "due_date__lte": timezone.localdate(moment) + dt.timedelta(days=INVOICE_DUE_LEAD_DAYS + 1),
    }

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        today = company_localdate(company, moment)
        row_ids = list(
            BillingInvoice.objects.filter(company_id=company_id, **criteria)
            .order_by("due_date", "pk")
            .values_list("pk", flat=True)[:size]
        )

        def handle(invoice: BillingInvoice) -> int | None:
            if invoice.due_date is None:  # pragma: no cover — филтр инро мебандад
                return None
            days_left = (invoice.due_date - today).days
            if days_left < 0 or days_left > INVOICE_DUE_LEAD_DAYS:
                return None
            key = f"{saas_notify.PAYMENT_DUE}:{invoice.pk}"
            if saas_notify.notification_exists(
                company_id=company_id, event=saas_notify.PAYMENT_DUE, dedupe_key=key
            ):
                return None
            saas_notify.notify_company(
                company=company,
                event=saas_notify.PAYMENT_DUE,
                data={
                    "invoice_id": str(invoice.pk),
                    "number": invoice.number,
                    "days_left": days_left,
                },
                dedupe_key=key,
            )
            return 1

        return run_batch(
            model=BillingInvoice,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event=saas_notify.PAYMENT_DUE,
            select_related=("company",),
        )

    result = run_for_tenants(
        scope=BillingInvoice.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event=saas_notify.PAYMENT_DUE,
    )
    _log("saas_invoices_due", result)
    return result


# =============================================================================
# 3. Қарз: past_due → grace → suspended
# =============================================================================
@shared_task(
    bind=True,
    name="apps.subscriptions.tasks.process_past_due",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def process_past_due(
    self,
    *,
    now: dt.datetime | str | None = None,
    batch_size: int | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Занҷири қарзро ЯК зина пеш мебарад — ҳеҷ гоҳ ду зинаро якбора.

    Зинаҳо: ҳисобномаи мӯҳлатгузашта → обунаи ``past_due`` → ``grace_period``
    (бо ``grace_until``) → ``suspended`` пас аз гузаштани ``grace_until``.

    *** ЧАРО ЯК ЗИНА ДАР ЯК ИҶРО ***

    Агар вазифа занҷирро то охир мебурд, як ҳисобномаи фаромӯшшуда дар ҳамон
    иҷро ширкатро хомӯш мекард — бе ҳеҷ огоҳинома ва бе ҳеҷ имкони ислоҳ.
    Зина ба зина рафтан ба муштарӣ вақт медиҳад ва ҳар зина огоҳиномаи худро
    дорад.

    Идемпотентӣ аз ХУДИ ҲОЛАТ меояд: сатри аллакай ``grace_period`` дигар
    номзади ``past_due`` нест (матритсаи ``services_subscription``).
    """
    moment = resolve_moment(now)
    size = int(batch_size or DEFAULT_ROW_BATCH)
    live = (
        Subscription.Status.ACTIVE,
        Subscription.Status.TRIAL,
        Subscription.Status.PAST_DUE,
        Subscription.Status.GRACE_PERIOD,
    )
    criteria: dict[str, Any] = {"status__in": live}

    def process(company_id: Any) -> dict[str, int]:
        company = company_of(company_id)
        if company is None:
            return _empty()
        today = company_localdate(company, moment)
        overdue_invoice_ids = set(
            BillingInvoice.objects.filter(
                company_id=company_id,
                status__in=(InvoiceStatus.OPEN, InvoiceStatus.PAST_DUE),
                due_date__lt=today,
            ).values_list("pk", flat=True)
        )
        # Тамғаи ҳисобнома — ҳамеша, ҳатто агар обуна ҳанӯз зина нагирад:
        # ҳолати ҳуҷҷат ба ҳолати обуна вобаста нест.
        for invoice in BillingInvoice.objects.filter(
            pk__in=overdue_invoice_ids, status=InvoiceStatus.OPEN
        ):
            services_billing.mark_invoice_past_due(invoice)

        row_ids = list(
            Subscription.objects.filter(company_id=company_id, **criteria)
            .order_by("pk")
            .values_list("pk", flat=True)[:size]
        )

        def handle(subscription: Subscription) -> int | None:
            if subscription.status == Subscription.Status.GRACE_PERIOD:
                if subscription.grace_until and subscription.grace_until <= moment:
                    services_subscription.suspend(subscription, reason="grace_over")
                    return 1
                return None
            if not overdue_invoice_ids:
                return None
            if subscription.status == Subscription.Status.PAST_DUE:
                services_subscription.start_grace(subscription)
                return 1
            services_subscription.mark_past_due(subscription)
            return 1

        return run_batch(
            model=Subscription,
            company_id=company_id,
            criteria=criteria,
            row_ids=row_ids,
            handle=handle,
            event="saas.past_due",
            select_related=("company", "plan"),
        )

    result = run_for_tenants(
        scope=Subscription.objects.filter(**criteria),
        tenant_limit=int(tenant_limit or DEFAULT_TENANT_BATCH),
        process=process,
        event="saas.past_due",
    )
    _log("saas_past_due", result)
    return result


# =============================================================================
# 4. Истифода
# =============================================================================
@shared_task(
    bind=True,
    name="apps.subscriptions.tasks.capture_usage_snapshots",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def capture_usage_snapshots(
    self,
    *,
    now: dt.datetime | str | None = None,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Сурати рӯзонаи истифода + огоҳиномаи ҳудуди 80% ва 100%.

    Сана бо ``company_localdate`` гирифта мешавад: ду ширкат дар минтақаҳои
    гуногун набояд суратҳои худро ба ҳамон «рӯзи сервер» бинависанд — вагарна
    графики истифодаи ширкати ғарбӣ як рӯз ҷойивазшуда менамуд.

    Огоҳиномаи ҳудуд калиди ``<event>:<metric>:<сана>`` дорад: як паём дар як
    рӯз ба ҳар метрика. Калиди бе сана танҳо ЯК бор дар тамоми умри ширкат
    паём медод (ва ҳолати такроран пуршуда гум мешуд); калиди бе метрика
    ҳамаи метрикаҳоро ба як паём мепечонд.
    """
    moment = resolve_moment(now)
    stats = _empty()
    company_ids = _company_scope(
        Subscription.objects.all(), int(tenant_limit or DEFAULT_TENANT_BATCH)
    )
    for company_id in company_ids:
        company = company_of(company_id)
        if company is None:
            continue
        stats["scanned"] += 1
        try:
            today = company_localdate(company, moment)
            metrics = services_usage.capture_usage_snapshot(company, as_of=today).metrics
            stats["processed"] += 1
            stats["notified"] += _notify_limit_thresholds(company, metrics, today)
        except Exception:
            stats["failed"] += 1
            log.warning(
                "saas_usage_snapshot_failed",
                extra={"company_id": str(company_id)},
                exc_info=True,
            )
    _log("saas_usage_snapshots", stats)
    return stats


def _notify_limit_thresholds(company, metrics: dict[str, int], day: dt.date) -> int:
    """Огоҳиномаи 80% ва 100% — ҳар кадом ЯК бор дар як рӯз.

    ``limit is None`` (бемаҳдудият) ва ``limit == 0`` (тамоман манъ) ҳарду аз
    ҳисоб мебароянд: дар ҳолати аввал фоиз маъно надорад, дар дуюм ҳар сатри
    нав 100% мешуд ва паём ҳар рӯз мерафт.
    """
    from . import services_entitlements as gate

    sent = 0
    for metric in LIMIT_CODES:
        limit = gate.get_limit(company, metric)
        if not limit:
            continue
        current = int(metrics.get(metric, 0))
        percent = (current * 100) // limit
        if percent >= 100:
            event = saas_notify.LIMIT_100
        elif percent >= LIMIT_WARNING_PERCENT:
            event = saas_notify.LIMIT_80
        else:
            continue
        key = f"{event}:{metric}:{day.isoformat()}"
        if saas_notify.notification_exists(company_id=company.pk, event=event, dedupe_key=key):
            continue
        saas_notify.notify_company(
            company=company,
            event=event,
            data={"resource": metric, "current": current, "limit": limit, "percent": percent},
            dedupe_key=key,
        )
        sent += 1
    return sent


@shared_task(
    bind=True,
    name="apps.subscriptions.tasks.reconcile_storage_usage",
    queue="maintenance",
    autoretry_for=RETRYABLE_ERRORS,
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=3,
    acks_late=True,
)
def reconcile_storage_usage(
    self,
    *,
    tenant_limit: int | None = None,
) -> dict[str, int]:
    """Counter-и ``storage_bytes``-ро аз ҲАҚИҚАТ (ҷадвали файлҳо) нав мекунад.

    *** ЧАРО МАҲЗ ИН МЕТРИКА ҶАДВАЛИ ХУДРО ДОРАД ***

    Ҳаҷми файл ягона метрикаест, ки берун аз сервисҳои мо низ тағйир мекунад:
    файли ``quarantined``, боркунии нотамом, тозакунии анбор. ``require_capacity``
    ҳамеша resolver-ро иҷро мекунад ва ба counter такя намекунад (ниг.
    ``limit_registry``), вале dashboard маҳз counter-ро нишон медиҳад — ва
    рақами кӯҳна дар он ҷо ба шикояти муштарӣ табдил меёфт.
    """
    stats = _empty()
    from .limit_registry import Limit

    for company_id in _company_scope(
        Subscription.objects.all(), int(tenant_limit or DEFAULT_TENANT_BATCH)
    ):
        company = company_of(company_id)
        if company is None:
            continue
        stats["scanned"] += 1
        try:
            services_usage.recompute_usage(company, metrics=[Limit.STORAGE_BYTES])
            stats["processed"] += 1
        except Exception:
            stats["failed"] += 1
            log.warning(
                "saas_storage_reconcile_failed",
                extra={"company_id": str(company_id)},
                exc_info=True,
            )
    _log("saas_storage_reconcile", stats)
    return stats


__all__ = [
    "capture_usage_snapshots",
    "expire_trials",
    "generate_recurring_invoices",
    "notify_invoices_due",
    "notify_trials_ending",
    "process_past_due",
    "reconcile_storage_usage",
]
