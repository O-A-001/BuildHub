"""Phase 9.7 — дархостҳо, мукотиба ва огоҳиномаҳои муштарӣ.

Диққати ин файл:

1. **Cross-customer -> 404, на 403** — ҳам дархост, ҳам паём.
2. **Rate limit-и §56** дар сатҳи ДОМЕН кор мекунад (10 дар як рӯз; ``urgent``
   — 1 дар як рӯз).
3. **HTML дар паём тоза мешавад** — дар ҳарду самт (муштарӣ→корманд ва
   корманд→муштарӣ).
4. **Ҳисоби хонданашуда** дуруст аст ва пас аз ``read/`` сифр мешавад.
5. **Ҳамгироии CRM (§58)** — дархост дар timeline-и CRM пайдо мешавад.
"""

from __future__ import annotations

import json
from decimal import Decimal

import pytest
from django.test import override_settings

from apps.common import exceptions as err
from apps.crm.models import CRMActivity, CRMContact
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.portal import services_customer, services_property, services_request
from apps.portal.models_request import (
    CustomerRequest,
    CustomerRequestMessage,
    CustomerRequestStatus,
    RequestAuthorKind,
)
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

pytestmark = [pytest.mark.django_db, pytest.mark.security]

PORTAL_ACTIVATE = "/api/v1/portal/auth/activate/"
PORTAL_REQUESTS = "/api/v1/portal/requests/"
PORTAL_NOTIFICATIONS = "/api/v1/portal/notifications/"
STAFF_REQUESTS = "/api/v1/customers/requests/"
PASSWORD = "Str0ng-Passw0rd!"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _staff(company, user, role="director"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _unit(company, *, number="12", code="P1"):
    project = Project.objects.create(company=company, name="Лоиҳа", code=code)
    building = Building.objects.create(
        company=company, project=project, name="Бинои A", code=f"B{code}", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=3, label="3")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=number,
        status=Unit.Status.BOOKED,
        rooms=2,
        floor_number=3,
        total_area=Decimal("64.50"),
        living_area=Decimal("40.00"),
        currency="TJS",
        base_price=Decimal("500000.00"),
        final_price=Decimal("500000.00"),
        current_price=Decimal("500000.00"),
    )


def _customer(company, actor, *, email, phone, name="Муштарӣ"):
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name=name,
        email=email,
        primary_phone=phone,
        notes="ёддошти дохилӣ",
    )
    return services_customer.create_customer(company=company, contact=contact, actor=actor)


def _activate(api, company, customer, actor):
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


def _portal_client(company, customer):
    from rest_framework.test import APIClient

    from apps.authentication import services as auth_services

    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(customer.user, company=company)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return client


def _ready_customer(api, company, owner, *, email, phone):
    customer = _customer(company, owner, email=email, phone=phone)
    _activate(api, company, customer, owner)
    return customer


def _request(company, customer, owner, *, subject="Савол", **extra):
    return services_request.create_request(
        company=company, customer=customer, subject=subject, actor=owner, **extra
    )


