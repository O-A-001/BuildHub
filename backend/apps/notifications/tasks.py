"""Вазифаҳои Celery-и таҳвили огоҳинома (Phase 1 → зиндашуда дар Phase 14).

*** ҲОЛАТИ ТО ИН МАВҶ ***

``send_notification`` аз Phase 1 вуҷуд дошт ва ҳеҷ ҷои код онро ``.delay()``
намекард. Натиҷа: ``notify()`` сатр месохт, WebSocket мезад — ва ҲАМИН. Ҳеҷ
мактуб, ҳеҷ SMS, ҳеҷ сатри ``DeliveryAttempt``. Ҷадвали ``DeliveryAttempt``
сохта шуда буд ва ҳеҷ гоҳ як сатр ҳам нагирифт, яъне саволи «чаро муштарӣ
огоҳиномаро нагирифт?» ҷавоби техникӣ надошт.

Ин файл ҳамон вазифаро ба се дарвозаи ВОҚЕӢ мебандад:

    1. РЕЕСТРИ КАНАЛ (``channels.py``) — оё канал дар ИН насб умуман кор
       мекунад. Бе он task ба ``ConsoleSmsAdapter`` муроҷиат мекард, ``True``
       мегирифт ва сатри ``sent``-и ДУРӮҒ менавишт.
    2. ДАРВОЗАИ РОЗИГӢ/ТАНЗИМОТ (``services_gate.resolve_channels``) — оё
       маҳз ин гиранда маҳз ин каналро мехоҳад ва оё ҳозир соати хомӯшӣ нест.
    3. ИДЕМПОТЕНТИИ БАЗА (``uq_delivery_attempt``) — ниг. поён.

*** ЧАРО САНҶИШИ ИДЕМПОТЕНТӢ АЗ ``exists()`` БА ``IntegrityError`` ГУЗАШТ ***

Коди пештара чунин буд::

    if DeliveryAttempt.objects.filter(...).exists():   # (A)
        return "already_sent"
    DeliveryAttempt.objects.create(...)                # (B)

Байни (A) ва (B) ҳеҷ қулф нест. Ду worker (ё як worker бо ``acks_late`` пас аз
барқароршавии брокер) ҳарду аз (A) мегузаштанд ва ҳарду мактуб мефиристоданд —
муштарӣ ду нусхаи ҳамон огоҳиномаро мегирифт. Ҳоло база худаш қарор медиҳад:
``UniqueConstraint(notification, channel, attempt)`` бозандаро бо
``IntegrityError`` рад мекунад ва вай БЕ фиристодан бармегардад. Санҷиши
``exists()`` ҳамчун роҳи КӮТОҲ (кам кардани кор) мемонад, вале дигар ягона
ҳимоя нест.

*** ЧАРО ДАРВОЗА БО ``import``-и МУЛОИМ ГИРИФТА МЕШАВАД ***

``services_gate`` дар мавҷи параллел навишта мешавад. Агар task онро ҳамчун
import-и сахти сатҳи модул мегирифт, набудани файл ТАМОМИ registry-и Celery-и
аппро меафтонд (``autodiscover`` ``tasks.py``-ро import мекунад) — яъне як
файли нарасида ҳамаи вазифаҳои даврии огоҳиномаро мекушт. Бо ``import``-и
дарунӣ ва fallback рафтори пештара нигоҳ дошта мешавад ва васлшавӣ худ ба худ
рӯй медиҳад, ҳамин ки модул пайдо шавад.

*** §W1-A: ДУ ҚАБАТИ ТАЪХИР ВА ЧАРО МАҲЗ ДУ ***

Дарвоза лаҳзаи ``defer_until``-ро аз §W0-A боз ҳисоб мекард ва ҳеҷ кас онро
ИҶРО намекард — паёми соати 23:00 сатри ``failed`` мегирифт ва ҳеҷ гоҳ
намерафт. Акнун ду қабат кор мекунад ва ҳарду ҲАТМианд:

1. ``release_deferred_delivery`` бо ``eta`` — роҳи АСОСӢ ва дақиқ (паём маҳз
   дар лаҳзаи басташавии тиреза меравад).
2. ``flush_deferred_deliveries`` ҳар ``DEFERRED_FLUSH_MINUTES`` дақиқа —
   МУДОФИАИ ДУЮМ. ``eta`` дар БРОКЕР зиндагӣ мекунад ва restart-и Redis (ё
   ``acks_late`` + куштани worker) онро гум мекунад; ҳақиқат бошад дар БАЗА
   аст (``DeliveryAttempt.scheduled_for``). Ҳамон қарори
   ``sweep_webhook_retries``-и Phase 12 — ва он ҷо маҳз ҳамин камбудӣ дар QA-и
   зинда ошкор шуд.

*** ЧАРО ФЛЕШ ДАРВОЗАРО АЗ НАВ МЕСАНҶАД ***

Байни лаҳзаи таъхир ва лаҳзаи фиристодан соатҳо мегузарад. Дар ҳамин муддат
корбар метавонад маҳз ҳамон каналро хомӯш кунад (аксар вақт маҳз аз сабаби
паёми шабона!). Фиристодани паёми «аллакай қарор додашуда» баъд аз он ба
корбар мегуфт, ки тугмаи хомӯшкунӣ кор намекунад — яъне ҳамон дурӯғи UI, ки
§W0-A онро баст. Аз ин рӯ қарор ҳангоми ФИРИСТОДАН гирифта мешавад, на
ҳангоми навбатгузорӣ.
"""

