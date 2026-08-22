"""Муҳаррики таҳвил: канали намоишӣ, таъхир, такрор, PII ва мусобиқа (§W1-A).

Шаш тест ва ҳар кадоми онҳо камбудии ВОҚЕИИ пеш аз ин мавҷро мебандад:

1. **Канали намоишӣ ҲЕҶ ГОҲ ``sent`` намешавад.** Муҳимтарин: то ин мавҷ
   ``ConsoleSmsAdapter`` ва почтаи консолӣ ``True`` бармегардонданд ва
   ``send_notification`` сатри «фиристода шуд»-и ДУРӮҒ менавишт.
2. **``defer_until`` воқеан ИҶРО мешавад.** Дарвоза онро аз §W0-A боз ҳисоб
   мекард ва ҳеҷ кас онро намедид — паёми соати шабона абадӣ гум мешуд.
3. **Флеш дарвозаро АЗ НАВ месанҷад.** Байни таъхир ва фиристодан корбар
   метавонад маҳз ҳамон каналро хомӯш кунад.
4. **Такрор доимӣ ва гузарандаро ФАРҚ мекунад.** Суроғаи нодуруст панҷ бор
   такрор намешавад; қатъии SMTP бошад такрор мегирад.
5. **PII ба журнал НАМЕРАВАД.** ``str(SMTPRecipientsRefused)`` суроғаи
   гирандаро айнан дар бар мегирад.
6. **Мусобиқаи ду worker-ро БАЗА ҳал мекунад**, на Python.

*** ЧАРО ДАР ИН ФАЙЛ ДУ ТАНЗИМОТИ ГУНОГУНИ ПОЧТА ҲАСТ ***

``EMAIL_BACKEND``-и тестӣ (``locmem``) дар ``channels.py`` ҳамчун НАМОИШӢ
эълон шудааст — ва маҳз бояд ҳамин тавр бошад: он ҳеҷ мактуби воқеӣ
намефиристад. Барои санҷидани роҳи МУВАФФАҚ ба сатри ғайринамоишӣ ниёз аст,
бинобар ин ``EMAIL_BACKEND`` ба ``smtp.EmailBackend`` иваз мешавад ва худи
``send_mail`` бо ``monkeypatch`` иваз карда мешавад. Ба шабакаи ВОҚЕӢ ҳеҷ
дархост намеравад — ``send_mail``-и аслӣ ҳеҷ гоҳ даъват намешавад.
"""

from __future__ import annotations

import datetime as dt
import logging
import smtplib

import pytest
from django.core import mail
from django.test import override_settings
from django.utils import timezone

from apps.common.company_time import company_timezone
from apps.notifications import services_delivery as delivery
from apps.notifications import tasks as notification_tasks
from apps.notifications.models import DeliveryAttempt, Notification, NotificationPreference

pytestmark = pytest.mark.django_db

EVENT = "document.approved"

#: Сатри backend-и ҒАЙРИНАМОИШӢ — ниг. docstring-и модул. Худи backend ҳеҷ гоҳ
#: сохта намешавад, зеро ``send_mail`` иваз карда мешавад.
REAL_SMTP = "django.core.mail.backends.smtp.EmailBackend"
DEMO_EMAIL = "django.core.mail.backends.locmem.EmailBackend"

#: Маркерҳои PII — тести 5 маҳз инҳоро дар журнал ҷустуҷӯ мекунад.
PII_EMAIL = "mahram-pii@example.com"
PII_BODY = "QARZI-SHUMO-12400-SOMONI"


@pytest.fixture
def notification(make_company):
    company, owner, _membership = make_company(name="Acme LLC", slug="acme-delivery")
    owner.email = PII_EMAIL
    owner.save(update_fields=["email"])
    return Notification.objects.create(
        company=company,
        recipient=owner,
        type=EVENT,
        title="Ҳуҷҷат тасдиқ шуд",
        body=PII_BODY,
    )


