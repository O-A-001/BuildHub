"""Доираи ЛОИҲА дар модули АНБОР — қабати дуюм пас аз ҷудокунии tenant.

*** КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ФАЙЛ МЕБАНДАД ***

То ин тағйир ҳамаи viewset-ҳои анбор танҳо ``TenantScopedViewSetMixin``
доштанд. Дар стеки зиндаи QA мудири лоиҳае, ки ба ЯК лоиҳа таъин шуда буд,
дар ``/warehouse/warehouses/`` ва ``/warehouse/movements/`` ҲАМОН сатрҳоро
мегирифт, ки соҳиб — аз ҷумла анбор ва ledger-и лоиҳаи бегона.

*** ЧАРО ДУ РОҲИ ГУНОГУНИ МАЙДОН ***

Дар анбор лоиҳа ду хел ҳисоб мешавад:

* ``Warehouse.project`` — анбор ба лоиҳа баста аст, ва ҳама чизе, ки дар
  он мехобад (баланс, ҳаракат, барӯйхатгирӣ, GRN), доираро аз ҳамон ҷо
  мегирад (``warehouse__project_id``, ``receipt__warehouse__project_id``);
* ҳуҷҷате, ки лоиҳаи ХУДРО дорад (``MaterialIssue``, ``MaterialConsumption``,
  ``StockReservation``, ``MaterialWaste``) — майдони мустақим.

Анбори БЕ лоиҳа МАРКАЗӢ аст ва ба ҳама дида мешавад
(``project_scope_nullable``): вагарна модули анбор барои ҳар касе ғайр аз
соҳиб холӣ мешуд, зеро аксари ширкатҳо як анбори марказӣ доранд.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project
from apps.warehouse.models_catalog import Material, MaterialCategory, UnitOfMeasure
from apps.warehouse.models_issues import (
    MaterialConsumption,
    MaterialConsumptionLine,
    MaterialIssue,
    MaterialIssueLine,
    MaterialReturn,
    MaterialWaste,
)
from apps.warehouse.models_receiving import (
    GoodsReceipt,
    ReceivingInspection,
    SupplierReturn,
)
from apps.warehouse.models_stock import (
    StockCount,
    StockItem,
    StockMovement,
    StockReservation,
    Warehouse,
    WarehouseLocation,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

WAREHOUSES_URL = "/api/v1/warehouse/warehouses/"
LOCATIONS_URL = "/api/v1/warehouse/locations/"
STOCK_ITEMS_URL = "/api/v1/warehouse/stock-items/"
MOVEMENTS_URL = "/api/v1/warehouse/movements/"
COUNTS_URL = "/api/v1/warehouse/stock-counts/"
RESERVATIONS_URL = "/api/v1/warehouse/reservations/"
RECEIPTS_URL = "/api/v1/warehouse/goods-receipts/"
ISSUES_URL = "/api/v1/warehouse/material-issues/"
WASTES_URL = "/api/v1/warehouse/material-wastes/"
CONSUMPTIONS_URL = "/api/v1/warehouse/material-consumptions/"
MATERIAL_RETURNS_URL = "/api/v1/warehouse/material-returns/"
INSPECTIONS_URL = "/api/v1/warehouse/receiving-inspections/"
SUPPLIER_RETURNS_URL = "/api/v1/warehouse/supplier-returns/"
TRANSFERS_URL = "/api/v1/warehouse/transfers/"
CONSUMPTION_ANALYTICS_URL = "/api/v1/warehouse/analytics/consumption/"
MATERIALS_URL = "/api/v1/warehouse/materials/"
UNITS_URL = "/api/v1/warehouse/units/"
CATEGORIES_URL = "/api/v1/warehouse/material-categories/"
STOCK_ANALYTICS_URL = "/api/v1/warehouse/analytics/stock/"
MOVEMENT_ANALYTICS_URL = "/api/v1/warehouse/analytics/movements/"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:05d}"


# --- ёридиҳандаҳо -------------------------------------------------------------
def _member(company, user, role):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _narrow_member(company, user):
    """Узвияти ПУРҲУҚУҚ, вале БЕ кодҳои умумиширкатии лоиҳа.

    *** ЧАРО ШАБЛОНИ ТАЙЁР ИН ҶО КОР НАМЕКУНАД ***

    Пас аз commit-и ``fix(permissions): the roles that work company-wide were
    never given the code`` шаблонҳои ``warehouse_manager``/``hr_manager``/
    ``document_controller``/``sales_*`` коди ``project.view_all``-ро гирифтанд,
    яъне онҳо аз рӯи таъриф УМУМИШИРКАТианд ва доираро умуман намегиранд.
    Бо чунин актёр ҳар тести доира ҳамеша сабз мешуд ва ҲЕҶ ЧИЗРО исбот
    намекард.

    Аз ин рӯ актёри тестҳои НАВИШТи доира нақши ФАРМОИШИИ ширкат мегирад:
    ҳамаи кодҳо ба ҷуз ``COMPANY_WIDE_PROJECT_CODES``. Ин ҳамон ҳолати
    корбари стеки зиндаи QA аст, ки камбудиро ошкор кард.
    """
    from apps.permissions.constants import ALL_CODES
    from apps.permissions.models import Permission, Role, RolePermission
    from apps.permissions.services.authz import COMPANY_WIDE_PROJECT_CODES

    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(
        company=company,
        code=f"narrow_{_tag()}",
        name="Narrow role",
        is_system=False,
        is_active=True,
    )
    codes = [code for code in ALL_CODES if code not in set(COMPANY_WIDE_PROJECT_CODES)]
    RolePermission.objects.bulk_create(
        [
            RolePermission(role=role, permission=permission)
            for permission in Permission.objects.filter(code__in=codes)
        ]
    )
    assign_role(membership, role.code)
    create_default_scope(membership, "company")
    return membership


def _assign(company, user, project, role="project_manager"):
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _project(company, name) -> Project:
    return Project.objects.create(
        company=company, name=name, code=f"PW{_tag()}", status=Project.Status.ACTIVE
    )


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Се анбор: лоиҳаи A, лоиҳаи B ва МАРКАЗӢ (бе лоиҳа).

    Дар ҳар анбор як баланс, як ҳаракати постшуда, як барӯйхатгирӣ, як GRN
    ва як ҷойгир. Ҳуҷҷатҳои дорои майдони худи лоиҳа (додан, банд, партов)
    алоҳида сохта мешаванд — то фарқи ду роҳи майдон дида шавад.
    """
    company, owner, _ = make_company("Анбор ҶДММ", slug=f"wh-{_tag()}")
    project_a = _project(company, "Лоиҳаи A")
    project_b = _project(company, "Лоиҳаи B")

    unit = UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="Килограмм")
    category = MaterialCategory.objects.create(company=company, code=f"C{_tag()}", name="Мавод")
    material = Material.objects.create(
        company=company,
        sku=f"M-{_tag()}",
        name="Семент",
        base_unit=unit,
        category=category,
    )

    supplier = Supplier.objects.create(company=company, legal_name=f"Таъминкунанда {_tag()}")

    warehouses: dict[str, Warehouse] = {}
    receipts: dict[str, GoodsReceipt] = {}
    for key, project in (("a", project_a), ("b", project_b), ("shared", None)):
        warehouse = Warehouse.objects.create(
            company=company,
            code=f"WH{_tag()}",
            name=f"Анбор {key}",
            project=project,
            warehouse_type=(
                Warehouse.WarehouseType.CENTRAL
                if project is None
                else Warehouse.WarehouseType.PROJECT
            ),
        )
        warehouses[key] = warehouse
        WarehouseLocation.objects.create(company=company, warehouse=warehouse, code=f"L{_tag()}")
        StockItem.objects.create(
            company=company,
            warehouse=warehouse,
            material=material,
            quantity_on_hand=Decimal({"a": "10.000", "b": "700.000", "shared": "5.000"}[key]),
            average_cost=Decimal("2.00"),
        )
        StockMovement.objects.create(
            company=company,
            number=f"MV-{_tag()}",
            movement_type=StockMovement.MovementType.RECEIPT,
            status=StockMovement.Status.POSTED,
            warehouse=warehouse,
            posted_at=timezone.now(),
        )
        StockCount.objects.create(
            company=company,
            number=f"CNT-{_tag()}",
            warehouse=warehouse,
            status=StockCount.Status.DRAFT,
        )
        receipt = GoodsReceipt.objects.create(
            company=company,
            number=f"GRN-{_tag()}",
            warehouse=warehouse,
            supplier=supplier,
            status=GoodsReceipt.Status.DRAFT,
        )
        receipts[key] = receipt
        # Фарзандони қабул: доираи онҳо ду зина дуртар меравад
        # (``receipt__warehouse__project_id``) — маҳз ҳамон роҳе, ки mixin
        # эълон мекунад.
        ReceivingInspection.objects.create(
            company=company,
            receipt=receipt,
            inspector=owner,
            status=ReceivingInspection.Status.PENDING,
        )
        SupplierReturn.objects.create(
            company=company,
            number=f"SR-{_tag()}",
            receipt=receipt,
            supplier=supplier,
            status=SupplierReturn.Status.DRAFT,
            reason="Сифати номувофиқ",
        )

    # Ҳуҷҷатҳои дорои майдони ХУДИ лоиҳа. Ҳамаашон дар анбори МАРКАЗӢ
    # мехобанд — маҳз барои он ки санҷиш роҳи анборро НАГИРАД: агар доираи
    # додан аз рӯи анбор мерафт, ҳар се сатр ба ҳама дида мешуд.
    issues = {
        key: MaterialIssue.objects.create(
            company=company,
            number=f"ISS-{_tag()}",
            warehouse=warehouses["shared"],
            project=project,
            requested_by=owner,
            status=MaterialIssue.Status.ISSUED,
        )
        for key, project in (("a", project_a), ("b", project_b))
    }
    # Сатри додан -> истеъмол -> баргардонӣ. Ҳамаашон дар анбори МАРКАЗӢ:
    # доира бояд аз ЛОИҲАИ ҳуҷҷат равад, на аз анбор.
    issue_lines = {
        key: MaterialIssueLine.objects.create(
            company=company,
            issue=issue,
            material=material,
            quantity=Decimal("4.000"),
            unit=unit,
            issued_quantity=Decimal("4.000"),
        )
        for key, issue in issues.items()
    }
    consumptions = {}
    for key, issue in issues.items():
        consumption = MaterialConsumption.objects.create(
            company=company,
            issue=issue,
            project=issue.project,
            reported_by=owner,
            status=MaterialConsumption.Status.SUBMITTED,
        )
        MaterialConsumptionLine.objects.create(
            company=company,
            consumption=consumption,
            issue_line=issue_lines[key],
            quantity=Decimal({"a": "1.000", "b": "3.000"}[key]),
        )
        consumptions[key] = consumption
    material_returns = {
        key: MaterialReturn.objects.create(
            company=company,
            issue=issue,
            warehouse=warehouses["shared"],
            status=MaterialReturn.Status.DRAFT,
        )
        for key, issue in issues.items()
    }
    wastes = {
        key: MaterialWaste.objects.create(
            company=company,
            warehouse=warehouses["shared"],
            project=project,
            material=material,
            quantity=Decimal("1.000"),
            reason="Талафоти нақлиёт",
        )
        for key, project in (("a", project_a), ("b", project_b), ("shared", None))
    }
    reservations = {
        key: StockReservation.objects.create(
            company=company,
            warehouse=warehouses["shared"],
            material=material,
            quantity=Decimal("1.000"),
            project=project,
        )
        for key, project in (("a", project_a), ("b", project_b), ("shared", None))
    }

    pm, stranger, accountant, keeper = make_user(), make_user(), make_user(), make_user()
    narrow = make_user()
    _member(company, pm, "project_manager")
    _member(company, stranger, "project_manager")
    _member(company, accountant, "accountant")
    # Анбордор бо ``warehouse.audit`` — ЯГОНА нақше, ки барӯйхатгириро оғоз
    # карда метавонад. Ӯ ба лоиҳаи A таъин шудааст ва ``project.view_all``
    # НАДОРАД: маҳз ӯ фарқи 403-и иҷозат ва 404-и доираро нишон медиҳад.
    _member(company, keeper, "warehouse_manager")
    _assign(company, pm, project_a)
    _assign(company, keeper, project_a, role="foreman")
    # Актёри ягонае, ки воқеан МАҲДУД аст (ниг. ``_narrow_member``): нақши
    # фармоишӣ бе ``project.view_all`` + таъинот маҳз ба лоиҳаи A.
    _narrow_member(company, narrow)
    _assign(company, narrow, project_a, role="foreman")

    return {
        "company": company,
        "owner": owner,
        "a": project_a,
        "b": project_b,
        "material": material,
        "unit": unit,
        "supplier": supplier,
        "warehouses": warehouses,
        "receipts": receipts,
        "issues": issues,
        "consumptions": consumptions,
        "material_returns": material_returns,
        "wastes": wastes,
        "reservations": reservations,
        "owner_client": auth_client(owner, company),
        "scoped_client": auth_client(pm, company),
        "stranger_client": auth_client(stranger, company),
        "wide_client": auth_client(accountant, company),
        "keeper_client": auth_client(keeper, company),
        "narrow_client": auth_client(narrow, company),
        "pm": pm,
        "stranger": stranger,
        "keeper": keeper,
    }


