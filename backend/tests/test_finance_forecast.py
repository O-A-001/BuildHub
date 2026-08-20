"""Phase 7.7 — пешбинӣ (ETC/EAC/VAC), тафовут ва ҷараёни пул.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: ``FORECAST_URLPATTERNS`` дар
``apps/finance/urls.py`` ПЕШ аз ``router.urls`` дохил шудааст ва
``apps/common/api/urls_v1.py`` онро бо префикси ``finance/`` васл мекунад.
URLconf-и «шахсӣ» маҳз ҳамон тартибро намесанҷид, ки корбар мебинад — ва
``projects/<uuid>/forecast/`` дар production ҳамчун ``pk``-и router афтода
метавонист.

*** ТЕСТИ МАРКАЗӢ ***

``test_accrual_never_reaches_eac`` — ҳамон 10 000 сомонӣ ҳамзамон ҳамчун
``accrual`` ва ҳамчун ``actual`` дар база меистад; ``EAC`` бояд ЯК бор онро
ҳисоб кунад. Агар ин шикастан гирад, ҳеҷ чизи дигар нашикастааст: танҳо
рақами дар ҷаласаи роҳбарият нишондодашуда ду баробар мешавад.

Ҳар формула тести ҶУДОи худро бо рақами ДАСТӢ дорад — вагарна нокомии як
формула дар натиҷаи ниҳоӣ гум мешуд.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common import exceptions as err
from apps.construction.models_progress import ProgressSnapshot
from apps.finance import services_costcodes, services_forecast
from apps.finance.models_budget import ProjectBudget
from apps.finance.models_change_order import ChangeOrder
from apps.finance.models_contract import Commitment, ContractMilestone, ProjectContract
from apps.finance.models_cost import ProjectCostTransaction
from apps.finance.models_forecast import (
    ProjectCashFlowEntry,
    ProjectForecast,
    ProjectForecastSnapshot,
)
from apps.finance.models_foundation import FinancialPeriod
from apps.finance.models_invoice import VendorInvoice
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

TODAY = timezone.localdate()
MONTH_START = TODAY.replace(day=1)

_BASIS = ProjectCostTransaction.Basis
_STATUS = ProjectCostTransaction.Status
_METHOD = ProjectForecast.EtcMethod


def _url(project, suffix: str = "") -> str:
    return f"/api/v1/finance/projects/{project.pk}/{suffix}"


def _shift(months: int, day: int = 15) -> dt.date:
    """Санаи `day`-уми моҳи `months` моҳ пас аз моҳи ҶОРӢ."""
    index = (MONTH_START.year * 12 + MONTH_START.month - 1) + months
    return dt.date(index // 12, index % 12 + 1, day)


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="accountant"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — БЕ он корбари лоиҳавӣ ҳеҷ сатрро НАМЕБИНАД.

    Пас аз ``ProjectScopedViewSetMixin`` (ниг.
    ``tests/test_finance_project_scope.py``) хониши молия ду қабат дорад:
    ширкат ВА лоиҳа. Муҳандиси бе ``ConstructionRoleAssignment`` дар доираи
    худ СИФР лоиҳа дорад ва 404 мегирад — ин рафтори ДУРУСТ аст. Тестҳои
    поён матритсаи ИҶОЗАТ-ро месанҷанд, на доираро, бинобар ин актёр бояд
    ба лоиҳаи саҳна воқеан таъин шуда бошад.
    """
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _project(company, code="PRJ1", name="Осмон Резиденс") -> Project:
    return Project.objects.create(company=company, name=name, code=code)


def _cost_code(company, code="01"):
    return services_costcodes.create_cost_code(company, code=code, name=f"Хароҷоти {code}")


def _budget(
    project, total="100000.00", status=ProjectBudget.Status.APPROVED, number="B-1", version=1
):
    return ProjectBudget.objects.create(
        company=project.company,
        project=project,
        number=number,
        name="Буҷети асосӣ",
        status=status,
        version=version,
        total_budget=Decimal(total),
    )


def _change_order(project, impact, *, status=ChangeOrder.Status.IMPLEMENTED, number=None):
    return ChangeOrder.objects.create(
        company=project.company,
        project=project,
        number=number or f"CO-{uuid.uuid4().hex[:8]}",
        title="Тағйироти ҳаҷм",
        reason="Дархости фармоишгар",
        status=status,
        cost_impact=Decimal(impact),
        applied_at=timezone.now() if status == ChangeOrder.Status.IMPLEMENTED else None,
    )