def _quiet_now(company, *, hours_before: int = 1, hours_after: int = 1) -> tuple[dt.time, dt.time]:
    """Тирезаи хомӯшӣ, ки ҲОЗИРАРО дар бар мегирад — новобаста аз соати CI.

    Соати воқеии иҷрои тест маълум нест, бинобар ин тиреза аз ХУДИ ҳозира
    ҳисоб мешавад. Ин ҳам ҳолати аз нимишаб гузарандаро табиатан фаро мегирад
    (агар CI соати 23:30 давад) — ва маҳз он ҷои классикии хатост.
    """
    local = timezone.now().astimezone(company_timezone(company))
    start = (local - dt.timedelta(hours=hours_before)).time()
    end = (local + dt.timedelta(hours=hours_after)).time()
    return start, end


def _preference(notification, **kwargs) -> NotificationPreference:
    defaults = {"event_type": notification.type}
    defaults.update(kwargs)
    return NotificationPreference.objects.create(
        user=notification.recipient, company=notification.company, **defaults
    )


# =============================================================================
# 1. Канали НАМОИШӢ — муҳимтарин қоидаи мавҷ
# =============================================================================
@override_settings(EMAIL_BACKEND=DEMO_EMAIL, DEBUG=True)
def test_demo_channel_is_recorded_as_skipped_demo_and_never_as_sent(notification):
    """Канали намоишӣ ``skipped_demo`` мегирад, НА ``sent``.

    ``DEBUG=True`` канали почтаро ДАСТРАС мекунад (dev бо Mailpit кор мекунад),
    вале backend-и ``locmem`` ҳамоно НАМОИШӢ мемонад. Маҳз ҳамин ҷуфт доми
    аслист: канал «кор мекунад», ``send_mail`` бе хато мегузарад — ва ҳеҷ
    мактуб ба ҳеҷ кас намерасад. Сатри ``sent`` дар ин ҳолат ба маъмур дурӯғ
    мегуфт ва саволи «чаро муштарӣ нагирифт?» ҷавоби ГАЛАТ мегирифт.
    """
    result = notification_tasks.send_notification(str(notification.id), "email")

    assert result == "skipped_demo"
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.SKIPPED_DEMO
    assert attempt.status != DeliveryAttempt.Status.SENT
    assert attempt.error_code == delivery.ErrorCode.CHANNEL_DEMO
    # `sent_at` холӣ мемонад: ҳеҷ чиз фиристода нашуд.
    assert attempt.sent_at is None


@override_settings(EMAIL_BACKEND=DEMO_EMAIL, DEBUG=True)
def test_demo_channel_never_gets_a_retry(notification, monkeypatch):
    """Канали намоишӣ такрор ҳам намегирад — такрор ҳеҷ чизро иваз намекунад."""
    calls: list[tuple] = []
    monkeypatch.setattr(notification_tasks, "_enqueue_retry", lambda *args: calls.append(args))

    notification_tasks.send_notification(str(notification.id), "email")

    assert calls == []