from __future__ import annotations

import datetime as dt
import logging
from typing import Any, Final

from celery import shared_task
from django.conf import settings
from django.core.mail import send_mail
from django.db import models, transaction
from django.utils import timezone

from . import services_delivery as delivery
from .channels import get_channel

log = logging.getLogger("buildhub.notifications")

__all__ = [
    "flush_deferred_deliveries",
    "purge_notifications",
    "release_deferred_delivery",
    "send_invitation_email",
    "send_notification",
]

#: Пешфарзи retention, агар setting набошад — ниг. ``purge_notifications``.
DEFAULT_RETENTION_DAYS: Final = 90


# =============================================================================
# 1. Таҳвил
# =============================================================================
def _gate_decision(notification: Any, channel: str) -> tuple[bool, str, dt.datetime | None]:
    """``(иҷозат, сабаб, лаҳзаи таъхир)`` аз дарвозаи розигӣ/танзимот.

    *** НУҚТАИ ВАСЛ ***

    Ягона ҷоест, ки ин task дар бораи дарвоза медонад. Агар модул ҳанӯз
    набошад (ё интерфейси интизориро надошта бошад), рафтори ПЕШТАРА
    бармегардад — «иҷозат аст» — то мавҷи параллел таҳвилро наафтонад. Ин
    fail-OPEN аст ва қасдан: то пайдо шудани дарвоза ҳеҷ огоҳинома набояд гум
    шавад. Пас аз васлшавӣ қарорро ҳамеша дарвоза мегирад.

    ``defer_until`` қимати СЕЮМ аст ва маҳз он фарқи «рад» ва «дертар»-ро
    мегӯяд: бе он ҳар ду ҳолат ``failed`` мешуданд ва паёми шабона абадӣ гум
    мешуд — қарзи ошкори §W0-A.
    """
    try:
        from . import services_gate
    except ImportError:  # pragma: no cover — то васлшавии мавҷи параллел
        return True, "", None
    resolve = getattr(services_gate, "resolve_channels", None)
    decision_for = getattr(services_gate, "decision_for", None)
    if resolve is None or decision_for is None:  # pragma: no cover — интерфейси дигар
        return True, "", None
    # Категория аз ХУДИ сатр гирифта мешавад (``data["category"]`` ё харитаи
    # навъ) — вагарна даъвати дуюми дарвоза паёми ҲАТМИРО ``OPERATIONAL``
    # мехонд ва бо чекбокси хомӯши корбар мебаст. Ниг. ``CATEGORY_DATA_KEY``.
    category_of = getattr(services_gate, "category_of", None)
    category = category_of(notification) if category_of is not None else None
    try:
        decisions = resolve(
            company=notification.company,
            recipient=notification.recipient,
            notification_type=notification.type,
            **({"category": category} if category else {}),
        )
    except Exception:  # pragma: no cover — дарвоза ҳеҷ гоҳ таҳвилро намеафтонад
        log.warning("notification_gate_failed", extra={"event": "notification_gate_failed"})
        return True, "", None
    decision = decision_for(decisions, channel)
    if decision is None:  # pragma: no cover — канали берун аз рӯйхати дарвоза
        return True, "", None
    if getattr(decision, "allowed", False):
        return True, "", None
    return (
        False,
        getattr(decision, "reason", "") or "gate_denied",
        getattr(decision, "defer_until", None),
    )


