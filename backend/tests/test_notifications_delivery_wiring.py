"""Phase 19 — роҳи МАРКАЗИИ таҳвил ва истиноди воқеии «бекор кардани обуна».

*** ЧӢ ИН ФАЙЛ МЕБАНДАД ***

Аудити мустақил ду камбудии P0-ро бо далели зинда исбот кард:

1. **Танзимоти огоҳиномаи КОРМАНД ҳеҷ гоҳ хонда намешуд.** ``queue_delivery``
   ягона роҳи таҳвил буд ва онро ТАНҲО ``apps/portal/notifications.py`` даъват
   мекард. Дар базаи намоишӣ 1602 сатри ``Notification`` ва ҳамагӣ 1 сатри
   ``DeliveryAttempt`` буд, қуттии почта холӣ. Тамоми дарвозаи
   ``services_gate`` (канал, соатҳои хомӯшӣ, категорияи ҳатмӣ) навишта шуда
   буд ва ҲЕҶ ГОҲ иҷро намешуд — дар ҳоле ки экрани танзимот ба корбар
   «Почтаи электронӣ — Кор мекунад» менавишт.
2. **Истиноди «бекор кардани обуна» вуҷуд надошт.** Мактуби МАРКЕТИНГӢ
   менавишт «аз истиноди бекор кардани обуна истифода баред», вале матн ҳеҷ
   ``{unsubscribe_url}`` надошт, ``issue_unsubscribe_token`` танҳо аз тестҳо
   даъват мешуд ва барои гирандаи ТАКРОРӢ умуман токен барнамегардонд.

*** ЧАРО ``django_capture_on_commit_callbacks`` ДАР ҲАР ҶО ***

Роҳи марказӣ қасдан аз ``transaction.on_commit`` мегузарад (``queue_delivery``
ба ``notification.pk`` ниёз дорад ва worker метавонад task-ро фавран гирад).
Дар тести ``django_db``-и оддӣ транзаксия ҳеҷ гоҳ commit намешавад — бе ин
менеджер тест бе ягон assert сабз мешуд.

*** ЧАРО ``EMAIL_BACKEND`` ИВАЗ МЕШАВАД ***

``locmem``-и тестӣ дар ``apps/notifications/channels.py`` ҳамчун НАМОИШӢ
шинохта мешавад ва сатри ``skipped_demo`` мегирад — на ``sent``. Барои
санҷидани роҳи МУВАФФАҚ backend-и ғайринамоишӣ эълон мешавад ва худи
``send_mail`` бо ``monkeypatch`` иваз карда мешавад: ба шабакаи воқеӣ ҳеҷ
дархост намеравад.
"""

from __future__ import annotations

import datetime as dt
from urllib.parse import parse_qs, urlparse

import pytest
from django.test import override_settings
from django.utils import timezone

from apps.common.company_time import company_timezone
from apps.notifications import services, services_bulk, services_consent
from apps.notifications import services_delivery as delivery
from apps.notifications import services_gate as gate
from apps.notifications.models import DeliveryAttempt, MarketingOptOut, Notification
from apps.notifications.models import NotificationPreference as Preference
from apps.notifications.templates import MessageTemplate

pytestmark = pytest.mark.django_db

#: Backend-и ҒАЙРИНАМОИШӢ — ниг. docstring-и модул.
REAL_SMTP = "django.core.mail.backends.smtp.EmailBackend"

#: Рӯйдоди кории оддӣ: категорияи ``OPERATIONAL``, тобеи танзимоти корбар.
WORK_EVENT = "construction.task.assigned"

#: Рӯйдоди БИЛЛИНГ — ``services_gate.CATEGORY_BY_TYPE`` онро ҳатмӣ мешуморад.
BILLING_EVENT = "saas.payment_due"

UNSUBSCRIBE_URL = "/api/v1/notifications/unsubscribe/"


@pytest.fixture
def team(make_company):
    """Ширкат + корманди дорои суроғаи почта."""
    company, owner, _membership = make_company(name="Wire LLC", slug="wire-llc")
    owner.email = "prorab@example.com"
    owner.save(update_fields=["email"])
    return company, owner


@pytest.fixture
def outbox(monkeypatch):
    """``send_mail``-и иваз кардашуда — рӯйхати мактубҳои «фиристодашуда»."""
    letters: list[tuple] = []

    def _capture(subject, body, from_email, recipients, **kwargs):
        letters.append((subject, body, tuple(recipients)))
        return 1

    monkeypatch.setattr("django.core.mail.send_mail", _capture)
    return letters