def _commitment(
    project,
    amount,
    *,
    released="0.00",
    status=Commitment.Status.ACTIVE,
    source_type=Commitment.SourceType.PURCHASE_ORDER,
    source_id=None,
):
    return Commitment.objects.create(
        company=project.company,
        project=project,
        source_type=source_type,
        source_id=source_id or uuid.uuid4(),
        original_amount=Decimal(amount),
        current_amount=Decimal(amount),
        released_amount=Decimal(released),
        committed_at=timezone.now(),
        status=status,
    )


def _cost(
    project,
    code,
    basis,
    amount,
    *,
    date=None,
    status=_STATUS.POSTED,
    source_type=ProjectCostTransaction.SourceType.MANUAL,
    source_id=None,
):
    return ProjectCostTransaction.objects.create(
        company=project.company,
        project=project,
        cost_code=code,
        source_type=source_type,
        source_id=source_id,
        basis=basis,
        transaction_date=date or TODAY,
        amount=Decimal(amount),
        status=status,
        posted_at=timezone.now() if status != _STATUS.PENDING else None,
    )


def _progress(project, percent, *, date=None):
    return ProgressSnapshot.objects.create(
        company=project.company,
        project=project,
        snapshot_date=date or TODAY,
        method="manual",
        planned_progress=Decimal(percent),
        actual_progress=Decimal(percent),
    )


def _contract(project, value="50000.00", suffix="1"):
    return ProjectContract.objects.create(
        company=project.company,
        project=project,
        counterparty_name="Металл Сервис ҶДММ",
        contract_number=f"CN-{suffix}",
        number=f"PC-{suffix}",
        title="Зерпудрати бетон",
        start_date=TODAY,
        original_value=Decimal(value),
        current_value=Decimal(value),
        status=ProjectContract.Status.ACTIVE,
    )


def _milestone(contract, due_date, amount, *, status=ContractMilestone.Status.PENDING):
    return ContractMilestone.objects.create(
        company=contract.company,
        contract=contract,
        name="Марҳилаи 1",
        due_date=due_date,
        amount=Decimal(amount),
        status=status,
    )


