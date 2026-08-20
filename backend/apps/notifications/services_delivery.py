"""Фиристодани ВОҚЕӢ: як кӯшиши таҳвил ва тамоми ҳақиқати он (Phase 14, §W1-A).

*** МАСЪАЛАЕ, КИ ИН МОДУЛ ҲАЛ МЕКУНАД ***

То ин мавҷ худи фиристодан дар ``tasks.send_notification`` бо чор сатр
навишта шуда буд: ``send_mail(...)`` ва ``get_sms_adapter().send(...)``. Аз ин
се камбудии ҷиддӣ бармеомад:

1. **«Фиристода шуд»-и ДУРӮҒ.** ``ConsoleSmsAdapter`` ва почтаи консолӣ
   ``True`` бармегардонанд ва ҳеҷ паём намефиристанд. Сатри ``sent`` навишта
   мешуд ва саволи «чаро муштарӣ нагирифт?» ҷавоби техникии ГАЛАТ мегирифт.
   Акнун чунин канал ``skipped_demo`` мегирад — ниг. ``DeliveryAttempt.Status``.
2. **Такрори кӯр.** Ҳар истисно якхела коркард мешуд. Суроғаи НОДУРУСТ
   (``550 unknown user``) панҷ маротиба такрор мешуд — панҷ маротиба ҳамон
   ҷавоб, панҷ маротиба зарар ба обрӯи домени фиристанда. Ва баръакс: қатъии
   лаҳзавии SMTP умуман ҳамон рафторро мегирифт ва фарқ надошт.
3. **PII дар журнал.** ``str(exc)``-и ``SMTPRecipientsRefused`` суроғаи
   гирандаро АЙНАН дар бар мегирад (``{'ali@example.com': (550, ...)}``).
   Ҳар ``log.warning(str(exc))`` ё ҳар traceback-и ба берун паридаистода
   маълумоти шахсиро ба журнали хидматӣ (ва аксар вақт ба системаи беруна)
   мебурд.

*** ҚОИДАИ ЯГОНА: ИСТИСНО АЗ ИН МОДУЛ БЕРУН НАМЕБАРОЯД ***

``deliver()`` ҳеҷ гоҳ истиснои қабати провайдерро намепартояд. Ин на «фурӯ
бурдани хато», балки талаби §PII аст: истиснои бароянда ба traceback-и Celery
меафтад ва traceback матни истисноро — яъне суроға ва ҷавоби сервер — айнан
чоп мекунад. Ба ҷои он ҳар нокомӣ ба КОДИ УСТУВОР табдил меёбад
(``DeliveryError``), ба ``DeliveryAttempt.error_code`` менишинад ва
даъваткунанда аз ``is_retryable`` мефаҳмад, ки бо он чӣ кор кунад.

*** ЧАРО «4xx ФАВРАН ҚАТЪ»-и ТАЛАБОТ ДАР SMTP МАҲЗ 5xx АСТ ***

Талаботи мавҷ мегӯяд: «``4xx``-и SMTP (масалан суроғаи нодуруст) фавран қатъ».
Нияти он равшан аст — суроғаи нодуруст набояд такрор шавад — вале рақамгузории
SMTP аз HTTP БАРЪАКС аст ва ин ҷои маъмултарини хато мебошад:

* дар HTTP ``4xx`` = хатои мизоҷ = доимӣ, ``5xx`` = хатои сервер = гузаранда;
* дар SMTP (RFC 5321) ``4xx`` = **transient negative** (greylisting, навбати
  пур, «баъдтар кӯшиш кун»), ``5xx`` = **permanent** (``550 unknown user`` —
  маҳз ҳамон «суроғаи нодуруст»-и талабот).

Агар мо рақамро айнан мегирифтем, натиҷа комилан баръакс мешуд: greylisting
(``450``) — усули аз ҳама паҳншудаи зиддиспам — таҳвилро ФАВРАН мекушт, ва
суроғаи нестро (``550``) мо панҷ маротиба такрор мекардем. Аз ин рӯ ин ҷо
маънои SMTP амал мекунад ва НИЯТИ талабот пурра иҷро мешавад:
``SMTPRecipientsRefused``/``5xx`` → ФАВРАН қатъ, ``4xx``/қатъии пайваст →
такрор.

*** ЧАРО ``templates.send_email`` МУСТАҚИМ ДАЪВАТ НАМЕШАВАД ***

``render_email`` маҳз аз реестри ЯГОНАИ қолаб (``templates.py``) гирифта
мешавад — ҳамон талаботи мавҷ. Вале ``templates.send_email`` истиснои SMTP-ро
ФУРӮ мебарад ва танҳо ``bool`` бармегардонад; бо он тасниф кардани «доимӣ ё
гузаранда» умуман имконнопазир мешуд — яъне ҳамон камбудии №2-и боло аз дари
дигар бармегашт. Аз ин рӯ render аз реестр меояд, худи фиристодан бошад бо
``send_mail(fail_silently=False)`` меравад ва истисно ҳамин ҷо тасниф мешавад.
"""

