"""Phase 10.2 — портфели лоиҳаҳо.

Мавзӯи асосии файл: **портфел SCOPE-ро НАМЕКУШОЯД**. Ҳамин ки сатри
``portfolio_project_ids`` буриши scope-ро гум кунад, корбари дорои як лоиҳа
рӯйхати пурраи портфелро мебинад — ва ҳамаи тестҳои поин маҳз ҳамон лаҳзаро
мебанданд.
"""

from __future__ import annotations

import uuid

import pytest
from django.core.cache import cache

from apps.common import exceptions as err
from apps.executive import services_portfolio
from apps.executive.models_portfolio import (
    PortfolioStatus,
    ProjectPortfolio,
    ProjectPortfolioMembership,
)
from apps.permissions.services import authz
from tests import executive_fixtures as fx

pytestmark = [pytest.mark.django_db, pytest.mark.security]


@pytest.fixture(autouse=True)
def _clean_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def world(make_company):
    return fx.ready_portfolio(make_company)


def _portfolio(world, code="NORTH", **kwargs):
    return services_portfolio.create_portfolio(
        company=world["company"],
        actor=world["owner"],
        membership=world["membership"],
        name=kwargs.pop("name", "Портфели шимол"),
        code=code,
        **kwargs,
    )


def _fill(world, portfolio, *keys):
    for key in keys:
        services_portfolio.add_project(
            portfolio=portfolio, project=world[key], actor=world["owner"]
        )
    return portfolio


# =============================================================================
# 1. Сервис
# =============================================================================
def test_create_portfolio_writes_row_and_audit(world):
    from apps.audit.models import AuditEvent

    portfolio = _portfolio(world)
    assert portfolio.code == "NORTH"
    assert portfolio.status == PortfolioStatus.ACTIVE
    assert AuditEvent.objects.filter(
        company=world["company"], action="portfolio.created", entity_id=portfolio.pk
    ).exists()


def test_update_portfolio_records_audit(world):
    from apps.audit.models import AuditEvent

    portfolio = _portfolio(world)
    services_portfolio.update_portfolio(
        portfolio=portfolio,
        actor=world["owner"],
        membership=world["membership"],
        name="Портфели ҷанубӣ",
        status=PortfolioStatus.PAUSED,
    )
    portfolio.refresh_from_db()
    assert portfolio.name == "Портфели ҷанубӣ"
    assert portfolio.status == PortfolioStatus.PAUSED
    assert AuditEvent.objects.filter(
        company=world["company"], action="portfolio.updated", entity_id=portfolio.pk
    ).exists()


def test_update_rejects_unknown_field(world):
    portfolio = _portfolio(world)
    with pytest.raises(err.ValidationError):
        services_portfolio.update_portfolio(
            portfolio=portfolio, actor=world["owner"], secret_flag=True
        )


def test_duplicate_code_raises_conflict_not_integrity_error(world):
    _portfolio(world, code="DUP")
    with pytest.raises(err.Conflict):
        _portfolio(world, code="DUP")


def test_same_code_allowed_in_another_company(world, make_company):
    other = fx.ready_portfolio(make_company)
    _portfolio(world, code="SHARED")
    services_portfolio.create_portfolio(
        company=other["company"], actor=other["owner"], name="Ҳамон код", code="SHARED"
    )
    assert ProjectPortfolio.all_objects.filter(code="SHARED").count() == 2


def test_project_can_belong_to_several_portfolios(world):
    """§18 — як лоиҳа дар чанд портфел. Маҳз барои ҳамин FK дар лоиҳа НЕСТ."""
    first = _fill(world, _portfolio(world, code="P1"), "healthy")
    second = _fill(world, _portfolio(world, code="P2"), "healthy", "at_risk")
    assert services_portfolio.portfolio_project_ids(first, scope_ids=None) == (world["healthy"].pk,)
    assert set(services_portfolio.portfolio_project_ids(second, scope_ids=None)) == {
        world["healthy"].pk,
        world["at_risk"].pk,
    }


def test_adding_same_project_twice_conflicts(world):
    portfolio = _fill(world, _portfolio(world), "healthy")
    with pytest.raises(err.Conflict):
        services_portfolio.add_project(
            portfolio=portfolio, project=world["healthy"], actor=world["owner"]
        )