def _invoice(
    project,
    total,
    *,
    paid="0.00",
    due_date=None,
    status=VendorInvoice.Status.APPROVED,
    contract=None,
    suffix=None,
):
    tag = suffix or uuid.uuid4().hex[:8]
    return VendorInvoice.objects.create(
        company=project.company,
        project=project,
        contract=contract,
        counterparty_name="Металл Сервис ҶДММ",
        number=f"INV-{tag}",
        invoice_number=f"S-{tag}",
        invoice_date=TODAY,
        due_date=due_date,
        subtotal=Decimal(total),
        total_amount=Decimal(total),
        paid_amount=Decimal(paid),
        status=status,
    )


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ширкат + муҳосиб (manage_forecast) + муҳандис (танҳо finance.view)."""
    company, owner, _ = make_company()
    accountant, engineer = make_user(), make_user()
    _member(company, accountant)
    _member(company, engineer, role="engineer")
    project = _project(company)
    _assign_to_project(company, engineer, project)
    return {
        "company": company,
        "owner": owner,
        "project": project,
        "code": _cost_code(company),
        "client": auth_client(accountant, company),
        "viewer": auth_client(engineer, company),
    }


# =============================================================================
# ФОРМУЛА: буҷет
# =============================================================================
def test_original_budget_comes_only_from_the_approved_version(scene):
    """Версияи ``draft`` ба рақам дохил намешавад — вагарна ҳар лоиҳаи буҷет
    рақами расмиро бесадо мебардошт."""
    project = scene["project"]
    _budget(project, "100000.00")
    _budget(project, "999999.00", status=ProjectBudget.Status.DRAFT, number="B-2", version=2)

    assert services_forecast.original_budget(project) == Decimal("100000.00")


def test_original_budget_is_zero_without_an_approved_budget(scene):
    """Лоиҳаи бе буҷет хато намедиҳад — сифр мегирад (ниг. docstring)."""
    assert services_forecast.original_budget(scene["project"]) == Decimal("0.00")


def test_current_budget_adds_only_implemented_change_orders(scene):
    """100 000 + 15 000 − 5 000 = 110 000; CO-и ``approved`` ҳисоб намешавад."""
    project = scene["project"]
    _budget(project, "100000.00")
    _change_order(project, "15000.00")
    _change_order(project, "-5000.00")
    _change_order(project, "40000.00", status=ChangeOrder.Status.APPROVED)

    assert services_forecast.implemented_change_total(project) == Decimal("10000.00")
    assert services_forecast.current_budget(project) == Decimal("110000.00")


# =============================================================================
# ФОРМУЛА: ӯҳдадорӣ ва хароҷот
# =============================================================================
def test_committed_is_current_minus_released_for_open_rows_only(scene):
    """(10 000−2 500) + (4 000−1 000) = 10 500; ``released``/``cancelled`` берун."""
    project = scene["project"]
    _commitment(project, "10000.00", released="2500.00")
    _commitment(project, "4000.00", released="1000.00", status=Commitment.Status.PARTIALLY_RELEASED)
    _commitment(project, "7000.00", released="7000.00", status=Commitment.Status.RELEASED)
    _commitment(project, "3000.00", status=Commitment.Status.CANCELLED)

    assert services_forecast.committed(project) == Decimal("10500.00")


def test_actual_ignores_pending_rows(scene):
    """Сатри ``pending`` ҳанӯз ҳуҷҷати хароҷот нест."""
    project, code = scene["project"], scene["code"]
    _cost(project, code, _BASIS.ACTUAL, "6000.00")
    _cost(project, code, _BASIS.ACTUAL, "1000.00", status=_STATUS.PENDING)

    assert services_forecast.actual(project) == Decimal("6000.00")


def test_actual_nets_a_reversal_pair_to_zero(scene):
    """Ҷуфти «аслӣ + баръакс» маҳз ба сифр меафтад, на ба ``−X``.

    Маҳз барои ҳамин ҷамъ ``posted`` ВА ``reversed``-ро мегирад: сторно
    хароҷотро бекор мекунад, вале лоиҳаро «даромаднок» намекунад.
    """
    project, code = scene["project"], scene["code"]
    original = _cost(project, code, _BASIS.ACTUAL, "5000.00")
    reversal = _cost(project, code, _BASIS.ACTUAL, "-5000.00")
    original.status = _STATUS.REVERSED
    original.reversed_by = reversal
    original.save(update_fields=["status", "reversed_by", "updated_at"])

    assert services_forecast.actual(project) == Decimal("0.00")


def test_paid_reads_the_cash_basis_only(scene):
    """``paid`` ченаки СЕЮМ аст — ``actual`` ба он даст намезанад."""
    project, code = scene["project"], scene["code"]
    _cost(project, code, _BASIS.ACTUAL, "6000.00")
    _cost(project, code, _BASIS.CASH, "2500.00")

    assert services_forecast.paid(project) == Decimal("2500.00")
    assert services_forecast.actual(project) == Decimal("6000.00")


# =============================================================================
# *** ТЕСТИ МАРКАЗӢ: ҳисоби дукарата ***
# =============================================================================
def test_accrual_never_reaches_eac(scene):
    """``accrual`` дар ҷавоб ҲАСТ, вале ба ``EAC`` ҲЕҶ ГОҲ ҷамъ намешавад.

    Саҳна: буҷет 20 000; ҳамон харид 4 000 ҳанӯз ҳамчун ``accrual`` (мол омад,
    ҳисобнома дар роҳ) ва 6 000 аллакай ҳамчун ``actual``.

    ``ETC = 20 000 − 6 000 = 14 000``; ``EAC = 6 000 + 14 000 = 20 000``.
    Агар ``accrual`` ба формула медаромад, ``EAC = 24 000`` мешуд ва ``VAC``
    −4 000 — яъне лоиҳаи солим «аз буҷет гузашта» эълон мешуд.
    """
    project, code = scene["project"], scene["code"]
    _budget(project, "20000.00")
    _cost(project, code, _BASIS.ACCRUAL, "4000.00")
    _cost(project, code, _BASIS.ACTUAL, "6000.00")

    numbers = services_forecast.calculate(project)

    assert numbers["accrual"] == Decimal("4000.00")
    assert numbers["actual"] == Decimal("6000.00")
    assert numbers["etc"] == Decimal("14000.00")
    # Ягона таркиби иҷозатдодашудаи EAC.
    assert numbers["eac"] == numbers["actual"] + numbers["etc"] == Decimal("20000.00")
    assert numbers["vac"] == Decimal("0.00")


def test_committed_and_actual_stay_two_separate_measures(scene):
    """``committed`` ба ``actual`` ҷамъ намешавад ва «ҷамъи умумӣ» вуҷуд надорад."""
    project, code = scene["project"], scene["code"]
    _budget(project, "20000.00")
    _commitment(project, "10000.00")
    _cost(project, code, _BASIS.ACTUAL, "6000.00")

    numbers = services_forecast.calculate(project)

    assert numbers["committed"] == Decimal("10000.00")
    assert numbers["actual"] == Decimal("6000.00")
    assert "total" not in numbers
    assert numbers["eac"] == Decimal("20000.00")  # 6 000 + (20 000 − 6 000)


# =============================================================================
# ФОРМУЛА: ӯҳдадории боқимонда
# =============================================================================
def test_actual_against_commitments_matches_an_invoice_to_its_contract(scene):
    """Ҳисобномаи шартнома ба ӯҳдадории ҲАМОН шартнома баста мешавад.

    Бе ин тарҷума хароҷоти воқеӣ ва ваъда ду рақами мустақил мемонданд ва
    ``remaining_commitment`` ҳеҷ гоҳ кам намешуд.
    """
    project, code = scene["project"], scene["code"]
    contract = _contract(project)
    _commitment(
        project,
        "10000.00",
        source_type=Commitment.SourceType.CONTRACT,
        source_id=contract.pk,
    )
    invoice = _invoice(project, "6000.00", contract=contract)
    _cost(
        project,
        code,
        _BASIS.ACTUAL,
        "6000.00",
        source_type=ProjectCostTransaction.SourceType.VENDOR_INVOICE,
        source_id=invoice.pk,
    )

    assert services_forecast.actual_against_commitments(project) == Decimal("6000.00")


def test_actual_without_a_commitment_link_is_not_subtracted(scene):
    """Хароҷоти берун аз ваъда ``remaining_commitment``-ро кам намекунад."""
    project, code = scene["project"], scene["code"]
    _commitment(project, "10000.00")
    _cost(project, code, _BASIS.ACTUAL, "3000.00")  # сабти дастӣ, бе манбаъ

    assert services_forecast.actual_against_commitments(project) == Decimal("0.00")
    assert services_forecast.remaining_commitment(project) == Decimal("10000.00")


def test_remaining_commitment_subtracts_the_matched_actual(scene):
    """10 000 ваъда − 6 000 ҳисобномаи ҳамон манбаъ = 4 000 боқимонда."""
    project, code = scene["project"], scene["code"]
    source_id = uuid.uuid4()
    _commitment(project, "10000.00", source_id=source_id)
    _cost(
        project,
        code,
        _BASIS.ACTUAL,
        "6000.00",
        source_type=ProjectCostTransaction.SourceType.MANUAL,
        source_id=source_id,
    )

    assert services_forecast.remaining_commitment(project) == Decimal("4000.00")


def test_remaining_commitment_never_goes_negative(scene):
    """Over-invoice ``ETC``-ро СУСТ намекунад — ҳадди поён сифр аст."""
    project, code = scene["project"], scene["code"]
    source_id = uuid.uuid4()
    _commitment(project, "10000.00", source_id=source_id)
    _cost(
        project,
        code,
        _BASIS.ACTUAL,
        "13000.00",
        source_type=ProjectCostTransaction.SourceType.MANUAL,
        source_id=source_id,
    )

    assert services_forecast.remaining_commitment(project) == Decimal("0.00")


# =============================================================================
# ЧОР УСУЛИ ETC
# =============================================================================
def test_etc_manual_uses_the_stored_amount(scene):
    """Усули дастӣ ҳеҷ формуларо намепурсад — рақами роҳбар меистад."""
    project = scene["project"]
    _budget(project, "100000.00")
    forecast = ProjectForecast.objects.create(
        company=project.company,
        project=project,
        etc_method=_METHOD.MANUAL,
        etc_amount=Decimal("7777.00"),
        manual_reason="Нархи семент баланд шуд",
    )

    etc, method = services_forecast.estimate_to_complete(project, forecast)

    assert etc == Decimal("7777.00")
    assert method == _METHOD.MANUAL


def test_etc_remaining_commitment_method(scene):
    """``ETC`` = ӯҳдадории кушодаи боқимонда (12 000 − 4 000 = 8 000)."""
    project = scene["project"]
    _budget(project, "100000.00")
    _commitment(project, "12000.00", released="4000.00")
    forecast = ProjectForecast.objects.create(
        company=project.company, project=project, etc_method=_METHOD.REMAINING_COMMITMENT
    )

    etc, method = services_forecast.estimate_to_complete(project, forecast)

    assert etc == Decimal("8000.00")
    assert method == _METHOD.REMAINING_COMMITMENT


def test_etc_budget_remaining_method(scene):
    """``ETC = 110 000 − 30 000 = 80 000`` (буҷети ҶОРӢ, бо CO)."""
    project, code = scene["project"], scene["code"]
    _budget(project, "100000.00")
    _change_order(project, "10000.00")
    _cost(project, code, _BASIS.ACTUAL, "30000.00")
    forecast = ProjectForecast.objects.create(
        company=project.company, project=project, etc_method=_METHOD.BUDGET_REMAINING
    )

    etc, method = services_forecast.estimate_to_complete(project, forecast)

    assert etc == Decimal("80000.00")
    assert method == _METHOD.BUDGET_REMAINING


def test_etc_budget_remaining_is_clamped_at_zero(scene):
    """Лоиҳаи аз буҷет гузашта ``ETC``-и МАНФӢ намегирад — вагарна
    ``EAC`` аз хароҷоти аллакай кардашуда камтар мешуд."""
    project, code = scene["project"], scene["code"]
    _budget(project, "10000.00")
    _cost(project, code, _BASIS.ACTUAL, "15000.00")

    numbers = services_forecast.calculate(project)

    assert numbers["etc"] == Decimal("0.00")
    assert numbers["eac"] == Decimal("15000.00")
    assert numbers["vac"] == Decimal("-5000.00")


def test_etc_progress_based_uses_construction_progress(scene):
    """40% иҷро: ``100 000 × 0.6 − 30 000 = 30 000``."""
    project, code = scene["project"], scene["code"]
    _budget(project, "100000.00")
    _cost(project, code, _BASIS.ACTUAL, "30000.00")
    _progress(project, "40.00")
    forecast = ProjectForecast.objects.create(
        company=project.company, project=project, etc_method=_METHOD.PROGRESS_BASED
    )

    etc, method = services_forecast.estimate_to_complete(project, forecast)

    assert services_forecast.project_progress(project) == Decimal("0.4")
    assert etc == Decimal("30000.00")
    assert method == _METHOD.PROGRESS_BASED


def test_etc_progress_based_falls_back_when_progress_is_missing(scene):
    """Бе ҷамъбасти пешрафт усул ОШКОРО ба ``budget_remaining`` бармегардад."""
    project, code = scene["project"], scene["code"]
    _budget(project, "100000.00")
    _cost(project, code, _BASIS.ACTUAL, "30000.00")
    forecast = ProjectForecast.objects.create(
        company=project.company, project=project, etc_method=_METHOD.PROGRESS_BASED
    )

    etc, method = services_forecast.estimate_to_complete(project, forecast)

    assert etc == Decimal("70000.00")
    # Ҷавоб ошкоро мегӯяд, ки пешрафт истифода НАШУД.
    assert method == _METHOD.BUDGET_REMAINING


def test_default_method_without_a_forecast_row_is_budget_remaining(scene):
    """Лоиҳаи бе танзим ҳамон замон рақами худро дорад."""
    project, code = scene["project"], scene["code"]
    _budget(project, "50000.00")
    _cost(project, code, _BASIS.ACTUAL, "20000.00")

    numbers = services_forecast.calculate(project)

    assert numbers["etc_method"] == _METHOD.BUDGET_REMAINING
    assert numbers["etc"] == Decimal("30000.00")


# =============================================================================
# EAC ва VAC
# =============================================================================
def test_eac_is_exactly_actual_plus_etc(scene):
    assert services_forecast.estimate_at_completion(
        Decimal("6000.00"), Decimal("4000.00")
    ) == Decimal("10000.00")


def test_vac_is_negative_when_the_project_overruns(scene):
    """``VAC = 90 000 − 120 000 = −30 000`` — ягона сигнали пеш аз фалокат."""
    project = scene["project"]
    _budget(project, "90000.00")
    forecast = ProjectForecast.objects.create(
        company=project.company,
        project=project,
        etc_method=_METHOD.MANUAL,
        etc_amount=Decimal("120000.00"),
        manual_reason="Аз нав ҳисоб карда шуд",
    )

    numbers = services_forecast.calculate(project, forecast)

    assert numbers["eac"] == Decimal("120000.00")
    assert numbers["vac"] == Decimal("-30000.00")


def test_vac_is_positive_when_the_project_stays_under_budget(scene):
    project = scene["project"]
    _budget(project, "90000.00")
    forecast = ProjectForecast.objects.create(
        company=project.company,
        project=project,
        etc_method=_METHOD.MANUAL,
        etc_amount=Decimal("70000.00"),
        manual_reason="Сарфа аз ҳисоби нархи мавод",
    )

    assert services_forecast.calculate(project, forecast)["vac"] == Decimal("20000.00")


# =============================================================================
# SNAPSHOT
# =============================================================================
def test_take_snapshot_freezes_the_numbers(scene):
    """Snapshot рақамҳоро ҳамчун СУТУН нигоҳ медорад, на ҳамчун истинод."""
    project, code = scene["project"], scene["code"]
    _budget(project, "50000.00")
    _cost(project, code, _BASIS.ACTUAL, "20000.00")

    snapshot = services_forecast.take_snapshot(project, "2026-08")

    assert snapshot.period == "2026-08"
    assert snapshot.current_budget == Decimal("50000.00")
    assert snapshot.actual == Decimal("20000.00")
    assert snapshot.etc == Decimal("30000.00")
    assert snapshot.eac == Decimal("50000.00")
    assert snapshot.vac == Decimal("0.00")

    # Рақамҳои баъдӣ ба далели яхзада даст намезананд.
    _cost(project, code, _BASIS.ACTUAL, "10000.00")
    snapshot.refresh_from_db()
    assert snapshot.actual == Decimal("20000.00")


def test_take_snapshot_is_idempotent_for_the_same_period(scene):
    """Даъвати такрорӣ ҲАМОН сатрро бармегардонад — «ҳақиқати дуюми моҳ» нест."""
    project = scene["project"]
    _budget(project, "50000.00")

    first = services_forecast.take_snapshot(project, "2026-08")
    second = services_forecast.take_snapshot(project, "2026-08")

    assert first.pk == second.pk
    assert ProjectForecastSnapshot.objects.filter(project=project, period="2026-08").count() == 1


def test_snapshot_is_immutable(scene):
    """Навишти такрорӣ хатои ОШКОРО медиҳад, на тағйири хомӯши таърих."""
    project = scene["project"]
    _budget(project, "50000.00")
    snapshot = services_forecast.take_snapshot(project, "2026-08")

    snapshot.eac = Decimal("1.00")
    with pytest.raises(err.BusinessRuleViolation) as caught:
        snapshot.save(update_fields=["eac"])
    assert caught.value.details["reason"] == "forecast_snapshot_immutable"

    # Soft-delete-и техникӣ ҳанӯз иҷозат аст.
    snapshot.refresh_from_db()
    snapshot.soft_delete()
    assert snapshot.deleted_at is not None


def test_snapshot_accepts_a_closed_period(scene):
    """Ҳисобот хониш аст — моҳи басташуда онро манъ намекунад."""
    project = scene["project"]
    FinancialPeriod.objects.create(
        company=project.company, year=2026, month=7, status=FinancialPeriod.Status.CLOSED
    )
    _budget(project, "50000.00")

    snapshot = services_forecast.take_snapshot(project, "2026-07")

    assert snapshot.period == "2026-07"


def test_snapshot_rejects_a_malformed_period(scene):
    with pytest.raises(err.ForecastInvalid) as caught:
        services_forecast.take_snapshot(scene["project"], "2026/07")
    assert caught.value.details["field"] == "period"


# =============================================================================
# ҶАРАЁНИ ПУЛ
# =============================================================================
def test_cash_flow_groups_amounts_by_month(scene):
    """Пардохти моҳи ҷорӣ ва моҳи оянда ба ду сатри ҶУДО меафтанд."""
    project, code = scene["project"], scene["code"]
    _cost(project, code, _BASIS.CASH, "1000.00", date=_shift(0))
    _cost(project, code, _BASIS.CASH, "2500.00", date=_shift(1))

    rows = services_forecast.cash_flow(project, months=3, start=MONTH_START)

    assert [row["period"] for row in rows] == [
        services_forecast.period_of(_shift(offset)) for offset in range(3)
    ]
    assert rows[0]["actual_paid"] == Decimal("1000.00")
    assert rows[1]["actual_paid"] == Decimal("2500.00")
    assert rows[2]["actual_paid"] == Decimal("0.00")


def test_cash_flow_planned_comes_from_milestones_and_invoice_due_dates(scene):
    """Марҳилаи 5 000 + қарзи ҳисобномаи 3 000 (8 000 − 5 000 пардохтшуда)."""
    project = scene["project"]
    contract = _contract(project)
    _milestone(contract, _shift(1), "5000.00")
    _invoice(project, "8000.00", paid="5000.00", due_date=_shift(1))

    rows = services_forecast.cash_flow(project, months=3, start=MONTH_START)

    assert rows[1]["planned_outgoing"] == Decimal("8000.00")


def test_cash_flow_skips_invoiced_milestones_to_avoid_double_counting(scene):
    """Марҳилаи ``invoiced`` дар нақша нест — пули он аллакай дар ҳисобнома аст."""
    project = scene["project"]
    contract = _contract(project)
    _milestone(contract, _shift(1), "5000.00", status=ContractMilestone.Status.INVOICED)
    _invoice(project, "5000.00", due_date=_shift(1), contract=contract)

    rows = services_forecast.cash_flow(project, months=3, start=MONTH_START)

    # 5 000, на 10 000.
    assert rows[1]["planned_outgoing"] == Decimal("5000.00")


def test_cash_flow_forecast_spread_sums_to_the_remaining_commitment(scene):
    """1 000 / 3 моҳ: 333.33 + 333.33 + 333.34 — ҷамъ ҲАМЕША маҳз 1 000."""
    project = scene["project"]
    _commitment(project, "1000.00")

    rows = services_forecast.cash_flow(project, months=3, start=MONTH_START)
    spread = [row["forecast_outgoing"] for row in rows]

    assert spread == [Decimal("333.33"), Decimal("333.33"), Decimal("333.34")]
    assert sum(spread) == Decimal("1000.00")


def test_cash_flow_rejects_an_out_of_range_horizon(scene):
    with pytest.raises(err.ForecastInvalid) as caught:
        services_forecast.cash_flow(scene["project"], months=999)
    assert caught.value.details["field"] == "months"


def test_refresh_cash_flow_is_idempotent_and_keeps_human_notes(scene):
    """Ҳисоби такрорӣ сатрро НАВСОЗӢ мекунад ва ``notes``-и одамро гум намекунад."""
    project, code = scene["project"], scene["code"]
    _cost(project, code, _BASIS.CASH, "1000.00", date=_shift(0))

    services_forecast.refresh_cash_flow(project, months=2, start=MONTH_START)
    entry = ProjectCashFlowEntry.objects.get(
        project=project, period=services_forecast.period_of(_shift(0))
    )
    entry.notes = "Таъминкунанда таъхир мекунад"
    entry.save(update_fields=["notes", "updated_at"])

    _cost(project, code, _BASIS.CASH, "500.00", date=_shift(0))
    services_forecast.refresh_cash_flow(project, months=2, start=MONTH_START)

    assert ProjectCashFlowEntry.objects.filter(project=project).count() == 2
    entry.refresh_from_db()
    assert entry.actual_paid == Decimal("1500.00")
    assert entry.notes == "Таъминкунанда таъхир мекунад"


# =============================================================================
# API
# =============================================================================
def test_get_forecast_works_before_any_settings_exist(scene):
    """Саҳифа то аввалин POST холӣ намемонад — ``forecast`` ``null``, рақамҳо ҳастанд."""
    project, code = scene["project"], scene["code"]
    _budget(project, "50000.00")
    _cost(project, code, _BASIS.ACTUAL, "20000.00")

    response = scene["client"].get(_url(project, "forecast/"))

    assert response.status_code == 200, response.data
    body = response.json()
    assert body["forecast"] is None
    assert body["calculation"]["etc"] == "30000.00"
    assert body["calculation"]["eac"] == "50000.00"


def test_post_forecast_creates_the_settings_row(scene):
    project = scene["project"]
    _budget(project, "50000.00")

    response = scene["client"].post(
        _url(project, "forecast/"),
        {"etc_method": "remaining_commitment"},
        format="json",
    )

    assert response.status_code == 200, response.data
    assert response.json()["forecast"]["etc_method"] == "remaining_commitment"
    assert ProjectForecast.objects.filter(project=project).count() == 1
    # POST-и танзим ҷадвали пулро низ тоза мекунад (ниг. docstring-и view).
    assert ProjectCashFlowEntry.objects.filter(project=project).count() == 12


def test_post_forecast_manual_without_reason_is_422(scene):
    """Рақами зеҳнии бе сабаб пас аз як моҳ адади номафҳум аст."""
    project = scene["project"]

    response = scene["client"].post(
        _url(project, "forecast/"),
        {"etc_method": "manual", "etc_amount": "5000.00"},
        format="json",
    )

    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "forecast_invalid"
    assert not ProjectForecast.objects.filter(project=project).exists()


def test_post_forecast_manual_without_amount_is_422(scene):
    response = scene["client"].post(
        _url(scene["project"], "forecast/"),
        {"etc_method": "manual", "manual_reason": "Ҳисоби нав"},
        format="json",
    )

    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["field"] == "etc_amount"


def test_second_post_requires_expected_version(scene):
    """Сатри мавҷуда бе version навишти рақибро бесадо гум мекард."""
    project = scene["project"]
    scene["client"].post(
        _url(project, "forecast/"), {"etc_method": "budget_remaining"}, format="json"
    )

    response = scene["client"].post(
        _url(project, "forecast/"), {"etc_method": "remaining_commitment"}, format="json"
    )

    assert response.status_code == 400, response.data
    assert response.json()["error"]["code"] == "expected_version_required"


def test_stale_expected_version_is_409(scene):
    project = scene["project"]
    created = scene["client"].post(
        _url(project, "forecast/"), {"etc_method": "budget_remaining"}, format="json"
    )
    version = created.json()["forecast"]["row_version"]
    scene["client"].post(
        _url(project, "forecast/"),
        {"etc_method": "remaining_commitment", "expected_version": version},
        format="json",
    )

    response = scene["client"].post(
        _url(project, "forecast/"),
        {"etc_method": "budget_remaining", "expected_version": version},
        format="json",
    )

    assert response.status_code == 409, response.data
    assert response.json()["error"]["code"] == "stale_version"


def test_switching_away_from_manual_clears_the_reason(scene):
    """Сабаби кӯҳна ба рақами сервер часпида намемонад."""
    project = scene["project"]
    created = scene["client"].post(
        _url(project, "forecast/"),
        {"etc_method": "manual", "etc_amount": "100.00", "manual_reason": "Дастӣ"},
        format="json",
    )
    version = created.json()["forecast"]["row_version"]

    response = scene["client"].post(
        _url(project, "forecast/"),
        {"etc_method": "budget_remaining", "expected_version": version},
        format="json",
    )

    assert response.status_code == 200, response.data
    assert response.json()["forecast"]["manual_reason"] == ""


def test_snapshot_endpoint_is_idempotent(scene):
    project = scene["project"]
    _budget(project, "50000.00")

    first = scene["client"].post(
        _url(project, "forecast/snapshots/"), {"period": "2026-08"}, format="json"
    )
    second = scene["client"].post(
        _url(project, "forecast/snapshots/"), {"period": "2026-08"}, format="json"
    )

    assert first.status_code == 200, first.data
    assert second.status_code == 200, second.data
    assert first.json()["id"] == second.json()["id"]


def test_snapshot_list_returns_history_newest_first(scene):
    project = scene["project"]
    _budget(project, "50000.00")
    services_forecast.take_snapshot(project, "2026-07")
    services_forecast.take_snapshot(project, "2026-08")

    response = scene["client"].get(_url(project, "forecast/snapshots/"))

    assert response.status_code == 200, response.data
    assert [row["period"] for row in response.json()] == ["2026-08", "2026-07"]


def test_cash_flow_endpoint_returns_the_requested_window(scene):
    project, code = scene["project"], scene["code"]
    _cost(project, code, _BASIS.CASH, "1000.00", date=_shift(0))

    response = scene["client"].get(_url(project, "cash-flow/") + "?months=4")

    assert response.status_code == 200, response.data
    body = response.json()
    assert body["months"] == 4
    assert len(body["rows"]) == 4
    assert body["rows"][0]["actual_paid"] == "1000.00"


def test_cash_flow_endpoint_rejects_an_oversized_window(scene):
    response = scene["client"].get(_url(scene["project"], "cash-flow/") + "?months=999")
    assert response.status_code == 400, response.data


# =============================================================================
# ИҶОЗАТ ВА ИЗОЛЯТСИЯ
# =============================================================================
def test_viewer_can_read_but_cannot_change_the_forecast(scene):
    """``finance.view`` мехонад, ``finance.manage_forecast`` менависад."""
    project = scene["project"]

    assert scene["viewer"].get(_url(project, "forecast/")).status_code == 200

    denied = scene["viewer"].post(
        _url(project, "forecast/"), {"etc_method": "budget_remaining"}, format="json"
    )
    assert denied.status_code == 403, denied.data
    assert denied.json()["error"]["details"]["required_permission"] == "finance.manage_forecast"


def test_viewer_cannot_take_a_snapshot(scene):
    denied = scene["viewer"].post(_url(scene["project"], "forecast/snapshots/"), {}, format="json")
    assert denied.status_code == 403, denied.data


def test_other_tenant_project_is_404_everywhere(scene, make_company):
    """Лоиҳаи ширкати бегона ҳамон ҷавоби «нест»-ро мегирад, на 403."""
    other_company, _owner, _ = make_company(name="Beta LLC", slug="beta-llc")
    other_project = _project(other_company, code="PRJ-B", name="Лоиҳаи бегона")

    for suffix in ("forecast/", "forecast/snapshots/", "cash-flow/"):
        response = scene["client"].get(_url(other_project, suffix))
        assert response.status_code == 404, (suffix, response.data)


def test_forecast_is_isolated_per_tenant(scene, make_company):
    """Ду ширкат метавонанд барои лоиҳаҳои худ пешбинии мустақил дошта бошанд."""
    project = scene["project"]
    other_company, _owner, _ = make_company(name="Gamma LLC", slug="gamma-llc")
    other_project = _project(other_company, code="PRJ-C", name="Лоиҳаи Gamma")
    ProjectForecast.objects.create(
        company=other_company, project=other_project, etc_method=_METHOD.BUDGET_REMAINING
    )

    assert services_forecast.load_forecast(scene["company"], project) is None
    assert (
        ProjectForecast.objects.for_company(scene["company"]).filter(project=project).count() == 0
    )
    assert ProjectForecast.objects.for_company(other_company).count() == 1


def test_one_active_forecast_per_project(scene):
    """Ду сатр = ду ҷавоби гуногун ба ҳамон савол; база онро мебандад."""
    project = scene["project"]
    ProjectForecast.objects.create(
        company=project.company, project=project, etc_method=_METHOD.BUDGET_REMAINING
    )

    with pytest.raises(IntegrityError), transaction.atomic():
        ProjectForecast.objects.create(
            company=project.company, project=project, etc_method=_METHOD.REMAINING_COMMITMENT
        )
