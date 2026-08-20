"""Доираи ЛОИҲА дар модули молия — қабати дуюм пас аз ҷудокунии tenant.

*** КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ФАЙЛ МЕБАНДАД ***

То ин тағйир ҳамаи viewset-ҳои молия танҳо ``TenantScopedViewSetMixin``
доштанд, яъне ЯГОНА савол «кадом ширкат?» буд. Дар ширкати QA мудири лоиҳа
бо СИФР таъинот дар ``/finance/invoices/`` ҲАМОН 8 ҳисобномаро мегирифт, ки
соҳиб мегирифт; муҳандис ва прораб низ ҳамон рақамро. ``?project=`` дар
analytics ҳеҷ гоҳ бо таъиноти даъваткунанда санҷида намешуд —
``/finance/analytics/project/?project=<лоиҳаи бегона>`` **200** медод.

Ҳар тести ин файл маҳз як банди сиёсатро мебандад:

УМУМИШИРКАТӢ  → ``owner`` ва нақшҳои дорои ``project.view_all`` → ҳама лоиҳа;
ДОИРАИ ЛОИҲА  → нақшҳои маҳдуд → ТАНҲО лоиҳаҳои ``ConstructionRoleAssignment``;
БЕ ТАЪИНОТ    → рӯйхати ХОЛӢ (на тамоми ширкат!);
БЕРУН АЗ ДОИРА→ **404**, на 403 — ҳамон қарордоди ҷудокунии tenant.

*** ЧАРО НАҚШҲО БО НОМ ГИРИФТА МЕШАВАНД, ВАЛЕ КОД БО НОМ ҚАРОР НАМЕГИРАД ***

Тест бояд сиёсати ВОҚЕИИ маҳсулотро бисанҷад, бинобар ин нақшҳои воқеӣ
(``engineer``, ``accountant``) истифода мешаванд. Худи қабати авторизатсия
ҳеҷ номи нақшро намебинад — он танҳо ``COMPANY_WIDE_PROJECT_CODES``-ро
мепурсад (ниг. ``apps/permissions/services/authz.py``). Тести
``test_company_wide_access_follows_the_permission_not_the_role_name`` маҳз
ҳаминро исбот мекунад: нақши ФАРМОИШИИ бо номи тасодуфӣ, вале бо ҳамон код,
ҳамон доираро мегирад.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.finance import services_periods
from apps.finance.models_budget import BudgetLine, ProjectBudget
from apps.finance.models_cost import ProjectCostTransaction
from apps.finance.models_foundation import CostCategory, CostCenter, CostCode
from apps.finance.models_invoice import VendorInvoice
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db, pytest.mark.security]

INVOICES_URL = "/api/v1/finance/invoices/"
BUDGETS_URL = "/api/v1/finance/budgets/"
BUDGET_LINES_URL = "/api/v1/finance/budget-lines/"
COST_CENTERS_URL = "/api/v1/finance/cost-centers/"
COST_TXN_URL = "/api/v1/finance/cost-transactions/"
CODES_URL = "/api/v1/finance/cost-codes/"
PORTFOLIO_URL = "/api/v1/finance/analytics/portfolio/"
PROJECT_ANALYTICS_URL = "/api/v1/finance/analytics/project/"
REPORTS_URL = "/api/v1/finance/reports/"

TODAY = dt.date(2026, 5, 1)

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


def _assign(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — манбаи ЯГОНАИ ҳақиқати доира."""
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _project(company, name) -> Project:
    return Project.objects.create(
        company=company, name=name, code=f"PS{_tag()}", status=Project.Status.ACTIVE
    )


def _cost_code(company) -> CostCode:
    category = CostCategory.objects.create(
        company=company, code=f"CAT{_tag()}", name="Мавод", kind=CostCategory.Kind.MATERIAL
    )
    return CostCode.objects.create(
        company=company, code=f"CC{_tag()}", name="Хароҷот", category=category
    )


def _budget(company, project, total="100000.00") -> ProjectBudget:
    return ProjectBudget.objects.create(
        company=company,
        project=project,
        number=f"BUD-{_tag()}",
        name="Буҷети асосӣ",
        status=ProjectBudget.Status.APPROVED,
        total_budget=Decimal(total),
        currency="TJS",
    )


