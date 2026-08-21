"""Оракули мавҷудият тавассути филтри FK-и молия.

*** КАМБУДИИ ЗИНДА, КИ ИН ФАЙЛ МЕБАНДАД ***

``ProjectScopedViewSetMixin`` сатрҳои ҶАВОБро мебурад, вале қиммати
``?invoice=<id>`` пеш аз он ба ``ModelChoiceFilter`` меафтад, ва он рӯйхати
интихоби худро аз ``Model._default_manager`` — БЕ ширкат ва БЕ лоиҳа —
месозад. Дар стеки QA::

    GET /finance/invoice-lines/?invoice=<ҳисобномаи ВОҚЕИИ лоиҳаи бегона>
        -> 200 {"count": 0}
    GET /finance/invoice-lines/?invoice=<UUID-и тамоман набуда>
        -> 400 validation_error / invalid_choice
    GET /finance/invoice-lines/?invoice=<ҳисобномаи ШИРКАТИ ДИГАР>
        -> 200 {"count": 0}          ← оракул на танҳо байни лоиҳаҳо

Фарқи ин ду ҷавоб ба корбар имкон медод UUID-ро «санҷад»: сатри воқеӣ ва
UUID-и хаёлӣ ҷавоби ГУНОГУН медоданд.

Ҳар тест ду дархостро ҶУФТ месанҷад: як қиммати ВОҚЕИИ берун аз доира ва як
UUID-и тамоман набуда бояд ҶАВОБИ ЯКХЕЛА диҳанд. Танҳо баробарии ҳамин ҷуфт
оракулро мебандад — санҷиши як тараф ҳеҷ чиз исбот намекунад.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest

from apps.construction.models import ConstructionRoleAssignment
from apps.finance.models_budget import BudgetLine, ProjectBudget
from apps.finance.models_foundation import CostCategory, CostCode
from apps.finance.models_invoice import VendorInvoice, VendorInvoiceLine
from apps.memberships.models import Membership
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db, pytest.mark.security]

INVOICES_URL = "/api/v1/finance/invoices/"
INVOICE_LINES_URL = "/api/v1/finance/invoice-lines/"
BUDGET_LINES_URL = "/api/v1/finance/budget-lines/"

#: UUID, ки дар ҳеҷ ҷадвал вуҷуд надорад — «тарафи дуюми ҷуфт».
GHOST = "11111111-2222-3333-4444-555555555555"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:05d}"


def _project(company, name) -> Project:
    return Project.objects.create(
        company=company, name=name, code=f"FS{_tag()}", status=Project.Status.ACTIVE
    )


def _member(company, user, codes, *, project=None):
    role_code = f"finscope{_tag()}"
    role = Role.objects.create(
        company=company, code=role_code, name=role_code, is_system=False, is_custom=True
    )
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role_code)
    create_default_scope(membership, "company")
    if project is not None:
        ConstructionRoleAssignment.objects.create(
            company=company, project=project, user=user, role="engineer"
        )
    return membership


def _cost_code(company) -> CostCode:
    category = CostCategory.objects.create(
        company=company, code=f"CAT{_tag()}", name="Category", kind="direct"
    )
    return CostCode.objects.create(
        company=company, category=category, code=f"CC{_tag()}", name="Code", depth=1
    )


def _invoice(company, project) -> VendorInvoice:
    return VendorInvoice.objects.create(
        company=company,
        project=project,
        number=f"INV-{_tag()}",
        invoice_number=f"SUP-{_tag()}",
        counterparty_name="Таъминкунандаи беруна",
        invoice_date=dt.date(2026, 5, 1),
        due_date=dt.date(2026, 6, 1),
        currency="TJS",
        subtotal=Decimal("100.00"),
        total_amount=Decimal("100.00"),
    )


def _budget(company, project) -> ProjectBudget:
    return ProjectBudget.objects.create(
        company=company,
        project=project,
        number=f"BUD-{_tag()}",
        name="Буҷет",
        currency="TJS",
        version=1,
    )


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ду лоиҳа дар ЯК ширкат + як ширкати БЕГОНА (оракули байни tenant)."""
    company, owner, _ = make_company("Молия ҶДММ", slug=f"fscope-{_tag()}")
    mine = _project(company, "Лоиҳаи ХУДӢ")
    other = _project(company, "Лоиҳаи БЕГОНА")

    other_company, other_owner, _ = make_company("Рақиб ҶДММ", slug=f"rival-{_tag()}")
    rival_project = _project(other_company, "Лоиҳаи рақиб")

    engineer = make_user()
    _member(company, engineer, ["finance.view"], project=mine)

    invoice_mine = _invoice(company, mine)
    invoice_other = _invoice(company, other)
    invoice_rival = _invoice(other_company, rival_project)
    code = _cost_code(company)
    VendorInvoiceLine.objects.create(
        company=company,
        invoice=invoice_mine,
        cost_code=code,
        description="сатри худӣ",
        quantity=Decimal("1"),
        unit_rate=Decimal("100.00"),
        amount=Decimal("100.00"),
    )
    VendorInvoiceLine.objects.create(
        company=company,
        invoice=invoice_other,
        cost_code=code,
        description="сатри бегона",
        quantity=Decimal("1"),
        unit_rate=Decimal("100.00"),
        amount=Decimal("100.00"),
    )

    budget_mine = _budget(company, mine)
    budget_other = _budget(company, other)
    for budget in (budget_mine, budget_other):
        BudgetLine.objects.create(
            company=company,
            budget=budget,
            cost_code=code,
            description="сатри буҷет",
            amount=Decimal("10.00"),
        )

    return {
        "company": company,
        "mine": mine,
        "other": other,
        "rival_project": rival_project,
        "invoice_mine": invoice_mine,
        "invoice_other": invoice_other,
        "invoice_rival": invoice_rival,
        "budget_mine": budget_mine,
        "budget_other": budget_other,
        "client": auth_client(engineer, company),
        "owner_client": auth_client(owner, company),
        "rival_client": auth_client(other_owner, other_company),
    }


