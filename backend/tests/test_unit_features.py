"""UnitFeature API — таърифҳо, қиматҳо, изолятсия ва иҷозатҳо."""

from __future__ import annotations

import pytest

from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit, UnitFeatureDefinition, UnitFeatureValue

# URLconf-и воқеии барнома истифода мешавад (роутинг дар urls_v1 васл шудааст).
pytestmark = [pytest.mark.django_db]

DEF_URL = "/api/v1/unit-features/"
VAL_URL = "/api/v1/unit-feature-values/"


def _member(company, user, role):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _unit(company, number="1"):
    project = Project.objects.create(company=company, name="P", code=f"P{number}")
    building = Building.objects.create(
        company=company, project=project, name="B", code=f"B{number}"
    )
    return Unit.objects.create(company=company, project=project, building=building, number=number)


def _assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — БЕ он корбари лоиҳавӣ ҳеҷ воҳидро НАМЕБИНАД.

    ``/units/{id}/features/`` аз ``UnitViewSet``-и лоиҳа-доира мебарояд.
    Нақши ``employee`` ҚАСДАН ``project.view_all`` намегирад, бинобар ин
    доираи ӯ ``()`` аст ва роҳи nested **404** медиҳад. Ин тест матритсаи
    ИҶОЗАТ-ро месанҷад (view ҳа, manage не), на доираро. Ҳамон ёридиҳанда,
    ки дар ``tests/test_finance_invoice.py`` барои 152 тест истифода мешавад.
    """
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _feature(company, code, value_type, **kwargs):
    return UnitFeatureDefinition.objects.create(
        company=company,
        code=code,
        name=kwargs.pop("name", code.title()),
        value_type=value_type,
        **kwargs,
    )


def _features_url(unit):
    return f"/api/v1/units/{unit.id}/features/"


# --- таърифи хусусият -------------------------------------------------------
def test_create_and_list_definition(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(
        DEF_URL,
        {"code": "balcony", "name": "Балкон", "value_type": "boolean"},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["code"] == "balcony"
    assert body["is_global"] is False and body["is_editable"] is True

    listed = client.get(DEF_URL)
    assert listed.status_code == 200
    assert {item["code"] for item in listed.json()["results"]} == {"balcony"}


def test_choice_definition_requires_choices(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(
        DEF_URL, {"code": "view", "name": "Манзара", "value_type": "choice"}, format="json"
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "validation_error"


def test_duplicate_definition_code_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _feature(company, "balcony", "boolean")
    client = auth_client(owner, company)
    resp = client.post(
        DEF_URL, {"code": "balcony", "name": "Балкон", "value_type": "boolean"}, format="json"
    )
    assert resp.status_code == 400


def test_global_definition_visible_but_not_editable(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    global_feature = _feature(None, "elevator", "boolean", name="Лифт")
    client = auth_client(owner, company)

    listed = client.get(DEF_URL).json()["results"]
    entry = next(item for item in listed if item["code"] == "elevator")
    assert entry["is_global"] is True and entry["is_editable"] is False
    assert client.get(f"{DEF_URL}{global_feature.id}/").status_code == 200

    patched = client.patch(f"{DEF_URL}{global_feature.id}/", {"name": "X"}, format="json")
    assert patched.status_code == 403
    assert patched.json()["error"]["code"] == "permission_denied"

    deleted = client.delete(f"{DEF_URL}{global_feature.id}/")
    assert deleted.status_code == 403
    global_feature.refresh_from_db()
    assert global_feature.name == "Лифт"


def test_definition_cross_tenant_is_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    feature_b = _feature(company_b, "sauna", "boolean")
    client_a = auth_client(owner_a, company_a)

    assert client_a.get(f"{DEF_URL}{feature_b.id}/").status_code == 404
    assert {item["code"] for item in client_a.get(DEF_URL).json()["results"]} == set()


# --- қиматҳо: round-trip барои ҳар навъ -------------------------------------
@pytest.mark.parametrize(
    ("value_type", "extra", "sent", "expected"),
    [
        ("boolean", {}, True, True),
        ("integer", {}, 3, 3),
        ("decimal", {}, "12.5", "12.50"),
        ("text", {}, "Панорамаи кӯҳ", "Панорамаи кӯҳ"),
        ("choice", {"choices": ["north", "south"]}, "north", "north"),
    ],
)
def test_value_round_trip_per_type(make_company, auth_client, value_type, extra, sent, expected):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    feature = _feature(company, f"f_{value_type}", value_type, **extra)
    client = auth_client(owner, company)

    resp = client.post(
        VAL_URL,
        {"unit": str(unit.id), "feature": str(feature.id), "value": sent},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["value"] == expected
    assert body["value_type"] == value_type
    assert body["feature_code"] == f"f_{value_type}"

    fetched = client.get(f"{VAL_URL}{body['id']}/").json()
    assert fetched["value"] == expected

    # Танҳо сутуни мувофиқ пур шудааст.
    stored = UnitFeatureValue.objects.get(pk=body["id"])
    filled = {
        name
        for name in (
            "value_boolean",
            "value_text",
            "value_integer",
            "value_decimal",
            "value_choice",
        )
        if getattr(stored, name) not in (None, "")
    }
    assert filled <= {f"value_{value_type}"}


@pytest.mark.parametrize(
    ("value_type", "extra", "sent"),
    [
        ("boolean", {}, "yes"),
        ("boolean", {}, 1),
        ("integer", {}, "5"),
        ("integer", {}, 2.5),
        ("integer", {}, True),
        ("decimal", {}, "abc"),
        ("decimal", {}, True),
        ("text", {}, 5),
        ("choice", {"choices": ["north"]}, 7),
    ],
)
def test_wrong_value_type_rejected(make_company, auth_client, value_type, extra, sent):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    feature = _feature(company, f"f_{value_type}", value_type, **extra)
    client = auth_client(owner, company)

    resp = client.post(
        VAL_URL,
        {"unit": str(unit.id), "feature": str(feature.id), "value": sent},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert resp.json()["error"]["code"] == "validation_error"
    assert not UnitFeatureValue.objects.filter(unit=unit, feature=feature).exists()


def test_choice_value_not_in_choices_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    feature = _feature(company, "view", "choice", choices=["north", "south"])
    client = auth_client(owner, company)

    resp = client.post(
        VAL_URL,
        {"unit": str(unit.id), "feature": str(feature.id), "value": "west"},
        format="json",
    )
    assert resp.status_code == 400
    details = resp.json()["error"]["details"]
    assert any(item["field"] == "value" for item in details)


# --- ягонагӣ ва upsert ------------------------------------------------------
def test_duplicate_unit_feature_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    feature = _feature(company, "balcony", "boolean")
    client = auth_client(owner, company)
    payload = {"unit": str(unit.id), "feature": str(feature.id), "value": True}

    assert client.post(VAL_URL, payload, format="json").status_code == 201
    second = client.post(VAL_URL, payload, format="json")
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "conflict"
    assert second.json()["error"]["details"]["reason"] == "duplicate_unit_feature"
    assert UnitFeatureValue.objects.filter(unit=unit, feature=feature).count() == 1


def test_upsert_via_patch_creates_then_updates(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    feature = _feature(company, "balcony", "boolean")
    client = auth_client(owner, company)

    created = client.patch(
        f"{VAL_URL}upsert/",
        {"unit": str(unit.id), "feature": str(feature.id), "value": True},
        format="json",
    )
    assert created.status_code == 201, created.json()
    assert created.json()["value"] is True

    updated = client.patch(
        f"{VAL_URL}upsert/",
        {"unit": str(unit.id), "feature": str(feature.id), "value": False},
        format="json",
    )
    assert updated.status_code == 200
    assert updated.json()["value"] is False
    assert updated.json()["id"] == created.json()["id"]
    assert UnitFeatureValue.objects.filter(unit=unit, feature=feature).count() == 1


def test_detail_patch_updates_value(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    feature = _feature(company, "rooms_note", "text")
    client = auth_client(owner, company)
    value_id = client.post(
        VAL_URL,
        {"unit": str(unit.id), "feature": str(feature.id), "value": "аввал"},
        format="json",
    ).json()["id"]

    resp = client.patch(f"{VAL_URL}{value_id}/", {"value": "дуюм"}, format="json")
    assert resp.status_code == 200, resp.json()
    assert resp.json()["value"] == "дуюм"


def test_value_soft_delete_allows_recreate(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    feature = _feature(company, "balcony", "boolean")
    client = auth_client(owner, company)
    payload = {"unit": str(unit.id), "feature": str(feature.id), "value": True}
    value_id = client.post(VAL_URL, payload, format="json").json()["id"]

    assert client.delete(f"{VAL_URL}{value_id}/").status_code == 204
    assert client.post(VAL_URL, payload, format="json").status_code == 201


# --- изолятсияи тенант ------------------------------------------------------
def test_value_cross_tenant_is_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    unit_b = _unit(company_b)
    feature_b = _feature(company_b, "balcony", "boolean")
    client_b = auth_client(owner_b, company_b)
    value_id = client_b.post(
        VAL_URL,
        {"unit": str(unit_b.id), "feature": str(feature_b.id), "value": True},
        format="json",
    ).json()["id"]

    client_a = auth_client(owner_a, company_a)
    assert client_a.get(f"{VAL_URL}{value_id}/").status_code == 404
    assert client_a.get(VAL_URL).json()["results"] == []
    # Объекти ширкати дигар дар amali nested низ 404 медиҳад.
    assert client_a.get(_features_url(unit_b)).status_code == 404


def test_cross_tenant_unit_or_feature_reference_rejected(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    unit_a = _unit(company_a)
    unit_b = _unit(company_b)
    feature_a = _feature(company_a, "balcony", "boolean")
    feature_b = _feature(company_b, "balcony", "boolean")
    client_a = auth_client(owner_a, company_a)

    cross_unit = client_a.post(
        VAL_URL,
        {"unit": str(unit_b.id), "feature": str(feature_a.id), "value": True},
        format="json",
    )
    assert cross_unit.status_code == 400

    cross_feature = client_a.post(
        VAL_URL,
        {"unit": str(unit_a.id), "feature": str(feature_b.id), "value": True},
        format="json",
    )
    assert cross_feature.status_code == 400
    assert UnitFeatureValue.objects.count() == 0


# --- amali nested дар units --------------------------------------------------
def test_unit_features_action_get_and_post(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    feature = _feature(company, "balcony", "boolean")
    client = auth_client(owner, company)

    assert client.get(_features_url(unit)).json() == []

    created = client.post(
        _features_url(unit), {"feature": str(feature.id), "value": True}, format="json"
    )
    assert created.status_code == 201, created.json()
    assert created.json()["value"] is True

    # POST-и такрорӣ upsert аст, на conflict.
    updated = client.post(
        _features_url(unit), {"feature": str(feature.id), "value": False}, format="json"
    )
    assert updated.status_code == 200
    assert updated.json()["value"] is False

    listing = client.get(_features_url(unit)).json()
    assert len(listing) == 1 and listing[0]["feature_code"] == "balcony"


def test_unit_features_action_ignores_payload_unit(make_company, auth_client):
    """``unit``-и payload наметавонад объекти URL-ро иваз кунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    unit_one = _unit(company, number="1")
    unit_two = _unit(company, number="2")
    feature = _feature(company, "balcony", "boolean")
    client = auth_client(owner, company)

    resp = client.post(
        _features_url(unit_one),
        {"unit": str(unit_two.id), "feature": str(feature.id), "value": True},
        format="json",
    )
    assert resp.status_code == 201
    assert resp.json()["unit"] == str(unit_one.id)


