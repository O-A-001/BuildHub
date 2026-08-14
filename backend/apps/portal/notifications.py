"""Огоҳиномаҳои in-app барои МУШТАРӢ (Phase 9.3–9.5).

``events.py`` пахши якбораи realtime аст — корбари офлайн онро ГУМ мекунад.
Ин ҷо сатри УСТУВОР сохта мешавад, то муштарӣ пагоҳ ҳам бинад.

*** ФАРҚ АЗ ``apps/finance/notifications.py`` ***

Он ҷо гиранда КОРМАНД аст ва аз рӯи иҷозати RBAC интихоб мешавад
(``permission_holder_ids``). Ин ҷо гиранда худи МУШТАРӢ аст ва ӯ ҳеҷ иҷозат
надорад — интихоб аз рӯи ЭГАДОРӢ мегузарад: ``customer.user``. Аз ин рӯ
``resolve_users``-и Phase 6 ин ҷо мувофиқ намеояд ва такрор ҳам намешавад.

*** СЕ ДАРВОЗА ПЕШ АЗ ФИРИСТОДАН ***

1. муштарӣ ҳисоби корбар дорад (``user_id``) — то фаъолсозӣ ҳеҷ гиранда нест;
2. портали ӯ ФАЪОЛ аст — ба ҳисоби басташуда огоҳинома фиристодан маънои
   ошкор кардани ҳаракати ҳуҷҷат ба шахсест, ки дастрасиаш гирифта шудааст;
3. ``CustomerPreference``: канали in-app хомӯш нест ва навъи рӯйдод ба
   рӯйхати ӯ мувофиқ аст (рӯйхати ХОЛӢ = ҲАМА рӯйдодҳо — ниг. модели он).

*** ЧАРО ``body`` ҲАМЕША ХОЛИСТ ***

Матни озод (сабаби рад, шарҳи корманд) метавонад ёддошти дохилиро дар бар
гирад. ``title`` матни СТАТИКИИ рӯйдод аст ва ``data`` танҳо идентификатор
дорад — тафсилот аз REST-и муҳофизатшуда гирифта мешавад, ки эгадориро
месанҷад.

*** ЧАРО ``transaction.on_commit`` ***

Огоҳинома ФАКТи анҷомёфтаро эълон мекунад. Дар дохили транзаксия фиристодан
маънои онро дошт, ки rollback-и баъдӣ сатри огоҳиномаро бекор мекард — вале
пахши WebSocket аллакай рафта буд ва барнамегашт (дарси Phase 7).
"""

from __future__ import annotations

import logging
from collections.abc import Mapping
from typing import Any, Final

from django.db import transaction

from . import events

log = logging.getLogger("buildhub.portal")

#: ``Notification.title`` дар база ``max_length=255`` аст.
TITLE_MAX_LENGTH: Final = 255

#: Калиди идемпотентӣ дар ``Notification.data`` — ҳамон қарордоди Phase 5–8.
DEDUPE_FIELD: Final = "dedupe_key"

#: Сарлавҳаи КӮТОҲ ва СТАТИКИИ ҳар рӯйдод. Ягона матне, ки ба муштарӣ
#: меравад — ҳеҷ маблағ, ҳеҷ ном, ҳеҷ сабаби дохилӣ.
EVENT_TITLES: Final[Mapping[str, str]] = {
    events.CONTRACT_AVAILABLE: "Шартнома дастрас шуд",
    events.DOCUMENT_AVAILABLE: "Ҳуҷҷати нав дастрас шуд",
    events.INSTALLMENT_DUE_SOON: "Муҳлати қист наздик аст",
    events.INSTALLMENT_OVERDUE: "Муҳлати қист гузашт",
    events.PAYMENT_CONFIRMED: "Пардохт тасдиқ шуд",
    events.PAYMENT_REJECTED: "Пардохт рад шуд",
    # --- 9.6–9.7 -------------------------------------------------------------
    # Сарлавҳа матни СТАТИКӢ мемонад: на фоиз, на номи лоиҳа, на мавзӯи
    # дархост. Ҳатто мавзӯи дархостро худи муштарӣ навиштааст, вале сарлавҳаи
    # огоҳинома дар рӯйхати push ва email-и оянда пайдо мешавад ва матни
    # худсарро он ҷо бурдан лозим нест.
    events.PROGRESS_UPDATED: "Пешрафти сохтмон нав шуд",
    events.REQUEST_REPLIED: "Ба дархости шумо ҷавоб омад",
    events.REQUEST_RESOLVED: "Дархости шумо ҳал шуд",
    # --- 9.8 -----------------------------------------------------------------
    # Ҳамон қоида: на сана, на суроға, на номи корманд. «Кай ва куҷо» дар
    # ҳуҷҷати худи вохӯрӣ аст ва аз REST-и муҳофизатшуда гирифта мешавад.
    events.HANDOVER_READY: "Объект ба супоридан омода шуд",
    events.HANDOVER_SCHEDULED: "Санаи супоридани объект таъин шуд",
    events.WARRANTY_UPDATED: "Ҳолати даъвои кафолатӣ нав шуд",
}


