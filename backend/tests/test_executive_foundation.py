"""Phase 10 W0 — пойдевори Маркази назорати роҳбарият.

Ин файл ТАНҲО пойдеворро месанҷад: scope-и лоиҳа, дарвозаи иҷозат, реестрҳои
муштарак (иҷозат, хато, KPI, рӯйдод), ҳисоби ҳолати ҳадаф ва wiring-и URL.
Ҳисоби ҚИМАТИ KPI дар ин мавҷ вуҷуд надорад ва санҷида намешавад.

Муҳимтарин тести файл ``test_project_scope_q_empty_tuple_matches_no_rows`` аст:
он фарқи ``None`` ва ``()``-ро дар қабати scope мебандад. Як ``if not ids:``-и
бепарво дар оянда маҳз ҳамин ҷо сурх мешавад.
"""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

import pytest
from rest_framework.test import APIRequestFactory

from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.common.permissions_drf import HasActiveCompany, HasPermission
from apps.executive import events as executive_events
from apps.executive import services_kpi
from apps.executive.kpi_registry import (
    KPI_DIRECTIONS,
    KPI_DOMAINS,
    KPI_REGISTRY,
    KPI_UNITS,
    KPIDirection,
)
from apps.executive.models_foundation import ExecutiveKPITarget, ExecutiveSavedView
from apps.executive.views_foundation import (
    _PERMISSION_DENY_ALL,
    ExecutiveKPIViewSet,
    ExecutivePreferenceView,
    ExecutiveSavedViewViewSet,
    ExecutiveTargetViewSet,
)
from apps.memberships.models import Membership, MemberType
from apps.permissions.constants import ALL_CODES, ROLE_TEMPLATES
from apps.permissions.services import assign_role, authz, create_default_scope

pytestmark = [pytest.mark.django_db, pytest.mark.security]

KPIS_URL = "/api/v1/executive/kpis/"
TARGETS_URL = "/api/v1/executive/targets/"
PREFERENCES_URL = "/api/v1/executive/preferences/"
SAVED_VIEWS_URL = "/api/v1/executive/saved-views/"

#: §109 — 17 коди хатои Phase 10 бо статуси HTTP-и интизорӣ. Рӯйхат ҚАСДАН
#: такрор мешавад (на аз худи ``errors.py`` гирифта мешавад): маҳз ҳамин
#: такрор хатои тасодуфии тағйири статусро дар review намоён мекунад.
EXECUTIVE_ERROR_CODES: dict[str, int] = {
    "executive_access_denied": 403,
    "executive_project_not_found": 404,
    "executive_portfolio_not_found": 404,
    "kpi_not_found": 404,
    "kpi_target_invalid": 422,
    "portfolio_membership_invalid": 422,
    "risk_not_found": 404,
    "risk_transition_invalid": 422,
    "risk_assessment_invalid": 422,
    "alert_not_found": 404,
    "alert_transition_invalid": 422,
    "alert_already_resolved": 409,
    "executive_date_range_invalid": 422,
    "executive_wrong_tenant": 403,
    "executive_stale_version": 409,
    "executive_snapshot_not_found": 404,
    "executive_saved_view_not_found": 404,
}

#: Реестри иҷозатҳо — низ ҚАСДАН такрор мешавад.
EXECUTIVE_PERMISSION_CODES = [
    "executive.view",
    "executive.view_company",
    "executive.view_portfolio",
    "executive.view_sales",
    "executive.view_financial",
    "executive.view_operations",
    "executive.view_workforce",
    "executive.view_customers",
    "executive.view_sensitive",
    "executive.manage_targets",
    "executive.manage_portfolio",
    "executive.manage_risks",
    "executive.manage_alerts",
    "executive.export",
]

