"""Phase 4.13 — manage API-и офисҳо (``/api/v1/public-site/offices/``).

Тестҳо URLconf-и ВОҚЕИИ лоиҳаро истифода мебаранд: агар васли router дар
``apps/public_site/urls_manage.py`` шиканад, маҳз ҳамин тестҳо меафтанд.

Гурӯҳҳои кафолат:

* **Иҷозатҳо** — хондан ``public_site.view``, таҳрир ``public_site.manage``,
  нашр ``public_site.publish``. Нашр иҷозати ҶУДОГОНА мехоҳад, зеро он
  маълумотро ба муштарӣ мебарорад, на танҳо сабтро иваз мекунад.
* **Optimistic locking** — ҳар PATCH/publish/unpublish ``expected_version``
  талаб мекунад ва version-и кӯҳна 409 медиҳад.
* **Изолятсияи tenant** — офиси ширкати дигар 404 медиҳад, на 403.
* **Валидатсия** — телефон, почта, ҷадвали корӣ ва «нимкоордината».
* **Инварианти офиси асосӣ** — дар як ширкат ҳамеша як ``is_primary``.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.public_site import services_office
from apps.public_site.models_office import PublicOffice, PublicOfficeTranslation
from tests.test_apartment_catalog_api import make_site

pytestmark = pytest.mark.django_db

OFFICES_URL = "/api/v1/public-site/offices/"


def _error(response):
    return response.json()["error"]


def _url(office: PublicOffice, suffix: str = "") -> str:
    return f"{OFFICES_URL}{office.public_id}/{suffix}"


def _member(company, user, role_code):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role_code)
    create_default_scope(membership, "company")
    return membership


def _custom_member(company, user, codes: list[str]):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(
        company=company,
        code=f"custom-{uuid.uuid4().hex[:8]}",
        name="Custom",
        is_system=False,
        is_custom=True,
        is_active=True,
    )
    for permission in Permission.objects.filter(code__in=codes):
        RolePermission.objects.create(role=role, permission=permission)
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


VALID_PAYLOAD = {
    "name": "Дафтари марказӣ",
    "office_type": "head",
    "address": "ш. Душанбе, к. Рӯдакӣ 55",
    "city": "Душанбе",
    "latitude": "38.560000",
    "longitude": "68.787000",
    "phones": ["+992 44 600 61 61"],
    "emails": ["info@example.tj"],
    "working_hours": [{"day": 0, "is_closed": False, "opens": "09:00", "closes": "18:00"}],
}


@pytest.fixture
def tenant(make_company, auth_client):
    company, owner, _membership = make_company(name="Office Co", slug="office-co")
    make_site(company)
    return company, owner, auth_client(owner, company)


def _create(client, **overrides):
    payload = {**VALID_PAYLOAD, **overrides}
    response = client.post(OFFICES_URL, payload, format="json")
    assert response.status_code == 201, response.content
    return response.json()


def _translate(client, office_id, *, title="Дафтари марказӣ", locales=("tg", "ru", "en")):
    body = {
        "translations": {
            locale: {
                "title": f"{title} [{locale}]",
                "address_line": f"Address {locale}",
                "description": f"Description {locale}",
                "directions": f"Directions {locale}",
            }
            for locale in locales
        }
    }
    response = client.put(f"{OFFICES_URL}{office_id}/translations/", body, format="json")
    assert response.status_code == 200, response.content
    return response.json()


# =============================================================================
# A) CRUD
# =============================================================================
class TestOfficeCrud:
    def test_create_starts_as_draft_and_is_not_public(self, tenant):
        company, _owner, client = tenant

        body = _create(client)

        assert body["publication_status"] == "draft"
        assert body["is_public"] is False
        assert body["published_at"] is None
        assert PublicOffice.objects.for_company(company).count() == 1

    def test_create_never_returns_a_raw_database_id(self, tenant):
        _company, _owner, client = tenant

        body = _create(client)

        assert "id" not in body
        assert "company" not in body
        assert uuid.UUID(body["public_id"])

    def test_list_returns_publish_blockers_for_the_editor(self, tenant):
        _company, _owner, client = tenant
        _create(client)

        rows = client.get(OFFICES_URL).json()["results"]

        assert rows[0]["publish_blockers"] == ["default_locale_title_required"]

    def test_patch_requires_expected_version(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)

        response = client.patch(
            f"{OFFICES_URL}{office['public_id']}/", {"city": "Хуҷанд"}, format="json"
        )

        assert response.status_code == 400
        assert _error(response)["code"] == "expected_version_required"

    def test_patch_with_stale_version_conflicts(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)

        response = client.patch(
            f"{OFFICES_URL}{office['public_id']}/",
            {"city": "Хуҷанд", "expected_version": 99},
            format="json",
        )

        assert response.status_code == 409
        assert _error(response)["code"] == "stale_version"

    def test_patch_updates_and_bumps_the_version(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)

        response = client.patch(
            f"{OFFICES_URL}{office['public_id']}/",
            {"city": "Хуҷанд", "expected_version": office["row_version"]},
            format="json",
        )

        assert response.status_code == 200
        assert response.json()["city"] == "Хуҷанд"
        assert response.json()["row_version"] == office["row_version"] + 1

    def test_publication_fields_are_not_patchable(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)

        response = client.patch(
            f"{OFFICES_URL}{office['public_id']}/",
            {"publication_status": "published", "expected_version": office["row_version"]},
            format="json",
        )

        # Serializer-и навиштан ин майдонро тамоман намешиносад — қимат
        # хомӯшона партофта мешавад ва ҳолати нашр даст намехӯрад.
        assert response.status_code == 200
        assert response.json()["publication_status"] == "draft"

    def test_delete_removes_a_draft_office(self, tenant):
        company, _owner, client = tenant
        office = _create(client)

        response = client.delete(f"{OFFICES_URL}{office['public_id']}/")

        assert response.status_code == 204
        assert PublicOffice.objects.for_company(company).alive().count() == 0

    def test_delete_of_a_published_office_is_refused(self, tenant):
        company, owner, client = tenant
        office = _create(client)
        _translate(client, office["public_id"])
        row = PublicOffice.objects.get(public_id=office["public_id"])
        services_office.publish_office(row, actor=owner)

        response = client.delete(f"{OFFICES_URL}{office['public_id']}/")

        assert response.status_code == 409
        assert _error(response)["details"]["reason"] == "office_published"
        assert PublicOffice.objects.for_company(company).alive().count() == 1


# =============================================================================
# B) Валидатсия
# =============================================================================
class TestOfficeValidation:
    def test_invalid_phone_is_rejected(self, tenant):
        _company, _owner, client = tenant

        response = client.post(
            OFFICES_URL, {**VALID_PAYLOAD, "phones": ["not-a-phone"]}, format="json"
        )

        assert response.status_code == 400

    def test_duplicate_phone_is_collapsed_not_stored_twice(self, tenant):
        _company, _owner, client = tenant

        body = _create(client, phones=["+992 44 600 61 61", " +992 44 600 61 61 "])

        assert body["phones"] == ["+992 44 600 61 61"]

    def test_invalid_email_is_rejected(self, tenant):
        _company, _owner, client = tenant

        response = client.post(OFFICES_URL, {**VALID_PAYLOAD, "emails": ["nope"]}, format="json")

        assert response.status_code == 400

    def test_working_hours_reject_an_unknown_key(self, tenant):
        _company, _owner, client = tenant

        response = client.post(
            OFFICES_URL,
            {**VALID_PAYLOAD, "working_hours": [{"day": 0, "lunch": "13:00"}]},
            format="json",
        )

        assert response.status_code == 400

    def test_working_hours_reject_a_reversed_interval(self, tenant):
        _company, _owner, client = tenant

        response = client.post(
            OFFICES_URL,
            {
                **VALID_PAYLOAD,
                "working_hours": [
                    {"day": 0, "is_closed": False, "opens": "19:00", "closes": "09:00"}
                ],
            },
            format="json",
        )

        assert response.status_code == 400

    def test_working_hours_reject_a_duplicated_day(self, tenant):
        _company, _owner, client = tenant

        response = client.post(
            OFFICES_URL,
            {
                **VALID_PAYLOAD,
                "working_hours": [
                    {"day": 0, "is_closed": False, "opens": "09:00", "closes": "18:00"},
                    {"day": 0, "is_closed": True},
                ],
            },
            format="json",
        )

        assert response.status_code == 400

    def test_half_a_coordinate_is_rejected(self, tenant):
        _company, _owner, client = tenant

        response = client.post(OFFICES_URL, {**VALID_PAYLOAD, "longitude": None}, format="json")

        assert response.status_code == 400

    def test_unknown_locale_in_translations_is_rejected(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)

        response = client.put(
            f"{OFFICES_URL}{office['public_id']}/translations/",
            {"translations": {"fr": {"title": "Bureau"}}},
            format="json",
        )

        assert response.status_code == 400


# =============================================================================
# C) Офиси асосӣ ва тартиб
# =============================================================================
class TestPrimaryAndOrder:
    def test_only_one_primary_office_survives(self, tenant):
        company, _owner, client = tenant
        first = _create(client, name="First", is_primary=True)
        second = _create(client, name="Second", is_primary=True)

        rows = {
            str(row.public_id): row.is_primary
            for row in PublicOffice.objects.for_company(company).alive()
        }

        assert rows[second["public_id"]] is True
        assert rows[first["public_id"]] is False

    def test_reorder_rewrites_display_order(self, tenant):
        _company, _owner, client = tenant
        first = _create(client, name="A")
        second = _create(client, name="B")

        response = client.post(
            f"{OFFICES_URL}reorder/",
            {"order": [second["public_id"], first["public_id"]]},
            format="json",
        )

        assert response.status_code == 200
        assert [row["public_id"] for row in response.json()["results"]] == [
            second["public_id"],
            first["public_id"],
        ]

    def test_partial_reorder_is_refused(self, tenant):
        _company, _owner, client = tenant
        first = _create(client, name="A")
        _create(client, name="B")

        response = client.post(
            f"{OFFICES_URL}reorder/", {"order": [first["public_id"]]}, format="json"
        )

        assert response.status_code == 400
        assert _error(response)["details"]["reason"] == "incomplete_order"

    def test_reorder_with_a_foreign_id_is_refused(self, tenant):
        _company, _owner, client = tenant
        _create(client, name="A")

        response = client.post(
            f"{OFFICES_URL}reorder/", {"order": [str(uuid.uuid4())]}, format="json"
        )

        assert response.status_code == 400
        assert _error(response)["details"]["reason"] == "unknown_office"


# =============================================================================
# D) Нашр
# =============================================================================
class TestPublishing:
    def test_publish_without_default_locale_title_is_refused(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)

        response = client.post(
            _url(PublicOffice.objects.get(public_id=office["public_id"]), "publish/"),
            {"expected_version": office["row_version"]},
            format="json",
        )

        assert response.status_code == 422
        assert _error(response)["code"] == "office_publish_validation_failed"
        assert "default_locale_title_required" in _error(response)["details"]["missing"]

    def test_publish_without_any_contact_is_refused(self, tenant):
        _company, _owner, client = tenant
        office = _create(client, phones=[], emails=[])
        _translate(client, office["public_id"])
        row = PublicOffice.objects.get(public_id=office["public_id"])

        response = client.post(
            _url(row, "publish/"), {"expected_version": row.row_version}, format="json"
        )

        assert response.status_code == 422
        assert "contact_required" in _error(response)["details"]["missing"]

    def test_show_map_without_coordinates_blocks_publication(self, tenant):
        _company, _owner, client = tenant
        office = _create(client, latitude=None, longitude=None, show_map=True)
        _translate(client, office["public_id"])
        row = PublicOffice.objects.get(public_id=office["public_id"])

        response = client.post(
            _url(row, "publish/"), {"expected_version": row.row_version}, format="json"
        )

        assert response.status_code == 422
        assert "coordinates_required" in _error(response)["details"]["missing"]

    def test_publish_writes_the_snapshot(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)
        _translate(client, office["public_id"])
        row = PublicOffice.objects.get(public_id=office["public_id"])

        response = client.post(
            _url(row, "publish/"), {"expected_version": row.row_version}, format="json"
        )

        assert response.status_code == 200
        row.refresh_from_db()
        assert row.publication_status == PublicOffice.Status.PUBLISHED
        assert row.is_public is True
        assert set(row.published_snapshot["translations"]) == {"tg", "ru", "en"}
        # Snapshot ТАНҲО матн дорад — телефон/соат ҳамеша аз сатри зинда меоянд.
        assert set(row.published_snapshot) == {"version", "translations"}

    def test_unpublish_keeps_the_snapshot_for_audit(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)
        _translate(client, office["public_id"])
        row = PublicOffice.objects.get(public_id=office["public_id"])
        client.post(_url(row, "publish/"), {"expected_version": row.row_version}, format="json")
        row.refresh_from_db()

        response = client.post(
            _url(row, "unpublish/"), {"expected_version": row.row_version}, format="json"
        )

        assert response.status_code == 200
        row.refresh_from_db()
        assert row.publication_status == PublicOffice.Status.UNPUBLISHED
        assert row.is_public is False
        assert row.published_snapshot["translations"] != {}

    def test_unpublish_of_a_draft_office_conflicts(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)
        row = PublicOffice.objects.get(public_id=office["public_id"])

        response = client.post(
            _url(row, "unpublish/"), {"expected_version": row.row_version}, format="json"
        )

        assert response.status_code == 409

    def test_publish_is_audited(self, tenant):
        company, _owner, client = tenant
        office = _create(client)
        _translate(client, office["public_id"])
        row = PublicOffice.objects.get(public_id=office["public_id"])

        client.post(_url(row, "publish/"), {"expected_version": row.row_version}, format="json")

        assert AuditEvent.objects.filter(
            company=company, action="public_site.office_published"
        ).exists()


# =============================================================================
# E) Иҷозатҳо ва изолятсия
# =============================================================================
class TestPermissionsAndIsolation:
    def test_employee_without_view_permission_is_denied(self, tenant, make_user, auth_client):
        company, _owner, _client = tenant
        outsider = make_user()
        _member(company, outsider, "employee")

        response = auth_client(outsider, company).get(OFFICES_URL)

        assert response.status_code == 403

    def test_view_only_member_cannot_create(self, tenant, make_user, auth_client):
        company, _owner, _client = tenant
        viewer = make_user()
        _custom_member(company, viewer, ["public_site.view"])
        client = auth_client(viewer, company)

        assert client.get(OFFICES_URL).status_code == 200
        assert client.post(OFFICES_URL, VALID_PAYLOAD, format="json").status_code == 403

    def test_manage_without_publish_permission_cannot_publish(self, tenant, make_user, auth_client):
        company, owner, owner_client = tenant
        office = _create(owner_client)
        _translate(owner_client, office["public_id"])
        row = PublicOffice.objects.get(public_id=office["public_id"])

        editor = make_user()
        _custom_member(company, editor, ["public_site.view", "public_site.manage"])
        client = auth_client(editor, company)

        response = client.post(
            _url(row, "publish/"), {"expected_version": row.row_version}, format="json"
        )

        assert response.status_code == 403
        assert _error(response)["code"] == "permission_denied"

    def test_office_of_another_tenant_returns_404_not_403(self, tenant, make_company, auth_client):
        _company, _owner, client = tenant
        other, other_owner, _m = make_company(name="Beta", slug="beta-offices")
        make_site(other)
        foreign = services_office.create_office(
            other, {"name": "Beta office", "address": "Beta 1", "phones": ["+992900000000"]}
        )

        response = client.get(f"{OFFICES_URL}{foreign.public_id}/")

        assert response.status_code == 404

    def test_list_never_shows_another_tenant(self, tenant, make_company):
        _company, _owner, client = tenant
        _create(client, name="Mine")
        other, _other_owner, _m = make_company(name="Gamma", slug="gamma-offices")
        services_office.create_office(other, {"name": "Theirs", "address": "Gamma 1"})

        names = [row["name"] for row in client.get(OFFICES_URL).json()["results"]]

        assert names == ["Mine"]


# =============================================================================
# F) Тарҷумаҳо
# =============================================================================
class TestTranslations:
    def test_translations_are_upserted_per_locale(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)

        _translate(client, office["public_id"], locales=("tg",))
        body = _translate(client, office["public_id"], title="Нав", locales=("ru",))

        assert set(body["translations"]) == {"tg", "ru"}
        assert body["translations"]["ru"]["title"] == "Нав [ru]"
        assert body["translations"]["tg"]["title"] == "Дафтари марказӣ [tg]"

    def test_empty_title_deletes_the_locale(self, tenant):
        _company, _owner, client = tenant
        office = _create(client)
        _translate(client, office["public_id"])

        response = client.put(
            f"{OFFICES_URL}{office['public_id']}/translations/",
            {"translations": {"ru": {"title": ""}}},
            format="json",
        )

        assert response.status_code == 200
        assert set(response.json()["translations"]) == {"tg", "en"}
        assert not PublicOfficeTranslation.objects.filter(
            office__public_id=office["public_id"], locale="ru"
        ).exists()


# =============================================================================
# G) Ҳадди офисҳо
# =============================================================================
def test_office_limit_is_enforced(tenant, monkeypatch):
    company, _owner, client = tenant
    monkeypatch.setattr(services_office, "MAX_OFFICES_PER_COMPANY", 1)
    _create(client, name="Only one")

    response = client.post(OFFICES_URL, {**VALID_PAYLOAD, "name": "Second"}, format="json")

    assert response.status_code == 422
    assert _error(response)["details"]["reason"] == "office_limit_reached"


def test_decimal_coordinates_round_trip_without_float_drift(tenant):
    company, _owner, client = tenant
    body = _create(client, latitude="38.123456", longitude="68.654321")

    row = PublicOffice.objects.get(public_id=body["public_id"])

    assert row.latitude == Decimal("38.123456")
    assert row.longitude == Decimal("68.654321")