def _count(client, url, **params) -> int:
    response = client.get(url, params or None)
    assert response.status_code == 200, response.data
    return response.json()["count"]


# =============================================================================
# 1. Қабати authz
# =============================================================================
def test_owner_has_no_project_restriction(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["owner"])
    assert authz.project_scope_ids(membership) is None


def test_user_without_assignment_gets_the_empty_tuple_not_none(scene):
    """``()`` ≠ ``None``: як ``if not ids:``-и бепарво тамоми анборро мекушод."""
    membership = Membership.objects.get(company=scene["company"], user=scene["stranger"])
    scope = authz.project_scope_ids(membership)
    assert scope == ()
    assert scope is not None


# =============================================================================
# 2. Рӯйхатҳо аз рӯи роҳи АНБОР (``warehouse__project_id``)
# =============================================================================
@pytest.mark.parametrize(
    "url",
    [WAREHOUSES_URL, LOCATIONS_URL, STOCK_ITEMS_URL, MOVEMENTS_URL, COUNTS_URL, RECEIPTS_URL],
)
def test_warehouse_anchored_registries_follow_the_same_rule(scene, url):
    """3 анбор → соҳиб 3; мудири A → 2 (аз они худ + марказӣ); бе таъинот → 1."""
    assert _count(scene["owner_client"], url) == 3
    assert _count(scene["wide_client"], url) == 3
    assert _count(scene["scoped_client"], url) == 2
    assert _count(scene["stranger_client"], url) == 1


