"""Phase 16, §W1 — канали ВОҚЕИИ таҳвил ба муштарӣ.

Ин файл се холигоҳи ба ҳам вобастаро мебандад ва ҳар се то ин мавҷ ХОМӮШ
буданд — яъне ҳеҷ тест, ҳеҷ хатогӣ ва ҳеҷ сатри журнал дар бораи онҳо
нагуфта буд:

1. ``invite_customer`` токен месохт ва ҳеҷ ҷо намефиристод. Дар dev
   ``PORTAL_EXPOSE_INVITE_TOKEN`` онро ба ҷавоби API мегузошт ва камбудӣ
   ноаён мемонд; дар production ҳамон калид ``False`` аст — яъне ҷараён
   умуман кор намекард.
2. ``notify_customer`` танҳо сатри in-app месохт; чекбокси ``channel_email``
   дар UI ваъдаи иҷронашуда буд.
3. ``PORTAL_ACTIVATION_URL_BASE`` пешфарзи ХОЛӢ дошт ва бе он линки фаъолсозӣ
   ба худи токени хом табдил меёфт — линки ВАЙРОН, на хато.

*** ЧАРО ``django_capture_on_commit_callbacks`` ДАР ҲАР ҶО ***

Ҳам мактуби даъват ва ҳам таҳвили огоҳинома ҚАСДАН аз ``transaction.on_commit``
мегузаранд (мактуб ФАКТи анҷомёфтаро эълон мекунад ва rollback онро
барнамегардонад). Дар тести ``django_db``-и оддӣ транзаксия ҳеҷ гоҳ commit
намешавад, бинобар ин callback-ҳо бе ин менеджер УМУМАН иҷро намешаванд ва
тест бе ягон assert сабз мешуд.

*** ЧАРО ``EMAIL_BACKEND`` дар як қисми тестҳо иваз мешавад ***

``locmem``-и тестӣ дар ``apps/notifications/channels.py`` ҳамчун НАМОИШӢ
шинохта мешавад ва бо ``DEBUG=False`` канал умуман «дастнорас» аст. Ин барои
мактуби ДАЪВАТ аҳамият надорад (он ба ``send_mail`` мустақим меравад — ҳамон
роҳи даъвати корманд), вале барои қабати ТАҲВИЛи Phase 14 муҳим аст: маҳз он
ҷо фарқи ``skipped_demo`` ва ``channel_unavailable`` зиндагӣ мекунад.
"""

from __future__ import annotations

import logging

import pytest
from django.core import mail
from django.test import override_settings

from apps.audit.models import AuditEvent
from apps.crm.models import CRMContact
from apps.notifications.models import DeliveryAttempt, Notification
from apps.portal import events as portal_events
from apps.portal import notifications as portal_notifications
from apps.portal import services_customer

pytestmark = [pytest.mark.django_db, pytest.mark.security]

CUSTOMERS_URL = "/api/v1/customers/"
PORTAL_ACTIVATE = "/api/v1/portal/auth/activate/"
PASSWORD = "Str0ng-Passw0rd!"

#: Backend-и почта, ки ``channels.py`` онро НАМОИШӢ мешуморад.
DEMO_EMAIL = "django.core.mail.backends.locmem.EmailBackend"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Сатилҳои throttle байни тестҳо тоза мешаванд.

    ``portal_activate`` ҳадди 5/дақиқа дорад ва cache-и ``locmem`` дар доираи як
    process зинда мемонад: бе ин fixture тести шашум 429 мегирифт ва нокомӣ ба
    мавзӯи ин файл (таҳвил) ҳеҷ рабте намедошт. Ҳамон fixture дар
    ``test_portal_customer.py`` низ ҳаст ва бо ҳамин сабаб пайдо шудааст.
    """
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _customer(company, actor, *, email="buyer@example.com", phone="992446006161"):
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Алишер",
        last_name="Ҷӯраев",
        display_name="Алишер Ҷ.",
        email=email,
        primary_phone=phone,
    )
    return services_customer.create_customer(company=company, contact=contact, actor=actor)


def _activate(api, company, customer, actor):
    """Даъват + фаъолсозӣ; профили ФАЪОЛи дорои ``user`` бармегардонад."""
    _invitation, raw = services_customer.invite_customer(customer=customer, actor=actor)
    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 200, resp.content
    customer.refresh_from_db()
    return customer


# =============================================================================
# 1. Даъват воқеан фиристода мешавад
# =============================================================================
def test_invitation_sends_an_email_that_carries_a_working_activation_link(
    make_company, django_capture_on_commit_callbacks
):
    """Мактуб меравад ва линки он маҳз ҳамон шаклест, ки саҳифа мехонад.

    Ин ягона assert-и «токен дар матн ҳаст» нест: линк ҳам санҷида мешавад,
    зеро камбудии аслӣ маҳз дар ШАКЛи он буд — ``<base>/<token>`` линки 404
    месохт, дар ҳоле ки ``app/activate/page.tsx`` токенро аз ``?token=``
    мегирад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)

    mail.outbox.clear()
    with django_capture_on_commit_callbacks(execute=True):
        _invitation, raw_token = services_customer.invite_customer(customer=customer, actor=owner)

    assert len(mail.outbox) == 1
    message = mail.outbox[0]
    assert message.to == ["buyer@example.com"]
    assert company.name in message.subject
    # Токени хом дар МАТН ногузир аст — вай худи эътимодномаи фаъолсозист.
    assert raw_token in message.body
    assert f"?token={raw_token}" in message.body


