"""API-и пурраи Unit — майдонҳои нав, филтрҳо, нарх ва таърих.

Ин файл маҳз он қисми қарордодро мустаҳкам мекунад, ки баъди пурра кардани
serializer-ҳо ба вуҷуд омад: ҳамаи майдонҳои домен бароварда ва қабул мешаванд,
вале ҳолат ва нарх танҳо аз action-ҳои ҳифзшуда мегузаранд.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/units/"

#: Майдонҳое, ки бо пурра кардани serializer илова шуданд. Агар яке аз онҳо аз
#: ҷавоби detail афтад, frontend хомӯшона маълумотро гум мекунад.
NEW_DETAIL_FIELDS = [
    "internal_code",
    "cadastral_number",
    "external_reference",
    "bedrooms",
    "balconies_count",
    "terrace_area",
    "commercial_area",
    "weighted_area",
    "land_area",
    "finishing_type",
    "condition",
    "view_type",
    "is_furnished",
    "is_corner",
    "is_duplex",
    "is_accessible",
    "is_featured",
    "is_public",
    "availability_date",
    "reservation_expires_at",
    "sales_note",
    "blocked_reason",
    "price_locked_until",
    "price_note",
    "pricing_area_type",
    "discount_type",
    "discount_value",
    "discount_amount",
    "final_price",
    "current_price",
]


# --- ёрирасонҳо ---------------------------------------------------------------
def _project(company, code="P1"):
    return Project.objects.create(company=company, name="Proj", code=code)


def _building(company, project=None, code="B1"):
    project = project or _project(company)
    return Building.objects.create(company=company, project=project, name="Bldg", code=code)


def _member(company, user, role="employee"):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def _member_with(company, user, perm_codes, *, code="custom_role"):
    """Узвият бо нақши фармоишӣ — маҷмӯи иҷозатҳо дақиқ назорат мешавад.

    Нақшҳои системавӣ `change_price` ва `lock_price`-ро якҷо медиҳанд, бинобар
    ин ҷудо кардани ин ду иҷозат танҳо бо нақши фармоишӣ имконпазир аст.
    """
    role = Role.objects.create(
        company=company, code=code, name=code, is_custom=True, is_active=True
    )
    for perm_code in perm_codes:
        permission = Permission.objects.filter(code=perm_code).first()
        assert permission is not None, f"иҷозати номаълум: {perm_code}"
        RolePermission.objects.create(role=role, permission=permission)
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    MembershipRole.objects.create(membership=m, role=role)
    create_default_scope(m, "company")
    return m


def _assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — БЕ он корбари лоиҳавӣ ҳеҷ воҳидро НАМЕБИНАД.

    ``UnitViewSet`` ``ProjectScopedViewSetMixin`` дорад, ва нақши фармоишии
    ``_member_with`` ``project.view_all`` надорад — доираи он ``()`` аст ва
    ҳар воҳид **404** мешавад. Ин ду тест матритсаи ИҶОЗАТ-и қулфи нархро
    месанҷанд, на доираро. Ҳамон ёридиҳанда, ки дар
    ``tests/test_finance_invoice.py`` барои 152 тест истифода мешавад.
    """
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _future(days=30):
    return timezone.now() + timedelta(days=days)