from __future__ import annotations

import logging
import random
import smtplib
from dataclasses import dataclass
from typing import Any, Final

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from .channels import ChannelCode, get_channel

log = logging.getLogger("buildhub.notifications")

__all__ = [
    "BACKOFF_SCHEDULE",
    "PERMANENT_CODES",
    "TRANSIENT_CODES",
    "DeliveryError",
    "DeliveryRaceLost",
    "ErrorCode",
    "claim_attempt",
    "deliver",
    "is_retryable",
    "max_attempts",
    "next_delay_seconds",
    "record_blocked",
    "record_deferred",
]


class ErrorCode:
    """Кодҳои УСТУВОРи нокомӣ — ба база, ба метрика ва ба тест мераванд.

    Матни истисно ҳеҷ гоҳ ба ин ҷо намерасад: он метавонад суроға ва ҷавоби
    сервери почтаро айнан такрор кунад (§PII), ва тағйири матн дар версияи нави
    китобхона таҳлили таърихиро мешикаст.
    """

    #: Канал дар ин насб намоишӣ аст — ҳеҷ паёми воқеӣ нарафт.
    CHANNEL_DEMO: Final = "channel_demo"
    #: Канал дар ин насб умуман кор намекунад.
    CHANNEL_UNAVAILABLE: Final = "channel_unavailable"
    #: Гиранда суроғаи почта надорад.
    NO_EMAIL: Final = "recipient_no_email"
    #: Гиранда рақами телефон надорад.
    NO_PHONE: Final = "recipient_no_phone"
    #: Сервери почта гирандаро РАД кард (``550``) — суроға вуҷуд надорад.
    SMTP_RECIPIENT_REFUSED: Final = "smtp_recipient_refused"
    #: Сервер ФИРИСТАНДАРО рад кард — танзимоти МО хато аст, на суроғаи мизоҷ.
    SMTP_SENDER_REFUSED: Final = "smtp_sender_refused"
    #: Эътимоднома қабул нашуд — такрор ҳеҷ гоҳ ёрӣ намедиҳад.
    SMTP_AUTH_FAILED: Final = "smtp_auth_failed"
    #: Ҷавоби доимии ``5xx`` (ғайр аз ду ҳолати боло).
    SMTP_PERMANENT: Final = "smtp_permanent"
    #: Ҷавоби ГУЗАРАНДАИ ``4xx`` — greylisting, навбати пур.
    SMTP_TRANSIENT: Final = "smtp_transient"
    #: Пайваст барқарор нашуд ё канда шуд.
    SMTP_CONNECTION: Final = "smtp_connection"
    #: Дарвозаи SMS паёмро қабул накард (``send`` ``False`` дод).
    SMS_REJECTED: Final = "sms_rejected"
    #: Хатои ношинос — ниг. ``is_retryable``.
    UNEXPECTED: Final = "unexpected_error"