def test_scoped_user_sees_exactly_the_assigned_and_the_central_warehouse(scene):
    response = scene["scoped_client"].get(WAREHOUSES_URL)
    assert response.status_code == 200, response.data
    seen = {row["id"] for row in response.json()["results"]}
    assert seen == {
        str(scene["warehouses"]["a"].pk),
        str(scene["warehouses"]["shared"].pk),
    }


# =============================================================================
# 3. Рӯйхатҳо аз рӯи майдони ХУДИ ҳуҷҷат
# =============================================================================
def test_material_issue_uses_its_own_project_field_not_the_warehouse(scene):
    """Ҳар ду ҳуҷҷат дар анбори МАРКАЗӢ мехобанд.

    Агар доира аз рӯи анбор мерафт, мудири лоиҳаи A ҳарду (аз ҷумла
    ҳуҷҷати лоиҳаи B)-ро медид. ``MaterialIssue.project`` ҳатмист, бинобар
    ин корбари бе таъинот ҲЕҶ ЧИЗ мебинад — ин ҷо сатри «умумиширкатӣ»
    вуҷуд надорад.
    """
    assert _count(scene["owner_client"], ISSUES_URL) == 2
    assert _count(scene["scoped_client"], ISSUES_URL) == 1
    assert _count(scene["stranger_client"], ISSUES_URL) == 0

    response = scene["scoped_client"].get(ISSUES_URL)
    assert [row["id"] for row in response.json()["results"]] == [str(scene["issues"]["a"].pk)]