def customer_wants(customer, event: str) -> bool:
    """Оё муштарӣ ин навъи огоҳиномаро дар канали in-app мехоҳад."""
    preference = getattr(customer, "preference", None)
    if preference is None:
        # Сатри танзимот ҳанӯз сохта нашудааст — пешфарзи модел «ҲАМА».
        return True
    if not preference.channel_in_app:
        return False
    selected = preference.event_types or []
    return not selected or event in selected


def notify_customer(
    *,
    customer,
    event: str,
    data: Mapping[str, Any] | None = None,
    dedupe_key: str = "",
) -> None:
    """Огоҳиномаи in-app ба худи муштарӣ — пас аз commit, best-effort.

    Се дарвозаи docstring-и модул ин ҷо татбиқ мешаванд. Ҳар нокомии қабати
    огоҳинома фурӯ бурда мешавад: амали кории корманд набояд аз он афтад.
    """
    if customer is None or customer.user_id is None:
        return
    if not customer.is_portal_active:
        return
    if not customer_wants(customer, event):
        return

    payload = dict(events.scrub_payload(data))
    payload["event"] = event
    if dedupe_key:
        payload[DEDUPE_FIELD] = dedupe_key
    title = EVENT_TITLES.get(event, event)[:TITLE_MAX_LENGTH]

    def _send() -> None:
        from apps.notifications.models import Notification
        from apps.notifications.services import notify

        if (
            dedupe_key
            and Notification.all_objects.filter(
                company_id=customer.company_id,
                recipient_id=customer.user_id,
                type=event,
                data__dedupe_key=dedupe_key,
            ).exists()
        ):
            return
        try:
            notify(
                company=customer.company,
                recipient=customer.user,
                type=event,
                title=title,
                # ``body`` ҚАСДАН холист — ниг. docstring-и модул.
                body="",
                data=payload,
            )
        except Exception:  # pragma: no cover — қабати огоҳинома
            log.debug("portal_notify_failed", extra={"portal_event": event})

    transaction.on_commit(_send)


def broadcast_after_commit(company_id: Any, event: str, payload: Mapping[str, Any]) -> None:
    """``broadcast_portal`` + webhook-и берунӣ, ҳарду пас аз commit.

    *** ЧАРО МАҲЗ ИН ҶО, НА ДАР ``notify_customer`` ***

    ``notify_customer`` се дарвозаи МУШТАРӢ дорад (ҳисоби корбар, портали
    фаъол, танзимоти шахсӣ). Webhook бошад интегратсияи ШИРКАТ аст: он набояд
    аз он вобаста бошад, ки муштарӣ ҳисоб дорад ё огоҳиномаро хомӯш кардааст.
    ``broadcast_after_commit`` бошад аз ҲАР ҷои эълони портал даъват мешавад ва
    ҳеҷ дарвозаи шахсӣ надорад — ҳамин сабаби интихоб.
    """
    transaction.on_commit(lambda: events.broadcast_portal(company_id, event, payload))
    publish_webhook(company_id, event, payload)


def publish_webhook(company_id: Any, event: str, payload: Mapping[str, Any]) -> None:
    """Рӯйдоди порталро ба муҳаррики webhook мефиристад — ҳамеша пас аз commit.

    Ин ҷо ВАРИАНТИ ``after_commit`` гирифта мешавад (баръакси доменҳои дигар):
    ``broadcast_after_commit`` маҳз ДАРУНИ транзаксияи сервис даъват мешавад,
    на аз ``on_commit``.

    Калиди идемпотентӣ аз худи payload сохта мешавад: ин ҷо объекти ягона нест
    (payload метавонед ҳуҷҷат, қист ё дархост бошад), вале payload-и портал
    ҳамеша ``*_id`` ва ``status``-ро дар бар мегирад — яъне гузариши воқеӣ
    ҳамеша калиди наверо медиҳад.
    """
    try:
        from apps.integrations.hooks import publish_domain_event_after_commit

        publish_domain_event_after_commit(company_id, event, payload)
    except Exception:
        log.warning("portal_webhook_failed", extra={"portal_event": event})


__all__ = [
    "DEDUPE_FIELD",
    "EVENT_TITLES",
    "TITLE_MAX_LENGTH",
    "broadcast_after_commit",
    "customer_wants",
    "notify_customer",
    "publish_webhook",
]