#: Кодҳое, ки такрор ҳеҷ гоҳ ислоҳ намекунад.
PERMANENT_CODES: Final[frozenset[str]] = frozenset(
    {
        ErrorCode.CHANNEL_DEMO,
        ErrorCode.CHANNEL_UNAVAILABLE,
        ErrorCode.NO_EMAIL,
        ErrorCode.NO_PHONE,
        ErrorCode.SMTP_RECIPIENT_REFUSED,
        ErrorCode.SMTP_SENDER_REFUSED,
        ErrorCode.SMTP_AUTH_FAILED,
        ErrorCode.SMTP_PERMANENT,
    }
)

#: Кодҳое, ки такрорро сазоворанд.
#:
#: Рӯйхат ОШКОР аст ва «ҳама чизи боқимонда» ба он намеафтад: коди ношинос
#: (``unexpected_error``) одатан хатои БАРНОМАСОЗӢ аст ва панҷ маротиба такрори
#: он танҳо панҷ маротиба ҳамон traceback-ро медиҳад.
TRANSIENT_CODES: Final[frozenset[str]] = frozenset(
    {
        ErrorCode.SMTP_TRANSIENT,
        ErrorCode.SMTP_CONNECTION,
        ErrorCode.SMS_REJECTED,
    }
)

#: Фосила пас аз кӯшиши 1, 2, 3, 4 (сония): 1д, 5д, 30д, 2с.
#:
#: 【ЧАРО АЗ ҶАДВАЛИ WEBHOOK КӮТОҲТАР】``BACKOFF_SCHEDULE``-и
#: ``tasks_webhook`` бо 6 соат тамом мешавад: рӯйдоди интегратсия факти
#: устувор аст ва пас аз як шаб ҳам арзиши худро нигоҳ медорад. Огоҳинома
#: бошад ба ВАҚТ баста аст — «мӯҳлат пагоҳ мегузарад» пас аз шаш соат
#: маънои дигар дорад. Ҷамъан ~2.6 соат: тирезаи кофӣ барои қатъии SMTP ва
#: дар айни ҳол на он қадар дароз, ки паём кӯҳна расад.
BACKOFF_SCHEDULE: Final[tuple[int, ...]] = (60, 300, 1800, 7200)

#: ±20% пароканда — ҳамон далели ``tasks_webhook``: сад таҳвили як қатъӣ
#: набояд дар як сония якҷоя ба ҳамон сервер баргарданд.
JITTER_RATIO: Final = 0.2

#: Пешфарзи такрор, агар setting набошад — ниг. ``max_attempts``.
DEFAULT_MAX_RETRIES: Final = 3


class DeliveryError(Exception):
    """Нокомии таҳвил бо коди УСТУВОР ва БЕ ҳеҷ PII.

    ``code`` ягона чизест, ки ба база ва ба журнал меравад. Истиснои аслӣ
    қасдан НИГОҲ ДОШТА НАМЕШАВАД (``from exc`` нест): ``__cause__`` ба
    traceback мебарояд ва маҳз он ҷо матни ``SMTPRecipientsRefused`` бо суроғаи
    гиранда чоп мешавад.
    """

    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


class DeliveryRaceLost(Exception):
    """Худи ҳамон ``(notification, channel, attempt)`` аллакай аз они дигар аст.

    ``uq_delivery_attempt`` мусобиқаро дар БАЗА ҳал кард — ниг. docstring-и
    ``tasks.py``. Бозанда БЕ фиристодан бармегардад.
    """


# =============================================================================
# Ҷадвали такрор
# =============================================================================
def max_attempts() -> int:
    """Ҳадди умумии кӯшишҳо (кӯшиши аввал ҳам ҳисоб мешавад)."""
    retries = int(getattr(settings, "EMAIL_MAX_RETRIES", DEFAULT_MAX_RETRIES))
    return max(1, retries + 1)


