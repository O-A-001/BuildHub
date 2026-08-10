"""Гейти ``seed_project_finance`` — намоиши молия дар базаи ТОЗА кор кунад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

Сиди намоишӣ ягона ҷоест, ки ҳамаи сервисҳои Phase 7-ро дар ЯК занҷир пай дар
пай даъват мекунад: буҷет -> шартнома -> ӯҳдадорӣ -> ҳисобнома -> пардохт ->
ledger -> фармоиши тағйирот -> пешбинӣ. Агар ягон гузариш вайрон шавад (масалан
``ensure_decision_guards`` муаллифро манъ кунад ё ``apply_change_order`` буҷети
тасдиқшударо наёбад), маҳз ин ҷо аввал маълум мешавад — на дар браузери
демонстратсия.

Чор кафолати мушаххас мустаҳкам мешавад:

1. буҷети ТАСДИҚШУДА бо сатрҳо ҳаст (бе он на CO, на пешбинӣ маъно надорад);
2. ҳисобномаҳо дар ҳолатҳои ГУНОГУНанд — ``partially_paid``/``paid`` ҳосилаанд
   ва танҳо аз пости пардохти воқеӣ меоянд;
3. ҷамъбасти хароҷот СЕ ченаки ҷудо дорад (``accrual``/``actual``/``cash``) —
   ҳимоя аз ҳисоби дукарата;
4. иҷрои ДУЮМ чизи нав НАМЕСОЗАД.
"""

from __future__ import annotations

from decimal import Decimal
from io import StringIO

import pytest
from django.core.management import call_command

from apps.companies.models import Company
from apps.finance import services_cost
from apps.finance.models import (
    ChangeOrder,
    Commitment,
    CostCode,
    Estimate,
    PaymentRecord,
    ProjectBudget,
    ProjectContract,
    ProjectCostTransaction,
    ProjectForecast,
    ProjectForecastSnapshot,
    VendorInvoice,
)
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

DEMO_SLUG = "demo"
PROJECT_CODE = "PRJ-DEMO"


def _seed_foundation() -> None:
    call_command("seed_foundation", "--demo", stdout=StringIO(), stderr=StringIO())


def _seed_finance() -> str:
    out = StringIO()
    call_command("seed_project_finance", "--demo", stdout=out, stderr=StringIO())
    return out.getvalue()


@pytest.fixture
def seeded():
    """Базаи тоза -> пойдевор -> молия. Ҳамаи тестҳо аз ҳамин нуқта оғоз мешаванд."""
    _seed_foundation()
    _seed_finance()
    company = Company.objects.get(slug=DEMO_SLUG)
    project = Project.objects.for_company(company).get(code=PROJECT_CODE)
    return company, project


def _counts(company) -> dict[str, int]:
    """Аксбардории шумораи сатрҳо — асоси санҷиши идемпотентӣ."""
    return {
        "cost_codes": CostCode.objects.for_company(company).count(),
        "estimates": Estimate.objects.for_company(company).count(),
        "budgets": ProjectBudget.objects.for_company(company).count(),
        "contracts": ProjectContract.objects.for_company(company).count(),
        "commitments": Commitment.objects.for_company(company).count(),
        "invoices": VendorInvoice.objects.for_company(company).count(),
        "payments": PaymentRecord.objects.for_company(company).count(),
        "cost_transactions": ProjectCostTransaction.objects.for_company(company).count(),
        "change_orders": ChangeOrder.objects.for_company(company).count(),
        "forecasts": ProjectForecast.objects.for_company(company).count(),
        "snapshots": ProjectForecastSnapshot.objects.for_company(company).count(),
    }


def test_seed_creates_an_approved_budget_with_lines(seeded) -> None:
    company, project = seeded

    approved = (
        ProjectBudget.objects.for_company(company)
        .filter(project=project, status=ProjectBudget.Status.APPROVED)
        .first()
    )
    assert approved is not None, "сид бояд буҷети ТАСДИҚШУДА созад"
    assert approved.lines.count() == 10
    assert approved.total_budget > Decimal("0.00")
    # Версияи дуюм ҲАТМист: саҳифаи versions бе он холӣ мемонад.
    assert ProjectBudget.objects.for_company(company).filter(project=project).count() == 2
    # Фармоиши тағйироти татбиқшуда буҷети ҶОРӢро аз буҷети АСЛӢ ҷудо мекунад.
    assert approved.approved_changes_total > Decimal("0.00")
    assert approved.current_total > approved.total_budget