@pytest.mark.parametrize("url", [WASTES_URL, RESERVATIONS_URL])
def test_documents_with_an_optional_project_keep_the_shared_row(scene, url):
    """Партов/банди БЕ лоиҳа умумиширкатист ва ба ҳама мемонад."""
    assert _count(scene["owner_client"], url) == 3
    assert _count(scene["scoped_client"], url) == 2
    assert _count(scene["stranger_client"], url) == 1


@pytest.mark.parametrize("url", [CONSUMPTIONS_URL, MATERIAL_RETURNS_URL])
def test_issue_children_follow_the_project_of_the_issue_not_the_warehouse(scene, url):
    """Истеъмол ва баргардонӣ ҳарду дар анбори МАРКАЗӢ мехобанд.

    Истеъмол майдони ҳатмии лоиҳаи худро дорад; баргардонӣ надорад ва
    доираро аз ``issue__project_id`` мегирад. Агар ҳар ду аз рӯи анбор
    мерафтанд, мудири лоиҳаи A ҳуҷҷати лоиҳаи B-ро низ медид — маҳз ин
    хатои «роҳи осон»-ро ин тест мебандад.
    """
    assert _count(scene["owner_client"], url) == 2
    assert _count(scene["scoped_client"], url) == 1
    assert _count(scene["stranger_client"], url) == 0


@pytest.mark.parametrize("url", [INSPECTIONS_URL, SUPPLIER_RETURNS_URL])
def test_receipt_children_follow_the_warehouse_of_the_receipt(scene, url):
    """Роҳи ДУЗИНА (``receipt__warehouse__project_id``) ҳамон ҷавобро медиҳад."""
    assert _count(scene["owner_client"], url) == 3
    assert _count(scene["scoped_client"], url) == 2
    assert _count(scene["stranger_client"], url) == 1


