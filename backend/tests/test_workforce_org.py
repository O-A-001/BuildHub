"""Phase 8.3 — пудратчиён, дастаҳо ва бригадаҳо: матритса, дарвозаи blocked,
узвияти таърихӣ, изолятсияи tenant, иҷозатҳо, optimistic locking.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и workforce дар
``apps/workforce/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро
бо префикси ``workforce/`` васл мекунад.
"""

from __future__ import annotations

import datetime as dt

import pytest

from apps.common import exceptions as err
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.workforce import services_org, services_worker
from apps.workforce.models_org import (
    ContractorWorkerLink,
    WorkforceContractor,
    WorkTeam,
    WorkTeamMember,
)
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

CONTRACTORS_URL = "/api/v1/workforce/contractors/"
LINKS_URL = "/api/v1/workforce/contractor-worker-links/"
TEAMS_URL = "/api/v1/workforce/teams/"
MEMBERS_URL = "/api/v1/workforce/team-members/"

FULL_PHONE = "+992907654321"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="hr_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _worker(company, *, status="active", **extra) -> WorkerProfile:
    data = {
        "first_name": extra.pop("first_name", "Фаррух"),
        "last_name": extra.pop("last_name", "Раҳимов"),
        **extra,
    }
    worker = services_worker.create_worker(company, actor=None, **data)
    if status != worker.status:
        worker.status = status
        worker.save(update_fields=["status", "updated_at"])
    return worker


def _contractor(company, *, status="active", code="CTR-001", **extra) -> WorkforceContractor:
    return WorkforceContractor.objects.create(
        company=company,
        name=extra.pop("name", "Бригадаи Сомон"),
        code=code,
        status=status,
        **extra,
    )


def _team(company, *, code="TM-001", **extra) -> WorkTeam:
    return WorkTeam.objects.create(
        company=company, name=extra.pop("name", "Бригадаи 1"), code=code, **extra
    )


# =============================================================================
# Пудратчӣ — матритсаи гузариш
# =============================================================================
@pytest.mark.parametrize(
    ("source", "target"),
    [
        ("draft", "approved"),
        ("draft", "blocked"),
        ("draft", "archived"),
        ("approved", "active"),
        ("approved", "suspended"),
        ("approved", "blocked"),
        ("active", "suspended"),
        ("active", "blocked"),
        ("suspended", "active"),
        ("suspended", "archived"),
        ("blocked", "archived"),
    ],
)
def test_contractor_transition_matrix_allows(make_company, source, target):
    company, _, membership = make_company()
    contractor = _contractor(company, status=source)
    moved = services_org.contractor_transition(
        contractor, target, membership=membership, reason="сабаби санҷишӣ"
    )
    assert moved.status == target


@pytest.mark.parametrize(
    ("source", "target"),
    [
        ("draft", "active"),
        ("draft", "suspended"),
        ("active", "approved"),
        ("active", "archived"),
        ("blocked", "active"),
        ("blocked", "approved"),
        ("archived", "active"),
        ("archived", "blocked"),
    ],
)
def test_contractor_transition_matrix_rejects(make_company, source, target):
    company, _, membership = make_company()
    contractor = _contractor(company, status=source)
    with pytest.raises(err.InvalidStatusTransition) as caught:
        services_org.contractor_transition(
            contractor, target, membership=membership, reason="сабаби санҷишӣ"
        )
    assert caught.value.details["from"] == source
    assert caught.value.details["to"] == target


@pytest.mark.parametrize("target", ["suspended", "blocked"])
def test_contractor_suspend_and_block_require_reason(make_company, target):
    company, _, membership = make_company()
    contractor = _contractor(company, status="active")
    with pytest.raises(err.ValidationError) as caught:
        services_org.contractor_transition(contractor, target, membership=membership, reason=" ")
    assert caught.value.details["field"] == "reason"
    contractor.refresh_from_db()
    assert contractor.status == "active"