def test_the_invitation_link_matches_the_page_contract(settings):
    """Линк ``<base>?token=<токен>`` мешавад, на ``<base>/<токен>``."""
    settings.PORTAL_ACTIVATION_URL_BASE = "https://portal.example.com/customer/activate/"
    url = services_customer.build_activation_url("abc-123")
    assert url == "https://portal.example.com/customer/activate?token=abc-123"

    # Асосе, ки аллакай query дорад, дуюмбора ``?`` намегирад.
    settings.PORTAL_ACTIVATION_URL_BASE = "https://portal.example.com/go?lang=tg"
    assert services_customer.build_activation_url("abc") == (
        "https://portal.example.com/go?lang=tg&token=abc"
    )


def test_the_staff_view_and_the_email_build_the_very_same_link():
    """Як нусхаи сохтани линк — QA ва муштарӣ ҳамон чизро мегиранд."""
    from apps.portal import views_staff_customer

    assert views_staff_customer.build_activation_url is services_customer.build_activation_url


# =============================================================================
# 2. Токен ба log, audit ва ҷавоби production НАМЕРАВАД
# =============================================================================
def test_the_raw_token_never_reaches_the_log(
    make_company, django_capture_on_commit_callbacks, caplog
):
    """Ҳам матни паём ва ҳам ``extra``-и ҳар сатр санҷида мешавад.

    ``caplog.text`` танҳо матни рендершударо медиҳад, вале журнали сохтории мо
    маълумотро маҳз дар ``extra`` мебарад — тести танҳо-``text`` калиди
    ``{"activation_url": ...}``-и тасодуфан иловашударо НАМЕДИД.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)

    caplog.set_level(logging.DEBUG)
    with django_capture_on_commit_callbacks(execute=True):
        _invitation, raw_token = services_customer.invite_customer(customer=customer, actor=owner)

    assert raw_token not in caplog.text
    for record in caplog.records:
        assert raw_token not in record.getMessage()
        for value in record.__dict__.values():
            assert raw_token not in str(value)


def test_the_raw_token_never_reaches_the_audit_trail(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    _invitation, raw_token = services_customer.invite_customer(customer=customer, actor=owner)

    event = AuditEvent.objects.filter(action="customer.invited").order_by("-created_at").first()
    assert event is not None
    assert raw_token not in str(event.new_values)
    assert raw_token not in str(event.old_values)
    # Гиранда ҳамоно танҳо дар шакли МАСКШУДА.
    assert event.new_values["target"] != customer.contact.email


def test_production_response_hides_the_token_while_the_email_still_carries_it(
    make_company, auth_client, settings, django_capture_on_commit_callbacks
):
    """Ҷавоби API дигар ягона роҳи расидани токен нест — ва набояд бошад."""
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    client = auth_client(owner, company)

    settings.PORTAL_EXPOSE_INVITE_TOKEN = False
    mail.outbox.clear()
    with django_capture_on_commit_callbacks(execute=True):
        resp = client.post(f"{CUSTOMERS_URL}{customer.id}/invite/", {}, format="json")

    assert resp.status_code == 200, resp.content
    body = resp.json()
    assert body["activation_token"] is None
    assert body["activation_url"] is None
    # Вале ҷараён МУРДА нест: мактуб рафт ва линки корӣ дорад.
    assert len(mail.outbox) == 1
    assert "?token=" in mail.outbox[0].body


# =============================================================================
# 3. Асоси линки танзимнашуда — хатои ВОЗЕҲ
# =============================================================================
def test_an_empty_activation_base_refuses_the_invite_instead_of_mailing_a_broken_link(
    make_company, settings, django_capture_on_commit_callbacks
):
    """Рад бо 503 — ва ҳеҷ сатри даъват, ҳеҷ мактуб.

    Санҷиши «сатр сохта нашуд» аз худи хато МУҲИМТАР аст: даъвати нав
    даъватҳои пешинро БЕКОР мекунад, бинобар ин даъвати нимроҳ мурда
    дастрасии кориро низ мекушт.
    """
    from apps.common import exceptions as err
    from apps.portal.models_customer import CustomerInvitation

    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner)
    settings.PORTAL_ACTIVATION_URL_BASE = "   "

    mail.outbox.clear()
    with (
        django_capture_on_commit_callbacks(execute=True),
        pytest.raises(err.ServiceUnavailable) as excinfo,
    ):
        services_customer.invite_customer(customer=customer, actor=owner)

    assert excinfo.value.http_status == 503
    assert excinfo.value.details == {"setting": "PORTAL_ACTIVATION_URL_BASE"}
    assert not CustomerInvitation.objects.filter(customer=customer).exists()
    assert mail.outbox == []


def test_an_empty_activation_base_is_never_papered_over_with_the_bare_token(settings):
    """Рафтори кӯҳна: базаи холӣ → худи токен ҳамчун «линк»."""
    from apps.common import exceptions as err

    settings.PORTAL_ACTIVATION_URL_BASE = ""
    with pytest.raises(err.ServiceUnavailable):
        services_customer.build_activation_url("raw-token-value")


# =============================================================================
# 4. ``notify_customer`` акнун аз қабати таҳвил мегузарад
# =============================================================================
@override_settings(EMAIL_BACKEND=DEMO_EMAIL, DEBUG=True)
def test_notify_customer_produces_a_delivery_attempt_for_the_email_channel(
    api, make_company, django_capture_on_commit_callbacks
):
    """Сатри ``DeliveryAttempt`` месозад — ва он ``skipped_demo`` аст, на ``sent``.

    ``DEBUG=True`` канали почтаро ДАСТРАС мекунад (dev бо Mailpit кор мекунад),
    вале backend-и ``locmem`` ҳамоно НАМОИШӢ мемонад. Маҳз ҳамин ҷуфт қоидаи
    Phase 14-ро месанҷад: канали намоишӣ ҳеҷ гоҳ ``sent`` намегирад, вагарна
    журнал «фиристода шуд»-и дурӯғ менавишт.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)

    with django_capture_on_commit_callbacks(execute=True):
        portal_notifications.notify_customer(
            customer=customer,
            event=portal_events.PAYMENT_CONFIRMED,
            data={"payment_id": "42"},
        )

    notification = Notification.objects.get(
        recipient_id=customer.user_id, type=portal_events.PAYMENT_CONFIRMED
    )
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.SKIPPED_DEMO
    assert attempt.error_code == "channel_demo"
    # ``in_app`` аз ин роҳ НАМЕГУЗАРАД: сатр ва WebSocket аллакай дар
    # ``notify()`` рафтаанд ва task-и дуюм танҳо сатри такрорӣ месохт.
    assert not DeliveryAttempt.objects.filter(notification=notification, channel="in_app").exists()


