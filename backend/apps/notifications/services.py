"""Notification services — create in-app notifications and dispatch delivery.

*** ЯГОНАГИИ КАЛИДИ ДЕДУПЛИКАТСИЯ (Phase 14, W0-A) ***

Дар система ДУ имлои калиди идемпотентӣ ба вуҷуд омад:

* ``data["dedupe_key"]`` — қарордоди ``notifications.py``-и шаш домен
  (finance, construction, equipment, executive, portal, platform_admin);
* ``data["dedup_key"]`` — қарордоди вазифаҳои ДАВРӢ
  (``apps/construction/tasks_maintenance.py``, ``apps/equipment/tasks_maintenance.py``,
  ``apps/finance/tasks_maintenance.py``), ки аз дафтари ``notification_ledger``-и
  Phase 5 мерос гирифтаанд.

Ҳарду имло дар базаи ИСТЕҲСОЛӢ сатр доранд. Миграцияи маълумот (номи калидро
дар ``JSONField`` иваз кардан) роҳи хатарнок аст: он ҳамаи сатрҳои таърихиро
бозмешиносад ва ҳангоми нокомии нимроҳ як қисми огоҳиномаҳо калиди худро
гум мекунанд — яъне вазифаи даврии навбатӣ ҳамаашро ТАКРОР мефиристад.

Аз ин рӯ қарор: ``dedupe_key`` шакли КАНОНӢ мешавад (аксарият ва ҳамаи коди
нав), ``dedup_key`` ҳамчун АЛИАСИ танҳо-хондашаванда мемонад. Ҳар ҷустуҷӯи
такрор аз ``dedupe_lookup`` мегузарад ва ҲАРДУ шаклро мебинад; навиштани нав
ҳамеша ``DEDUPE_FIELD``-ро истифода мебарад. Ҳеҷ сатри мавҷуда тағйир намеёбад.
"""

from __future__ import annotations

import logging
from typing import Any, Final

from django.conf import settings
from django.db.models import Q, QuerySet
from django.utils import timezone

from .channels import CHANNEL_CODES, ChannelCode
from .models import Notification

log = logging.getLogger("buildhub.notifications")

#: Имлои КАНОНӢ — ҳар навиштани нав маҳз ҳаминро истифода мебарад.
DEDUPE_FIELD: Final = "dedupe_key"

#: Имлои МЕРОСӢ — танҳо ХОНДА мешавад, ҳеҷ гоҳ навишта намешавад.
DEDUPE_FIELD_ALIAS: Final = "dedup_key"

#: Ҳарду имло дар тартиби бартарият.
DEDUPE_FIELDS: Final[tuple[str, ...]] = (DEDUPE_FIELD, DEDUPE_FIELD_ALIAS)


def dedupe_value(data: Any) -> str:
    """Калиди дедупликатсияро аз ``Notification.data`` мехонад — ҳар ду имло.

    ``dedupe_key`` бартарӣ дорад: агар сатр ҳарду дошта бошад (масалан вазифаи
    даврӣ payload-и домениро васеъ кардааст), шакли канонӣ ғолиб меояд.
    """
    if not isinstance(data, dict):
        return ""
    for field in DEDUPE_FIELDS:
        value = data.get(field)
        if value:
            return str(value)
    return ""


def dedupe_lookup(key: str) -> Q:
    """``Q``-и «ин калид дар ҳар ду имло» — барои филтри такрор.

    Бе ин ``Q`` вазифаи даврие, ки бо ``dedup_key`` менависад, огоҳиномаи бо
    ``dedupe_key`` сохташударо намебинад ва онро ТАКРОР месозад — маҳз ҳамон
    такрори дукаратае, ки калиди идемпотентӣ бояд пешгирӣ кунад.
    """
    return Q(**{f"data__{DEDUPE_FIELD}": key}) | Q(**{f"data__{DEDUPE_FIELD_ALIAS}": key})


