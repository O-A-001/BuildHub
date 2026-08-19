"""P0-1 — гузариши расмии «банд → шартнома».

*** ЧӢ БУД ***

Байни ``reservations.Reservation`` ва ``portal.CustomerContract`` ҲЕҶ роҳ
набуд: на FK, на endpoint, на гузариши ҳолат. ``Reservation.Status
.CONVERTED_TO_CONTRACT`` дар ТАМОМИ код танҳо дар ``seed_sales_crm`` гузошта
мешуд. ``services_property.link_from_reservation`` — пуле, ки маҳз барои ҳамин
навишта шуда буд — ягон даъваткунанда НАДОШТ.

Исботи зинда: пас аз ``confirm``, ``allowed-actions`` ``["view", "cancel",
"release"]`` медод. Корманд шартномаро дастӣ, бе ягон робита ба банд месохт ва
воҳид, нарх ва муштариро аз нав ворид мекард.

Ин файл занҷири пурраро месанҷад: ``hold`` → ``confirm`` → ``convert-to-contract``
→ шартномаи ``draft`` + алоқаи ``contract_pending`` + банди
``converted_to_contract``.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.crm.models import CRMContact
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.portal.models_contract import CustomerContract, CustomerContractStatus
from apps.portal.models_property import CustomerProperty, PropertyLinkStatus
from apps.portal.services_customer import create_customer
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations import services as reservation_services
from apps.reservations.models import Reservation

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/reservations/"


def _unit(company, *, number="1") -> Unit:
    project = Project.objects.create(company=company, name="P", code=f"P{number}")
    building = Building.objects.create(
        company=company, project=project, name="B", code=f"B{number}"
    )
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=number,
        status=Unit.Status.AVAILABLE,
        currency="TJS",
        base_price=Decimal("100000.00"),
        discount_amount=Decimal("0.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _contact(company) -> CRMContact:
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Фирӯза",
        last_name="Раҳимзода",
        display_name="Фирӯза Раҳимзода",
        email="firuza@example.tj",
    )


@pytest.fixture
def env(make_company, make_user, auth_client):
    """Ширкат + объект + контакт + профили порталии ҳамон контакт."""
    company, owner, membership = make_company("Acme", slug="acme")
    unit = _unit(company)
    contact = _contact(company)
    customer = create_customer(company=company, contact=contact, actor=owner)
    return {
        "company": company,
        "owner": owner,
        "membership": membership,
        "unit": unit,
        "contact": contact,
        "customer": customer,
        "client": auth_client(owner, company),
    }


def _confirmed(env) -> Reservation:
    """Банди ТАСДИҚШУДА — маҳз он нуқтаест, ки шартнома аз он сохта мешавад."""
    reservation = reservation_services.create_hold(
        company=env["company"],
        unit=env["unit"],
        contact=env["contact"],
        actor=env["owner"],
        expected_unit_version=env["unit"].row_version,
    )
    return reservation_services.confirm_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        has_permission=lambda _code: True,
    )


# =============================================================================
# 1. ``allowed-actions`` — сарчашмаи ягонаи қоидаҳо барои frontend
# =============================================================================
def test_confirmed_reservation_offers_convert_to_contract(env) -> None:
    """Маҳз ҳамин рӯйхат пеш аз ислоҳ ``convert_to_contract`` НАДОШТ."""
    reservation = _confirmed(env)

    response = env["client"].get(f"{URL}{reservation.pk}/allowed-actions/")

    assert response.status_code == 200, response.content
    body = response.json()
    assert "convert_to_contract" in body["actions"], body["actions"]
    entry = next(
        item for item in body["allowed_actions"] if item["action"] == "convert_to_contract"
    )
    # Иҷозат маҳз ҳамони шартномасозист, на коди нави ``reservation.*``.
    assert entry["required_permission"] == "customers.manage_contracts"
    assert entry["requires_reason"] is False


def test_unconfirmed_hold_does_not_offer_conversion(env) -> None:
    """Банди ҳанӯз тасдиқнашуда нархи ниҳоӣ надорад — шартнома нашояд."""
    reservation = reservation_services.create_hold(
        company=env["company"],
        unit=env["unit"],
        contact=env["contact"],
        actor=env["owner"],
        expected_unit_version=env["unit"].row_version,
    )

    response = env["client"].get(f"{URL}{reservation.pk}/allowed-actions/")

    assert response.status_code == 200, response.content
    assert "convert_to_contract" not in response.json()["actions"]


# =============================================================================
# 2. Худи гузариш
# =============================================================================
def test_convert_creates_contract_link_and_closes_the_hold(env) -> None:
    """Занҷири пурра дар ЯК дархост — се сатр ва як гузариши ҳолат."""
    reservation = _confirmed(env)

    response = env["client"].post(
        f"{URL}{reservation.pk}/convert-to-contract/",
        {"expected_version": reservation.row_version},
        format="json",
    )

    assert response.status_code == 201, response.content
    body = response.json()

    # а) шартномаи ``draft`` бо нархи SNAPSHOT-и лаҳзаи тасдиқ
    contract = CustomerContract.objects.get(pk=body["contract_id"])
    assert contract.status == CustomerContractStatus.DRAFT
    assert contract.contract_value == Decimal("100000.00")
    assert contract.currency == "TJS"
    assert contract.customer_id == env["customer"].pk

    # б) алоқаи муштарӣ ↔ объект бо истиноди ҲАМИН банд
    link = CustomerProperty.objects.get(pk=body["customer_property_id"])
    assert link.reservation_id == reservation.pk
    assert link.unit_id == env["unit"].pk
    assert link.status == PropertyLinkStatus.CONTRACT_PENDING
    assert contract.property_id == link.pk

    # в) банд баста шуд ва таърих сабаби онро мегӯяд
    reservation.refresh_from_db()
    assert reservation.status == Reservation.Status.CONVERTED_TO_CONTRACT
    history = reservation.status_history.order_by("-created_at").first()
    assert history.to_status == Reservation.Status.CONVERTED_TO_CONTRACT
    assert history.metadata["contract_number"] == contract.contract_number

    # г) объект ``booked`` МЕМОНАД — фурӯш ҳанӯз тамом нашудааст, вале
    #    квартира ба бозор ҳам барнамегардад.
    env["unit"].refresh_from_db()
    assert env["unit"].status == Unit.Status.BOOKED
    assert env["unit"].reservation_expires_at is None


def test_converted_reservation_is_no_longer_convertible(env) -> None:
    """Гузариши дуюм рад мешавад — вагарна як объект ду шартнома мегирифт."""
    reservation = _confirmed(env)
    first = env["client"].post(
        f"{URL}{reservation.pk}/convert-to-contract/",
        {"expected_version": reservation.row_version},
        format="json",
    )
    assert first.status_code == 201, first.content
    reservation.refresh_from_db()

    second = env["client"].post(
        f"{URL}{reservation.pk}/convert-to-contract/",
        {"expected_version": reservation.row_version},
        format="json",
    )

    assert second.status_code == 409, second.content
    assert CustomerContract.objects.count() == 1

    actions = env["client"].get(f"{URL}{reservation.pk}/allowed-actions/").json()
    assert "convert_to_contract" not in actions["actions"]


def test_convert_refuses_a_stale_version(env) -> None:
    """Қулфи оптимистӣ ҳамон дарвозаи ҳамаи амалҳои дигари банд аст."""
    reservation = _confirmed(env)

    response = env["client"].post(
        f"{URL}{reservation.pk}/convert-to-contract/",
        {"expected_version": reservation.row_version - 1},
        format="json",
    )

    assert response.status_code == 409, response.content
    assert response.json()["error"]["code"] == "stale_version"
    assert CustomerContract.objects.count() == 0


def test_convert_without_a_portal_profile_fails_and_writes_nothing(make_company, auth_client):
    """Бе профили портал шартнома сохта намешавад — ва ҳеҷ сатри нимкора намемонад."""
    company, owner, _membership = make_company("Beta", slug="beta")
    unit = _unit(company, number="7")
    contact = _contact(company)
    reservation = reservation_services.create_hold(
        company=company,
        unit=unit,
        contact=contact,
        actor=owner,
        expected_unit_version=unit.row_version,
    )
    reservation = reservation_services.confirm_reservation(
        reservation=reservation,
        actor=owner,
        expected_version=reservation.row_version,
        has_permission=lambda _code: True,
    )

    response = auth_client(owner, company).post(
        f"{URL}{reservation.pk}/convert-to-contract/",
        {"expected_version": reservation.row_version},
        format="json",
    )

    assert response.status_code in (404, 422), response.content
    reservation.refresh_from_db()
    assert reservation.status == Reservation.Status.CONFIRMED
    assert CustomerContract.objects.count() == 0
    assert CustomerProperty.objects.count() == 0


def test_convert_accepts_an_explicit_contract_value(env) -> None:
    """Рақами ошкор қарори БОШУУРИ корманд аст ва snapshot-ро иваз мекунад."""
    reservation = _confirmed(env)

    response = env["client"].post(
        f"{URL}{reservation.pk}/convert-to-contract/",
        {
            "expected_version": reservation.row_version,
            "contract_value": "95000.00",
            "external_number": "NOT-2026-77",
        },
        format="json",
    )

    assert response.status_code == 201, response.content
    contract = CustomerContract.objects.get(pk=response.json()["contract_id"])
    assert contract.contract_value == Decimal("95000.00")
    assert contract.external_number == "NOT-2026-77"


# =============================================================================
# 3. Иҷозат
# =============================================================================
def test_convert_requires_the_contract_permission(env, make_user, auth_client) -> None:
    """``reservation.view`` кофӣ НЕСТ: амали воқеӣ сохтани шартнома аст."""
    reservation = _confirmed(env)
    agent = make_user("agent@acme.tj")
    membership = Membership.objects.create(
        company=env["company"], user=agent, status=Membership.Status.ACTIVE
    )
    assign_role(membership, "sales_agent")
    create_default_scope(membership, "company")

    response = auth_client(agent, env["company"]).post(
        f"{URL}{reservation.pk}/convert-to-contract/",
        {"expected_version": reservation.row_version},
        format="json",
    )

    assert response.status_code == 403, response.content
    assert CustomerContract.objects.count() == 0