# =============================================================================
# 2. ``defer_until`` — иҷрои ваъдаи §W0-A
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_quiet_hours_produce_a_deferred_row_and_the_flush_sends_it(notification, monkeypatch):
    """Соати хомӯшӣ → сатри ``deferred``; пас аз баста шудани тиреза → ``sent``.

    Ин ҳамон қарзи эълоншудаи §W0-A аст: дарвоза ``defer_until``-ро ҳисоб
    мекард ва ҳеҷ қабат онро иҷро намекард.
    """
    sent: list = []
    monkeypatch.setattr(
        "django.core.mail.send_mail",
        lambda *args, **kwargs: sent.append(args) or 1,
    )
    start, end = _quiet_now(notification.company)
    preference = _preference(notification, quiet_hours_start=start, quiet_hours_end=end)

    assert notification_tasks.send_notification(str(notification.id), "email") == "deferred"

    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.DEFERRED
    # Лаҳза дар БАЗА аст — маҳз он restart-и брокерро мегузаронад.
    assert attempt.scheduled_for is not None
    assert attempt.scheduled_for > timezone.now()
    assert sent == [], "паём набояд дар дохили тирезаи хомӯшӣ равад"

    # --- тиреза баста шуд -----------------------------------------------
    # Соатҳои хомӯшӣ ба ОЯНДА кӯчонида мешаванд (яъне ҳозир дигар хомӯш нест)
    # ва лаҳзаи таъхир гузашта эълон мешавад — маҳз ҳамон ҳолате, ки флеши
    # даврӣ дар истеҳсол мебинад.
    later_start, later_end = _quiet_now(notification.company, hours_before=-2, hours_after=3)
    preference.quiet_hours_start = later_start
    preference.quiet_hours_end = later_end
    preference.save(update_fields=["quiet_hours_start", "quiet_hours_end", "updated_at"])
    DeliveryAttempt.objects.filter(pk=attempt.pk).update(
        scheduled_for=timezone.now() - dt.timedelta(minutes=1)
    )

    assert notification_tasks.flush_deferred_deliveries() == {"released": 1}

    attempt.refresh_from_db()
    assert attempt.status == DeliveryAttempt.Status.SENT
    assert attempt.sent_at is not None
    assert attempt.scheduled_for is None
    assert len(sent) == 1, "пас аз баста шудани тиреза паём маҳз ЯК бор меравад"
    # Сатри дуюм сохта НАМЕШАВАД: ҳамон кӯшиш ба ҳолати ниҳоӣ мебарояд.
    assert DeliveryAttempt.objects.filter(notification=notification, channel="email").count() == 1


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_an_eta_that_fires_early_does_not_break_the_quiet_window(notification, monkeypatch):
    """``eta``-и пеш аз вақт (каҷии соат) паёмро дар дохили тиреза намефиристад."""
    sent: list = []
    monkeypatch.setattr("django.core.mail.send_mail", lambda *a, **kw: sent.append(a) or 1)
    start, end = _quiet_now(notification.company)
    _preference(notification, quiet_hours_start=start, quiet_hours_end=end)
    notification_tasks.send_notification(str(notification.id), "email")
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")

    assert notification_tasks.release_deferred_delivery(str(attempt.pk)) == "not_due"
    attempt.refresh_from_db()
    assert attempt.status == DeliveryAttempt.Status.DEFERRED
    assert sent == []


# =============================================================================
# 3. Флеш дарвозаро АЗ НАВ месанҷад
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_the_flush_rechecks_the_gate_and_honours_a_channel_switched_off_meanwhile(
    notification, monkeypatch
):
    """Корбар байни таъхир ва флеш каналро хомӯш кард → паём НАМЕРАВАД.

    Маҳз ин ҳолат сабаби вуҷуди санҷиши дубораи дарвоза аст: одам аксар вақт
    маҳз пас аз паёми шабона тугмаро хомӯш мекунад. Фиристодани паёми «аллакай
    қарор додашуда» ба ӯ мегуфт, ки тугма кор намекунад.
    """
    sent: list = []
    monkeypatch.setattr("django.core.mail.send_mail", lambda *a, **kw: sent.append(a) or 1)
    start, end = _quiet_now(notification.company)
    preference = _preference(notification, quiet_hours_start=start, quiet_hours_end=end)
    notification_tasks.send_notification(str(notification.id), "email")
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.DEFERRED

    # Корбар почтаро хомӯш кард ва тиреза баста шуд.
    later_start, later_end = _quiet_now(notification.company, hours_before=-2, hours_after=3)
    preference.email_enabled = False
    preference.quiet_hours_start = later_start
    preference.quiet_hours_end = later_end
    preference.save(
        update_fields=["email_enabled", "quiet_hours_start", "quiet_hours_end", "updated_at"]
    )
    DeliveryAttempt.objects.filter(pk=attempt.pk).update(
        scheduled_for=timezone.now() - dt.timedelta(minutes=1)
    )

    notification_tasks.flush_deferred_deliveries()

    attempt.refresh_from_db()
    assert sent == [], "канали хомӯшшуда паёмро нагирад"
    assert attempt.status == DeliveryAttempt.Status.FAILED
    assert attempt.error_code == "channel_disabled"
    assert attempt.scheduled_for is None