def dedupe_exists(queryset: QuerySet, key: str) -> bool:
    """Оё дар ин queryset аллакай огоҳиномаи ҳамин калид ҳаст (ҳар ду имло)."""
    if not key:
        return False
    return queryset.filter(dedupe_lookup(key)).exists()


#: Пешфарзи андозаи порчаи ``bulk_create`` — ниг. ``notify_many``.
DEFAULT_BATCH_SIZE: Final = 500


def notify(
    *,
    company,
    recipient,
    type: str,
    title: str,
    body: str = "",
    data: dict | None = None,
    push_realtime: bool = True,
    hidden_in_app: bool = False,
    category: str | None = None,
    deliver: bool | None = None,
) -> Notification:
    """Create an in-app notification and (best-effort) push it over WebSocket.

    ``hidden_in_app`` сатрро ҳамчун ЛАНГАРИ ТАҲВИЛ месозад: он дар рӯйхати
    in-app пайдо намешавад ва пахши realtime намегирад — ниг.
    ``Notification.hidden_in_app`` ва ``apps/portal/notifications.py``.
    Пахши realtime барои чунин сатр ХОМӮШ мешавад бе ягон шарти иловагӣ аз
    даъваткунанда: toast-и «огоҳиномаи нав» барои сатре, ки худи корбар онро
    дар кабинет дидан НАХОСТ, ҳамон ваъдаи вайрон мебуд, танҳо аз дари дигар.

    *** ТАҲВИЛИ БЕРУНӢ АКНУН ХУДКОР АСТ (Phase 19) — ниг. ``dispatch_delivery`` ***

    ``category`` категорияи дарвозаро ошкоро мегӯяд; агар дода нашавад, он аз
    ``services_gate.category_for_type`` (харитаи навъи рӯйдод) гирифта
    мешавад. ``deliver=False`` таҳвили беруниро пурра хомӯш мекунад (роҳҳое,
    ки худашон ``queue_delivery`` медиҳанд), ``deliver=True`` онро ҳатто
    барои фазои номи «худидорашаванда» маҷбур мекунад.
    """
    notification = Notification.objects.create(
        company=company,
        recipient=recipient,
        type=type,
        title=title,
        body=body,
        data=_with_category(data, category),
        hidden_in_app=hidden_in_app,
    )
    if push_realtime and not hidden_in_app:
        _push_realtime(notification)
    if _wants_delivery(type, deliver):
        dispatch_delivery(notification)
    return notification