def _pair(client, url, param, real_out_of_scope, ghost=GHOST):
    """``(ҷавоби қиммати воқеии берун аз доира, ҷавоби UUID-и хаёлӣ)``."""
    return (
        client.get(f"{url}?{param}={real_out_of_scope}"),
        client.get(f"{url}?{param}={ghost}"),
    )


def _same(first, second) -> None:
    """Ду ҷавоб бояд аз ҳам ФАРҚ НАДОШТА БОШАНД — маҳз ин оракулро мебандад."""
    assert (
        first.status_code == second.status_code
    ), f"оракул: сатри воқеӣ {first.status_code}, UUID-и хаёлӣ {second.status_code}"
    if first.status_code == 200:
        assert first.json()["count"] == second.json()["count"]
    else:
        assert first.json()["error"]["code"] == second.json()["error"]["code"]


# =============================================================================
# 1. Доираи ЛОИҲА — ҳамон ҷуфте, ки дар аудит фарқ дошт
# =============================================================================
def test_invoice_lines_fk_filter_gives_the_same_answer_for_real_and_ghost(scene):
    real, ghost = _pair(scene["client"], INVOICE_LINES_URL, "invoice", scene["invoice_other"].pk)
    _same(real, ghost)
    assert real.status_code == 400
    assert real.json()["error"]["details"][0]["field"] == "invoice"


def test_budget_lines_fk_filter_gives_the_same_answer_for_real_and_ghost(scene):
    real, ghost = _pair(scene["client"], BUDGET_LINES_URL, "budget", scene["budget_other"].pk)
    _same(real, ghost)
    assert real.status_code == 400


def test_invoices_project_filter_gives_the_same_answer_for_real_and_ghost(scene):
    real, ghost = _pair(scene["client"], INVOICES_URL, "project", scene["other"].pk)
    _same(real, ghost)
    assert real.status_code == 400


# =============================================================================
# 2. Оракули байни TENANT — ҳатто барои соҳиб
# =============================================================================
def test_cross_tenant_fk_value_is_indistinguishable_from_a_ghost_uuid(scene):
    """Ҳисобномаи ШИРКАТИ ДИГАР бояд ҳамон ҷавоби UUID-и набударо диҳад."""
    for client_key in ("client", "owner_client"):
        real, ghost = _pair(
            scene[client_key], INVOICE_LINES_URL, "invoice", scene["invoice_rival"].pk
        )
        _same(real, ghost)
        assert real.status_code == 400, client_key


def test_cross_tenant_project_filter_is_indistinguishable_from_a_ghost_uuid(scene):
    real, ghost = _pair(scene["owner_client"], INVOICES_URL, "project", scene["rival_project"].pk)
    _same(real, ghost)
    assert real.status_code == 400


# =============================================================================
# 3. Тарафи муқобил — филтри ҚОНУНӢ бояд кор кунад
# =============================================================================
def test_in_scope_fk_filter_still_returns_rows(scene):
    response = scene["client"].get(f"{INVOICE_LINES_URL}?invoice={scene['invoice_mine'].pk}")
    assert response.status_code == 200, response.data
    assert response.json()["count"] == 1
    assert response.json()["results"][0]["description"] == "сатри худӣ"


def test_owner_keeps_full_access_to_every_project_of_the_own_company(scene):
    for invoice in (scene["invoice_mine"], scene["invoice_other"]):
        response = scene["owner_client"].get(f"{INVOICE_LINES_URL}?invoice={invoice.pk}")
        assert response.status_code == 200, response.data
        assert response.json()["count"] == 1


def test_budget_filter_of_the_own_project_still_returns_rows(scene):
    response = scene["client"].get(f"{BUDGET_LINES_URL}?budget={scene['budget_mine'].pk}")
    assert response.status_code == 200, response.data
    assert response.json()["count"] == 1


def test_project_filter_of_the_own_project_still_returns_rows(scene):
    response = scene["client"].get(f"{INVOICES_URL}?project={scene['mine'].pk}")
    assert response.status_code == 200, response.data
    assert response.json()["count"] == 1


def test_non_project_fk_filters_are_left_untouched(scene):
    """``cost_code`` сатҳи ШИРКАТ аст — маҳдуд кардани он филтрро мешикаст."""
    code = CostCode.objects.filter(company=scene["company"]).first()
    response = scene["client"].get(f"{INVOICE_LINES_URL}?cost_code={code.pk}")
    assert response.status_code == 200, response.data
    # Танҳо сатри лоиҳаи худӣ — доираи QUERYSET кор мекунад, филтр не.
    assert response.json()["count"] == 1


# =============================================================================
# 4. Ҷадвали роҳҳо — ҳар роҳ бояд ВОҚЕАН дар ORM кор кунад
# =============================================================================
def test_every_declared_project_path_resolves_in_the_orm():
    """Роҳи хатонавишт ``FieldError``-и вақти иҷро медод — ва он танҳо дар
    ҳамон як endpoint-и филтршуда зоҳир мешуд, яъне дер."""
    from django.apps import apps as django_apps

    from apps.finance.filters_scope import PROJECT_PATHS

    for label, path in PROJECT_PATHS.items():
        model = django_apps.get_model(label)
        # Иҷрои воқеии пурсиш — ``FieldError`` маҳз ин ҷо мебарояд.
        model.objects.filter(**{f"{path}__in": [uuid.uuid4()]}).exists()