def _next_attempt_number(notification: Any, channel: str) -> int:
    """Рақами кӯшиши навбатӣ барои ин ҷуфти (огоҳинома, канал).

    Аз ХУДИ ҷадвал гирифта мешавад, на аз ``self.request.retries``: ҳисобкунаки
    Celery дар БРОКЕР зиндагӣ мекунад ва пас аз restart ба сифр бармегардад —
    яъне кӯшиши сеюм худро «якум» эълон мекарда, ба ``uq_delivery_attempt``
    мезад ва ҳамчун ``duplicate`` хомӯшона мемурд.
    """
    from .models import DeliveryAttempt

    last = DeliveryAttempt.objects.filter(notification=notification, channel=channel).aggregate(
        top=models.Max("attempt")
    )["top"]
    return int(last or 0) + 1


def _enqueue_retry(notification_id: str, channel: str, attempt: int, delay: int) -> None:
    """Кӯшиши навбатиро мепартояд; нокомии брокер таҳвилро намеафтонад.

    Функсияи ҶУДО (на даъвати мустақими ``apply_async``) қасдан аст — ҳамон
    намунаи ``tasks_webhook._enqueue_retry``: он ягона нуқтаи васл бо брокер
    мешавад ва тест метавонад маҳз ҳаминро иваз кунад, бе ба Celery даст
    расондан.
    """
    try:
        send_notification.apply_async(
            args=[str(notification_id), channel], kwargs={"attempt": attempt}, countdown=delay
        )
    except Exception:  # pragma: no cover — брокер дастнорас
        log.warning(
            "notification_retry_enqueue_failed",
            extra={"notification_id": str(notification_id), "channel": channel},
        )


def _enqueue_release(attempt_id: Any, eta: dt.datetime | None) -> None:
    """Озодкунии сатри ``deferred``-ро ба лаҳзаи ``eta`` мегузорад.

    Нокомии ин даъват ХАТАРНОК нест ва маҳз барои ҳамин ду қабат сохта шуд:
    сатри ``deferred`` дар база мемонад ва ``flush_deferred_deliveries`` онро
    ҳадди аксар пас аз ``DEFERRED_FLUSH_MINUTES`` дақиқа мегирад.
    """
    try:
        release_deferred_delivery.apply_async(args=[str(attempt_id)], eta=eta)
    except Exception:  # pragma: no cover — брокер дастнорас
        log.warning("notification_defer_enqueue_failed", extra={"attempt_id": str(attempt_id)})