def _preference(company, user, **kwargs):
    """Сатри танзимоти УМУМӢ (``event_type="*"``) — ҳамон сатре, ки UI менависад."""
    return Preference.objects.create(
        user=user, company=company, event_type=gate.QUIET_HOURS_EVENT_TYPE, **kwargs
    )


def _quiet_window_around_now(company) -> tuple[dt.time, dt.time]:
    """Тирезаи хомӯшӣ, ки ЛАҲЗАИ ҶОРИРО дар бар мегирад — новобаста аз соати CI.

    Соати воқеии иҷро маълум нест, бинобар ин тиреза аз ҳозира ҳисоб мешавад.
    Ин ҳолати аз нимишаб гузарандаро низ табиатан фаро мегирад.
    """
    local = timezone.now().astimezone(company_timezone(company))
    start = (local - dt.timedelta(hours=1)).time()
    end = (local + dt.timedelta(hours=1)).time()
    return start, end


# =============================================================================
# 1. Огоҳиномаи КОРМАНД воқеан ба қабати таҳвил мерасад
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_an_employee_notification_creates_a_real_delivery_attempt(
    team, outbox, django_capture_on_commit_callbacks
):
    """Даъвати оддии ``notify()`` акнун сатри ``DeliveryAttempt`` ва мактуб медиҳад.

    Маҳз ин assert камбудии аслиро мебандад: то ин мавҷ ``notify()`` сатр
    месохт, WebSocket мезад — ва ҳамин. Ҳеҷ ``DeliveryAttempt``, ҳеҷ мактуб.
    """
    company, owner = team

    with django_capture_on_commit_callbacks(execute=True):
        notification = services.notify(
            company=company,
            recipient=owner,
            type=WORK_EVENT,
            title="Вазифаи нав ба шумо таъин шуд",
        )

    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.SENT
    assert len(outbox) == 1
    assert outbox[0][2] == ("prorab@example.com",)


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_notify_many_delivers_to_every_recipient(
    make_company, make_user, outbox, django_capture_on_commit_callbacks
):
    """Ҳастаи вазифаҳои даврӣ низ таҳвил мегирад, на танҳо сатри in-app."""
    company, owner, _membership = make_company(name="Batch LLC", slug="batch-llc")
    owner.email = "owner@example.com"
    owner.save(update_fields=["email"])
    second = make_user(email="engineer@example.com")

    with django_capture_on_commit_callbacks(execute=True):
        created = services.notify_many(
            company=company,
            recipients=[owner, second],
            type=WORK_EVENT,
            title="Ҳисоботи рӯзона омода аст",
        )

    assert len(created) == 2
    assert DeliveryAttempt.objects.filter(channel="email").count() == 2
    assert {letter[2][0] for letter in outbox} == {"owner@example.com", "engineer@example.com"}


