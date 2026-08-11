"""Phase 9.2 — алоқаи муштарӣ ↔ объект ва «объектҳои ман» дар портал.

Диққати ин файл:

1. **Cross-customer -> 404, на 403.** Ҷавоби 403 мавҷудияти объектро тасдиқ
   мекард ва як муштарӣ метавонист бо санҷиши UUID харитаи фурӯшро созад.
2. **Як unit -> чанд ҳамхаридор ИҶОЗАТ; такрори ҳамон ҷуфт -> 409.**
3. **Serializer-и портал ҳеҷ майдони дохилиро (аз ҷумла НАРХ) намебарорад.**
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.crm.models import CRMContact
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.portal import services_customer, services_property
from apps.portal.models_property import CustomerProperty, PropertyLinkStatus, PropertyRole
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

pytestmark = [pytest.mark.django_db, pytest.mark.security]

CUSTOMERS_URL = "/api/v1/customers/"
PORTAL_ACTIVATE = "/api/v1/portal/auth/activate/"
PORTAL_PROPERTIES = "/api/v1/portal/properties/"
PASSWORD = "Str0ng-Passw0rd!"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Сатилҳои throttle байни тестҳо тоза мешаванд (ниг. test_portal_customer)."""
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


def _unit(company, *, number="12", status=Unit.Status.BOOKED):
    project = Project.objects.create(company=company, name="Лоиҳа", code=f"P{number}")
    building = Building.objects.create(
        company=company, project=project, name="Бинои A", code=f"B{number}", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=3, label="3")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=number,
        status=status,
        rooms=2,
        floor_number=3,
        total_area=Decimal("64.50"),
        living_area=Decimal("40.00"),
        currency="TJS",
        base_price=Decimal("500000.00"),
        final_price=Decimal("500000.00"),
        current_price=Decimal("500000.00"),
    )


def _contact(company, *, email, phone, name="Муштарӣ"):
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name=name,
        email=email,
        primary_phone=phone,
        notes="ёддошти дохилӣ",
    )


def _customer(company, actor, *, email, phone, name="Муштарӣ"):
    contact = _contact(company, email=email, phone=phone, name=name)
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


def _link(company, customer, unit, actor, **extra):
    return services_property.link_property(
        company=company, customer=customer, unit=unit, actor=actor, **extra
    )


