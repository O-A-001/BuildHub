"""P0-4 — сатҳи ИДОРАи дархостҳои оммавӣ.

*** ЧӢ БУД ***

``public_site`` муроҷиат ва дархости бандро қабул мекард, аз онҳо
``CRMContact``/``Lead``/``UnitInterest`` месохт — ва ҳамин. Ҳеҷ endpoint-и
идора, ҳеҷ сатр дар Django admin, 0 истинод дар dashboard.
``convert_reservation_request``, ``mark_reviewed`` ва ``reject_request``
(``services_inquiry.py:833,844,861``) пурра навишта шуда буданд ва ТАНҲО аз
тестҳо даъват мешуданд.

Яъне ҷадвал фақат МЕНАВИШТ: муроҷиати меҳмон ба база меафтод ва ҳеҷ кас дар
ҳеҷ интерфейс онро дида наметавонист.

Ин файл сарҳади КОРМАНДро месанҷад: рӯйхат, филтр, се гузариш ва ду дарвозаи
иҷозат.
"""

from __future__ import annotations

import pytest
from django.core.cache import cache

from apps.memberships.models import Membership
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.public_site.models_inquiry import (
    PublicInquiry,
    PublicRequestStatus,
    PublicReservationRequest,
)
from apps.reservations.models import Reservation

from .test_public_inquiry_api import (
    INQUIRIES as PUBLIC_INQUIRIES,
)
from .test_public_inquiry_api import (
    INQUIRY_URLCONF,
    RESERVATION_REQUESTS,
    payload,
    post,
    tenant_factory,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]

MANAGE_INQUIRIES = "/api/v1/public-site/inquiries/"
MANAGE_REQUESTS = "/api/v1/public-site/reservation-requests/"


@pytest.fixture
def tenant(make_company):
    return tenant_factory(make_company)


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    # ``ROOT_URLCONF``-и тестӣ ҳам роҳҳои оммавӣ ва ҳам ``config.urls``-и пурра
    # (яъне ``/api/v1/public-site/**`` низ) дорад — ниг. ``public_inquiry_urls``.
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    settings.ROOT_URLCONF = INQUIRY_URLCONF
    cache.clear()
    yield
    cache.clear()


def _submit_inquiry(api, env):
    resp = post(api, payload(), path=PUBLIC_INQUIRIES)
    assert resp.status_code == 201, resp.content
    return PublicInquiry.objects.for_company(env["company"]).get()


def _submit_request(api, env):
    data = payload(apartment=env["profile"].public_slug)
    resp = post(api, data, path=RESERVATION_REQUESTS)
    assert resp.status_code == 201, resp.content
    return PublicReservationRequest.objects.for_company(env["company"]).get()


def _staff(env, auth_client):
    return auth_client(env["owner"], env["company"])


# =============================================================================
# 1. Рӯйхат — пеш аз ислоҳ ин роҳ УМУМАН вуҷуд надошт (404)
# =============================================================================
def test_staff_can_list_inquiries(api, tenant, auth_client) -> None:
    env = tenant()
    row = _submit_inquiry(api, env)

    resp = _staff(env, auth_client).get(MANAGE_INQUIRIES)

    assert resp.status_code == 200, resp.content
    results = resp.json()["results"]
    assert len(results) == 1
    assert results[0]["reference"] == row.reference
    assert results[0]["status"] == PublicRequestStatus.NEW
    # Майдонҳои корӣ ҳастанд...
    assert results[0]["full_name"] == row.full_name
    # ...вале нақши техникии зидди-бот НЕСТ.
    assert "ip_hash" not in results[0]
    assert "fingerprint" not in results[0]


def test_staff_can_list_reservation_requests_with_unit_version(api, tenant, auth_client) -> None:
    """``unit_row_version`` дар ҷавоб аст — вагарна ``convert`` N+1 талаб мекард."""
    env = tenant()
    row = _submit_request(api, env)

    resp = _staff(env, auth_client).get(MANAGE_REQUESTS)

    assert resp.status_code == 200, resp.content
    item = resp.json()["results"][0]
    assert item["reference"] == row.reference
    assert item["unit_row_version"] == env["unit"].row_version
    assert item["unit_number"] == env["unit"].number


def test_open_filter_hides_terminal_rows(api, tenant, auth_client) -> None:
    env = tenant()
    row = _submit_inquiry(api, env)
    staff = _staff(env, auth_client)
    assert staff.post(f"{MANAGE_INQUIRIES}{row.pk}/reject/", {"reason": "Спам"}).status_code == 200

    assert staff.get(f"{MANAGE_INQUIRIES}?open=true").json()["count"] == 0
    assert staff.get(MANAGE_INQUIRIES).json()["count"] == 1


def test_another_tenant_never_sees_the_row(api, tenant, auth_client, make_company) -> None:
    env = tenant()
    row = _submit_inquiry(api, env)
    other_company, other_owner, _m = make_company(name="Beta", slug="beta")

    resp = auth_client(other_owner, other_company).get(f"{MANAGE_INQUIRIES}{row.pk}/")

    # 404, на 403 — сатри ширкати дигар умуман вуҷуд надорад.
    assert resp.status_code == 404, resp.content