def next_delay_seconds(attempt: int) -> int:
    """Фосила то кӯшиши навбатӣ пас аз кӯшиши ``attempt`` (аз 1 сар мешавад)."""
    index = min(max(attempt, 1), len(BACKOFF_SCHEDULE)) - 1
    base = BACKOFF_SCHEDULE[index]
    # На криптография: ҳадаф пароканда кардан аст, на сирр.
    jitter = random.uniform(-JITTER_RATIO, JITTER_RATIO)
    return max(1, int(base * (1 + jitter)))


def is_retryable(error_code: str) -> bool:
    """Оё бо ин код такрор маъно дорад."""
    return str(error_code) in TRANSIENT_CODES


# =============================================================================
# Таснифи истисно — ягона ҷое, ки истиснои провайдер хонда мешавад
# =============================================================================
def _classify_smtp(exc: BaseException) -> str:
    """Истиснои ``smtplib``-ро ба коди устувор табдил медиҳад.

    Ниг. docstring-и модул дар бораи рақамгузории БАРЪАКСИ SMTP ва HTTP.
    """
    if isinstance(exc, smtplib.SMTPRecipientsRefused):
        return ErrorCode.SMTP_RECIPIENT_REFUSED
    if isinstance(exc, smtplib.SMTPSenderRefused):
        return ErrorCode.SMTP_SENDER_REFUSED
    if isinstance(exc, smtplib.SMTPAuthenticationError):
        return ErrorCode.SMTP_AUTH_FAILED
    if isinstance(exc, smtplib.SMTPServerDisconnected | smtplib.SMTPConnectError):
        return ErrorCode.SMTP_CONNECTION
    if isinstance(exc, smtplib.SMTPResponseException):
        code = int(getattr(exc, "smtp_code", 0) or 0)
        if 400 <= code < 500:
            return ErrorCode.SMTP_TRANSIENT
        if code >= 500:
            return ErrorCode.SMTP_PERMANENT
        return ErrorCode.UNEXPECTED
    return ErrorCode.UNEXPECTED


def classify(exc: BaseException) -> str:
    """Коди устувор барои ҲАР истиснои қабати таҳвил."""
    if isinstance(exc, DeliveryError):
        return exc.code
    if isinstance(exc, smtplib.SMTPException):
        return _classify_smtp(exc)
    if isinstance(exc, ConnectionError | TimeoutError):
        # ``socket.timeout`` дар Python 3.10+ алиаси ``TimeoutError`` аст ва
        # ``OSError``-и шабака низ ба ``ConnectionError`` мерасад: қатъии
        # лаҳзавии шабака — ҳолати классикии ГУЗАРАНДА.
        return ErrorCode.SMTP_CONNECTION
    return ErrorCode.UNEXPECTED


# =============================================================================
# Худи каналҳо
# =============================================================================
def _recipient_locale(notification: Any) -> str:
    """Забони ГИРАНДАИ ин огоҳинома — ҳамон занҷири марказӣ.

    *** ЧАРО ҲИСОБ МАҲЗ ИН ҶО РУХ МЕДИҲАД ***

    Ин ягона нуқтаест, ки ҳам гирандаро мебинад, ҳам ширкатро, ва ҳам ПЕШ аз
    сохтани матн иҷро мешавад. Ҳисоб дар вақти САБТИ огоҳинома (гузоштани
    ``locale`` ба ``data``) имкон дошт, вале он забонро ЯХ мекард: паём
    метавонад соатҳо дар навбат ё дар тирезаи хомӯшӣ истад, ва корбаре, ки дар
    ҳамон фосила забони худро иваз кард, ҳамоно мактуби кӯҳнаро мегирифт.

    ``notification.company`` зинаи дуюм аст ва ҲАМЕША ҳаст
    (``TenantOwnedModel``). ``recipient`` низ ҳатмист, вале ``preferred_language``
    -и он метавонад холӣ ё вайрон бошад — он гоҳ забони ширкат кор мекунад.

    ``CustomerProfile``/``CRMContact`` ин ҷо ХОНДА НАМЕШАВАНД ва ин қасдан:
    ``Notification.recipient`` ба ``accounts.User`` ишора мекунад ва ёфтани
    карточкаи муштарӣ як ``SELECT``-и иловагӣ барои ҲАР мактуб мешуд. Худи
    корбар аллакай ҷавоби аниқтар дорад — ниг. docstring-и
    ``locale_for_recipient``. Занҷири пурра барои даъваткунандагоне мемонад, ки
    ``User`` надоранд (даъвати муштарии портал пеш аз қабули даъватнома).
    """
    from apps.common.locale import locale_for_recipient

    return locale_for_recipient(
        user=getattr(notification, "recipient", None),
        company=getattr(notification, "company", None),
    )


