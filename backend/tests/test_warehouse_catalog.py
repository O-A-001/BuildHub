"""Phase 6.3 — феҳристи мавод: воҳидҳо, табдилҳо, категорияҳо, мавод, штрих-код.

*** ЧАРО ИН МОДУЛ URLCONF-И ХУДРО ДОРАД ***

Мавҷи W1 аввалин аст: `apps/warehouse/urls.py` реестри оркестратор аст ва
ҳангоми навишти ин тестҳо ҳанӯз холист. Сатрҳои `router.register` дар поён
МАҲЗ ҳамон сатрҳоеанд, ки ба оркестратор барои сабт баргардонда мешаванд —
пас аз сабт tестҳо бе тағйир бо ROOT_URLCONF-и воқеӣ низ мегузаранд (префикси
`api/v1/warehouse/` ин ҷо айнан такрор шудааст). Ҳар фарқи байни ин рӯйхат
ва реестри воқеӣ бархӯрди номпӯшидаи Phase 5-ро такрор мекард, бинобар ин
рӯйхат якҷоя нигоҳ дошта мешавад.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.warehouse import services_units
from apps.warehouse.models_catalog import (
    Material,
    MaterialBarcode,
    MaterialCategory,
    UnitConversion,
    UnitOfMeasure,
)

# *** ЧАРО ИН ҶО URLconf-и «шахсӣ» НЕСТ (дарси Phase 4.5/5) ***
# Router-ҳо дар apps/warehouse/urls.py-и воқеӣ сабт шудаанд; тестҳо маҳз
# ROOT_URLCONF-ро мезананд, то вайроншавии wiring ҳамин ҷо сурх шавад.
pytestmark = [pytest.mark.django_db]

UNITS_URL = "/api/v1/warehouse/units/"
CONVERSIONS_URL = "/api/v1/warehouse/unit-conversions/"
CATEGORIES_URL = "/api/v1/warehouse/material-categories/"
MATERIALS_URL = "/api/v1/warehouse/materials/"
BARCODES_URL = "/api/v1/warehouse/material-barcodes/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _error_code(resp) -> str:
    return resp.json()["error"]["code"]


def _results(resp) -> list[dict]:
    body = resp.json()
    return body["results"] if isinstance(body, dict) and "results" in body else body


def _member(company, user, role: str):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _uom(company, code: str, category: str = "mass", **extra) -> UnitOfMeasure:
    return UnitOfMeasure.objects.create(
        company=company, code=code, name=extra.pop("name", code), category=category, **extra
    )


def _material(company, sku: str, base_unit: UnitOfMeasure, **extra) -> Material:
    return Material.objects.create(
        company=company,
        sku=sku,
        name=extra.pop("name", f"Маводи {sku}"),
        base_unit=base_unit,
        **extra,
    )


@pytest.fixture
def tenant_a(make_company):
    company, owner, _membership = make_company("Anbor Alpha", slug="anbor-alpha")
    return company, owner


@pytest.fixture
def tenant_b(make_company):
    company, owner, _membership = make_company("Anbor Beta", slug="anbor-beta")
    return company, owner


@pytest.fixture
def client_a(tenant_a, auth_client):
    company, owner = tenant_a
    return auth_client(owner, company)


@pytest.fixture
def client_b(tenant_b, auth_client):
    company, owner = tenant_b
    return auth_client(owner, company)


# --- UnitOfMeasure -----------------------------------------------------------
def test_uom_create_and_list(client_a):
    resp = client_a.post(
        UNITS_URL, {"code": "kg", "name": "Килограмм", "category": "mass"}, format="json"
    )
    assert resp.status_code == 201, resp.content
    body = resp.json()
    assert body["code"] == "kg"
    assert body["row_version"] == 1

    listing = client_a.get(UNITS_URL)
    assert listing.status_code == 200
    assert [row["code"] for row in _results(listing)] == ["kg"]


def test_uom_cross_tenant_isolation(client_a, client_b, tenant_a):
    company_a, _ = tenant_a
    unit = _uom(company_a, "kg")

    listing = client_b.get(UNITS_URL)
    assert listing.status_code == 200
    assert _results(listing) == []

    detail = client_b.get(f"{UNITS_URL}{unit.pk}/")
    assert detail.status_code == 404


def test_uom_duplicate_code_conflict(client_a, client_b):
    first = client_a.post(UNITS_URL, {"code": "ton", "name": "Тонна"}, format="json")
    assert first.status_code == 201
    dup = client_a.post(UNITS_URL, {"code": "ton", "name": "Тоннаи дигар"}, format="json")
    assert dup.status_code == 409
    assert _error_code(dup) == "conflict"

    # Ҳамон код дар ширкати дигар озод аст — ягонагӣ tenant-scoped аст.
    other = client_b.post(UNITS_URL, {"code": "ton", "name": "Тонна"}, format="json")
    assert other.status_code == 201


def test_uom_update_requires_expected_version(client_a, tenant_a):
    company_a, _ = tenant_a
    unit = _uom(company_a, "m", category="length")

    missing = client_a.patch(f"{UNITS_URL}{unit.pk}/", {"name": "Метр"}, format="json")
    assert missing.status_code == 400
    assert _error_code(missing) == "expected_version_required"

    ok = client_a.patch(
        f"{UNITS_URL}{unit.pk}/", {"name": "Метр", "expected_version": 1}, format="json"
    )
    assert ok.status_code == 200, ok.content
    assert ok.json()["row_version"] == 2

    stale = client_a.patch(
        f"{UNITS_URL}{unit.pk}/", {"name": "Кӯҳна", "expected_version": 1}, format="json"
    )
    assert stale.status_code == 409
    assert _error_code(stale) == "stale_version"


# --- UnitConversion + convert ------------------------------------------------
def test_conversion_create_and_convert_both_directions(client_a, tenant_a):
    company_a, _ = tenant_a
    ton = _uom(company_a, "ton")
    kg = _uom(company_a, "kg")

    resp = client_a.post(
        CONVERSIONS_URL,
        {"from_unit": str(ton.pk), "to_unit": str(kg.pk), "factor": "1000"},
        format="json",
    )
    assert resp.status_code == 201, resp.content

    # Мустақим: зарб.
    assert services_units.convert(Decimal("2.5"), ton, kg) == Decimal("2500.000")
    # Баръакс тавассути ҲАМОН сатр: тақсим.
    assert services_units.convert(Decimal("500"), kg, ton) == Decimal("0.500")


def test_convert_same_unit_returns_value(tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg")
    quantity = Decimal("7.1234")
    assert services_units.convert(quantity, kg, kg) == quantity


def test_convert_category_mismatch_raises(tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg", category="mass")
    metre = _uom(company_a, "m", category="length")
    with pytest.raises(err.UnitConversionInvalid):
        services_units.convert(Decimal("1"), kg, metre)


def test_convert_without_pair_raises(tenant_a):
    company_a, _ = tenant_a
    piece = _uom(company_a, "piece", category="count")
    box = _uom(company_a, "box", category="count")
    with pytest.raises(err.UnitConversionInvalid):
        services_units.convert(Decimal("1"), piece, box)


def test_convert_quantizes_to_three_places_half_up(tenant_a):
    company_a, _ = tenant_a
    box = _uom(company_a, "box", category="count")
    piece = _uom(company_a, "piece", category="count")
    UnitConversion.objects.create(
        company=company_a, from_unit=box, to_unit=piece, factor=Decimal("3")
    )
    # Баръакс: 1 piece = 1/3 box = 0.333333... -> 0.333.
    assert services_units.convert(Decimal("1"), piece, box) == Decimal("0.333")
    # Мустақим бо нисфи миллӣ: 0.00025 box * 3 = 0.00075 -> ROUND_HALF_UP -> 0.001.
    assert services_units.convert(Decimal("0.00025"), box, piece) == Decimal("0.001")


def test_conversion_api_category_mismatch_rejected(client_a, tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg", category="mass")
    metre = _uom(company_a, "m", category="length")
    resp = client_a.post(
        CONVERSIONS_URL,
        {"from_unit": str(kg.pk), "to_unit": str(metre.pk), "factor": "10"},
        format="json",
    )
    assert resp.status_code == 422
    assert _error_code(resp) == "unit_conversion_invalid"


def test_conversion_self_pair_rejected(client_a, tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg")
    resp = client_a.post(
        CONVERSIONS_URL,
        {"from_unit": str(kg.pk), "to_unit": str(kg.pk), "factor": "1"},
        format="json",
    )
    assert resp.status_code == 422
    assert _error_code(resp) == "unit_conversion_invalid"


def test_conversion_duplicate_pair_conflict(client_a, tenant_a):
    company_a, _ = tenant_a
    ton = _uom(company_a, "ton")
    kg = _uom(company_a, "kg")
    UnitConversion.objects.create(
        company=company_a, from_unit=ton, to_unit=kg, factor=Decimal("1000")
    )
    dup = client_a.post(
        CONVERSIONS_URL,
        {"from_unit": str(ton.pk), "to_unit": str(kg.pk), "factor": "1000"},
        format="json",
    )
    assert dup.status_code == 409
    assert _error_code(dup) == "conflict"


def test_conversion_reverse_must_be_reciprocal(client_a, tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg")
    ton = _uom(company_a, "ton")
    UnitConversion.objects.create(
        company=company_a, from_unit=kg, to_unit=ton, factor=Decimal("0.001")
    )

    wrong = client_a.post(
        CONVERSIONS_URL,
        {"from_unit": str(ton.pk), "to_unit": str(kg.pk), "factor": "900"},
        format="json",
    )
    assert wrong.status_code == 422
    assert _error_code(wrong) == "unit_conversion_invalid"

    reciprocal = client_a.post(
        CONVERSIONS_URL,
        {"from_unit": str(ton.pk), "to_unit": str(kg.pk), "factor": "1000"},
        format="json",
    )
    assert reciprocal.status_code == 201, reciprocal.content


def test_conversion_cross_tenant_unit_hidden(client_a, tenant_b):
    company_b, _ = tenant_b
    foreign_kg = _uom(company_b, "kg")
    foreign_ton = _uom(company_b, "ton")
    resp = client_a.post(
        CONVERSIONS_URL,
        {"from_unit": str(foreign_ton.pk), "to_unit": str(foreign_kg.pk), "factor": "1000"},
        format="json",
    )
    # Истиноди бегона ҳамон ҷавоби «нодуруст»-ро мегирад — бе ифшои мавҷудият.
    assert resp.status_code == 400
    assert _error_code(resp) == "validation_error"


# --- MaterialCategory --------------------------------------------------------
def test_category_depth_limited_to_four(client_a):
    parent_id = None
    for level in range(1, 5):
        resp = client_a.post(
            CATEGORIES_URL,
            {"code": f"C{level}", "name": f"Сатҳи {level}", "parent": parent_id},
            format="json",
        )
        assert resp.status_code == 201, resp.content
        assert resp.json()["depth"] == level
        parent_id = resp.json()["id"]

    too_deep = client_a.post(
        CATEGORIES_URL,
        {"code": "C5", "name": "Сатҳи 5", "parent": parent_id},
        format="json",
    )
    assert too_deep.status_code == 400
    assert _error_code(too_deep) == "validation_error"


def test_category_cycle_rejected(client_a, tenant_a):
    company_a, _ = tenant_a
    root = MaterialCategory.objects.create(company=company_a, code="ROOT", name="Реша")
    child = MaterialCategory.objects.create(
        company=company_a, code="CHILD", name="Фарзанд", parent=root
    )

    resp = client_a.patch(
        f"{CATEGORIES_URL}{root.pk}/",
        {"parent": str(child.pk), "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 400
    assert _error_code(resp) == "validation_error"


def test_category_duplicate_code_conflict(client_a, tenant_a):
    company_a, _ = tenant_a
    MaterialCategory.objects.create(company=company_a, code="CEM", name="Семент")
    dup = client_a.post(CATEGORIES_URL, {"code": "CEM", "name": "Такрор"}, format="json")
    assert dup.status_code == 409
    assert _error_code(dup) == "conflict"


# --- Material ----------------------------------------------------------------
def test_material_create_search_and_filter(client_a, tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg")
    category = MaterialCategory.objects.create(company=company_a, code="CEM", name="Семент")

    created = client_a.post(
        MATERIALS_URL,
        {
            "sku": "CEM-M400",
            "name": "Семент М400",
            "base_unit": str(kg.pk),
            "category": str(category.pk),
            "material_type": "cement",
            "brand": "Душанбе-Семент",
            "status": "active",
        },
        format="json",
    )
    assert created.status_code == 201, created.content
    _material(company_a, "ARM-12", kg, material_type="steel", status="draft")

    search = client_a.get(MATERIALS_URL, {"search": "CEM"})
    assert [row["sku"] for row in _results(search)] == ["CEM-M400"]

    by_type = client_a.get(MATERIALS_URL, {"material_type": "steel"})
    assert [row["sku"] for row in _results(by_type)] == ["ARM-12"]

    by_status = client_a.get(MATERIALS_URL, {"status": "active"})
    assert [row["sku"] for row in _results(by_status)] == ["CEM-M400"]

    by_category = client_a.get(MATERIALS_URL, {"category": str(category.pk)})
    assert [row["sku"] for row in _results(by_category)] == ["CEM-M400"]


def test_material_cross_tenant_404(client_b, tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg")
    material = _material(company_a, "CEM-1", kg)
    resp = client_b.get(f"{MATERIALS_URL}{material.pk}/")
    assert resp.status_code == 404


def test_material_sku_duplicate_conflict(client_a, client_b, tenant_a, tenant_b):
    company_a, _ = tenant_a
    company_b, _ = tenant_b
    kg_a = _uom(company_a, "kg")
    kg_b = _uom(company_b, "kg")
    _material(company_a, "CEM-M400", kg_a)

    dup = client_a.post(
        MATERIALS_URL,
        {"sku": "CEM-M400", "name": "Такрор", "base_unit": str(kg_a.pk)},
        format="json",
    )
    assert dup.status_code == 409
    assert _error_code(dup) == "conflict"

    other = client_b.post(
        MATERIALS_URL,
        {"sku": "CEM-M400", "name": "Дигар ширкат", "base_unit": str(kg_b.pk)},
        format="json",
    )
    assert other.status_code == 201


def test_material_specifications_structure_validated(client_a, tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg")

    nested = client_a.post(
        MATERIALS_URL,
        {
            "sku": "SPEC-1",
            "name": "Нодуруст",
            "base_unit": str(kg.pk),
            "specifications": {"grade": {"nested": "object"}},
        },
        format="json",
    )
    assert nested.status_code == 400
    assert _error_code(nested) == "validation_error"

    not_dict = client_a.post(
        MATERIALS_URL,
        {
            "sku": "SPEC-2",
            "name": "Нодуруст",
            "base_unit": str(kg.pk),
            "specifications": ["рӯйхат"],
        },
        format="json",
    )
    assert not_dict.status_code == 400

    valid = client_a.post(
        MATERIALS_URL,
        {
            "sku": "SPEC-3",
            "name": "Дуруст",
            "base_unit": str(kg.pk),
            "specifications": {"grade": "M400", "strength_mpa": 39.2, "sizes": [25, 50]},
        },
        format="json",
    )
    assert valid.status_code == 201, valid.content
    assert valid.json()["specifications"]["grade"] == "M400"


def test_material_archived_status_not_settable_via_patch(client_a, tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg")
    material = _material(company_a, "CEM-1", kg)
    resp = client_a.patch(
        f"{MATERIALS_URL}{material.pk}/",
        {"status": "archived", "expected_version": 1},
        format="json",
    )
    assert resp.status_code == 400
    assert _error_code(resp) == "validation_error"


def test_material_archive_with_expected_version(client_a, tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg")
    material = _material(company_a, "CEM-1", kg, status="active")
    url = f"{MATERIALS_URL}{material.pk}/archive/"

    missing = client_a.post(url, {}, format="json")
    assert missing.status_code == 400
    assert _error_code(missing) == "expected_version_required"

    stale = client_a.post(url, {"expected_version": 5}, format="json")
    assert stale.status_code == 409
    assert _error_code(stale) == "stale_version"

    ok = client_a.post(url, {"expected_version": 1}, format="json")
    assert ok.status_code == 200, ok.content
    body = ok.json()
    assert body["status"] == "archived"
    assert body["archived_at"] is not None
    assert body["row_version"] == 2

    material.refresh_from_db()
    assert material.status == Material.Status.ARCHIVED

    # Такрор бо version-и нав — idempotent: ҳолати ҷорӣ бармегардад.
    again = client_a.post(url, {"expected_version": 2}, format="json")
    assert again.status_code == 200
    assert again.json()["status"] == "archived"
    assert again.json()["row_version"] == 2


# --- MaterialBarcode ---------------------------------------------------------
def test_barcode_duplicate_and_material_filter(client_a, tenant_a):
    company_a, _ = tenant_a
    kg = _uom(company_a, "kg")
    cement = _material(company_a, "CEM-1", kg)
    steel = _material(company_a, "ARM-12", kg)

    first = client_a.post(
        BARCODES_URL,
        {"material": str(cement.pk), "value": "4870001234567", "barcode_type": "ean13"},
        format="json",
    )
    assert first.status_code == 201, first.content
    client_a.post(
        BARCODES_URL,
        {"material": str(cement.pk), "value": "QR-CEM-1", "barcode_type": "qr"},
        format="json",
    )
    client_a.post(
        BARCODES_URL,
        {"material": str(steel.pk), "value": "4870007654321", "barcode_type": "ean13"},
        format="json",
    )

    dup = client_a.post(
        BARCODES_URL,
        {"material": str(steel.pk), "value": "4870001234567", "barcode_type": "manual"},
        format="json",
    )
    assert dup.status_code == 409
    assert _error_code(dup) == "conflict"

    filtered = client_a.get(BARCODES_URL, {"material": str(cement.pk)})
    values = sorted(row["value"] for row in _results(filtered))
    assert values == ["4870001234567", "QR-CEM-1"]


def test_barcode_cross_tenant_material_hidden(client_a, tenant_b):
    company_b, _ = tenant_b
    kg_b = _uom(company_b, "kg")
    foreign = _material(company_b, "CEM-B", kg_b)
    resp = client_a.post(
        BARCODES_URL,
        {"material": str(foreign.pk), "value": "4870009999999"},
        format="json",
    )
    assert resp.status_code == 400
    assert _error_code(resp) == "validation_error"
    assert MaterialBarcode.objects.count() == 0


# --- иҷозатҳо ----------------------------------------------------------------
def test_permissions_view_vs_manage(tenant_a, make_user, auth_client):
    company_a, _ = tenant_a

    viewer = make_user()
    _member(company_a, viewer, "engineer")  # warehouse.view дорад, manage не
    viewer_client = auth_client(viewer, company_a)

    listing = viewer_client.get(MATERIALS_URL)
    assert listing.status_code == 200

    kg = _uom(company_a, "kg")
    denied = viewer_client.post(
        MATERIALS_URL,
        {"sku": "X-1", "name": "Мавод", "base_unit": str(kg.pk)},
        format="json",
    )
    assert denied.status_code == 403
    assert _error_code(denied) == "permission_denied"

    stranger = make_user()
    _member(company_a, stranger, "employee")  # ҳеҷ иҷозати warehouse надорад
    stranger_client = auth_client(stranger, company_a)
    blocked = stranger_client.get(MATERIALS_URL)
    assert blocked.status_code == 403
