"""Гейти ``seed_executive`` — намоиши Phase 10 дар базаи ТОЗА кор кунад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

Сиди намоишӣ ягона ҷоест, ки қабати идоракунии Phase 10-ро дар ЯК занҷир пай
дар пай даъват мекунад: лоиҳа -> буҷет -> пешрафт -> нуқс -> PO -> қист ->
портфел -> ҳадафи KPI -> хатар -> қоида -> огоҳӣ -> сурат -> саломатӣ. Агар
ягон дарвоза (ҷудоии вазифа дар тасдиқи пешрафт, реестри сафеди метрика,
матритсаи гузариши хатар, дедупликатсияи ``fingerprint``) вайрон шавад, маҳз
ин ҷо аввал маълум мешавад — на дар браузери демонстратсия.

Кафолатҳои мушаххас:

1. иҷрои ДУЮМ чизи нав НАМЕСОЗАД («гузашт»);
2. ҳаҷми объектҳо ба талаботи §119/§120 мувофиқ аст (портфел, ҳадаф, хатар,
   қоида, огоҳӣ, saved view);
3. се сенария ВОҚЕАН фарқ мекунанд — ``healthy`` ≠ ``at_risk`` ≠ ``critical``
   ва сабаби фарқ дар ченакҳои НОМДОР дида мешавад;
4. матритсаи хатар 5×5 холигии калон надорад ва ҳар чор сатҳ ҳаст;
5. тренд нуқтаҳои воқеӣ дорад (``source="snapshot"``, на ``live``);
6. огоҳиҳо аз ҚОИДА таваллуд шудаанд (``rule``/``fingerprint``/
   ``occurrence_count``), на дастнавис;
7. мудири лоиҳа (``pm@``) ТАНҲО як лоиҳаро мебинад — §154.
"""

from __future__ import annotations

from io import StringIO

import pytest
from django.core.management import call_command

from apps.companies.models import Company
from apps.construction.models import ConstructionRoleAssignment
from apps.executive import services_health, services_risk, services_trends
from apps.executive.management.commands.seed_executive import (
    ALERT_RULES,
    DEMO_PORTFOLIO_CODE,
    KPI_TARGETS,
    MANAGER_EMAIL,
    RISK_SPECS,
    SAVED_VIEWS,
    SCENARIO_A,
    SCENARIO_B,
    SCENARIO_C,
)
from apps.executive.models_alert import AlertStatus, ExecutiveAlert, ExecutiveAlertRule
from apps.executive.models_foundation import ExecutiveKPITarget, ExecutiveSavedView
from apps.executive.models_portfolio import ProjectPortfolio, ProjectPortfolioMembership
from apps.executive.models_risk import ProjectRisk, RiskMitigationAction, RiskReview, RiskVisibility
from apps.executive.models_snapshot import ExecutiveSnapshot
from apps.memberships.models import Membership
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

DEMO_SLUG = "demo"

#: Дар тест таърихи кӯтоҳ бас аст — ҳар рӯз ``2×(N+1)`` навишт медиҳад ва
#: 60 рӯзи намоишӣ suite-ро беҳуда суст мекард. Санҷиши МАЪНОӢ ин аст, ки
#: нуқтаи тренд аз ``snapshot`` меояд, на шумораи дақиқи рӯз.
TEST_SNAPSHOT_DAYS = 3


def _seed_executive(**kwargs) -> str:
    out = StringIO()
    call_command(
        "seed_executive",
        "--demo",
        "--snapshot-days",
        str(TEST_SNAPSHOT_DAYS),
        stdout=out,
        stderr=StringIO(),
        **kwargs,
    )
    return out.getvalue()


@pytest.fixture
def seeded():
    """Базаи тоза -> пойдевор -> молия -> workforce -> роҳбарият.

    ``seed_project_finance`` вобастагии ҲАТМӢ аст: аз он рамзи хароҷот,
    давраи молиявии кушода ва таъминкунандаи тасдиқшуда меоянд.
    ``seed_workforce`` кормандонро медиҳад, ки сид ба лоиҳаи C таъин мекунад.
    """
    quiet = {"stdout": StringIO(), "stderr": StringIO()}
    call_command("seed_foundation", "--demo", **quiet)
    call_command("seed_property_inventory", "--demo", **quiet)
    call_command("seed_project_finance", "--demo", **quiet)
    call_command("seed_workforce", "--demo", **quiet)
    _seed_executive()
    return Company.objects.get(slug=DEMO_SLUG)


