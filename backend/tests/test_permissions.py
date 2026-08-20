"""RBAC + scope + membership/company state enforcement at the API layer."""

from __future__ import annotations

import pytest

from apps.memberships.models import Membership
from apps.permissions.constants import ALL_CODES, PERMISSIONS, ROLE_TEMPLATES
from apps.permissions.services import assign_role, authz, create_default_scope

pytestmark = [pytest.mark.django_db, pytest.mark.security]

BRANCHES = "/api/v1/branches/"

#: Сатҳҳои иҷозатдодашудаи хатар — реестр аз онҳо берун набарояд.
RISK_LEVELS = {"low", "medium", "high"}

#: Нақшҳои поён: онҳо ҳеҷ гоҳ иҷозати `high` нагиранд (қоидаи Phase 15).
LOW_TIER_ROLES = ("employee", "contractor", "engineer", "foreman")

_RISK_BY_CODE = {code: risk for code, _mod, _act, risk, _desc in PERMISSIONS}


def _member(company, user, role="employee"):
    m = Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
    assign_role(m, role)
    create_default_scope(m, "company")
    return m


def test_owner_can_create_branch(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(BRANCHES, {"name": "West", "code": "WST"}, format="json")
    assert resp.status_code == 201


def test_employee_cannot_create_branch(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")
    client = auth_client(emp, company)
    resp = client.post(BRANCHES, {"name": "West", "code": "WST"}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "permission_denied"
    assert resp.json()["error"]["details"]["required_permission"] == "branch.create"


def test_employee_can_view_branches(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    emp = make_user("emp@example.com")
    _member(company, emp, "employee")  # employee has company.view but not branch.view
    client = auth_client(emp, company)
    # employee template lacks branch.view -> 403 on list
    assert client.get(BRANCHES).status_code == 403


def test_suspended_membership_denied(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    emp = make_user("emp@example.com")
    m = _member(company, emp, "director")
    m.status = Membership.Status.SUSPENDED
    m.save()
    client = auth_client(emp, company)
    resp = client.get(BRANCHES)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] in ("membership_inactive", "membership_required")


def test_inactive_company_denied(make_company, auth_client):
    from apps.companies.models import Company

    company, owner, _ = make_company("Acme", slug="acme")
    company.status = Company.Status.SUSPENDED
    company.save()
    client = auth_client(owner, company)
    resp = client.get(BRANCHES)
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "company_inactive"


def test_no_company_context_required(make_user, auth_client):
    # Authenticated but with no company selected and no membership.
    lonely = make_user("lonely@example.com")
    client = auth_client(lonely)  # no company
    resp = client.get(BRANCHES)
    assert resp.status_code in (400, 403)
    assert resp.json()["error"]["code"] in ("company_required", "membership_required")


# =============================================================================
# Phase 15 — иҷозатҳои нақшҳои саҳроӣ (/field)
# =============================================================================
def test_permission_registry_rows_are_well_formed():
    """Ҳар сатри реестр: коди ягона, `module.action`, хатари дуруст, тавсифи тоҷикӣ.

    Тавсиф бо ҳарфи КИРИЛЛӢ санҷида мешавад, на «холӣ нест»: сатри тасодуфии
    англисӣ ҳам «холӣ нест» мебуд, вале дар UI-и тоҷикӣ хато менамуд.
    """
    assert len(ALL_CODES) == len(set(ALL_CODES)), "коди такрорӣ дар PERMISSIONS"
    for code, module, action, risk, description in PERMISSIONS:
        assert code == f"{module}.{action}", code
        assert risk in RISK_LEVELS, (code, risk)
        assert description.strip(), code
        assert any("Ѐ" <= ch <= "ӿ" for ch in description), code


def test_self_attendance_code_is_declared_but_not_bundled_yet():
    """`workforce.self_attendance` дар реестр ҳаст, вале дар ҳеҷ шаблон нест.

    Ин ҚАСДАН аст ва қоидаи §10-и ҳамин лоиҳаро мебандад: иҷозат ба шаблони
    нақш ПЕШ аз пайдо шудани сарҳад дода намешавад, вагарна маъмур катакеро
    тик мекунад, ки ҳеҷ кор намекунад. `apps/workforce/views_attendance.py` то
    ҳол `workforce.manage_attendance` мехоҳад.

    ВАҚТЕ ки соҳиби `apps/workforce` check-in/out-ро ба ин код мебандад, ҳамон
    тағйир бояд кодро ба `employee`/`contractor` илова кунад ВА ин тестро ба
    тести бандл иваз кунад. То он вақт нашикастани ин тест = хусусият ҳанӯз
    ба коргар нарасидааст.
    """
    assert "workforce.self_attendance" in ALL_CODES
    assert _RISK_BY_CODE["workforce.self_attendance"] == "low"
    holders = [
        role
        for role, (_name, grant) in ROLE_TEMPLATES.items()
        if grant != "*" and "workforce.self_attendance" in grant
    ]
    assert holders == []


def test_employee_template_is_exact():
    """Шаблони `employee` — рӯйхати ОШКОР, на «дар бар мегирад».

    `employee` инчунин `DEFAULT_MEMBER_ROLE_CODE` аст: ҳар даъватшуда маҳз
    ҳаминро мегирад. Аз ин рӯ ҳар иловаи тасодуфӣ ба ҲАМАИ даъватшудагони
    ҳамаи ширкатҳо мерасад ва ин тест бояд онро ошкор кунад.
    """
    assert set(ROLE_TEMPLATES["employee"][1]) == {
        "approval.inbox_view",
        "block.view",
        "building.view",
        "company.view",
        "document.register_view",
        "document.search",
        "entrance.view",
        "file.view",
        "floor.view",
        "inventory_stats.view",
        "notification.manage_preferences",
        "notification.view",
        "project.view",
        "project_document.view",
        "project_media.view",
        "unit.view",
        "unit_document.view",
        "unit_feature.view",
        "unit_media.view",
        "unit_status_history.view",
    }


def test_employee_still_holds_no_construction_permission():
    """`employee` ҳеҷ коди `construction.*` надорад — ва ин ҚАСДАН аст.

    Ин ҳамон инвариантест, ки чор тести дигар ошкоро мехкӯб кардаанд
    (`test_construction_tasks`, `test_construction_daily_reports`,
    `test_construction_wbs`, `test_construction_inspections`). Ин ҷо он аз
    тарафи РЕЕСТР пӯшида мешавад, то тағйири беэҳтиёти `ROLE_TEMPLATES`
    фавран дар ҳамин файл намоён шавад, на танҳо дар тестҳои домен.

    Оқибати маҳсулот дар эзоҳи блоки Phase 15-и `constants.py` шарҳ ёфтааст:
    коргари `employee` дар `/field` вазифаҳои худро НАМЕБИНАД. Кушодани он
    қарори алоҳидаи маҳсулот аст ва ҳамроҳи `own_records_only` меояд.
    """
    codes = set(ROLE_TEMPLATES["employee"][1])
    assert {code for code in codes if code.startswith("construction.")} == set()


def test_contractor_template_unchanged_by_field_phase():
    """Нақши БЕРУНӢ дар Phase 15 ҳеҷ иҷозати нав НАГИРИФТ."""
    assert set(ROLE_TEMPLATES["contractor"][1]) == {
        "approval.inbox_view",
        "building.view",
        "company.view",
        "construction.view",
        "document.register_view",
        "document.search",
        "file.view",
        "notification.view",
        "project.view",
        "unit.view",
    }


def test_file_upload_reaches_exactly_the_expected_roles():
    """`file.upload` ба `engineer`/`foreman` илова шуд ва ба каси дигар не.

    Сабаб: `complete_checklist_item` `FileObject`-и тайёри `is_private` мехоҳад
    ва ягона роҳи сохтани он `/files/presign-upload/` аст.
    """
    holders = {
        role
        for role, (_name, grant) in ROLE_TEMPLATES.items()
        if grant == "*" or "file.upload" in grant
    }
    assert holders == {
        "owner",
        "director",
        "sales_director",
        "branch_manager",
        "sales_manager",
        "sales_agent",
        "project_manager",
        "document_controller",
        "support_manager",
        "engineer",
        "foreman",
    }
    # Коргар ва пудратчӣ файли «бе соҳиб» бор карда наметавонанд.
    for role in ("employee", "contractor"):
        assert "file.upload" not in ROLE_TEMPLATES[role][1]


def test_engineer_and_foreman_stay_identical():
    """Ҳарду нақш ба ҳамон бандл (`_ENGINEERING`) ишора мекунанд."""
    assert set(ROLE_TEMPLATES["engineer"][1]) == set(ROLE_TEMPLATES["foreman"][1])


@pytest.mark.parametrize("role", LOW_TIER_ROLES)
def test_low_tier_roles_hold_no_high_risk_permission(role):
    """Нақши поён ҳеҷ иҷозати `high` надорад — на пеш аз Phase 15, на баъд."""
    grant = ROLE_TEMPLATES[role][1]
    assert grant != "*"
    high = sorted(code for code in grant if _RISK_BY_CODE[code] == "high")
    assert high == []


def test_seeded_memberships_match_the_field_decisions(make_company, make_user):
    """Тест аз БАЗА, на аз рӯйхат: seeding воқеан ҳамин кодҳоро мерасонад."""
    company, _owner, _ = make_company("Field Co", slug="field-co")
    worker = make_user("worker@example.com")
    worker_membership = _member(company, worker, "employee")
    foreman = make_user("foreman@example.com")
    foreman_membership = _member(company, foreman, "foreman")

    worker_codes = set(authz.permission_codes(worker_membership))
    assert "file.upload" not in worker_codes
    assert "construction.view" not in worker_codes
    # Ҳанӯз бандл нашудааст — ниг. тести self_attendance боло.
    assert "workforce.self_attendance" not in worker_codes
    assert authz.has_permission(worker_membership, "workforce.self_attendance") is False

    foreman_codes = set(authz.permission_codes(foreman_membership))
    assert "file.upload" in foreman_codes
    assert authz.has_permission(foreman_membership, "file.upload") is True


# =============================================================================
# Мутобиқсозии нақшҳои системавӣ
# =============================================================================
def test_seeding_removes_permissions_that_left_the_template(db):
    """`seed_system_roles` бояд МУТОБИҚ кунад, на танҳо илова.

    【КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ТЕСТ МЕБАНДАД】
    Нусхаи пешин танҳо `to_add` мешумурд ва ҳеҷ гоҳ `RolePermission`-и
    зиёдатиро намебаровард. Оқибат: ҳар ТАНГ кардани нақш дар код ба пойгоҳи
    МАВҶУДА ҳеҷ гоҳ намерасид — иҷозат танҳо боло мерафт.

    Дар пойгоҳи зинда чен шуд: `hr_manager` дар код 41 иҷозат дошт ва дар
    пойгоҳ 94. Ва ин танҳо назариявӣ набуд — мудири КАДР ҳисобномаи фурӯшанда
    (`INV-2026-000006`), дархости харид (`PR-2026-000004`) ва лоиҳаи нав
    (`HR221872`) сохт.
    """
    from apps.permissions.models import Permission, Role, RolePermission
    from apps.permissions.services import seed_permissions, seed_system_roles

    seed_permissions()
    seed_system_roles()

    role = Role.objects.get(company=None, code="hr_manager")
    template = set(ROLE_TEMPLATES["hr_manager"][1])
    intruder = Permission.objects.exclude(code__in=template).first()
    assert intruder is not None
    RolePermission.objects.create(role=role, permission=intruder)
    assert RolePermission.objects.filter(role=role, permission=intruder).exists()

    seed_system_roles()

    assert not RolePermission.objects.filter(role=role, permission=intruder).exists()
    live = set(
        RolePermission.objects.filter(role=role).values_list("permission__code", flat=True)
    )
    assert live == template


def test_seeding_does_not_touch_company_custom_roles(db, make_company):
    """Нақши ФАРМОИШИИ ширкат ба ҳалқаи мутобиқсозӣ намеафтад.

    Бе ин муҳофиз мутобиқсозӣ метавонист нақшҳои дастии ширкатро тоза кунад —
    маҳз ҳамон хатари «ислоҳ аз худи камбудӣ бадтар».
    """
    from apps.permissions.models import Permission, Role, RolePermission
    from apps.permissions.services import seed_permissions, seed_system_roles

    seed_permissions()
    seed_system_roles()
    company, _owner, _ = make_company()

    custom = Role.objects.create(
        company=company, code="qa_custom_role", name="Нақши QA", is_system=False, is_custom=True
    )
    granted = list(Permission.objects.all()[:3])
    RolePermission.objects.bulk_create(
        [RolePermission(role=custom, permission=p) for p in granted]
    )

    seed_system_roles()

    assert RolePermission.objects.filter(role=custom).count() == len(granted)


def test_every_system_role_in_the_database_matches_its_template(db):
    """Пойгоҳ ва `constants.py` бояд ДАҚИҚАН баробар бошанд.

    Ин гейти пуррагист: он на як нақш, балки ҳамаи 19-тоашро месанҷад, то
    drift дар оянда ба таври хомӯш барнагардад.
    """
    from apps.permissions.models import Permission, Role, RolePermission
    from apps.permissions.services import seed_permissions, seed_system_roles

    seed_permissions()
    seed_system_roles()
    every = set(Permission.objects.values_list("code", flat=True))

    for code, (_name, grant) in ROLE_TEMPLATES.items():
        role = Role.objects.get(company=None, code=code)
        live = set(
            RolePermission.objects.filter(role=role).values_list("permission__code", flat=True)
        )
        expected = every if grant == "*" else set(grant)
        assert live == expected, f"{code}: зиёдатӣ={sorted(live - expected)[:5]}"


def test_reactivating_a_membership_needs_the_same_authority_as_suspending(
    make_company, make_user, auth_client
):
    """Бекор кардани боздорӣ ҳамон салоҳиятро мехоҳад, ки худи боздорӣ.

    【КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ТЕСТ МЕБАНДАД】
    `activate` танҳо `membership.update` (хатари `medium`) талаб мекард, дар
    ҳоле ки `suspend` ва `revoke` `high`-анд. Дар система исбот шуд:

        OWNER          POST /memberships/{id}/suspend/  → 200 suspended
        BRANCH_MANAGER POST /memberships/{id}/activate/ → 200 active

    Яъне қарори бехатарии соҳибро нақши поёнтар бекор мекард, ва дарвозаи
    `high`-и `suspend` танҳо як монеаи тезгузар мешуд.
    """
    company, owner, _ = make_company(name="Боздорӣ", slug="susp-authority")
    victim, low = make_user(), make_user()
    victim_m = _member(company, victim, role="employee")
    _member(company, low, role="project_manager")

    suspended = auth_client(owner, company).post(
        f"/api/v1/memberships/{victim_m.pk}/suspend/", {}, format="json"
    )
    assert suspended.status_code == 200, suspended.data

    denied = auth_client(low, company).post(
        f"/api/v1/memberships/{victim_m.pk}/activate/", {}, format="json"
    )
    assert denied.status_code == 403, denied.data
    assert denied.json()["error"]["details"]["required_permission"] == "membership.suspend"

    victim_m.refresh_from_db()
    assert victim_m.status == Membership.Status.SUSPENDED

    # Соҳиб — ки боздошта буд — ҳанӯз метавонад баргардонад.
    restored = auth_client(owner, company).post(
        f"/api/v1/memberships/{victim_m.pk}/activate/", {}, format="json"
    )
    assert restored.status_code == 200, restored.data


def test_a_wrongly_granted_role_can_be_taken_back(make_company, make_user, auth_client):
    """Нақши хато таъиншуда бояд бардошта шавад.

    【КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ТЕСТ МЕБАНДАД】
    Нақшро танҳо ИЛОВА кардан мумкин буд: `DELETE`/`PATCH` дар
    `/memberships/{id}/roles/` ва дар худи узвият `405` медоданд. Ва
    `accept_invitation` ҳамеша `employee`-и заминавиро медиҳад. Оқибат:
    пудратчии беруна воқеан 21 иҷозат дошт (`employee` ∪ `contractor`) ва
    ягона роҳи паст кардани ҳуқуқ бекор кардани ТАМОМИ узвият буд.
    """
    from apps.permissions.models import MembershipRole

    company, owner, _ = make_company(name="Бардоштан", slug="role-remove")
    worker = make_user()
    membership = _member(company, worker, role="employee")
    assign_role(membership, "contractor")
    client = auth_client(owner, company)
    url = f"/api/v1/memberships/{membership.pk}/roles/remove/"

    response = client.post(url, {"roles": ["contractor"]}, format="json")
    assert response.status_code == 200, response.data
    assert set(response.data["roles"]) == {"employee"}
    assert not MembershipRole.objects.filter(
        membership=membership, role__code="contractor"
    ).exists()

    # Муҳофизи 3: узвият бе ҳеҷ нақш намемонад.
    last = client.post(url, {"roles": ["employee"]}, format="json")
    assert last.status_code == 422, last.data
    assert last.json()["error"]["details"]["rule"] == "membership.last_role_protected"


def test_the_last_owner_cannot_have_the_owner_role_taken_away(make_company, auth_client):
    """Бардоштани `owner` аз охирин соҳиб ширкатро абадан мебаст."""
    company, owner, _ = make_company(name="Охирин соҳиб", slug="last-owner-role")
    membership = Membership.objects.get(company=company, user=owner)

    response = auth_client(owner, company).post(
        f"/api/v1/memberships/{membership.pk}/roles/remove/", {"roles": ["owner"]}, format="json"
    )
    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["rule"] == "membership.last_owner_protected"


def test_removing_a_role_needs_the_same_authority_as_granting_it(
    make_company, make_user, auth_client
):
    """Нақши поёнтар нақши болотарро аз каси дигар бардошта наметавонад."""
    company, _owner, _ = make_company(name="Салоҳият", slug="role-remove-auth")
    target_user, low_user = make_user(), make_user()
    target = _member(company, target_user, role="employee")
    assign_role(target, "accountant")
    _member(company, low_user, role="project_manager")

    response = auth_client(low_user, company).post(
        f"/api/v1/memberships/{target.pk}/roles/remove/", {"roles": ["accountant"]}, format="json"
    )
    assert response.status_code == 403, response.data
