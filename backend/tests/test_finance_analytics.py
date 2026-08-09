"""Phase 7.9 — analytics, огоҳиҳо ва ҳисоботҳои содиротии молия.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5/6) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: роҳҳои ``analytics/…`` ва
``reports/…`` дар ``apps/finance/urls.py`` ПЕШ аз ``router.urls`` сабт
шудаанд ва ``apps/common/api/urls_v1.py`` онҳоро бо префикси ``finance/``
васл мекунад. URLconf-и «шахсӣ» маҳз ҳамон тартибро намесанҷид, ки доми
Phase 4 буд (``analytics`` ҳамчун ``pk``).

*** РАҚАМҲО ДАСТӢ ҲИСОБ ШУДААНД ***

Ҳар тест қимати интизориро ҳамчун сатри аниқ менависад, на бо такрори
формулаи худи service — вагарна тест ва код якҷоя хато мешуданд.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import uuid
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.finance import services_analytics as analytics
from apps.finance import services_costcodes, services_reports
from apps.finance.models_budget import BudgetLine, ProjectBudget
from apps.finance.models_change_order import ChangeOrder
from apps.finance.models_contract import Commitment, ProjectContract
from apps.finance.models_cost import CostAllocation, ProjectCostTransaction
from apps.finance.models_invoice import PaymentRecord, VendorInvoice
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

PORTFOLIO_URL = "/api/v1/finance/analytics/portfolio/"
PROJECT_URL = "/api/v1/finance/analytics/project/"
BUDGET_URL = "/api/v1/finance/analytics/budget/"
COMMITMENTS_URL = "/api/v1/finance/analytics/commitments/"
ACTUALS_URL = "/api/v1/finance/analytics/actuals/"
INVOICES_URL = "/api/v1/finance/analytics/invoices/"
CASH_FLOW_URL = "/api/v1/finance/analytics/cash-flow/"
VARIANCE_URL = "/api/v1/finance/analytics/variance/"
CHANGE_ORDERS_URL = "/api/v1/finance/analytics/change-orders/"
ALERTS_URL = "/api/v1/finance/analytics/alerts/"
REPORTS_URL = "/api/v1/finance/reports/"

TODAY = dt.date(2026, 5, 15)
_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"F9{_SEQ['n']:05d}"


@pytest.fixture(autouse=True)
def _clean_cache():
    """Кэши portfolio дар байни тестҳо набояд «сироят» кунад."""
    cache.clear()
    yield
    cache.clear()


# =============================================================================
# Ёридиҳандаҳо — seed-и мустақими ORM (analytics ТАНҲО мехонад)
# =============================================================================
def _member(company, user, role="accountant"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, code=None, name="Осмон Резиденс") -> Project:
    return Project.objects.create(
        company=company, name=name, code=code or _tag(), status=Project.Status.ACTIVE
    )


def _cost_code(company, code=None):
    return services_costcodes.create_cost_code(
        company, code=code or _tag(), name=f"Хароҷоти {code or 'умумӣ'}"
    )


def _budget(company, project, *, total="0.00", changes="0.00", status=None) -> ProjectBudget:
    return ProjectBudget.objects.create(
        company=company,
        project=project,
        number=f"BUD-{_tag()}",
        name="Буҷети асосӣ",
        status=status or ProjectBudget.Status.APPROVED,
        total_budget=Decimal(total),
        approved_changes_total=Decimal(changes),
    )


def _budget_line(company, budget, code, *, amount="0.00", contingency="0.00", category=None):
    return BudgetLine.objects.create(
        company=company,
        budget=budget,
        cost_code=code,
        category=category,
        amount=Decimal(amount),
        contingency=Decimal(contingency),
        description="Сатри буҷет",
    )


def _commitment(
    company,
    project,
    code,
    *,
    original="0.00",
    current=None,
    released="0.00",
    source_type=Commitment.SourceType.PURCHASE_ORDER,
    status=Commitment.Status.ACTIVE,
    committed_at=None,
) -> Commitment:
    return Commitment.objects.create(
        company=company,
        project=project,
        cost_code=code,
        source_type=source_type,
        source_id=uuid.uuid4(),
        original_amount=Decimal(original),
        current_amount=Decimal(current if current is not None else original),
        released_amount=Decimal(released),
        status=status,
        committed_at=timezone.make_aware(dt.datetime.combine(TODAY, dt.time(9, 0))),
    )


def _txn(
    company,
    project,
    code,
    *,
    basis=ProjectCostTransaction.Basis.ACTUAL,
    amount="0.00",
    date=None,
    status=ProjectCostTransaction.Status.POSTED,
) -> ProjectCostTransaction:
    moment = timezone.now()
    return ProjectCostTransaction.objects.create(
        company=company,
        project=project,
        cost_code=code,
        source_type=ProjectCostTransaction.SourceType.MANUAL,
        basis=basis,
        transaction_date=date or TODAY,
        amount=Decimal(amount),
        status=status,
        posted_at=moment if status != ProjectCostTransaction.Status.PENDING else None,
    )


def _invoice(
    company,
    project=None,
    *,
    total="0.00",
    paid="0.00",
    status=VendorInvoice.Status.APPROVED,
    invoice_date=None,
    due_date=None,
    contract=None,
    counterparty="Таъминкунандаи ҶДММ",
) -> VendorInvoice:
    # ``ck_vendor_invoice_dates``: ``due_date >= invoice_date``. Ҳисобномаи
    # мӯҳлатгузашта бояд санаи худро ҳам дар гузашта дошта бошад.
    issued = invoice_date or (min(TODAY, due_date) if due_date else TODAY)
    return VendorInvoice.objects.create(
        company=company,
        project=project,
        counterparty_name=counterparty,
        contract=contract,
        number=f"INV-{_tag()}",
        invoice_number=f"S-{_tag()}",
        invoice_date=issued,
        due_date=due_date,
        subtotal=Decimal(total),
        total_amount=Decimal(total),
        paid_amount=Decimal(paid),
        status=status,
    )


def _payment(company, project=None, *, amount="1.00", date=None, status=None) -> PaymentRecord:
    return PaymentRecord.objects.create(
        company=company,
        project=project,
        counterparty_name="Таъминкунандаи ҶДММ",
        number=f"PAY-{_tag()}",
        payment_date=date or TODAY,
        amount=Decimal(amount),
        status=status or PaymentRecord.Status.POSTED,
    )


def _contract(company, project, *, value="0.00", status=None) -> ProjectContract:
    return ProjectContract.objects.create(
        company=company,
        project=project,
        counterparty_name="Пудратчии ҶДММ",
        contract_number=f"C-{_tag()}",
        number=f"CTR-{_tag()}",
        title="Корҳои бетонӣ",
        start_date=TODAY,
        original_value=Decimal(value),
        current_value=Decimal(value),
        status=status or ProjectContract.Status.ACTIVE,
    )


def _change_order(company, project, *, impact="0.00", status=None, change_type=None) -> ChangeOrder:
    return ChangeOrder.objects.create(
        company=company,
        project=project,
        number=f"CO-{_tag()}",
        title="Иловаи ҳаҷм",
        change_type=change_type or ChangeOrder.ChangeType.SCOPE_CHANGE,
        reason="Талаби фармоишгар",
        cost_impact=Decimal(impact),
        status=status or ChangeOrder.Status.APPROVED,
        effective_date=TODAY,
    )


def _scene(company):
    """Саҳнаи асосӣ: як лоиҳа бо буҷет 100 000, воқеӣ 40 000, ваъда 25 000.

    Рақамҳои интизорӣ (ДАСТӢ):

    * ``current_budget`` = 100 000 + 10 000 (CO) = 110 000
    * ``ETC`` (``budget_remaining``) = 110 000 − 40 000 = 70 000
    * ``EAC`` = 40 000 + 70 000 = 110 000
    * ``VAC`` = 110 000 − 110 000 = 0
    """
    project = _project(company, name="Лоиҳаи асосӣ")
    code = _cost_code(company)
    budget = _budget(company, project, total="100000.00", changes="10000.00")
    _budget_line(company, budget, code, amount="100000.00", contingency="5000.00")
    _commitment(company, project, code, original="30000.00", current="25000.00")
    _txn(company, project, code, basis=ProjectCostTransaction.Basis.ACTUAL, amount="40000.00")
    _txn(company, project, code, basis=ProjectCostTransaction.Basis.ACCRUAL, amount="7000.00")
    _txn(company, project, code, basis=ProjectCostTransaction.Basis.CASH, amount="15000.00")
    _invoice(company, project, total="40000.00", paid="15000.00")
    return project, code, budget


# =============================================================================
# 1. Портфел
# =============================================================================
def test_portfolio_reports_the_headline_numbers(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project, _code, budget = _scene(company)

    response = auth_client(viewer, company).get(PORTFOLIO_URL)

    assert response.status_code == 200, response.data
    row = response.data["projects"][0]
    assert row["project_id"] == str(project.pk)
    assert row["budget_id"] == str(budget.pk)
    assert row["total_budget"] == "100000.00"
    assert row["current_budget"] == "110000.00"
    assert row["committed"] == "25000.00"  # current(25 000) − released(0)
    assert row["accrual"] == "7000.00"
    assert row["actual"] == "40000.00"
    assert row["paid"] == "15000.00"  # ledger-и cash
    assert row["invoiced"] == "40000.00"
    assert row["invoice_paid"] == "15000.00"
    assert row["etc"] == "70000.00"
    assert row["eac"] == "110000.00"
    assert row["vac"] == "0.00"
    assert row["at_risk"] is False
    assert response.data["totals"]["projects"] == 1
    assert response.data["totals"]["projects_at_risk"] == 0


def test_portfolio_marks_a_project_at_risk_when_actual_passes_the_budget(
    make_company, make_user, auth_client
):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    code = _cost_code(company)
    _budget(company, project, total="10000.00")
    # 12 000 харҷ шуд -> ETC = max(10 000 − 12 000, 0) = 0, EAC = 12 000,
    # VAC = 10 000 − 12 000 = −2 000.
    _txn(company, project, code, amount="12000.00")

    response = auth_client(viewer, company).get(PORTFOLIO_URL)

    row = response.data["projects"][0]
    assert row["etc"] == "0.00"
    assert row["eac"] == "12000.00"
    assert row["vac"] == "-2000.00"
    assert row["variance_percent"] == "-20.00"
    assert row["at_risk"] is True
    assert response.data["totals"]["projects_at_risk"] == 1


def test_portfolio_never_shows_another_tenant(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    other, _owner2, _m2 = make_company(name="Дигар ҶДММ", slug="digar")
    viewer = make_user()
    _member(company, viewer)
    _scene(company)
    _scene(other)

    response = auth_client(viewer, company).get(PORTFOLIO_URL)

    assert len(response.data["projects"]) == 1
    assert response.data["totals"]["actual"] == "40000.00"


def test_portfolio_is_cached_and_says_so(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project, code, _budget = _scene(company)
    client = auth_client(viewer, company)

    first = client.get(PORTFOLIO_URL)
    assert first.data["cached"] is False

    # Рақами нав ба база меравад, вале ҷавоб то итмоми TTL ҲАМОН мемонад —
    # маҳз ин чизест, ки майдони ``cached`` ба клиент эълон мекунад.
    _txn(company, project, code, amount="1000.00")
    second = client.get(PORTFOLIO_URL)
    assert second.data["cached"] is True
    assert second.data["projects"][0]["actual"] == "40000.00"

    cache.clear()
    third = client.get(PORTFOLIO_URL)
    assert third.data["cached"] is False
    assert third.data["projects"][0]["actual"] == "41000.00"


def test_portfolio_query_count_does_not_grow_with_projects(
    make_company, django_assert_max_num_queries
):
    """Буҷети пурсиш СОБИТ аст — ҳамон чизе, ки ``project_rows`` ваъда медиҳад."""
    company, _owner, _m = make_company()
    code = _cost_code(company)
    for index in range(6):
        project = _project(company, name=f"Лоиҳаи {index}")
        budget = _budget(company, project, total="1000.00")
        _budget_line(company, budget, code, amount="1000.00")
        _commitment(company, project, code, original="100.00")
        _txn(company, project, code, amount="200.00")
        _invoice(company, project, total="200.00")

    query = analytics.build_query(company)
    with django_assert_max_num_queries(8):
        data = analytics.portfolio(query)
    assert len(data["projects"]) == 6


def test_analytics_requires_the_finance_view_permission(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    outsider = make_user()
    # ``sales_agent`` ҳеҷ коди ``finance.*`` надорад.
    _member(company, outsider, role="sales_agent")

    response = auth_client(outsider, company).get(PORTFOLIO_URL)

    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


# =============================================================================
# 2. Як лоиҳа
# =============================================================================
def test_project_analytics_requires_an_explicit_project(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)

    response = auth_client(viewer, company).get(PROJECT_URL)

    assert response.status_code == 400
    assert response.data["error"]["details"]["field"] == "project"


def test_project_analytics_rejects_a_foreign_project_with_404(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    other, _owner2, _m2 = make_company(name="Дигар ҶДММ", slug="digar")
    viewer = make_user()
    _member(company, viewer)
    foreign = _project(other)

    response = auth_client(viewer, company).get(PROJECT_URL, {"project": str(foreign.pk)})

    assert response.status_code == 404


def test_project_analytics_breaks_the_numbers_down_by_cost_code(
    make_company, make_user, auth_client
):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    concrete = _cost_code(company, code="01-BETON")
    steel = _cost_code(company, code="02-METALL")
    budget = _budget(company, project, total="30000.00")
    _budget_line(company, budget, concrete, amount="20000.00")
    _budget_line(company, budget, steel, amount="10000.00")
    _txn(company, project, concrete, amount="25000.00")
    _commitment(company, project, steel, original="4000.00")

    response = auth_client(viewer, company).get(PROJECT_URL, {"project": str(project.pk)})

    assert response.status_code == 200, response.data
    rows = {row["code"]: row for row in response.data["cost_codes"]}
    assert rows["01-BETON"]["budget"] == "20000.00"
    assert rows["01-BETON"]["actual"] == "25000.00"
    # ETC = max(20 000 − 25 000, 0) = 0 -> EAC = 25 000, VAC = −5 000.
    assert rows["01-BETON"]["eac"] == "25000.00"
    assert rows["01-BETON"]["vac"] == "-5000.00"
    assert rows["02-METALL"]["committed"] == "4000.00"
    assert response.data["project"]["project_id"] == str(project.pk)


# =============================================================================
# 3–9. Endpoint-ҳои боқимонда
# =============================================================================
def test_budget_analytics_groups_by_cost_code_and_category(make_company, make_user, auth_client):
    from apps.finance.models_foundation import CostCategory

    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    category = CostCategory.objects.create(
        company=company, code="MAT", name="Мавод", kind=CostCategory.Kind.MATERIAL
    )
    project = _project(company)
    code = _cost_code(company)
    budget = _budget(company, project, total="5000.00")
    _budget_line(company, budget, code, amount="5000.00", contingency="250.00", category=category)
    # Сатри буҷети DRAFT НАБОЯД ба план дохил шавад.
    draft = _budget(company, _project(company), total="9999.00", status=ProjectBudget.Status.DRAFT)
    _budget_line(company, draft, code, amount="9999.00")

    response = auth_client(viewer, company).get(BUDGET_URL)

    assert response.status_code == 200, response.data
    assert [row["code"] for row in response.data["by_category"]] == ["MAT"]
    assert response.data["by_category"][0]["budget"] == "5000.00"
    assert response.data["by_category"][0]["contingency"] == "250.00"
    assert response.data["by_cost_code"][0]["budget"] == "5000.00"
    assert [row["number"] for row in response.data["budgets"]] == [budget.number]


def test_commitment_analytics_splits_by_source_and_status(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    code = _cost_code(company)
    _commitment(company, project, code, original="1000.00", released="200.00")
    _commitment(
        company,
        project,
        code,
        original="500.00",
        source_type=Commitment.SourceType.CONTRACT,
        status=Commitment.Status.PARTIALLY_RELEASED,
        released="100.00",
    )
    # Бекоршуда ҳисоб НАМЕШАВАД.
    _commitment(company, project, code, original="9999.00", status=Commitment.Status.CANCELLED)

    response = auth_client(viewer, company).get(COMMITMENTS_URL)

    assert response.status_code == 200, response.data
    assert response.data["count"] == 2
    assert response.data["current_amount"] == "1500.00"
    assert response.data["released_amount"] == "300.00"
    assert response.data["open_amount"] == "1200.00"
    sources = {row["source_type"]: row for row in response.data["by_source"]}
    assert sources["purchase_order"]["open_amount"] == "800.00"
    assert sources["contract"]["open_amount"] == "400.00"


def test_actuals_analytics_ignores_the_other_two_bases(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    code = _cost_code(company)
    _txn(company, project, code, amount="1000.00", date=dt.date(2026, 4, 3))
    _txn(company, project, code, amount="500.00", date=dt.date(2026, 5, 4))
    _txn(company, project, code, basis=ProjectCostTransaction.Basis.CASH, amount="777.00")
    _txn(company, project, code, basis=ProjectCostTransaction.Basis.ACCRUAL, amount="888.00")

    response = auth_client(viewer, company).get(ACTUALS_URL)

    assert response.status_code == 200, response.data
    assert response.data["total"] == "1500.00"
    assert response.data["count"] == 2
    months = {str(row["month"]): row["total"] for row in response.data["by_month"]}
    assert months["2026-04-01"] == "1000.00"
    assert months["2026-05-01"] == "500.00"


def test_invoice_analytics_counts_overdue_and_outstanding(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    _invoice(company, project, total="1000.00", paid="400.00", due_date=dt.date(2026, 1, 1))
    _invoice(company, project, total="2000.00", paid="0.00", due_date=dt.date(2030, 1, 1))
    _invoice(company, project, total="300.00", status=VendorInvoice.Status.SUBMITTED)

    response = auth_client(viewer, company).get(INVOICES_URL, {"date_to": "2026-12-31"})

    assert response.status_code == 200, response.data
    assert response.data["invoiced"] == "3000.00"  # submitted ҳисоб намешавад
    assert response.data["paid"] == "400.00"
    assert response.data["outstanding"] == "2600.00"
    assert response.data["unapproved_count"] == 1
    # ``today`` -и дархост воқеист (2026-08+), пас ҳарду мӯҳлат гузаштаанд?
    # Не: 2030 ҳанӯз пеш аст — танҳо якто.
    assert response.data["overdue_count"] == 1
    assert response.data["overdue_outstanding"] == "600.00"
    # Танҳо ҳолатҳои ТАСДИҚШУДА ҳисоб мешаванд — ``submitted`` не.
    assert response.data["without_purchase_order"] == 2


def test_cash_flow_keeps_the_three_lines_separate(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    _invoice(
        company,
        project,
        total="1000.00",
        paid="250.00",
        invoice_date=dt.date(2026, 3, 10),
        due_date=dt.date(2026, 4, 10),
    )
    _payment(company, project, amount="250.00", date=dt.date(2026, 4, 20))

    response = auth_client(viewer, company).get(CASH_FLOW_URL)

    assert response.status_code == 200, response.data
    months = {str(row["month"]): row for row in response.data["months"]}
    assert months["2026-03-01"]["invoiced"] == "1000.00"
    assert months["2026-04-01"]["due"] == "750.00"
    assert months["2026-04-01"]["paid"] == "250.00"
    assert response.data["invoiced"] == "1000.00"
    assert response.data["paid"] == "250.00"


def test_variance_orders_the_worst_project_first(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    code = _cost_code(company)
    healthy = _project(company, code="OK", name="Солим")
    _budget(company, healthy, total="10000.00")
    _txn(company, healthy, code, amount="1000.00")
    sick = _project(company, code="BAD", name="Хатарнок")
    _budget(company, sick, total="10000.00")
    _txn(company, sick, code, amount="15000.00")

    response = auth_client(viewer, company).get(VARIANCE_URL)

    assert response.status_code == 200, response.data
    assert response.data["projects"][0]["project_name"] == "Хатарнок"
    assert response.data["projects"][0]["vac"] == "-5000.00"
    assert response.data["high_variance_projects"] == [str(sick.pk)]
    assert response.data["threshold_percent"] == "10.00"


def test_change_order_analytics_splits_by_type_and_status(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    _change_order(company, project, impact="5000.00", status=ChangeOrder.Status.IMPLEMENTED)
    _change_order(
        company,
        project,
        impact="-1000.00",
        status=ChangeOrder.Status.SUBMITTED,
        change_type=ChangeOrder.ChangeType.QUANTITY_CHANGE,
    )

    response = auth_client(viewer, company).get(CHANGE_ORDERS_URL)

    assert response.status_code == 200, response.data
    assert response.data["count"] == 2
    assert response.data["cost_impact"] == "4000.00"
    assert response.data["applied_count"] == 1
    assert response.data["applied_cost_impact"] == "5000.00"
    types = {row["change_type"]: row["cost_impact"] for row in response.data["by_type"]}
    assert types["scope_change"] == "5000.00"
    assert types["quantity_change"] == "-1000.00"


# =============================================================================
# 10. Огоҳиҳо — ҳар нӯҳ навъ
# =============================================================================
def _alerts(client, **params):
    response = client.get(ALERTS_URL, params)
    assert response.status_code == 200, response.data
    return response.data


def test_alert_budget_overrun_and_high_variance(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    code = _cost_code(company)
    _budget(company, project, total="10000.00")
    _txn(company, project, code, amount="13000.00")

    data = _alerts(auth_client(viewer, company))

    codes = {row["code"] for row in data["alerts"]}
    assert analytics.ALERT_BUDGET_OVERRUN in codes
    assert analytics.ALERT_HIGH_VARIANCE in codes
    overrun = next(row for row in data["alerts"] if row["code"] == analytics.ALERT_BUDGET_OVERRUN)
    assert overrun["overrun"] == "3000.00"
    assert overrun["usage_percent"] == "130.00"


def test_alert_overdue_and_unapproved_and_missing_po_invoices(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    _invoice(company, project, total="1000.00", paid="100.00", due_date=dt.date(2026, 1, 5))
    _invoice(company, project, total="500.00", status=VendorInvoice.Status.SUBMITTED)

    data = _alerts(auth_client(viewer, company))
    by_code = data["by_code"]

    assert by_code[analytics.ALERT_OVERDUE_INVOICE] == 1
    assert by_code[analytics.ALERT_UNAPPROVED_INVOICE] == 1
    # Ҳисобномаи тасдиқшудаи бе PO ва бе шартнома — огоҳии ``info``.
    assert by_code[analytics.ALERT_INVOICE_WITHOUT_PO] == 1
    overdue = next(row for row in data["alerts"] if row["code"] == analytics.ALERT_OVERDUE_INVOICE)
    assert overdue["outstanding"] == "900.00"
    assert overdue["days_overdue"] > 0


def test_alert_fully_paid_invoice_is_not_overdue(make_company, make_user, auth_client):
    """Ҳисобномаи ПУРРА пардохтшуда мӯҳлат надорад — доми `due_date < today`."""
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    _invoice(
        company,
        _project(company),
        total="1000.00",
        paid="1000.00",
        status=VendorInvoice.Status.PAID,
        due_date=dt.date(2026, 1, 5),
    )

    data = _alerts(auth_client(viewer, company))

    assert data["by_code"][analytics.ALERT_OVERDUE_INVOICE] == 0


def test_alert_purchase_order_without_receipt(make_company, make_user, auth_client):
    from apps.procurement.models_orders import PurchaseOrder
    from apps.procurement.models_suppliers import Supplier
    from apps.warehouse.models_stock import Warehouse

    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    supplier = Supplier.objects.create(
        company=company, supplier_code=f"SUP-{_tag()}", legal_name="Металл ҶДММ"
    )
    warehouse = Warehouse.objects.create(company=company, code=f"WH{_tag()}", name="Анбор")
    PurchaseOrder.objects.create(
        company=company,
        number=f"PO-{_tag()}",
        supplier=supplier,
        warehouse=warehouse,
        status=PurchaseOrder.Status.ISSUED,
        total_amount=Decimal("5000.00"),
    )

    data = _alerts(auth_client(viewer, company))

    assert data["by_code"][analytics.ALERT_PO_WITHOUT_RECEIPT] == 1


def test_alert_commitment_beyond_the_budget_line(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    code = _cost_code(company)
    budget = _budget(company, project, total="1000.00")
    _budget_line(company, budget, code, amount="1000.00")
    _commitment(company, project, code, original="1500.00")

    data = _alerts(auth_client(viewer, company))

    row = next(r for r in data["alerts"] if r["code"] == analytics.ALERT_COMMITMENT_BEYOND_BUDGET)
    assert row["budget"] == "1000.00"
    assert row["committed"] == "1500.00"
    assert row["excess"] == "500.00"


def test_alert_unallocated_cost(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    code = _cost_code(company)
    txn = _txn(company, project, code, amount="1000.00")
    CostAllocation.objects.create(
        company=company, transaction=txn, cost_code=code, amount=Decimal("400.00")
    )

    data = _alerts(auth_client(viewer, company))

    row = next(r for r in data["alerts"] if r["code"] == analytics.ALERT_UNALLOCATED_COST)
    assert row["unallocated"] == "600.00"


def test_alert_contract_nearing_its_limit(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    viewer = make_user()
    _member(company, viewer)
    project = _project(company)
    contract = _contract(company, project, value="10000.00")
    _invoice(company, project, total="9500.00", contract=contract)
    # Шартномаи дуюм ҳанӯз дур аст — набояд огоҳӣ диҳад.
    calm = _contract(company, project, value="10000.00")
    _invoice(company, project, total="1000.00", contract=calm)

    data = _alerts(auth_client(viewer, company))

    rows = [r for r in data["alerts"] if r["code"] == analytics.ALERT_CONTRACT_NEARING_LIMIT]
    assert [r["contract_id"] for r in rows] == [str(contract.pk)]
    assert rows[0]["usage_percent"] == "95.00"


def test_alerts_are_tenant_scoped(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    other, _owner2, _m2 = make_company(name="Дигар ҶДММ", slug="digar")
    viewer = make_user()
    _member(company, viewer)
    project = _project(other)
    code = _cost_code(other)
    _budget(other, project, total="1000.00")
    _txn(other, project, code, amount="9000.00")

    data = _alerts(auth_client(viewer, company))

    assert data["count"] == 0


# =============================================================================
# 11. Ҳисоботҳо — CSV, XLSX ва formula injection
# =============================================================================
def _csv_rows(response) -> list[list[str]]:
    return list(csv.reader(io.StringIO(response.content.decode("utf-8-sig"))))


def test_report_catalog_lists_all_ten_reports(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    accountant = make_user()
    _member(company, accountant)

    response = auth_client(accountant, company).get(REPORTS_URL)

    assert response.status_code == 200, response.data
    slugs = {row["slug"] for row in response.data["reports"]}
    assert slugs == set(services_reports.REPORT_SLUGS)
    assert len(slugs) == 10
    assert response.data["formats"] == ["csv", "xlsx"]


def test_invoice_register_csv_has_the_real_numbers(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    accountant = make_user()
    _member(company, accountant)
    project = _project(company, code="PRJ-CSV")
    _invoice(company, project, total="1250.50", paid="250.50")

    response = auth_client(accountant, company).get(f"{REPORTS_URL}invoice_register/")

    assert response.status_code == 200
    assert response["Content-Type"] == "text/csv"
    assert "attachment" in response["Content-Disposition"]
    rows = _csv_rows(response)
    assert rows[0][0] == "project_code"
    assert rows[1][0] == "PRJ-CSV"
    assert rows[1][rows[0].index("total_amount")] == "1250.50"
    assert rows[1][rows[0].index("outstanding_amount")] == "1000.00"


def test_report_neutralises_formula_injection_in_csv(make_company, make_user, auth_client):
    """Матни корбар, ки бо ``=`` сар мешавад, дар Excel формула НАМЕШАВАД."""
    company, _owner, _m = make_company()
    accountant = make_user()
    _member(company, accountant)
    _invoice(
        company,
        _project(company),
        total="10.00",
        counterparty='=HYPERLINK("http://evil","click")',
    )

    response = auth_client(accountant, company).get(f"{REPORTS_URL}invoice_register/")

    rows = _csv_rows(response)
    cell = rows[1][rows[0].index("counterparty")]
    assert cell.startswith("'=")
    assert not cell.startswith("=")


def test_report_neutralises_formula_injection_in_xlsx(make_company, make_user, auth_client):
    from openpyxl import load_workbook

    company, _owner, _m = make_company()
    accountant = make_user()
    _member(company, accountant)
    _invoice(company, _project(company), total="10.00", counterparty="-2+3+cmd|' /C calc'!A0")

    response = auth_client(accountant, company).get(
        f"{REPORTS_URL}invoice_register/", {"format": "xlsx"}
    )

    assert response.status_code == 200
    assert response["Content-Type"].endswith("spreadsheetml.sheet")
    sheet = load_workbook(io.BytesIO(response.content)).active
    header = [cell.value for cell in sheet[1]]
    row = list(sheet[2])
    cell = row[header.index("counterparty")]
    assert cell.data_type != "f"  # НЕ формула
    assert str(cell.value).startswith("'-")


def test_budget_vs_actual_report_matches_the_dashboard(make_company, make_user, auth_client):
    """Файл ва экран як рақам медиҳанд — ҳамон ``project_rows``."""
    company, _owner, _m = make_company()
    accountant = make_user()
    _member(company, accountant)
    _scene(company)
    client = auth_client(accountant, company)

    api = client.get(PORTFOLIO_URL).data["projects"][0]
    report = _csv_rows(client.get(f"{REPORTS_URL}budget_vs_actual/"))

    header, row = report[0], report[1]
    assert row[header.index("current_budget")] == api["current_budget"]
    assert row[header.index("actual")] == api["actual"]
    assert row[header.index("eac")] == api["eac"]
    assert row[header.index("vac")] == api["vac"]


def test_report_export_needs_its_own_permission(make_company, make_user, auth_client):
    """``finance.view`` барои дидан бас аст, вале барои содирот НЕ."""
    company, _owner, _m = make_company()
    engineer = make_user()
    _member(company, engineer, role="engineer")
    client = auth_client(engineer, company)

    assert client.get(PORTFOLIO_URL).status_code == 200
    denied = client.get(f"{REPORTS_URL}invoice_register/")
    assert denied.status_code == 403
    assert denied.data["error"]["details"]["required_permission"] == "finance.export"


def test_report_rejects_an_unknown_slug_and_format(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    accountant = make_user()
    _member(company, accountant)
    client = auth_client(accountant, company)

    missing = client.get(f"{REPORTS_URL}not_a_report/")
    assert missing.status_code == 404
    assert "project_budget" in missing.data["error"]["details"]["allowed"]

    bad_format = client.get(f"{REPORTS_URL}invoice_register/", {"format": "pdf"})
    assert bad_format.status_code == 400
    assert bad_format.data["error"]["details"]["field"] == "format"


def test_report_is_tenant_scoped(make_company, make_user, auth_client):
    company, _owner, _m = make_company()
    other, _owner2, _m2 = make_company(name="Дигар ҶДММ", slug="digar")
    accountant = make_user()
    _member(company, accountant)
    _invoice(other, _project(other), total="99999.00")
    _invoice(company, _project(company), total="10.00")

    rows = _csv_rows(auth_client(accountant, company).get(f"{REPORTS_URL}invoice_register/"))

    assert len(rows) == 2  # сарлавҳа + як сатр
    assert "99999.00" not in rows[1]


def test_payment_register_masks_the_bank_reference(make_company, make_user, auth_client):
    """Реквизити бонкӣ дар файли содирот низ НИҚОБ мемонад."""
    company, _owner, _m = make_company()
    accountant = make_user()
    _member(company, accountant)
    payment = _payment(company, _project(company), amount="500.00")
    payment.payment_reference = "TJ0000111122223333"
    payment.save(update_fields=["payment_reference"])

    rows = _csv_rows(auth_client(accountant, company).get(f"{REPORTS_URL}payment_register/"))

    cell = rows[1][rows[0].index("payment_reference")]
    assert "0000111122223333" not in cell
    assert cell != "TJ0000111122223333"


def test_every_report_slug_renders_in_both_formats(make_company, make_user, auth_client):
    """Ҳар даҳ ҳисобот бояд ҳам CSV ҳам XLSX диҳад — сарлавҳа ҳатман ҳаст."""
    company, _owner, _m = make_company()
    accountant = make_user()
    _member(company, accountant)
    _scene(company)
    client = auth_client(accountant, company)

    for slug in services_reports.REPORT_SLUGS:
        for fmt in services_reports.FORMATS:
            response = client.get(f"{REPORTS_URL}{slug}/", {"format": fmt})
            assert response.status_code == 200, (slug, fmt, response.content[:200])
            assert response.content
