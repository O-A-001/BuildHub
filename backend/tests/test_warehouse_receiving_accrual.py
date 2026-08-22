"""Занҷири «қабули мол -> хароҷоти лоиҳа» (GRN -> accrual).

*** ЧАРО ИН ФАЙЛ ЛОЗИМ ШУД ***

``apps/finance/services_cost.accrue_from_goods_receipt`` аз рӯзи сохта шуданаш
мавҷуд буд ва идемпотентӣ ҳам буд, вале ҳеҷ кас ОНРО ДАЪВАТ НАМЕКАРД: дар
тамоми ``apps/`` танҳо ду истинод буд — фармони seed ва
``tests/test_finance_cost.py``. Яъне дар системаи зинда мол қабул мешуд, ба
ledger-и захира медаромад ва хароҷоти лоиҳа ҲЕҶ ГОҲ сохта намешуд. Тестҳои
``test_finance_cost.py`` инро намедиданд, зеро онҳо худашон функсияро
даъват мекарданд — яъне қобилияти функсияро месанҷиданд, на ВАСЛИ онро.

Маҳз аз ин сабаб ин ҷо ҳеҷ ҷо ``accrue_from_goods_receipt`` даъват НАМЕШАВАД:
тест танҳо ``post_receipt``/``reverse_receipt``-ро мезанад ва натиҷаро дар
ledger-и молия месанҷад. Агар касе рӯзе васлро аз ``services_receiving``
барорад, маҳз ин файл сурх мешавад.

*** ЧАРО ӮҲДАДОРӢ (commitment) БО КОДИ ХАРОҶОТ ДАСТӢ СОХТА МЕШАВАД ***

``_receipt_cost_code`` коди хароҷотро аз ӯҳдадории ҳамон PO мегирад, вале
``sync_purchase_order_commitment`` ҳеҷ гоҳ ``cost_code`` намедиҳад (дар
``apps/procurement`` умуман майдони коди хароҷот НЕСТ). Барои ҳамин саҳна
ӯҳдадориро ошкоро бо код месозад — ҳамон ҳолати ширкати ДУРУСТ танзимшуда.
Ҳолати баръакс (бе код) дар ``test_receipt_without_cost_code_still_posts``
сабт шудааст: он ҳуҷҷати рафтори ҷорист, на орзу.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.finance import services_commitment, services_cost, services_costcodes
from apps.finance.models_contract import Commitment
from apps.finance.models_cost import ProjectCostTransaction
from apps.procurement import services_orders, services_suppliers
from apps.procurement.models_foundation import ProcurementSettings
from apps.procurement.models_orders import PurchaseOrder
from apps.projects.models import Project
from apps.warehouse import services_receiving
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_receiving import GoodsReceipt
from apps.warehouse.models_stock import Warehouse

pytestmark = [pytest.mark.django_db]

_BASIS = ProjectCostTransaction.Basis
_SOURCE = ProjectCostTransaction.SourceType


def _accruals(receipt):
    """Ҳамаи сатрҳои accrual-и ҳамин GRN — сторношуда низ."""
    return ProjectCostTransaction.objects.filter(
        source_type=_SOURCE.GOODS_RECEIPT, source_id=receipt.pk, basis=_BASIS.ACCRUAL
    )


def _build_order(company, owner, project, *, quantity="10", unit_price="100.0000"):
    """PO-и issued бо як сатр + ҳамаи феҳристи заминавии он."""
    ProcurementSettings.objects.create(company=company)
    unit = UnitOfMeasure.objects.create(
        company=company, code="kg", name="кг", category=UnitOfMeasure.Category.MASS
    )
    material = Material.objects.create(
        company=company,
        sku="CEM-001",
        name="Семент",
        base_unit=unit,
        status=Material.Status.ACTIVE,
    )
    warehouse = Warehouse.objects.create(company=company, code="WH1", name="Анбори марказӣ")
    supplier = services_suppliers.create_supplier(
        company, actor=owner, legal_name="Металл Сервис ҶДММ", tax_id=""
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
                "quantity": Decimal(quantity),
                "unit": unit,
                "unit_price": Decimal(unit_price),
            }
        ],
    )
    order.status = PurchaseOrder.Status.ISSUED
    order.save(update_fields=["status", "updated_at"])
    return order, material, warehouse


def _receive(company, owner, order, material, warehouse, *, quantity="10"):
    """GRN-и ``received`` — то пост як қадам мемонад."""
    receipt = services_receiving.create_receipt(
        company,
        actor=owner,
        warehouse=warehouse,
        order=order,
        lines=[
            {
                "material": material,
                "quantity_received": Decimal(quantity),
                "order_line": order.lines.get(),
            }
        ],
    )
    return services_receiving.receive_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )


@pytest.fixture
def scene(make_company):
    """Ширкат + лоиҳа + коди хароҷот + PO-и issued бо ӯҳдадории кододор."""
    company, owner, _ = make_company()
    project = Project.objects.create(company=company, name="Осмон Резиденс", code="PRJ1")
    code = services_costcodes.create_cost_code(company, code="04.10", name="Масолеҳи сохтмонӣ")
    order, material, warehouse = _build_order(company, owner, project)
    services_commitment.create_for_source(
        company,
        project=project,
        source_type=Commitment.SourceType.PURCHASE_ORDER,
        source_id=order.pk,
        amount=order.total_amount,
        currency=order.currency,
        cost_code=code,
        actor=owner,
    )
    return {
        "company": company,
        "owner": owner,
        "project": project,
        "code": code,
        "order": order,
        "material": material,
        "warehouse": warehouse,
    }


# =============================================================================
# P0-1: пости GRN бояд хароҷот созад
# =============================================================================
def test_posting_receipt_creates_project_accrual(scene):
    """Пости GRN худаш хароҷоти лоиҳаро месозад — бе ягон даъвати дастӣ."""
    company, owner = scene["company"], scene["owner"]
    receipt = _receive(company, owner, scene["order"], scene["material"], scene["warehouse"])

    posted = services_receiving.post_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )

    assert posted.status == GoodsReceipt.Status.POSTED
    accrual = _accruals(posted).get()
    # 10 кг × 100.0000 = 1 000.00 — миқдори ҚАБУЛШУДА, на фармоишшуда.
    assert accrual.amount == Decimal("1000.00")
    assert accrual.status == ProjectCostTransaction.Status.POSTED
    assert accrual.cost_code_id == scene["code"].pk
    assert accrual.project_id == scene["project"].pk
    assert services_cost.project_cost_summary(scene["project"])["accrual"] == "1000.00"


def test_reposting_receipt_never_doubles_the_accrual(scene):
    """Пости такрорӣ 409 медиҳад ва сатри accrual-и ДУЮМ намесозад."""
    company, owner = scene["company"], scene["owner"]
    receipt = _receive(company, owner, scene["order"], scene["material"], scene["warehouse"])
    posted = services_receiving.post_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )

    with pytest.raises(err.GoodsReceiptAlreadyPosted):
        services_receiving.post_receipt(posted, actor=owner, expected_version=posted.row_version)

    assert _accruals(posted).count() == 1
    assert services_cost.project_cost_summary(scene["project"])["accrual"] == "1000.00"


def test_reversing_receipt_releases_the_accrual(scene):
    """Сторнои GRN хароҷотро низ бармегардонад.

    Бе ин, моли БАРГАРДОНИДАШУДА дар хароҷоти лоиҳа абадӣ мемонд: ledger-и
    захира тоза мешуд, ledger-и молия — не.
    """
    company, owner = scene["company"], scene["owner"]
    receipt = _receive(company, owner, scene["order"], scene["material"], scene["warehouse"])
    posted = services_receiving.post_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )
    assert services_cost.project_cost_summary(scene["project"])["accrual"] == "1000.00"

    reversed_receipt = services_receiving.reverse_receipt(
        posted,
        actor=owner,
        reason="Мол нодуруст ҳисоб шуд",
        expected_version=posted.row_version,
    )

    assert reversed_receipt.status == GoodsReceipt.Status.REVERSED
    accrual = _accruals(posted).get()
    # Сатр дар ledger МЕМОНАД — сторно шудааст, ҳазф не.
    assert accrual.status == ProjectCostTransaction.Status.REVERSED
    assert accrual.reversed_by is not None
    assert accrual.reversed_by.amount == Decimal("-1000.00")
    assert services_cost.project_cost_summary(scene["project"])["accrual"] == "0.00"


def test_reversal_is_idempotent_for_the_cost_ledger(scene):
    """Даъвати такрории сторно (баъди 409-и худи GRN) сатри сеюм намесозад."""
    company, owner = scene["company"], scene["owner"]
    receipt = _receive(company, owner, scene["order"], scene["material"], scene["warehouse"])
    posted = services_receiving.post_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )
    reversed_receipt = services_receiving.reverse_receipt(
        posted, actor=owner, reason="хато", expected_version=posted.row_version
    )

    with pytest.raises(err.InvalidStatusTransition):
        services_receiving.reverse_receipt(
            reversed_receipt,
            actor=owner,
            reason="хато",
            expected_version=reversed_receipt.row_version,
        )

    # Як accrual + як сатри баръакс = 2; сатри сеюм маънои сторнои дукарата.
    assert (
        ProjectCostTransaction.objects.filter(
            project=scene["project"], basis=_BASIS.ACCRUAL
        ).count()
        == 2
    )
    assert services_cost.project_cost_summary(scene["project"])["accrual"] == "0.00"


# =============================================================================
# Ҳолатҳое, ки accrual САХТ НАБОЯД созад — ва пости анборро НАБОЯД банданд
# =============================================================================
def test_receipt_without_project_posts_without_accrual(make_company):
    """Хариди хоҷагии умумӣ (PO-и белоиҳа) хароҷоти лоиҳа намесозад."""
    company, owner, _ = make_company()
    order, material, warehouse = _build_order(company, owner, None)
    receipt = _receive(company, owner, order, material, warehouse)

    posted = services_receiving.post_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )

    assert posted.status == GoodsReceipt.Status.POSTED
    assert not _accruals(posted).exists()


def test_receipt_without_cost_code_still_posts(make_company):
    """*** ҲУҶҶАТИ КАМБУДИИ БОҚИМОНДА ***

    Агар ӯҳдадории PO коди хароҷот надошта бошад (яъне ҲАМАИ PO-ҳои ҷорӣ, зеро
    ``sync_purchase_order_commitment`` онро намедиҳад), accrual сохта
    НАМЕШАВАД — вале қабули мол ба ҳар ҳол пост мешавад. Пости анбор далели
    ҶИСМОНИСТ: рад кардани он аз сабаби нотанзимии феҳристи молия молро аз
    ledger-и захира берун мемонд, ки хеле бадтар аст. Ин интихоб ошкоро
    санҷида мешавад, то ҳеҷ кас онро тасодуфан «ислоҳ» накунад.
    """
    company, owner, _ = make_company()
    project = Project.objects.create(company=company, name="Лоиҳа", code="PRJ2")
    order, material, warehouse = _build_order(company, owner, project)
    services_commitment.create_for_source(
        company,
        project=project,
        source_type=Commitment.SourceType.PURCHASE_ORDER,
        source_id=order.pk,
        amount=order.total_amount,
        currency=order.currency,
        actor=owner,
    )
    receipt = _receive(company, owner, order, material, warehouse)

    posted = services_receiving.post_receipt(
        receipt, actor=owner, expected_version=receipt.row_version
    )

    assert posted.status == GoodsReceipt.Status.POSTED
    assert not _accruals(posted).exists()