def test_seed_creates_invoices_in_distinct_states(seeded) -> None:
    company, _project = seeded

    statuses = sorted(VendorInvoice.objects.for_company(company).values_list("status", flat=True))
    assert statuses == sorted(
        [
            VendorInvoice.Status.DRAFT,
            VendorInvoice.Status.SUBMITTED,
            VendorInvoice.Status.APPROVED,
            VendorInvoice.Status.PARTIALLY_PAID,
            VendorInvoice.Status.PAID,
        ]
    )

    # ``partially_paid`` бояд ҲАҚИҚАТАН қисман бошад — на танҳо ном.
    partial = VendorInvoice.objects.for_company(company).get(
        status=VendorInvoice.Status.PARTIALLY_PAID
    )
    assert Decimal("0.00") < partial.paid_amount < partial.total_amount

    paid = VendorInvoice.objects.for_company(company).get(status=VendorInvoice.Status.PAID)
    assert paid.paid_amount == paid.total_amount

    # Се пардохти ПОСТШУДА — ҳолати ҳосила танҳо аз онҳо меояд.
    posted = PaymentRecord.objects.for_company(company).filter(status=PaymentRecord.Status.POSTED)
    assert posted.count() == 3


def test_seed_cost_summary_has_three_separate_measures(seeded) -> None:
    company, project = seeded

    summary = services_cost.project_cost_summary(project)
    # Ҳеҷ калиди «ҷамъи умумӣ» нест — ниг. ``project_cost_summary``.
    assert "total" not in summary
    for measure in ("accrual", "actual", "cash"):
        assert Decimal(summary[measure]) > Decimal("0.00"), f"ченаки {measure} холӣ аст"
    # Се ченак се рақами ГУНОГУНанд: агар ду ҳамхел мешуданд, эҳтимоли зиёд
    # як ҳодиса ду бор ба ledger рафтааст.
    assert len({summary["accrual"], summary["actual"], summary["cash"]}) == 3

    bases = set(
        ProjectCostTransaction.objects.for_company(company)
        .filter(project=project, status=ProjectCostTransaction.Status.POSTED)
        .values_list("basis", flat=True)
    )
    assert bases == {
        ProjectCostTransaction.Basis.ACCRUAL,
        ProjectCostTransaction.Basis.ACTUAL,
        ProjectCostTransaction.Basis.CASH,
    }


def test_seed_creates_the_full_phase7_chain(seeded) -> None:
    company, project = seeded

    counts = _counts(company)
    assert counts["cost_codes"] == 20
    # Дарахти сесатҳа: реша (0), зеркод (1) ва зер-зеркод (2).
    assert sorted(set(CostCode.objects.for_company(company).values_list("depth", flat=True))) == [
        0,
        1,
        2,
    ]
    assert counts["estimates"] == 2
    kinds = set(Estimate.objects.for_company(company).values_list("kind", flat=True))
    assert kinds == {Estimate.Kind.ESTIMATE, Estimate.Kind.BOQ}

    assert counts["contracts"] == 2
    assert (
        ProjectContract.objects.for_company(company)
        .filter(status__in=[ProjectContract.Status.APPROVED, ProjectContract.Status.ACTIVE])
        .exists()
    )
    assert counts["commitments"] == 3
    assert counts["change_orders"] == 2
    assert (
        ChangeOrder.objects.for_company(company)
        .filter(status=ChangeOrder.Status.IMPLEMENTED)
        .exists()
    )
    assert counts["forecasts"] == 1
    assert counts["snapshots"] == 1
    assert ProjectForecastSnapshot.objects.for_company(company).filter(project=project).exists()


def test_second_run_creates_nothing_new(seeded) -> None:
    company, _project = seeded

    before = _counts(company)
    output = _seed_finance()

    assert "гузашт" in output, "иҷрои дуюм бояд ошкоро «гузашт» гӯяд"
    assert _counts(company) == before


def test_seed_without_demo_flag_does_nothing() -> None:
    out = StringIO()
    call_command("seed_project_finance", stdout=out, stderr=StringIO())
    assert not ProjectBudget.objects.exists()


def test_seed_without_company_is_graceful() -> None:
    err = StringIO()
    call_command(
        "seed_project_finance",
        "--demo",
        "--company-slug",
        "nope",
        stdout=StringIO(),
        stderr=err,
    )
    assert "nope" in err.getvalue()
    assert not ProjectBudget.objects.exists()