def test_out_of_scope_supplier_return_is_404(scene):
    foreign = SupplierReturn.objects.get(receipt=scene["receipts"]["b"])
    own = SupplierReturn.objects.get(receipt=scene["receipts"]["a"])
    scoped = scene["scoped_client"]
    assert scoped.get(f"{SUPPLIER_RETURNS_URL}{foreign.pk}/").status_code == 404
    assert scoped.get(f"{SUPPLIER_RETURNS_URL}{own.pk}/").status_code == 200
    assert scene["owner_client"].get(f"{SUPPLIER_RETURNS_URL}{foreign.pk}/").status_code == 200


# =============================================================================
# 4. Объекти берун аз доира → 404, на 403
# =============================================================================
def test_out_of_scope_warehouse_is_404_not_403(scene):
    foreign = scene["warehouses"]["b"]
    scoped = scene["scoped_client"]
    assert scoped.get(f"{WAREHOUSES_URL}{foreign.pk}/").status_code == 404
    assert scoped.get(f"{WAREHOUSES_URL}{scene['warehouses']['a'].pk}/").status_code == 200
    # Соҳиб ҳамон ID-ро мебинад — 404 маҳз аз ДОИРА аст, на аз набудан.
    assert scene["owner_client"].get(f"{WAREHOUSES_URL}{foreign.pk}/").status_code == 200


def test_out_of_scope_movement_is_404(scene):
    foreign = StockMovement.objects.get(warehouse=scene["warehouses"]["b"])
    assert scene["scoped_client"].get(f"{MOVEMENTS_URL}{foreign.pk}/").status_code == 404


def test_locked_action_on_an_out_of_scope_stock_count_is_404(scene):
    """``@action``-и мутатсия низ аз ҳамон queryset мегузарад (``get_object``).

    Актёр барӯйхатгирии анбори ХУДАШРО оғоз карда метавонад, вале ҳамон
    дархост барои анбори лоиҳаи бегона **404** мегирад: сатр дар queryset
    нест.

    *** ЧАРО АКТЁР ИВАЗ ШУД ***

    Пештар ин ҷо ``keeper`` (шаблони ``warehouse_manager``) буд. Пас аз
    commit-и ``fix(permissions): the roles that work company-wide were never
    given the code`` он шаблон коди ``project.view_all``-ро гирифт — яъне
    анбордор акнун аз рӯи ТАЪРИФ умумиширкатист ва доираро намегирад. Бо
    чунин актёр тест ҳамеша сабз мешуд ва ҲЕҶ ЧИЗРО исбот намекард.

    ``narrow_client`` нақши ФАРМОИШИИ ҳамаи кодҳо ба ҷуз
    ``COMPANY_WIDE_PROJECT_CODES`` дорад ва ба лоиҳаи A таъин шудааст —
    ҳамон ҳолати корбари воқеӣ, ки камбудиро ошкор кард.
    """
    keeper = scene["narrow_client"]
    own = StockCount.objects.get(warehouse=scene["warehouses"]["a"])
    started = keeper.post(
        f"{COUNTS_URL}{own.pk}/start/",
        {"expected_version": own.row_version},
        format="json",
    )
    assert started.status_code == 200, started.data

    foreign = StockCount.objects.get(warehouse=scene["warehouses"]["b"])
    response = keeper.post(
        f"{COUNTS_URL}{foreign.pk}/start/",
        {"expected_version": foreign.row_version},
        format="json",
    )
    assert response.status_code == 404, response.data


def test_out_of_scope_issue_is_404(scene):
    foreign = scene["issues"]["b"]
    assert scene["scoped_client"].get(f"{ISSUES_URL}{foreign.pk}/").status_code == 404
    assert scene["owner_client"].get(f"{ISSUES_URL}{foreign.pk}/").status_code == 200


# =============================================================================
# 5. FILTER FIRST → THEN AGGREGATE
# =============================================================================
def test_stock_analytics_sums_only_the_scoped_warehouses(scene):
    """10 + 700 + 5 = 715 барои соҳиб; 10 + 5 = 15 барои мудири лоиҳаи A."""
    owner_data = scene["owner_client"].get(STOCK_ANALYTICS_URL).json()
    assert Decimal(owner_data["on_hand_total"]) == Decimal("715.000")

    scoped_data = scene["scoped_client"].get(STOCK_ANALYTICS_URL).json()
    assert Decimal(scoped_data["on_hand_total"]) == Decimal("15.000")

    stranger_data = scene["stranger_client"].get(STOCK_ANALYTICS_URL).json()
    assert Decimal(stranger_data["on_hand_total"]) == Decimal("5.000")


def test_pending_stock_counts_follow_the_scope(scene):
    assert scene["owner_client"].get(STOCK_ANALYTICS_URL).json()["pending_stock_counts"] == 3
    assert scene["scoped_client"].get(STOCK_ANALYTICS_URL).json()["pending_stock_counts"] == 2
    assert scene["stranger_client"].get(STOCK_ANALYTICS_URL).json()["pending_stock_counts"] == 1