@shared_task(
    bind=True,
    name="apps.notifications.tasks.send_notification",
    queue="notifications",
    acks_late=True,
)
def send_notification(
    self, notification_id: str, channel: str = "email", attempt: int | None = None
) -> str:
    """Огоҳиномаро аз як канал мефиристад ва кӯшишро сабт мекунад.

    Ҳамаи роҳҳои бозгашт сатри УСТУВОР медиҳанд (``missing``,
    ``unknown_channel``, ``channel_unavailable``, ``blocked:<сабаб>``,
    ``deferred``, ``already_sent``, ``duplicate``, ``sent``, ``skipped_demo``,
    ``failed:<код>``, ``retry_scheduled:<код>``) — онҳо ба тест ва ба метрика
    мераванд, бинобар ин матни озод ин ҷо нест.

    *** ЧАРО ``autoretry_for`` БАРДОШТА ШУД ***

    Он танҳо ба ИСТИСНО вокуниш мекунад, дар ҳоле ки акнун ҳеҷ истисно аз
    қабати таҳвил берун намебарояд (§PII — ниг. ``services_delivery``). Илова
    бар ин ``autoretry`` доимӣ ва гузарандаро фарқ намекард: суроғаи нодуруст
    панҷ маротиба такрор мешуд. Ҷадвали такрор акнун ошкор аст ва аз ҶАДВАЛИ
    БАЗА (``DeliveryAttempt.attempt``) ҳисоб мешавад, на аз ҳисобкунаки брокер.
    """
    from .models import DeliveryAttempt, Notification

    notification = Notification.all_objects.filter(id=notification_id).first()
    if notification is None:
        return "missing"

    definition = get_channel(channel)
    if definition is None:
        # Хатои барномасозист: коди канал берун аз реестр. Сатри ``sent``-и
        # дурӯғ навишта намешавад ва такрор низ маъно надорад.
        log.warning("notification_channel_unknown", extra={"event": "notification_channel_unknown"})
        return "unknown_channel"
    if not definition.is_available:
        # Канал дар ин насб кор намекунад (``ConsoleSmsAdapter``, консоли
        # почта дар истеҳсол). Кӯшиш ҳамчун ``failed`` сабт мешавад, на
        # хомӯшона партофта: маҳз ҳамин сатр ба маъмур мегӯяд, ки чаро
        # муштарӣ чизе нагирифт.
        delivery.record_blocked(notification, channel, delivery.ErrorCode.CHANNEL_UNAVAILABLE)
        return "channel_unavailable"

    allowed, reason, defer_until = _gate_decision(notification, channel)
    if not allowed:
        if defer_until is not None:
            # ТАЪХИР, на рад: сатр аввал ба база меравад (ҳақиқати
            # барқароршаванда), баъд ``eta`` — ниг. docstring-и модул.
            row = delivery.record_deferred(notification, channel, defer_until)
            if row is not None and row.status == DeliveryAttempt.Status.DEFERRED:
                _enqueue_release(row.pk, defer_until)
            return "deferred"
        delivery.record_blocked(notification, channel, reason)
        return f"blocked:{reason}"

    # Роҳи КӮТОҲ (на ягона ҳимоя — ниг. docstring-и модул).
    if DeliveryAttempt.objects.filter(
        notification=notification, channel=channel, status=DeliveryAttempt.Status.SENT
    ).exists():
        return "already_sent"

    number = int(attempt) if attempt else _next_attempt_number(notification, channel)
    try:
        row = delivery.deliver(notification, channel, attempt=number)
    except delivery.DeliveryRaceLost:
        # Worker-и дигар маҳз ҳамин кӯшишро аллакай гирифт —
        # ``uq_delivery_attempt`` мусобиқаро ҳал кард. БЕ фиристодан бармегардем.
        return "duplicate"
    return _after_attempt(notification_id, channel, row)


def _after_attempt(notification_id: str, channel: str, row: Any) -> str:
    """Натиҷаи кӯшишро ба сатри устувор табдил медиҳад ва такрорро мегузорад."""
    from .models import DeliveryAttempt

    if row.status == DeliveryAttempt.Status.SENT:
        return "sent"
    if row.status == DeliveryAttempt.Status.SKIPPED_DEMO:
        return "skipped_demo"
    code = row.error_code or delivery.ErrorCode.UNEXPECTED
    if delivery.is_retryable(code) and row.attempt < delivery.max_attempts():
        _enqueue_retry(
            notification_id, channel, row.attempt + 1, delivery.next_delay_seconds(row.attempt)
        )
        return f"retry_scheduled:{code}"
    return f"failed:{code}"


