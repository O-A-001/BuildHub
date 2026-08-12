"""Огоҳиномаҳои платформаи SaaS (Phase 11.20).

Ҳамон қарордоди ``apps/portal/notifications.py`` ва ``apps/finance/notifications.py``:

* сатри УСТУВОРИ огоҳинома (корбари офлайн пагоҳ ҳам мебинад), на пахши
  якбораи realtime;
* ИДЕМПОТЕНТӢ бо ``data[dedupe_key]`` — retry-и Celery, ду worker ё дархости
  такрорӣ огоҳиномаи дуюм намесозанд;
* ҲАМА чиз дар ``transaction.on_commit`` — огоҳинома ФАКТи анҷомёфтаро эълон
  мекунад ва rollback-и баъдӣ набояд паёми фиристодашударо танҳо гузорад;
* ``body`` ҲАМЕША холист.

*** ЧАРО ``body`` ХОЛИСТ, ҲАТТО ДАР БИЛЛИНГ ***

Васваса калон аст: «маблағи 1200 TJS то 5-уми моҳ». Вале огоҳинома дар рӯйхати
push, дар email-и оянда ва дар экрани қулфи телефон пайдо мешавад — ва он
рақам маълумоти тиҷоратии ширкат аст. ``title`` матни СТАТИКИИ рӯйдод аст,
``data`` танҳо идентификатор ва рақами ҳисобнома дорад; маблағ аз REST-и
муҳофизатшуда (``billing.view``) гирифта мешавад.

*** ГИРАНДА КӢ АСТ ***

Ҳар рӯйдод иҷозати ХУДРО дорад (ниг. ``EVENT_PERMISSIONS``):

* ҳисобнома ва пардохт → ``billing.view`` (муҳосиб бояд бинад);
* ивази план, trial, боздоштан → ``subscription.view`` (қарори соҳиб);
* ҳудуди 80%/100% → ``usage.view`` (маҳз ҳамин иҷозат «чанд то мондааст»-ро
  мебинад).

Соҳиб (нақши системавии ``owner``) ҳамеша дар рӯйхат аст —
``permission_holder_ids`` инро кафолат медиҳад. Бе он ширкате, ки ҳанӯз ба
касе нақш надодааст, ҲЕҶ огоҳиномаи биллинг намегирифт — яъне маҳз ширкати
нав аз ҳама муҳимтарин паёмҳоро гум мекард.

*** ЧАРО ``permission_holder_ids`` АЗ ``procurement`` ГИРИФТА МЕШАВАД ***

Он ба домен вобаста нест (узвияти фаъол + дорандаи иҷозат) ва аз Phase 6 бо
тест мустаҳкам шудааст. §10 reuse-и ``apps/notifications``-ро ошкоро иҷозат
медиҳад; нусхабардории ин ду функсия маънои ду ҳақиқати дарвозаи tenant дошт.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable, Mapping
from typing import Any, Final

from django.db import transaction

log = logging.getLogger("buildhub.subscriptions")

#: Калиди идемпотентӣ дар ``Notification.data`` — ҳамон қарордоди Phase 5–10.
DEDUPE_FIELD: Final = "dedupe_key"

#: ``Notification.title`` дар база ``max_length=255``.
TITLE_MAX_LENGTH: Final = 255

# --- Кодҳои рӯйдод (фронт маҳз ҳамин сатрҳоро мешиносад) ---------------------
TRIAL_ENDING: Final = "saas.trial_ending"
TRIAL_EXPIRED: Final = "saas.trial_expired"
PAYMENT_DUE: Final = "saas.payment_due"
PAYMENT_FAILED: Final = "saas.payment_failed"
PLAN_CHANGED: Final = "saas.plan_changed"
LIMIT_80: Final = "saas.limit_80"
LIMIT_100: Final = "saas.limit_100"
COMPANY_SUSPENDED: Final = "saas.company_suspended"
COMPANY_REACTIVATED: Final = "saas.company_reactivated"
INVOICE_ISSUED: Final = "saas.invoice_issued"

SAAS_EVENTS: Final[tuple[str, ...]] = (
    TRIAL_ENDING,
    TRIAL_EXPIRED,
    PAYMENT_DUE,
    PAYMENT_FAILED,
    PLAN_CHANGED,
    LIMIT_80,
    LIMIT_100,
    COMPANY_SUSPENDED,
    COMPANY_REACTIVATED,
    INVOICE_ISSUED,
)

#: Сарлавҳаи КӮТОҲ ва СТАТИКӢ — ягона матне, ки берун меравад.
EVENT_TITLES: Final[Mapping[str, str]] = {
    TRIAL_ENDING: "Мӯҳлати санҷишӣ ба охир мерасад",
    TRIAL_EXPIRED: "Мӯҳлати санҷишӣ ба охир расид",
    PAYMENT_DUE: "Мӯҳлати пардохти обуна наздик аст",
    PAYMENT_FAILED: "Пардохти обуна анҷом наёфт",
    PLAN_CHANGED: "Плани обуна иваз шуд",
    LIMIT_80: "Ҳадди план ба 80% расид",
    LIMIT_100: "Ҳадди план пур шуд",
    COMPANY_SUSPENDED: "Дастрасии ширкат боздошта шуд",
    COMPANY_REACTIVATED: "Дастрасии ширкат барқарор шуд",
    INVOICE_ISSUED: "Ҳисобномаи нав бароварда шуд",
}

#: Иҷозате, ки гирандаро муайян мекунад — ниг. docstring-и модул.
EVENT_PERMISSIONS: Final[Mapping[str, str]] = {
    TRIAL_ENDING: "subscription.view",
    TRIAL_EXPIRED: "subscription.view",
    PAYMENT_DUE: "billing.view",
    PAYMENT_FAILED: "billing.view",
    PLAN_CHANGED: "subscription.view",
    LIMIT_80: "usage.view",
    LIMIT_100: "usage.view",
    COMPANY_SUSPENDED: "subscription.view",
    COMPANY_REACTIVATED: "subscription.view",
    INVOICE_ISSUED: "billing.view",
}


def recipients_for(company, event: str) -> list[Any]:
    """Корбарони ҳуқуқдори ин рӯйдод дар ҳамин ширкат."""
    from apps.procurement.notifications import permission_holder_ids, resolve_users

    code = EVENT_PERMISSIONS.get(event, "subscription.view")
    return resolve_users(company, permission_holder_ids(company.pk, code))


def notify_company(
    *,
    company,
    event: str,
    data: Mapping[str, Any] | None = None,
    dedupe_key: str = "",
    recipients: Iterable[Any] | None = None,
) -> None:
    """Огоҳиномаи in-app ба ҳуқуқдорони ширкат — пас аз commit, best-effort.

    ``dedupe_key`` ҳатмии амалӣ аст: ҳар даъваткунандаи ин апп онро медиҳад.
    Бе он ду иҷрои задача ду огоҳиномаи якхела месохтанд ва корбар аввал
    паёмҳоро хомӯш мекард, баъд ҳисобномаро гум мекард.

    Ҳар нокомии қабати огоҳинома фурӯ бурда мешавад: амали кории биллинг
    набояд аз он афтад.
    """
    if company is None or event not in EVENT_TITLES:
        return
    payload = {str(key): value for key, value in (data or {}).items()}
    payload["event"] = event
    if dedupe_key:
        payload[DEDUPE_FIELD] = dedupe_key
    title = EVENT_TITLES.get(event, event)[:TITLE_MAX_LENGTH]
    company_id = company.pk
    chosen = list(recipients) if recipients is not None else None

    def _send() -> None:
        from apps.notifications.models import Notification
        from apps.notifications.services import notify

        if (
            dedupe_key
            and Notification.all_objects.filter(
                company_id=company_id, type=event, data__dedupe_key=dedupe_key
            ).exists()
        ):
            return
        try:
            targets = chosen if chosen is not None else recipients_for(company, event)
            for recipient in targets:
                notify(
                    company=company,
                    recipient=recipient,
                    type=event,
                    title=title,
                    # ``body`` ҚАСДАН холист — ниг. docstring-и модул.
                    body="",
                    data=payload,
                )
        except Exception:  # pragma: no cover — қабати огоҳинома
            log.debug("saas_notify_failed", extra={"saas_event": event})

    transaction.on_commit(_send)


def notification_exists(*, company_id: Any, event: str, dedupe_key: str) -> bool:
    """Оё чунин огоҳинома аллакай навишта шудааст.

    ``all_objects`` қасдан: огоҳиномаи soft-delete шуда бояд боз ҳам такрорро
    бандад — «нест кардам» маънои «дубора фирист»-ро надорад.
    """
    from apps.notifications.models import Notification

    return Notification.all_objects.filter(
        company_id=company_id, type=event, data__dedupe_key=dedupe_key
    ).exists()


__all__ = [
    "COMPANY_REACTIVATED",
    "COMPANY_SUSPENDED",
    "DEDUPE_FIELD",
    "EVENT_PERMISSIONS",
    "EVENT_TITLES",
    "INVOICE_ISSUED",
    "LIMIT_80",
    "LIMIT_100",
    "PAYMENT_DUE",
    "PAYMENT_FAILED",
    "PLAN_CHANGED",
    "SAAS_EVENTS",
    "TRIAL_ENDING",
    "TRIAL_EXPIRED",
    "notification_exists",
    "notify_company",
    "recipients_for",
]
