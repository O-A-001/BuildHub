"""Муҳити ягонаи тестҳои Phase 10.2–10.4 (Маркази назорати роҳбарият).

ҚАСДАН НОМИ ``test_*`` НАДОРАД: pytest онро ҳамчун файли тест ҷамъ намекунад
(ҳамон қарори ``tests/portal_handover_fixtures.py`` ва
``tests/public_search_fixtures.py``). Се файли тест
(``test_executive_portfolio``, ``test_executive_kpi``,
``test_executive_health``) ҳамин муҳитро тақсим мекунанд.

*** СЕ СЕНАРИЯИ ОШКОР ***

``ready_portfolio`` се лоиҳа месозад, ки ҳар кадом ҳолати ДИГАРИ саломатӣ
медиҳанд — вагарна тести саломатӣ ҳамеша як ранг медид ва мантиқи он
амалан санҷида намешуд:

* ``healthy`` — дар вақт, дар буҷет, бе нуқс;
* ``at_risk`` — қафомонии миёна + ``VAC`` манфӣ (аз буҷет баромад);
* ``critical`` — қафомонии калон + нуқси КРИТИКӢ + фурӯши суст.

Рақамҳо дар константаҳои модул мебошанд, то тест интизориро аз ҳамон ҷо
гирад ва ҳеҷ рақами ҷодугарӣ дар худи тест набошад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from django.utils import timezone

from apps.construction.models import ConstructionLocation, WorkBreakdownNode
from apps.construction.models_defect import ConstructionDefect, DefectSeverity, DefectStatus
from apps.construction.models_inspection import (
    Inspection,
    InspectionStatus,
    InspectionType,
)
from apps.construction.models_progress import ProgressSnapshot
from apps.construction.models_schedule import (
    ConstructionMilestone,
    ConstructionSchedule,
    ScheduleEntry,
)
from apps.construction.models_task import ConstructionTask
from apps.crm.models import CRMContact
from apps.finance.models_budget import ProjectBudget
from apps.finance.models_cost import ProjectCostTransaction
from apps.finance.services_costcodes import create_cost_code
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.portal.models_customer import CustomerProfile, PortalStatus
from apps.portal.models_installment import (
    InstallmentItemStatus,
    InstallmentPlan,
    InstallmentPlanStatus,
    InstallmentScheduleItem,
)
from apps.portal.models_payment import CustomerPayment, CustomerPaymentStatus
from apps.portal.models_property import CustomerProperty, PropertyLinkStatus
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

# =============================================================================
# URL-ҳо — ЯК ҷо, то ҳар се файли тест ҳамон роҳро бизанад
# =============================================================================
DASHBOARD_URL = "/api/v1/executive/dashboard/"
ACTION_REQUIRED_URL = "/api/v1/executive/dashboard/action-required/"
PROJECTS_URL = "/api/v1/executive/projects/"
COMPARE_URL = "/api/v1/executive/projects/compare/"
KPI_VALUES_URL = "/api/v1/executive/kpis/values/"
PORTFOLIOS_URL = "/api/v1/executive/portfolios/"

# --- Phase 10.5 / 10.6 --------------------------------------------------------
RISKS_URL = "/api/v1/executive/risks/"
RISK_SUGGEST_URL = "/api/v1/executive/risks/suggest/"
RISK_CATEGORIES_URL = "/api/v1/executive/risk-categories/"
RISK_MATRIX_URL = "/api/v1/executive/risk-matrix/"
ALERTS_URL = "/api/v1/executive/alerts/"
ALERTS_EVALUATE_URL = "/api/v1/executive/alerts/evaluate/"
ALERT_RULES_URL = "/api/v1/executive/alert-rules/"
ALERT_METRICS_URL = "/api/v1/executive/alert-metrics/"
INBOX_URL = "/api/v1/executive/inbox/"

# --- Phase 10.7 / 10.8 — бахшҳои аналитикӣ (§95) -------------------------------
#: Бахш → роҳ. Тест аз ҳамин ҷадвал давр мезанад, то илова кардани бахши нав
#: ҳамаи тестҳои иҷозат ва буҷети пурсишро худкор дар бар гирад.
SECTION_URLS = {
    "sales": "/api/v1/executive/dashboard/sales/",
    "finance": "/api/v1/executive/dashboard/finance/",
    "construction": "/api/v1/executive/dashboard/construction/",
    "procurement": "/api/v1/executive/dashboard/procurement/",
    "warehouse": "/api/v1/executive/dashboard/warehouse/",
    "workforce": "/api/v1/executive/dashboard/workforce/",
    "quality": "/api/v1/executive/dashboard/quality/",
    "customers": "/api/v1/executive/dashboard/customers/",
}

# --- Phase 10.9 — тренд, ҷустуҷӯ, ҳисобот, баррасӣ ----------------------------
TRENDS_URL = "/api/v1/executive/trends/"
TREND_METRICS_URL = "/api/v1/executive/trends/metrics/"
SEARCH_URL = "/api/v1/executive/search/"
REPORTS_URL = "/api/v1/executive/reports/"
REVIEW_URL = "/api/v1/executive/review/"


def report_url(slug: str) -> str:
    return f"/api/v1/executive/reports/{slug}/"


#: Санаи лангари ҳамаи тестҳо. ``freeze``-и берунӣ истифода намешавад:
#: ҳар сервис ``now``-ро ошкоро мегирад ва тест онро медиҳад.
#:
#: *** ЧАРО САНАИ ҶОРӢ, НА САНАИ САХТКОДШУДА ***
#: Пештар ин ҷо ``dt.date(2026, 8, 11)`` меистод. Ҳамаи санаҳои дигари ин
#: файл нисбат ба ҳамин лангар ҳисоб мешаванд, вале ``ExecutiveSnapshot``
#: ва ``ProgressSnapshot`` бо санаи ВОҚЕИИ имрӯз муқоиса мешаванд: субҳи
#: рӯзи дигар лангар «дирӯза» мешуд ва ``services_trends`` аз ``snapshot``
#: ба ``live`` мегузашт — се тест ҳар рӯз худ ба худ сурх мешуданд.
#: Лангари ҷорӣ ҳамон детерминизмро дар дохили як давр нигоҳ медорад
#: (як бор ҳангоми import ҳисоб мешавад), вале ба тақвим вобаста намемонад.
TODAY = timezone.localdate()

# =============================================================================
# Рақамҳои сенария — тест интизориро АЗ ИН ҶО мегирад
# =============================================================================
HEALTHY_BUDGET = Decimal("1000000.00")
HEALTHY_ACTUAL = Decimal("400000.00")
HEALTHY_PLANNED_PROGRESS = Decimal("40.00")
HEALTHY_ACTUAL_PROGRESS = Decimal("41.00")

AT_RISK_BUDGET = Decimal("1000000.00")
#: Аз буҷет 15% боло — ``VAC`` манфӣ ва ``utilization > 100``.
AT_RISK_ACTUAL = Decimal("1150000.00")
AT_RISK_PLANNED_PROGRESS = Decimal("60.00")
AT_RISK_ACTUAL_PROGRESS = Decimal("52.00")
AT_RISK_DELAY_DAYS = 10

CRITICAL_BUDGET = Decimal("2000000.00")
CRITICAL_ACTUAL = Decimal("2600000.00")
CRITICAL_PLANNED_PROGRESS = Decimal("70.00")
CRITICAL_ACTUAL_PROGRESS = Decimal("40.00")
CRITICAL_DELAY_DAYS = 45
CRITICAL_DEFECTS = 4

_SEQ = {"n": 0}


def next_seq() -> int:
    _SEQ["n"] += 1
    return _SEQ["n"]


# =============================================================================
# Аъзоён
# =============================================================================
def staff_member(company, user, role="director"):
    """Узви ширкат бо нақши додашуда ва scope-и сатҳи ширкат."""
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def assign_to_project(company, user, project, role="project_manager"):
    """Таъиноти лоиҳа — ЯГОНА манбаи scope-и ``accessible_project_ids``."""
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


# =============================================================================
# Сохтани як лоиҳа
# =============================================================================
def make_project(company, *, code=None, name="Лоиҳа", status=Project.Status.ACTIVE) -> Project:
    return Project.objects.create(
        company=company,
        name=name,
        code=code or f"EX{next_seq():04d}",
        status=status,
        currency="TJS",
    )


def add_budget(company, project, *, total: Decimal, changes: Decimal = Decimal("0.00")):
    return ProjectBudget.objects.create(
        company=company,
        project=project,
        number=f"BUD-{next_seq():05d}",
        name="Буҷети асосӣ",
        status=ProjectBudget.Status.APPROVED,
        total_budget=total,
        approved_changes_total=changes,
        currency="TJS",
    )


def add_actual_cost(company, project, *, amount: Decimal, day: dt.date | None = None):
    """Хароҷоти ВОҚЕӢ (``basis=actual``, ``status=posted``).

    Маҳз ``actual`` ба ``EAC``/``VAC`` меравад — ``accrual`` ва ``cash``
    ченакҳои ДИГАРанд ва ҳеҷ гоҳ бо ҳам ҷамъ намешаванд.
    """
    code = create_cost_code(company, code=f"CC{next_seq():05d}", name="Хароҷот")
    return ProjectCostTransaction.objects.create(
        company=company,
        project=project,
        cost_code=code,
        source_type=ProjectCostTransaction.SourceType.MANUAL,
        basis=ProjectCostTransaction.Basis.ACTUAL,
        transaction_date=day or TODAY,
        currency="TJS",
        amount=amount,
        status=ProjectCostTransaction.Status.POSTED,
        # ``ck_cost_txn_posted_at_matches_status``: ҳолати ``posted`` бе
        # ``posted_at`` дар БАЗА манъ аст.
        posted_at=timezone.now(),
    )


def add_progress(
    company,
    project,
    *,
    planned: Decimal,
    actual: Decimal,
    delay_days: int = 0,
    day: dt.date | None = None,
):
    """Сурати пешрафти сатҳи ЛОИҲА (``wbs_node=None``).

    Маҳз ҳамин сатр манбаи пешрафти Маркази назорат аст — ҳамон роҳе, ки
    ``construction.services_analytics.progress`` меравад.
    """
    return ProgressSnapshot.objects.create(
        company=company,
        project=project,
        wbs_node=None,
        snapshot_date=day or TODAY,
        method="equal",
        planned_progress=planned,
        actual_progress=actual,
        variance=actual - planned,
        schedule_delay_days=delay_days,
        forecast_completion=(day or TODAY) + dt.timedelta(days=delay_days),
        at_risk=delay_days > 0,
        is_stale=False,
    )


def add_wbs_node(company, project, code=None) -> WorkBreakdownNode:
    """Гиреҳи решагии WBS. ``ScheduleEntry`` бе гиреҳ вуҷуд дошта наметавонад."""
    tag = code or f"WBS{next_seq():05d}"
    return WorkBreakdownNode.objects.create(
        company=company,
        project=project,
        parent=None,
        code=tag,
        name=tag,
        path="",
        depth=0,
        weight=Decimal("1"),
        node_type=WorkBreakdownNode.NodeType.WORK_PACKAGE,
        status=WorkBreakdownNode.Status.ACTIVE,
    )


def add_schedule(company, project, *, overdue: int = 0, on_time: int = 0):
    """Ҷадвал бо сатрҳои мӯҳлатгузашта ва дар вақт иҷрошуда.

    Ҳар сатр гиреҳи WBS-и ХУДРО мегирад: ``uq_schedule_entry_node`` як
    гиреҳро дар як ҷадвал такрор кардан намемонад.
    """
    schedule = ConstructionSchedule.objects.create(
        company=company, project=project, name="Ҷадвали асосӣ"
    )
    for _index in range(overdue):
        ScheduleEntry.objects.create(
            company=company,
            schedule=schedule,
            node=add_wbs_node(company, project),
            planned_start=TODAY - dt.timedelta(days=60),
            planned_end=TODAY - dt.timedelta(days=30),
            actual_start=TODAY - dt.timedelta(days=55),
        )
    for _index in range(on_time):
        ScheduleEntry.objects.create(
            company=company,
            schedule=schedule,
            node=add_wbs_node(company, project),
            planned_start=TODAY - dt.timedelta(days=60),
            planned_end=TODAY - dt.timedelta(days=30),
            actual_start=TODAY - dt.timedelta(days=55),
            actual_end=TODAY - dt.timedelta(days=31),
        )
    return schedule


def add_milestones(company, project, *, achieved_on_time: int = 0, missed: int = 0):
    for index in range(achieved_on_time):
        ConstructionMilestone.objects.create(
            company=company,
            project=project,
            name=f"Marra {index}",
            planned_date=TODAY - dt.timedelta(days=20),
            actual_date=TODAY - dt.timedelta(days=21),
            status=ConstructionMilestone.Status.ACHIEVED,
        )
    for index in range(missed):
        ConstructionMilestone.objects.create(
            company=company,
            project=project,
            name=f"Marraи гумшуда {index}",
            planned_date=TODAY - dt.timedelta(days=15),
            status=ConstructionMilestone.Status.MISSED,
        )


def add_tasks(company, project, *, open_count: int = 0, overdue: int = 0):
    for index in range(open_count):
        ConstructionTask.objects.create(
            company=company,
            project=project,
            title=f"Вазифа {index}",
            status=ConstructionTask.Status.IN_PROGRESS,
            planned_end_date=TODAY + dt.timedelta(days=10),
        )
    for index in range(overdue):
        ConstructionTask.objects.create(
            company=company,
            project=project,
            title=f"Вазифаи гузашта {index}",
            status=ConstructionTask.Status.IN_PROGRESS,
            planned_end_date=TODAY - dt.timedelta(days=5),
        )


def project_location(company, project) -> ConstructionLocation:
    """Ҷойгиршавии сатҳи ЛОИҲА. ``ConstructionDefect.location`` ҳатмист."""
    existing = ConstructionLocation.objects.filter(
        company=company, project=project, kind=ConstructionLocation.Kind.PROJECT
    ).first()
    if existing is not None:
        return existing
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.PROJECT,
        label=project.code,
    )


def add_defects(company, project, *, critical: int = 0, overdue: int = 0, closed: int = 0):
    for index in range(critical):
        ConstructionDefect.objects.create(
            company=company,
            project=project,
            location=project_location(company, project),
            short_code=f"D{next_seq():05d}",
            title=f"Нуқси критикӣ {index}",
            severity=DefectSeverity.CRITICAL,
            status=DefectStatus.OPEN,
            due_date=TODAY + dt.timedelta(days=5),
        )
    for index in range(overdue):
        ConstructionDefect.objects.create(
            company=company,
            project=project,
            location=project_location(company, project),
            short_code=f"D{next_seq():05d}",
            title=f"Нуқси гузашта {index}",
            severity=DefectSeverity.MEDIUM,
            status=DefectStatus.OPEN,
            due_date=TODAY - dt.timedelta(days=3),
        )
    for index in range(closed):
        ConstructionDefect.objects.create(
            company=company,
            project=project,
            location=project_location(company, project),
            short_code=f"D{next_seq():05d}",
            title=f"Нуқси басташуда {index}",
            severity=DefectSeverity.LOW,
            status=DefectStatus.VERIFIED,
        )


def add_inspections(company, project, *, passed: int = 0, failed: int = 0):
    for index in range(passed):
        Inspection.objects.create(
            company=company,
            project=project,
            title=f"Санҷиши гузашта {index}",
            inspection_type=InspectionType.STRUCTURAL,
            status=InspectionStatus.PASSED,
        )
    for index in range(failed):
        Inspection.objects.create(
            company=company,
            project=project,
            title=f"Санҷиши афтода {index}",
            inspection_type=InspectionType.STRUCTURAL,
            status=InspectionStatus.FAILED,
        )


def add_units(
    company,
    project,
    *,
    available: int = 0,
    reserved: int = 0,
    sold: int = 0,
    price: Decimal = Decimal("500000.00"),
) -> Building:
    """Бино + ошёна + квартираҳо бо ҳолатҳои додашуда."""
    building = Building.objects.create(
        company=company,
        project=project,
        name=f"Бинои {project.code}",
        code=f"B{next_seq():04d}",
        address="Душанбе",
    )
    floor = Floor.objects.create(company=company, building=building, number=1, label="1")
    plan = (
        (Unit.Status.AVAILABLE, available),
        (Unit.Status.RESERVED, reserved),
        (Unit.Status.SOLD, sold),
    )
    for status, count in plan:
        for index in range(count):
            Unit.objects.create(
                company=company,
                project=project,
                building=building,
                floor=floor,
                number=f"{status[:2]}{index}-{next_seq()}",
                status=status,
                rooms=2,
                floor_number=1,
                total_area=Decimal("60.00"),
                living_area=Decimal("40.00"),
                currency="TJS",
                base_price=price,
                final_price=price,
                current_price=price,
            )
    return building


def add_receivables(
    company,
    project,
    unit,
    *,
    scheduled: Decimal,
    paid: Decimal,
    overdue_items: int = 0,
) -> InstallmentPlan:
    """Муштарӣ + нақшаи қистӣ + сатрҳои ҷадвал.

    Муштарӣ БЕВОСИТА бо ORM сохта мешавад (бе даъватнома ва бе API): ин ҷо
    ҳадаф санҷиши ҷамъбасти қарз аст, на раванди фаъолсозии портал.
    """
    seq = next_seq()
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name="Муштарӣ",
        email=f"exec{seq}@example.com",
        primary_phone=f"9924470{seq:05d}",
    )
    customer = CustomerProfile.objects.create(
        company=company,
        contact=contact,
        customer_number=f"CUS-{seq:06d}",
        portal_status=PortalStatus.ACTIVE,
    )
    link = CustomerProperty.objects.create(
        company=company,
        customer=customer,
        unit=unit,
        project=project,
        status=PropertyLinkStatus.ACTIVE,
    )
    plan = InstallmentPlan.objects.create(
        company=company,
        customer=customer,
        property=link,
        plan_number=f"PLN-{seq:05d}",
        currency="TJS",
        total_amount=scheduled,
        financed_amount=scheduled,
        status=InstallmentPlanStatus.ACTIVE,
    )
    # Пардохти ТАСДИҚШУДА — маҳз он ба ``paid``-и ҷамъбасти ширкат меравад
    # (қоидаи №1-и ``services_payment``: танҳо ``confirmed``).
    CustomerPayment.objects.create(
        company=company,
        customer=customer,
        property=link,
        plan=plan,
        payment_number=f"PAY-{seq:05d}",
        payment_date=TODAY - dt.timedelta(days=59),
        amount=paid,
        currency="TJS",
        status=CustomerPaymentStatus.CONFIRMED,
        confirmed_at=timezone.now(),
    )
    # Як сатри «пардохтшуда» ва ``overdue_items`` сатри мӯҳлатгузашта.
    InstallmentScheduleItem.objects.create(
        company=company,
        plan=plan,
        sequence=1,
        due_date=TODAY - dt.timedelta(days=60),
        amount=paid,
        principal=paid,
        paid_amount=paid,
        status=InstallmentItemStatus.PAID,
    )
    remainder = scheduled - paid
    if overdue_items:
        chunk = (remainder / Decimal(overdue_items)).quantize(Decimal("0.01"))
        for index in range(overdue_items):
            InstallmentScheduleItem.objects.create(
                company=company,
                plan=plan,
                sequence=2 + index,
                due_date=TODAY - dt.timedelta(days=10 + index),
                amount=chunk,
                principal=chunk,
                paid_amount=Decimal("0.00"),
                status=InstallmentItemStatus.OVERDUE,
            )
    elif remainder > Decimal("0.00"):
        InstallmentScheduleItem.objects.create(
            company=company,
            plan=plan,
            sequence=2,
            due_date=TODAY + dt.timedelta(days=30),
            amount=remainder,
            principal=remainder,
            paid_amount=Decimal("0.00"),
            status=InstallmentItemStatus.UPCOMING,
        )
    return plan


# =============================================================================
# Се сенария
# =============================================================================
def build_healthy(company) -> Project:
    project = make_project(company, code=f"HEALTHY{next_seq()}", name="Лоиҳаи солим")
    add_budget(company, project, total=HEALTHY_BUDGET)
    add_actual_cost(company, project, amount=HEALTHY_ACTUAL)
    add_progress(
        company,
        project,
        planned=HEALTHY_PLANNED_PROGRESS,
        actual=HEALTHY_ACTUAL_PROGRESS,
        delay_days=0,
    )
    add_schedule(company, project, on_time=3)
    add_milestones(company, project, achieved_on_time=2)
    add_tasks(company, project, open_count=3)
    add_inspections(company, project, passed=6)
    building = add_units(company, project, available=6, reserved=1, sold=3)
    unit = Unit.objects.filter(building=building, status=Unit.Status.SOLD).first()
    add_receivables(
        company,
        project,
        unit,
        scheduled=Decimal("500000.00"),
        paid=Decimal("450000.00"),
    )
    return project


def build_at_risk(company) -> Project:
    project = make_project(company, code=f"ATRISK{next_seq()}", name="Лоиҳаи хатарнок")
    add_budget(company, project, total=AT_RISK_BUDGET)
    add_actual_cost(company, project, amount=AT_RISK_ACTUAL)
    add_progress(
        company,
        project,
        planned=AT_RISK_PLANNED_PROGRESS,
        actual=AT_RISK_ACTUAL_PROGRESS,
        delay_days=AT_RISK_DELAY_DAYS,
    )
    add_schedule(company, project, overdue=2, on_time=1)
    add_milestones(company, project, achieved_on_time=1, missed=1)
    add_tasks(company, project, open_count=2, overdue=2)
    add_inspections(company, project, passed=4, failed=2)
    building = add_units(company, project, available=8, reserved=2, sold=2)
    unit = Unit.objects.filter(building=building, status=Unit.Status.SOLD).first()
    add_receivables(
        company,
        project,
        unit,
        scheduled=Decimal("400000.00"),
        paid=Decimal("300000.00"),
        overdue_items=2,
    )
    return project


def build_critical(company) -> Project:
    project = make_project(company, code=f"CRIT{next_seq()}", name="Лоиҳаи бӯҳронӣ")
    add_budget(company, project, total=CRITICAL_BUDGET)
    add_actual_cost(company, project, amount=CRITICAL_ACTUAL)
    add_progress(
        company,
        project,
        planned=CRITICAL_PLANNED_PROGRESS,
        actual=CRITICAL_ACTUAL_PROGRESS,
        delay_days=CRITICAL_DELAY_DAYS,
    )
    add_schedule(company, project, overdue=5)
    add_milestones(company, project, missed=3)
    add_tasks(company, project, open_count=4, overdue=6)
    add_defects(company, project, critical=CRITICAL_DEFECTS, overdue=8)
    add_inspections(company, project, passed=2, failed=8)
    building = add_units(company, project, available=14, reserved=1, sold=1)
    unit = Unit.objects.filter(building=building, status=Unit.Status.SOLD).first()
    add_receivables(
        company,
        project,
        unit,
        scheduled=Decimal("600000.00"),
        paid=Decimal("100000.00"),
        overdue_items=3,
    )
    return project


# =============================================================================
# Phase 10.5 / 10.6 — хатар ва огоҳӣ
# =============================================================================
def risk_category(company, code="schedule"):
    """Категорияи хатар — луғати системавӣ lazily seed мешавад."""
    from apps.executive import services_risk

    return services_risk.resolve_category(company, code)


def make_risk(
    company,
    *,
    project=None,
    probability: int = 3,
    impact: int = 3,
    category_code: str = "schedule",
    title: str = "Хатари санҷишӣ",
    visibility: str = "normal",
    actor=None,
    **extra,
):
    """Хатар БЕВОСИТА аз сервис — ҳамон роҳе, ки API меравад.

    ORM-и хом истифода намешавад: маҳз ``create_risk`` ``exposure``/``level``-ро
    месозад ва тест набояд онҳоро дастӣ ҳисоб кунад.
    """
    from apps.executive import services_risk

    return services_risk.create_risk(
        company=company,
        actor=actor,
        title=title,
        category=risk_category(company, category_code),
        probability=probability,
        impact=impact,
        project=project,
        visibility=visibility,
        **extra,
    )


def make_alert_rule(
    company,
    *,
    code: str = "delay_rule",
    metric: str = "schedule.delay_days",
    operator: str = "gt",
    threshold: str = "5",
    severity: str = "high",
    category: str = "schedule",
    auto_resolve: bool = True,
    cooldown_hours: int = 0,
    is_active: bool = True,
):
    from apps.executive.models_alert import ExecutiveAlertRule

    return ExecutiveAlertRule.objects.create(
        company=company,
        code=code,
        name=code,
        category=category,
        metric=metric,
        operator=operator,
        threshold=Decimal(threshold),
        severity=severity,
        is_active=is_active,
        auto_resolve=auto_resolve,
        cooldown_hours=cooldown_hours,
    )


def approval_policy(company, document_type, *, role: str, min_amount="0"):
    """Сиёсати тасдиқ бо ЯК қадами нақшӣ — барои inbox-и §66."""
    from apps.procurement.models_foundation import ApprovalPolicy, ApprovalStep

    policy = ApprovalPolicy.objects.create(
        company=company,
        document_type=document_type,
        min_amount=Decimal(min_amount),
        is_active=True,
    )
    ApprovalStep.objects.create(company=company, policy=policy, sequence=1, approver_role=role)
    return policy


def ready_portfolio(make_company, *, name=None, slug=None) -> dict[str, Any]:
    """Ширкат бо СЕ лоиҳаи сенарияи гуногун.

    Бармегардонад: ``company``, ``owner``, ``membership`` ва се лоиҳа бо
    номҳои ``healthy``/``at_risk``/``critical``.
    """
    seq = next_seq()
    company, owner, membership = make_company(
        name or f"Executive {seq}", slug=slug or f"exec-{seq}"
    )
    return {
        "company": company,
        "owner": owner,
        "membership": membership,
        "healthy": build_healthy(company),
        "at_risk": build_at_risk(company),
        "critical": build_critical(company),
    }