# =============================================================================
# 1. Эгадорӣ — cross-customer ва cross-tenant
# =============================================================================
def test_customer_cannot_read_another_request(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    first = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    second = _ready_customer(api, company, owner, email="b@example.com", phone="992446006162")
    theirs = _request(company, second, owner, description="матни шахсӣ")

    client = _portal_client(company, first)
    assert client.get(f"{PORTAL_REQUESTS}{theirs.pk}/").status_code == 404
    assert client.get(f"{PORTAL_REQUESTS}{theirs.pk}/messages/").status_code == 404
    assert (
        client.post(
            f"{PORTAL_REQUESTS}{theirs.pk}/messages/", {"body": "салом"}, format="json"
        ).status_code
        == 404
    )


def test_cross_tenant_request_is_not_found(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    other, other_owner, _ = make_company("Beta", slug="beta")
    mine = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    theirs = _customer(other, other_owner, email="c@example.com", phone="992446006163")
    foreign = _request(other, theirs, other_owner)

    client = _portal_client(company, mine)
    assert client.get(f"{PORTAL_REQUESTS}{foreign.pk}/").status_code == 404


def test_request_property_must_belong_to_the_customer(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    buyer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    stranger = _ready_customer(api, company, owner, email="b@example.com", phone="992446006162")
    link = services_property.link_property(company=company, customer=buyer, unit=unit, actor=owner)

    resp = _portal_client(company, stranger).post(
        PORTAL_REQUESTS,
        {"subject": "Савол", "description": "матн", "property": str(link.pk)},
        format="json",
    )
    assert resp.status_code == 404, resp.content


# =============================================================================
# 2. Rate limit (§56)
# =============================================================================
@override_settings(PORTAL_REQUEST_DAILY_LIMIT=10)
def test_daily_limit_blocks_the_eleventh_request(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    client = _portal_client(company, customer)

    for index in range(10):
        resp = client.post(
            PORTAL_REQUESTS, {"subject": f"Савол {index}", "description": "матн"}, format="json"
        )
        assert resp.status_code == 201, resp.content

    blocked = client.post(
        PORTAL_REQUESTS, {"subject": "Савол 11", "description": "матн"}, format="json"
    )
    assert blocked.status_code == 429, blocked.content
    assert blocked.data["error"]["code"] == "customer_request_rate_limited"


@override_settings(PORTAL_REQUEST_DAILY_LIMIT=10, PORTAL_REQUEST_URGENT_DAILY_LIMIT=1)
def test_second_urgent_request_is_blocked(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    client = _portal_client(company, customer)

    first = client.post(
        PORTAL_REQUESTS,
        {"subject": "Таъҷилӣ", "description": "матн", "priority": "urgent"},
        format="json",
    )
    assert first.status_code == 201, first.content

    second = client.post(
        PORTAL_REQUESTS,
        {"subject": "Боз таъҷилӣ", "description": "матн", "priority": "urgent"},
        format="json",
    )
    assert second.status_code == 429, second.content

    # Дархости ОДДӢ ҳамоно қабул мешавад — маҳдудият танҳо ба ``urgent`` буд.
    normal = client.post(
        PORTAL_REQUESTS, {"subject": "Савол", "description": "матн"}, format="json"
    )
    assert normal.status_code == 201, normal.content


def test_staff_created_request_ignores_the_daily_limit(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    with override_settings(PORTAL_REQUEST_DAILY_LIMIT=1):
        _request(company, customer, owner, subject="Занги якум")
        # Аз номи КОРМАНД — ҳадди худсарпоии портал ба он дахл надорад.
        second = services_request.create_request(
            company=company,
            customer=customer,
            subject="Занги дуюм",
            actor=owner,
            enforce_rate_limit=False,
        )
    assert second.pk is not None


# =============================================================================
# 3. HTML дар матн
# =============================================================================
def test_html_is_stripped_from_subject_and_body(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    client = _portal_client(company, customer)

    created = client.post(
        PORTAL_REQUESTS,
        {
            "subject": "<b>Савол</b>",
            "description": "<script>alert(1)</script>матни ман",
        },
        format="json",
    )
    assert created.status_code == 201, created.content
    assert "<" not in created.data["subject"]
    assert "script" not in created.data["description"].lower()

    posted = client.post(
        f"{PORTAL_REQUESTS}{created.data['id']}/messages/",
        {"body": "&lt;img src=x onerror=alert(1)&gt; ва матни оддӣ"},
        format="json",
    )
    assert posted.status_code == 201, posted.content
    # Тозакунии ДУКАРАТА: ``&lt;img…&gt;`` пас аз unescape боз тег мешавад.
    assert "<" not in posted.data["body"]
    assert "onerror" not in posted.data["body"]


def test_staff_reply_is_also_sanitised(make_company, auth_client, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")

    resp = auth_client(owner, company).post(
        f"{STAFF_REQUESTS}{row.pk}/messages/",
        {"body": "<a href='javascript:x'>ҷавоб</a>"},
        format="json",
    )
    assert resp.status_code == 201, resp.content
    assert "<" not in resp.data["body"]
    assert "javascript" not in resp.data["body"].lower()


def test_blank_body_after_sanitising_is_rejected(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")
    resp = _portal_client(company, customer).post(
        f"{PORTAL_REQUESTS}{row.pk}/messages/", {"body": "<b></b>"}, format="json"
    )
    assert resp.status_code == 400


# =============================================================================
# 4. Ҳисоби хонданашуда
# =============================================================================
def test_unread_counters_track_both_sides(make_company, auth_client, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")
    assert row.unread_for_staff == 1
    assert row.unread_for_customer == 0

    services_request.add_message(
        request_row=row,
        author_kind=RequestAuthorKind.STAFF,
        body="ҷавоби мо",
        author=owner,
        actor=owner,
    )
    row.refresh_from_db()
    assert row.unread_for_customer == 1

    client = _portal_client(company, customer)
    listing = client.get(PORTAL_REQUESTS)
    assert listing.data["results"][0]["unread_count"] == 1

    read = client.post(f"{PORTAL_REQUESTS}{row.pk}/read/", {}, format="json")
    assert read.status_code == 200, read.content
    assert read.data["unread_count"] == 0
    row.refresh_from_db()
    assert row.unread_for_customer == 0
    # Тарафи корманд даст нахӯрд.
    assert row.unread_for_staff == 1

    staff_read = auth_client(owner, company).post(
        f"{STAFF_REQUESTS}{row.pk}/read/", {}, format="json"
    )
    assert staff_read.status_code == 200, staff_read.content
    row.refresh_from_db()
    assert row.unread_for_staff == 0


def test_customer_never_sees_staff_side_fields(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")
    services_request.assign_request(
        request_row=row, assignee=owner, expected_version=row.row_version, actor=owner
    )
    services_request.add_message(
        request_row=CustomerRequest.objects.get(pk=row.pk),
        author_kind=RequestAuthorKind.STAFF,
        body="ҷавоб",
        author=owner,
        actor=owner,
    )

    client = _portal_client(company, customer)
    detail = client.get(f"{PORTAL_REQUESTS}{row.pk}/")
    messages = client.get(f"{PORTAL_REQUESTS}{row.pk}/messages/")
    blob = json.dumps(
        {"detail": detail.data, "messages": messages.data}, ensure_ascii=False, default=str
    ).lower()
    # ``"author":`` бо ду нуқта — вагарна он ба ``author_kind``-и иҷозатдодашуда
    # мувофиқ мешавад.
    for key in (
        "assigned_to",
        "unread_for_staff",
        "crm_activity_id",
        "read_by_staff_at",
        '"author":',
    ):
        assert key not in blob, f"сарҳади муштарӣ калиди дохилиро дорад: {key}"


# =============================================================================
# 5. Гузаришҳо
# =============================================================================
def test_customer_can_only_cancel_an_open_request(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")
    client = _portal_client(company, customer)

    cancelled = client.post(
        f"{PORTAL_REQUESTS}{row.pk}/cancel/",
        {"expected_version": row.row_version, "reason": "худам ҳал кардам"},
        format="json",
    )
    assert cancelled.status_code == 200, cancelled.content
    assert cancelled.data["status"] == CustomerRequestStatus.CANCELLED


def test_customer_cannot_resolve_the_request(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")
    with pytest.raises(err.CustomerRequestTransitionInvalid):
        services_request.transition_request(
            request_row=row,
            to_status=CustomerRequestStatus.RESOLVED,
            expected_version=row.row_version,
            actor=customer.user,
            actor_kind=RequestAuthorKind.CUSTOMER,
            reason="ман мехоҳам",
        )


def test_cancel_requires_a_reason_and_closed_request_rejects_messages(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")

    with pytest.raises(err.ValidationError):
        services_request.transition_request(
            request_row=row,
            to_status=CustomerRequestStatus.CANCELLED,
            expected_version=row.row_version,
            actor=customer.user,
            actor_kind=RequestAuthorKind.CUSTOMER,
        )

    cancelled = services_request.transition_request(
        request_row=row,
        to_status=CustomerRequestStatus.CANCELLED,
        expected_version=row.row_version,
        actor=customer.user,
        actor_kind=RequestAuthorKind.CUSTOMER,
        reason="дигар лозим нест",
    )
    with pytest.raises(err.CustomerRequestTransitionInvalid):
        services_request.add_message(
            request_row=cancelled,
            author_kind=RequestAuthorKind.CUSTOMER,
            body="боз як савол",
            author=customer.user,
        )


def test_staff_transition_matrix_and_stale_version(make_company, auth_client, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")
    client = auth_client(owner, company)

    # ``open -> closed`` аз миёна ҷаҳидан аст.
    jump = client.post(
        f"{STAFF_REQUESTS}{row.pk}/transition/",
        {"to_status": "closed", "expected_version": row.row_version, "reason": "ҳал шуд"},
        format="json",
    )
    assert jump.status_code == 422, jump.content

    stale = client.post(
        f"{STAFF_REQUESTS}{row.pk}/transition/",
        {
            "to_status": "in_progress",
            "expected_version": row.row_version + 5,
        },
        format="json",
    )
    assert stale.status_code == 409, stale.content

    row.refresh_from_db()
    ok = client.post(
        f"{STAFF_REQUESTS}{row.pk}/transition/",
        {"to_status": "in_progress", "expected_version": row.row_version},
        format="json",
    )
    assert ok.status_code == 200, ok.content

    row.refresh_from_db()
    resolved = client.post(
        f"{STAFF_REQUESTS}{row.pk}/transition/",
        {
            "to_status": "resolved",
            "expected_version": row.row_version,
            "reason": "ҳуҷҷат фиристода шуд",
        },
        format="json",
    )
    assert resolved.status_code == 200, resolved.content
    row.refresh_from_db()
    assert row.resolved_at is not None

    history = client.get(f"{STAFF_REQUESTS}{row.pk}/history/")
    assert [item["to_status"] for item in history.data] == ["open", "in_progress", "resolved"]


def test_status_history_is_append_only(make_company, api):
    from django.core.exceptions import ValidationError as DjangoValidationError

    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")
    entry = row.status_history.first()
    entry.reason = "иваз"
    with pytest.raises(DjangoValidationError):
        entry.save()
    with pytest.raises(DjangoValidationError):
        entry.delete()


# =============================================================================
# 6. Ҳамгироии CRM (§58)
# =============================================================================
def test_request_appears_in_the_crm_timeline(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, subject="Ҳуҷҷат лозим", description="матн")

    assert row.crm_activity_id is not None
    activity = CRMActivity.objects.get(pk=row.crm_activity_id)
    assert activity.company_id == company.pk
    assert activity.contact_id == customer.contact_id
    assert row.request_number in activity.subject
    # Навъи фаъолият СИСТЕМАВИИ мавҷуда аст — навъи нав сохта нашуд.
    assert activity.activity_type.code == "message"
    assert activity.history.filter(metadata__channel="portal").exists()


def test_request_number_uses_the_shared_sequence(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    first = _request(company, customer, owner, subject="Як")
    second = _request(company, customer, owner, subject="Ду")
    assert first.request_number.startswith("REQ-")
    assert first.request_number != second.request_number


# =============================================================================
# 7. Огоҳиномаҳо (§117)
# =============================================================================
def test_staff_reply_creates_an_in_app_notification(
    make_company, api, django_capture_on_commit_callbacks
):
    """``notify_customer`` пас аз commit кор мекунад — ниг. ``notifications.py``."""
    from apps.portal import events

    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")
    with django_capture_on_commit_callbacks(execute=True):
        services_request.add_message(
            request_row=row,
            author_kind=RequestAuthorKind.STAFF,
            body="ҷавоби мо",
            author=owner,
            actor=owner,
        )

    client = _portal_client(company, customer)
    listing = client.get(PORTAL_NOTIFICATIONS)
    assert listing.status_code == 200, listing.content
    types = [item["type"] for item in listing.data["results"]]
    assert events.REQUEST_REPLIED in types

    count = client.get(f"{PORTAL_NOTIFICATIONS}unread-count/")
    assert count.data["count"] >= 1

    read_all = client.post(f"{PORTAL_NOTIFICATIONS}read-all/", {}, format="json")
    assert read_all.status_code == 200, read_all.content
    assert client.get(f"{PORTAL_NOTIFICATIONS}unread-count/").data["count"] == 0


def test_notifications_are_scoped_to_the_recipient(
    make_company, api, django_capture_on_commit_callbacks
):
    company, owner, _ = make_company("Acme", slug="acme")
    first = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    second = _ready_customer(api, company, owner, email="b@example.com", phone="992446006162")
    row = _request(company, second, owner, description="матн")
    with django_capture_on_commit_callbacks(execute=True):
        services_request.add_message(
            request_row=row,
            author_kind=RequestAuthorKind.STAFF,
            body="ҷавоб",
            author=owner,
            actor=owner,
        )

    assert _portal_client(company, first).get(PORTAL_NOTIFICATIONS).data["results"] == []
    assert _portal_client(company, second).get(PORTAL_NOTIFICATIONS).data["results"] != []


def test_in_app_channel_can_be_switched_off(make_company, api, django_capture_on_commit_callbacks):
    """Хомӯш кардани in-app сатрро аз рӯйхат мебарорад, на аз БАЗА.

    *** ЧАРО ИНТИЗОРӢ ДАР PHASE 16 ИВАЗ ШУД ***

    Пештар `notify_customer` дар набудани иҷозати in-app ФАВРАН бармегашт ва
    ҳеҷ сатр намемонд. Он рафтор як камбудии ҷиддӣ дошт: `DeliveryAttempt` ба
    `Notification` `ForeignKey` дорад, яъне бе сатр ҳеҷ ТАҲВИЛ низ вуҷуд
    надошт. Дар натиҷа ҷуфти «in-app хомӯш, почта фаъол» хомӯшона ҳеҷ чиз
    намефиристод — харидор фикр мекард, ки мактуб мегирад.

    Ҳоло сатр ҲАМЕША сохта мешавад (лангари таҳвил) ва бо `hidden_in_app=True`
    аз рӯйхати портал берун мемонад. Ин ТАҒЙИРИ ҚАСДОНАИ рафтор аст, на
    сустшавии тест: интизории «сатр нест» ба «сатр ҳаст, вале дида намешавад»
    иваз шуд, ва ҳамин ҷо ҳарду тараф санҷида мешаванд.
    """
    from apps.notifications.models import Notification
    from apps.portal import events
    from apps.portal.models_customer import CustomerPreference

    company, owner, _ = make_company("Acme", slug="acme")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    CustomerPreference.objects.update_or_create(
        customer=customer, defaults={"company": company, "channel_in_app": False}
    )
    row = _request(company, customer, owner, description="матн")
    with django_capture_on_commit_callbacks(execute=True):
        services_request.add_message(
            request_row=row,
            author_kind=RequestAuthorKind.STAFF,
            body="ҷавоб",
            author=owner,
            actor=owner,
        )

    rows = Notification.objects.filter(
        company=company, recipient=customer.user, type=events.REQUEST_REPLIED
    )
    # Сатр ҳаст — вагарна ҳеҷ канали БЕРУНА низ имконнопазир мешуд.
    assert rows.count() == 1
    assert rows.first().hidden_in_app is True
    # Ва маҳз ҳамин чизест, ки харидор мебинад: рӯйхати холӣ.
    assert _portal_client(company, customer).get(PORTAL_NOTIFICATIONS).data["results"] == []


# =============================================================================
# 8. Замимаҳо
# =============================================================================
def test_attachment_must_belong_to_the_tenant(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    other, other_owner, _ = make_company("Beta", slug="beta")
    customer = _ready_customer(api, company, owner, email="a@example.com", phone="992446006161")
    row = _request(company, customer, owner, description="матн")
    foreign_file = FileObject.objects.create(
        company=other,
        uploaded_by=other_owner,
        category="portal/requests",
        original_filename="foreign.pdf",
        object_key=f"companies/{other.pk}/portal/requests/foreign.pdf",
        bucket="test",
        content_type="application/pdf",
        size=64,
        status=FileObject.Status.READY,
        is_private=True,
    )
    resp = _portal_client(company, customer).post(
        f"{PORTAL_REQUESTS}{row.pk}/messages/",
        {"body": "файл", "file_ids": [str(foreign_file.pk)]},
        format="json",
    )
    assert resp.status_code == 404, resp.content
    assert CustomerRequestMessage.objects.filter(request=row).count() == 1