def test_movement_analytics_counts_only_the_scoped_ledger(scene):
    assert scene["owner_client"].get(MOVEMENT_ANALYTICS_URL).json()["total"] == 3
    assert scene["scoped_client"].get(MOVEMENT_ANALYTICS_URL).json()["total"] == 2
    assert scene["stranger_client"].get(MOVEMENT_ANALYTICS_URL).json()["total"] == 1


def test_consumption_analytics_is_computed_after_the_scope_filter(scene):
    """1 + 3 = 4 барои соҳиб; танҳо 1 барои мудири лоиҳаи A.

    ``MaterialConsumption.project`` ҳатмист, бинобар ин корбари бе таъинот
    ҲЕҶ сатр мебинад — сатри «умумиширкатӣ» дар ин ҷадвал вуҷуд надорад.
    """

    def total(client) -> Decimal:
        rows = client.get(CONSUMPTION_ANALYTICS_URL).json()["by_project"]
        return sum((Decimal(row["quantity"]) for row in rows), Decimal("0"))

    assert total(scene["owner_client"]) == Decimal("4.000")
    assert total(scene["scoped_client"]) == Decimal("1.000")
    assert total(scene["stranger_client"]) == Decimal("0")

    scoped_rows = scene["scoped_client"].get(CONSUMPTION_ANALYTICS_URL).json()["by_project"]
    assert [row["project_id"] for row in scoped_rows] == [str(scene["a"].pk)]


def test_stock_cache_is_not_shared_between_scopes(scene):
    """Кэш бояд ба ДОИРА баста бошад — вагарна рақами соҳиб ба мудир меравад."""
    first = scene["owner_client"].get(STOCK_ANALYTICS_URL).json()
    assert Decimal(first["on_hand_total"]) == Decimal("715.000")

    second = scene["scoped_client"].get(STOCK_ANALYTICS_URL).json()
    assert Decimal(second["on_hand_total"]) == Decimal("15.000")


def test_explicit_project_filter_outside_scope_is_404(scene):
    scoped = scene["scoped_client"]
    assert scoped.get(STOCK_ANALYTICS_URL, {"project": str(scene["a"].pk)}).status_code == 200
    denied = scoped.get(STOCK_ANALYTICS_URL, {"project": str(scene["b"].pk)})
    assert denied.status_code == 404, denied.data
    assert (
        scene["owner_client"].get(STOCK_ANALYTICS_URL, {"project": str(scene["b"].pk)}).status_code
        == 200
    )


def test_explicit_warehouse_filter_outside_scope_is_404(scene):
    """``?warehouse=`` роҳи ГИРДИ доира мешуд — он низ санҷида мешавад."""
    scoped = scene["scoped_client"]
    foreign = scene["warehouses"]["b"]
    denied = scoped.get(STOCK_ANALYTICS_URL, {"warehouse": str(foreign.pk)})
    assert denied.status_code == 404, denied.data
    # Анбори марказӣ (бе лоиҳа) кушода мемонад.
    shared = scene["warehouses"]["shared"]
    assert scoped.get(STOCK_ANALYTICS_URL, {"warehouse": str(shared.pk)}).status_code == 200


# =============================================================================
# 6. Феҳристи мавод — ЛУҒАТ аст ва танг карда НАМЕШАВАД
# =============================================================================
@pytest.mark.parametrize("url", [MATERIALS_URL, UNITS_URL, CATEGORIES_URL])
def test_material_catalog_is_never_narrowed(scene, url):
    """Мавод, воҳиди ченак ва категория ЯГОНАи ширкатанд.

    Танг кардани онҳо номи маводро аз сатри баланси ҳамон мудир пинҳон
    мекард ва ҳуҷҷаташ бе мавод мемонд — маҳз ҳамон қарори CBS дар молия.
    """
    owner_count = _count(scene["owner_client"], url)
    assert owner_count > 0, url
    assert _count(scene["scoped_client"], url) == owner_count
    assert _count(scene["stranger_client"], url) == owner_count