# =============================================================================
# 1б. Таъхири соатҳои хомӯшӣ — иҷрои ваъдаи ``defer_until``
# =============================================================================
@shared_task(
    name="apps.notifications.tasks.release_deferred_delivery",
    queue="notifications",
    acks_late=True,
)
def release_deferred_delivery(attempt_id: str) -> str:
    """Як сатри ``deferred``-ро озод мекунад — БО САНҶИШИ АЗ НАВИ ДАРВОЗА.

    Ҳам роҳи ``eta`` ва ҳам ``flush_deferred_deliveries`` маҳз ба ҳамин ҷо
    меоянд: қоидаи озодкунӣ ЯК нусха дорад.

    Се қарори имконпазир:

    * дарвоза акнун иҷозат медиҳад → ҳамон сатр (на сатри НАВ) ба ``sent``/
      ``failed`` мебарояд. Сатри нав сохта намешавад, вагарна як паём ду
      «кӯшиши 1» мегирифт ва журнал дурӯғ мегуфт;
    * ҳанӯз соати хомӯшист (тиреза кӯчид) → ``scheduled_for`` нав мешавад ва
      сатр ``deferred`` мемонад. Task-и нав ин ҷо партофта НАМЕШАВАД: флеши
      даврӣ онро мегирад, ва маҳз бо ҳамин ҳалқаи беохири ``eta`` → ``eta``
      пешгирӣ мешавад;
    * корбар каналро хомӯш кард → сатр ``failed`` бо сабаби дарвоза. Маҳз ин
      ҳолат сабаби вуҷуди ин санҷиш аст.
    """
    from .models import DeliveryAttempt

    now = timezone.now()
    with transaction.atomic():
        row = (
            DeliveryAttempt.objects.select_related("notification")
            .select_for_update(skip_locked=True, of=("self",))
            .filter(pk=attempt_id, status=DeliveryAttempt.Status.DEFERRED)
            .first()
        )
        if row is None:
            # Аллакай озод шуд (ё худи огоҳинома ҳазф гардид) — такрори task
            # набояд ҳамон паёмро дубора фиристад.
            return "skipped"
        if row.scheduled_for is not None and row.scheduled_for > now:
            # ``eta`` пеш аз вақт омад (каҷии соати worker) — фиристодан дар
            # дохили тиреза маҳз ҳамон чизест, ки таъхир пешгирӣ мекунад.
            return "not_due"

        notification = row.notification
        allowed, reason, defer_until = _gate_decision(notification, row.channel)
        if not allowed:
            if defer_until is not None:
                row.scheduled_for = defer_until
                row.save(update_fields=["scheduled_for", "updated_at"])
                return "deferred"
            row.status = DeliveryAttempt.Status.FAILED
            row.error_code = str(reason)[:80]
            row.failed_at = now
            row.scheduled_for = None
            row.save(
                update_fields=["status", "error_code", "failed_at", "scheduled_for", "updated_at"]
            )
            return f"blocked:{reason}"

        finished = delivery.deliver(notification, row.channel, row=row)
    return _after_attempt(str(notification.pk), row.channel, finished)


@shared_task(name="apps.notifications.tasks.flush_deferred_deliveries", queue="notifications")
def flush_deferred_deliveries(limit: int | None = None) -> dict[str, int]:
    """Сатрҳои ``deferred``-и «вақташон расида»-ро озод мекунад — МУДОФИАИ ДУЮМ.

    Ниг. docstring-и модул: ҳақиқат дар БАЗА аст, на дар брокер. ``limit`` як
    иҷроро маҳдуд мекунад, то флеш худаш ба тӯфони task табдил наёбад —
    боқимонда дар иҷрои навбатӣ мегирад.
    """
    from .models import DeliveryAttempt

    batch = int(limit or 500)
    now = timezone.now()
    ids = list(
        DeliveryAttempt.objects.filter(
            status=DeliveryAttempt.Status.DEFERRED, scheduled_for__lte=now
        )
        .order_by("scheduled_for")
        .values_list("pk", flat=True)[:batch]
    )
    for attempt_id in ids:
        try:
            release_deferred_delivery.apply_async(args=[str(attempt_id)])
        except Exception:  # pragma: no cover — брокер дастнорас
            log.warning("notification_flush_enqueue_failed", extra={"attempt_id": str(attempt_id)})
    if ids:
        log.info("notification_deferred_flush", extra={"released": len(ids)})
    return {"released": len(ids)}