def notify_many(
    *,
    company,
    recipients,
    type: str,
    title: str,
    body: str = "",
    data: dict | None = None,
    push_realtime: bool = True,
    batch_size: int | None = None,
    category: str | None = None,
    deliver: bool | None = None,
) -> list[Notification]:
    """Ҳамон ``notify``, вале барои РӮЙХАТИ гирандагон — бо як ``INSERT``.

    *** ЧАРО ИН ФУНКСИЯ ПАЙДО ШУД (Phase 14, §W1-A) ***

    ``apps/construction/tasks_maintenance.send_notifications`` ҳастаи МУШТАРАКИ
    вазифаҳои даврии ШАШ апп аст (``construction``, ``finance``,
    ``procurement``, ``warehouse``, ``workforce``, ``equipment``) ва он ҳалқаи
    оддӣ буд: 10 000 гиранда = 10 000 ``INSERT``-и ҷудогона + 10 000 даъвати
    ``get_channel_layer()``. Дар як ширкати калон як иҷрои шабона метавонист
    даҳҳо ҳазор рафтуомади базаро диҳад ва навбати ``maintenance``-ро дар
    тӯли дақиқаҳо банд кунад.

    ``bulk_create`` ҳамон сатрҳоро бо як (ё чанд) ``INSERT`` менависад.
    Рафтори НАМОЁН айнан ҳамон мемонад — маҳз барои ҳамин имзо ва тартиб даст
    нахӯрданд: шаш апп ба ин ҳаста такя мекунанд.

    *** ЧӢ ``bulk_create`` НАМЕКУНАД ***

    Он ``save()``-и модел ва сигналҳои ``pre_save``/``post_save``-ро иҷро
    НАМЕКУНАД. Барои ``Notification`` ин бехатар аст ва санҷида шуд: модел
    ``save()``-и худро надорад (``TenantOwnedModel.save`` танҳо тағйирнопазирии
    ``company``-ро месанҷад — ва он танҳо ба НАВСОЗӢ дахл дорад, на ба сатри
    нав), ва ҳеҷ receiver-и сигнал ба ин модел васл нашудааст. Агар рӯзе чунин
    receiver пайдо шавад, маҳз ин ҷо ҷои қарори ошкор аст.

    ``created_at``/``id`` худкор пур мешаванд: ``bulk_create`` барои ҳар майдон
    ``pre_save(add=True)``-ро даъват мекунад (``auto_now_add``) ва калиди
    ``UUIDField`` пешфарзи Python дорад — яъне сатрҳои бозгашта ID-и воқеӣ
    доранд ва даъваткунанда метавонад фавран таҳвилро партояд.
    """
    rows = [
        Notification(
            company=company,
            recipient=recipient,
            type=type,
            title=title,
            body=body,
            # Нусхаи ҶУДО барои ҳар сатр: як ``dict``-и муштарак байни ҳазор
            # сатр доме мебуд, ки даъваткунандаи оянда онро ҷои тағйир мебинад.
            data=_with_category(data, category),
        )
        for recipient in recipients
    ]
    if not rows:
        return []
    # ``settings``-и Django навъи ``Any`` дорад ва ``getattr`` метавонад
    # ``None`` диҳад — пешфарзи ошкор type checker-ро низ қаноатманд мекунад.
    configured = getattr(settings, "BULK_BATCH_SIZE", DEFAULT_BATCH_SIZE) or DEFAULT_BATCH_SIZE
    size = int(batch_size or configured)
    created = Notification.objects.bulk_create(rows, batch_size=max(1, size))
    if push_realtime:
        push_realtime_many(created)
    if _wants_delivery(type, deliver):
        # ЯК пурсиши танзимот барои тамоми рӯйхат — ниг. ``dispatch_delivery_many``.
        dispatch_delivery_many(created, company=company, notification_type=type)
    return list(created)


def _with_category(data: dict | None, category: str | None) -> dict:
    """Нусхаи ``data`` бо категорияи ОШКОР — ниг. ``services_gate.CATEGORY_DATA_KEY``.

    Категория маҳз дар САТР нигоҳ дошта мешавад, зеро дарвоза ду бор кор
    мекунад (ҳангоми партофтан ва дар худи worker) ва даъвати дуюм ҳеҷ
    аргументи Python-и даъваткунандаро намебинад.

    ``setdefault``, на азнавнависӣ: агар даъваткунанда категорияро худаш ба
    ``data`` навишта бошад (роҳи ``services_bulk``), он ғолиб мемонад.
    """
    from .services_gate import CATEGORY_DATA_KEY, KNOWN_CATEGORIES

    payload = dict(data or {})
    if category and str(category) in KNOWN_CATEGORIES:
        payload.setdefault(CATEGORY_DATA_KEY, str(category))
    return payload


def _push_realtime(notification: Notification) -> None:
    push_realtime_many([notification])


def push_realtime_many(notifications) -> None:
    """Пахши ЗИНДА барои як ё чанд огоҳинома — ЯК бор гирифтани қабати канал.

    ``get_channel_layer()`` дар ҳалқа даъват мешуд ва он ҳар бор танзимотро
    хонда, объекти навро месохт. Гурӯҳ бошад ба ҳар ГИРАНДА тааллуқ дорад
    (``user.<id>``), бинобар ин худи ``group_send`` сатрӣ мемонад — ин
    маҳдудияти қарордоди WebSocket аст, на камбудии ин ҷо.

    Пахш BEST-EFFORT аст: афтидани Redis набояд сабти огоҳиномаро вайрон кунад
    — сатр дар база мемонад ва корбар онро ҳангоми навсозии саҳифа мебинад.
    """
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        layer = get_channel_layer()
        if layer is None:
            return
        send = async_to_sync(layer.group_send)
        for notification in notifications:
            send(
                f"user.{notification.recipient_id}",
                {
                    "type": "notify.message",
                    "payload": {
                        "id": str(notification.id),
                        "type": notification.type,
                        "title": notification.title,
                        "created_at": notification.created_at.isoformat()
                        if notification.created_at
                        else timezone.now().isoformat(),
                    },
                },
            )
    except Exception:  # pragma: no cover - realtime is best effort
        log.debug("realtime_push_failed", extra={"event": "realtime_push_failed"})


