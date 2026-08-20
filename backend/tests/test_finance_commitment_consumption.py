"""Занҷири «ваъда -> мол -> ҳисобнома» дар як ченаки пул.

*** ЧАРО ИН ФАЙЛ ЛОЗИМ ШУД ***

Ду сӯрохи ба ҳам вобаста дар ledger-и молия буданд ва ҳарду ба ҲАМОН
рақам мезаданд — «чӣ қадар ин лоиҳа пул мехӯрад»:

1. **Коди хароҷот ба GRN ҳеҷ гоҳ намерасид.** ``_receipt_cost_code`` кодро
   танҳо аз ``Commitment.cost_code`` гирифта метавонист, вале
   ``sync_purchase_order_commitment`` ҳеҷ гоҳ онро намедод ва дар
   ``apps/procurement`` майдони коди хароҷот УМУМАН набуд. Натиҷа: ҳар қабули
   моли лоиҳа ``goods_receipt.accrual_skipped`` сабт мекард ва accrual
   намесохт. Яъне ченаки ``accrual`` дар ҳар tenant-и воқеӣ АБАДАН сифр буд.
2. **Ӯҳдадорӣ ҳеҷ гоҳ мисраф намешуд.** ``release_purchase_order_commitment``
   ТАНҲО аз ``cancel_order`` даъват мешуд. Фармоиши муқаррарӣ — тасдиқ шуд,
   мол омад, ҳисобнома тасдиқ шуд, пул рафт — ӯҳдадории худро то абад кушода
   нигоҳ медошт ва ``committed_open + actual`` ҳамон як пулро ДУ БОР мешумурд.

Инварианти марказии ин файл: **``committed_open + actual`` ҳеҷ гоҳ аз ҷамъи
фармоиш зиёд намешавад.** Ҳамаи тестҳои дигар роҳҳои расидан ба ҳамин ҷумла
ҳастанд.

*** ЧАРО ТЕСТ SERVICE-САТҲ АСТ, НА API ***

Санҷидашаванда маҳз ВАСЛ аст: кадом функсия кадомашро даъват мекунад ва бо
кадом рақам. Роҳи HTTP ҳамон занҷирро тавассути ду қабати иловагӣ мегузаронд
ва ҳангоми шикастан ҷои шикастро пинҳон мекард.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.finance import (
    services_commitment,
    services_cost,
    services_costcodes,
    services_invoice,
    services_payment,
)
from apps.finance.models_contract import Commitment
from apps.finance.models_cost import ProjectCostTransaction
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_orders, services_suppliers
from apps.procurement.models_foundation import ProcurementSettings
from apps.procurement.models_orders import PurchaseOrder
from apps.projects.models import Project
from apps.warehouse import services_receiving
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_stock import Warehouse

pytestmark = [pytest.mark.django_db]

TODAY = dt.date(2026, 4, 1)

_BASIS = ProjectCostTransaction.Basis
_SOURCE = ProjectCostTransaction.SourceType

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:04d}"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="accountant"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _catalog(company):
    unit = UnitOfMeasure.objects.create(
        company=company,
        code=f"kg{_tag()}",
        name="кг",
        category=UnitOfMeasure.Category.MASS,
    )
    material = Material.objects.create(
        company=company,
        sku=f"CEM-{_tag()}",
        name="Семент",
        base_unit=unit,
        status=Material.Status.ACTIVE,
    )
    warehouse = Warehouse.objects.create(company=company, code=f"WH{_tag()}", name="Анбор")
    return unit, material, warehouse


def _order(company, owner, project, *, lines):
    """PO-и ``issued`` бо сатрҳои додашуда ва ҳамаи феҳристи заминавии он."""
    ProcurementSettings.objects.get_or_create(company=company)
    unit, material, warehouse = _catalog(company)
    supplier = services_suppliers.create_supplier(
        company, actor=owner, legal_name=f"Таъминкунанда {_tag()}", tax_id=""
    )
    order = services_orders.create_purchase_order(
        company,
        actor=owner,
        supplier=supplier,
        warehouse=warehouse,
        project=project,
        lines=[
            {
                "material": material,
                "unit": unit,
                "quantity": Decimal(row["quantity"]),
                "unit_price": Decimal(row["unit_price"]),
                "cost_code": row.get("cost_code"),
            }
            for row in lines
        ],
    )
    order.status = PurchaseOrder.Status.ISSUED
    order.save(update_fields=["status", "updated_at"])
    return order, material, warehouse, supplier


def _invoice(company, *, actor, membership, project, order, supplier, cost_code, amount, **extra):
    """Ҳисобномаи ``draft`` бо ЯК сатр ба маблағи додашуда.

    Сатр қасдан ``po_line`` НАДОРАД: мутобиқати сеҷониба (``over_invoice``)
    сенарияи «ҳисобномаи зиёдатӣ»-ро пеш аз расидан ба ledger мебаст ва мо
    маҳз рафтори ЛЕДЖЕРро месанҷем, на дарвозаи мутобиқатро.
    """
    return services_invoice.create_invoice(
        company,
        actor=actor,
        membership=membership,
        project=project,
        supplier=supplier,
        purchase_order=order,
        invoice_number=f"EXT-{_tag()}",
        invoice_date=TODAY,
        lines=[
            {
                "cost_code": cost_code,
                "quantity": Decimal("1.000"),
                "unit_rate": Decimal(amount),
            }
        ],
        **extra,
    )


def _approve(invoice, *, submitter, approver):
    submitted = services_invoice.submit_invoice(invoice, membership=submitter)
    return services_invoice.approve_invoice(submitted, membership=approver)


def _commitment(order) -> Commitment:
    return Commitment.objects.get(source_type=_SOURCE_PO, source_id=order.pk)


_SOURCE_PO = Commitment.SourceType.PURCHASE_ORDER


def _open_amount(order) -> Decimal:
    return _commitment(order).open_amount


def _actual(project) -> Decimal:
    return Decimal(services_cost.project_cost_summary(project)["actual"])


def _assert_no_double_count(order, project) -> None:
    """ИНВАРИАНТИ МАРКАЗӢ: ваъдаи кушода + харҷи воқеӣ аз фармоиш зиёд нест."""
    total = Decimal(order.total_amount)
    combined = _open_amount(order) + _actual(project)
    assert combined <= total, f"committed_open + actual = {combined} > ҷамъи фармоиш {total}"


@pytest.fixture
def scene(make_company, make_user):
    """Ширкат + лоиҳа + ду коди хароҷот + ду узви нақшдор."""
    company, owner, _ = make_company()
    accountant, director = make_user(), make_user()
    project = Project.objects.create(company=company, name="Осмон", code=f"PRJ{_tag()}")
    return {
        "company": company,
        "owner": owner,
        "project": project,
        "accountant": _member(company, accountant, "accountant"),
        "director": _member(company, director, "director"),
        # «01.10» аз «04.20» алифбоӣ хурдтар аст — барои санҷиши tie-break.
        "code_a": services_costcodes.create_cost_code(company, code="01.10", name="Мавод"),
        "code_b": services_costcodes.create_cost_code(company, code="04.20", name="Техника"),
    }


# =============================================================================
# ҚАРОРИ 1 — коди хароҷот аз сатри PO ба ӯҳдадорӣ ҳамчун SNAPSHOT
# =============================================================================
def test_po_line_cost_code_snapshots_into_the_commitment(scene):
    """Коди сатри фармоиш ба ``Commitment.cost_code`` мекӯчад."""
    order, *_ = _order(
        scene["company"],
        scene["owner"],
        scene["project"],
        lines=[{"quantity": "10", "unit_price": "100.0000", "cost_code": scene["code_a"]}],
    )

    commitment = services_commitment.sync_purchase_order_commitment(order, actor=scene["owner"])

    assert commitment is not None
    assert commitment.cost_code_id == scene["code_a"].pk


def test_later_line_edit_never_moves_an_existing_commitment(scene):
    """SNAPSHOT: тағйири баъдии коди сатр ӯҳдадории сохташударо ТАҒЙИР НАМЕДИҲАД.

    Ба ин ӯҳдадорӣ аллакай accrual ва хароҷоти воқеӣ часпида метавонанд ва
    онҳо бо коди КӮҲНА дар ledger-и тағйирнопазир хобидаанд. Агар snapshot
    «зинда» мешуд, як таҳрири сатр ҳисоботи молҳои аллакай қабулшударо бе ҳеҷ
    ҳуҷҷат ба коди дигар мекӯчонд.
    """
    order, *_ = _order(
        scene["company"],
        scene["owner"],
        scene["project"],
        lines=[{"quantity": "10", "unit_price": "100.0000", "cost_code": scene["code_a"]}],
    )
    services_commitment.sync_purchase_order_commitment(order, actor=scene["owner"])

    line = order.lines.get()
    line.cost_code = scene["code_b"]
    line.save(update_fields=["cost_code", "updated_at"])
    services_commitment.sync_purchase_order_commitment(order, actor=scene["owner"])

    assert _commitment(order).cost_code_id == scene["code_a"].pk


def test_mixed_line_codes_choose_the_dominant_one_deterministically(scene):
    """Сатрҳои кодҳои ГУНОГУН -> коди ҶАМЪАШ калонтарин, ҳар бор ҳамон."""
    order, *_ = _order(
        scene["company"],
        scene["owner"],
        scene["project"],
        lines=[
            # 200.00 бо коди A
            {"quantity": "2", "unit_price": "100.0000", "cost_code": scene["code_a"]},
            # 900.00 бо коди B -> B ғолиб
            {"quantity": "9", "unit_price": "100.0000", "cost_code": scene["code_b"]},
        ],
    )

    first = services_commitment.purchase_order_cost_code(order)
    second = services_commitment.purchase_order_cost_code(order)

    assert first.pk == scene["code_b"].pk
    assert second.pk == first.pk


def test_equal_line_totals_break_the_tie_by_code(scene):
    """Ҳангоми баробарии ҷамъ коди алифбоӣ ХУРДТАР ғолиб — натиҷа детерминистӣ."""
    order, *_ = _order(
        scene["company"],
        scene["owner"],
        scene["project"],
        lines=[
            {"quantity": "5", "unit_price": "100.0000", "cost_code": scene["code_b"]},
            {"quantity": "5", "unit_price": "100.0000", "cost_code": scene["code_a"]},
        ],
    )

    assert services_commitment.purchase_order_cost_code(order).pk == scene["code_a"].pk


def test_goods_receipt_now_accrues_with_the_right_cost_code(scene):
    """Қабули мол accrual бо коди ДУРУСТ месозад — дигар ``accrual_skipped`` не."""
    company, owner = scene["company"], scene["owner"]
    order, material, warehouse, _supplier = _order(
        company,
        owner,
        scene["project"],
        lines=[{"quantity": "10", "unit_price": "100.0000", "cost_code": scene["code_a"]}],
    )
    services_commitment.sync_purchase_order_commitment(order, actor=owner)
    receipt = services_receiving.create_receipt(
        company,
        actor=owner,
        warehouse=warehouse,
        order=order,
        lines=[
            {
                "material": material,
                "quantity_received": Decimal("10"),
                "order_line": order.lines.get(),
            }
        ],
    )
    receipt = services_receiving.receive_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )

    posted = services_receiving.post_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )

    accrual = ProjectCostTransaction.objects.get(
        source_type=_SOURCE.GOODS_RECEIPT, source_id=posted.pk, basis=_BASIS.ACCRUAL
    )
    assert accrual.amount == Decimal("1000.00")
    assert accrual.cost_code_id == scene["code_a"].pk
    assert not AuditEvent.objects.filter(action="goods_receipt.accrual_skipped").exists()


# =============================================================================
# ҚАРОРИ 2 — ӯҳдадорӣ ҳангоми posting-и ``actual`` мисраф мешавад
# =============================================================================
def test_approving_an_invoice_releases_the_commitment(scene):
    """Тасдиқи ҳисобнома ваъдаро ба ҳамон маблағ мекушояд."""
    company, owner = scene["company"], scene["owner"]
    order, _m, _w, supplier = _order(
        company,
        owner,
        scene["project"],
        lines=[{"quantity": "10", "unit_price": "100.0000", "cost_code": scene["code_a"]}],
    )
    services_commitment.sync_purchase_order_commitment(order, actor=owner)
    assert _open_amount(order) == Decimal("1000.00")

    invoice = _invoice(
        company,
        actor=scene["accountant"].user,
        membership=scene["accountant"],
        project=scene["project"],
        order=order,
        supplier=supplier,
        cost_code=scene["code_a"],
        amount="1000.0000",
    )
    _approve(invoice, submitter=scene["accountant"], approver=scene["director"])

    assert _open_amount(order) == Decimal("0.00")
    assert _commitment(order).status == Commitment.Status.RELEASED
    assert _actual(scene["project"]) == Decimal("1000.00")
    _assert_no_double_count(order, scene["project"])


def test_two_partial_invoices_release_exactly_one_full_invoice(scene):
    """Ду ҳисобномаи НИСФӢ дар маҷмӯъ ҳамон қадар озод мекунанд, ки як пурра."""
    company, owner = scene["company"], scene["owner"]
    order, _m, _w, supplier = _order(
        company,
        owner,
        scene["project"],
        lines=[{"quantity": "10", "unit_price": "100.0000", "cost_code": scene["code_a"]}],
    )
    services_commitment.sync_purchase_order_commitment(order, actor=owner)

    for _ in range(2):
        invoice = _invoice(
            company,
            actor=scene["accountant"].user,
            membership=scene["accountant"],
            project=scene["project"],
            order=order,
            supplier=supplier,
            cost_code=scene["code_a"],
            amount="500.0000",
        )
        _approve(invoice, submitter=scene["accountant"], approver=scene["director"])

    commitment = _commitment(order)
    assert commitment.released_amount == Decimal("1000.00")
    assert commitment.open_amount == Decimal("0.00")
    _assert_no_double_count(order, scene["project"])


def test_partial_invoice_leaves_the_rest_of_the_promise_open(scene):
    """Пас аз ҳисобномаи нисфӣ ваъда ҚИСМАН кушода мемонад — на пурра, на сифр."""
    company, owner = scene["company"], scene["owner"]
    order, _m, _w, supplier = _order(
        company,
        owner,
        scene["project"],
        lines=[{"quantity": "10", "unit_price": "100.0000", "cost_code": scene["code_a"]}],
    )
    services_commitment.sync_purchase_order_commitment(order, actor=owner)

    invoice = _invoice(
        company,
        actor=scene["accountant"].user,
        membership=scene["accountant"],
        project=scene["project"],
        order=order,
        supplier=supplier,
        cost_code=scene["code_a"],
        amount="400.0000",
    )
    _approve(invoice, submitter=scene["accountant"], approver=scene["director"])

    commitment = _commitment(order)
    assert commitment.released_amount == Decimal("400.00")
    assert commitment.open_amount == Decimal("600.00")
    assert commitment.status == Commitment.Status.PARTIALLY_RELEASED
    _assert_no_double_count(order, scene["project"])


def test_excess_invoice_never_pushes_the_commitment_negative(scene):
    """Ҳисобномаи ЗИЁДАТӢ ваъдаро ба МАНФӢ намебарад — буриш дар ҳадди кушода."""
    company, owner = scene["company"], scene["owner"]
    order, _m, _w, supplier = _order(
        company,
        owner,
        scene["project"],
        lines=[{"quantity": "10", "unit_price": "100.0000", "cost_code": scene["code_a"]}],
    )
    services_commitment.sync_purchase_order_commitment(order, actor=owner)

    invoice = _invoice(
        company,
        actor=scene["accountant"].user,
        membership=scene["accountant"],
        project=scene["project"],
        order=order,
        supplier=supplier,
        cost_code=scene["code_a"],
        amount="1500.0000",
    )
    approved = _approve(invoice, submitter=scene["accountant"], approver=scene["director"])

    commitment = _commitment(order)
    assert commitment.released_amount == Decimal("1000.00")
    assert commitment.open_amount == Decimal("0.00")
    # Сабти ҳисобнома низ ҳамон БУРИДАШУДАро нигоҳ медорад, на 1500 —
    # вагарна сторно ба ӯҳдадорӣ 500 сомонии аз ҳеҷ пайдошуда медод.
    approved.refresh_from_db()
    assert approved.commitment_released_amount == Decimal("1000.00")


def test_cancelling_an_invoice_gives_the_promise_back(scene):
    """Сторнои ҳисобнома озодкуниро БАРМЕГАРДОНАД."""
    company, owner = scene["company"], scene["owner"]
    order, _m, _w, supplier = _order(
        company,
        owner,
        scene["project"],
        lines=[{"quantity": "10", "unit_price": "100.0000", "cost_code": scene["code_a"]}],
    )
    services_commitment.sync_purchase_order_commitment(order, actor=owner)
    invoice = _invoice(
        company,
        actor=scene["accountant"].user,
        membership=scene["accountant"],
        project=scene["project"],
        order=order,
        supplier=supplier,
        cost_code=scene["code_a"],
        amount="600.0000",
    )
    approved = _approve(invoice, submitter=scene["accountant"], approver=scene["director"])
    assert _open_amount(order) == Decimal("400.00")

    services_invoice.cancel_invoice(
        approved, membership=scene["director"], reason="Коғаз нодуруст буд"
    )

    commitment = _commitment(order)
    assert commitment.released_amount == Decimal("0.00")
    assert commitment.open_amount == Decimal("1000.00")
    assert commitment.status == Commitment.Status.ACTIVE
    # Хароҷоти воқеӣ низ сторно шуд — ҳарду ченак ҳамзамон бармегарданд.
    assert _actual(scene["project"]) == Decimal("0.00")
    _assert_no_double_count(order, scene["project"])


def test_committed_plus_actual_never_exceeds_the_order(scene):
    """*** ИНВАРИАНТИ МАРКАЗӢ дар се сенария ***

    Пеш аз ин ислоҳ ҳар се сенария онро мешикастанд: ваъда кушода мемонд ва
    ҳамон пул ду бор ҳисоб мешуд.
    """
    company, owner = scene["company"], scene["owner"]
    order, _m, _w, supplier = _order(
        company,
        owner,
        scene["project"],
        lines=[{"quantity": "10", "unit_price": "100.0000", "cost_code": scene["code_a"]}],
    )
    services_commitment.sync_purchase_order_commitment(order, actor=owner)
    project = scene["project"]

    # 1. Ҳанӯз ҳеҷ ҳисобнома нест: ҳама чиз ваъда аст.
    assert _open_amount(order) == Decimal("1000.00")
    _assert_no_double_count(order, project)

    # 2. Ҳисобномаи ҚИСМӢ: як қисм ба харҷ гузашт, боқӣ ваъда мемонад.
    first = _invoice(
        company,
        actor=scene["accountant"].user,
        membership=scene["accountant"],
        project=project,
        order=order,
        supplier=supplier,
        cost_code=scene["code_a"],
        amount="300.0000",
    )
    _approve(first, submitter=scene["accountant"], approver=scene["director"])
    assert _open_amount(order) + _actual(project) == Decimal("1000.00")
    _assert_no_double_count(order, project)

    # 3. Ҳисобномаи боқимонда: ваъда пурра мисраф шуд.
    second = _invoice(
        company,
        actor=scene["accountant"].user,
        membership=scene["accountant"],
        project=project,
        order=order,
        supplier=supplier,
        cost_code=scene["code_a"],
        amount="700.0000",
    )
    _approve(second, submitter=scene["accountant"], approver=scene["director"])
    assert _open_amount(order) == Decimal("0.00")
    assert _actual(project) == Decimal("1000.00")
    _assert_no_double_count(order, project)


# =============================================================================
# ҚАРОРИ 3 — бисёрасъорӣ дар v1 ОШКОРО дастгирӣ намешавад
# =============================================================================
def _multi_currency_details(exc_info) -> dict:
    error = exc_info.value
    assert error.code == "business_rule_violation", error.code
    assert error.details["reason"] == "multi_currency_unsupported", error.details
    return error.details


def test_foreign_currency_is_refused_as_a_declared_product_limit(scene):
    """Паём МАҲДУДИЯТи маҳсулотро эълон мекунад, на хатои майдонро."""
    with pytest.raises(err.BusinessRuleViolation) as exc_info:
        services_cost.ensure_ledger_currency(scene["project"], "USD")

    details = _multi_currency_details(exc_info)
    assert details["currency"] == "USD"
    assert details["project_currency"] == "TJS"
    assert details["supported"] == ["TJS", "USD"]
    assert "якчанд асъор" in str(exc_info.value)


def test_unsupported_currency_shares_the_same_decision(scene):
    """Асъори умуман номаълум ҳамон як кодро мегирад — на роҳи дуюм."""
    with pytest.raises(err.BusinessRuleViolation) as exc_info:
        services_cost.ensure_ledger_currency(scene["project"], "EUR")

    details = _multi_currency_details(exc_info)
    assert details["check"] == "unsupported_currency"
    assert details["currency"] == "EUR"
    assert details["project_currency"] == "TJS"


def test_all_four_write_paths_return_the_same_currency_code(scene):
    """Чор роҳи навишт -> ЯК код. Роҳи паҳлӯӣ намондааст."""
    company = scene["company"]
    project, code = scene["project"], scene["code_a"]
    accountant = scene["accountant"]
    codes: list[str] = []

    # 1. create_transaction — сатри мустақими ledger.
    with pytest.raises(err.BusinessRuleViolation) as exc_info:
        services_cost.create_transaction(
            company,
            actor=accountant.user,
            membership=accountant,
            project=project,
            cost_code=code,
            basis=_BASIS.ACTUAL,
            source_type=_SOURCE.MANUAL,
            transaction_date=TODAY,
            amount=Decimal("100.00"),
            currency="USD",
        )
    codes.append(_multi_currency_details(exc_info)["reason"])

    # 2. create_invoice — ҳуҷҷати қарз.
    with pytest.raises(err.BusinessRuleViolation) as exc_info:
        services_invoice.create_invoice(
            company,
            actor=accountant.user,
            membership=accountant,
            project=project,
            counterparty_name="Пудратчӣ",
            invoice_number=f"EXT-{_tag()}",
            invoice_date=TODAY,
            currency="USD",
        )
    codes.append(_multi_currency_details(exc_info)["reason"])

    # 3. create_payment — ҳаракати пул.
    with pytest.raises(err.BusinessRuleViolation) as exc_info:
        services_payment.create_payment(
            company,
            actor=accountant.user,
            membership=accountant,
            project=project,
            counterparty_name="Пудратчӣ",
            payment_date=TODAY,
            amount=Decimal("100.00"),
            currency="USD",
        )
    codes.append(_multi_currency_details(exc_info)["reason"])

    # 4. Тақсими пардохт — асъори пардохт ба асъори ҲИСОБНОМА намехонад.
    invoice = services_invoice.create_invoice(
        company,
        actor=accountant.user,
        membership=accountant,
        project=project,
        counterparty_name="Пудратчӣ",
        invoice_number=f"EXT-{_tag()}",
        invoice_date=TODAY,
        lines=[{"cost_code": code, "quantity": Decimal("1.000"), "unit_rate": Decimal("100.0000")}],
    )
    invoice.currency = "USD"
    invoice.save(update_fields=["currency", "updated_at"])
    with pytest.raises(err.BusinessRuleViolation) as exc_info:
        services_payment.create_payment(
            company,
            actor=accountant.user,
            membership=accountant,
            project=project,
            counterparty_name="Пудратчӣ",
            payment_date=TODAY,
            amount=Decimal("100.00"),
            currency="TJS",
            allocations=[{"invoice": invoice, "amount": Decimal("100.00")}],
        )
    details = _multi_currency_details(exc_info)
    codes.append(details["reason"])
    assert details["check"] == "payment_allocation_currency_mismatch"

    assert codes == ["multi_currency_unsupported"] * 4


def test_matching_currency_stays_untouched(scene):
    """Муҳофиз аз ислоҳи аз ҳад васеъ: асъори ЯКХЕЛА ҳеҷ хато намедиҳад."""
    assert services_cost.ensure_ledger_currency(scene["project"], "TJS") == "TJS"
    assert services_cost.ensure_ledger_currency(scene["project"], "tjs") == "TJS"