#: Матни даъвати КОРМАНД дар ҳар се забони маҳсулот.
#:
#: *** ЧАРО ИН ЛУҒАТ ПАЙДО ШУД ***
#: Матн танҳо тоҷикӣ буд, дар ҳоле ки ``portal.notifications.INVITE_EMAIL_TEXTS``
#: (даъвати МУШТАРӢ) аллакай се забон дошт. Ду даъвати ҳамсоя ду рафтори гуногун
#: медоданд: муштарии русзабон номаи русӣ мегирифт, вале КОРМАНДи ҳамон ширкат —
#: тоҷикӣ. Ин ҷо ҳамон намуна такрор мешавад, на нусхаи нав.
#:
#: 【ЧАРО ДУ ШАКЛ】``link`` ва ``token``: агар ``INVITATION_URL_BASE`` танзим
#: нашуда бошад, линк сохта намешавад ва матни дуюм (токени хом) меравад —
#: ҳамон ду шоха, ки пеш аз ин бо даст навишта мешуданд.
INVITATION_EMAIL_TEXTS: dict[str, dict[str, str]] = {
    "tg": {
        "subject": "Даъват ба BuildHub",
        "link": "Салом!\n\n"
        "Шумо ба ширкати «{company}» дар BuildHub даъват шудед.\n"
        "Барои қабули даъват ба ин истинод гузаред:\n\n"
        "{link}\n\n"
        "Истинод то {expires} эътибор дорад ва ТАНҲО ЯК БОР кор мекунад.\n"
        "Агар шумо ин даъватро интизор набудед, ин номаро нодида гиред.\n",
        "token": "Шумо ба ширкати «{company}» дар BuildHub даъват шудед.\n"
        "Токени даъват: {token}\n"
        "Ин токен то {expires} эътибор дорад.",
    },
    "ru": {
        "subject": "Приглашение в BuildHub",
        "link": "Здравствуйте!\n\n"
        "Вас пригласили в компанию «{company}» в BuildHub.\n"
        "Чтобы принять приглашение, перейдите по ссылке:\n\n"
        "{link}\n\n"
        "Ссылка действует до {expires} и срабатывает ТОЛЬКО ОДИН раз.\n"
        "Если вы не ожидали этого приглашения, просто проигнорируйте письмо.\n",
        "token": "Вас пригласили в компанию «{company}» в BuildHub.\n"
        "Токен приглашения: {token}\n"
        "Токен действует до {expires}.",
    },
    "en": {
        "subject": "Your BuildHub invitation",
        "link": "Hello,\n\n"
        "You have been invited to {company} on BuildHub.\n"
        "Follow this link to accept the invitation:\n\n"
        "{link}\n\n"
        "The link is valid until {expires} and works ONCE only.\n"
        "If you were not expecting this invitation, please ignore this email.\n",
        "token": "You have been invited to {company} on BuildHub.\n"
        "Invitation token: {token}\n"
        "The token is valid until {expires}.",
    },
}


def _invitation_locale(invitation: Any) -> str:
    """Забони ГИРАНДАи даъват.

    Даъватшуда ҳанӯз узви ширкат нест, вале ҳисоби BuildHub дошта метавонад
    (кормандеро, ки аллакай дар ширкати дигар кор мекунад, даъват мекунанд).
    Дар он ҳолат интихоби ОШКОРи худи ӯ (``User.preferred_language``) аз
    тахмини ширкат боло меистад — ҳамон тартиби
    ``common.locale.locale_for_recipient``. Агар ҳисоб набошад, забони ширкати
    ДАЪВАТКУНАНДА мемонад: ин ягона сигнали мавҷуда аст ва аз пешфарзи кӯр
    беҳтар мебошад.
    """
    from django.contrib.auth import get_user_model

    from apps.common.locale import locale_for_recipient

    user = get_user_model().objects.filter(email=invitation.email).first()
    return locale_for_recipient(user=user, company=invitation.company)