def mark_read(notification: Notification) -> Notification:
    if notification.status != Notification.Status.READ:
        notification.status = Notification.Status.READ
        notification.read_at = timezone.now()
        notification.save(update_fields=["status", "read_at", "updated_at"])
    return notification


def queue_email_invitation(invitation, raw_token: str) -> None:
    """Даъватро ПАС АЗ COMMIT ба навбат мегузорад.

    *** ЧАРО `on_commit`, НА `.delay()`-и рост ***

    `.delay()` паёмро ФАВРАН ба брокер мефиристад — ҳатто агар транзаксияи
    даъваткунанда ҳанӯз commit нашуда бошад. Worker онро дар чанд миллисония
    мегирад, сатри `Invitation`-ро ҲАНӮЗ намебинад ва `send_invitation_email`
    хомӯшона `"skipped"` бармегардонад.

    Оқибат ниҳоят бад аст: API `201` медиҳад, Celery «муваффақ» сабт мекунад,
    вале мактуб ҲЕҶ ГОҲ намеравад ва даъватшуда абадӣ интизор мемонад. Ҳеҷ
    хато, ҳеҷ сигнал.

    Ва он ТАСОДУФӢ аст — маҳз он чи ташхисро душвор мекунад: агар commit
    тасодуфан пештар расад, мактуб меравад. Дар маҷмӯаи E2E ҳамин дида шуд:
    як даъват расид, дуи дигар не.

    `transaction.on_commit` паёмро танҳо пас аз навишта шудани сатр мефиристад.
    Ҳамон қарордоди `templates.send_email_after_commit` ва
    `hooks.publish_domain_event_after_commit`.
    """
    from django.db import transaction

    from .tasks import send_invitation_email

    invitation_id = str(invitation.id)
    transaction.on_commit(lambda: send_invitation_email.delay(invitation_id, raw_token))


#: Каналҳое, ки ``queue_delivery`` умуман ба навбат гузошта метавонад.
#:
#: Кодҳо аз реестри ЯГОНАи канал гирифта мешаванд, на такрор навишта — вагарна
#: канали чоруми оянда ин ҷоро фаромӯш мекард ва хомӯшона партофта мешуд.
#:
#: ``in_app`` ҚАСДАН НЕСТ: сатри ``Notification`` ва пахши WebSocket аллакай дар
#: ``notify()`` рафтаанд, ва партофтани task-и дуюм танҳо як сатри
#: ``DeliveryAttempt(in_app)``-и такрорӣ месохт, бе ягон паёми нав.
EXTERNAL_CHANNELS: Final[tuple[str, ...]] = tuple(
    code for code in CHANNEL_CODES if code != ChannelCode.IN_APP
)


