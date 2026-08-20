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

*** ВАЪДА ИҶРО ШУД (Phase 16, §W1) ***

Нусхаи пешинаи ҳамин docstring эътироф мекард, ки чекбокси ``channel_email``
«ваъдаи иҷронашуда» аст: дарвоза қарор мегирифт, вале ҳеҷ канали воқеӣ вуҷуд
надошт ва ``notify_customer`` танҳо сатри in-app месохт. Ҳоло қарори дарвоза ба
ҚАБАТИ ТАҲВИЛи Phase 14 меравад (``apps.notifications.services.queue_delivery``
→ ``tasks.send_notification`` → ``services_delivery.deliver``), яъне ҳар канали
иҷозатдодашуда сатри ``DeliveryAttempt``-и ХУДРО мегирад.

Агар канали почта дар ин насб НАМОИШӢ бошад (консол/locmem), сатр
``skipped_demo`` мешавад — на ``sent``. Ин НУҚС нест, балки маҳз ҳамон қоидаи
Phase 14: «фиристода шуд»-и дурӯғ навишта намешавад.

*** ҚАРЗИ ЭЪЛОНШУДА ПАРДОХТА ШУД (Phase 16, §W1-B) ***

Нусхаи пешинаи ҳамин ҷо эътироф мекард: агар муштарӣ ``channel_in_app``-ро
ХОМӮШ ва ``channel_email``-ро ФАЪОЛ гузорад, почта ҳамоно намеравад — зеро
``DeliveryAttempt`` ба ``Notification`` ``ForeignKey`` дорад ва ҳамон сатр дар
айни замон бандаки рӯйхати in-app буд. То ин мавҷ он қарз БЕЗАРАР буд: қуттии
почта дар UI ``disabled`` менишаст ва ин ҷуфтро сохтан умуман имконнопазир буд.

Ҳоло не. ``ProfileSettings`` ҳолати ҳар каналро аз реестри ЗИНДА мегирад ва бо
SMTP-и воқеӣ ``email`` ``available`` мешавад, дар ҳоле ки ``in_app`` ҳамеша
``available`` аст. Яъне харидор ин ҷуфтро бо ду клик месозад, «Танзимот нигоҳ
дошта шуд»-ро мегирад — ва дигар ҳеҷ гоҳ ҳеҷ чиз намегирад. Ҳамон ваъдаи
иҷронашуда аз дари дигар баргашт.

Ҳалли сохторӣ: ``Notification.hidden_in_app``. Сатр ҲАМЕША сохта мешавад, то
таҳвили берунӣ лангари худро дошта бошад, вале ҳангоми хомӯш будани in-app он
``hidden_in_app=True`` мегирад ва ``PortalNotificationViewSet`` онро
намебарорад (на дар рӯйхат, на дар ``unread-count``, на дар ``read-all``).
Пахши realtime низ намеравад — ниг. ``services.notify``.

Ҳолати «ҳеҷ канал» бетағйир мемонад: агар на in-app иҷозат дошта бошад ва на
ягон канали берунӣ, ҳеҷ сатр сохта намешавад. Сатри пинҳонии бе ҳеҷ таҳвил
маънои надошт — вай на ба муштарӣ мерасид, на ба ҷое сабт мешуд, ва танҳо
ҷадвалро мешукуфонд.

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