def _email_payload(notification: Any) -> tuple[str, str]:
    """``(subject, body)`` — аз реестри қолаб, агар паём онро эълон карда бошад.

    Огоҳиномаи оддии домен (``construction.task.overdue``) қолаб надорад: матни
    он аллакай дар ``title``/``body`` тайёр аст ва сохтани қолаби сунъӣ барои
    ҳар яке аз даҳҳо навъи рӯйдод ҳеҷ фоида намедод. Паёми қолабӣ бошад
    ``data["template_code"]``-ро мебарад ва маҳз аз реестри ЯГОНА render
    мешавад — ду манбаи матн вуҷуд надорад.

    *** ЧАРО ``title``/``body``-и тайёр ТАРҶУМА НАМЕШАВАД ***

    Роҳи дуюм (``return notification.title, notification.body``) матни ХОМи
    доменро бармегардонад: он дар вақти ``notify()`` бо забони он лаҳза сохта
    шудааст ва ин ҷо ҳеҷ калиди тарҷума нест — танҳо ду сатри тайёр. Тарҷумаи
    он кори ин мавҷ НЕСТ ва «тарҷумаи» сунъии сатри тайёр танҳо матни вайронро
    медод. Роҳи ҳалли дурусти он ҷудост: ҳар домен бояд калиди рӯйдодро
    фиристад, на матни тайёрро — ниг. ҳисоботи ин мавҷ.
    """
    data = notification.data if isinstance(notification.data, dict) else {}
    template_code = str(data.get("template_code") or "")
    if template_code:
        from .templates import render_email

        context = data.get("template_context")
        return render_email(
            template_code,
            context if isinstance(context, dict) else {},
            locale=_recipient_locale(notification),
        )
    # ``body``-и ХОЛӢ қасдан аст ва мемонад: ҳафт модули домен
    # (``construction``, ``finance``, ``procurement``, ``warehouse``,
    # ``workforce``, ``equipment``, ``executive``) матни озодро ба огоҳинома
    # НАМЕГУЗОРАНД, зеро он аз назорати дастрасии худи объект намегузашт — ниг.
    # бахши «ЧАРО ``body`` ҲАМЕША ХОЛӢ АСТ» дар
    # ``apps/construction/notifications.py``.
    #
    # Вале мактуби БЕ БАДАН қарори ҳеҷ кас набуд — он танҳо натиҷаи ҳамин сатр
    # буд, ки ``body``-ро айнан бармегардонд. Дар Mailpit чунин паём бо матни
    # тамоман холӣ мерасид ва як қатор мизоҷи почта онро умуман холӣ нишон
    # медиҳанд.
    #
    # Ивазкунӣ ҳеҷ маълумоти НАВ ошкор намекунад: ҳамон ``title``, ки аллакай
    # ҳамчун Subject мебарояд. Яъне сарҳади махфият ҳамон ҷо мемонад, вале
    # гиранда мактуби холӣ намегирад. Роҳи дурусти минбаъда (пайванди амиқ ба
    # объект) реестри URL-и frontend мехоҳад, ки дар backend ҳанӯз нест.
    #
    # *** САРЛАВҲА АЗ РӮИ КОДИ РӮЙДОД ***
    # Сатри болотар мегуфт: «ин ҷо ҳеҷ калиди тарҷума нест — танҳо ду сатри
    # тайёр». Ин НОДУРУСТ буд: ``notification.type`` маҳз ҳамон калид аст ва
    # ҳеҷ гоҳ тарҷума нашудааст. Сатри тайёр ҳамоно «тарҷума» намешавад —
    # аз рӯи КОД матни забони гиранда интихоб мегардад, ва рӯйдоди БЕ тарҷума
    # (``None``) сарлавҳаи кӯҳнаро нигоҳ медорад. Сабаби пурра ва далели зинда
    # (Mailpit: як гиранда, як сония, ду забон) дар ``event_titles``.
    from .event_titles import subject_for

    subject = subject_for(
        str(notification.type or ""),
        notification.title or "",
        _recipient_locale(notification),
    )
    return subject, notification.body or subject