def queue_delivery(notification, channels: tuple[str, ...] | list[str]) -> tuple[str, ...]:
    """Кӯшиши таҳвили ВОҚЕИРО ба навбат мегузорад; каналҳои партофташуда.

    *** ЧАРО ИН ФУНКСИЯ ПАЙДО ШУД (Phase 16, §W1) ***

    То ин мавҷ ҳалқа БАСТА буд ва аудит онро чунин сабт кард: ``notify()`` сатр
    месозад ва WebSocket мезанад — ва ҳамин; ``tasks.send_notification`` бошад
    ҳамаи қабати таҳвили Phase 14-ро (реестри канал, дарвоза, ``DeliveryAttempt``,
    ҷадвали такрор) омода нигоҳ медошт ва **ҳеҷ ҷои код онро ``.delay()``
    намекард**. Ду нимаи тайёр вуҷуд доштанд ва байни онҳо ягон сим набуд.

    Ин функсия маҳз ҳамон сим аст — ва ҳамагӣ сим: ҳеҷ қарори нав ин ҷо гирифта
    намешавад. Реестри канал, дарвозаи розигӣ, идемпотентӣ ва такрор ҳамон
    ҷойҳои Phase 14 мемонанд.

    *** ЧАРО ``notify()`` ОНРО АКНУН ХУДКОР ДАЪВАТ МЕКУНАД (Phase 19) ***

    Нусхаи пешинаи ҳамин docstring қарори муқобилро эълон мекард: «васлшавӣ
    даъваткунандаи ОШКОР талаб мекунад ва ҳар домен онро дар вақти худ
    мегирад». Аудити мустақил нишон дод, ки он вақт ҲЕҶ ГОҲ наомад. Далели
    қотеъ аз базаи зинда: 1602 сатри ``Notification`` ва ҳамагӣ 1 сатри
    ``DeliveryAttempt`` (он ҳам аз даъвати дастӣ), қуттии почта холӣ, ва
    ягона даъваткунанда ``apps/portal/notifications.py``. Даҳ домени дохилӣ
    (construction, finance, procurement, warehouse, equipment, workforce,
    executive, memberships, subscriptions, crm) ин сатрро нанавиштанд.

    Дар айни замон ``/settings/notifications`` ба корбар «Почтаи электронӣ —
    Кор мекунад» менавишт ва дарвозаи ``services_gate`` (канал, соатҳои
    хомӯшӣ, категорияи ҳатмӣ) ҳеҷ гоҳ иҷро намешуд. Яъне интихоби «васли
    ошкор аз ҷониби ҳар домен» дар амал ба «ҳеҷ гоҳ васл нашуд» табдил ёфт.

    Аз ин рӯ қарор баргардонда шуд: роҳи МАРКАЗӢ (``services.notify`` ва
    ``notify_many`` → ``dispatch_delivery``) ягона ҷои васл мешавад. Тарси
    «мавҷи мактуб»-и нусхаи пешина беасос набуд, вале ҷавоби дуруст ба он
    дарвозаи розигист, на набудани таҳвил: ``dispatch_delivery`` ҳар канали
    ХОМӮШКАРДАШУДАРО пеш аз навбат мепартояд.

    Худи ``queue_delivery`` бетағйир мемонад ва қарордоди оммавӣ боқӣ аст:
    ``apps/portal`` онро ошкоро даъват мекунад, зеро танзимоти МУШТАРӢ дар
    ҷадвали дигар (``portal.CustomerPreference``) зиндагӣ мекунад.

    *** ЧАРО НОКОМИИ БРОКЕР ФУРӮ БУРДА МЕШАВАД ***

    Ҳамон далели ``tasks._enqueue_retry``: сатри ``Notification`` аллакай дар
    база аст ва паём дар кабинет намоён. Афтидани Redis набояд амали кории
    корманд (тасдиқи пардохт, нашри ҳуҷҷат) -ро rollback кунад.
    """
    from .tasks import send_notification

    queued: list[str] = []
    for channel in channels:
        if channel not in EXTERNAL_CHANNELS:
            continue
        try:
            send_notification.delay(str(notification.pk), channel)
        except Exception:  # pragma: no cover — брокер дастнорас
            log.warning(
                "notification_delivery_enqueue_failed",
                extra={
                    "event": "notification_delivery_enqueue_failed",
                    "notification_id": str(getattr(notification, "pk", "")),
                    "channel": channel,
                },
            )
            continue
        queued.append(channel)
    return tuple(queued)