# =============================================================================
# 2. Гузаришҳо
# =============================================================================
def test_review_moves_new_to_reviewed(api, tenant, auth_client) -> None:
    env = tenant()
    row = _submit_inquiry(api, env)

    resp = _staff(env, auth_client).post(
        f"{MANAGE_INQUIRIES}{row.pk}/review/",
        {"internal_note": "Занг задам, интизори ҷавоб."},
        format="json",
    )

    assert resp.status_code == 200, resp.content
    row.refresh_from_db()
    assert row.status == PublicRequestStatus.REVIEWED
    assert row.processed_by_id is not None
    assert row.internal_note == "Занг задам, интизори ҷавоб."


def test_reject_requires_a_reason(api, tenant, auth_client) -> None:
    env = tenant()
    row = _submit_inquiry(api, env)

    resp = _staff(env, auth_client).post(f"{MANAGE_INQUIRIES}{row.pk}/reject/", {}, format="json")

    assert resp.status_code == 400, resp.content
    row.refresh_from_db()
    assert row.status == PublicRequestStatus.NEW


def test_terminal_row_refuses_a_second_transition(api, tenant, auth_client) -> None:
    env = tenant()
    row = _submit_inquiry(api, env)
    staff = _staff(env, auth_client)
    assert (
        staff.post(f"{MANAGE_INQUIRIES}{row.pk}/reject/", {"reason": "Дубора"}, format="json")
    ).status_code == 200

    again = staff.post(f"{MANAGE_INQUIRIES}{row.pk}/review/", {"internal_note": ""}, format="json")

    assert again.status_code == 409, again.content
    assert again.json()["error"]["code"] == "invalid_state_transition"


def test_convert_creates_a_real_reservation(api, tenant, auth_client) -> None:
    """Ҳамон қубури ``reservations.services.create_hold`` — на роҳи мустақим."""
    env = tenant()
    row = _submit_request(api, env)

    resp = _staff(env, auth_client).post(
        f"{MANAGE_REQUESTS}{row.pk}/convert/",
        {"expected_unit_version": env["unit"].row_version},
        format="json",
    )

    assert resp.status_code == 201, resp.content
    row.refresh_from_db()
    assert row.status == PublicRequestStatus.CONVERTED
    assert row.reservation_id is not None
    reservation = Reservation.objects.get(pk=row.reservation_id)
    assert reservation.unit_id == env["unit"].pk
    assert reservation.contact_id == row.contact_id
    # Рақами истиноди дархост дар ёддошти дохилии банд мемонад — маҳз он
    # ҷавоби «ин банд аз куҷо омад»-ро медиҳад.
    assert reservation.internal_note == row.reference


def test_convert_refuses_a_stale_unit_version(api, tenant, auth_client) -> None:
    env = tenant()
    row = _submit_request(api, env)

    resp = _staff(env, auth_client).post(
        f"{MANAGE_REQUESTS}{row.pk}/convert/",
        {"expected_unit_version": env["unit"].row_version + 5},
        format="json",
    )

    assert resp.status_code == 409, resp.content
    row.refresh_from_db()
    assert row.status == PublicRequestStatus.NEW
    assert Reservation.objects.count() == 0


# =============================================================================
# 3. Ду дарвозаи иҷозат
# =============================================================================
def test_viewer_cannot_transition(api, tenant, auth_client, make_user) -> None:
    env = tenant()
    row = _submit_inquiry(api, env)
    viewer = make_user("viewer@alpha.tj")
    membership = Membership.objects.create(
        company=env["company"], user=viewer, status=Membership.Status.ACTIVE
    )
    assign_role(membership, "employee")
    create_default_scope(membership, "company")

    resp = auth_client(viewer, env["company"]).post(
        f"{MANAGE_INQUIRIES}{row.pk}/review/", {"internal_note": ""}, format="json"
    )

    assert resp.status_code == 403, resp.content


def test_website_editor_cannot_reserve_inventory(api, tenant, auth_client, make_user) -> None:
    """Дарвозаи ДУЮМ: ``public_site.manage`` ҳанӯз «квартира банд кун» НЕСТ.

    Нақш ин ҷо ошкоро сохта мешавад: дар ``ROLE_TEMPLATES`` нақше нест, ки
    сайтро идора кунад ва инвентарро НАБАНДАД (``director`` ҳарду калидро
    дорад). Маҳз ҳамин холигии қолибҳо сабаби дарвозаи дуюм аст — рӯзе чунин
    нақш пайдо мешавад ва он набояд квартираро банд кунад.
    """
    env = tenant()
    row = _submit_request(api, env)
    editor = make_user("editor@alpha.tj")
    membership = Membership.objects.create(
        company=env["company"], user=editor, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(
        company=env["company"], code="web_editor", name="Web editor", is_active=True
    )
    for code in ("public_site.view", "public_site.manage"):
        permission = Permission.objects.filter(code=code).first()
        assert permission is not None, code
        RolePermission.objects.create(role=role, permission=permission)
    membership.membership_roles.create(role=role)
    create_default_scope(membership, "company")

    client = auth_client(editor, env["company"])
    # Рӯйхатро мебинад ва баррасӣ карда метавонад...
    assert client.get(MANAGE_REQUESTS).status_code == 200
    # ...вале инвентарро банд карда НАМЕТАВОНАД.
    resp = client.post(
        f"{MANAGE_REQUESTS}{row.pk}/convert/",
        {"expected_unit_version": env["unit"].row_version},
        format="json",
    )

    assert resp.status_code == 403, resp.content
    assert resp.json()["error"]["details"]["required_permission"] == "reservation.create_hold"
    assert Reservation.objects.count() == 0