def _invoice(company, project, *, total="1000.00") -> VendorInvoice:
    return VendorInvoice.objects.create(
        company=company,
        project=project,
        counterparty_name=f"Таъминкунанда {_tag()}",
        number=f"INV-{_tag()}",
        invoice_number=f"S-{_tag()}",
        invoice_date=TODAY,
        currency="TJS",
        subtotal=Decimal(total),
        total_amount=Decimal(total),
        status=VendorInvoice.Status.APPROVED,
    )


def _cost_txn(company, project, code, *, amount="500.00") -> ProjectCostTransaction:
    return ProjectCostTransaction.objects.create(
        company=company,
        project=project,
        cost_code=code,
        basis=ProjectCostTransaction.Basis.ACTUAL,
        status=ProjectCostTransaction.Status.POSTED,
        # ``ck_cost_txn_posted_at_matches_status``: сатри ``posted`` бе вақти
        # пост дар базаи PostgreSQL рад мешавад.
        posted_at=timezone.make_aware(dt.datetime.combine(TODAY, dt.time(9, 0))),
        transaction_date=TODAY,
        amount=Decimal(amount),
        currency="TJS",
        description="Хароҷоти воқеӣ",
    )


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ду лоиҳа, ҳар кадом бо буҷет, ҳисобнома ва ledger-и худ.

    ``engineer`` МАҲЗ ба лоиҳаи A таъин шудааст; ``stranger`` (ҳамон нақш)
    ба ҳеҷ лоиҳа. ``accountant`` умумиширкатист.
    """
    company, owner, _ = make_company("Сохтмон ҶДММ", slug=f"scope-{_tag()}")
    project_a = _project(company, "Лоиҳаи A")
    project_b = _project(company, "Лоиҳаи B")
    code = _cost_code(company)
    # Реестрҳои УМУМИШИРКАТӢ бояд сатр дошта бошанд, вагарна тести
    # «танг карда нашуд» бо 0 == 0 бемаъно мебуд.
    services_periods.get_or_create_period(company, year=TODAY.year, month=TODAY.month)

    for project, total, invoice_total, cost in (
        (project_a, "100000.00", "1000.00", "500.00"),
        (project_b, "700000.00", "9000.00", "4000.00"),
    ):
        budget = _budget(company, project, total)
        BudgetLine.objects.create(
            company=company,
            budget=budget,
            cost_code=code,
            amount=Decimal(total),
            contingency=Decimal("0.00"),
        )
        _invoice(company, project, total=invoice_total)
        _cost_txn(company, project, code, amount=cost)

    engineer, stranger, accountant = make_user(), make_user(), make_user()
    _member(company, engineer, "engineer")
    _member(company, stranger, "engineer")
    _member(company, accountant, "accountant")
    _assign(company, engineer, project_a)

    return {
        "company": company,
        "owner": owner,
        "a": project_a,
        "b": project_b,
        "code": code,
        "owner_client": auth_client(owner, company),
        # Муҳандиси ба лоиҳаи A таъиншуда.
        "scoped_client": auth_client(engineer, company),
        # Ҳамон нақш, вале БЕ ҳеҷ таъинот.
        "stranger_client": auth_client(stranger, company),
        # Нақши умумиширкатӣ (`project.view_all`).
        "wide_client": auth_client(accountant, company),
        "engineer": engineer,
        "stranger": stranger,
    }


def _ids(response) -> set[str]:
    return {row["id"] for row in response.json()["results"]}


# =============================================================================
# 1. Қабати authz — ``None`` ва ``()`` ду чизи ГУНОГУНАНД
# =============================================================================
def test_owner_has_no_project_restriction(scene, make_user):
    """``owner`` ҳамаи кодҳоро дорад → ``None`` (бе филтр)."""
    membership = Membership.objects.get(company=scene["company"], user=scene["owner"])
    assert authz.project_scope_ids(membership) is None


def test_assigned_user_is_narrowed_to_exactly_the_assignment(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["engineer"])
    assert authz.project_scope_ids(membership) == (scene["a"].pk,)


def test_user_without_assignment_gets_the_empty_tuple_not_none(scene):
    """``()`` ≠ ``None``: маҳз ин фарқ тамоми ширкатро баста нигоҳ медорад."""
    membership = Membership.objects.get(company=scene["company"], user=scene["stranger"])
    scope = authz.project_scope_ids(membership)
    assert scope == ()
    assert scope is not None


def test_company_wide_access_follows_the_permission_not_the_role_name(scene, make_user):
    """Нақши ФАРМОИШӢ бо номи бемаъно, вале бо коди дуруст → тамоми ширкат.

    Ин муҳофизи қоидаи «ҳеҷ гоҳ аз рӯи сатри ном қарор нагир» аст: агар касе
    рӯзе ``if role.code == "accountant"`` нависад, ин тест сурх мешавад.
    """
    company = scene["company"]
    user = make_user()
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(company=company, code=f"zzz{_tag()}", name="Нақши тасодуфӣ")
    for code in ("finance.view", authz.PROJECT_VIEW_ALL):
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")

    assert authz.project_scope_ids(membership) is None


# =============================================================================
# 2. Рӯйхатҳо — ҳамон endpoint, се ҷавоби гуногун
# =============================================================================
def test_owner_sees_every_project(scene):
    response = scene["owner_client"].get(INVOICES_URL)
    assert response.status_code == 200, response.data
    assert response.json()["count"] == 2


def test_scoped_user_sees_only_the_assigned_project(scene):
    response = scene["scoped_client"].get(INVOICES_URL)
    assert response.status_code == 200, response.data
    rows = response.json()["results"]
    assert [row["project"] for row in rows] == [str(scene["a"].pk)]


def test_user_without_any_assignment_gets_an_empty_list(scene):
    """*** МАРКАЗИИ ФАЙЛ *** — ``if not ids:``-и бепарво ин ҷо мемирад."""
    response = scene["stranger_client"].get(INVOICES_URL)
    assert response.status_code == 200, response.data
    assert response.json()["count"] == 0


def test_company_wide_role_is_not_narrowed(scene):
    response = scene["wide_client"].get(INVOICES_URL)
    assert response.status_code == 200, response.data
    assert response.json()["count"] == 2


@pytest.mark.parametrize("url", [INVOICES_URL, BUDGETS_URL, BUDGET_LINES_URL, COST_TXN_URL])
def test_every_project_scoped_registry_follows_the_same_rule(scene, url):
    """Реестрҳои фарзандӣ низ (роҳи майдон ``budget__project_id`` ва ғ.)."""
    assert scene["owner_client"].get(url).json()["count"] == 2
    assert scene["scoped_client"].get(url).json()["count"] == 1
    assert scene["stranger_client"].get(url).json()["count"] == 0


# =============================================================================
# 3. Объекти берун аз доира → 404, на 403
# =============================================================================
def test_out_of_scope_object_is_404_not_403(scene):
    """Лоиҳаи B умуман дар queryset нест → ҳамон ҷавоби cross-tenant."""
    foreign = VendorInvoice.objects.get(company=scene["company"], project=scene["b"])
    response = scene["scoped_client"].get(f"{INVOICES_URL}{foreign.pk}/")
    assert response.status_code == 404, response.data

    own = VendorInvoice.objects.get(company=scene["company"], project=scene["a"])
    assert scene["scoped_client"].get(f"{INVOICES_URL}{own.pk}/").status_code == 200


def test_forecast_endpoint_is_404_outside_scope(scene):
    """``/finance/projects/<id>/forecast/`` лоиҳаро аз URL мегирад, на аз queryset."""
    scoped = scene["scoped_client"]
    assert scoped.get(f"/api/v1/finance/projects/{scene['a'].pk}/forecast/").status_code == 200
    assert scoped.get(f"/api/v1/finance/projects/{scene['b'].pk}/forecast/").status_code == 404
    assert scoped.get(f"/api/v1/finance/projects/{scene['b'].pk}/cash-flow/").status_code == 404


def test_cost_summary_action_is_404_outside_scope(scene):
    """``detail=False``-и ``?project=`` — ``get_queryset`` ба он намерасад."""
    scoped = scene["scoped_client"]
    ok = scoped.get(f"{COST_TXN_URL}summary/", {"project": str(scene["a"].pk)})
    assert ok.status_code == 200, ok.data
    denied = scoped.get(f"{COST_TXN_URL}summary/", {"project": str(scene["b"].pk)})
    assert denied.status_code == 404, denied.data


# =============================================================================
# 4. FILTER FIRST → THEN AGGREGATE
# =============================================================================
def test_portfolio_totals_are_computed_after_the_scope_filter(scene):
    """Ҷамъбандии муҳандис лоиҳаи B-ро НАБОЯД ҳисоб кунад."""
    owner_data = scene["owner_client"].get(PORTFOLIO_URL).json()
    assert owner_data["totals"]["projects"] == 2
    assert Decimal(owner_data["totals"]["total_budget"]) == Decimal("800000.00")

    scoped_data = scene["scoped_client"].get(PORTFOLIO_URL).json()
    assert scoped_data["totals"]["projects"] == 1
    assert Decimal(scoped_data["totals"]["total_budget"]) == Decimal("100000.00")
    assert Decimal(scoped_data["totals"]["invoiced"]) == Decimal("1000.00")
    assert [row["project_id"] for row in scoped_data["projects"]] == [str(scene["a"].pk)]


def test_portfolio_of_a_user_without_assignment_is_all_zeroes(scene):
    data = scene["stranger_client"].get(PORTFOLIO_URL).json()
    assert data["totals"]["projects"] == 0
    assert Decimal(data["totals"]["total_budget"]) == Decimal("0.00")
    assert Decimal(data["totals"]["invoiced"]) == Decimal("0.00")
    assert data["projects"] == []


def test_portfolio_cache_is_not_shared_between_scopes(scene):
    """Кэши портфел бояд ба ДОИРА баста бошад, на танҳо ба ширкат.

    Соҳиб аввал мехонад ва кэшро пур мекунад; муҳандис пас аз ӯ набояд
    рақамҳои ӯро гирад.
    """
    first = scene["owner_client"].get(PORTFOLIO_URL).json()
    assert first["totals"]["projects"] == 2

    second = scene["scoped_client"].get(PORTFOLIO_URL).json()
    assert second["totals"]["projects"] == 1
    assert Decimal(second["totals"]["total_budget"]) == Decimal("100000.00")


def test_explicit_project_filter_outside_scope_is_404(scene):
    """``?project=<B>`` барои муҳандис → 404 (пештар **200** медод)."""
    scoped = scene["scoped_client"]
    ok = scoped.get(PROJECT_ANALYTICS_URL, {"project": str(scene["a"].pk)})
    assert ok.status_code == 200, ok.data

    denied = scoped.get(PROJECT_ANALYTICS_URL, {"project": str(scene["b"].pk)})
    assert denied.status_code == 404, denied.data

    # Соҳиб ҳамон ID-ро мебинад — яъне 404 маҳз аз ДОИРА аст, на аз набудан.
    assert (
        scene["owner_client"]
        .get(PROJECT_ANALYTICS_URL, {"project": str(scene["b"].pk)})
        .status_code
        == 200
    )


def test_actuals_analytics_sums_only_the_scoped_ledger(scene):
    url = "/api/v1/finance/analytics/actuals/"
    assert Decimal(scene["owner_client"].get(url).json()["total"]) == Decimal("4500.00")
    assert Decimal(scene["scoped_client"].get(url).json()["total"]) == Decimal("500.00")
    assert Decimal(scene["stranger_client"].get(url).json()["total"]) == Decimal("0.00")


# =============================================================================
# 5. Содирот — ҳамон доира, вагарна CSV дари фарохтар мешуд
# =============================================================================
def test_report_export_uses_the_same_scope_as_the_screen(scene, make_user, auth_client):
    """``finance.export`` роҳи дуюм ба ҲАМОН маълумот аст.

    Барои содирот нақши лоиҳавии дорои ``finance.export`` лозим аст —
    ``project_manager``. Ӯ ``project.view_all`` НАДОРАД.
    """
    company = scene["company"]
    planner = make_user()
    _member(company, planner, "project_manager")
    _assign(company, planner, scene["a"], role="project_manager")
    client = auth_client(planner, company)

    def _body(http_client) -> list[list[str]]:
        response = http_client.get(f"{REPORTS_URL}invoice_register/", {"format": "csv"})
        assert response.status_code == 200, response.content[:200]
        rows = [
            row
            for row in csv.reader(io.StringIO(response.content.decode("utf-8-sig")))
            if any(cell.strip() for cell in row)
        ]
        return rows[1:]  # бе сарлавҳа

    body = _body(client)
    assert len(body) == 1, body
    assert scene["a"].code in body[0]
    assert scene["b"].code not in [cell for row in body for cell in row]

    assert len(_body(scene["owner_client"])) == 2


# =============================================================================
# 6. Реестрҳои УМУМИШИРКАТӢ бетағйир мемонанд
# =============================================================================
@pytest.mark.parametrize(
    "url",
    [
        CODES_URL,
        "/api/v1/finance/cost-categories/",
        "/api/v1/finance/periods/",
    ],
)
def test_shared_registries_are_never_narrowed(scene, url):
    """CBS ва давраи молиявӣ ЯГОНАанд — маҳз аз ин рӯ ҳисоботи байнилоиҳавӣ
    имконпазир аст. Танг кардани онҳо коди хароҷотро аз муҳандиси лоиҳаи A
    пинҳон мекард ва сатри буҷети ӯ бе ном мемонд."""
    owner_count = scene["owner_client"].get(url).json()["count"]
    # Муқоисаи «0 == 0» ҳеҷ чизро исбот намекунад — реестр бояд сатр дошта бошад.
    assert owner_count > 0, url
    assert scene["scoped_client"].get(url).json()["count"] == owner_count
    assert scene["stranger_client"].get(url).json()["count"] == owner_count


def test_cost_center_without_a_project_stays_company_wide(scene):
    """FK-и ИХТИЁРӢ: сатри бе лоиҳа (анбори марказӣ) ба ҳама дида мешавад."""
    company = scene["company"]
    shared = CostCenter.objects.create(
        company=company,
        kind=CostCenter.Kind.DEPARTMENT,
        department="Идораи марказӣ",
        label="Идораи марказӣ",
    )
    own = CostCenter.objects.create(
        company=company,
        kind=CostCenter.Kind.PROJECT,
        project=scene["a"],
        label="Маркази лоиҳаи A",
    )
    foreign = CostCenter.objects.create(
        company=company,
        kind=CostCenter.Kind.PROJECT,
        project=scene["b"],
        label="Маркази лоиҳаи B",
    )

    visible = _ids(scene["scoped_client"].get(COST_CENTERS_URL))
    assert str(shared.pk) in visible
    assert str(own.pk) in visible
    assert str(foreign.pk) not in visible

    # Ва корбари БЕ таъинот ҳам сатри умумиширкатиро мебинад — вале ТАНҲО онро.
    stranger_visible = _ids(scene["stranger_client"].get(COST_CENTERS_URL))
    assert stranger_visible == {str(shared.pk)}


# =============================================================================
# 7. Маркази роҳбарият БЕТАҒЙИР монд
# =============================================================================
def test_executive_gate_still_refuses_a_user_without_executive_view(scene):
    """``accessible_project_ids`` то ҳол дарвозаи ``executive.view`` дорад.

    Ин муҳофизи ҷудокунист: ``project_scope_ids``-и нав ҳеҷ гоҳ рад намекунад
    (муҳандис ҳисобномаи худро бе ``executive.view`` мебинад), вале Маркази
    роҳбарият бояд ҳамон тавр баста монад.
    """
    from apps.common import exceptions as err

    membership = Membership.objects.get(company=scene["company"], user=scene["engineer"])
    assert not authz.has_permission(membership, authz.EXECUTIVE_VIEW)

    # Доираи умумӣ — кор мекунад.
    assert authz.project_scope_ids(membership) == (scene["a"].pk,)
    # Дарвозаи Марказ — ҳамон тавр рад мекунад.
    with pytest.raises(err.PermissionDenied):
        authz.accessible_project_ids(membership)


def test_executive_view_company_alone_still_opens_the_whole_company(scene, make_user):
    """``director`` ҳам дар Марказ ва ҳам дар молия тамоми ширкатро мебинад."""
    company = scene["company"]
    director = make_user()
    membership = _member(company, director, "director")
    assert authz.accessible_project_ids(membership) is None
    assert authz.project_scope_ids(membership) is None
