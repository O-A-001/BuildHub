"""Phase 7.4 — шартномаи лоиҳа: гузариш, тасдиқ, revision, retention.

*** ЧАРО ИН ҶО ``pytest.mark.urls`` НЕСТ (дарси Phase 4.5/5) ***

Тестҳо маҳз ``ROOT_URLCONF``-и ВОҚЕИРО мезананд: router-и молия дар
``apps/finance/urls.py`` сабт шудааст ва ``apps/common/api/urls_v1.py`` онро бо
префикси ``finance/`` васл мекунад. URLconf-и «шахсӣ» маҳз ҳамон wiring-ро
намесанҷид, ки корбар мебинад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest

from apps.audit.models import AuditEvent
from apps.construction.models import WorkBreakdownNode
from apps.finance import services_commitment, services_costcodes
from apps.finance.models_contract import (
    Commitment,
    ContractMilestone,
    ContractRetention,
    ContractRevision,
    ProjectContract,
)
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement import services_suppliers
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

CONTRACTS_URL = "/api/v1/finance/contracts/"
LINES_URL = "/api/v1/finance/contract-lines/"
REVISIONS_URL = "/api/v1/finance/contract-revisions/"
MILESTONES_URL = "/api/v1/finance/contract-milestones/"
COMMITMENTS_URL = "/api/v1/finance/commitments/"

TODAY = dt.date(2026, 3, 1)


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


def _supplier(company, actor, legal_name="Металл Сервис ҶДММ"):
    return services_suppliers.create_supplier(
        company, actor=actor, legal_name=legal_name, tax_id=""
    )


def _payload(project, **overrides):
    payload = {
        "project": str(project.pk),
        "contract_type": "subcontractor",
        "counterparty_name": "Пудратчии Сохтмон",
        "contract_number": "SUB-2026-01",
        "title": "Корҳои бетонӣ",
        "start_date": TODAY.isoformat(),
        "original_value": "100000.00",
        "retention_percent": "5.00",
    }
    payload.update(overrides)
    return payload


def _create(client, project, **overrides):
    response = client.post(CONTRACTS_URL, _payload(project, **overrides), format="json")
    assert response.status_code == 201, response.data
    return response.data


def _run(client, contract_id, action, version, **body):
    return client.post(
        f"{CONTRACTS_URL}{contract_id}/{action}/",
        {"expected_version": version, **body},
        format="json",
    )


def _approved(manager_client, director_client, project, **overrides):
    """Шартномаи то ҳолати ``approved`` расонидашуда."""
    created = _create(manager_client, project, **overrides)
    submitted = _run(manager_client, created["id"], "submit", created["row_version"])
    assert submitted.status_code == 200, submitted.data
    approved = _run(director_client, created["id"], "approve", submitted.data["row_version"])
    assert approved.status_code == 200, approved.data
    return approved.data


# =============================================================================
# Сохтан
# =============================================================================
def test_contract_create_allocates_number_and_seeds_server_values(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)

    body = _create(auth_client(manager, company), project)

    assert body["number"].startswith("CON-")
    assert body["status"] == "draft"
    # `current_value` бе ҳеҷ revision ба `original_value` баробар аст.
    assert body["current_value"] == "100000.00"
    # retention 5% аз 100 000 = 5 000 — СЕРВЕР ҳисоб кард, на клиент.
    assert body["retention"]["retention_amount"] == "5000.00"
    assert ContractRetention.objects.filter(contract_id=body["id"]).count() == 1


def test_contract_line_amount_is_server_computed(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(manager, company)

    body = _create(
        client,
        project,
        lines=[
            {"cost_code": str(code.pk), "quantity": "10.000", "unit_rate": "1500.0000"},
            # Сатри ЯКЛУХТ: миқдор нест -> нархи воҳид худи маблағ аст.
            {"cost_code": str(code.pk), "unit_rate": "25000.0000", "description": "Яклухт"},
        ],
    )

    amounts = sorted(line["amount"] for line in body["lines"])
    assert amounts == ["15000.00", "25000.00"]


def test_contract_duplicate_contract_number_is_conflict(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    client = auth_client(manager, company)
    _create(client, project)

    duplicate = client.post(CONTRACTS_URL, _payload(project), format="json")
    assert duplicate.status_code == 409, duplicate.data


def test_contract_requires_exactly_one_counterparty(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    supplier = _supplier(company, owner)
    client = auth_client(manager, company)

    missing = client.post(CONTRACTS_URL, _payload(project, counterparty_name=""), format="json")
    assert missing.status_code == 400, missing.data

    both = client.post(
        CONTRACTS_URL,
        _payload(project, counterparty_supplier=str(supplier.pk), contract_number="SUB-02"),
        format="json",
    )
    assert both.status_code == 400, both.data


def test_contract_cross_tenant_project_is_not_found(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar")
    manager = make_user()
    _member(company, manager)
    foreign_project = _project(other, code="OTH")

    response = auth_client(manager, company).post(
        CONTRACTS_URL, _payload(foreign_project), format="json"
    )
    assert response.status_code == 404, response.data


def test_contract_line_rejects_wbs_node_of_another_project(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    other_project = _project(company, code="PRJ2", name="Лоиҳаи дуюм")
    node = WorkBreakdownNode.objects.create(
        company=company, project=other_project, code="WBS-1", name="Гиреҳи бегона"
    )
    code = _cost_code(company)
    client = auth_client(manager, company)
    contract = _create(client, project)

    response = client.post(
        LINES_URL,
        {
            "contract": contract["id"],
            "cost_code": str(code.pk),
            "unit_rate": "1000.0000",
            "wbs_node": str(node.pk),
        },
        format="json",
    )
    assert response.status_code == 400, response.data
    assert response.json()["error"]["details"]["field"] == "wbs_node"


# =============================================================================
# Матритсаи гузариш
# =============================================================================
def test_contract_full_happy_path_transitions(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)

    approved = _approved(manager_client, director_client, project)
    assert approved["status"] == "approved"

    active = _run(manager_client, approved["id"], "activate", approved["row_version"])
    assert active.status_code == 200, active.data
    assert active.data["status"] == "active"

    suspended = _run(
        manager_client, approved["id"], "suspend", active.data["row_version"], reason="Боришот"
    )
    assert suspended.status_code == 200, suspended.data
    assert suspended.data["status"] == "suspended"

    back = _run(manager_client, approved["id"], "activate", suspended.data["row_version"])
    assert back.status_code == 200, back.data

    completed = _run(manager_client, approved["id"], "complete", back.data["row_version"])
    assert completed.status_code == 200, completed.data
    assert completed.data["status"] == "completed"


def test_contract_invalid_transition_is_rejected(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    created = _create(auth_client(manager, company), project)

    # draft -> approved гузариши мустақим нест: тасдиқ танҳо пас аз submit.
    response = _run(
        auth_client(director, company), created["id"], "approve", created["row_version"]
    )
    assert response.status_code == 409, response.data
    assert response.json()["error"]["code"] == "invalid_status_transition"


def test_contract_completed_is_terminal(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)
    approved = _approved(manager_client, director_client, project)
    active = _run(manager_client, approved["id"], "activate", approved["row_version"])
    completed = _run(manager_client, approved["id"], "complete", active.data["row_version"])
    assert completed.status_code == 200, completed.data

    # Қатъкунӣ ваколати тасдиқ мехоҳад — бинобар ин директор мезанад; ҳолати
    # `completed` бе баромадгоҳ аст, пас 409 меояд, на 200.
    again = _run(
        director_client,
        approved["id"],
        "terminate",
        completed.data["row_version"],
        reason="Дер шуд",
    )
    assert again.status_code == 409, again.data
    assert again.json()["error"]["details"]["allowed"] == []


def test_contract_cancel_and_terminate_require_reason(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    manager_client = auth_client(manager, company)
    created = _create(manager_client, project)

    without_reason = _run(manager_client, created["id"], "cancel", created["row_version"])
    assert without_reason.status_code == 400, without_reason.data
    assert without_reason.json()["error"]["details"]["field"] == "reason"

    with_reason = _run(
        manager_client, created["id"], "cancel", created["row_version"], reason="Тендер бекор шуд"
    )
    assert with_reason.status_code == 200, with_reason.data
    assert with_reason.data["status"] == "cancelled"


def test_contract_submit_rejects_lines_exceeding_value(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    code = _cost_code(company)
    client = auth_client(manager, company)
    created = _create(
        client,
        project,
        original_value="1000.00",
        lines=[{"cost_code": str(code.pk), "quantity": "10.000", "unit_rate": "500.0000"}],
    )

    response = _run(client, created["id"], "submit", created["row_version"])
    assert response.status_code == 422, response.data
    assert response.json()["error"]["code"] == "contract_value_invalid"


# =============================================================================
# Тасдиқ ва ӯҳдадорӣ
# =============================================================================
def test_contract_approval_creates_commitment(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)

    approved = _approved(auth_client(manager, company), auth_client(director, company), project)

    commitment = Commitment.objects.get(source_id=approved["id"])
    assert commitment.source_type == Commitment.SourceType.CONTRACT
    assert commitment.current_amount == Decimal("100000.00")
    assert commitment.status == Commitment.Status.ACTIVE
    assert commitment.project_id == project.pk


def test_contract_self_approval_is_blocked(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    director = make_user()
    _member(company, director, role="director")
    project = _project(company)
    client = auth_client(director, company)
    created = _create(client, project)
    submitted = _run(client, created["id"], "submit", created["row_version"])

    response = _run(client, created["id"], "approve", submitted.data["row_version"])
    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["reason"] == "self_approval_forbidden"


def test_contract_terminate_releases_open_commitment(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    manager_client = auth_client(manager, company)
    director_client = auth_client(director, company)
    approved = _approved(manager_client, director_client, project)
    active = _run(manager_client, approved["id"], "activate", approved["row_version"])

    terminated = _run(
        director_client,
        approved["id"],
        "terminate",
        active.data["row_version"],
        reason="Вайронкунии шартҳо",
    )
    assert terminated.status_code == 200, terminated.data

    commitment = Commitment.objects.get(source_id=approved["id"])
    assert commitment.status == Commitment.Status.RELEASED
    assert commitment.released_amount == Decimal("100000.00")
    assert commitment.open_amount == Decimal("0.00")


# =============================================================================
# Таҳрири мустақим ва revision
# =============================================================================
def test_direct_patch_of_active_contract_is_rejected(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    manager_client = auth_client(manager, company)
    approved = _approved(manager_client, auth_client(director, company), project)
    active = _run(manager_client, approved["id"], "activate", approved["row_version"])

    response = manager_client.patch(
        f"{CONTRACTS_URL}{approved['id']}/",
        {"original_value": "250000.00", "expected_version": active.data["row_version"]},
        format="json",
    )
    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["reason"] == "contract_requires_revision"


def test_draft_contract_patch_recomputes_value_and_retention(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    client = auth_client(manager, company)
    created = _create(client, project)

    response = client.patch(
        f"{CONTRACTS_URL}{created['id']}/",
        {
            "original_value": "200000.00",
            "retention_percent": "10.00",
            "expected_version": created["row_version"],
        },
        format="json",
    )
    assert response.status_code == 200, response.data
    assert response.data["current_value"] == "200000.00"
    assert response.data["retention"]["retention_amount"] == "20000.00"


def test_revision_updates_contract_value_and_commitment_atomically(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    director_client = auth_client(director, company)
    approved = _approved(auth_client(manager, company), director_client, project)

    response = director_client.post(
        f"{CONTRACTS_URL}{approved['id']}/revise/",
        {
            "expected_version": approved["row_version"],
            "reason": "Ҳаҷми иловагии бетон",
            "value_delta": "25000.00",
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    assert response.data["contract"]["current_value"] == "125000.00"
    # retention 5% аз маблағи НАВ.
    assert response.data["contract"]["retention"]["retention_amount"] == "6250.00"

    revision = ContractRevision.objects.get(contract_id=approved["id"])
    assert revision.sequence == 1
    assert revision.applied is True
    assert revision.value_delta == Decimal("25000.00")

    commitment = Commitment.objects.get(source_id=approved["id"])
    assert commitment.current_amount == Decimal("125000.00")
    # Манбаъ ҳамон сатр мемонад — ислоҳ, на сатри нав.
    assert Commitment.objects.filter(source_id=approved["id"]).count() == 1


def test_revision_accepts_negative_delta_but_not_below_zero(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    director_client = auth_client(director, company)
    approved = _approved(auth_client(manager, company), director_client, project)

    reduced = director_client.post(
        f"{CONTRACTS_URL}{approved['id']}/revise/",
        {
            "expected_version": approved["row_version"],
            "reason": "Камкунии ҳаҷм",
            "value_delta": "-40000.00",
        },
        format="json",
    )
    assert reduced.status_code == 201, reduced.data
    assert reduced.data["contract"]["current_value"] == "60000.00"

    too_much = director_client.post(
        f"{CONTRACTS_URL}{approved['id']}/revise/",
        {
            "expected_version": reduced.data["contract"]["row_version"],
            "reason": "Бекор кардани ҳама",
            "value_delta": "-60000.00",
        },
        format="json",
    )
    assert too_much.status_code == 422, too_much.data
    assert too_much.json()["error"]["code"] == "contract_value_invalid"


def test_revision_is_rejected_for_draft_contract(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    director = make_user()
    _member(company, director, role="director")
    project = _project(company)
    client = auth_client(director, company)
    created = _create(client, project)

    response = client.post(
        f"{CONTRACTS_URL}{created['id']}/revise/",
        {
            "expected_version": created["row_version"],
            "reason": "Пеш аз тасдиқ",
            "value_delta": "1000.00",
        },
        format="json",
    )
    assert response.status_code == 422, response.data
    assert response.json()["error"]["details"]["status"] == "draft"


def test_revision_registry_endpoint_is_read_and_create_only(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    director_client = auth_client(director, company)
    approved = _approved(auth_client(manager, company), director_client, project)

    created = director_client.post(
        REVISIONS_URL,
        {
            "contract": approved["id"],
            "expected_version": approved["row_version"],
            "reason": "Иловаи корҳо",
            "value_delta": "5000.00",
        },
        format="json",
    )
    assert created.status_code == 201, created.data

    listed = director_client.get(f"{REVISIONS_URL}?contract={approved['id']}")
    assert listed.status_code == 200
    # PATCH handler надорад ва ба калиди ``default``-и «ҳеҷ кас надорад»
    # меафтад — 403; сатри revision дар ҳама ҳол даст нахӯрда мемонад.
    patched = director_client.patch(
        f"{REVISIONS_URL}{created.data['id']}/", {"reason": "х"}, format="json"
    )
    assert patched.status_code == 403
    assert ContractRevision.objects.get(pk=created.data["id"]).reason == "Иловаи корҳо"


# =============================================================================
# Марҳилаҳо
# =============================================================================
def test_milestones_cannot_exceed_contract_value(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    client = auth_client(manager, company)
    contract = _create(client, project, original_value="10000.00")

    first = client.post(
        MILESTONES_URL,
        {
            "contract": contract["id"],
            "name": "Пешпардохт",
            "due_date": TODAY.isoformat(),
            "amount": "6000.00",
        },
        format="json",
    )
    assert first.status_code == 201, first.data

    over = client.post(
        MILESTONES_URL,
        {
            "contract": contract["id"],
            "name": "Пардохти дуюм",
            "due_date": TODAY.isoformat(),
            "amount": "5000.00",
        },
        format="json",
    )
    assert over.status_code == 422, over.data
    assert over.json()["error"]["code"] == "contract_limit_exceeded"


def test_milestone_status_only_moves_forward(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    client = auth_client(manager, company)
    contract = _create(client, project)
    milestone = client.post(
        MILESTONES_URL,
        {
            "contract": contract["id"],
            "name": "Марҳилаи 1",
            "due_date": TODAY.isoformat(),
            "amount": "1000.00",
        },
        format="json",
    ).data

    achieved = client.patch(
        f"{MILESTONES_URL}{milestone['id']}/",
        {"status": "achieved", "expected_version": milestone["row_version"]},
        format="json",
    )
    assert achieved.status_code == 200, achieved.data
    assert achieved.data["status"] == "achieved"

    backwards = client.patch(
        f"{MILESTONES_URL}{milestone['id']}/",
        {"status": "pending", "expected_version": achieved.data["row_version"]},
        format="json",
    )
    assert backwards.status_code == 409, backwards.data
    assert ContractMilestone.objects.get(pk=milestone["id"]).status == "achieved"


# =============================================================================
# Audit
# =============================================================================
def test_every_transition_and_revision_is_audited(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    director_client = auth_client(director, company)
    approved = _approved(auth_client(manager, company), director_client, project)
    director_client.post(
        f"{CONTRACTS_URL}{approved['id']}/revise/",
        {
            "expected_version": approved["row_version"],
            "reason": "Иловаи корҳо",
            "value_delta": "1000.00",
        },
        format="json",
    )

    actions = set(
        AuditEvent.objects.filter(company=company, entity_id=approved["id"]).values_list(
            "action", flat=True
        )
    )
    assert "finance_project_contract.created" in actions
    assert "finance_project_contract.status_changed" in actions
    assert "finance_project_contract.revised" in actions
    # Ledger-и ӯҳдадорӣ низ ҳар ҳаракати худро сабт мекунад.
    commitment_actions = set(
        AuditEvent.objects.filter(company=company, entity_type="finance_commitment").values_list(
            "action", flat=True
        )
    )
    assert commitment_actions == {"finance_commitment.created", "finance_commitment.adjusted"}


# =============================================================================
# Иҷозат, tenant ва version
# =============================================================================
def test_contract_permission_matrix(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    accountant, engineer, director = make_user(), make_user(), make_user()
    _member(company, accountant)
    _member(company, engineer, role="engineer")
    _member(company, director, role="director")
    project = _project(company)
    _assign_to_project(company, engineer, project)

    engineer_client = auth_client(engineer, company)
    denied = engineer_client.post(CONTRACTS_URL, _payload(project), format="json")
    assert denied.status_code == 403, denied.data

    accountant_client = auth_client(accountant, company)
    created = _create(accountant_client, project)
    assert engineer_client.get(f"{CONTRACTS_URL}{created['id']}/").status_code == 200

    submitted = _run(accountant_client, created["id"], "submit", created["row_version"])
    # Муҳосиб ҳуҷҷат месозад, вале ТАСДИҚ намекунад.
    approve_denied = _run(
        accountant_client, created["id"], "approve", submitted.data["row_version"]
    )
    assert approve_denied.status_code == 403, approve_denied.data

    approved = _run(
        auth_client(director, company), created["id"], "approve", submitted.data["row_version"]
    )
    assert approved.status_code == 200, approved.data

    # Revision низ ваколати тасдиқ мехоҳад — вагарна ҳадди сиёсат давр зада мешуд.
    revise_denied = accountant_client.post(
        f"{CONTRACTS_URL}{created['id']}/revise/",
        {
            "expected_version": approved.data["row_version"],
            "reason": "Иловаи корҳо",
            "value_delta": "1000.00",
        },
        format="json",
    )
    assert revise_denied.status_code == 403, revise_denied.data


def test_contract_is_isolated_between_tenants(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    other, _other_owner, _ = make_company(name="Дигар ҶДММ", slug="digar-2")
    manager, outsider = make_user(), make_user()
    _member(company, manager)
    _member(other, outsider)
    project = _project(company)
    created = _create(auth_client(manager, company), project)

    outsider_client = auth_client(outsider, other)
    assert outsider_client.get(f"{CONTRACTS_URL}{created['id']}/").status_code == 404
    assert outsider_client.get(CONTRACTS_URL).data["count"] == 0
    stolen = _run(outsider_client, created["id"], "submit", created["row_version"])
    assert stolen.status_code == 404, stolen.data


def test_contract_stale_version_is_conflict(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    project = _project(company)
    client = auth_client(manager, company)
    created = _create(client, project)

    first = client.patch(
        f"{CONTRACTS_URL}{created['id']}/",
        {"title": "Номи нав", "expected_version": created["row_version"]},
        format="json",
    )
    assert first.status_code == 200, first.data

    stale = client.patch(
        f"{CONTRACTS_URL}{created['id']}/",
        {"title": "Номи кӯҳна", "expected_version": created["row_version"]},
        format="json",
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


def test_contract_destroy_only_in_draft(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    manager_client = auth_client(manager, company)
    approved = _approved(manager_client, auth_client(director, company), project)

    denied = manager_client.delete(
        f"{CONTRACTS_URL}{approved['id']}/",
        {"expected_version": approved["row_version"]},
        format="json",
    )
    assert denied.status_code == 422, denied.data

    draft = _create(manager_client, project, contract_number="SUB-2026-02")
    removed = manager_client.delete(
        f"{CONTRACTS_URL}{draft['id']}/",
        {"expected_version": draft["row_version"]},
        format="json",
    )
    assert removed.status_code == 204
    assert ProjectContract.objects.filter(pk=draft["id"]).count() == 0


def test_contract_summary_reports_server_totals(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    manager, director = make_user(), make_user()
    _member(company, manager)
    _member(company, director, role="director")
    project = _project(company)
    code = _cost_code(company)
    manager_client = auth_client(manager, company)
    approved = _approved(
        manager_client,
        auth_client(director, company),
        project,
        lines=[{"cost_code": str(code.pk), "quantity": "2.000", "unit_rate": "1000.0000"}],
    )

    summary = manager_client.get(f"{CONTRACTS_URL}{approved['id']}/summary/")
    assert summary.status_code == 200, summary.data
    assert summary.data["lines_total"] == "2000.00"
    assert summary.data["commitment_open"] == "100000.00"
    assert summary.data["commitment_id"] == str(
        services_commitment.for_source(
            company, source_type=Commitment.SourceType.CONTRACT, source_id=approved["id"]
        ).pk
    )