def test_removed_project_can_be_added_again_and_row_is_revived(world):
    """Ҳазфи нарм набояд илова кардани дубораро абадан бандад."""
    portfolio = _fill(world, _portfolio(world), "healthy")
    services_portfolio.remove_project(
        portfolio=portfolio, project=world["healthy"], actor=world["owner"]
    )
    assert services_portfolio.portfolio_project_ids(portfolio, scope_ids=None) == ()

    services_portfolio.add_project(
        portfolio=portfolio, project=world["healthy"], actor=world["owner"], note="аз нав"
    )
    assert services_portfolio.portfolio_project_ids(portfolio, scope_ids=None) == (
        world["healthy"].pk,
    )
    # Сатри нав СОХТА НАШУД — ҳамон сатр эҳё шуд.
    assert (
        ProjectPortfolioMembership.all_objects.filter(
            portfolio=portfolio, project=world["healthy"]
        ).count()
        == 1
    )


def test_cross_tenant_project_cannot_join_portfolio(world, make_company):
    other = fx.ready_portfolio(make_company)
    portfolio = _portfolio(world)
    with pytest.raises(err.PortfolioMembershipInvalid):
        services_portfolio.add_project(
            portfolio=portfolio, project=other["healthy"], actor=world["owner"]
        )


def test_manager_must_be_active_member_of_the_company(world, make_user):
    outsider = make_user(f"out-{uuid.uuid4().hex[:8]}@example.com")
    with pytest.raises(err.PortfolioMembershipInvalid):
        _portfolio(world, code="MGR", manager=outsider)


def test_removing_project_that_is_not_a_member_returns_not_found(world):
    portfolio = _portfolio(world)
    with pytest.raises(err.ExecutiveProjectNotFound):
        services_portfolio.remove_project(
            portfolio=portfolio, project=world["healthy"], actor=world["owner"]
        )


# =============================================================================
# 2. Scope — ҷони ин файл
# =============================================================================
def test_portfolio_project_ids_are_cut_by_scope(world, make_user):
    portfolio = _fill(world, _portfolio(world), "healthy", "at_risk", "critical")

    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["at_risk"])
    scope = authz.accessible_project_ids(membership)
    assert scope == (world["at_risk"].pk,)

    assert services_portfolio.portfolio_project_ids(portfolio, scope_ids=scope) == (
        world["at_risk"].pk,
    )


def test_empty_scope_yields_no_projects(world):
    """``()`` маънои «ҳеҷ лоиҳа» дорад — на «филтр нест»."""
    portfolio = _fill(world, _portfolio(world), "healthy", "at_risk")
    assert services_portfolio.portfolio_project_ids(portfolio, scope_ids=()) == ()


def test_none_scope_returns_every_member(world):
    portfolio = _fill(world, _portfolio(world), "healthy", "at_risk")
    assert len(services_portfolio.portfolio_project_ids(portfolio, scope_ids=None)) == 2


# =============================================================================
# 3. API
# =============================================================================
def test_portfolio_crud_via_api(world, auth_client):
    client = auth_client(world["owner"], world["company"])

    created = client.post(
        fx.PORTFOLIOS_URL,
        {"name": "Портфели А", "code": "PFA", "sort_order": 5},
        format="json",
    )
    assert created.status_code == 201, created.content
    portfolio_id = created.json()["id"]

    listing = client.get(fx.PORTFOLIOS_URL)
    assert listing.status_code == 200
    assert any(row["code"] == "PFA" for row in listing.json()["results"])

    patched = client.patch(
        f"{fx.PORTFOLIOS_URL}{portfolio_id}/",
        {"name": "Портфели Б", "code": "PFA"},
        format="json",
    )
    assert patched.status_code == 200, patched.content
    assert patched.json()["name"] == "Портфели Б"

    added = client.post(
        f"{fx.PORTFOLIOS_URL}{portfolio_id}/projects/",
        {"project": str(world["healthy"].pk)},
        format="json",
    )
    assert added.status_code == 201, added.content
    assert added.json()["project_ids"] == [str(world["healthy"].pk)]

    removed = client.delete(f"{fx.PORTFOLIOS_URL}{portfolio_id}/projects/{world['healthy'].pk}/")
    assert removed.status_code == 204

    deleted = client.delete(f"{fx.PORTFOLIOS_URL}{portfolio_id}/")
    assert deleted.status_code == 204
    assert not ProjectPortfolio.objects.filter(pk=portfolio_id).exists()