@shared_task(name="apps.notifications.tasks.send_invitation_email", queue="notifications")
def send_invitation_email(invitation_id: str, raw_token: str) -> str:
    from apps.memberships.models import Invitation
    from apps.memberships.services import build_invitation_url

    invitation = Invitation.all_objects.filter(id=invitation_id).first()
    if invitation is None or not invitation.email:
        # 【ЧАРО ИН ҶО ЛОГ ҲАСТ】То Phase 18 ин роҳ ХОМӮШ буд ва `"skipped"`
        # ҳамчун натиҷаи муқаррарӣ баста мешуд. Дар амал маҳз ҳамин ҷо даъвати
        # гумшуда мемурд: `.delay()` пеш аз commit партофта мешуд ва worker
        # сатрро намеёфт. Celery «муваффақ» сабт мекард ва ҳеҷ кас намедонист.
        log.warning(
            "invitation_email_skipped",
            extra={"event": "invitation_email_skipped", "task_id": invitation_id},
        )
        return "skipped"
    # *** ЧАРО ДАР МАКТУБ ЛИНК АСТ, НА ТОКЕН (Phase 19) ***
    #
    # То ин ҷо матн ҳамагӣ «Токени даъват: <32 аломати тасодуфӣ>» буд. Гиранда
    # сатреро мегирифт, ки бо он ҳеҷ кор карда наметавонист: на саҳифае номбар
    # мешуд, на роҳе. Backend-и қабул (`POST /invitations/accept/`) пурра кор
    # мекард — вале ҳеҷ кас ба он расида наметавонист, ва маҳз ҳамин ҷо ҳалқаи
    # «ширкат дастаи худро ҷамъ мекунад» канда мешуд.
    #
    # 【ЧАРО НОМИ ШИРКАТ ВА МӮҲЛАТ ҲАМРОҲАНД】Гиранда бояд пеш аз клик ду саволро
    # ҷавоб диҳад: «ин киро даъват мекунад» ва «то кай вақт дорам». Бе онҳо линки
    # бегона дар қуттии почта аз ҳар паёми фишинг фарқ надошт.
    link = build_invitation_url(raw_token)
    expires = timezone.localtime(invitation.expires_at).strftime("%d.%m.%Y %H:%M")
    texts = INVITATION_EMAIL_TEXTS[_invitation_locale(invitation)]
    if link:
        body = texts["link"].format(company=invitation.company.name, link=link, expires=expires)
    else:
        # Асос танзим нашудааст. Дар production ин ғайриимкон аст (оғоз баста
        # мешавад), вале даъват набояд тамоман гум шавад — токени хом мемонад,
        # ва log-и ошкор ин ҳолатро аз хомӯшӣ мебарорад.
        log.error(
            "invitation_url_base_missing",
            extra={"event": "invitation_url_base_missing", "setting": "INVITATION_URL_BASE"},
        )
        body = texts["token"].format(
            company=invitation.company.name, token=raw_token, expires=expires
        )
    # *** ЧАРО НАТИҶАИ `send_mail` ХОНДА МЕШАВАД ***
    #
    # Бо `fail_silently=True` нокомии SMTP истисно НАМЕПАРТОЯД — `send_mail`
    # танҳо `0` бармегардонад. То Phase 18 ин қимат партофта мешуд ва task дар
    # ҳар ҳол `"sent"` мегуфт. Яъне «фиристода шуд»-и он ҳеҷ маъное надошт:
    # хомӯшии Mailpit/SMTP ҳамон натиҷаро медод, ки таҳвили муваффақ.
    #
    # `fail_silently` нигоҳ дошта мешавад (як мактуби нафиристода набояд
    # ҷараёни даъватро бишиканад), вале акнун натиҷа РОСТ гуфта мешавад.
    try:
        delivered = send_mail(
            texts["subject"],
            body,
            settings.DEFAULT_FROM_EMAIL,
            [invitation.email],
            fail_silently=True,
        )
    except Exception:  # pragma: no cover
        return "failed"
    if not delivered:
        log.warning(
            "invitation_email_not_delivered",
            extra={"event": "invitation_email_not_delivered", "task_id": invitation_id},
        )
        return "failed"
    return "sent"