def _send_email(notification: Any) -> None:
    """Мактуби воқеӣ. Ҳар нокомӣ ``DeliveryError``-и БЕ PII мешавад."""
    from django.core.mail import send_mail

    address = getattr(notification.recipient, "email", "") or ""
    if not address:
        raise DeliveryError(ErrorCode.NO_EMAIL)
    subject, body = _email_payload(notification)
    try:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [address], fail_silently=False)
    except Exception as exc:  # тасниф ин ҷо, вагарна PII ба traceback меравад
        raise DeliveryError(classify(exc)) from None


def _send_sms(notification: Any) -> None:
    """SMS-и воқеӣ. Матни паём ба журнал ҲЕҶ ГОҲ намеравад."""
    from .sms import get_sms_adapter

    number = getattr(notification.recipient, "phone_normalized", "") or getattr(
        notification.recipient, "phone", ""
    )
    if not number:
        raise DeliveryError(ErrorCode.NO_PHONE)
    try:
        accepted = get_sms_adapter().send(number, notification.title)
    except Exception as exc:
        raise DeliveryError(classify(exc)) from None
    if not accepted:
        # Дарвоза бе истисно «не» гуфт: одатан навбати пур ё маршрути
        # муваққатан баста — ҳолати ГУЗАРАНДА.
        raise DeliveryError(ErrorCode.SMS_REJECTED)


def _dispatch(notification: Any, channel: str) -> None:
    """Худи фиристодан барои як канал.

    ``in_app`` ҳеҷ кори НАВ намекунад: сатри ``Notification`` аллакай сохта
    шудааст ва пахши WebSocket дар ``services.notify`` рафтааст. Сатри
    ``DeliveryAttempt`` барои он ҳамоно навишта мешавад — вагарна журнали
    таҳвил дар бораи канали аз ҳама серистифода ХОМӮШ мемонд.
    """
    if channel == ChannelCode.EMAIL:
        _send_email(notification)
        return
    if channel == ChannelCode.SMS:
        _send_sms(notification)
        return


# =============================================================================
# Сатри кӯшиш
# =============================================================================
@dataclass(frozen=True)
class _Finish:
    status: str
    error_code: str = ""


def claim_attempt(notification: Any, channel: str, attempt: int) -> Any:
    """Сатри кӯшишро мегирад ё ``DeliveryRaceLost`` мепартояд.

    Ин ЯГОНА ҷои сохтани сатри ``pending`` аст. Худи БАЗА бо
    ``uq_delivery_attempt`` қарор медиҳад, ки кӣ ғолиб омад — ниг. docstring-и
    ``tasks.py`` дар бораи он ки чаро ``exists()`` + ``create()`` кофӣ набуд.
    """
    from .models import DeliveryAttempt

    definition = get_channel(channel)
    try:
        with transaction.atomic():
            return DeliveryAttempt.objects.create(
                notification=notification,
                channel=channel,
                attempt=attempt,
                provider=(definition.provider_hint[:50] if definition else ""),
            )
    except IntegrityError:
        raise DeliveryRaceLost(channel) from None