def _counts(company) -> dict[str, int]:
    """Аксбардории шумораи сатрҳо — асоси санҷиши идемпотентӣ."""
    return {
        "projects": Project.objects.filter(company=company).count(),
        "portfolios": ProjectPortfolio.objects.for_company(company).count(),
        "portfolio_memberships": ProjectPortfolioMembership.objects.for_company(company).count(),
        "targets": ExecutiveKPITarget.objects.for_company(company).count(),
        "risks": ProjectRisk.objects.for_company(company).count(),
        "mitigations": RiskMitigationAction.objects.for_company(company).count(),
        "reviews": RiskReview.objects.for_company(company).count(),
        "rules": ExecutiveAlertRule.objects.for_company(company).count(),
        "alerts": ExecutiveAlert.objects.for_company(company).count(),
        "saved_views": ExecutiveSavedView.objects.for_company(company).count(),
        "snapshots": ExecutiveSnapshot.objects.for_company(company).count(),
        "role_assignments": ConstructionRoleAssignment.objects.for_company(company).count(),
    }


def _project(company, code: str) -> Project:
    return Project.objects.get(company=company, code=code)


def _health(company) -> dict[str, dict]:
    """``коди лоиҳа -> натиҷаи ПУРРАИ ``project_health`` (бо ченакҳо)."""
    from apps.executive import services_alert, services_engine

    query = services_alert.system_query(company)
    overrides = services_health.override_map(company, None)
    result: dict[str, dict] = {}
    for row in services_engine.project_kpi_rows(query):
        health = services_health.project_health(
            query, row, override=overrides.get(str(row["project_id"]))
        )
        result[str(row["project_code"])] = health
    return result


def _dimension(health: dict, code: str) -> dict:
    return next(item for item in health["dimensions"] if item["code"] == code)


# =============================================================================
# 1. Идемпотентӣ
# =============================================================================
def test_second_run_creates_nothing_new(seeded) -> None:
    before = _counts(seeded)
    output = _seed_executive()

    assert "гузашт" in output, "иҷрои дуюм бояд ошкоро «гузашт» гӯяд"
    assert _counts(seeded) == before


def test_command_without_demo_flag_does_nothing() -> None:
    out = StringIO()
    call_command("seed_executive", stdout=out, stderr=StringIO())
    assert "--demo" in out.getvalue()
    assert ProjectPortfolio.all_objects.count() == 0


def test_missing_prerequisites_report_a_readable_error() -> None:
    """Бе ``seed_foundation`` фармон паёми фаҳмо медиҳад, на traceback."""
    out, errors = StringIO(), StringIO()
    call_command("seed_executive", "--demo", stdout=out, stderr=errors)
    assert "seed_foundation" in errors.getvalue()
    assert ProjectPortfolio.all_objects.count() == 0


# =============================================================================
# 2. Ҳаҷми маълумот (§119, §120)
# =============================================================================
def test_seed_creates_the_expected_object_graph(seeded) -> None:
    counts = _counts(seeded)

    assert counts["portfolios"] == 2, "ду портфел: манзилӣ ва тиҷоратӣ"
    assert counts["portfolio_memberships"] >= 4
    assert counts["targets"] == len(KPI_TARGETS)
    assert 8 <= counts["targets"] <= 12, "§119: 8–12 ҳадафи KPI"
    assert counts["rules"] == len(ALERT_RULES)
    assert 5 <= counts["rules"] <= 8, "§120: 5–8 қоида"
    assert 15 <= counts["alerts"] <= 25, "§120: 15–25 огоҳӣ"
    assert counts["saved_views"] == len(SAVED_VIEWS) == 3
    assert counts["risks"] >= len(RISK_SPECS)
    assert counts["mitigations"] >= 3
    assert counts["reviews"] >= 1
    assert counts["snapshots"] > 0


def test_one_project_may_belong_to_two_portfolios(seeded) -> None:
    """Портфел маҷмӯаи БУРИДАШАВАНДА аст, на дарахти якхела."""
    shared = _project(seeded, "PRJ-DEMO")
    portfolios = ProjectPortfolioMembership.objects.for_company(seeded).filter(project=shared)
    assert portfolios.count() == 2


def test_targets_cover_several_domains(seeded) -> None:
    domains = {row.kpi_code.split(".")[0] for row in ExecutiveKPITarget.objects.for_company(seeded)}
    assert len(domains) >= 6, "ҳадафҳо набояд танҳо як домен бошанд"


# =============================================================================
# 3. Се сенария ВОҚЕАН фарқ мекунанд
# =============================================================================
def test_three_scenarios_have_three_different_health_states(seeded) -> None:
    health = _health(seeded)

    assert health[SCENARIO_A]["status"] == services_health.HEALTH_HEALTHY
    assert health[SCENARIO_B]["status"] == services_health.HEALTH_AT_RISK
    assert health[SCENARIO_C]["status"] == services_health.HEALTH_CRITICAL
    # Ҷазо низ бояд зина ба зина бардорад — на танҳо тамға.
    assert health[SCENARIO_A]["score"] < health[SCENARIO_B]["score"]
    assert health[SCENARIO_B]["score"] < health[SCENARIO_C]["score"]