EXPECTED_EXECUTIVE_EVENTS = {
    "executive.alert.created",
    "executive.alert.resolved",
    "executive.risk.created",
    "executive.risk.updated",
    "project.health.changed",
}


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _staff_member(company, user, role="director"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _customer_member(company, user):
    return Membership.objects.create(
        company=company,
        user=user,
        status=Membership.Status.ACTIVE,
        member_type=MemberType.CUSTOMER,
    )


def _fake_request(user, company, membership, *, method="get"):
    """Дархости аллакай ҳалшуда — ``resolve_request_tenant`` аз нав кор намекунад."""
    factory = APIRequestFactory()
    request = getattr(factory, method)("/")
    request.user = user
    request._tenant_resolved = True
    request.company = company
    request.membership = membership
    request.branch = None
    return request


def _project(company, code="P1"):
    from apps.projects.models import Project

    return Project.objects.create(company=company, name=f"Project {code}", code=code)


def _assign_to_project(company, user, project, role="project_manager"):
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


class _FakeTarget:
    """Ҳадафи сохта — ``target_status`` ба ORM вобаста нест."""

    def __init__(self, target_value=None, warning_threshold=None, critical_threshold=None):
        self.target_value = target_value
        self.warning_threshold = warning_threshold
        self.critical_threshold = critical_threshold


# =============================================================================
# 1. Scope-и лоиҳа — ``accessible_project_ids``
# =============================================================================
def test_scope_denies_member_without_executive_view(make_company, make_user):
    """Бе ``executive.view`` — 403, НА рӯйхати холӣ.

    Рӯйхати холӣ UI-и роҳбариятро мекушод ва корбар танҳо экрани холӣ
    медид — яъне «дастрасӣ ҳаст, вале маълумот нест», ки дурӯғ аст.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("emp@example.com")
    membership = _staff_member(company, user, "employee")
    with pytest.raises(err.PermissionDenied) as exc:
        authz.accessible_project_ids(membership)
    assert exc.value.details["required_permission"] == "executive.view"


def test_scope_without_any_assignment_is_empty_tuple(make_company, make_user):
    """Бо ``executive.view`` вале бе ягон таъинот — ``()``, на ``None``."""
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("pm@example.com")
    membership = _staff_member(company, user, "project_manager")
    _project(company, "P1")  # лоиҳа ҳаст, вале таъинот нест
    assert authz.accessible_project_ids(membership) == ()


def test_scope_returns_only_assigned_projects(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("pm@example.com")
    membership = _staff_member(company, user, "project_manager")
    mine = _project(company, "MINE")
    _project(company, "OTHER")
    _assign_to_project(company, user, mine)
    assert authz.accessible_project_ids(membership) == (mine.pk,)


def test_scope_deduplicates_multiple_roles_on_one_project(make_company, make_user):
    """Ду нақши сохтмонӣ дар як лоиҳа — як ID, на ду."""
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("pm@example.com")
    membership = _staff_member(company, user, "project_manager")
    project = _project(company, "P1")
    _assign_to_project(company, user, project, role="project_manager")
    _assign_to_project(company, user, project, role="engineer")
    assert authz.accessible_project_ids(membership) == (project.pk,)


def test_scope_view_company_removes_the_limit(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    membership = _staff_member(company, user, "director")
    _project(company, "P1")
    assert authz.accessible_project_ids(membership) is None


def test_scope_owner_sees_everything(make_company):
    _company, _owner, owner_membership = make_company("Acme", slug="acme")
    assert authz.accessible_project_ids(owner_membership) is None


def test_scope_inactive_membership_is_empty_tuple(make_company, make_user):
    """Узвияти боздошташуда — ``()``, БЕ хато ва БЕ дастрасӣ."""
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    membership = _staff_member(company, user, "director")
    membership.status = Membership.Status.SUSPENDED
    membership.save()
    membership.refresh_from_db()
    assert authz.accessible_project_ids(membership) == ()
    assert authz.accessible_project_ids(None) == ()


def test_scope_ignores_assignments_of_other_tenant(make_company, make_user):
    """Таъиноти ширкати дигар ба scope намедарояд."""
    first, _o1, _ = make_company("Acme", slug="acme")
    second, _o2, _ = make_company("Beta", slug="beta")
    user = make_user("pm@example.com")
    membership = _staff_member(first, user, "project_manager")
    _staff_member(second, user, "project_manager")
    foreign = _project(second, "FOREIGN")
    _assign_to_project(second, user, foreign)
    assert authz.accessible_project_ids(membership) == ()


# =============================================================================
# 2. ``project_scope_q`` — ``None`` ва ``()`` ду чизи ГУНОГУНАНД
# =============================================================================
def test_project_scope_q_none_is_empty_q():
    from django.db.models import Q

    assert authz.project_scope_q(None) == Q()


def test_project_scope_q_empty_tuple_matches_no_rows(make_company):
    """ТЕСТИ ҲАЛКУНАНДА: ``()`` бояд СИФР сатр диҳад, на ҳама сатр.

    Агар рӯзе ``project_scope_q`` барои ``()`` ``Q()`` бармегардонд, корбари
    бе ягон лоиҳа тамоми портфели ширкатро медид.
    """
    from apps.projects.models import Project

    company, _owner, _ = make_company("Acme", slug="acme")
    _project(company, "P1")
    _project(company, "P2")
    total = Project.objects.for_company(company).count()
    assert total == 2

    scoped = Project.objects.for_company(company).filter(authz.project_scope_q((), "id"))
    assert scoped.count() == 0

    unrestricted = Project.objects.for_company(company).filter(authz.project_scope_q(None, "id"))
    assert unrestricted.count() == total


def test_project_scope_q_custom_field(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company, "P1")
    other = _project(company, "P2")
    ExecutiveKPITarget.objects.create(
        company=company, kpi_code="sales.win_rate", project=project, effective_from=date.today()
    )
    ExecutiveKPITarget.objects.create(
        company=company, kpi_code="sales.win_rate", project=other, effective_from=date.today()
    )
    rows = ExecutiveKPITarget.objects.for_company(company).filter(
        authz.project_scope_q((project.pk,), "project_id")
    )
    assert rows.count() == 1


# =============================================================================
# 3. Дарвозаи иҷозат — action-и хаританашуда ПӮШИДА мемонад
# =============================================================================
@pytest.mark.parametrize(
    "viewset",
    [ExecutiveKPIViewSet, ExecutiveTargetViewSet, ExecutiveSavedViewViewSet],
)
def test_every_viewset_declares_a_closed_default(viewset):
    assert viewset.required_permissions["default"] == _PERMISSION_DENY_ALL


def test_deny_all_code_is_not_a_real_permission():
    """Коди дарвоза бояд БЕСОҲИБ бошад — вагарна ягон нақш онро мегирифт."""
    assert _PERMISSION_DENY_ALL not in ALL_CODES


@pytest.mark.parametrize(
    "viewset",
    [ExecutiveKPIViewSet, ExecutiveTargetViewSet, ExecutiveSavedViewViewSet],
)
def test_unmapped_action_is_denied(make_company, make_user, viewset):
    """Action-и нав, ки касе ба луғат илова кардан фаромӯш кард → 403."""
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    membership = _staff_member(company, user, "director")
    request = _fake_request(user, company, membership)
    view = viewset()
    view.action = "__brand_new_action__"
    with pytest.raises(err.PermissionDenied) as exc:
        HasPermission().has_permission(request, view)
    assert exc.value.details["required_permission"] == _PERMISSION_DENY_ALL


def test_preferences_view_denies_unknown_method(make_company, make_user):
    """``APIView`` луғати ``action`` надорад — иҷозат аз рӯи МЕТОД ҳал мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    membership = _staff_member(company, user, "director")
    view = ExecutivePreferenceView()
    ok = _fake_request(user, company, membership, method="get")
    assert view.get_required_permission(ok) == "executive.view"
    unknown = _fake_request(user, company, membership, method="delete")
    assert view.get_required_permission(unknown) == _PERMISSION_DENY_ALL


def test_executive_views_do_not_open_the_customer_gate():
    """Ҳеҷ view-и Phase 10 ``allow_customer_membership`` эълон намекунад."""
    for viewset in (
        ExecutiveKPIViewSet,
        ExecutiveTargetViewSet,
        ExecutiveSavedViewViewSet,
        ExecutivePreferenceView,
    ):
        assert getattr(viewset, "allow_customer_membership", False) is False
    assert HasActiveCompany.allow_customer_membership is False


# =============================================================================
# 4. Дарвозаи ``member_type`` — муштарӣ ба Марказ роҳ надорад
# =============================================================================
@pytest.mark.parametrize("url", [KPIS_URL, TARGETS_URL, PREFERENCES_URL, SAVED_VIEWS_URL])
def test_customer_membership_denied_on_executive_api(make_company, make_user, auth_client, url):
    company, _owner, _ = make_company("Acme", slug="acme")
    buyer = make_user("buyer@example.com")
    _customer_member(company, buyer)
    resp = auth_client(buyer, company).get(url)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_ACCESS_DENIED


def test_customer_denied_even_with_director_role(make_company, make_user, auth_client):
    """Дарвоза ПЕШ аз RBAC меистад — ҳатто нақши director кӯмак намекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    buyer = make_user("buyer@example.com")
    membership = _customer_member(company, buyer)
    assign_role(membership, "director")
    create_default_scope(membership, "company")
    resp = auth_client(buyer, company).get(KPIS_URL)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == ErrorCode.CUSTOMER_ACCESS_DENIED


def test_member_without_executive_permission_gets_403(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("emp@example.com")
    _staff_member(company, user, "employee")
    assert auth_client(user, company).get(KPIS_URL).status_code == 403


# =============================================================================
# 5. Изолятсияи tenant — сатри ширкати дигар 404 медиҳад
# =============================================================================
def test_cross_tenant_target_is_not_found(make_company, make_user, auth_client):
    first, _o1, _ = make_company("Acme", slug="acme")
    second, _o2, _ = make_company("Beta", slug="beta")
    target = ExecutiveKPITarget.objects.create(
        company=first, kpi_code="sales.win_rate", effective_from=date.today()
    )
    intruder = make_user("dir@beta.example.com")
    _staff_member(second, intruder, "director")
    resp = auth_client(intruder, second).get(f"{TARGETS_URL}{target.pk}/")
    assert resp.status_code == 404


def test_cross_tenant_saved_view_is_not_found(make_company, make_user, auth_client):
    first, _o1, _ = make_company("Acme", slug="acme")
    second, _o2, _ = make_company("Beta", slug="beta")
    owner_user = make_user("dir@acme.example.com")
    _staff_member(first, owner_user, "director")
    row = ExecutiveSavedView.objects.create(
        company=first, user=owner_user, name="Портфел", slug="portfel", scope="company"
    )
    intruder = make_user("dir@beta.example.com")
    _staff_member(second, intruder, "director")
    resp = auth_client(intruder, second).get(f"{SAVED_VIEWS_URL}{row.pk}/")
    assert resp.status_code == 404


def test_target_write_rejects_foreign_project(make_company, make_user, auth_client):
    """Лоиҳаи ширкати дигар ҳатто ҳамчун ID қабул намешавад."""
    first, _o1, _ = make_company("Acme", slug="acme")
    second, _o2, _ = make_company("Beta", slug="beta")
    foreign = _project(second, "FOREIGN")
    user = make_user("dir@acme.example.com")
    _staff_member(first, user, "director")
    resp = auth_client(user, first).post(
        TARGETS_URL,
        {
            "kpi_code": "sales.win_rate",
            "project": str(foreign.pk),
            "target_value": "50",
            "effective_from": str(date.today()),
        },
        format="json",
    )
    # Лоиҳаи бегона дар queryset-и tenant умуман нест -> валидатсияи FK.
    assert resp.status_code in (400, 403, 404)


# =============================================================================
# 6. Реестри хатоҳо (§109) — 17 код
# =============================================================================
def test_executive_error_codes_registered():
    assert len(EXECUTIVE_ERROR_CODES) == 17
    for code, status in EXECUTIVE_ERROR_CODES.items():
        attribute = code.upper()
        assert hasattr(ErrorCode, attribute), f"ErrorCode.{attribute} нест"
        assert getattr(ErrorCode, attribute) == code
        assert DEFAULT_HTTP_STATUS[code] == status, code


def test_executive_error_codes_have_exception_classes():
    """Ҳар код синфи худро дорад — сервис ``AppError``-и хом намесозад."""
    for code, status in EXECUTIVE_ERROR_CODES.items():
        classes = [
            obj
            for obj in vars(err).values()
            if isinstance(obj, type) and issubclass(obj, err.AppError) and obj.code == code
        ]
        assert len(classes) == 1, f"барои {code} дақиқан як синф лозим аст"
        assert classes[0]().http_status == status, code


def test_existing_error_anchors_untouched():
    """Регресс: блоки Phase 10 анкерҳои фазаҳои пешинро наҷунбонад."""
    assert DEFAULT_HTTP_STATUS[ErrorCode.CUSTOMER_REQUEST_RATE_LIMITED] == 429
    assert DEFAULT_HTTP_STATUS[ErrorCode.CUSTOMER_WRONG_TENANT] == 403
    assert DEFAULT_HTTP_STATUS[ErrorCode.FINANCE_WRONG_TENANT] == 404
    assert DEFAULT_HTTP_STATUS[ErrorCode.SITE_ACCESS_DENIED] == 422
    assert DEFAULT_HTTP_STATUS[ErrorCode.VALIDATION_ERROR] == 400


# =============================================================================
# 7. Реестри иҷозатҳо ва тақсими нақшҳо
# =============================================================================
def test_executive_permissions_in_registry():
    for code in EXECUTIVE_PERMISSION_CODES:
        assert code in ALL_CODES, code
    assert len(ALL_CODES) == len(set(ALL_CODES))


def test_executive_permissions_seeded(make_company):
    from apps.permissions.models import Permission
    from apps.permissions.services import seed_permissions

    make_company("Acme", slug="acme")
    seed_permissions()
    seeded = set(Permission.objects.filter(module="executive").values_list("code", flat=True))
    assert seeded == set(EXECUTIVE_PERMISSION_CODES)


def test_executive_bundles_reach_the_right_roles():
    director = set(ROLE_TEMPLATES["director"][1])
    sales_director = set(ROLE_TEMPLATES["sales_director"][1])
    project_manager = set(ROLE_TEMPLATES["project_manager"][1])
    accountant = set(ROLE_TEMPLATES["accountant"][1])
    sales_agent = set(ROLE_TEMPLATES["sales_agent"][1])

    assert set(EXECUTIVE_PERMISSION_CODES) <= director
    assert set(EXECUTIVE_PERMISSION_CODES) <= sales_director

    # Мудири лоиҳа мизи кориро мебинад, вале ТАНҲО лоиҳаҳои худро ва БЕ пул.
    assert "executive.view" in project_manager
    assert "executive.view_portfolio" in project_manager
    assert "executive.view_operations" in project_manager
    assert "executive.view_sales" in project_manager
    assert "executive.view_workforce" in project_manager
    assert "executive.view_company" not in project_manager
    assert "executive.view_financial" not in project_manager
    assert "executive.view_sensitive" not in project_manager
    assert "executive.manage_targets" not in project_manager

    # Муҳосиб рақами молиявиро мебинад ва содирот мегирад, вале портфел ва
    # хатарро идора намекунад ва ҳамаи лоиҳаҳоро намебинад.
    assert "executive.view" in accountant
    assert "executive.view_financial" in accountant
    assert "executive.export" in accountant
    assert "executive.view_company" not in accountant
    assert "executive.manage_risks" not in accountant

    # Ба агенти фурӯш ҳеҷ чиз нарасидааст.
    assert not {c for c in EXECUTIVE_PERMISSION_CODES if c in sales_agent}
    # Нақши муштарӣ даст нахӯрдааст.
    assert ROLE_TEMPLATES["customer"][1] == []
    assert ROLE_TEMPLATES["owner"][1] == "*"


def test_project_manager_scope_is_really_limited(make_company, make_user):
    """Тарафи АМАЛИИ ҳамон қоида: бе ``view_company`` scope маҳдуд мемонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("pm@example.com")
    membership = _staff_member(company, user, "project_manager")
    mine = _project(company, "MINE")
    _project(company, "OTHER")
    _assign_to_project(company, user, mine)
    assert authz.accessible_project_ids(membership) == (mine.pk,)


# =============================================================================
# 8. Реестри KPI
# =============================================================================
def test_kpi_registry_size_and_uniqueness():
    assert 45 <= len(KPI_REGISTRY) <= 55
    codes = list(KPI_REGISTRY)
    assert len(codes) == len(set(codes))
    for code, definition in KPI_REGISTRY.items():
        assert definition.code == code


def test_kpi_registry_fields_are_valid():
    for definition in KPI_REGISTRY.values():
        assert definition.domain in KPI_DOMAINS, definition.code
        assert definition.direction in KPI_DIRECTIONS, definition.code
        assert definition.unit in KPI_UNITS, definition.code
        assert definition.source_domain, definition.code
        assert definition.name_key == f"executive.kpi.{definition.code}.name"
        assert definition.description_key == f"executive.kpi.{definition.code}.description"


def test_kpi_registry_covers_every_domain():
    covered = {d.domain for d in KPI_REGISTRY.values()}
    assert covered == set(KPI_DOMAINS)


def test_kpi_definition_is_immutable():
    """``frozen=True`` — ҳеҷ код реестрро дар runtime иваз карда наметавонад."""
    from dataclasses import FrozenInstanceError

    definition = next(iter(KPI_REGISTRY.values()))
    with pytest.raises(FrozenInstanceError):
        definition.code = "hacked"  # type: ignore[misc]


def test_no_kpi_definition_table_exists():
    """Реестр дар КОД аст — ҷадвали ``ExecutiveKPIDefinition`` набояд бошад."""
    from django.apps import apps as django_apps

    model_names = {m.__name__ for m in django_apps.get_app_config("executive").get_models()}
    assert "ExecutiveKPIDefinition" not in model_names


# =============================================================================
# 9. ``target_status`` — §14
# =============================================================================
HIGHER = "sales.win_rate"
LOWER = "construction.tasks_overdue"
RANGE = "finance.budget_utilization"
INFORMATIONAL = "warehouse.stock_value"


@pytest.mark.parametrize(
    ("kpi_code", "value", "expected"),
    [
        # higher_is_better: target=100, warning=80, critical=60
        (HIGHER, Decimal("120"), "good"),
        (HIGHER, Decimal("90"), "warning"),
        (HIGHER, Decimal("50"), "critical"),
        # lower_is_better: target=10, warning=20, critical=30
        (LOWER, Decimal("5"), "good"),
        (LOWER, Decimal("25"), "warning"),
        (LOWER, Decimal("35"), "critical"),
        # target_range: target=100, инҳирофи иҷозатдода 5 / 15
        (RANGE, Decimal("102"), "good"),
        (RANGE, Decimal("108"), "warning"),
        (RANGE, Decimal("130"), "critical"),
        # informational: ҳадаф маъно надорад -> ҳамеша ``no_target``
        (INFORMATIONAL, Decimal("120"), "no_target"),
        (INFORMATIONAL, Decimal("90"), "no_target"),
        (INFORMATIONAL, Decimal("50"), "no_target"),
    ],
)
def test_target_status_matrix(kpi_code, value, expected):
    thresholds = {
        HIGHER: _FakeTarget(Decimal("100"), Decimal("80"), Decimal("60")),
        LOWER: _FakeTarget(Decimal("10"), Decimal("20"), Decimal("30")),
        RANGE: _FakeTarget(Decimal("100"), Decimal("5"), Decimal("15")),
        INFORMATIONAL: _FakeTarget(Decimal("100"), Decimal("80"), Decimal("60")),
    }
    assert (
        services_kpi.target_status(kpi_code=kpi_code, value=value, target=thresholds[kpi_code])
        == expected
    )


@pytest.mark.parametrize("kpi_code", [HIGHER, LOWER, RANGE, INFORMATIONAL])
def test_target_status_without_target(kpi_code):
    assert services_kpi.target_status(kpi_code=kpi_code, value=Decimal("1"), target=None) == (
        "no_target"
    )


def test_target_status_without_value_or_goal():
    target = _FakeTarget(Decimal("100"), Decimal("80"), Decimal("60"))
    assert services_kpi.target_status(kpi_code=HIGHER, value=None, target=target) == "no_target"
    assert (
        services_kpi.target_status(kpi_code=HIGHER, value=Decimal("1"), target=_FakeTarget())
        == "no_target"
    )
    assert (
        services_kpi.target_status(kpi_code="no.such.kpi", value=Decimal("1"), target=target)
        == "no_target"
    )


def test_target_status_without_thresholds_falls_back_to_warning():
    """Бе ҳадҳо: поинтар аз ҳадаф — ``warning``, на ``critical``."""
    only_goal = _FakeTarget(Decimal("100"))
    assert services_kpi.target_status(kpi_code=HIGHER, value=Decimal("99"), target=only_goal) == (
        "warning"
    )
    assert services_kpi.target_status(kpi_code=HIGHER, value=Decimal("100"), target=only_goal) == (
        "good"
    )
    assert services_kpi.target_status(kpi_code=RANGE, value=Decimal("100"), target=only_goal) == (
        "good"
    )
    assert services_kpi.target_status(kpi_code=RANGE, value=Decimal("101"), target=only_goal) == (
        "warning"
    )


def test_target_status_rejects_boolean_value():
    """``True`` зернавъи ``int`` аст — вале version-и мантиқӣ маъно надорад."""
    target = _FakeTarget(Decimal("1"))
    assert services_kpi.target_status(kpi_code=HIGHER, value=True, target=target) == "no_target"


def test_validate_target_payload_rejects_informational():
    with pytest.raises(err.KPITargetInvalid):
        services_kpi.validate_target_payload(INFORMATIONAL)
    with pytest.raises(err.KPINotFound):
        services_kpi.validate_target_payload("no.such.kpi")
    services_kpi.validate_target_payload(HIGHER)  # хато намедиҳад


# =============================================================================
# 10. ``resolve_target`` — зинанизоми лоиҳа > ширкат
# =============================================================================
def test_resolve_target_prefers_project_over_company(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company, "P1")
    company_wide = ExecutiveKPITarget.objects.create(
        company=company,
        kpi_code=HIGHER,
        target_value=Decimal("50"),
        effective_from=date.today() - timedelta(days=10),
    )
    project_target = ExecutiveKPITarget.objects.create(
        company=company,
        kpi_code=HIGHER,
        project=project,
        target_value=Decimal("70"),
        effective_from=date.today() - timedelta(days=5),
    )
    assert services_kpi.resolve_target(company, HIGHER, project=project) == project_target
    assert services_kpi.resolve_target(company, HIGHER) == company_wide


def test_resolve_target_ignores_expired_rows(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    ExecutiveKPITarget.objects.create(
        company=company,
        kpi_code=HIGHER,
        target_value=Decimal("50"),
        effective_from=date.today() - timedelta(days=30),
        effective_to=date.today() - timedelta(days=1),
    )
    assert services_kpi.resolve_target(company, HIGHER) is None


def test_resolve_target_is_tenant_isolated(make_company):
    first, _o1, _ = make_company("Acme", slug="acme")
    second, _o2, _ = make_company("Beta", slug="beta")
    ExecutiveKPITarget.objects.create(
        company=first, kpi_code=HIGHER, target_value=Decimal("50"), effective_from=date.today()
    )
    assert services_kpi.resolve_target(second, HIGHER) is None


# =============================================================================
# 11. Endpoint-ҳо
# =============================================================================
def test_kpi_list_returns_registry(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    resp = auth_client(user, company).get(KPIS_URL)
    assert resp.status_code == 200
    body = resp.json()
    assert len(body) == len(KPI_REGISTRY)
    first = body[0]
    assert set(first) >= {"code", "name_key", "domain", "unit", "direction", "target"}
    # Қимат дар ин мавҷ ҳисоб НАМЕШАВАД — майдони «ҳамеша null» набояд бошад.
    assert "value" not in first
    assert "status" not in first


def test_kpi_detail_includes_current_target(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    ExecutiveKPITarget.objects.create(
        company=company, kpi_code=HIGHER, target_value=Decimal("55"), effective_from=date.today()
    )
    resp = auth_client(user, company).get(f"{KPIS_URL}{HIGHER}/")
    assert resp.status_code == 200
    assert resp.json()["target"]["target_value"] == "55.0000"


def test_kpi_detail_unknown_code_is_404(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    resp = auth_client(user, company).get(f"{KPIS_URL}no.such.kpi/")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == ErrorCode.KPI_NOT_FOUND


def test_target_create_requires_manage_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    pm = make_user("pm@example.com")
    _staff_member(company, pm, "project_manager")
    client = auth_client(pm, company)
    # Хониш иҷозат дорад…
    assert client.get(TARGETS_URL).status_code == 200
    # …вале навиштан не.
    resp = client.post(
        TARGETS_URL,
        {"kpi_code": HIGHER, "target_value": "50", "effective_from": str(date.today())},
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "executive.manage_targets"


def test_target_create_rejects_informational_kpi(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    resp = auth_client(user, company).post(
        TARGETS_URL,
        {"kpi_code": INFORMATIONAL, "target_value": "50", "effective_from": str(date.today())},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == ErrorCode.KPI_TARGET_INVALID


def test_target_create_rejects_bad_threshold_order(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    resp = auth_client(user, company).post(
        TARGETS_URL,
        {
            "kpi_code": HIGHER,
            "target_value": "50",
            "warning_threshold": "80",  # болотар аз ҳадаф — ҳеҷ гоҳ фаъол намешавад
            "effective_from": str(date.today()),
        },
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == ErrorCode.KPI_TARGET_INVALID


def test_target_create_rejects_inverted_period(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    resp = auth_client(user, company).post(
        TARGETS_URL,
        {
            "kpi_code": HIGHER,
            "target_value": "50",
            "effective_from": str(date.today()),
            "effective_to": str(date.today() - timedelta(days=1)),
        },
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == ErrorCode.EXECUTIVE_DATE_RANGE_INVALID


def test_target_create_and_read(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    client = auth_client(user, company)
    resp = client.post(
        TARGETS_URL,
        {
            "kpi_code": HIGHER,
            "target_value": "60",
            "warning_threshold": "50",
            "critical_threshold": "40",
            "effective_from": str(date.today()),
        },
        format="json",
    )
    assert resp.status_code == 201, resp.content
    assert client.get(TARGETS_URL).json()["count"] == 1


def test_target_list_is_scoped_to_accessible_projects(make_company, make_user, auth_client):
    """Мудири лоиҳа ҳадафи лоиҳаи бегонаро НАМЕБИНАД, вале ҳадафи умумиро ҳа."""
    company, _owner, _ = make_company("Acme", slug="acme")
    pm = make_user("pm@example.com")
    _staff_member(company, pm, "project_manager")
    mine = _project(company, "MINE")
    other = _project(company, "OTHER")
    _assign_to_project(company, pm, mine)

    ExecutiveKPITarget.objects.create(
        company=company, kpi_code=HIGHER, project=mine, effective_from=date.today()
    )
    ExecutiveKPITarget.objects.create(
        company=company, kpi_code=LOWER, project=other, effective_from=date.today()
    )
    ExecutiveKPITarget.objects.create(company=company, kpi_code=RANGE, effective_from=date.today())

    body = auth_client(pm, company).get(TARGETS_URL).json()
    codes = {row["kpi_code"] for row in body["results"]}
    assert codes == {HIGHER, RANGE}


# =============================================================================
# 12. Танзимоти мизи корӣ
# =============================================================================
def test_preferences_get_creates_default_row(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    resp = auth_client(user, company).get(PREFERENCES_URL)
    assert resp.status_code == 200
    assert resp.json()["date_range_code"] == "last_30_days"
    assert resp.json()["card_order"] == []


def test_preferences_put_updates_only_own_row(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    first = make_user("a@example.com")
    second = make_user("b@example.com")
    _staff_member(company, first, "director")
    _staff_member(company, second, "director")

    resp = auth_client(first, company).put(
        PREFERENCES_URL,
        {"card_order": ["cash", "cash", " sales "], "compact": True},
        format="json",
    )
    assert resp.status_code == 200
    # Такрор ва фосила тоза мешаванд.
    assert resp.json()["card_order"] == ["cash", "sales"]
    assert resp.json()["compact"] is True

    other = auth_client(second, company).get(PREFERENCES_URL)
    assert other.json()["card_order"] == []


def test_preferences_reject_non_string_widget_keys(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    resp = auth_client(user, company).put(
        PREFERENCES_URL, {"hidden_widgets": [1, 2]}, format="json"
    )
    assert resp.status_code == 400


# =============================================================================
# 13. Намудҳои нигоҳдошташуда — СОҲИБӢ
# =============================================================================
def test_private_saved_view_is_invisible_to_others(make_company, make_user, auth_client):
    """ТЕСТИ СОҲИБӢ: намуди хусусии каси дигар умуман вуҷуд надорад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("a@example.com")
    stranger = make_user("b@example.com")
    _staff_member(company, author, "director")
    _staff_member(company, stranger, "director")

    created = auth_client(author, company).post(
        SAVED_VIEWS_URL,
        {"name": "Танҳо ман", "slug": "only-me", "scope": "private", "filters": {"q": 1}},
        format="json",
    )
    assert created.status_code == 201, created.content
    view_id = created.json()["id"]

    mine = auth_client(author, company).get(SAVED_VIEWS_URL).json()
    assert [row["slug"] for row in mine["results"]] == ["only-me"]

    theirs = auth_client(stranger, company).get(SAVED_VIEWS_URL).json()
    assert theirs["results"] == []
    assert auth_client(stranger, company).get(f"{SAVED_VIEWS_URL}{view_id}/").status_code == 404


def test_company_saved_view_is_visible_but_not_editable(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("a@example.com")
    stranger = make_user("b@example.com")
    _staff_member(company, author, "director")
    _staff_member(company, stranger, "director")

    created = auth_client(author, company).post(
        SAVED_VIEWS_URL,
        {"name": "Барои ҳама", "slug": "shared", "scope": "company"},
        format="json",
    )
    assert created.status_code == 201, created.content
    view_id = created.json()["id"]

    seen = auth_client(stranger, company).get(f"{SAVED_VIEWS_URL}{view_id}/")
    assert seen.status_code == 200
    assert seen.json()["is_owner"] is False

    # Таҳрири намуди каси дигар — сатр дар queryset-и навиштан нест -> 404.
    blocked = auth_client(stranger, company).patch(
        f"{SAVED_VIEWS_URL}{view_id}/",
        {"name": "Ман гирифтам", "expected_version": 1},
        format="json",
    )
    assert blocked.status_code == 404

    allowed = auth_client(author, company).patch(
        f"{SAVED_VIEWS_URL}{view_id}/", {"name": "Нав", "expected_version": 1}, format="json"
    )
    assert allowed.status_code == 200


def test_saved_view_slug_is_unique_per_user(make_company, make_user, auth_client):
    """Ду корбар метавонанд як slug дошта бошанд; як корбар — не."""
    company, _owner, _ = make_company("Acme", slug="acme")
    first = make_user("a@example.com")
    second = make_user("b@example.com")
    _staff_member(company, first, "director")
    _staff_member(company, second, "director")
    payload = {"name": "Лоиҳаҳои ман", "slug": "my-projects"}
    assert auth_client(first, company).post(
        SAVED_VIEWS_URL, payload, format="json"
    ).status_code == (201)
    assert (
        auth_client(second, company).post(SAVED_VIEWS_URL, payload, format="json").status_code
        == 201
    )
    duplicate = auth_client(first, company).post(SAVED_VIEWS_URL, payload, format="json")
    # Такрор бояд 409-и ОШКОР диҳад, на 500-и ``IntegrityError``.
    assert duplicate.status_code == 409


def test_duplicate_active_target_is_conflict(make_company, make_user, auth_client):
    """Ду ҳадафи ФАЪОЛ барои як KPI — 409, на 500-и constraint."""
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("dir@example.com")
    _staff_member(company, user, "director")
    client = auth_client(user, company)
    payload = {"kpi_code": HIGHER, "target_value": "60", "effective_from": str(date.today())}
    assert client.post(TARGETS_URL, payload, format="json").status_code == 201
    duplicate = client.post(TARGETS_URL, payload, format="json")
    assert duplicate.status_code == 409


# =============================================================================
# 14. Рӯйдодҳо — қарордоди транспорт ва филтри payload
# =============================================================================
def test_executive_event_catalog():
    assert set(executive_events.EVENTS) == EXPECTED_EXECUTIVE_EVENTS


def test_consumer_handler_name_matches_event_type():
    from apps.notifications.consumers import NotificationConsumer

    assert executive_events.EVENT_TYPE == "executive.event"
    assert executive_events.CONSUMER_HANDLER == "executive_event"
    assert hasattr(NotificationConsumer, executive_events.CONSUMER_HANDLER)


def test_scrub_payload_drops_money_and_pii():
    """Рӯйдод сигнали «аз нав хон» аст — на интиқоли рақами ҳассос."""
    clean = executive_events.scrub_payload(
        {
            "alert_id": "abc",
            "severity": "high",
            "kpi_code": "cash.inflow",
            "count": 3,
            # ҲАМАИ инҳо бояд партофта шаванд:
            "value": "125000.00",
            "amount": 5,
            "target_value": 10,
            "delta": 1,
            "currency": "TJS",
            "customer_name": "Алишер",
            "phone": "+992...",
            "note": "матни озод",
        }
    )
    assert clean == {"alert_id": "abc", "severity": "high", "kpi_code": "cash.inflow", "count": 3}


def test_scrub_payload_keeps_denied_id_names_out():
    assert executive_events.scrub_payload({"passport_id": "X", "risk_id": "Y"}) == {"risk_id": "Y"}


def test_broadcast_is_best_effort(settings):
    """Афтидани қабати каналҳо дархости кориро вайрон намекунад."""
    executive_events.broadcast_executive("company-1", executive_events.ALERT_CREATED, {"x": 1})
    executive_events.broadcast_executive("company-1", "executive.unknown.event", None)


# =============================================================================
# 15. Wiring
# =============================================================================
def test_executive_app_is_installed():
    from django.conf import settings as django_settings

    assert "apps.executive" in django_settings.INSTALLED_APPS


def test_fixed_route_wins_over_router_pk():
    """``preferences/`` набояд ҳамчун ``{pk}``-и router ҳал шавад."""
    from django.urls import resolve

    match = resolve("/api/v1/executive/preferences/")
    assert match.url_name == "executive-preferences"


def test_kpi_lookup_accepts_dotted_codes():
    from django.urls import resolve

    match = resolve(f"/api/v1/executive/kpis/{HIGHER}/")
    assert match.kwargs["code"] == HIGHER


def test_direction_constants_are_exhaustive():
    assert set(KPI_DIRECTIONS) == {
        KPIDirection.HIGHER_IS_BETTER,
        KPIDirection.LOWER_IS_BETTER,
        KPIDirection.TARGET_RANGE,
        KPIDirection.INFORMATIONAL,
    }
