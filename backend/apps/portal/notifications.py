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
3. ``CustomerPreference``: канали дархостшуда хомӯш нест ва навъи рӯйдод ба
   рӯйхати ӯ мувофиқ аст (рӯйхати ХОЛӢ = ҲАМА рӯйдодҳо — ниг. модели он).

*** ДАРВОЗА АКНУН ЯГОНА АСТ (Phase 14, W0-A) ***

То Phase 14 ``customer_wants`` ТАНҲО ``channel_in_app``-ро месанҷид.
``channel_email`` ва ``channel_sms`` дар модел буданд, дар API-и портал
навишта мешуданд ва дар UI чекбокс доштанд — вале ҳеҷ ҷои код онҳоро
намехонд. Яъне муштарӣ email-ро хомӯш мекард ва система ҳатто намедонист.

Акнун қарор аз ``apps.notifications.services_gate`` мегузарад — ҳамон модуле,
ки барои КОРМАНД кор мекунад. Ду мантиқи ҷудо (як барои корманд, як барои
муштарӣ) маънои онро дошт, ки ҳар қоидаи нав (соатҳои хомӯшӣ, категорияи
ҳатмӣ) бояд ду бор навишта шавад — ва дар амал ҳамеша яктояш фаромӯш мешуд.

**ВАЪДАИ ҲАНӮЗ ИҶРОНАШУДА.** Ин ислоҳ танҳо ДАРВОЗАро дуруст мекунад. Канали
email ба муштарӣ ҳанӯз УМУМАН васл нашудааст (``notify_customer`` танҳо сатри
in-app месозад), бинобар ин чекбокси ``channel_email`` дар UI то васли воқеии
канал (мавҷи 1) ҳамоно ваъдаи иҷронашуда мемонад. Фарқи муҳим: ҳоло вай
ваъдаи иҷронашудаи САБТШУДА аст, на дурӯғи хомӯш — рӯзи васл шудани канал
дарвоза аллакай кор мекунад ва ҳеҷ кас онро аз нав навиштан лозим намеояд.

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

from apps.notifications.services import DEDUPE_FIELD, dedupe_exists
from apps.notifications.services_gate import (
    Channel,
    ChannelPreference,
    NotificationCategory,
    decide_channels,
    is_allowed,
)

from . import events
from .models_customer import CustomerPreference

log = logging.getLogger("buildhub.portal")

#: ``Notification.title`` дар база ``max_length=255`` аст.
TITLE_MAX_LENGTH: Final = 255

#: Калиди идемпотентӣ дар ``Notification.data``.
#:
#: Ин ҷо ҚИМАТ такрор навишта намешавад, балки аз
#: ``apps.notifications.services`` re-export мешавад: маҳз такрори дастии
#: ҳамин сатр дар шаш модул ду имлои гуногунро ба вуҷуд овард (``dedupe_key``
#: ва ``dedup_key``) — ниг. docstring-и ``apps/notifications/services.py``.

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


def _model_default(name: str) -> bool:
    """Пешфарзи майдони ``CustomerPreference`` — манбаи ЯГОНАИ ҳақиқат.

    Қиматҳо ин ҷо такрор навишта намешаванд: тағйири пешфарз дар модел бояд
    рафтори дарвозаро низ иваз кунад, вагарна ду ҷои ба ҳам номувофиқ пайдо
    мешавад.
    """
    field = CustomerPreference._meta.get_field(name)
    return bool(getattr(field, "default", False))


def customer_channel_preference(customer) -> ChannelPreference:
    """``CustomerPreference`` → сохтори бетарафи дарвоза.

    Ин ягона ҷоест, ки номҳои майдони портал (``channel_*``) ба қарордоди
    дарвоза тарҷума мешаванд. Соатҳои хомӯшӣ барои муштарӣ ҳанӯз ҷои
    нигоҳдорӣ надоранд (``CustomerPreference`` майдони мувофиқ надорад),
    бинобар ин ``None`` мераванд — вале роҳ аллакай кушода аст ва илова
    кардани ду майдон ба модел кофист.
    """
    preference = getattr(customer, "preference", None)
    if preference is None:
        # Сатри танзимот ҳанӯз сохта нашудааст — пешфарзи ХУДИ модел.
        return ChannelPreference(
            in_app=_model_default("channel_in_app"),
            email=_model_default("channel_email"),
            sms=_model_default("channel_sms"),
        )
    return ChannelPreference(
        in_app=bool(preference.channel_in_app),
        email=bool(preference.channel_email),
        sms=bool(preference.channel_sms),
    )


def customer_wants(customer, event: str, channel: str = Channel.IN_APP) -> bool:
    """Оё муштарӣ ин навъи огоҳиномаро дар ҳамин канал мехоҳад.

    ``channel`` аргументи ИХТИЁРӢ бо пешфарзи ``in_app`` аст — ҳамаи
    даъваткунандагони мавҷуда (``notify_customer``, ``tasks_reminders``) бе
    тағйир ҳамон рафтори пештараро мегиранд.

    Ду санҷиш ҷудоянд ва тартиби онҳо маъно дорад:

    1. **Навъи рӯйдод** — ``event_types``-и муштарӣ. Ин филтри МАЗМУН аст ва
       ба ҳеҷ канал вобаста нест: агар муштарӣ «пешрафти сохтмон»-ро нахоҳад,
       он на бо email меояд, на бо in-app.
    2. **Канал** — аз ``services_gate``. Ин филтри РОҲ аст.

    Категория ин ҷо ``TRANSACTIONAL`` аст: ҳамаи рӯйдодҳои портал натиҷаи
    амали воқеӣ дар шартнома/пардохт/ҳуҷҷати ҳамин муштариянд. Онҳо ба
    ``MANDATORY_CATEGORIES`` дохил НЕСТАНД — муштарӣ ҳақ дорад онҳоро хомӯш
    кунад.
    """
    preference = getattr(customer, "preference", None)
    if preference is not None:
        selected = preference.event_types or []
        if selected and event not in selected:
            return False
    decisions = decide_channels(
        company=getattr(customer, "company", None),
        preference=customer_channel_preference(customer),
        category=NotificationCategory.TRANSACTIONAL,
        recipient=getattr(customer, "user", None),
        channels=(channel,),
    )
    return is_allowed(decisions, channel)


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

        # ``dedupe_exists`` ҲАР ДУ имлои калидро мебинад (``dedupe_key`` ва
        # мероси ``dedup_key``) — вагарна ҳамон рӯйдод, ки як бор аз вазифаи
        # даврӣ ва як бор аз сервис меояд, ду сатр месохт.
        if dedupe_key and dedupe_exists(
            Notification.all_objects.filter(
                company_id=customer.company_id,
                recipient_id=customer.user_id,
                type=event,
            ),
            dedupe_key,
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
    "customer_channel_preference",
    "customer_wants",
    "notify_customer",
    "publish_webhook",
]