# =============================================================================
# 1. Инварианти алоқа (§98, банди 9)
# =============================================================================
def test_one_unit_allows_several_co_buyers(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    buyer = _customer(company, owner, email="a@example.com", phone="992446006161")
    co_buyer = _customer(company, owner, email="b@example.com", phone="992446006162")

    first = _link(company, buyer, unit, owner, role=PropertyRole.BUYER)
    second = _link(company, co_buyer, unit, owner, role=PropertyRole.CO_BUYER)
    assert first.pk != second.pk
    assert CustomerProperty.objects.for_company(company).filter(unit=unit).count() == 2


def test_duplicate_active_link_is_conflict(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    buyer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, buyer, unit, owner)
    with pytest.raises(err.Conflict):
        _link(company, buyer, unit, owner)


def test_cancelled_link_frees_the_pair(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    buyer = _customer(company, owner, email="a@example.com", phone="992446006161")
    link = _link(company, buyer, unit, owner)
    services_property.transition_property(
        link=link,
        to_status=PropertyLinkStatus.CANCELLED,
        expected_version=link.row_version,
        actor=owner,
        reason="муштарӣ рад кард",
    )
    # Таърих мемонад, вале ҷуфт озод шуд.
    again = _link(company, buyer, unit, owner)
    assert again.pk != link.pk
    assert CustomerProperty.objects.for_company(company).filter(customer=buyer).count() == 2


def test_available_unit_is_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    buyer = _customer(company, owner, email="a@example.com", phone="992446006161")
    with pytest.raises(err.Conflict):
        _link(company, buyer, unit, owner)


def test_cross_tenant_unit_is_rejected(make_company):
    first, owner_a, _ = make_company("Acme", slug="acme")
    second, _owner_b, _ = make_company("Beta", slug="beta")
    foreign_unit = _unit(second)
    buyer = _customer(first, owner_a, email="a@example.com", phone="992446006161")
    with pytest.raises(err.CustomerWrongTenant):
        _link(first, buyer, foreign_unit, owner_a)


def test_project_is_denormalized_from_the_unit(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    buyer = _customer(company, owner, email="a@example.com", phone="992446006161")
    link = _link(company, buyer, unit, owner)
    assert link.project_id == unit.project_id


# =============================================================================
# 2. Матритсаи гузариш
# =============================================================================
def test_transition_matrix_and_reason(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    buyer = _customer(company, owner, email="a@example.com", phone="992446006161")
    link = _link(company, buyer, unit, owner)

    # reserved -> contracted иҷозат НЕСТ (аз миёна ҷаҳидан).
    with pytest.raises(err.Conflict):
        services_property.transition_property(
            link=link,
            to_status=PropertyLinkStatus.CONTRACTED,
            expected_version=link.row_version,
            actor=owner,
        )

    link = services_property.transition_property(
        link=link,
        to_status=PropertyLinkStatus.CONTRACT_PENDING,
        expected_version=link.row_version,
        actor=owner,
    )
    link = services_property.transition_property(
        link=link,
        to_status=PropertyLinkStatus.CONTRACTED,
        expected_version=link.row_version,
        actor=owner,
    )
    assert link.started_at is not None

    # ``cancelled`` БЕ сабаб рад мешавад.
    with pytest.raises(err.ValidationError):
        services_property.transition_property(
            link=link,
            to_status=PropertyLinkStatus.CANCELLED,
            expected_version=link.row_version,
            actor=owner,
        )


def test_transition_rejects_a_stale_version(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    buyer = _customer(company, owner, email="a@example.com", phone="992446006161")
    link = _link(company, buyer, unit, owner)
    with pytest.raises(err.StaleVersion):
        services_property.transition_property(
            link=link,
            to_status=PropertyLinkStatus.CONTRACT_PENDING,
            expected_version=link.row_version + 5,
            actor=owner,
        )


# =============================================================================
# 3. Ҳамгироии Phase 3 — танҳо банди ТАСДИҚШУДА
# =============================================================================
def test_link_from_reservation_requires_confirmed(make_company):
    from apps.reservations.models import Reservation

    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    reservation = Reservation.objects.create(
        company=company,
        reservation_number="RES-2026-000001",
        contact=customer.contact,
        unit=unit,
        status=Reservation.Status.ACTIVE,
    )
    with pytest.raises(err.Conflict):
        services_property.link_from_reservation(reservation=reservation, actor=owner)

    reservation.status = Reservation.Status.CONFIRMED
    reservation.save(update_fields=["status"])
    link = services_property.link_from_reservation(reservation=reservation, actor=owner)
    assert link.reservation_id == reservation.pk
    assert link.status == PropertyLinkStatus.RESERVED

    # ИДЕМПОТЕНТӢ: даъвати такрорӣ сатри дуюм намесозад.
    again = services_property.link_from_reservation(reservation=reservation, actor=owner)
    assert again.pk == link.pk


def test_link_from_reservation_needs_a_customer_profile(make_company):
    from apps.reservations.models import Reservation

    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    contact = _contact(company, email="nobody@example.com", phone="992446006199")
    reservation = Reservation.objects.create(
        company=company,
        reservation_number="RES-2026-000002",
        contact=contact,
        unit=unit,
        status=Reservation.Status.CONFIRMED,
    )
    with pytest.raises(err.CustomerNotFound):
        services_property.link_from_reservation(reservation=reservation, actor=owner)


# =============================================================================
# 4. Портал: эгадорӣ ва 404 (§98, бандҳои 1–2)
# =============================================================================
def test_customer_sees_only_their_own_properties(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit_a = _unit(company, number="10")
    unit_b = _unit(company, number="20")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    bob = _activate(
        api, company, _customer(company, owner, email="b@example.com", phone="992446006162"), owner
    )
    link_a = _link(company, alice, unit_a, owner)
    link_b = _link(company, bob, unit_b, owner)

    client = _portal_client(company, alice)
    listing = client.get(PORTAL_PROPERTIES).json()
    ids = {row["id"] for row in listing["results"]}
    assert ids == {str(link_a.id)}

    # Объекти муштарии ДИГАР -> 404, на 403.
    assert client.get(f"{PORTAL_PROPERTIES}{link_b.id}/").status_code == 404


def test_cross_tenant_property_returns_404(api, make_company):
    first, owner_a, _ = make_company("Acme", slug="acme")
    second, owner_b, _ = make_company("Beta", slug="beta")

    alice = _activate(
        api, first, _customer(first, owner_a, email="a@example.com", phone="992446006161"), owner_a
    )
    foreign_customer = _customer(second, owner_b, email="c@example.com", phone="992446006163")
    foreign_link = _link(second, foreign_customer, _unit(second, number="30"), owner_b)

    client = _portal_client(first, alice)
    assert client.get(f"{PORTAL_PROPERTIES}{foreign_link.id}/").status_code == 404


def test_cancelled_links_are_hidden_from_the_portal(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    link = _link(company, alice, unit, owner)
    services_property.transition_property(
        link=link,
        to_status=PropertyLinkStatus.CANCELLED,
        expected_version=link.row_version,
        actor=owner,
        reason="бекор",
    )
    client = _portal_client(company, alice)
    assert client.get(PORTAL_PROPERTIES).json()["results"] == []
    assert client.get(f"{PORTAL_PROPERTIES}{link.id}/").status_code == 404


def test_portal_property_payload_is_an_allowlist(api, make_company):
    """§81: нарх, ёддошт ва ID-ҳои дохилӣ ба портал НАМЕРАВАНД."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    link = _link(company, alice, unit, owner)
    client = _portal_client(company, alice)

    row = client.get(PORTAL_PROPERTIES).json()["results"][0]
    detail = client.get(f"{PORTAL_PROPERTIES}{link.id}/").json()

    forbidden = {
        "base_price",
        "final_price",
        "current_price",
        "price_per_m2",
        "discount_amount",
        "sales_note",
        "notes",
        "assigned_to",
        "is_blacklisted",
        "created_by",
        "updated_by",
        "customer",
        "customer_id",
        "company",
        "reservation",
        "opportunity",
    }
    assert not forbidden & set(row)
    assert not forbidden & set(detail)
    assert not forbidden & set(detail["unit"])

    # Ва он чи ҳаст — маҳз §19.
    assert detail["unit"]["number"] == unit.number
    assert detail["building"]["name"] == "Бинои A"
    assert detail["floor"]["number"] == 3
    assert detail["project"]["name"] == "Лоиҳа"
    # Ҷойҳои мавҷҳои оянда ҳоло холианд, вале дар сохтор ҲАСТАНД.
    for key in ("contract", "installment_plan", "balance", "construction_progress", "handover"):
        assert key in detail
        assert detail[key] is None


def test_portal_properties_are_read_only(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    link = _link(company, alice, unit, owner)
    client = _portal_client(company, alice)
    assert client.post(PORTAL_PROPERTIES, {}, format="json").status_code == 405
    assert client.patch(f"{PORTAL_PROPERTIES}{link.id}/", {}, format="json").status_code == 405
    assert client.delete(f"{PORTAL_PROPERTIES}{link.id}/").status_code == 405


# =============================================================================
# 5. Мизи кории корманд
# =============================================================================
def test_staff_can_link_and_transition_a_property(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    client = auth_client(owner, company)

    created = client.post(
        f"{CUSTOMERS_URL}{customer.id}/properties/link/",
        {"unit": str(unit.id), "role": PropertyRole.BUYER, "share_percent": "50.00"},
        format="json",
    )
    assert created.status_code == 201, created.content
    link_id = created.json()["id"]

    listing = client.get(f"{CUSTOMERS_URL}{customer.id}/properties/")
    assert listing.status_code == 200
    assert listing.json()["count"] == 1

    moved = client.post(
        f"{CUSTOMERS_URL}{customer.id}/properties/{link_id}/status/",
        {
            "to_status": PropertyLinkStatus.CONTRACT_PENDING,
            "expected_version": created.json()["row_version"],
        },
        format="json",
    )
    assert moved.status_code == 200, moved.content
    assert moved.json()["status"] == PropertyLinkStatus.CONTRACT_PENDING


def test_staff_cannot_transition_a_link_of_another_customer(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _customer(company, owner, email="a@example.com", phone="992446006161")
    bob = _customer(company, owner, email="b@example.com", phone="992446006162")
    link = _link(company, bob, _unit(company), owner)

    resp = auth_client(owner, company).post(
        f"{CUSTOMERS_URL}{alice.id}/properties/{link.id}/status/",
        {"to_status": PropertyLinkStatus.CONTRACT_PENDING, "expected_version": link.row_version},
        format="json",
    )
    assert resp.status_code == 404


def test_staff_property_links_require_permissions(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, customer, _unit(company), owner)

    agent = make_user("agent@example.com")
    _staff(company, agent, role="sales_agent")
    assert auth_client(agent, company).get("/api/v1/customers/property-links/").status_code == 403
    assert auth_client(owner, company).get("/api/v1/customers/property-links/").status_code == 200