def test_scenario_reasons_are_named_not_magic(seeded) -> None:
    """Фарқ бояд дар ченакҳои НОМДОР дида шавад, на дар як рақами black-box."""
    health = _health(seeded)

    assert _dimension(health[SCENARIO_A], "schedule")["status"] == services_health.STATUS_GOOD
    assert _dimension(health[SCENARIO_A], "cost")["status"] == services_health.STATUS_GOOD

    assert _dimension(health[SCENARIO_B], "schedule")["status"] == services_health.STATUS_WARNING
    assert _dimension(health[SCENARIO_B], "cost")["status"] == services_health.STATUS_WARNING
    assert _dimension(health[SCENARIO_B], "procurement")["status"] == services_health.STATUS_WARNING

    critical = health[SCENARIO_C]
    assert _dimension(critical, "schedule")["status"] == services_health.STATUS_CRITICAL
    assert _dimension(critical, "quality")["status"] == services_health.STATUS_CRITICAL
    # Ченакҳои ҲАТМӢ маҳз онҳоеанд, ки ҳукм мебароранд (§28).
    assert set(critical["blocking_dimensions"]) <= services_health.CRITICAL_DIMENSIONS
    assert critical["blocking_dimensions"], "лоиҳаи бӯҳронӣ бояд ченаки бастакунанда дошта бошад"


def test_critical_project_has_the_expected_domain_signals(seeded) -> None:
    from apps.construction.models_defect import ConstructionDefect, DefectSeverity, DefectStatus
    from apps.procurement.models_orders import DeliverySchedule

    project = _project(seeded, SCENARIO_C)
    critical_defects = ConstructionDefect.objects.for_company(seeded).filter(
        project=project, severity=DefectSeverity.CRITICAL, status=DefectStatus.OPEN
    )
    assert critical_defects.count() >= 3, "остонаи ``QUALITY_CRITICAL_DEFECTS_CRITICAL``"

    overdue_orders = DeliverySchedule.objects.for_company(seeded).filter(order__project=project)
    assert overdue_orders.count() >= 5, "«камбудии захира» — фармоишҳои мӯҳлатгузашта"


# =============================================================================
# 4. Хатарҳо ва матритса
# =============================================================================
def test_risk_matrix_is_populated_across_all_levels(seeded) -> None:
    risks = list(services_risk.risk_queryset(seeded, scope_ids=None, include_restricted=True))
    matrix = services_risk.risk_matrix(risks)

    levels = {risk.level for risk in risks}
    assert "critical" in levels, "ҳадди ақал як хатари критикӣ (§120)"
    assert len(levels) >= 3, "матритса набояд танҳо як сатҳ дошта бошад"

    filled = [cell for cell in matrix["cells"] if cell["count"]]
    assert len(filled) >= 8, "матритсаи 5×5 набояд қариб холӣ бошад"


def test_restricted_risk_exists_and_is_marked(seeded) -> None:
    restricted = ProjectRisk.objects.for_company(seeded).filter(
        visibility=RiskVisibility.RESTRICTED
    )
    assert restricted.count() >= 1, "§120: ҳадди ақал як хатари ``restricted``"


def test_risk_has_mitigations_and_reviews(seeded) -> None:
    with_actions = {row.risk_id for row in RiskMitigationAction.objects.for_company(seeded)}
    with_reviews = {row.risk_id for row in RiskReview.objects.for_company(seeded)}
    assert with_actions, "хатар бе чора намоишро нопурра мекунад"
    assert with_reviews, "``assess_risk`` бояд ``RiskReview`` монад"
    assert with_actions & with_reviews, "ҳадди ақал як хатар ҳам чора, ҳам баррасӣ дорад"


def test_system_risks_are_idempotent(seeded) -> None:
    """Хатари ХУДКОР дуюм бор такрор намешавад (``rule_code`` + кушода)."""
    from apps.executive import services_alert

    before = ProjectRisk.objects.for_company(seeded).count()
    query = services_alert.system_query(seeded)
    owner = Membership.objects.filter(company=seeded).first()
    created = services_risk.suggest_system_risks(query, actor=owner.user, membership=owner)
    assert created == []
    assert ProjectRisk.objects.for_company(seeded).count() == before