# =============================================================================
# РОҲИ МАРКАЗИИ ТАҲВИЛ (Phase 19)
# =============================================================================
#: Фазоҳои номӣ, ки таҳвили онҳоро домени ХУДАШОН идора мекунад.
#:
#: *** ЧАРО ИН ИСТИСНО ЛОЗИМ АСТ ***
#:
#: Гирандаи рӯйдоди ``portal.*`` МУШТАРӢ аст, на корманд. Танзимоти ӯ дар
#: ``portal.CustomerPreference`` (``channel_in_app``/``channel_email``/
#: ``channel_sms`` + филтри ``event_types``) нигоҳ дошта мешавад, дар ҳоле ки
#: ``services_gate.resolve_channels`` аз ``NotificationPreference``-и КОРМАНД
#: мехонад. Партофтани таҳвили марказӣ барои чунин сатр на танҳо таҳвили
#: ТАКРОРӢ медод (``apps/portal/notifications.notify_customer`` худаш
#: ``queue_delivery`` медиҳад), балки — муҳимтараш — қарорро аз ҷадвали
#: НОДУРУСТ мегирифт: муштарие, ки почтаро дар кабинети худ хомӯш кардааст,
#: ҳамоно мактуб мегирифт, зеро сатри ``NotificationPreference`` барои ӯ умуман
#: вуҷуд надорад ва пешфарзи «почта фаъол» кор мекард.
#:
#: 【НУҚТАИ ИВАЗИ ОЯНДА】Агар рӯзе ``notify()`` худи ``ChannelPreference``-ро
#: аргумент қабул кунад, ин рӯйхат нест мешавад ва портал онро ошкоро медиҳад.
DELIVERY_MANAGED_PREFIXES: Final[tuple[str, ...]] = ("portal.",)


def delivery_managed_elsewhere(notification_type: str) -> bool:
    """Оё таҳвили ин навъро домени худаш идора мекунад — ниг. рӯйхати боло."""
    return str(notification_type or "").startswith(DELIVERY_MANAGED_PREFIXES)


def _wants_delivery(notification_type: str, deliver: bool | None) -> bool:
    """``deliver``-и се-ҳолата: ``None`` = худкор, ``True``/``False`` = маҷбур."""
    if deliver is not None:
        return bool(deliver)
    return not delivery_managed_elsewhere(notification_type)


def deliverable_channels(decisions) -> tuple[str, ...]:
    """Каналҳои БЕРУНӢ, ки арзиши ба навбат гузоштан доранд.

    Ду ҳолат мегузаранд ва ин ҷудоӣ маънои амиқ дорад:

    * ``allowed`` — корбар ин каналро мехоҳад ва ҳозир соати хомӯшӣ нест;
    * ``defer_until is not None`` — соати хомӯшист. Канал ҲАМОНО ба навбат
      меравад: ``tasks.send_notification`` дарвозаро аз нав месанҷад, сатри
      ``DeliveryAttempt(deferred)``-и НАМОЁН менависад ва озодкуниро ба охири
      тиреза мегузорад. Партофтани он ин ҷо ҳамон «паёми шабона абадӣ гум
      шуд»-и §W0-A мебуд — ваъдаи ``defer``, на ``drop``.

    Радди ҚАТЪӢ (``channel_disabled``) намегузарад: сохтани task ва сатри
    ``failed`` барои қарори ОШКОРИ корбар ҳеҷ маълумоти нав намедиҳад ва
    журнали таҳвилро бо ҳазорон сатри бемаъно пур мекард.
    """
    return tuple(
        decision.channel
        for decision in decisions
        if decision.channel in EXTERNAL_CHANNELS
        and (decision.allowed or decision.defer_until is not None)
    )