# =============================================================================
# 2. Retention
# =============================================================================
@shared_task(name="apps.notifications.tasks.purge_notifications", queue="maintenance")
def purge_notifications(days: int | None = None, batch_size: int = 1000) -> dict[str, Any]:
    """Огоҳиномаҳои ХОНДАШУДАИ кӯҳнаро ҳазф мекунад.

    *** ЧАРО RETENTION ИН ҶО ФАЪОЛ АСТ, ДАР ҲОЛЕ КИ ``FILE_RETENTION_ENABLED``
    ВА ``AUDIT_RETENTION_ENABLED`` ПЕШФАРЗ ХОМӮШАНД ***

    Он ду ҳуҷҷатанд: файл моликияти мизоҷ аст ва журнали аудит далели ҳуқуқӣ —
    ҳазфи худкори онҳо бояд қарори ОШКОРи соҳиб бошад. Огоҳинома на якест ва
    на дигар: он НУСХАИ сигнал аст. Далели аслӣ дар ҷадвали домен мемонад
    (вазифа, ҳисобнома, санҷиш) ва сатри «ба шумо гуфта шуд» пас аз се моҳ ба
    ҳеҷ кас лозим нест. Дар айни замон маҳз ҳамин ҷадвал аз ҳама зудтар
    мерӯяд: як ширкат бо 50 корманд ва 20 рӯйдод дар як рӯз = 1000 сатр/рӯз, ва
    он ба ҲАР дархости рӯйхати огоҳинома дахл мекунад.

    *** ЧАРО САТРИ НОХОНДА ҲЕҶ ГОҲ ҲАЗФ НАМЕШАВАД ***

    Ин ягона қоидаи ҚАТЪИИ ин вазифа аст. Огоҳиномаи нохондаи кӯҳна маънои
    «корбар ин корро ҳанӯз надидааст»-ро дорад: рухсатии дароз, корманди
    навбаромада, вазифаи фаромӯшшуда. Ҳазфи он ба корбар мегуфт, ки ҳама чиз
    хуб аст — дар ҳоле ки коре бе назорат мондааст. Ҳадди синну сол ба сатри
    нохонда ТАТБИҚ НАМЕШАВАД, ҳатто агар он аз ``retention`` кӯҳнатар бошад.

    Ҳазф порча-порча меравад — ҳамон намунаи ``purge_webhook_deliveries``: як
    ``DELETE``-и азим ҷадвалро дар PostgreSQL қулф мекард.
    """
    from .models import Notification

    retention = int(
        days
        if days is not None
        else getattr(settings, "NOTIFICATION_RETENTION_DAYS", DEFAULT_RETENTION_DAYS)
    )
    if retention <= 0:
        return {"retention_days": retention, "deleted": 0, "reason": "invalid_retention_days"}

    cutoff = timezone.now() - dt.timedelta(days=retention)
    # ``all_objects`` қасдан: сатри нарм-нестшуда низ ҷои воқеиро дар ҷадвал
    # мегирад ва ҳадафи retention маҳз БАЙТҲО мебошанд, на намоён будан.
    queryset = Notification.all_objects.filter(
        status=Notification.Status.READ, created_at__lt=cutoff
    )
    deleted = 0
    while True:
        ids = list(queryset.values_list("pk", flat=True)[:batch_size])
        if not ids:
            break
        # ``delete()`` ҷамъи ҲАМАИ сатрҳои каскадиро медиҳад (аз ҷумла
        # ``DeliveryAttempt``), бинобар ин рақами он ба «чанд огоҳинома рафт»
        # ҷавоб намедиҳад — мо худи порчаро мешуморем.
        Notification.all_objects.filter(pk__in=ids).delete()
        deleted += len(ids)
        if len(ids) < batch_size:
            break
    log.info("notification_purge", extra={"deleted": deleted, "retention_days": retention})
    return {"retention_days": retention, "deleted": deleted, "cutoff": cutoff.isoformat()}