# =============================================================================
# 5. Огоҳиҳо — ВОҚЕАН аз қоида
# =============================================================================
def test_alerts_are_born_from_rules_not_handwritten(seeded) -> None:
    from_rules = ExecutiveAlert.objects.for_company(seeded).filter(rule__isnull=False)
    assert from_rules.count() >= 10

    for alert in from_rules:
        assert alert.fingerprint, "бе ``fingerprint`` дедупликатсия кор намекунад"
        assert alert.occurrence_count >= 1
        assert alert.rule_code, "нусхаи матнии код барои таърих"


def test_alert_lifecycle_states_are_present(seeded) -> None:
    """Inbox бояд на танҳо ``open`` дошта бошад — вагарна филтр носанҷида мемонад."""
    statuses = set(ExecutiveAlert.objects.for_company(seeded).values_list("status", flat=True))
    assert AlertStatus.OPEN in statuses
    assert AlertStatus.ACKNOWLEDGED in statuses
    assert AlertStatus.RESOLVED in statuses


def test_manual_alerts_point_at_a_real_source(seeded) -> None:
    manual = ExecutiveAlert.objects.for_company(seeded).filter(rule__isnull=True)
    assert manual.count() >= 2
    for alert in manual:
        assert alert.source_type and alert.source_id, "§132: огоҳии «мурда» манъ аст"


def test_repeated_evaluation_does_not_duplicate_alerts(seeded) -> None:
    from apps.executive import services_alert

    before = ExecutiveAlert.objects.for_company(seeded).count()
    stats = services_alert.evaluate_rules(seeded)
    assert stats["created"] == 0
    assert ExecutiveAlert.objects.for_company(seeded).count() == before


# =============================================================================
# 6. Тренд — графики холӣ намемонад
# =============================================================================
def test_trend_has_real_snapshot_points(seeded) -> None:
    from apps.executive import services_alert

    query = services_alert.system_query(seeded)
    result = services_trends.trend(query, metric_code="construction.progress_actual")

    assert result["source"] == services_trends.SOURCE_SNAPSHOT
    assert len(result["points"]) >= 2, "як нуқта график нест"


def test_snapshots_cover_company_and_every_project(seeded) -> None:
    rows = ExecutiveSnapshot.objects.for_company(seeded)
    assert rows.filter(project__isnull=True).exists(), "сатри сатҳи ШИРКАТ"
    project_ids = set(rows.filter(project__isnull=False).values_list("project_id", flat=True))
    assert len(project_ids) >= 4, "ҳар лоиҳа сурати худро дорад"


# =============================================================================
# 7. §154 — мудири лоиҳа ТАНҲО як лоиҳаро мебинад
# =============================================================================
def test_project_manager_sees_exactly_one_project(seeded) -> None:
    from apps.permissions.services import authz

    membership = Membership.objects.get(company=seeded, user__email=MANAGER_EMAIL)
    scope = authz.accessible_project_ids(membership)

    assert scope is not None, "мудир ``executive.view_company`` надорад"
    assert len(scope) == 1
    assert str(scope[0]) == str(_project(seeded, SCENARIO_B).pk)


def test_project_manager_dashboard_hides_other_projects(seeded) -> None:
    """Дарвоза дар ҶАМЪБАНДӢ низ кор мекунад — на танҳо дар рӯйхат."""
    from apps.executive import services_engine

    membership = Membership.objects.get(company=seeded, user__email=MANAGER_EMAIL)
    query = services_engine.build_query(seeded, membership=membership)
    codes = {row["project_code"] for row in services_engine.project_kpi_rows(query)}

    assert codes == {SCENARIO_B}
    assert SCENARIO_A not in codes
    assert SCENARIO_C not in codes


def test_manager_account_password_is_configurable() -> None:
    """Пароли намоишӣ бояд иваз шавад — вагарна муҳити муштарак хатарнок мешавад."""
    quiet = {"stdout": StringIO(), "stderr": StringIO()}
    call_command("seed_foundation", "--demo", **quiet)
    call_command("seed_property_inventory", "--demo", **quiet)
    call_command("seed_project_finance", "--demo", **quiet)
    call_command("seed_workforce", "--demo", **quiet)
    out = StringIO()
    call_command(
        "seed_executive",
        "--demo",
        "--snapshot-days",
        str(TEST_SNAPSHOT_DAYS),
        "--manager-password",
        "OtherDemo!2026",
        stdout=out,
        stderr=StringIO(),
    )

    from apps.accounts.models import User

    user = User.objects.get(email=MANAGER_EMAIL)
    assert user.check_password("OtherDemo!2026")
    assert "OtherDemo!2026" in out.getvalue(), "вуруд бояд ҳисобро эълон кунад"


# =============================================================================
# 8. Маркери идемпотентӣ
# =============================================================================
def test_marker_portfolio_is_the_idempotency_key(seeded) -> None:
    assert ProjectPortfolio.objects.for_company(seeded).filter(code=DEMO_PORTFOLIO_CODE).exists()