def _finalize(attempt_row: Any, outcome: _Finish) -> Any:
    from .models import DeliveryAttempt

    now = timezone.now()
    attempt_row.status = outcome.status
    attempt_row.error_code = outcome.error_code[:80]
    attempt_row.scheduled_for = None
    if outcome.status == DeliveryAttempt.Status.SENT:
        attempt_row.sent_at = now
    elif outcome.status == DeliveryAttempt.Status.FAILED:
        attempt_row.failed_at = now
    attempt_row.save(
        update_fields=[
            "status",
            "error_code",
            "scheduled_for",
            "sent_at",
            "failed_at",
            "updated_at",
        ]
    )
    return attempt_row


def deliver(notification: Any, channel: str, *, attempt: int = 1, row: Any = None) -> Any:
    """Як кӯшиши таҳвил. ҲАМЕША сатри ``DeliveryAttempt``-и ниҳоӣ бармегардонад.

    ``row`` барои сатри аллакай мавҷуда (кӯшиши аз ``deferred`` озодшуда) аст:
    он ҳамон сатрро ба ҳолати ниҳоӣ мебарад ва сатри дуюм намесозад — вагарна
    як паём ду сатри «кӯшиши 1» мегирифт ва журнал дурӯғ мегуфт.

    Истисно БЕРУН НАМЕБАРОЯД (ғайр аз ``DeliveryRaceLost``) — ниг. docstring-и
    модул: traceback маҳз ҳамон ҷоест, ки суроғаи гиранда чоп мешавад.
    """
    from .models import DeliveryAttempt

    attempt_row = row if row is not None else claim_attempt(notification, channel, attempt)

    definition = get_channel(channel)
    if definition is None:  # pragma: no cover — даъваткунанда пештар месанҷад
        return _finalize(
            attempt_row,
            _Finish(DeliveryAttempt.Status.FAILED, ErrorCode.CHANNEL_UNAVAILABLE),
        )
    if definition.is_demo:
        # *** МУҲИМТАРИН ҚОИДАИ ИН МОДУЛ ***
        # Канали намоишӣ ҳеҷ гоҳ ``sent`` намегирад. ``ConsoleSmsAdapter`` ва
        # почтаи консолӣ ``True`` бармегардонанд ва ҳеҷ чиз намефиристанд —
        # сатри ``sent`` маҳз ҳамон дурӯғи ҳуҷҷатӣ мебуд, ки ин фаза манъ
        # мекунад.
        _log("notification_delivery_skipped_demo", notification, channel, attempt_row.attempt)
        return _finalize(
            attempt_row, _Finish(DeliveryAttempt.Status.SKIPPED_DEMO, ErrorCode.CHANNEL_DEMO)
        )
    if not definition.is_available:
        return _finalize(
            attempt_row,
            _Finish(DeliveryAttempt.Status.FAILED, ErrorCode.CHANNEL_UNAVAILABLE),
        )

    try:
        _dispatch(notification, channel)
    except DeliveryError as exc:
        _log(
            "notification_delivery_failed",
            notification,
            channel,
            attempt_row.attempt,
            error_code=exc.code,
        )
        return _finalize(attempt_row, _Finish(DeliveryAttempt.Status.FAILED, exc.code))
    except Exception as exc:  # ҳимояи охирин — истисно ҳеҷ гоҳ ба Celery намерасад
        code = classify(exc)
        _log(
            "notification_delivery_failed",
            notification,
            channel,
            attempt_row.attempt,
            error_code=code,
        )
        return _finalize(attempt_row, _Finish(DeliveryAttempt.Status.FAILED, code))
    return _finalize(attempt_row, _Finish(DeliveryAttempt.Status.SENT))