def dispatch_delivery(notification) -> tuple[str, ...]:
    """Дарвоза → навбат барои ЯК огоҳинома. Каналҳои интихобшуда бармегардад.

    *** ЧАРО ``transaction.on_commit`` ***

    ``queue_delivery`` ба ``notification.pk`` ниёз дорад ва worker метавонад
    task-ро ФАВРАН гирад. Даъваткунандагони домен қариб ҳамеша дар дохили
    транзаксия кор мекунанд (``services_document``, ``services_defect``,
    ``services_activities``), яъне партофтани фаврӣ мусобиқаро медод: worker
    сатрро ҳанӯз намедид ва ``send_notification`` ``"missing"`` бармегардонд —
    паём ХОМӮШОНА гум мешуд. Ҳамон далели ``queue_email_invitation`` ва
    ``apps/portal/notifications.notify_customer``.

    Берун аз транзаксия Django callback-ро ФАВРАН иҷро мекунад, бинобар ин
    роҳи вазифаҳои даврӣ (``tasks_maintenance``) ҳеҷ таъхир намегирад.

    *** ЧАРО ҚАРОР ПЕШ АЗ ``on_commit`` ГИРИФТА МЕШАВАД ***

    Танзимот дар ҳамон транзаксияе хонда мешавад, ки амали кориро иҷро
    мекунад — ҳамон қарори портал. Илова бар ин, дарвоза лаҳзаи ҲОДИСАРО
    мебинад: агар қарор пас аз commit гирифта мешуд, паёми соати 21:59 бо
    таъхири шабака ба тирезаи 22:00 меафтод.

    Ҳар нокомии ин ҷо фурӯ бурда мешавад: амали кории корманд (тасдиқи
    пардохт, таъиноти вазифа) набояд аз қабати огоҳинома афтад.
    """
    from django.db import transaction

    from . import services_gate as gate

    try:
        decisions = gate.resolve_channels(
            company=notification.company,
            recipient=notification.recipient,
            notification_type=notification.type,
            category=gate.category_of(notification),
        )
    except Exception:  # pragma: no cover — дарвоза ҳеҷ амали кориро намеафтонад
        log.warning(
            "notification_dispatch_gate_failed",
            extra={
                "event": "notification_dispatch_gate_failed",
                "notification_id": str(getattr(notification, "pk", "")),
            },
        )
        return ()
    channels = deliverable_channels(decisions)
    if not channels:
        return ()
    transaction.on_commit(lambda: queue_delivery(notification, channels))
    return channels


def dispatch_delivery_many(notifications, *, company, notification_type: str) -> None:
    """Ҳамон ``dispatch_delivery``, вале барои РӮЙХАТ — бо ЯК пурсиши танзимот.

    ``notify_many`` ҳастаи муштараки вазифаҳои даврии шаш апп аст ва он
    метавонад 10 000 сатр созад. Даъвати сатрии ``dispatch_delivery`` ҳамон
    ҷо 10 000 пурсиши ``NotificationPreference`` медод — маҳз ҳамон камбудии
    сатрӣ, ки ``bulk_create`` барои куштани он ҷорӣ шуда буд. Ҷамъоварии
    қарорҳо ба ``services_gate.resolve_channels_many`` вогузор мешавад: мантиқ
    ЯК нусха мемонад ва пурсиш як бор меравад.
    """
    from django.db import transaction

    from . import services_gate as gate

    rows = [row for row in notifications if row is not None]
    if not rows:
        return
    try:
        decisions = gate.resolve_channels_many(
            company=company,
            recipients=[row.recipient_id for row in rows],
            notification_type=notification_type,
            # Ҳамаи сатрҳои ``notify_many`` як ``data``-и умумӣ доранд, бинобар
            # ин категория барои тамоми рӯйхат ЯК аст — сатри аввал кофист.
            category=gate.category_of(rows[0]),
        )
    except Exception:  # pragma: no cover — ҳамон қоидаи ``dispatch_delivery``
        log.warning(
            "notification_dispatch_gate_failed",
            extra={"event": "notification_dispatch_gate_failed"},
        )
        return
    planned = [
        (row, channels)
        for row, channels in (
            (row, deliverable_channels(decisions.get(str(row.recipient_id), ()))) for row in rows
        )
        if channels
    ]
    if not planned:
        return

    def _enqueue() -> None:
        for row, channels in planned:
            queue_delivery(row, channels)

    transaction.on_commit(_enqueue)