# =============================================================================
# 7. §9-F — ИНТИҚОЛ бе сатри аудит «мол гум шуд»-и бепайраҳа мемонд
# =============================================================================
def test_a_transfer_writes_an_audit_row_naming_both_warehouses(scene):
    """Интиқол ЯГОНА амалиётест, ки миқдорро аз як ҷои ҷисмонӣ ба дигар мебарад.

    Он аз ``InventoryViewSetMixin`` намегузарад (``TransferViewSet`` ViewSet-и
    оддист) ва ``services_stock`` ҳеҷ ``audit.record`` надорад — то ин ислоҳ
    журнал пас аз интиқол ХОЛӢ мемонд, дар ҳоле ки ҳамон қабули оддӣ ду сатр
    менавишт. Сатр бояд на танҳо БОШАД, балки ба саволи тафтишотчӣ ҷавоб
    диҳад: аз куҷо, ба куҷо, кадом мол, чанд.
    """
    source = scene["warehouses"]["a"]
    destination = scene["warehouses"]["shared"]
    response = scene["owner_client"].post(
        TRANSFERS_URL,
        {
            "source_warehouse": str(source.pk),
            "destination_warehouse": str(destination.pk),
            "lines": [
                {
                    "material": str(scene["material"].pk),
                    "quantity": "2.000",
                    "unit": str(scene["unit"].pk),
                }
            ],
        },
        format="json",
    )
    assert response.status_code == 201, response.data

    event = AuditEvent.objects.filter(
        company=scene["company"], action="stock_movement.transferred"
    ).first()
    assert event is not None, "интиқол ягон сатри аудит насохт"
    assert event.entity_type == "stock_movement"
    assert event.entity_id
    assert event.severity == "notice"
    assert event.old_values["warehouse_id"] == str(source.pk)
    assert event.new_values["warehouse_id"] == str(destination.pk)
    assert event.old_values["warehouse_code"] == source.code
    assert event.new_values["warehouse_code"] == destination.code
    assert event.new_values["lines"] == [
        {
            "material_id": str(scene["material"].pk),
            "material_sku": scene["material"].sku,
            "quantity": "2.000",
            "unit": scene["unit"].code,
        }
    ]


def test_central_warehouse_stays_visible_to_everyone(scene):
    """FK-и ИХТИЁРӢ: анбори марказӣ ба ҳама дида мешавад."""
    shared = scene["warehouses"]["shared"]
    for key in ("owner_client", "scoped_client", "stranger_client", "wide_client"):
        assert scene[key].get(f"{WAREHOUSES_URL}{shared.pk}/").status_code == 200, key


# =============================================================================
# 8. ИНТИҚОЛ — доираи ЛОИҲА дар ҲАРДУ анбор
# =============================================================================
#
# *** КАМБУДИИ CRITICAL-и ЗИНДА, КИ ИН БАХШ МЕБАНДАД ***
#
# ``TransferViewSet`` ``viewsets.ViewSet``-и оддист: queryset надорад, бинобар
# ин на ``TenantScopedViewSetMixin`` дорад ва на ``ProjectScopedViewSetMixin``.
# ЯГОНА дарвозаи он ``TransferSerializer`` аст ва он то ин тағйир ду майдони
# ``PrimaryKeyRelatedField(queryset=Warehouse.objects.all())``-и БЕ доира дошт.
#
# Дар стеки зиндаи QA бо корбари ба ЯК лоиҳа маҳдуд чунин чен шуд::
#
#     GET  /api/v1/warehouse/warehouses/<анбори лоиҳаи бегона>/ -> 404
#     POST /api/v1/warehouse/transfers/ {"source_warehouse": "<ҳамон>",
#                                        "destination_warehouse": "<анбори худаш>",
#                                        "lines": [… 30 кг …]}  -> 201
#     # дар база: анбори бегона 175 -> 145, анбори худаш 463 -> 493
#
# Яъне ХОНИШ баста буд ва НАВИШТАН кушода — ҳамлакунанда молро аз анборе бурд,
# ки ҳатто мавҷудияти онро тасдиқ карда наметавонист.
def _transfer_payload(scene, source, destination, quantity: str = "2.000") -> dict:
    return {
        "source_warehouse": str(source.pk),
        "destination_warehouse": str(destination.pk),
        "lines": [
            {
                "material": str(scene["material"].pk),
                "quantity": quantity,
                "unit": str(scene["unit"].pk),
            }
        ],
    }


def _quantity(warehouse, material) -> Decimal:
    return StockItem.objects.get(warehouse=warehouse, material=material).quantity_on_hand


def test_transfer_out_of_an_unreadable_warehouse_is_refused_and_moves_nothing(scene):
    """Манбаи БЕРУН аз доира → ``400``, ва миқдор ҲЕҶ тағйир намеёбад."""
    foreign = scene["warehouses"]["b"]
    mine = scene["warehouses"]["a"]
    material = scene["material"]
    client = scene["narrow_client"]

    # Пеш аз ҳама: ҳамлакунанда ин анборро умуман дида наметавонад.
    assert client.get(f"{WAREHOUSES_URL}{foreign.pk}/").status_code == 404

    before_source = _quantity(foreign, material)
    before_destination = _quantity(mine, material)

    response = client.post(TRANSFERS_URL, _transfer_payload(scene, foreign, mine), format="json")
    assert response.status_code == 400, response.data
    # ``400`` маҳз аз майдон меояд — яъне ID дар queryset НЕСТ, на ин ки
    # қоидаи тиҷоратӣ рад кард. Мавҷудияти сатр фош намешавад.
    assert "source_warehouse" in str(response.data)

    assert _quantity(foreign, material) == before_source
    assert _quantity(mine, material) == before_destination