from apps.notifications.services import DEDUPE_FIELD, dedupe_exists, queue_delivery
from apps.notifications.services_gate import (
    ALL_CHANNELS,
    Channel,
    ChannelPreference,
    DeliveryDecision,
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


def customer_decisions(
    customer, event: str, channels: tuple[str, ...] = ALL_CHANNELS
) -> tuple[DeliveryDecision, ...]:
    """Қарори дарвоза барои ҲАМАИ каналҳои муштарӣ — бо ЯК даъват.

    Ду санҷиш ҷудоянд ва тартиби онҳо маъно дорад:

    1. **Навъи рӯйдод** — ``event_types``-и муштарӣ. Ин филтри МАЗМУН аст ва
       ба ҳеҷ канал вобаста нест: агар муштарӣ «пешрафти сохтмон»-ро нахоҳад,
       он на бо email меояд, на бо in-app. Радди ин зина ``()``-и ХОЛӢ медиҳад
       — яъне ҳеҷ канал, на «канали радшуда»: ин фарқ барои даъваткунанда
       муҳим аст, зеро ``is_allowed`` ҳарду ҳолатро ``False`` мебинад ва ҳеҷ
       ҷои код набояд рӯйдоди филтршударо ҳамчун «канали хомӯш» сабт кунад.
    2. **Канал** — аз ``services_gate``. Ин филтри РОҲ аст.

    Категория ин ҷо ``TRANSACTIONAL`` аст: ҳамаи рӯйдодҳои портал натиҷаи
    амали воқеӣ дар шартнома/пардохт/ҳуҷҷати ҳамин муштариянд. Онҳо ба
    ``MANDATORY_CATEGORIES`` дохил НЕСТАНД — муштарӣ ҳақ дорад онҳоро хомӯш
    кунад.

    【ЧАРО ЯК ДАЪВАТ, НА СЕ】``notify_customer`` акнун ба ду савол ҷавоб мехоҳад
    («сатр созам?» ва «мактуб фиристам?»). Се даъвати ҷудои ``customer_wants``
    се маротиба ҳамон танзимотро мехонд ва — муҳимтараш — ҳар кадом лаҳзаи
    ХУДРО (``timezone.now()`` дар дарвоза) мегирифт. Дар сарҳади тирезаи
    соатҳои хомӯшӣ ин ду қарори ба ҳам зидро медод.
    """
    preference = getattr(customer, "preference", None)
    if preference is not None:
        selected = preference.event_types or []
        if selected and event not in selected:
            return ()
    return decide_channels(
        company=getattr(customer, "company", None),
        preference=customer_channel_preference(customer),
        category=NotificationCategory.TRANSACTIONAL,
        recipient=getattr(customer, "user", None),
        channels=channels,
    )


def customer_wants(customer, event: str, channel: str = Channel.IN_APP) -> bool:
    """Оё муштарӣ ин навъи огоҳиномаро дар ҳамин канал мехоҳад.

    ``channel`` аргументи ИХТИЁРӢ бо пешфарзи ``in_app`` аст — ҳамаи
    даъваткунандагони мавҷуда (``tasks_reminders``) бе тағйир ҳамон рафтори
    пештараро мегиранд. Худи қарор аз ``customer_decisions`` меояд, то мантиқ
    ЯК нусха монад.
    """
    return is_allowed(customer_decisions(customer, event, channels=(channel,)), channel)


def notify_customer(
    *,
    customer,
    event: str,
    data: Mapping[str, Any] | None = None,
    dedupe_key: str = "",
) -> None:
    """Огоҳиномаи муштарӣ — сатри in-app ПЛЮС каналҳои беруна, пас аз commit.

    Се дарвозаи docstring-и модул ин ҷо татбиқ мешаванд. Ҳар нокомии қабати
    огоҳинома фурӯ бурда мешавад: амали кории корманд набояд аз он афтад.

    *** ЧАРО ҚАРОР ЯК БОР, ПЕШ АЗ ``on_commit`` ГИРИФТА МЕШАВАД ***

    Танзимоти муштарӣ ва ҳолати портали ӯ дар ҳамон транзаксия хонда мешаванд,
    ки амали кориро иҷро мекунад. ``on_commit`` бошад баъдтар кор мекунад ва
    объекти ``customer`` то он лаҳза метавонад кӯҳна шавад. Қарори дар лаҳзаи
    ҳодиса гирифташуда ҳамон чизест, ки корбар интизор аст.

    *** ЧАРО ТАҲВИЛ АЗ ДАРУНИ ``_send`` ПАРТОФТА МЕШАВАД ***

    ``queue_delivery`` ба ``notification.pk`` ниёз дорад — яъне сатр бояд
    аллакай навишта шуда бошад. Илова бар ин, worker метавонад task-ро ФАВРАН
    гирад: партофтани он пеш аз commit маънои ``Notification.DoesNotExist``-и
    мусобиқавиро дошт (``send_notification`` ``missing`` бармегардонд ва паём
    хомӯшона гум мешуд).
    """
    if customer is None or customer.user_id is None:
        return
    if not customer.is_portal_active:
        return

    decisions = customer_decisions(customer, event)
    external = tuple(
        decision.channel
        for decision in decisions
        if decision.allowed and decision.channel != Channel.IN_APP
    )
    # Сатри ``Notification`` ду вазифа дорад: бандаки рӯйхати in-app ВА ягона
    # лангари ``DeliveryAttempt``. ``hidden_in_app`` маҳз ҳамин дуро аз ҳам
    # ҷудо мекунад — ниг. бахши «ҚАРЗИ ЭЪЛОНШУДА ПАРДОХТА ШУД».
    wants_in_app = is_allowed(decisions, Channel.IN_APP)
    if not wants_in_app and not external:
        # Ҳеҷ канал — ҳеҷ сатр. Лангари бе таҳвил ба ҳеҷ кас намерасид.
        return
    hidden_in_app = not wants_in_app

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
            notification = notify(
                company=customer.company,
                recipient=customer.user,
                type=event,
                title=title,
                # ``body`` ҚАСДАН холист — ниг. docstring-и модул.
                body="",
                data=payload,
                hidden_in_app=hidden_in_app,
            )
        except Exception:  # pragma: no cover — қабати огоҳинома
            log.debug("portal_notify_failed", extra={"portal_event": event})
            return
        if external:
            queue_delivery(notification, external)

    transaction.on_commit(_send)


# =============================================================================
# Мактуби ДАЪВАТ — ягона роҳи расидани токен ба муштарӣ
# =============================================================================
#: Матни мактуби даъват.
#:
#: *** ЧАРО ИН ҶО, НА ДАР ``apps/notifications/templates.py`` ***
#:
#: Реестри ЯГОНАи қолаб (Phase 14) ҳашт қолаби БИЛЛИНГ дорад ва ин ҳашт бо
#: ном дар ду тести муҳофизатӣ баста шудаанд
#: (``test_notifications_channels.test_the_eight_billing_templates_still_work_after_the_move``
#: ва ``test_saas_billing``): ҳарду ``set(KNOWN_TEMPLATES)``-ро бо рӯйхати
#: ДАҚИҚ муқоиса мекунанд. Илова кардани қолаби нӯҳум ҳарду тестро мешиканад
#: ва — муҳимтараш — қолаби даъватро ба рӯйхати интихоби ПАЁМИ ОММАВӢ мебарорад
#: (``services_bulk._resolve_template`` маҳз аз ҳамон реестр мехонад), яъне
#: корманд метавонист «даъватнома»-ро ба ҳазор нафар ҳамчун кампания фиристад.
#:
#: Реестри ДУЮМ низ сохта НАШУД — ин ду сатри константа аст, на луғати қолаб.
#: Ҳамон қарори ``tasks.send_invitation_email``-и даъвати КОРМАНД, ки матни
#: худро низ дар ҷои даъват нигоҳ медорад. Ниг. «Қарзи ошкор» дар ҳисобот.
#: 【ЧАРО АКНУН СЕ ЗАБОН】Ин ЯКУМИН мактубест, ки муштарӣ аз BuildHub мебинад —
#: пеш аз он ки ӯ ҳисоб, кабинет ё ягон танзимот дошта бошад. Матни танҳо
#: тоҷикӣ маънои онро дошт, ки муштарии русзабон аввалин таассуроти худро дар
#: забони бегона мегирад ва ҳеҷ роҳи ислоҳ надорад: интихобкунаки забон танҳо
#: ПАС аз фаъолсозӣ пайдо мешавад.
#:
#: Забон аз ``CustomerProfile.preferred_language``-и ХУДИ ӮСТ — корманд онро
#: ҳангоми сохтани муштарӣ мегузорад — ва набудани он ба забони ШИРКАТ
#: мефарояд. Ҳамон занҷири ``common.locale.locale_for_recipient``.
#:
#: 【ЧАРО РЕЕСТРИ ҚОЛАБ НЕ】``notifications.templates`` ба ``EmailTemplate``
#: баста аст ва даъватнома он ҷо код надорад. Илова кардани коди даҳум
#: реестрро ба хотири ДУ сатр васеъ мекард; се сатри константа дар ҷои даъват
#: ҳамон қарорест, ки ``tasks.send_invitation_email``-и даъвати КОРМАНД дорад.
INVITE_EMAIL_TEXTS: Final[dict[str, tuple[str, str]]] = {
    "tg": (
        "BuildHub — даъват ба кабинети муштарӣ ({company_name})",
        "Салом!\n\n"
        "Ширкати «{company_name}» барои шумо кабинети муштариро дар BuildHub кушод.\n"
        "Барои гузоштани парол ва фаъол кардани дастрасӣ ин истинодро кушоед:\n\n"
        "{activation_url}\n\n"
        "Истинод то {expires_at} эътибор дорад ва ЯК БОР кор мекунад.\n"
        "Агар шумо ин даъватро интизор набудед, ин мактубро нодида гиред.\n",
    ),
    "ru": (
        "BuildHub — приглашение в кабинет клиента ({company_name})",
        "Здравствуйте!\n\n"
        "Компания «{company_name}» открыла для вас кабинет клиента в BuildHub.\n"
        "Чтобы задать пароль и активировать доступ, перейдите по ссылке:\n\n"
        "{activation_url}\n\n"
        "Ссылка действует до {expires_at} и срабатывает ОДИН раз.\n"
        "Если вы не ожидали этого приглашения, просто проигнорируйте письмо.\n",
    ),
    "en": (
        "BuildHub — your customer portal invitation ({company_name})",
        "Hello,\n\n"
        "{company_name} has opened a customer portal account for you in BuildHub.\n"
        "Follow this link to set a password and activate your access:\n\n"
        "{activation_url}\n\n"
        "The link is valid until {expires_at} and works ONCE.\n"
        "If you were not expecting this invitation, please ignore this email.\n",
    ),
}

#: Мутобиқати қафо: ду номи пешин ҳанӯз содир мешаванд ва матни тоҷикиро медиҳанд.
INVITE_EMAIL_SUBJECT: Final = INVITE_EMAIL_TEXTS["tg"][0]
INVITE_EMAIL_BODY: Final = INVITE_EMAIL_TEXTS["tg"][1]


def _local_stamp(company: Any, moment: Any) -> str:
    """Лаҳзаи aware → сатри хондашаванда дар минтақаи вақти ШИРКАТ.

    ``isoformat()`` (роҳи даъвати корманд) ба муштарии беруна ``2026-08-14T
    19:00:00+00:00`` мефиристод — вақти UTC, ки бо соати девори ӯ мувофиқ
    намеояд. Манбаи минтақа ҳамон ``apps/common/company_time.py`` аст, ки
    биллинг ва дарвозаи соатҳои хомӯшӣ аз он мехонанд.
    """
    from apps.common.company_time import company_timezone

    try:
        return moment.astimezone(company_timezone(company)).strftime("%d.%m.%Y %H:%M")
    except Exception:  # pragma: no cover — лаҳзаи вайрон набояд мактубро кушад
        return str(moment)


def _record_invite_delivery_failure(invitation_id: str, company_id: str) -> None:
    """Нокомии таҳвилро ба ЖУРНАЛИ АУДИТ мебарорад.

    *** ЧАРО ЛОГ КИФОЯ НЕСТ ***

    Мактуб пас аз ``commit`` меравад, бинобар ин ҷавоби ``POST
    /customers/{id}/invite/`` дар бораи таҳвил ҳеҷ чиз гуфта наметавонад ва
    ҳамеша ``200`` мемонад. То ин ҷо ягона нишонаи нокомӣ як сатри
    ``log.warning`` дар журнали ХИДМАТӢ буд — яъне ба худи ширкат намерасид.

    【ЧЕНИ ВОҚЕӢ дар стеки production-монанд】

        POST /api/v1/customers/{id}/invite/ -> 200
             {"activation_token": null, "activation_url": null}
        логи backend: WARNING portal_invite_email_failed

    Менеҷер мутмаин буд, ки муштарӣ даъватнома гирифт; муштарӣ ҳеҷ чиз
    нагирифт; ва дар истеҳсол токен ҳеҷ гоҳ ошкор намешавад, пас барқарор
    кардани он ғайриимкон буд. Ягона роҳи дуруст — даъвати НАВ, вале касе
    намедонист, ки он лозим аст.

    *** ЧАРО ИН ҶО PII НЕСТ ***

    Ҳамон қоидаи қатъии ``_deliver_invitation_email``: суроға ва матн ба ҳеҷ
    журнал намераванд. Сатр танҳо ``invitation_id`` дорад — ин барои ёфтани
    даъватнома ва фиристодани такрорӣ кифоя аст.

    Нокомии худи сабт даъватро НАМЕШИКАНАД: даъватнома аллакай сохта шудааст
    ва ин қадам танҳо намоён кардани ҳолат аст.
    """
    if not company_id:  # pragma: no cover — ``invite_customer`` ширкатро талаб мекунад
        return
    try:
        from apps.audit import services as audit
        from apps.companies.models import Company

        company = Company.objects.filter(pk=company_id).first()
        if company is None:  # pragma: no cover
            return
        audit.record(
            "customer.invite_delivery_failed",
            company=company,
            entity_type="customer_invitation",
            entity_id=invitation_id,
            severity="warning",
            source="portal",
        )
    except Exception:  # pragma: no cover — журнал набояд ҷараёнро кушад
        log.warning("portal_invite_audit_failed", extra={"invitation_id": invitation_id})


def _deliver_invitation_email(
    invitation_id: str,
    recipient: str,
    subject: str,
    body: str,
    company_id: str = "",
) -> bool:
    """Худи фиристодан. Ба ЛОГ танҳо ``invitation_id`` ва натиҷа мераванд.

    *** ҚОИДАИ ҚАТЪӢ ***

    ``subject``, ``body`` ва ``recipient`` ба ``log`` ҲЕҶ ГОҲ намераванд: матн
    токени ХОМи фаъолсозиро дар бар мегирад ва суроға маълумоти шахсист (§PII).
    Журнали хидматӣ аксар вақт ба системаи беруна интиқол дода мешавад — маҳз
    ҳамон далели ``services_delivery._log``.
    """
    from django.conf import settings
    from django.core.mail import send_mail

    try:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [recipient], fail_silently=False)
    except Exception:
        # ``str(exc)``-и ``SMTPRecipientsRefused`` суроғаро айнан такрор мекунад
        # — бинобар ин истисно НАВИШТА НАМЕШАВАД, танҳо коди устувор.
        log.warning("portal_invite_email_failed", extra={"invitation_id": invitation_id})
        _record_invite_delivery_failure(invitation_id, company_id)
        return False
    log.info("portal_invite_email_sent", extra={"invitation_id": invitation_id})
    return True