def _full_payload(building, **extra):
    """Payload-и сохтани объект бо ҲАМАИ майдонҳои қабулшавандаи домен."""
    return {
        # Иерархия
        "project": str(building.project_id),
        "building": str(building.id),
        "floor_number": 5,
        # Шиносоӣ
        "number": "101",
        "code": "U-101",
        "label": "Кунҷӣ",
        "internal_code": "INT-101",
        "cadastral_number": "CAD-101",
        "external_reference": "CRM-101",
        # Ҳуҷраҳо
        "rooms": 4,
        "bedrooms": 2,
        "bathrooms": 2,
        "balconies_count": 1,
        # Масоҳат
        "total_area": "120.50",
        "living_area": "70.00",
        "kitchen_area": "18.50",
        "balcony_area": "6.00",
        "terrace_area": "9.00",
        "commercial_area": "0.00",
        "weighted_area": "118.00",
        "land_area": "0.00",
        "ceiling_height": "3.10",
        # Хусусиятҳо
        "orientation": "south",
        "view": "park",
        "finishing_type": "turnkey",
        "condition": "new",
        "view_type": "park",
        "is_furnished": True,
        "is_corner": True,
        "is_duplex": False,
        "is_accessible": True,
        "is_featured": True,
        "is_public": True,
        # Фурӯш
        "availability_date": "2027-01-15",
        "reservation_expires_at": _future().isoformat(),
        "sales_note": "Ба муштарии VIP пешниҳод шавад",
        "price_note": "Тахфифи мавсимӣ",
        # Нархгузорӣ
        "pricing_area_type": "weighted",
        "currency": "TJS",
        "price_per_m2": "2500.00",
        "base_price": "300000.00",
        "discount_type": "percent",
        "discount_value": "10.00",
        # Тартиб
        "position": 3,
        "sort_order": 7,
        "is_active": True,
        **extra,
    }


def _orm_unit(company, building, number, **fields):
    """Объектро мустақим дар база месозад — барои сенарияҳои филтр ва ҷустуҷӯ."""
    return Unit.objects.create(
        company=company,
        project=building.project,
        building=building,
        number=number,
        **fields,
    )


def _ids(response):
    return {row["id"] for row in response.json()["results"]}


# --- 1. сохтан бо ҳамаи майдонҳо ---------------------------------------------
def test_create_unit_with_all_new_fields(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    payload = _full_payload(building)

    resp = client.post(URL, payload, format="json")
    assert resp.status_code == 201, resp.json()
    body = resp.json()

    # Матн ва интихобҳо айнан нигоҳ дошта мешаванд.
    for field in (
        "number",
        "code",
        "label",
        "internal_code",
        "cadastral_number",
        "external_reference",
        "orientation",
        "view",
        "finishing_type",
        "condition",
        "view_type",
        "sales_note",
        "price_note",
        "pricing_area_type",
        "currency",
        "availability_date",
    ):
        assert body[field] == payload[field], field

    # Ададҳои бутун ва парчамҳо.
    for field in (
        "floor_number",
        "rooms",
        "bedrooms",
        "bathrooms",
        "balconies_count",
        "position",
        "sort_order",
        "is_furnished",
        "is_corner",
        "is_duplex",
        "is_accessible",
        "is_featured",
        "is_public",
        "is_active",
    ):
        assert body[field] == payload[field], field

    # Decimal-ҳо (масоҳат ва нарх) — муқоиса ҳамчун Decimal, на float.
    for field in (
        "total_area",
        "living_area",
        "kitchen_area",
        "balcony_area",
        "terrace_area",
        "commercial_area",
        "weighted_area",
        "land_area",
        "ceiling_height",
        "price_per_m2",
        "base_price",
        "discount_value",
    ):
        assert Decimal(body[field]) == Decimal(payload[field]), field

    assert body["reservation_expires_at"] is not None
    # Server худаш ҳисоб мекунад: 300000 - 10% = 270000.
    assert Decimal(body["discount_amount"]) == Decimal("30000.00")
    assert Decimal(body["final_price"]) == Decimal("270000.00")
    assert Decimal(body["current_price"]) == Decimal("270000.00")
    assert body["status"] == "draft"

    unit = Unit.objects.get(pk=body["id"])
    assert unit.internal_code == "INT-101"
    assert unit.weighted_area == Decimal("118.00")
    assert unit.final_price == Decimal("270000.00")


def test_create_keeps_percent_discount_fields_consistent(make_company, auth_client):
    """`discount_percent`-и таърихӣ бояд бо `discount_value` ҳамоҳанг сабт шавад.

    Вагарна объекти навсохта инвариантеро вайрон мекунад, ки
    `change_unit_price` нигоҳ медорад, ва экспорт/таърих фоизи сифр нишон медод.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)

    body = client.post(URL, _full_payload(building), format="json").json()
    assert body["discount_type"] == "percent"
    assert Decimal(body["discount_value"]) == Decimal("10.00")
    assert Decimal(body["discount_percent"]) == Decimal("10.00")


def test_create_with_legacy_discount_percent_sets_discount_type(make_company, auth_client):
    """Танҳо `discount_percent` дода шуд — навъи тахфиф бояд `percent` шавад.

    Бе ин, объект бо `discount_type="none"`, вале бо тахфифи ғайрисифр сабт
    мешуд ва тағйири навбатии нарх тахфифро хомӯшона мебурд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)

    created = client.post(
        URL,
        {
            "project": str(building.project_id),
            "building": str(building.id),
            "number": "5",
            "base_price": "300000.00",
            "discount_percent": "10.00",
        },
        format="json",
    )
    assert created.status_code == 201, created.json()
    body = created.json()
    assert body["discount_type"] == "percent"
    assert Decimal(body["discount_value"]) == Decimal("10.00")
    assert Decimal(body["discount_percent"]) == Decimal("10.00")
    assert Decimal(body["final_price"]) == Decimal("270000.00")

    # Тағйири минбаъдаи танҳо нархи асосӣ набояд тахфифро гум кунад.
    changed = client.post(
        f"{URL}{body['id']}/change-price/",
        {"base_price": "200000.00", "expected_version": 1},
        format="json",
    )
    assert changed.status_code == 200, changed.json()
    assert Decimal(changed.json()["final_price"]) == Decimal("180000.00")