# =============================================================================
# 2. Танзимоти корбар воқеан ЭҲТИРОМ мешавад
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_switched_off_email_channel_stops_the_delivery(
    team, outbox, django_capture_on_commit_callbacks
):
    """Чекбокси хомӯши корбар акнун маънои воқеӣ дорад.

    Ин ҳамон ваъдаи вайроншуда буд: корбар почтаро хомӯш мекард, сатр сабт
    мешуд, ва система онро ҳатто намехонд.
    """
    company, owner = team
    _preference(company, owner, in_app_enabled=True, email_enabled=False)

    with django_capture_on_commit_callbacks(execute=True):
        notification = services.notify(
            company=company, recipient=owner, type=WORK_EVENT, title="Вазифаи нав"
        )

    assert not DeliveryAttempt.objects.filter(notification=notification).exists()
    assert outbox == []


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_mandatory_category_ignores_the_switched_off_channel(
    team, outbox, django_capture_on_commit_callbacks
):
    """Огоҳии БИЛЛИНГ бо як чекбокс хомӯш карда намешавад.

    ``MANDATORY_CATEGORIES`` маҳз барои ҳамин вуҷуд дорад: пас аз огоҳии қарз
    дастрасӣ баста мешавад ва «ман хабар надоштам» ҳам шикояти воқеӣ, ҳам
    хатари ҳуқуқист.

    Санҷиш ҳамзамон исбот мекунад, ки категория то ХУДИ worker мерасад:
    ``tasks._gate_decision`` дарвозаро БОРИ ДУЮМ даъват мекунад ва бе
    ``data["category"]`` он ҳамин паёмро ``OPERATIONAL`` мехонд ва мебаст.
    """
    company, owner = team
    _preference(company, owner, in_app_enabled=False, email_enabled=False)

    with django_capture_on_commit_callbacks(execute=True):
        notification = services.notify(
            company=company,
            recipient=owner,
            type=BILLING_EVENT,
            title="Мӯҳлати пардохт наздик аст",
        )

    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.SENT
    assert len(outbox) == 1


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_quiet_hours_defer_the_delivery_instead_of_dropping_it(
    team, outbox, django_capture_on_commit_callbacks
):
    """Паёми шабона ба ТАЪХИР меафтад, на ба партов.

    Сатри ``deferred`` ҳақиқати барқароршаванда аст: ``flush_deferred_deliveries``
    онро мебинад ва паём субҳ меравад. Партофтани он маънои «паём ҳеҷ гоҳ
    наомад»-ро дошт — бе ягон аломати намоён.
    """
    company, owner = team
    start, end = _quiet_window_around_now(company)
    _preference(
        company,
        owner,
        in_app_enabled=True,
        email_enabled=True,
        quiet_hours_start=start,
        quiet_hours_end=end,
    )

    with django_capture_on_commit_callbacks(execute=True):
        notification = services.notify(
            company=company, recipient=owner, type=WORK_EVENT, title="Вазифаи нав"
        )

    attempt = DeliveryAttempt.objects.get(notification=notification, channel="email")
    assert attempt.status == DeliveryAttempt.Status.DEFERRED
    assert attempt.scheduled_for is not None
    assert attempt.scheduled_for > timezone.now()
    assert outbox == [], "дар тирезаи хомӯшӣ ҳеҷ мактуб намеравад"


# =============================================================================
# 3. Домени портал қарори ХУДРО нигоҳ медорад
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_portal_event_is_not_delivered_through_the_employee_gate(
    team, outbox, django_capture_on_commit_callbacks
):
    """Гирандаи ``portal.*`` МУШТАРӢ аст ва танзимоти ӯ дар ҷадвали дигар аст.

    Роҳи марказӣ набояд онро ламс кунад: ``apps/portal/notifications.py``
    ``CustomerPreference``-ро мехонад ва худаш ``queue_delivery`` медиҳад.
    Партофтани дуюм ҳам таҳвили такрорӣ медод, ҳам қарорро аз ҷадвали
    НОДУРУСТ мегирифт.
    """
    company, owner = team

    with django_capture_on_commit_callbacks(execute=True):
        notification = services.notify(
            company=company,
            recipient=owner,
            type="portal.document.available",
            title="Ҳуҷҷати нав дастрас шуд",
        )

    assert not DeliveryAttempt.objects.filter(notification=notification).exists()
    assert outbox == []


# =============================================================================
# 4. Мактуби МАРКЕТИНГӢ истиноди КОРИИ бекоркунӣ дорад
# =============================================================================
class _Recipient:
    """Гирандаи бо розигии маркетингӣ — ҳамон шакле, ки ``_target_of`` интизор аст."""

    def __init__(self, user) -> None:
        self.user = user
        self.email = user.email
        self.marketing_consent = True
        self.consent_at = timezone.now()


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_marketing_email_carries_a_working_unsubscribe_link(
    team, api, django_capture_on_commit_callbacks
):
    """Матни мактуб URL-и воқеӣ дорад ва он URL сарҳади оммавиро мекушояд.

    Се даъвои ҷудо дар як тест, зеро камбудӣ маҳз дар ЗАНҶИР буд ва ҳар
    ҳалқаи он алоҳида «кор мекард»:

    1. сатр контексти ШАХСИИ гирандаро мебарад;
    2. матни мактуб URL-и ҳақиқиро дар бар мегирад (на ваъдаи «истиноди
       поён», ки ҳеҷ гоҳ вуҷуд надошт);
    3. токени ҳамон URL дар сарҳади оммавӣ ЭЪТИБОР дорад ва обунаро воқеан
       бекор мекунад.
    """
    company, owner = team

    plan = services_bulk.plan_bulk(
        company=company,
        recipients=[_Recipient(owner)],
        template=MessageTemplate.PORTAL_ANNOUNCEMENT,
    )
    assert plan.will_send == 1

    with django_capture_on_commit_callbacks(execute=True):
        result = services_bulk.execute_bulk(plan_id=plan.plan_id)
    assert result.created == 1

    notification = Notification.all_objects.get(company=company, recipient=owner)
    url = notification.data["template_context"]["unsubscribe_url"]
    assert url.startswith("http"), url

    _subject, body = delivery._email_payload(notification)
    assert url in body, "матни мактуб бояд маҳз ҳамон истинодро дошта бошад"

    token = parse_qs(urlparse(url).query)["token"][0]
    check = api.get(f"{UNSUBSCRIBE_URL}?token={token}")
    assert check.status_code == 200, check.content
    assert check.json() == {"valid": True, "unsubscribed": False}

    done = api.post(UNSUBSCRIBE_URL, {"token": token}, format="json")
    assert done.status_code == 200, done.content
    assert MarketingOptOut.objects.get(company=company, email=owner.email).unsubscribed_at