def send_customer_invitation_email(*, invitation: Any, activation_url: str) -> None:
    """Мактуби даъватро пас аз commit мефиристад — best-effort.

    *** ЧАРО ДАРВОЗАИ ``CustomerPreference`` ИН ҶО ТАТБИҚ НАМЕШАВАД ***

    Даъватнома паёми категорияи ``AUTH`` аст — қисми ХУДИ вуруд, на хабар дар
    бораи он. Дар лаҳзаи фиристодан муштарӣ ҳанӯз ҳисоби корбар надорад ва ба
    ҳеҷ чекбокс даст расонда наметавонист; «розигӣ»-и ӯ маънои мантиқӣ надорад.
    Ҳамин сабаб дар ``services_gate.MANDATORY_CATEGORIES`` ошкоро навишта
    шудааст: рамзи вуруд ҳатто соати 03:00 бояд расад.

    *** ЧАРО ``on_commit`` ***

    Даъватнома дар транзаксия сохта мешавад. Мактуби пеш аз commit фиристодашуда
    баргардонида намешавад: rollback сатрро нест мекард, вале муштарӣ линки
    кориро аллакай дар даст дошт — яъне токени ба ҳеҷ сатр набаста.
    """
    company = getattr(invitation, "company", None)
    context = {
        "company_name": str(getattr(company, "name", "") or "BuildHub"),
        "activation_url": activation_url,
        "expires_at": _local_stamp(company, invitation.expires_at),
    }
    from apps.common.locale import DEFAULT_LOCALE, locale_for_recipient

    locale = locale_for_recipient(
        customer=getattr(invitation, "customer", None), company=company
    )
    subject_text, body_text = INVITE_EMAIL_TEXTS.get(
        locale, INVITE_EMAIL_TEXTS[DEFAULT_LOCALE]
    )
    subject = subject_text.format(**context)
    body = body_text.format(**context)
    recipient = str(invitation.target_normalized or "")
    invitation_id = str(invitation.pk)
    if not recipient:  # pragma: no cover — ``invite_customer`` пештар месанҷад
        return

    # Канали намоишӣ мактубро ба консол/хотира менависад ва ҳеҷ гоҳ намефиристад.
    # Ин даъватро БОЗ НАМЕДОРАД (dev бо Mailpit маҳз ҳамин тавр кор мекунад),
    # вале хомӯш ҳам намемонад: бе ин сатр саволи «чаро муштарӣ мактуб
    # нагирифт?» дар production ҳеҷ ҷавоб надошт.
    from apps.notifications.channels import ChannelCode, get_channel

    definition = get_channel(ChannelCode.EMAIL)
    if definition is not None and definition.is_demo:
        log.warning(
            "portal_invite_email_demo_channel",
            extra={"invitation_id": invitation_id, "provider": definition.provider_hint},
        )

    company_id = str(getattr(company, "pk", "") or "")
    transaction.on_commit(
        lambda: _deliver_invitation_email(invitation_id, recipient, subject, body, company_id)
    )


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
    "INVITE_EMAIL_BODY",
    "INVITE_EMAIL_SUBJECT",
    "INVITE_EMAIL_TEXTS",
    "TITLE_MAX_LENGTH",
    "broadcast_after_commit",
    "customer_channel_preference",
    "customer_decisions",
    "customer_wants",
    "notify_customer",
    "publish_webhook",
    "send_customer_invitation_email",
]