# =============================================================================
# 4. Такрор: доимӣ ва гузаранда ФАРҚ мекунанд
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_transient_smtp_failure_is_retried(notification, monkeypatch):
    """Қатъии SMTP кӯшиши навбатиро мегирад ва сатри ``failed`` мемонад."""
    retries: list[tuple] = []

    def _boom(*args, **kwargs):
        raise smtplib.SMTPServerDisconnected("connection lost")

    monkeypatch.setattr("django.core.mail.send_mail", _boom)
    monkeypatch.setattr(notification_tasks, "_enqueue_retry", lambda *args: retries.append(args))

    result = notification_tasks.send_notification(str(notification.id), "email")

    assert result == f"retry_scheduled:{delivery.ErrorCode.SMTP_CONNECTION}"
    assert len(retries) == 1
    notification_id, channel, next_attempt, delay = retries[0]
    assert channel == "email"
    assert next_attempt == 2
    assert delay >= 1
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.FAILED
    assert attempt.error_code == delivery.ErrorCode.SMTP_CONNECTION


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_refused_recipient_stops_immediately_without_any_retry(notification, monkeypatch):
    """Суроғаи нодуруст ФАВРАН қатъ мешавад — такрор онро ислоҳ намекунад.

    Дар SMTP маҳз ``5xx`` (``550 unknown user``) доимист, дар ҳоле ки ``4xx``
    гузаранда аст — баръакси HTTP. Ниг. docstring-и ``services_delivery``.
    """
    retries: list[tuple] = []

    def _refused(*args, **kwargs):
        raise smtplib.SMTPRecipientsRefused({PII_EMAIL: (550, b"5.1.1 unknown user")})

    monkeypatch.setattr("django.core.mail.send_mail", _refused)
    monkeypatch.setattr(notification_tasks, "_enqueue_retry", lambda *args: retries.append(args))

    result = notification_tasks.send_notification(str(notification.id), "email")

    assert result == f"failed:{delivery.ErrorCode.SMTP_RECIPIENT_REFUSED}"
    assert retries == [], "суроғаи нодуруст ҳеҷ гоҳ такрор намешавад"
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.FAILED
    assert attempt.failed_at is not None


@override_settings(EMAIL_BACKEND=REAL_SMTP, EMAIL_MAX_RETRIES=2)
def test_the_retry_budget_is_finite(notification, monkeypatch):
    """Пас аз ``EMAIL_MAX_RETRIES`` кӯшиш такрор қатъ мешавад."""
    retries: list[tuple] = []
    monkeypatch.setattr(
        "django.core.mail.send_mail",
        lambda *a, **kw: (_ for _ in ()).throw(smtplib.SMTPServerDisconnected("x")),
    )
    monkeypatch.setattr(notification_tasks, "_enqueue_retry", lambda *args: retries.append(args))

    # Кӯшиши сеюм (``EMAIL_MAX_RETRIES=2`` → ҳамагӣ 3 кӯшиш) охирин аст.
    result = notification_tasks.send_notification(str(notification.id), "email", attempt=3)

    assert result == f"failed:{delivery.ErrorCode.SMTP_CONNECTION}"
    assert retries == []