@pytest.mark.parametrize(
    "area_type,expected_base",
    [(None, "301250.00"), ("total", "301250.00"), ("weighted", "295000.00")],
)
def test_create_derives_base_price_from_price_per_m2(
    make_company, auth_client, area_type, expected_base
):
    """Бе `base_price` server онро аз `price_per_m2 * масоҳат` мегирад."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    payload = _full_payload(building, pricing_area_type=area_type or "total")
    payload.pop("base_price")

    created = client.post(URL, payload, format="json")
    assert created.status_code == 201, created.json()
    body = created.json()
    # 2500 * 120.50 = 301250; 2500 * 118.00 = 295000 (тахфифи 10% баъд меояд).
    assert Decimal(body["base_price"]) == Decimal(expected_base)
    assert Decimal(body["final_price"]) == Decimal(expected_base) * Decimal("0.9")
    assert Decimal(body["current_price"]) == Decimal(body["final_price"])


def test_create_without_any_price_leaves_price_empty(make_company, auth_client):
    """Бе нарх ҳеҷ чиз ихтироъ намешавад — майдонҳо холӣ мемонанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)

    body = client.post(
        URL,
        {"project": str(building.project_id), "building": str(building.id), "number": "9"},
        format="json",
    ).json()
    assert body["base_price"] is None
    assert body["final_price"] is None
    assert body["current_price"] is None