def test_a_second_campaign_reuses_the_same_working_token(team):
    """Гирандаи ТАКРОРӢ низ истиноди корӣ мегирад — на ``None``.

    Ин маҳз ҳамон камбудии эълоншуда буд: токен танҳо ҳангоми сохтани сатри
    НАВ бармегашт, яъне кампанияи дуюм ба ҳамон одам мактуби БЕ истинод
    мефиристод.
    """
    company, owner = team

    first = services_consent.unsubscribe_url_for(company=company, email=owner.email)
    second = services_consent.unsubscribe_url_for(company=company, email=owner.email)

    assert first.startswith("http")
    assert first == second, "истиноди паёмҳои кӯҳна бояд кор кунад"
    assert MarketingOptOut.objects.filter(company=company, email=owner.email).count() == 1

    token = parse_qs(urlparse(second).query)["token"][0]
    assert services_consent.confirm_unsubscribe_token(token) == {
        "valid": True,
        "unsubscribed": False,
    }


def test_the_in_app_row_of_an_announcement_has_no_dangling_unsubscribe_sentence(team):
    """Сатри кабинет дар бораи «истиноди поёни мактуб» ваъда намедиҳад.

    Ҳамон матн ҳам ба ``Notification.body`` меравад, ҳам ба мактуб. Ваъдаи
    «поёни мактуб» дар кабинет дастури иҷронашаванда буд.
    """
    from apps.notifications.templates import render_email

    _subject, body = render_email(MessageTemplate.PORTAL_ANNOUNCEMENT, {})

    assert "бекор кардани обуна" not in body.lower()
    assert "{unsubscribe_url}" not in body
    assert "—\n" not in body, "поёни бекоркунӣ бе URL часпонда намешавад"


# =============================================================================
# 5. Сатри ЛАНГАР ба рӯйхати корбар намеафтад
# =============================================================================
def test_a_hidden_row_never_reaches_the_list_or_the_unread_count(team, auth_client):
    """``hidden_in_app`` сатри ЛАНГАРИ ТАҲВИЛ аст, на паёми кабинет.

    ``apps/portal`` онро аз ҳамон рӯзи пайдоиш филтр мекунад; сарҳади КОРМАНД
    инро фаромӯш карда буд ва зангӯла рақами дурӯғ нишон медод.
    """
    company, user = team
    client = auth_client(user, company)
    Notification.objects.create(
        company=company, recipient=user, type=WORK_EVENT, title="Намоён", hidden_in_app=False
    )
    Notification.objects.create(
        company=company, recipient=user, type=WORK_EVENT, title="Лангар", hidden_in_app=True
    )

    listing = client.get("/api/v1/notifications/")
    assert listing.status_code == 200, listing.content
    titles = [row["title"] for row in listing.json()["results"]]
    assert titles == ["Намоён"]

    count = client.get("/api/v1/notifications/unread-count/")
    assert count.status_code == 200, count.content
    assert count.json()["count"] == 1


def test_read_all_marks_every_unread_row_in_one_request(team, auth_client):
    """Сарҳади «ҳамаро хондан» дар сервер ҲАСТ ва як дархост кофист.

    Мизоҷ то ин мавҷ ҳалқаи ``POST …/read/`` мезад (як клик = даҳҳо дархост)
    ва матни UI мегуфт, ки чунин сарҳад «ҳанӯз нест».
    """
    company, user = team
    client = auth_client(user, company)
    for index in range(5):
        Notification.objects.create(
            company=company, recipient=user, type=WORK_EVENT, title=f"Паёми {index}"
        )

    response = client.post("/api/v1/notifications/read-all/")

    assert response.status_code == 200, response.content
    assert response.json() == {"updated": 5}
    assert (
        Notification.objects.filter(recipient=user, status=Notification.Status.UNREAD).count() == 0
    )
