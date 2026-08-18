"""Phase 14 §W0-B — пойдевори маркази иртибот: канал, қолаб, таҳвил, реестрҳо.

Ин файл ҳафт чизи ҶУДОро месанҷад ва ҳар кадоми онҳо камбудии ВОҚЕИИ пеш аз
ин мавҷро мебандад:

1. **Реестри канал ҳақиқатро мегӯяд.** ``is_available`` аз танзимоти ВОҚЕӢ
   ҳисоб мешавад, на сатри собит — вагарна UI ваъдаи дурӯғ медод.
2. **Реестри қолаб ЯГОНА аст.** Ҳашт коди биллинг пас аз кӯчонидан ҳамоно кор
   мекунанд.
3. **``DeliveryAttempt`` идемпотент аст.** Дар сатҳи БАЗА, на дар Python.
4. **``purge_notifications`` сатри нохондаро ҲЕҶ ГОҲ намебарад.**
5. **Кодҳои нави хато дар ҳар СЕ ҷои реестр ҳастанд** ва throttle тоза аст.
6. **Каталоги рӯйдод кодҳои навро дорад** ва канали БЕРУНӢ мазмуни паёмро
   намебарад.
7. **``ProviderKind.OUTBOUND_MESSAGE``** ва ҳолати пайванд.
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.core.checks import Error
from django.db import IntegrityError, transaction
from django.test import override_settings
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.common.throttling import MESSAGING_SCOPES, ThrottleScope, check_throttle_scopes
from apps.integrations.event_catalog import EVENT_CATALOG, is_known_event
from apps.integrations.hooks import EXTERNAL_DENY_KEYS, scrub_for_external
from apps.integrations.providers import PROVIDER_REGISTRY, ProviderKind
from apps.notifications import events as messaging_events
from apps.notifications import tasks as notification_tasks
from apps.notifications.channels import (
    CHANNEL_CODES,
    CHANNEL_REGISTRY,
    ChannelCode,
    available_channels,
    channel_catalog_payload,
    get_channel,
    is_known_channel,
)
from apps.notifications.models import DeliveryAttempt, Notification
from apps.notifications.templates import (
    BILLING_TEMPLATES,
    KNOWN_TEMPLATES,
    TEMPLATE_REGISTRY,
    EmailTemplate,
    MessageTemplate,
    TemplateCategory,
)
from apps.permissions.constants import ALL_CODES, PERMISSIONS

SMTP_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
REAL_SMS_ADAPTER = "apps.notifications.sms.TajikGatewaySmsAdapter"


# =============================================================================
# 1. Реестри канал — ҳолати ВОҚЕИИ насб
# =============================================================================
def test_sms_is_demo_with_the_default_dev_settings():
    """Дарси марказии ин файл: пешфарзи мо SMS-и ВОҚЕӢ надорад.

    ``SMS_ADAPTER``-и пешфарз ``ConsoleSmsAdapter`` аст — вай як сатри log
    менависад ва ``True`` бармегардонад. Агар реестр ин каналро «дастрас»
    эълон мекард, UI тугмаи «бо SMS фирист»-ро нишон медод ва муштарӣ ҳеҷ гоҳ
    чизе намегирифт — маҳз ҳамон дурӯғи ҳуҷҷатӣ, ки §W2-E-и Phase 12 манъ
    мекунад.
    """
    sms = CHANNEL_REGISTRY[ChannelCode.SMS]
    assert sms.is_demo is True
    assert sms.is_available is False
    assert ChannelCode.SMS not in available_channels()


def test_in_app_is_always_available_and_never_demo():
    in_app = CHANNEL_REGISTRY[ChannelCode.IN_APP]
    assert in_app.is_available is True
    assert in_app.is_demo is False
    assert ChannelCode.IN_APP in available_channels()


def test_email_reports_the_locmem_backend_of_the_test_environment():
    """Дар тест почта ба хотира меравад ва ``DEBUG`` хомӯш аст → канал ХОМӮШ."""
    email = CHANNEL_REGISTRY[ChannelCode.EMAIL]
    assert email.is_demo is True
    assert email.is_available is False


@override_settings(EMAIL_BACKEND=SMTP_BACKEND)
def test_email_becomes_available_with_a_real_smtp_backend():
    """Реестр ЗИНДА аст: ивази танзимот фавран дар ҷавоб намоён мешавад.

    Маҳз ин тест луғати вақти import-ро рад мекунад — он ба
    ``override_settings`` вокуниш намедод ва ҳолати сохтаро абадӣ нигоҳ
    медошт.
    """
    email = CHANNEL_REGISTRY[ChannelCode.EMAIL]
    assert email.is_demo is False
    assert email.is_available is True
    assert email.provider_hint == SMTP_BACKEND
    assert ChannelCode.EMAIL in available_channels()


@override_settings(DEBUG=True)
def test_console_email_is_available_but_still_marked_demo_in_debug():
    """Dev бо Mailpit: мактубро дидан МУМКИН аст, вале канал ҳамоно намоишист.

    Ду майдони ҷудо маҳз барои ҳамин ҳастанд: ``is_available`` ба саволи «оё
    санҷида метавонам?» ҷавоб медиҳад, ``is_demo`` — «оё ин истеҳсолист?».
    """
    with override_settings(EMAIL_BACKEND="django.core.mail.backends.console.EmailBackend"):
        email = CHANNEL_REGISTRY[ChannelCode.EMAIL]
        assert email.is_available is True
        assert email.is_demo is True


@override_settings(SMS_ADAPTER=REAL_SMS_ADAPTER)
def test_sms_becomes_available_with_a_non_console_adapter():
    sms = CHANNEL_REGISTRY[ChannelCode.SMS]
    assert sms.is_demo is False
    assert sms.is_available is True
    assert available_channels() == (ChannelCode.IN_APP, ChannelCode.SMS)


@override_settings(DEBUG=True, SMS_ADAPTER=REAL_SMS_ADAPTER)
def test_debug_never_makes_the_console_sms_adapter_available():
    """``DEBUG`` барои почта муҳим аст ва барои SMS — НЕ.

    Mailpit мактуби воқеиро НИГОҲ МЕДОРАД; ``ConsoleSmsAdapter`` ҳеҷ ҷо ҳеҷ
    чиз нигоҳ намедорад. Ин тест фарқро мустаҳкам мекунад, то касе рӯзе
    «барои осонӣ» ҳамон қоидаро ба ҳарду насӯзонад.
    """
    with override_settings(SMS_ADAPTER="apps.notifications.sms.ConsoleSmsAdapter"):
        assert CHANNEL_REGISTRY[ChannelCode.SMS].is_available is False


def test_registry_shape_and_lookup_helpers():
    assert tuple(CHANNEL_REGISTRY) == CHANNEL_CODES
    assert len(CHANNEL_REGISTRY) == 3
    assert is_known_channel(ChannelCode.EMAIL) is True
    assert is_known_channel("telegram") is False
    assert get_channel("telegram") is None
    payload = channel_catalog_payload()
    assert [item["code"] for item in payload] == list(CHANNEL_CODES)
    assert set(payload[0]) == {"code", "name_key", "is_available", "is_demo", "provider_hint"}
    # Матни намоишӣ дар backend НЕСТ — танҳо калиди тарҷума.
    assert all(item["name_key"].startswith("notifications.channel.") for item in payload)


# =============================================================================
# 2. Реестри қолаб — ЯГОНА
# =============================================================================
def test_the_eight_billing_templates_still_work_after_the_move():
    """Тести РЕГРЕССИЯ: реестр ҷои худро иваз кард, қарордод — не.

    *** ЧАРО ИН РӮЙХАТ АЗ ``KNOWN_TEMPLATES`` БА ``BILLING_TEMPLATES`` КӮЧИД ***

    Ин ТАҒЙИРИ ҚАСДОНАИ рафтор аст, на «сабз кардани тест». Нусхаи пешина
    ``set(KNOWN_TEMPLATES)``-ро бо ҳашт код ба таври ДАҚИҚ баробар мекард ва
    аз ин рӯ ҳар қолаби нави ғайрибиллингӣ онро мешикаст. Дар амал он реестрро
    ҳамчун «ҷадвали мактубҳои биллинг» қулф мекард — ва маҳз ҳамин қулф сабаб
    шуд, ки то Phase 16 ҲЕҶ қолаби маркетингӣ дар маҳсулот вуҷуд надошт,
    дарвозаи розигӣ ҳеҷ гоҳ кор намекард ва ҳамаи тестҳои он реестрро
    ``monkeypatch`` мекарданд.

    Даъвои АСЛИИ ин тест — «ҳашти биллинг ҷои худро гум накарданд ва ҳамоно
    render мешаванд» — пурра нигоҳ дошта шуд, вале акнун бо рӯйхати ҶУДОи
    ``BILLING_TEMPLATES`` ифода мешавад. Он рӯйхат маҳз ба ҳамин мақсад
    ҳаст ва қолаби нави корӣ дигар ба он даст намерасонад.
    """
    from apps.subscriptions import services_email

    assert set(BILLING_TEMPLATES) == {
        "welcome",
        "verify_email",
        "invoice_issued",
        "payment_received",
        "payment_failed",
        "trial_ending",
        "subscription_cancelled",
        "company_suspended",
    }
    # Ҳашт коди биллинг ҳамоно аз ``services_email`` дастрасанд.
    assert set(BILLING_TEMPLATES) <= set(services_email.KNOWN_TEMPLATES)
    for code in services_email.KNOWN_TEMPLATES:
        subject, body = services_email.render_email(code, {})
        assert subject and body
        # ``_SafeContext`` калиди набударо ба «—» табдил медиҳад, на ба KeyError.
        assert "{" not in subject and "{" not in body


def test_there_is_exactly_one_template_registry():
    """``services_email`` объектҳои АЙНАН ҳамонро re-export мекунад.

    Муқоиса бо ``is`` аст, на бо ``==``: ду луғати мазмунан баробар низ ду
    манбаи ҳақиқат мебуданд ва аз ҳам дур мешуданд.
    """
    from apps.notifications import templates
    from apps.subscriptions import services_email

    assert services_email.render_email is templates.render_email
    assert services_email.send_email is templates.send_email
    assert services_email.EmailTemplate is templates.EmailTemplate
    assert services_email.KNOWN_TEMPLATES is templates.KNOWN_TEMPLATES
    assert list(KNOWN_TEMPLATES) == list(TEMPLATE_REGISTRY)


def test_every_template_declares_channels_and_a_consent_category():
    """Категория барои дарвозаи розигӣ ҲАТМИСТ — калиди холӣ онро мекушт."""
    for code, definition in TEMPLATE_REGISTRY.items():
        assert definition.code == code
        assert definition.channels, f"{code}: канали эълоншуда нест"
        assert set(definition.channels) <= set(CHANNEL_CODES)
        assert definition.category in {
            TemplateCategory.TRANSACTIONAL,
            TemplateCategory.MARKETING,
        }


def test_all_billing_templates_are_transactional():
    """Ҳашт мактуби биллинг ба ҳодисаи молиявӣ посух медиҳанд, на ба фурӯш.

    Агар яке аз онҳо тасодуфан ``marketing`` мешуд, дарвозаи розигӣ онро
    мебаст ва муштарӣ дар бораи ҳисобномаи худ умуман намешунид. Ҳалқа акнун
    аз рӯи ``BILLING_TEMPLATES`` меравад, на аз рӯи тамоми реестр — вагарна
    ҳар қолаби нави маркетингӣ ин даъворо ба дурӯғ табдил медод, дар ҳоле ки
    худи даъво маҳз дар бораи ҲАШТИ биллинг аст.
    """
    for code in BILLING_TEMPLATES:
        assert TEMPLATE_REGISTRY[code].category == TemplateCategory.TRANSACTIONAL
        assert TEMPLATE_REGISTRY[code].channels == (ChannelCode.EMAIL,)
    assert EmailTemplate.INVOICE_ISSUED in KNOWN_TEMPLATES


def test_the_portal_announcement_is_a_real_marketing_template():
    """Дарвозаи розигӣ дар МАҲСУЛОТ роҳи иҷрошаванда дорад (Phase 16).

    То ин мавҷ реестр ҳатто ЯК қолаби ``marketing`` надошт. Оқибати он ноаён
    буд: ``services_bulk._consent_denial`` барои ҳар қолаби ғайримаркетингӣ
    фавран ``""`` бармегардонад — яъне ``marketing_consent``-и ҷамъовардаи
    ``CustomerRecipient`` ҲЕҶ ҶО санҷида намешуд ва ҳамаи харидорон паём
    мегирифтанд. Даъвои «розигӣ дур зада намешавад» танҳо дар бораи қолаби
    ``monkeypatch``-и тест рост меомад.

    Ин тест маҳз ҳамон холигоҳро мебандад: қолаби воқеӣ ҳаст ва категорияи он
    ``marketing`` мебошад.
    """
    definition = TEMPLATE_REGISTRY[MessageTemplate.PORTAL_ANNOUNCEMENT]
    assert definition.category == TemplateCategory.MARKETING
    assert MessageTemplate.PORTAL_ANNOUNCEMENT not in BILLING_TEMPLATES
    # ``in_app`` ҳатмист: сатри огоҳиномаи кабинет ХУДИ таҳвили in-app аст.
    assert set(definition.channels) == {ChannelCode.IN_APP, ChannelCode.EMAIL}
    # Реестри маркетингӣ дигар холӣ нест — вуруди дарвозаи розигӣ.
    from apps.notifications.templates import templates_for_category

    assert MessageTemplate.PORTAL_ANNOUNCEMENT in templates_for_category(TemplateCategory.MARKETING)


def test_unknown_template_code_falls_back_instead_of_raising():
    from apps.notifications.templates import render_email

    subject, body = render_email("no-such-template", {"x": 1})
    assert subject and body


# =============================================================================
# 3. ``DeliveryAttempt`` — идемпотентӣ дар сатҳи БАЗА
# =============================================================================
@pytest.fixture
def notification(make_company):
    company, owner, _membership = make_company(name="Acme LLC", slug="acme-channels")
    return Notification.objects.create(
        company=company,
        recipient=owner,
        type="membership.invited",
        title="Салом",
        body="матн",
    )


@pytest.mark.django_db
def test_duplicate_delivery_attempt_is_rejected_by_the_database(notification):
    """Ҳамон ``(notification, channel, attempt)`` ду бор навишта намешавад.

    Ин маҳз он мусобиқаест, ки ``filter().exists()`` + ``create()`` намебаст:
    ду worker ҳарду аз санҷиш мегузаштанд ва мактуб ду бор мерафт.
    """
    DeliveryAttempt.objects.create(
        notification=notification, channel=DeliveryAttempt.Channel.EMAIL, attempt=1
    )
    with pytest.raises(IntegrityError), transaction.atomic():
        DeliveryAttempt.objects.create(
            notification=notification, channel=DeliveryAttempt.Channel.EMAIL, attempt=1
        )


@pytest.mark.django_db
def test_a_different_attempt_number_or_channel_is_still_allowed(notification):
    """Маҳдудият такрорро мебандад, вале ТАКРОРИ ҚОНУНИРО не."""
    DeliveryAttempt.objects.create(
        notification=notification, channel=DeliveryAttempt.Channel.EMAIL, attempt=1
    )
    DeliveryAttempt.objects.create(
        notification=notification, channel=DeliveryAttempt.Channel.EMAIL, attempt=2
    )
    DeliveryAttempt.objects.create(
        notification=notification, channel=DeliveryAttempt.Channel.SMS, attempt=1
    )
    assert DeliveryAttempt.objects.filter(notification=notification).count() == 3


@pytest.mark.django_db
def test_send_notification_records_why_an_unavailable_channel_was_skipped(notification):
    """Канали хомӯш сатри ``failed``-и ОШКОР мегузорад, на хомӯшӣ.

    Маҳз ин сатр ба маъмур мегӯяд, ки чаро муштарӣ чизе нагирифт — пеш аз ин
    мавҷ ҷадвали ``DeliveryAttempt`` умуман як сатр ҳам надошт.
    """
    result = notification_tasks.send_notification(str(notification.id), "sms")
    assert result == "channel_unavailable"
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="sms")
    assert attempt.status == DeliveryAttempt.Status.FAILED
    assert attempt.error_code == "channel_unavailable"


@pytest.mark.django_db
def test_send_notification_rejects_a_channel_outside_the_registry(notification):
    assert notification_tasks.send_notification(str(notification.id), "telegram") == (
        "unknown_channel"
    )
    assert not DeliveryAttempt.objects.filter(notification=notification).exists()


@pytest.mark.django_db
def test_send_notification_returns_missing_for_an_unknown_id():
    import uuid

    assert notification_tasks.send_notification(str(uuid.uuid4()), "email") == "missing"


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", DEBUG=True)
@pytest.mark.django_db
def test_send_notification_actually_consults_the_consent_gate(notification):
    """НУҚТАИ ВАСЛ: ``services_gate.resolve_channels`` воқеан даъват мешавад.

    ``_gate_decision`` fallback-и мулоим дорад (агар модул набошад — иҷозат).
    Бе ин тест ҳамон fallback метавонист АБАДӢ кор кунад ва ҳеҷ кас
    намефаҳмид, ки дарвоза умуман васл нашудааст — маҳз ҳамон камбудии
    ``send_notification``-и Phase 1, танҳо як қабат болотар.
    """
    from django.core import mail

    from apps.notifications.models import NotificationPreference

    NotificationPreference.objects.create(
        user=notification.recipient,
        company=notification.company,
        event_type=notification.type,
        email_enabled=False,
    )

    result = notification_tasks.send_notification(str(notification.id), "email")

    assert result.startswith("blocked:"), f"дарвоза даъват нашуд: {result}"
    assert mail.outbox == []
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.FAILED
    assert attempt.error_code


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", DEBUG=True)
@pytest.mark.django_db
def test_send_notification_marks_a_demo_backend_as_skipped_not_sent(notification):
    """Backend-и НАМОИШӢ ``skipped_demo`` мегирад — на ``sent``.

    *** ЧАРО ИН ТЕСТ ДАР §W1-A ИВАЗ ШУД ***

    Дар §W0-B ин ҷо ``result == "sent"`` интизор мешуд ва далели он «мактуб ба
    ``mail.outbox`` расид» буд. Мавҷи §W1-A маҳз ҳамин далелро ботил кард:
    ``locmem`` (мисли консол ва ``ConsoleSmsAdapter``) ҳеҷ мактуби ВОҚЕӢ
    намефиристад — вай онро ба хотира мегузорад. Сатри ``sent`` дар ин ҳолат
    ба маъмур дурӯғ мегуфт: саволи «чаро муштарӣ нагирифт?» ҷавоби «фиристода
    шуд» мегирифт ва ҷустуҷӯ дар ҷои нодуруст мерафт.

    Акнун ``DeliveryAttempt.Status.SKIPPED_DEMO`` ҳақиқатро мегӯяд ва
    ``is_demo``-и реестри канал ягона манбаи он қарор аст. Роҳи МУВАФФАҚ бо
    backend-и ғайринамоишӣ дар ``tests/test_notifications_delivery.py`` санҷида
    мешавад.
    """
    from django.core import mail

    result = notification_tasks.send_notification(str(notification.id), "email")
    assert result == "skipped_demo"
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.SKIPPED_DEMO
    assert attempt.status != DeliveryAttempt.Status.SENT
    assert attempt.sent_at is None
    # Мактуб ба ``outbox`` низ намеравад: мо ҳатто кӯшиш намекунем.
    assert mail.outbox == []


# =============================================================================
# 4. Retention
# =============================================================================
@pytest.mark.django_db
def test_purge_removes_old_read_notifications_but_never_unread(make_company):
    """Ягона қоидаи ҚАТЪИИ retention: сатри НОХОНДА ҳеҷ гоҳ намеравад.

    Огоҳиномаи нохондаи кӯҳна маънои «ин корро касе ҳанӯз надидааст»-ро дорад
    (рухсатии дароз, корманди навбаромада). Ҳазфи он ба корбар мегуфт, ки
    ҳама чиз хуб аст — дар ҳоле ки коре бе назорат мондааст.
    """
    company_a, owner_a, _ = make_company(name="Alpha", slug="alpha-purge")
    company_b, owner_b, _ = make_company(name="Beta", slug="beta-purge")
    old = timezone.now() - dt.timedelta(days=400)

    def _make(company, recipient, status):
        row = Notification.objects.create(
            company=company, recipient=recipient, type="x.y", title="t", status=status
        )
        Notification.all_objects.filter(pk=row.pk).update(created_at=old)
        return row

    old_read_a = _make(company_a, owner_a, Notification.Status.READ)
    old_unread_a = _make(company_a, owner_a, Notification.Status.UNREAD)
    old_read_b = _make(company_b, owner_b, Notification.Status.READ)
    fresh_read_a = Notification.objects.create(
        company=company_a,
        recipient=owner_a,
        type="x.y",
        title="t",
        status=Notification.Status.READ,
    )

    result = notification_tasks.purge_notifications(days=90)

    assert result["deleted"] == 2  # ҳарду ширкат — вазифа глобалист
    alive = set(Notification.all_objects.values_list("pk", flat=True))
    assert old_unread_a.pk in alive, "сатри НОХОНДА ҳазф шуд — қоидаи қатъӣ шикаст"
    assert fresh_read_a.pk in alive
    assert old_read_a.pk not in alive
    assert old_read_b.pk not in alive


@pytest.mark.django_db
def test_purge_is_disabled_with_a_non_positive_retention(make_company):
    company, owner, _ = make_company(name="Gamma", slug="gamma-purge")
    row = Notification.objects.create(
        company=company, recipient=owner, type="x.y", title="t", status=Notification.Status.READ
    )
    Notification.all_objects.filter(pk=row.pk).update(
        created_at=timezone.now() - dt.timedelta(days=999)
    )
    result = notification_tasks.purge_notifications(days=0)
    assert result["reason"] == "invalid_retention_days"
    assert Notification.all_objects.filter(pk=row.pk).exists()


def test_retention_default_is_enabled_and_reasonable():
    """Пешфарз ФАЪОЛ аст — бар хилофи файл ва аудит (онҳо ҳуҷҷатанд)."""
    from django.conf import settings

    assert settings.NOTIFICATION_RETENTION_DAYS > 0
    assert notification_tasks.DEFAULT_RETENTION_DAYS == 90


# =============================================================================
# 5. Реестрҳои муштарак: хато, иҷозат, throttle
# =============================================================================
NEW_ERROR_CODES = {
    "MESSAGE_NOT_FOUND": (404, err.MessageNotFound),
    "MESSAGE_CHANNEL_UNAVAILABLE": (422, err.MessageChannelUnavailable),
    "MESSAGE_CONSENT_REQUIRED": (403, err.MessageConsentRequired),
    "MESSAGE_QUIET_HOURS": (422, err.MessageQuietHours),
    "MESSAGE_BULK_LIMIT_EXCEEDED": (422, err.MessageBulkLimitExceeded),
    "TEMPLATE_NOT_FOUND": (404, err.TemplateNotFound),
    "TEMPLATE_RENDER_FAILED": (422, err.TemplateRenderFailed),
    "AUTOMATION_NOT_FOUND": (404, err.AutomationNotFound),
    "AUTOMATION_INVALID_TRIGGER": (422, err.AutomationInvalidTrigger),
}


@pytest.mark.parametrize(("name", "expected"), sorted(NEW_ERROR_CODES.items()))
def test_new_error_codes_exist_in_all_three_places(name: str, expected):
    """Реестр СЕ ҷо дорад ва ҳар се ҳатмист.

    Коди дар ``ErrorCode`` буда, вале дар ``DEFAULT_HTTP_STATUS`` набуда, аз
    ``AppError`` статуси пешфарзи 500-ро мегирифт — яъне хатои корӣ ба мизоҷ
    ҳамчун садамаи сервер менамуд.
    """
    status, exception_class = expected
    code = getattr(ErrorCode, name)
    assert DEFAULT_HTTP_STATUS[code] == status
    assert exception_class.code == code
    assert exception_class().http_status == status


def test_bulk_limit_code_is_separate_from_the_phase_2_one():
    """``bulk_limit_exceeded``-и Phase 2 ва коди нав ду чизи гуногунанд."""
    assert ErrorCode.MESSAGE_BULK_LIMIT_EXCEEDED != ErrorCode.BULK_LIMIT_EXCEEDED


def test_quiet_hours_and_bulk_limit_are_not_429():
    """Ҳеҷ яке 429 нест — вагарна скрипт ба ҳалқаи беохири такрор меафтод."""
    assert DEFAULT_HTTP_STATUS[ErrorCode.MESSAGE_QUIET_HOURS] != 429
    assert DEFAULT_HTTP_STATUS[ErrorCode.MESSAGE_BULK_LIMIT_EXCEEDED] != 429


NEW_PERMISSIONS = {
    "message.view": "low",
    "message.send": "medium",
    "message.send_bulk": "high",
    "template.view": "low",
    "template.manage": "medium",
    "automation.view": "low",
    "automation.manage": "high",
    "notification.view_all": "high",
}


@pytest.mark.parametrize(("code", "risk"), sorted(NEW_PERMISSIONS.items()))
def test_new_permissions_are_registered_with_the_declared_risk(code: str, risk: str):
    assert code in ALL_CODES
    row = next(item for item in PERMISSIONS if item[0] == code)
    assert row[3] == risk, f"{code}: сатҳи хатар бояд «{risk}» бошад"


def test_permission_codes_are_unique():
    assert len(ALL_CODES) == len(set(ALL_CODES))


def test_the_three_messaging_scopes_are_configured():
    """``check_throttle_scopes`` бояд ТОЗА бошад.

    Scope-и бе rate ба сатили эҳтиётии ``60/min`` меафтад — ва бо он
    ``message_send_bulk`` 60 партияи оммавӣ дар як дақиқа иҷозат медод.
    """
    assert set(MESSAGING_SCOPES) == {
        ThrottleScope.MESSAGE_SEND,
        ThrottleScope.MESSAGE_SEND_BULK,
        ThrottleScope.TEMPLATE_PREVIEW,
    }
    errors = check_throttle_scopes()
    assert errors == [], f"scope-и бе rate: {[e.msg for e in errors if isinstance(e, Error)]}"


@override_settings(
    REST_FRAMEWORK={"DEFAULT_THROTTLE_RATES": {}},
)
def test_the_system_check_actually_fails_when_a_rate_is_missing():
    """Санҷиш худаш кор мекунад — вагарна тести боло «сабз»-и бемаъно буд."""
    errors = check_throttle_scopes()
    assert errors and errors[0].id == "buildhub.E001"
    assert ThrottleScope.MESSAGE_SEND_BULK in errors[0].msg


# =============================================================================
# 6. Каталоги рӯйдод ва филтри канали БЕРУНӢ
# =============================================================================
@pytest.mark.parametrize(
    "code",
    ["message.sent", "message.failed", "message.bulk_completed", "automation.triggered"],
)
def test_new_event_codes_are_in_the_catalog(code: str):
    assert is_known_event(code) is True
    assert EVENT_CATALOG[code].domain == "notifications"
    assert EVENT_CATALOG[code].name_key.startswith("integrations.events.")


def test_the_messaging_envelope_matches_the_consumer_handler():
    """Қарордоди транспорт: набудани метод ПАЙВАСТАГИИ WebSocket-ро мекушад."""
    from apps.notifications.consumers import NotificationConsumer

    assert messaging_events.EVENT_TYPE == "messaging.event"
    assert messaging_events.CONSUMER_HANDLER == "messaging_event"
    assert hasattr(NotificationConsumer, messaging_events.CONSUMER_HANDLER)


def test_the_documents_envelope_also_has_its_handler():
    """Регрессияи Phase 13: ``documents_event`` ҳангоми аудит ГУМ ёфт шуд."""
    from apps.documents import events as documents_events
    from apps.notifications.consumers import NotificationConsumer

    assert hasattr(NotificationConsumer, documents_events.CONSUMER_HANDLER)


MESSAGE_CONTENT_KEYS = (
    "recipient_email",
    "recipient_phone",
    "message_body",
    "subject",
    "to",
    "cc",
)


@pytest.mark.parametrize("key", MESSAGE_CONTENT_KEYS)
def test_message_content_keys_are_denied_on_the_external_channel(key: str):
    assert key in EXTERNAL_DENY_KEYS


def test_the_external_payload_never_carries_message_content():
    """Ду филтр пай дар пай — рӯйхати сафеди домен, сипас рӯйхати сиёҳи берунӣ.

    Ин ҷо ҳарду роҳ санҷида мешаванд: калиди умуман ношинос (``body``) ва
    калиде, ки шояд рӯзе ба рӯйхати сафед афтад (``subject``).
    """
    dirty = {
        "message_id": "11111111-1111-1111-1111-111111111111",
        "status": "sent",
        "channel": "email",
        # Мазмун ва PII — ҳеҷ яке набояд гузарад
        "subject": "Қарзи шумо 48 000 сомонӣ",
        "message_body": "Ҳурматманд Раҳимов А., то 5-уми моҳ пардохт кунед",
        "body": "ҳамон матн бо номи дигар",
        "to": "ali@example.com",
        "cc": "buh@example.com",
        "recipient_email": "ali@example.com",
        "recipient_phone": "+992900000000",
    }
    clean = scrub_for_external("message.sent", dirty)

    assert clean["status"] == "sent"
    assert clean["channel"] == "email"
    assert clean["message_id"] == "11111111-1111-1111-1111-111111111111"
    for key in (*MESSAGE_CONTENT_KEYS, "body"):
        assert key not in clean, f"калиди «{key}» ба сервери БЕГОНА рафт"


def test_the_internal_whitelist_also_drops_message_content():
    """Филтри ДОХИЛӢ низ мазмунро намебарад — гурӯҳи ширкат ба ҳама мерасад."""
    clean = messaging_events.scrub_payload(
        {
            "message_id": "abc",
            "status": "failed",
            "reason_code": "consent_missing",
            "subject": "махфӣ",
            "body": "махфӣ",
            "title": "махфӣ",
            "recipient_email": "ali@example.com",
        }
    )
    assert clean == {"message_id": "abc", "status": "failed", "reason_code": "consent_missing"}


def test_broadcast_never_lets_the_payload_overwrite_the_event_name():
    """``event`` ПАС аз spread — ҳамон қоидаи ҳамаи доменҳо."""
    captured: list[dict] = []

    class _Layer:
        async def group_send(self, group, message):
            captured.append(message)

    import apps.notifications.events as module

    original = module.log
    try:
        from unittest import mock

        with mock.patch("channels.layers.get_channel_layer", return_value=_Layer()):
            module.broadcast_messaging(
                "c1", messaging_events.MESSAGE_SENT, {"event": "спуф", "status": "sent"}
            )
    finally:
        module.log = original

    assert captured, "пахш нашуд"
    assert captured[0]["payload"]["event"] == messaging_events.MESSAGE_SENT


def test_broadcast_never_raises_when_the_channel_layer_is_down():
    """Best-effort: афтидани Redis дархости кориро вайрон намекунад."""
    from unittest import mock

    with mock.patch("channels.layers.get_channel_layer", side_effect=RuntimeError("down")):
        messaging_events.broadcast_messaging("c1", messaging_events.MESSAGE_SENT, {"status": "x"})


# =============================================================================
# 7. Provider
# =============================================================================
def test_outbound_message_kind_exists_but_registers_no_provider():
    """Навъ ҳаст, сатр НЕСТ — қоидаи «танҳо ҳамроҳи адаптери воқеӣ».

    ``ConsoleSmsAdapter`` адаптери воқеӣ нест, бинобар ин ҳеҷ provider сабт
    намешавад — на ҳамчун корӣ ва на ҳамчун ``is_demo``. Тамғаи «намоишӣ»
    ҳамоно як сатри пайвасти воқеан имконнопазирро месохт.
    """
    assert ProviderKind.OUTBOUND_MESSAGE == "outbound_message"
    kinds = {definition.kind for definition in PROVIDER_REGISTRY.values()}
    assert ProviderKind.OUTBOUND_MESSAGE not in kinds
    assert all(definition.is_demo is False for definition in PROVIDER_REGISTRY.values())


@pytest.mark.django_db
def test_backing_state_knows_the_new_kind(make_company):
    """``resolve_connection_state`` бе ин калид ҳамеша ``error`` медод."""
    from apps.integrations.services_overview import backing_state

    company, _owner, _ = make_company(name="Delta", slug="delta-provider")
    state = backing_state(company)
    assert ProviderKind.OUTBOUND_MESSAGE in state
    # Дар муҳити тест на почта ва на SMS кор намекунад → сифр.
    assert state[ProviderKind.OUTBOUND_MESSAGE] == 0


@override_settings(EMAIL_BACKEND=SMTP_BACKEND, SMS_ADAPTER=REAL_SMS_ADAPTER)
@pytest.mark.django_db
def test_backing_state_counts_only_the_outbound_channels(make_company):
    """``in_app`` ҳисоб НАМЕШАВАД — вагарна пайванд ҳамеша ``connected`` менамуд."""
    from apps.integrations.services_overview import backing_state

    company, _owner, _ = make_company(name="Epsilon", slug="epsilon-provider")
    assert backing_state(company)[ProviderKind.OUTBOUND_MESSAGE] == 2