def test_contractor_approve_activate_flow_over_api(make_company, auth_client):
    company, owner, _ = make_company()
    contractor = _contractor(company, status="draft")
    client = auth_client(owner, company)
    approved = client.post(
        f"{CONTRACTORS_URL}{contractor.id}/approve/",
        {"expected_version": contractor.row_version},
        format="json",
    )
    assert approved.status_code == 200, approved.json()
    assert approved.json()["status"] == "approved"
    activated = client.post(
        f"{CONTRACTORS_URL}{contractor.id}/activate/",
        {"expected_version": approved.json()["row_version"]},
        format="json",
    )
    assert activated.status_code == 200, activated.json()
    assert activated.json()["status"] == "active"


def test_contractor_archive_sets_archived_at_and_hides_from_list(make_company, auth_client):
    company, owner, membership = make_company()
    kept = _contractor(company, code="CTR-001")
    gone = _contractor(company, code="CTR-002", status="suspended")
    services_org.contractor_transition(gone, "archived", membership=membership)
    gone.refresh_from_db()
    assert gone.archived_at is not None

    client = auth_client(owner, company)
    default = client.get(CONTRACTORS_URL).json()["results"]
    assert [row["code"] for row in default] == [kept.code]
    with_archived = client.get(f"{CONTRACTORS_URL}?include_archived=true").json()["results"]
    assert {row["code"] for row in with_archived} == {kept.code, gone.code}