def test_transfer_into_an_unreadable_warehouse_is_refused(scene):
    """ҲАДАФ низ бояд дар доира бошад — вагарна мол ба анбори бегона мерафт."""
    foreign = scene["warehouses"]["b"]
    mine = scene["warehouses"]["a"]
    material = scene["material"]
    before = _quantity(foreign, material)

    response = scene["narrow_client"].post(
        TRANSFERS_URL, _transfer_payload(scene, mine, foreign), format="json"
    )
    assert response.status_code == 400, response.data
    assert "destination_warehouse" in str(response.data)
    assert _quantity(foreign, material) == before


def test_transfer_between_scoped_and_central_warehouses_still_works(scene):
    """FK-и ИХТИЁРӢ: анбори МАРКАЗӢ (бе лоиҳа) барои ҳама дастрас мемонад.

    Бе ``nullable=True`` ин ислоҳ интиқоли муқаррариро барои ҳар кас ғайр аз
    соҳиб мекушт — аксари ширкатҳо як анбори марказӣ доранд.
    """
    mine = scene["warehouses"]["a"]
    central = scene["warehouses"]["shared"]
    material = scene["material"]
    before_source = _quantity(mine, material)
    before_destination = _quantity(central, material)

    response = scene["narrow_client"].post(
        TRANSFERS_URL, _transfer_payload(scene, mine, central, "1.000"), format="json"
    )
    assert response.status_code == 201, response.data
    assert _quantity(mine, material) == before_source - Decimal("1.000")
    assert _quantity(central, material) == before_destination + Decimal("1.000")


def test_owner_transfers_across_projects_without_restriction(scene):
    """Соҳиб доира надорад — ислоҳ набояд ба ӯ даст расонад."""
    response = scene["owner_client"].post(
        TRANSFERS_URL,
        _transfer_payload(scene, scene["warehouses"]["b"], scene["warehouses"]["a"], "1.000"),
        format="json",
    )
    assert response.status_code == 201, response.data


def test_movement_create_in_an_out_of_scope_warehouse_is_refused(scene):
    """ҲАМОН сӯрох дар ``StockMovementCreateSerializer``.

    ``StockMovementViewSet`` доира дорад, вале ``create`` аз ``get_queryset``
    намегузарад: анбор аз payload меояд. Бе доира дар сатҳи майдон корбари
    маҳдуд ``adjustment_out``-и анбори БЕГОНАРО месохт — ҳамон дуздӣ, танҳо
    бе ҷуфти интиқол.
    """
    foreign = scene["warehouses"]["b"]
    response = scene["narrow_client"].post(
        MOVEMENTS_URL,
        {
            "movement_type": StockMovement.MovementType.ADJUSTMENT_OUT,
            "warehouse": str(foreign.pk),
            "lines": [
                {
                    "material": str(scene["material"].pk),
                    "quantity": "1.000",
                    "unit": str(scene["unit"].pk),
                }
            ],
        },
        format="json",
    )
    assert response.status_code == 400, response.data
    assert "warehouse" in str(response.data)


def test_stock_count_create_in_an_out_of_scope_warehouse_is_refused(scene):
    """Барӯйхатгирӣ ҳаракати ислоҳ месозад — пас он низ доира мехоҳад."""
    foreign = scene["warehouses"]["b"]
    response = scene["narrow_client"].post(
        COUNTS_URL, {"warehouse": str(foreign.pk)}, format="json"
    )
    assert response.status_code == 400, response.data
    assert "warehouse" in str(response.data)


def test_stock_reservation_create_cannot_point_at_a_foreign_project(scene):
    """Банди захира: ҳам анбор, ҳам ЛОИҲА бояд дар доира бошанд."""
    central = scene["warehouses"]["shared"]
    foreign_project = scene["b"]
    response = scene["narrow_client"].post(
        RESERVATIONS_URL,
        {
            "warehouse": str(central.pk),
            "material": str(scene["material"].pk),
            "quantity": "1.000",
            "project": str(foreign_project.pk),
        },
        format="json",
    )
    assert response.status_code == 400, response.data
    assert "project" in str(response.data)