# =============================================================================
# Сатрҳои БЕ фиристодан: басташуда ва ба таъхир афтода
# =============================================================================
def record_blocked(notification: Any, channel: str, reason: str) -> Any:
    """Кӯшиши БАСТАРО ҳамчун ``failed`` сабт мекунад (беистисно).

    ``get_or_create`` (на ``create``) қасдан: ин роҳ метавонад бо ҳамон
    ``attempt=1`` такрор шавад (beat дубора task-ро партояд) ва
    ``IntegrityError``-и ноумедкунанда ҳеҷ фоида надошт — сатр аллакай ҳаст ва
    маҳз ҳамон чизро мегӯяд.
    """
    from .models import DeliveryAttempt

    try:
        row, _created = DeliveryAttempt.objects.get_or_create(
            notification=notification,
            channel=channel,
            attempt=1,
            defaults={
                "status": DeliveryAttempt.Status.FAILED,
                "error_code": str(reason)[:80],
                "failed_at": timezone.now(),
            },
        )
    except IntegrityError:  # pragma: no cover — мусобиқа бо ҳамон калид
        return None
    return row


def record_deferred(notification: Any, channel: str, scheduled_for: Any) -> Any:
    """Сатри ``deferred`` месозад (ё лаҳзаи онро нав мекунад).

    *** ЧАРО САТР ФАВРАН НАВИШТА МЕШАВАД, НА ТАНҲО ``eta`` ***

    ``eta``-и Celery дар БРОКЕР зиндагӣ мекунад. Restart-и Redis онро гум
    мекунад ва паём АБАДӢ намеравад — бе ягон аломати намоён, зеро ҳеҷ сатре
    вуҷуд надошт, ки касе онро бипурсад. Сатри ``deferred`` ҳам ҳақиқати
    барқароршаванда аст (``flush_deferred_deliveries`` аз он мехонад), ҳам
    ҷавоб ба саволи UI «чаро ин паём ҳанӯз нарафт?».

    ``get_or_create`` — ҳамон далели ``record_blocked``: такрори task набояд
    ``IntegrityError`` диҳад.
    """
    from .models import DeliveryAttempt

    try:
        row, created = DeliveryAttempt.objects.get_or_create(
            notification=notification,
            channel=channel,
            attempt=1,
            defaults={
                "status": DeliveryAttempt.Status.DEFERRED,
                "error_code": "quiet_hours",
                "scheduled_for": scheduled_for,
            },
        )
    except IntegrityError:  # pragma: no cover — мусобиқа бо ҳамон калид
        return None
    if not created and row.status == DeliveryAttempt.Status.DEFERRED:
        # Тиреза метавонад кӯчида бошад (корбар соатҳои хомӯширо иваз кард).
        row.scheduled_for = scheduled_for
        row.save(update_fields=["scheduled_for", "updated_at"])
    return row


# =============================================================================
# Журнал
# =============================================================================
def _log(event: str, notification: Any, channel: str, attempt: int, **extra: Any) -> None:
    """Журнали таҳвил — БЕ ҳеҷ маълумоти шахсӣ.

    Ба ``extra`` танҳо идентификатор ва коди устувор роҳ дорад. Суроға,
    рақами телефон, мавзӯъ ва матни паём ҲЕҶ ГОҲ намераванд: журнали хидматӣ
    аксар вақт ба системаи беруна интиқол дода мешавад (ҳамон қоидаи
    ``tasks_maintenance``-и Phase 5 ва ``events.py``-и §W0-B).
    """
    log.warning(
        event,
        extra={
            "event": event,
            "notification_id": str(getattr(notification, "pk", "")),
            "channel": channel,
            "attempt": attempt,
            **extra,
        },
    )