def test_contractor_block_over_api_requires_reason(make_company, auth_client):
    company, owner, _ = make_company()
    contractor = _contractor(company, status="active")
    client = auth_client(owner, company)
    resp = client.post(
        f"{CONTRACTORS_URL}{contractor.id}/block/",
        {"expected_version": contractor.row_version},
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["field"] == "reason"


# =============================================================================
# Дарвозаи ягона — ensure_contractor_usable
# =============================================================================
def test_blocked_contractor_gate_raises_422(make_company):
    company, _, _ = make_company()
    blocked = _contractor(company, status="blocked")
    with pytest.raises(err.ContractorBlocked) as caught:
        services_org.ensure_contractor_usable(blocked)
    assert caught.value.http_status == 422
    assert caught.value.code == "contractor_blocked"


def test_archived_contractor_gate_raises_404(make_company):
    company, _, _ = make_company()
    archived = _contractor(company, status="archived")
    with pytest.raises(err.ContractorNotFound) as caught:
        services_org.ensure_contractor_usable(archived)
    assert caught.value.http_status == 404


def test_link_to_blocked_contractor_over_api_returns_422(make_company, auth_client):
    company, owner, _ = make_company()
    blocked = _contractor(company, status="blocked")
    worker = _worker(company)
    client = auth_client(owner, company)
    resp = client.post(
        LINKS_URL,
        {"contractor": str(blocked.id), "worker": str(worker.id)},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "contractor_blocked"


# =============================================================================
# Пайванди корманд-пудратчӣ
# =============================================================================
def test_duplicate_active_link_conflicts_409(make_company, auth_client):
    company, owner, membership = make_company()
    contractor = _contractor(company)
    worker = _worker(company)
    first = services_org.link_worker(contractor, worker, membership=membership)
    client = auth_client(owner, company)
    resp = client.post(
        LINKS_URL,
        {"contractor": str(contractor.id), "worker": str(worker.id)},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["link_id"] == str(first.id)


def test_ended_link_keeps_history_and_allows_relink(make_company, auth_client):
    company, owner, membership = make_company()
    contractor = _contractor(company)
    worker = _worker(company)
    link = services_org.link_worker(
        contractor, worker, membership=membership, started_at=dt.date(2026, 1, 10)
    )
    client = auth_client(owner, company)
    ended = client.post(
        f"{LINKS_URL}{link.id}/end/",
        {"expected_version": link.row_version, "ended_at": "2026-03-01"},
        format="json",
    )
    assert ended.status_code == 200, ended.json()
    assert ended.json()["ended_at"] == "2026-03-01"

    # Сатри таърихӣ мемонад ва пайванди нав имконпазир аст.
    relinked = client.post(
        LINKS_URL,
        {"contractor": str(contractor.id), "worker": str(worker.id)},
        format="json",
    )
    assert relinked.status_code == 201, relinked.json()
    assert ContractorWorkerLink.objects.filter(contractor=contractor, worker=worker).count() == 2


def test_end_before_start_rejected(make_company, make_user):
    company, _, membership = make_company()
    contractor = _contractor(company)
    worker = _worker(company)
    link = services_org.link_worker(
        contractor, worker, membership=membership, started_at=dt.date(2026, 5, 1)
    )
    with pytest.raises(err.ValidationError):
        services_org.end_link(link, membership=membership, ended_at=dt.date(2026, 4, 1))


def test_link_cross_tenant_worker_rejected(make_company, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, _, _ = make_company(name="Beta LLC", slug="beta")
    contractor = _contractor(company_a)
    foreign_worker = _worker(company_b)
    client = auth_client(owner_a, company_a)
    resp = client.post(
        LINKS_URL,
        {"contractor": str(contractor.id), "worker": str(foreign_worker.id)},
        format="json",
    )
    # TenantPrimaryKeyRelatedField: ID-и бегона дар queryset нест -> 400.
    assert resp.status_code == 400


# =============================================================================
# Даста — узвият
# =============================================================================
def test_add_member_over_api_and_duplicate_409(make_company, auth_client):
    company, owner, _ = make_company()
    team = _team(company)
    worker = _worker(company)
    client = auth_client(owner, company)
    added = client.post(
        f"{TEAMS_URL}{team.id}/add-member/",
        {"expected_version": team.row_version, "worker": str(worker.id), "role": "member"},
        format="json",
    )
    assert added.status_code == 201, added.json()

    duplicate = client.post(
        f"{TEAMS_URL}{team.id}/add-member/",
        {"expected_version": team.row_version, "worker": str(worker.id)},
        format="json",
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "team_member_duplicate"


def test_removed_member_keeps_history_and_can_rejoin(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    worker = _worker(company)
    member = services_org.add_member(
        team, worker, membership=membership, joined_at=dt.date(2026, 1, 5)
    )
    client = auth_client(owner, company)
    removed = client.post(
        f"{TEAMS_URL}{team.id}/remove-member/",
        {"expected_version": team.row_version, "worker": str(worker.id), "left_at": "2026-02-01"},
        format="json",
    )
    assert removed.status_code == 200, removed.json()
    member.refresh_from_db()
    assert member.left_at == dt.date(2026, 2, 1)  # таърих нигоҳ дошта шуд, на delete

    rejoined = client.post(
        f"{TEAMS_URL}{team.id}/add-member/",
        {"expected_version": team.row_version, "worker": str(worker.id)},
        format="json",
    )
    assert rejoined.status_code == 201, rejoined.json()
    assert WorkTeamMember.objects.filter(team=team, worker=worker).count() == 2


def test_suspended_worker_cannot_join_team(make_company, auth_client):
    company, owner, _ = make_company()
    team = _team(company)
    suspended = _worker(company, status="suspended")
    client = auth_client(owner, company)
    resp = client.post(
        f"{TEAMS_URL}{team.id}/add-member/",
        {"expected_version": team.row_version, "worker": str(suspended.id)},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "worker_not_active"


def test_leader_must_be_active_member(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    outsider = _worker(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{TEAMS_URL}{team.id}/set-leader/",
        {"expected_version": team.row_version, "worker": str(outsider.id)},
        format="json",
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "business_rule_violation"

    # Узви ХУРУҶКАРДА ҳам leader шуда наметавонад — узвияти фаъол шарт аст.
    services_org.add_member(team, outsider, membership=membership)
    services_org.remove_member(team, outsider, membership=membership)
    team.refresh_from_db()
    again = client.post(
        f"{TEAMS_URL}{team.id}/set-leader/",
        {"expected_version": team.row_version, "worker": str(outsider.id)},
        format="json",
    )
    assert again.status_code == 422


def test_set_leader_success_over_api(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    worker = _worker(company)
    services_org.add_member(team, worker, membership=membership)
    client = auth_client(owner, company)
    resp = client.post(
        f"{TEAMS_URL}{team.id}/set-leader/",
        {"expected_version": team.row_version, "worker": str(worker.id)},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["leader"] == str(worker.id)


def test_removing_leader_clears_team_leader(make_company):
    company, _, membership = make_company()
    team = _team(company)
    worker = _worker(company)
    services_org.add_member(team, worker, membership=membership)
    services_org.set_leader(team, worker, membership=membership)
    assert team.leader_id == worker.pk

    services_org.remove_member(team, worker, membership=membership)
    team.refresh_from_db()
    assert team.leader_id is None  # инвариант: leader ҳамеша узви фаъол


def test_team_member_role_update_over_api(make_company, auth_client):
    company, owner, membership = make_company()
    team = _team(company)
    worker = _worker(company)
    member = services_org.add_member(team, worker, membership=membership)
    client = auth_client(owner, company)
    resp = client.patch(
        f"{MEMBERS_URL}{member.id}/",
        {"role": "deputy", "expected_version": member.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["role"] == "deputy"
    # worker/team аз PATCH иваз намешаванд — write serializer онҳоро надорад.
    assert resp.json()["worker"] == str(worker.id)


# =============================================================================
# Кодҳои такрорӣ
# =============================================================================
def test_contractor_code_duplicate_conflicts(make_company, auth_client):
    company, owner, _ = make_company()
    _contractor(company, code="CTR-001")
    client = auth_client(owner, company)
    resp = client.post(CONTRACTORS_URL, {"name": "Дубликат", "code": "CTR-001"}, format="json")
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "conflict"


def test_team_code_duplicate_conflicts(make_company, auth_client):
    company, owner, _ = make_company()
    _team(company, code="TM-001")
    client = auth_client(owner, company)
    resp = client.post(TEAMS_URL, {"name": "Дубликат", "code": "TM-001"}, format="json")
    assert resp.status_code == 409


# =============================================================================
# PII — contact_phone
# =============================================================================
def test_contact_phone_masked_without_view_sensitive(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    _contractor(company, contact_phone=FULL_PHONE)
    viewer = make_user()
    _member(company, viewer, role="engineer")  # workforce.view, БЕ view_sensitive
    listed = auth_client(viewer, company).get(CONTRACTORS_URL).json()["results"][0]
    assert listed["contact_phone"] == "****4321"

    # Owner (ҳамаи иҷозатҳо) телефони пурраро мебинад.
    full = auth_client(owner, company).get(CONTRACTORS_URL).json()["results"][0]
    assert full["contact_phone"] == FULL_PHONE


# =============================================================================
# Изолятсияи tenant ва иҷозатҳо
# =============================================================================
def test_contractor_and_team_tenant_isolation(make_company, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta")
    foreign_contractor = _contractor(company_a)
    foreign_team = _team(company_a)
    client = auth_client(owner_b, company_b)
    assert client.get(f"{CONTRACTORS_URL}{foreign_contractor.id}/").status_code == 404
    assert client.get(f"{TEAMS_URL}{foreign_team.id}/").status_code == 404
    assert client.get(CONTRACTORS_URL).json()["results"] == []
    assert client.get(TEAMS_URL).json()["results"] == []


def test_contractor_write_requires_manage_contractors(make_company, make_user, auth_client):
    company, _, _ = make_company()
    engineer = make_user()
    _member(company, engineer, role="engineer")  # manage_teams ҳаст, manage_contractors НЕ
    client = auth_client(engineer, company)
    assert client.get(CONTRACTORS_URL).status_code == 200
    resp = client.post(CONTRACTORS_URL, {"name": "Нав", "code": "CTR-009"}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "workforce.manage_contractors"


def test_team_write_requires_manage_teams(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # workforce.view, БЕ manage_teams
    client = auth_client(viewer, company)
    assert client.get(TEAMS_URL).status_code == 200
    resp = client.post(TEAMS_URL, {"name": "Нав", "code": "TM-009"}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "workforce.manage_teams"


# =============================================================================
# Optimistic locking
# =============================================================================
def test_contractor_transition_rejects_stale_version(make_company, auth_client):
    company, owner, _ = make_company()
    contractor = _contractor(company, status="draft")
    client = auth_client(owner, company)
    resp = client.post(
        f"{CONTRACTORS_URL}{contractor.id}/approve/",
        {"expected_version": contractor.row_version + 5},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"


def test_add_member_rejects_stale_version(make_company, auth_client):
    company, owner, _ = make_company()
    team = _team(company)
    worker = _worker(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{TEAMS_URL}{team.id}/add-member/",
        {"expected_version": team.row_version + 3, "worker": str(worker.id)},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"