def test_api_hides_out_of_scope_projects_in_portfolio_row(world, auth_client, make_user):
    portfolio = _fill(world, _portfolio(world), "healthy", "at_risk", "critical")
    user = make_user(f"pm2-{uuid.uuid4().hex[:8]}@example.com")
    fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["critical"])

    client = auth_client(user, world["company"])
    body = client.get(f"{fx.PORTFOLIOS_URL}{portfolio.pk}/").json()
    assert body["project_ids"] == [str(world["critical"].pk)]
    assert body["project_count"] == 1


def test_read_requires_view_portfolio_permission(world, auth_client, make_user):
    user = make_user(f"eng-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="engineer")
    assert not authz.has_permission(membership, "executive.view_portfolio")
    client = auth_client(user, world["company"])
    assert client.get(fx.PORTFOLIOS_URL).status_code == 403


def test_write_requires_manage_portfolio_permission(world, auth_client, make_user):
    user = make_user(f"pm3-{uuid.uuid4().hex[:8]}@example.com")
    membership = fx.staff_member(world["company"], user, role="project_manager")
    assert authz.has_permission(membership, "executive.view_portfolio")
    assert not authz.has_permission(membership, "executive.manage_portfolio")
    client = auth_client(user, world["company"])
    assert client.get(fx.PORTFOLIOS_URL).status_code == 200
    response = client.post(fx.PORTFOLIOS_URL, {"name": "Не", "code": "NOPE"}, format="json")
    assert response.status_code == 403


def test_cross_tenant_portfolio_returns_404(world, auth_client, make_company):
    other = fx.ready_portfolio(make_company)
    foreign = services_portfolio.create_portfolio(
        company=other["company"], actor=other["owner"], name="Бегона", code="ALIEN"
    )
    client = auth_client(world["owner"], world["company"])
    response = client.get(f"{fx.PORTFOLIOS_URL}{foreign.pk}/")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "executive_portfolio_not_found"


def test_portfolio_kpi_endpoint_scopes_to_members(world, auth_client):
    portfolio = _fill(world, _portfolio(world), "healthy", "at_risk")
    client = auth_client(world["owner"], world["company"])
    response = client.get(f"/api/v1/executive/portfolios/{portfolio.pk}/kpis/")
    assert response.status_code == 200, response.content
    assert response.json()["count"] > 0


def test_unknown_portfolio_in_query_param_returns_404(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    response = client.get(fx.PROJECTS_URL, {"portfolio": str(uuid.uuid4())})
    assert response.status_code == 404


def test_stale_version_conflicts(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    created = client.post(
        fx.PORTFOLIOS_URL, {"name": "Версия", "code": "VER"}, format="json"
    ).json()
    response = client.patch(
        f"{fx.PORTFOLIOS_URL}{created['id']}/",
        {"name": "Дигар", "code": "VER", "expected_version": created["row_version"] + 5},
        format="json",
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "executive_stale_version"


# =============================================================================
# 4. Мигратсияи FK (ҳадафи KPI ба портфел)
# =============================================================================
def test_kpi_target_portfolio_is_a_foreign_key_now(world):
    """``ExecutiveKPITarget.portfolio`` дигар ``UUIDField``-и озод нест."""
    from django.db import models

    from apps.executive.models_foundation import ExecutiveKPITarget

    field = ExecutiveKPITarget._meta.get_field("portfolio")
    assert isinstance(field, models.ForeignKey)
    assert field.related_model is ProjectPortfolio


def test_dashboard_preference_default_portfolio_is_a_foreign_key(world):
    from django.db import models

    from apps.executive.models_foundation import ExecutiveDashboardPreference

    field = ExecutiveDashboardPreference._meta.get_field("default_portfolio")
    assert isinstance(field, models.ForeignKey)
    assert field.related_model is ProjectPortfolio
    assert field.remote_field.on_delete is models.SET_NULL
