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
) -> Notification:
    """Create an in-app notification and (best-effort) push it over WebSocket.

    ``hidden_in_app`` сатрро ҳамчун ЛАНГАРИ ТАҲВИЛ месозад: он дар рӯйхати
    in-app пайдо намешавад ва пахши realtime намегирад — ниг.
    ``Notification.hidden_in_app`` ва ``apps/portal/notifications.py``.
    Пахши realtime барои чунин сатр ХОМӮШ мешавад бе ягон шарти иловагӣ аз
    даъваткунанда: toast-и «огоҳиномаи нав» барои сатре, ки худи корбар онро
    дар кабинет дидан НАХОСТ, ҳамон ваъдаи вайрон мебуд, танҳо аз дари дигар.
    """
    notification = Notification.objects.create(
        company=company,
        recipient=recipient,
        type=type,
        title=title,
        body=body,
        data=data or {},
        hidden_in_app=hidden_in_app,
    )
    if push_realtime and not hidden_in_app:
        _push_realtime(notification)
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
            data=dict(data or {}),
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
    return list(created)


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

    *** ЧАРО ``notify()`` ОНРО ХУДКОР ДАЪВАТ НАМЕКУНАД ***

    ``notify()`` аз ШАШ домен (finance, construction, equipment, executive,
    portal, platform_admin) ва аз вазифаҳои даврӣ даъват мешавад. Партофтани
    таҳвили ҳатмӣ дар он ҷо маънои онро дошт, ки ҳар огоҳиномаи кории мавҷуда
    якбора ба мактуб табдил меёбад — тағйири рафтори НАМОЁНи ҳазорон паём бе
    ягон қарори ошкор. Аз ин рӯ васлшавӣ даъваткунандаи ОШКОР талаб мекунад ва
    ҳар домен онро дар вақти худ мегирад.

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