# =============================================================================
# 5. PII ҳеҷ гоҳ ба журнал намеравад
# =============================================================================
class _Collector(logging.Handler):
    """Сабтҳоро мустақим аз логгери домен мегирад.

    ``caplog``-и pytest ин ҷо кор НАМЕКУНАД: логгери ``buildhub``
    ``propagate=False`` дорад (``config/settings/base.py``), яъне сабт ҳеҷ гоҳ
    ба логгери root — ва ба handler-и pytest — намерасад. Handler-и худӣ
    маҳз ҳамон роҳеро мегирад, ки дар истеҳсол ба система меравад.
    """

    def __init__(self) -> None:
        super().__init__(level=logging.DEBUG)
        self.records: list[logging.LogRecord] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.records.append(record)


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_no_recipient_address_or_message_text_ever_reaches_the_log(notification, monkeypatch):
    """``str(SMTPRecipientsRefused)`` суроғаро дар бар мегирад — он набояд барояд.

    Журнали хидматӣ аксар вақт ба системаи беруна интиқол дода мешавад, бинобар
    ин ҳар суроға, рақам ва матни паём дар он вайронкунии §PII аст.

    Тест ДУ қабатро мебандад ва ҳарду лозиманд:

    * худи ``LogRecord`` (ҳамаи майдонҳои ``extra``) — маҳз он ҷо PII осон
      фаромӯш мешавад, зеро дар формати матнӣ намоён нест;
    * сатри ВОҚЕИИ форматшуда бо ҳамон ``JsonLogFormatter``-и истеҳсол — маҳз
      ҳамин сатр ба берун меравад.
    """
    from apps.common.logging import JsonLogFormatter

    def _refused(*args, **kwargs):
        raise smtplib.SMTPRecipientsRefused({PII_EMAIL: (550, b"5.1.1 unknown user")})

    monkeypatch.setattr("django.core.mail.send_mail", _refused)
    monkeypatch.setattr(notification_tasks, "_enqueue_retry", lambda *args: None)

    logger = logging.getLogger("buildhub.notifications")
    collector = _Collector()
    logger.addHandler(collector)
    previous = logger.level
    logger.setLevel(logging.DEBUG)
    try:
        notification_tasks.send_notification(str(notification.id), "email")
    finally:
        logger.removeHandler(collector)
        logger.setLevel(previous)

    assert collector.records, "нокомии таҳвил бояд сабт шавад"
    formatter = JsonLogFormatter()
    haystack = [formatter.format(record) for record in collector.records]
    haystack += [str(value) for record in collector.records for value in record.__dict__.values()]
    for needle in (PII_EMAIL, PII_BODY, notification.title):
        assert all(needle not in item for item in haystack), f"PII дар журнал: {needle}"
    # Ва дар айни ҳол коди УСТУВОР бояд бошад — вагарна журнал бефоида аст.
    assert any(delivery.ErrorCode.SMTP_RECIPIENT_REFUSED in item for item in haystack)


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_the_stored_error_code_is_stable_and_carries_no_pii(notification, monkeypatch):
    """``error_code``-и база низ коди устувор аст, на матни истисно."""
    monkeypatch.setattr(
        "django.core.mail.send_mail",
        lambda *a, **kw: (_ for _ in ()).throw(
            smtplib.SMTPRecipientsRefused({PII_EMAIL: (550, b"unknown")})
        ),
    )
    monkeypatch.setattr(notification_tasks, "_enqueue_retry", lambda *args: None)
    notification_tasks.send_notification(str(notification.id), "email")

    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.error_code == delivery.ErrorCode.SMTP_RECIPIENT_REFUSED
    assert PII_EMAIL not in attempt.error_code