@override_settings(EMAIL_BACKEND=DEMO_EMAIL, DEBUG=True)
def test_a_customer_who_switched_email_off_gets_no_delivery_attempt(
    api, make_company, django_capture_on_commit_callbacks
):
    """Чекбокси ``channel_email`` дигар ваъдаи иҷронашуда нест.

    Сатри in-app ҳамоно сохта мешавад (муштарӣ маҳз онро мехост), вале ҳеҷ
    кӯшиши таҳвили беруна ба навбат намеравад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    services_customer.update_preference(customer=customer, channel_email=False)
    customer.refresh_from_db()

    with django_capture_on_commit_callbacks(execute=True):
        portal_notifications.notify_customer(
            customer=customer, event=portal_events.PAYMENT_CONFIRMED, data={"payment_id": "42"}
        )

    notification = Notification.objects.get(
        recipient_id=customer.user_id, type=portal_events.PAYMENT_CONFIRMED
    )
    assert not DeliveryAttempt.objects.filter(notification=notification).exists()


@override_settings(EMAIL_BACKEND=DEMO_EMAIL, DEBUG=True)
def test_an_event_type_the_customer_filtered_out_reaches_no_channel_at_all(
    api, make_company, django_capture_on_commit_callbacks
):
    """Филтри МАЗМУН болотар аз ҳар канал меистад — на сатр, на мактуб."""
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    services_customer.update_preference(
        customer=customer, event_types=[portal_events.CONTRACT_AVAILABLE]
    )
    customer.refresh_from_db()

    with django_capture_on_commit_callbacks(execute=True):
        portal_notifications.notify_customer(
            customer=customer, event=portal_events.PAYMENT_CONFIRMED, data={"payment_id": "42"}
        )

    assert not Notification.objects.filter(
        recipient_id=customer.user_id, type=portal_events.PAYMENT_CONFIRMED
    ).exists()
    assert not DeliveryAttempt.objects.exists()


@override_settings(EMAIL_BACKEND=DEMO_EMAIL, DEBUG=True)
def test_in_app_off_with_email_on_now_really_delivers_by_email(
    api, make_company, django_capture_on_commit_callbacks
):
    """ҚАРЗ ПАРДОХТА ШУД — ва ин ТАҒЙИРИ ҚАСДОНАИ РАФТОР аст.

    *** ЧАРО ТЕСТИ ПЕШИНА БОЗНАВИСӢ ШУД, НА «САБЗ КАРДА» ***

    Тести пешина (``test_in_app_off_still_blocks_the_row``) рафтори ҶОРИРО
    содиқона мустаҳкам мекард ва ошкоро мегуфт: «рӯзи ҳалли қарз маҳз ҳамин
    assert меафтад ва касро ба ин ҷо меорад». Ҳамон рӯз ҳозир аст.

    То Phase 16 он ҷуфт (in-app хомӯш + почта фаъол) СОХТА НАМЕШУД: қуттии
    почта дар UI ``disabled`` менишаст ва қарз безарар буд. Ҳоло
    ``ProfileSettings`` ҳолати каналро аз реестри зинда мегирад ва бо SMTP-и
    воқеӣ харидор ин ҷуфтро бо ду клик месозад — «Танзимот нигоҳ дошта шуд»-ро
    мебинад ва дигар ҳеҷ гоҳ ҳеҷ чиз намегирад. Ваъдаи иҷронашуда аз дари
    дигар баргашт.

    Рафтори НАВ: сатри ``Notification`` сохта мешавад (вагарна ``DeliveryAttempt``
    лангар надорад), вале ``hidden_in_app=True`` мегирад ва аз рӯйхати кабинет
    берун мемонад. Ҳамин тавр «почта ҳа, in-app не» воқеан кор мекунад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    services_customer.update_preference(customer=customer, channel_in_app=False, channel_email=True)
    customer.refresh_from_db()

    with django_capture_on_commit_callbacks(execute=True):
        portal_notifications.notify_customer(
            customer=customer, event=portal_events.PAYMENT_CONFIRMED, data={"payment_id": "42"}
        )

    notification = Notification.objects.get(
        recipient_id=customer.user_id, type=portal_events.PAYMENT_CONFIRMED
    )
    # Сатр ҳаст — вале маҳз ҳамчун ЛАНГАРИ таҳвил, на ҳамчун сатри кабинет.
    assert notification.hidden_in_app is True
    # Ва почта воқеан аз қабати таҳвил гузашт. ``skipped_demo`` (на ``sent``)
    # аз сабаби backend-и намоишии тест аст — ҳамон қоидаи Phase 14.
    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.SKIPPED_DEMO


