"""API-и таъиноти нақши лоиҳа — `/api/v1/construction/role-assignments/`.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

``ConstructionRoleAssignment`` доираи лоиҳаи ҲАШТ доменро муайян мекунад
(``authz.assigned_project_ids`` маҳз ҳамин ҷадвалро мехонад), вале то ин ҷо
ҳеҷ serializer, view ё роҳ надошт. Яъне дар насби воқеӣ мудири лоиҳа,
муҳандис ва усто маҳсулоти ХОЛӢ мебинанд ва ягона роҳи ислоҳ
``manage.py shell`` буд.

Гейти асосии ин файл ҳамон занҷири комил аст:
``0 лоиҳа → таъинот → 1 лоиҳа → бардоштан → 0 лоиҳа`` — тавассути худи API,
на ORM.
"""

from __future__ import annotations

import pytest

from apps.audit.models import AuditEvent
from apps.construction.models import ConstructionRoleAssignment
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db, pytest.mark.api]

URL = "/api/v1/construction/role-assignments/"
PROJECTS_URL = "/api/v1/projects/"


def _member(company, user, role):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, code="P1", name="Осмон Резиденс"):
    return Project.objects.create(company=company, name=name, code=code)


# =============================================================================
# 1. Занҷири ҳаётӣ: 0 → таъинот → 1 → бардоштан → 0
# =============================================================================
def test_assignment_opens_and_closes_the_project_scope(make_company, make_user, auth_client):
    """Ҳамон занҷире, ки дар система ЗИНДА чен шуд.

    Ин на «як endpoint кор мекунад», балки худи феҳристи маҳсулот аст:
    мудири лоиҳа то таъинот ҳеҷ лоиҳа НАМЕБИНАД ва пас аз бардоштани
    таъинот боз ҳеҷ чиз намебинад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    manager = make_user("pm@example.com")
    _member(company, manager, "project_manager")
    alpha = _project(company, code="ALPHA")
    _project(company, code="BETA")

    owner_client = auth_client(owner, company)
    manager_client = auth_client(manager, company)

    # 0 — бе таъинот доира холист.
    assert manager_client.get(PROJECTS_URL).json()["count"] == 0

    created = owner_client.post(
        URL,
        {"project": str(alpha.pk), "user": str(manager.pk), "role": "project_manager"},
        format="json",
    )
    assert created.status_code == 201, created.json()

    # 1 — МАҲЗ ҳамон як лоиҳа, на ҳарду.
    visible = manager_client.get(PROJECTS_URL).json()
    assert visible["count"] == 1
    assert visible["results"][0]["code"] == "ALPHA"

    removed = owner_client.delete(f"{URL}{created.json()['id']}/")
    assert removed.status_code == 204

    # 0 — доира боз баста.
    assert manager_client.get(PROJECTS_URL).json()["count"] == 0


# =============================================================================
# 2. Идемпотентӣ
# =============================================================================
def test_repeating_the_same_assignment_creates_no_second_row(make_company, make_user, auth_client):
    """Дархости такрорӣ ``200`` медиҳад ва ҳамон як сатрро бармегардонад.

    Ду сатри якхела ҳамон доираро медоданд, вале бардоштани ЯКЕ аз онҳо
    «дастрасӣ ҳанӯз ҳаст»-и хомӯш мемонд — маҳз ҳамон камбудии хатарнок,
    ки ``uq_construction_role_unique`` барои он вуҷуд дорад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    user = make_user("eng@example.com")
    _member(company, user, "engineer")
    project = _project(company)
    client = auth_client(owner, company)
    payload = {"project": str(project.pk), "user": str(user.pk), "role": "engineer"}

    first = client.post(URL, payload, format="json")
    second = client.post(URL, payload, format="json")

    assert first.status_code == 201
    assert second.status_code == 200
    assert second.json()["id"] == first.json()["id"]
    assert ConstructionRoleAssignment.objects.filter(project=project, user=user).count() == 1