# =============================================================================
# 6. Мусобиқаи ду worker — қарорро БАЗА мегирад
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_two_workers_on_the_same_delivery_produce_exactly_one_row(notification, monkeypatch):
    """Ду worker як паёмро ду бор намефиристанд — ``uq_delivery_attempt``.

    Ин маҳз ҳамон мусобиқаест, ки ``filter().exists()`` + ``create()``
    намебаст: ҳарду аз санҷиш мегузаштанд ва муштарӣ ду нусхаи мактубро
    мегирифт.
    """
    sent: list = []
    monkeypatch.setattr("django.core.mail.send_mail", lambda *a, **kw: sent.append(a) or 1)

    first = notification_tasks.send_notification(str(notification.id), "email", attempt=1)
    # Worker-и дуюм ҳамон паёми навбатро гирифт — яъне ҳамон рақами кӯшиш.
    second = notification_tasks.send_notification(str(notification.id), "email", attempt=1)

    assert first == "sent"
    # Роҳи кӯтоҳ ба ``already_sent`` мерасад; агар он набошад, ``uq_delivery_attempt``
    # ҳамон корро мекунад ва ``duplicate`` бармегардад. Ҳарду ҷавоб дуруст аст —
    # шарти ҳатмӣ ин аст, ки мактуб ду бор НАРАВАД.
    assert second in {"already_sent", "duplicate"}
    assert len(sent) == 1
    assert DeliveryAttempt.objects.filter(notification=notification, channel="email").count() == 1


def test_claim_attempt_raises_race_lost_for_a_duplicate_attempt_number(notification):
    """Қабати поёнӣ: даъвои такрории ҳамон кӯшиш ``DeliveryRaceLost`` медиҳад."""
    delivery.claim_attempt(notification, "email", 1)
    with pytest.raises(delivery.DeliveryRaceLost):
        delivery.claim_attempt(notification, "email", 1)
    assert DeliveryAttempt.objects.filter(notification=notification).count() == 1


# =============================================================================
# Ҳимояи иловагӣ: гирандаи бе суроға
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_recipient_without_an_address_fails_permanently(notification):
    """Гирандаи бе e-mail такрор намегирад — такрор суроға намесозад."""
    notification.recipient.email = ""
    notification.recipient.save(update_fields=["email"])

    row = delivery.deliver(notification, "email")

    assert row.status == DeliveryAttempt.Status.FAILED
    assert row.error_code == delivery.ErrorCode.NO_EMAIL
    assert delivery.is_retryable(row.error_code) is False


def test_in_app_delivery_is_recorded_as_sent_without_touching_any_provider(notification):
    """``in_app`` ҳамеша дастрас аст ва сатри журнали худро мегирад."""
    assert notification_tasks.send_notification(str(notification.id), "in_app") == "sent"
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="in_app")
    assert attempt.status == DeliveryAttempt.Status.SENT
    assert mail.outbox == []


# =============================================================================
# Ҳимояи иловагӣ: огоҳиномаи бе ``body`` набояд мактуби ХОЛӢ диҳад
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_an_empty_body_never_produces_an_empty_email(notification, monkeypatch):
    """``body=""`` → мактуб ҳамоно матн дорад.

    Ҳафт модули домен (``construction``, ``finance``, ``procurement``,
    ``warehouse``, ``workforce``, ``equipment``, ``executive``) ҚАСДАН
    ``body=""`` мегузоранд: матни озод аз назорати дастрасии объект намегузарад
    ва танҳо ``title`` (номи объект) ва ``data``-и филтршуда иҷозат доранд.

    Ин қарор дуруст аст ва шикаста намешавад. Вале қабати ТАҲВИЛ онро ҳисоб
    намекард: ``_email_payload`` ``notification.body``-ро айнан бармегардонд ва
    дар Mailpit мактуби ``Text: ''`` пайдо мешуд — танҳо мавзӯъ, бе ҳеҷ бадан.
    Ҳамин ҷо ин дом баста мешавад.
    """
    sent: list[tuple] = []
    monkeypatch.setattr(
        "django.core.mail.send_mail",
        lambda subject, body, *args, **kwargs: sent.append((subject, body)) or 1,
    )
    notification.body = ""
    notification.save(update_fields=["body"])

    row = delivery.deliver(notification, "email")

    assert row.status == DeliveryAttempt.Status.SENT
    assert len(sent) == 1
    subject, body = sent[0]
    assert subject == notification.title
    assert body.strip() != ""