@override_settings(EMAIL_BACKEND=DEMO_EMAIL, DEBUG=True)
def test_the_hidden_row_never_shows_up_in_the_portal_inbox(
    api, make_company, auth_client, django_capture_on_commit_callbacks
):
    """Лангари таҳвил на дар рӯйхат, на дар зангӯла пайдо мешавад.

    Ин нимаи ДУЮМИ ислоҳ аст ва бе он ислоҳи аввал камбудии наверо месохт:
    харидоре, ки «дар худи кабинет»-ро ХОМӮШ кардааст, ҳамон огоҳиномаро дар
    кабинет мебинад ва зангӯлаи «1»-ро мегирад, ки ҳеҷ гоҳ хонда намешавад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    services_customer.update_preference(customer=customer, channel_in_app=False, channel_email=True)
    customer.refresh_from_db()

    with django_capture_on_commit_callbacks(execute=True):
        portal_notifications.notify_customer(
            customer=customer, event=portal_events.PAYMENT_CONFIRMED, data={"payment_id": "42"}
        )

    client = auth_client(customer.user, company)
    listed = client.get("/api/v1/portal/notifications/")
    counted = client.get("/api/v1/portal/notifications/unread-count/")

    assert listed.status_code == 200, listed.content
    body = listed.json()
    rows = body["results"] if isinstance(body, dict) else body
    assert rows == []
    assert counted.status_code == 200, counted.content
    assert counted.json()["count"] == 0


@override_settings(EMAIL_BACKEND=DEMO_EMAIL, DEBUG=True)
def test_in_app_off_and_every_other_channel_off_still_writes_nothing(
    api, make_company, django_capture_on_commit_callbacks
):
    """Ҳеҷ канал — ҳеҷ сатр. Лангари бе таҳвил ба ҳеҷ кас намерасид.

    Ин сарҳади ислоҳ аст: сатри пинҳонӣ ТАНҲО он вақт сохта мешавад, ки
    воқеан канали берунӣ вуҷуд дошта бошад. Вагарна ҷадвали зудрӯянда бо
    сатрҳое пур мешуд, ки на дида мешаванд, на фиристода.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    services_customer.update_preference(
        customer=customer, channel_in_app=False, channel_email=False, channel_sms=False
    )
    customer.refresh_from_db()

    with django_capture_on_commit_callbacks(execute=True):
        portal_notifications.notify_customer(
            customer=customer, event=portal_events.PAYMENT_CONFIRMED, data={"payment_id": "42"}
        )

    assert not Notification.objects.filter(
        recipient_id=customer.user_id, type=portal_events.PAYMENT_CONFIRMED
    ).exists()
    assert not DeliveryAttempt.objects.exists()