def test_a_second_role_for_the_same_user_is_a_new_row(make_company, make_user, auth_client):
    """Калиди идемпотентӣ нақшро ДАР БАР МЕГИРАД — як одам ду нақш дошта метавонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    user = make_user("eng2@example.com")
    _member(company, user, "engineer")
    project = _project(company)
    client = auth_client(owner, company)

    first = client.post(
        URL,
        {"project": str(project.pk), "user": str(user.pk), "role": "engineer"},
        format="json",
    )
    second = client.post(
        URL,
        {"project": str(project.pk), "user": str(user.pk), "role": "safety_officer"},
        format="json",
    )

    assert (first.status_code, second.status_code) == (201, 201)
    assert first.json()["id"] != second.json()["id"]
    assert ConstructionRoleAssignment.objects.filter(project=project, user=user).count() == 2


# =============================================================================
# 3. Иҷозат
# =============================================================================
def test_creating_needs_the_same_permission_as_granting_a_role(
    make_company, make_user, auth_client
):
    """Хондан сабук, НАВИШТАН — ``role.assign``.

    Таъиноти лоиҳа ба одам дастрасии ВОҚЕИИ маълумот медиҳад, яъне ҳамон
    вазни ``MembershipViewSet.roles`` дорад. Агар ин дарвоза сабуктар мебуд,
    ҳар прораб худашро ба ҳар лоиҳа таъин карда метавонист.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("foreman@example.com")
    target = make_user("worker@example.com")
    _member(company, actor, "foreman")
    _member(company, target, "engineer")
    project = _project(company)
    ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=actor, role="foreman"
    )
    client = auth_client(actor, company)

    # Хондан кушода: «кӣ дар ин лоиҳа масъул аст» саволи ҳаррӯза аст.
    assert client.get(URL).status_code == 200

    denied = client.post(
        URL,
        {"project": str(project.pk), "user": str(target.pk), "role": "engineer"},
        format="json",
    )
    assert denied.status_code == 403
    assert denied.json()["error"]["details"]["required_permission"] == "role.assign"


def test_removing_needs_the_same_permission_as_creating(make_company, make_user, auth_client):
    """Касе, ки таъин карда наметавонад, набояд онро аз каси дигар гирад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("foreman2@example.com")
    target = make_user("worker2@example.com")
    _member(company, actor, "foreman")
    _member(company, target, "engineer")
    project = _project(company)
    ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=actor, role="foreman"
    )
    row = ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=target, role="engineer"
    )
    client = auth_client(actor, company)

    response = client.delete(f"{URL}{row.pk}/")

    assert response.status_code == 403
    assert response.json()["error"]["details"]["required_permission"] == "role.assign"
    row.refresh_from_db()
    assert row.deleted_at is None


# =============================================================================
# 4. Доираи tenant ва доираи лоиҳа
# =============================================================================
def test_assignment_of_another_tenant_is_404(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    stranger = make_user("b@example.com")
    _member(company_b, stranger, "engineer")
    foreign_project = _project(company_b, code="BPRJ")
    foreign = ConstructionRoleAssignment.objects.create(
        company=company_b, project=foreign_project, user=stranger, role="engineer"
    )
    client = auth_client(owner_a, company_a)

    assert client.get(f"{URL}{foreign.pk}/").status_code == 404
    assert client.delete(f"{URL}{foreign.pk}/").status_code == 404
    assert client.get(URL).json()["count"] == 0


def test_a_scoped_actor_cannot_assign_into_a_project_outside_the_scope(
    make_company, make_user, auth_client
):
    """Маҳз ин синфи холигоҳ, ки ``ProjectScopedPrimaryKeyRelatedField`` мебандад.

    Актёр ``role.assign`` дорад, вале доираи ӯ ЯК лоиҳа аст. Бе доира дар
    худи FK ӯ метавонист худашро (ё ҳар касро) ба лоиҳаи БЕГОНА таъин
    кунад ва доираи худро худаш васеъ намояд — эскалатсияи хомӯш.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("hr@example.com")
    target = make_user("eng3@example.com")
    _member(company, actor, "hr_manager")
    _member(company, target, "engineer")
    mine = _project(company, code="MINE")
    theirs = _project(company, code="THEIRS")
    # Актёр ба ЯК лоиҳа маҳдуд карда мешавад: узвияти умумиширкатӣ ин
    # синфро умуман намесанҷид.
    from apps.permissions.models import MembershipRole

    MembershipRole.objects.filter(membership__user=actor, membership__company=company).delete()
    from apps.permissions.models import Permission, Role, RolePermission

    role = Role.objects.create(company=company, code="assigner", name="assigner", is_custom=True)
    for code in ("role.assign", "project.view"):
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    MembershipRole.objects.create(
        membership=Membership.objects.get(company=company, user=actor), role=role
    )
    ConstructionRoleAssignment.objects.create(
        company=company, project=mine, user=actor, role="project_manager"
    )
    client = auth_client(actor, company)

    allowed = client.post(
        URL,
        {"project": str(mine.pk), "user": str(target.pk), "role": "engineer"},
        format="json",
    )
    assert allowed.status_code == 201, allowed.json()

    denied = client.post(
        URL,
        {"project": str(theirs.pk), "user": str(target.pk), "role": "engineer"},
        format="json",
    )
    # 400, на 403: ID-и берун аз доира дар queryset умуман нест, бинобар ин
    # ҷавоб мавҷудияти лоиҳаро тасдиқ намекунад.
    assert denied.status_code == 400, denied.json()
    assert denied.json()["error"]["details"][0]["field"] == "project"
    assert not ConstructionRoleAssignment.objects.filter(project=theirs).exists()