# --- иҷозатҳо ---------------------------------------------------------------
def test_employee_can_view_but_not_manage(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    feature = _feature(company, "balcony", "boolean")
    UnitFeatureValue.objects.create(company=company, unit=unit, feature=feature, value_boolean=True)
    employee = make_user("emp@example.com")
    _member(company, employee, "employee")  # unit_feature.view, бе manage
    _assign_to_project(company, employee, unit.project)
    client = auth_client(employee, company)

    assert client.get(DEF_URL).status_code == 200
    assert client.get(VAL_URL).status_code == 200
    assert client.get(_features_url(unit)).status_code == 200

    denied = client.post(
        DEF_URL, {"code": "x", "name": "X", "value_type": "boolean"}, format="json"
    )
    assert denied.status_code == 403
    assert denied.json()["error"]["code"] == "permission_denied"

    assert (
        client.post(
            VAL_URL,
            {"unit": str(unit.id), "feature": str(feature.id), "value": False},
            format="json",
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"{VAL_URL}upsert/",
            {"unit": str(unit.id), "feature": str(feature.id), "value": False},
            format="json",
        ).status_code
        == 403
    )
    # Amali nested низ бо метод гейт мешавад: POST -> manage.
    assert (
        client.post(
            _features_url(unit), {"feature": str(feature.id), "value": False}, format="json"
        ).status_code
        == 403
    )