@override_settings(EMAIL_BACKEND=DEMO_EMAIL, DEBUG=True)
def test_a_disabled_portal_gets_no_delivery_even_with_every_channel_on(
    api, make_company, django_capture_on_commit_callbacks
):
    """Дарвозаи ЭГАДОРӢ пеш аз дарвозаи канал меистад.

    Ба ҳисоби басташуда мактуб фиристодан маънои ошкор кардани ҳаракати
    ҳуҷҷатро ба шахсест, ки дастрасиаш маҳз гирифта шудааст.
    """
    from apps.portal.models_customer import PortalStatus

    company, owner, _ = make_company("Acme", slug="acme")
    customer = _activate(api, company, _customer(company, owner), owner)
    services_customer.set_portal_status(
        customer=customer, to_status=PortalStatus.DISABLED, actor=owner, reason="қарздор"
    )

    with django_capture_on_commit_callbacks(execute=True):
        portal_notifications.notify_customer(
            customer=customer, event=portal_events.PAYMENT_CONFIRMED, data={"payment_id": "42"}
        )

    assert not Notification.objects.filter(recipient_id=customer.user_id).exists()
    assert not DeliveryAttempt.objects.exists()


# =============================================================================
# 5. Изолятсияи tenant
# =============================================================================
def test_an_invitation_of_company_a_never_reaches_company_b(
    api, make_company, django_capture_on_commit_callbacks
):
    """Мактуб танҳо ба гирандаи ҳамон tenant меравад ва токен ба B намерасад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    customer_a = _customer(company_a, owner_a, email="a@example.com", phone="992446006161")
    _customer(company_b, owner_b, email="b@example.com", phone="992446006162")

    mail.outbox.clear()
    with django_capture_on_commit_callbacks(execute=True):
        _invitation, raw_token = services_customer.invite_customer(
            customer=customer_a, actor=owner_a
        )

    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == ["a@example.com"]
    assert company_b.name not in mail.outbox[0].subject
    assert company_b.name not in mail.outbox[0].body

    # Ҳамон токен дар tenant-и B ҳатто ҳамчун токен вуҷуд надорад.
    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw_token, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company_b.id),
    )
    assert resp.status_code == 400