def test_a_user_of_another_company_cannot_be_assigned(make_company, make_user, auth_client):
    """Бе ин дарвоза корбари tenant-и БЕГОНА доираи лоиҳаи мо мегирифт."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user("outsider@example.com")
    _member(company_b, outsider, "engineer")
    project = _project(company_a)
    client = auth_client(owner_a, company_a)

    response = client.post(
        URL,
        {"project": str(project.pk), "user": str(outsider.pk), "role": "engineer"},
        format="json",
    )

    assert response.status_code == 400, response.json()
    assert response.json()["error"]["details"][0]["field"] == "user"
    assert not ConstructionRoleAssignment.objects.filter(user=outsider).exists()


# =============================================================================
# 5. Филтр ва PATCH
# =============================================================================
def test_list_filters_by_project_user_and_role(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    first, second = make_user("a@example.com"), make_user("b@example.com")
    _member(company, first, "engineer")
    _member(company, second, "engineer")
    alpha, beta = _project(company, code="A1"), _project(company, code="B1")
    ConstructionRoleAssignment.objects.create(
        company=company, project=alpha, user=first, role="engineer"
    )
    ConstructionRoleAssignment.objects.create(
        company=company, project=beta, user=second, role="foreman"
    )
    client = auth_client(owner, company)

    assert client.get(URL).json()["count"] == 2
    assert client.get(f"{URL}?project={alpha.pk}").json()["count"] == 1
    assert client.get(f"{URL}?user={second.pk}").json()["count"] == 1
    assert client.get(f"{URL}?role=foreman").json()["count"] == 1
    assert client.get(f"{URL}?role=engineer&project={beta.pk}").json()["count"] == 0


def test_patch_changes_the_role_in_place(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    user = make_user("eng4@example.com")
    _member(company, user, "engineer")
    project = _project(company)
    row = ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role="engineer"
    )
    client = auth_client(owner, company)

    response = client.patch(f"{URL}{row.pk}/", {"role": "site_manager"}, format="json")

    assert response.status_code == 200, response.json()
    assert response.json()["role"] == "site_manager"
    row.refresh_from_db()
    assert row.role == "site_manager"


def test_patch_into_an_existing_pair_conflicts_instead_of_500(make_company, make_user, auth_client):
    """``uq_construction_role_unique`` бояд ба **409** барояд, на ба ``IntegrityError``."""
    company, owner, _ = make_company("Acme", slug="acme")
    user = make_user("eng5@example.com")
    _member(company, user, "engineer")
    project = _project(company)
    first = ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role="engineer"
    )
    ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role="foreman"
    )
    client = auth_client(owner, company)

    response = client.patch(f"{URL}{first.pk}/", {"role": "foreman"}, format="json")

    assert response.status_code == 409, response.json()
    assert response.json()["error"]["details"]["reason"] == "duplicate_role_assignment"
    first.refresh_from_db()
    assert first.role == "engineer"


# =============================================================================
# 6. Аудит
# =============================================================================
def test_create_and_remove_are_audited(make_company, make_user, auth_client):
    """Бе ин сатрҳо савол «чаро ӯ дигар ҳеҷ чиз намебинад» ҷавоб надошт."""
    company, owner, _ = make_company("Acme", slug="acme")
    user = make_user("eng6@example.com")
    _member(company, user, "engineer")
    project = _project(company, code="AUD")
    client = auth_client(owner, company)

    created = client.post(
        URL,
        {"project": str(project.pk), "user": str(user.pk), "role": "engineer"},
        format="json",
    )
    assert created.status_code == 201
    assert client.delete(f"{URL}{created.json()['id']}/").status_code == 204

    actions = list(
        AuditEvent.objects.filter(
            company=company, entity_type="construction_role_assignment"
        ).values_list("action", flat=True)
    )
    assert "construction_role_assignment.created" in actions
    assert "construction_role_assignment.removed" in actions
    event = AuditEvent.objects.get(action="construction_role_assignment.removed")
    # Пас аз ҳазфи сатр ID-и хом ҳеҷ чизро намефаҳмонад — тамға лозим аст.
    assert "AUD" in event.entity_label
    assert event.old_values["role"] == "engineer"


def test_a_repeated_create_writes_no_second_audit_row(make_company, make_user, auth_client):
    """КОНТРОЛИ МАНФӢ: идемпотентӣ бояд журналро низ ором нигоҳ дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    user = make_user("eng7@example.com")
    _member(company, user, "engineer")
    project = _project(company)
    client = auth_client(owner, company)
    payload = {"project": str(project.pk), "user": str(user.pk), "role": "engineer"}

    client.post(URL, payload, format="json")
    client.post(URL, payload, format="json")

    assert AuditEvent.objects.filter(action="construction_role_assignment.created").count() == 1