# --- 2. detail ҳамаи майдонҳои навро мебарорад --------------------------------
def test_detail_exposes_all_new_fields(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    resp = client.get(f"{URL}{uid}/")
    assert resp.status_code == 200
    body = resp.json()
    missing = [field for field in NEW_DETAIL_FIELDS if field not in body]
    assert missing == [], f"дар detail нест: {missing}"


def test_list_exposes_light_field_set(make_company, auth_client):
    """Рӯйхат сабук мемонад: майдонҳои матни дароз дар он набояд бошанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    client.post(URL, _full_payload(building), format="json")

    row = client.get(URL).json()["results"][0]
    for field in ("internal_code", "finishing_type", "view_type", "is_featured", "final_price"):
        assert field in row, field
    for field in ("sales_note", "price_note", "cadastral_number"):
        assert field not in row, field


# --- 3. навсозии майдонҳои mutable -------------------------------------------
def test_update_mutable_fields(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    resp = client.patch(
        f"{URL}{uid}/",
        {
            "internal_code": "INT-999",
            "bedrooms": 3,
            "finishing_type": "designer",
            "is_featured": False,
            "sales_note": "Нархи нав муҳокима мешавад",
            "expected_version": 1,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["internal_code"] == "INT-999"
    assert body["bedrooms"] == 3
    assert body["finishing_type"] == "designer"
    assert body["is_featured"] is False
    assert body["sales_note"] == "Нархи нав муҳокима мешавад"
    assert body["row_version"] == 2


# --- 4-6. майдонҳои қулфшуда дар PATCH ---------------------------------------
def test_patch_cannot_change_price_fields(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    resp = client.patch(
        f"{URL}{uid}/",
        {
            "base_price": "1.00",
            "price_per_m2": "1.00",
            "discount_type": "fixed",
            "discount_value": "999.00",
            "currency": "USD",
            "expected_version": 1,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert Decimal(body["base_price"]) == Decimal("300000.00")
    assert Decimal(body["price_per_m2"]) == Decimal("2500.00")
    assert body["discount_type"] == "percent"
    assert Decimal(body["discount_value"]) == Decimal("10.00")
    assert body["currency"] == "TJS"


def test_patch_cannot_change_status(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    resp = client.patch(
        f"{URL}{uid}/",
        {"status": "sold", "blocked_reason": "hacked", "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == "draft"
    assert resp.json()["blocked_reason"] == ""


def test_patch_cannot_change_computed_price_fields(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    resp = client.patch(
        f"{URL}{uid}/",
        {
            "discount_amount": "0.00",
            "final_price": "1.00",
            "current_price": "1.00",
            "expected_version": 1,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert Decimal(body["discount_amount"]) == Decimal("30000.00")
    assert Decimal(body["final_price"]) == Decimal("270000.00")
    assert Decimal(body["current_price"]) == Decimal("270000.00")


# --- 7. Decimal ҳамчун сатр ---------------------------------------------------
def test_decimals_are_serialized_as_strings(make_company, auth_client):
    """Пул ва масоҳат ҳеҷ гоҳ float намешаванд — вагарна яклухткунӣ гум мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    detail = client.get(f"{URL}{uid}/").json()
    for field in (
        "total_area",
        "living_area",
        "weighted_area",
        "ceiling_height",
        "price_per_m2",
        "base_price",
        "discount_value",
        "discount_amount",
        "final_price",
        "current_price",
    ):
        assert isinstance(detail[field], str), f"{field} сатр нест: {type(detail[field])}"
    assert detail["base_price"] == "300000.00"
    assert detail["final_price"] == "270000.00"

    row = client.get(URL).json()["results"][0]
    for field in ("total_area", "price_per_m2", "base_price", "final_price", "current_price"):
        assert isinstance(row[field], str), f"{field} дар рӯйхат сатр нест"


# --- 8. филтрҳои нав ----------------------------------------------------------
@pytest.fixture
def filter_fixture(make_company, auth_client):
    """Се объекти гуногун + client-и соҳиб — барои сенарияҳои филтр."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    past = timezone.now() - timedelta(days=1)
    u1 = _orm_unit(
        company,
        building,
        "1",
        internal_code="INT-A",
        cadastral_number="CAD-AAA",
        external_reference="CRM-AAA",
        finishing_type="turnkey",
        view_type="park",
        is_featured=True,
        bedrooms=2,
        rooms=3,
        total_area=Decimal("100.00"),
        final_price=Decimal("200000.00"),
        availability_date="2027-01-01",
        reservation_expires_at=past,
    )
    u2 = _orm_unit(
        company,
        building,
        "2",
        internal_code="INT-B",
        cadastral_number="CAD-BBB",
        external_reference="CRM-BBB",
        finishing_type="rough",
        view_type="street",
        is_featured=False,
        bedrooms=1,
        rooms=2,
        total_area=Decimal("50.00"),
        final_price=Decimal("100000.00"),
        availability_date="2027-06-01",
        reservation_expires_at=timezone.now() + timedelta(days=5),
    )
    u3 = _orm_unit(
        company,
        building,
        "3",
        internal_code="INT-C",
        cadastral_number="CAD-CCC",
        external_reference="CRM-CCC",
        finishing_type="finished",
        view_type="city",
        is_featured=False,
        bedrooms=3,
        rooms=4,
        total_area=Decimal("150.00"),
        final_price=Decimal("300000.00"),
        availability_date="2027-12-01",
    )
    return auth_client(owner, company), u1, u2, u3


@pytest.mark.parametrize(
    "query,expected_index",
    [
        ("finishing_type=turnkey", 0),
        ("finishing_type=rough", 1),
        ("view_type=park", 0),
        ("view_type=city", 2),
        ("is_featured=true", 0),
        ("bedrooms=3", 2),
        ("min_area=90&max_area=140", 0),
        ("min_price=150000&max_price=250000", 0),
        ("reservation_expired=true", 0),
        ("min_area=140", 2),
        ("max_price=120000", 1),
        ("availability_date_before=2027-03-01", 0),
        ("availability_date_after=2027-11-01", 2),
    ],
)
def test_new_filters_select_exactly_one_unit(filter_fixture, query, expected_index):
    client, *units = filter_fixture
    resp = client.get(f"{URL}?{query}")
    assert resp.status_code == 200, resp.json()
    assert _ids(resp) == {str(units[expected_index].id)}, query


def test_reservation_expired_false_keeps_units_without_reservation(filter_fixture):
    """`False` = «мӯҳлаташ нагузашта» ва объекти бе бронь низ ба он дохил аст."""
    client, u1, u2, u3 = filter_fixture
    resp = client.get(f"{URL}?reservation_expired=false")
    assert resp.status_code == 200
    assert _ids(resp) == {str(u2.id), str(u3.id)}


def test_is_featured_false_filter(filter_fixture):
    client, u1, u2, u3 = filter_fixture
    assert _ids(client.get(f"{URL}?is_featured=false")) == {str(u2.id), str(u3.id)}


# --- 9. ҷустуҷӯ ---------------------------------------------------------------
@pytest.mark.parametrize("term", ["INT-A", "CAD-AAA", "CRM-AAA"])
def test_search_covers_new_identifiers(filter_fixture, term):
    client, u1, _u2, _u3 = filter_fixture
    resp = client.get(f"{URL}?search={term}")
    assert resp.status_code == 200, resp.json()
    assert _ids(resp) == {str(u1.id)}


# --- 10. optimistic locking ---------------------------------------------------
def test_stale_version_on_update_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    resp = client.patch(f"{URL}{uid}/", {"label": "нав", "expected_version": 42}, format="json")
    assert resp.status_code == 409
    error = resp.json()["error"]
    assert error["code"] == "stale_version"
    assert error["details"]["expected_version"] == 42
    assert error["details"]["current_version"] == 1
    assert client.get(f"{URL}{uid}/").json()["label"] == "Кунҷӣ"


# --- 11. иерархия ва tenant ---------------------------------------------------
def test_cross_tenant_building_is_rejected(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    foreign = _building(company_b, code="BB")
    client = auth_client(owner_a, company_a)

    resp = client.post(
        URL,
        {"project": str(foreign.project_id), "building": str(foreign.id), "number": "1"},
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "validation_error"


def test_cross_tenant_unit_detail_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    foreign_building = _building(company_b, code="BB")
    foreign_unit = _orm_unit(company_b, foreign_building, "7", internal_code="INT-FOREIGN")
    client = auth_client(owner_a, company_a)

    assert client.get(f"{URL}{foreign_unit.id}/").status_code == 404
    # Шиносаи объекти ширкати дигар набояд аз ҷустуҷӯ низ пайдо шавад.
    assert client.get(f"{URL}?search=INT-FOREIGN").json()["count"] == 0


def test_floor_from_another_building_is_rejected(make_company, auth_client):
    """Иерархияи ноҳамоҳанг дар доираи як ширкат — хатои домен, на 500."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    building_a = Building.objects.create(company=company, project=project, name="A", code="BA")
    building_b = Building.objects.create(company=company, project=project, name="B", code="BB")
    foreign_floor = Floor.objects.create(company=company, building=building_b, number=3)
    client = auth_client(owner, company)

    resp = client.post(
        URL,
        {
            "project": str(project.id),
            "building": str(building_a.id),
            "floor": str(foreign_floor.id),
            "number": "1",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "hierarchy_mismatch"
    assert resp.json()["error"]["details"]["field"] == "floor"


# --- 12. validation -----------------------------------------------------------
@pytest.mark.parametrize(
    "overrides,field",
    [
        ({"total_area": "-1.00"}, "total_area"),
        ({"living_area": "-1.00"}, "living_area"),
        ({"weighted_area": "-1.00"}, "weighted_area"),
        ({"total_area": "50.00", "living_area": "60.00", "kitchen_area": "0.00"}, "living_area"),
        ({"total_area": "50.00", "living_area": "0.00", "kitchen_area": "60.00"}, "kitchen_area"),
        ({"rooms": 2, "bedrooms": 3}, "bedrooms"),
    ],
)
def test_create_validation_errors(make_company, auth_client, overrides, field):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)

    resp = client.post(URL, _full_payload(building, **overrides), format="json")
    assert resp.status_code == 400, resp.json()
    error = resp.json()["error"]
    assert error["code"] == "validation_error"
    assert field in str(error["details"])


def test_living_plus_kitchen_cannot_exceed_total(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)

    resp = client.post(
        URL,
        _full_payload(building, total_area="80.00", living_area="50.00", kitchen_area="40.00"),
        format="json",
    )
    assert resp.status_code == 400
    assert "living_area" in str(resp.json()["error"]["details"])


def test_reservation_expires_at_must_be_in_the_future(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)

    past = (timezone.now() - timedelta(days=1)).isoformat()
    resp = client.post(URL, _full_payload(building, reservation_expires_at=past), format="json")
    assert resp.status_code == 400
    assert "reservation_expires_at" in str(resp.json()["error"]["details"])


def test_duplicate_internal_code_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    assert client.post(URL, _full_payload(building), format="json").status_code == 201

    resp = client.post(
        URL,
        _full_payload(building, number="102", code="U-102", cadastral_number="CAD-102"),
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    error = resp.json()["error"]
    assert error["code"] == "duplicate_unit"
    assert error["details"]["field"] == "internal_code"


def test_duplicate_cadastral_number_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    assert client.post(URL, _full_payload(building), format="json").status_code == 201

    resp = client.post(
        URL,
        _full_payload(building, number="103", code="U-103", internal_code="INT-103"),
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["details"]["field"] == "cadastral_number"


def test_blank_identifiers_do_not_collide(make_company, auth_client):
    """Қимати холӣ маҳдудият эҷод намекунад — вагарна объекти дуюм намесохт."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    base = {
        "project": str(building.project_id),
        "building": str(building.id),
        "internal_code": "",
        "cadastral_number": "",
    }
    assert client.post(URL, {**base, "number": "1"}, format="json").status_code == 201
    assert client.post(URL, {**base, "number": "2"}, format="json").status_code == 201


# --- 13. action-и нарх --------------------------------------------------------
def test_change_price_percent_discount(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    resp = client.post(
        f"{URL}{uid}/change-price/",
        {
            "base_price": "400000.00",
            "discount_type": "percent",
            "discount_value": "25.00",
            "reason": "аксия",
            "expected_version": 1,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert Decimal(body["discount_amount"]) == Decimal("100000.00")
    assert Decimal(body["final_price"]) == Decimal("300000.00")
    assert Decimal(body["current_price"]) == Decimal("300000.00")


def test_change_price_fixed_discount(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    resp = client.post(
        f"{URL}{uid}/change-price/",
        {
            "base_price": "400000.00",
            "discount_type": "fixed",
            "discount_value": "15000.00",
            "expected_version": 1,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["discount_type"] == "fixed"
    assert Decimal(body["discount_amount"]) == Decimal("15000.00")
    assert Decimal(body["final_price"]) == Decimal("385000.00")
    # Майдони таърихии фоизӣ бо тахфифи собит бояд сифр шавад.
    assert Decimal(body["discount_percent"]) == Decimal("0.00")


def test_change_price_weighted_area_recomputes_base_price(make_company, auth_client):
    """base_price дода нашуд — server онро аз price_per_m2 * масоҳат мегирад."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    unit = _orm_unit(
        company,
        building,
        "55",
        total_area=Decimal("120.00"),
        weighted_area=Decimal("100.00"),
        base_price=Decimal("1.00"),
        current_price=Decimal("1.00"),
        final_price=Decimal("1.00"),
    )

    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {
            "price_per_m2": "1000.00",
            "pricing_area_type": "weighted",
            "expected_version": unit.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["pricing_area_type"] == "weighted"
    assert Decimal(body["base_price"]) == Decimal("100000.00")
    assert Decimal(body["final_price"]) == Decimal("100000.00")


def test_change_price_total_area_is_the_default(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    unit = _orm_unit(
        company,
        building,
        "56",
        total_area=Decimal("120.00"),
        weighted_area=Decimal("100.00"),
    )

    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {"price_per_m2": "1000.00", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert Decimal(resp.json()["base_price"]) == Decimal("120000.00")


# --- 14. таърихи нарх ---------------------------------------------------------
def test_price_history_records_full_old_new_pairs(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    changed = client.post(
        f"{URL}{uid}/change-price/",
        {
            "base_price": "400000.00",
            "price_per_m2": "3000.00",
            "discount_type": "fixed",
            "discount_value": "20000.00",
            "reason": "коррексия",
            "expected_version": 1,
        },
        format="json",
    )
    assert changed.status_code == 200, changed.json()

    rows = client.get(f"{URL}{uid}/price-history/").json()["results"]
    assert len(rows) == 1
    row = rows[0]
    for field in (
        "old_price_per_m2",
        "new_price_per_m2",
        "old_base_price",
        "new_base_price",
        "old_discount_type",
        "new_discount_type",
        "old_discount_value",
        "new_discount_value",
        "old_discount_amount",
        "new_discount_amount",
        "old_final_price",
        "new_final_price",
        "old_current_price",
        "new_current_price",
        "source",
        "metadata",
        "actor_role",
        "version_before",
        "version_after",
    ):
        assert field in row, field

    assert Decimal(row["old_price_per_m2"]) == Decimal("2500.00")
    assert Decimal(row["new_price_per_m2"]) == Decimal("3000.00")
    assert Decimal(row["old_base_price"]) == Decimal("300000.00")
    assert Decimal(row["new_base_price"]) == Decimal("400000.00")
    assert row["old_discount_type"] == "percent"
    assert row["new_discount_type"] == "fixed"
    assert Decimal(row["old_discount_value"]) == Decimal("10.00")
    assert Decimal(row["new_discount_value"]) == Decimal("20000.00")
    assert Decimal(row["old_discount_amount"]) == Decimal("30000.00")
    assert Decimal(row["new_discount_amount"]) == Decimal("20000.00")
    assert Decimal(row["old_final_price"]) == Decimal("270000.00")
    assert Decimal(row["new_final_price"]) == Decimal("380000.00")
    assert Decimal(row["old_current_price"]) == Decimal("270000.00")
    assert Decimal(row["new_current_price"]) == Decimal("380000.00")
    assert row["reason"] == "коррексия"
    assert row["version_before"] == 1
    assert row["version_after"] == 2


def test_status_history_records_full_audit_context(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    unit = _orm_unit(company, building, "77", status=Unit.Status.AVAILABLE)

    resp = client.post(
        f"{URL}{unit.id}/change-status/",
        {"to_status": "reserved", "reason": "бронь", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()

    row = client.get(f"{URL}{unit.id}/status-history/").json()["results"][0]
    for field in ("source", "metadata", "actor_role", "version_before", "version_after"):
        assert field in row, field
    assert row["source"] == "manual"
    assert row["version_before"] == 1
    assert row["version_after"] == 2


# --- 15. қулфи нарх бо иҷозати алоҳида ----------------------------------------
def test_price_lock_requires_lock_price_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    unit = _orm_unit(company, building, "80", base_price=Decimal("100000.00"))
    user = make_user("pricer@example.com")
    _member_with(company, user, ["unit.view", "unit.change_price"], code="pricer")
    _assign_to_project(company, user, building.project)
    client = auth_client(user, company)

    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {
            "base_price": "120000.00",
            "price_locked_until": _future(7).isoformat(),
            "expected_version": unit.row_version,
        },
        format="json",
    )
    assert resp.status_code == 403, resp.json()
    assert resp.json()["error"]["details"]["required_permission"] == "unit.lock_price"
    unit.refresh_from_db()
    assert unit.price_locked_until is None
    assert unit.base_price == Decimal("100000.00")


def test_price_lock_is_accepted_with_lock_price_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    unit = _orm_unit(company, building, "81", base_price=Decimal("100000.00"))
    user = make_user("locker@example.com")
    _member_with(
        company,
        user,
        ["unit.view", "unit.change_price", "unit.lock_price"],
        code="locker",
    )
    _assign_to_project(company, user, building.project)
    client = auth_client(user, company)

    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {
            "base_price": "120000.00",
            "price_locked_until": _future(7).isoformat(),
            "expected_version": unit.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    unit.refresh_from_db()
    assert unit.price_locked_until is not None
    assert unit.base_price == Decimal("120000.00")


def test_change_price_without_permission_is_forbidden(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    unit = _orm_unit(company, building, "82")
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "employee")
    client = auth_client(viewer, company)

    resp = client.post(
        f"{URL}{unit.id}/change-price/",
        {"base_price": "1.00", "expected_version": unit.row_version},
        format="json",
    )
    assert resp.status_code == 403


# --- N+1 -----------------------------------------------------------------------
def test_unit_list_has_no_n_plus_one(make_company, auth_client):
    """Рӯйкати объектҳо набояд ба ҳар сатр як query занад."""
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    Unit.objects.bulk_create(
        [
            Unit(
                company=company,
                project=building.project,
                building=building,
                number=str(i),
                status=Unit.Status.AVAILABLE,
                internal_code=f"INT-{i}",
                total_area=Decimal("50.00"),
                base_price=Decimal("100000.00"),
                final_price=Decimal("100000.00"),
                current_price=Decimal("100000.00"),
            )
            for i in range(60)
        ]
    )
    client = auth_client(owner, company)

    with CaptureQueriesContext(connection) as ctx:
        resp = client.get(URL)
    assert resp.status_code == 200
    assert resp.json()["count"] == 60
    assert len(resp.json()["results"]) == 25
    # Auth/tenant/иҷозат + count + ЯК query-и объектҳо. Query-и ба ҳар сатр
    # ин рақамро ба даҳҳо мебаровард.
    assert len(ctx.captured_queries) < 20, f"N+1 эҳтимолӣ: {len(ctx.captured_queries)} query"


def test_unit_detail_has_no_n_plus_one(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    building = _building(company)
    client = auth_client(owner, company)
    uid = client.post(URL, _full_payload(building), format="json").json()["id"]

    with CaptureQueriesContext(connection) as ctx:
        resp = client.get(f"{URL}{uid}/")
    assert resp.status_code == 200
    assert len(ctx.captured_queries) < 15, f"N+1 эҳтимолӣ: {len(ctx.captured_queries)} query"
