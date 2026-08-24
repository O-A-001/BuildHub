"""Phase 3 — Lead: матритсаи гузариш, таъин, конверсия ва таърих.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:
кадом гузариш иҷозат дорад, кадомаш не, кай сабаб ҳатмист, чаро `PATCH`-и оддӣ
ҳолатро тағйир дода наметавонад ва чаро конверсияи такрорӣ deal-и дуюм намесозад.

URL-ҳо тавассути ``pytest.mark.urls`` васл мешаванд: router-и CRM дар
``apps/crm/urls_leads.py`` зиндагӣ мекунад ва ба URLconf-и умумӣ аз ҷониби
модули васлкунӣ ҳамроҳ мешавад — тестҳо набояд ба тартиби он васл вобаста бошанд.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.crm.models import CRMContact, Lead, LeadStatusHistory, Opportunity
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope

pytestmark = pytest.mark.django_db

URL = "/api/v1/crm/leads/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


#: Ҳисобкунаки телефон: ``uq_crm_contact_company_phone`` такрори телефонро дар
#: доираи ширкат манъ мекунад, бинобар ин ҳар контакти тест рақами худро мегирад.
_PHONE_SEQ = {"n": 0}


def _contact(company, **extra):
    _PHONE_SEQ["n"] += 1
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name="Тест Муштарӣ",
        primary_phone=extra.pop("primary_phone", f"99290000{_PHONE_SEQ['n']:04d}"),
        **extra,
    )


def _lead(company, *, status=Lead.Status.NEW, contact=None, **extra):
    defaults = {
        "title": "Хонаи 2-хона",
        "currency": "TJS",
        "estimated_budget_min": Decimal("100000.00"),
        "estimated_budget_max": Decimal("200000.00"),
    }
    defaults.update(extra)
    return Lead.objects.create(
        company=company,
        contact=contact or _contact(company),
        status=status,
        **defaults,
    )


def _post(client, lead, action, body):
    return client.post(f"{URL}{lead.id}/{action}/", body, format="json")


def _error(response):
    return response.json()["error"]


# --- сохтан ва таърихи ибтидоӣ ----------------------------------------------
def test_create_lead_writes_initial_history(make_company, auth_client):
    """Сатри аввали таърих ҳатмист — вагарна ҷадвал аз миёна сар мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(
        URL,
        {"contact": str(contact.id), "title": "Lead-и нав", "currency": "TJS"},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["status"] == Lead.Status.NEW
    rows = LeadStatusHistory.objects.filter(lead_id=resp.json()["id"])
    assert rows.count() == 1
    assert rows.first().to_status == Lead.Status.NEW


def test_create_without_title_uses_contact_display_name(make_company, auth_client):
    """РЕГРЕСС: ваъдаи формаи UI (`crm.leads.help.title`) — сарлавҳаи холӣ
    аз номи муштарӣ сохта мешавад; пештар lead «Бе сарлавҳа» мемонд."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(URL, {"contact": str(contact.id), "currency": "TJS"}, format="json")
    assert resp.status_code == 201, resp.json()
    assert resp.json()["title"] == contact.display_name
    # сарлавҳаи ошкоро дахлнопазир мемонад
    resp2 = client.post(
        URL,
        {"contact": str(contact.id), "title": "Сарлавҳаи худам", "currency": "TJS"},
        format="json",
    )
    assert resp2.status_code == 201, resp2.json()
    assert resp2.json()["title"] == "Сарлавҳаи худам"


def test_create_rejects_reversed_budget_range(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(
        URL,
        {
            "contact": str(contact.id),
            "estimated_budget_min": "500000.00",
            "estimated_budget_max": "100000.00",
        },
        format="json",
    )
    assert resp.status_code == 400
    assert _error(resp)["code"] == "validation_error"


# --- матритсаи гузариш: иҷозатдодашуда ---------------------------------------
@pytest.mark.parametrize(
    "from_status,to_status",
    [
        (Lead.Status.NEW, Lead.Status.ASSIGNED),
        (Lead.Status.NEW, Lead.Status.CONTACTED),
        (Lead.Status.NEW, Lead.Status.UNQUALIFIED),
        (Lead.Status.NEW, Lead.Status.LOST),
        (Lead.Status.ASSIGNED, Lead.Status.CONTACTED),
        (Lead.Status.ASSIGNED, Lead.Status.UNQUALIFIED),
        (Lead.Status.ASSIGNED, Lead.Status.LOST),
        (Lead.Status.CONTACTED, Lead.Status.QUALIFIED),
        (Lead.Status.CONTACTED, Lead.Status.UNQUALIFIED),
        (Lead.Status.CONTACTED, Lead.Status.LOST),
        (Lead.Status.QUALIFIED, Lead.Status.LOST),
        (Lead.Status.UNQUALIFIED, Lead.Status.CONTACTED),
        (Lead.Status.UNQUALIFIED, Lead.Status.LOST),
    ],
)
def test_allowed_lead_transitions(make_company, auth_client, from_status, to_status):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=from_status)
    client = auth_client(owner, company)
    resp = _post(
        client,
        lead,
        "change-status",
        {"to_status": to_status, "reason": "сабаб", "expected_version": lead.row_version},
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == to_status
    lead.refresh_from_db()
    assert lead.row_version == 2


# --- матритсаи гузариш: манъшуда ---------------------------------------------
@pytest.mark.parametrize(
    "from_status,to_status",
    [
        (Lead.Status.NEW, Lead.Status.QUALIFIED),
        (Lead.Status.ASSIGNED, Lead.Status.QUALIFIED),
        (Lead.Status.ASSIGNED, Lead.Status.NEW),
        (Lead.Status.CONTACTED, Lead.Status.ASSIGNED),
        (Lead.Status.CONTACTED, Lead.Status.NEW),
        (Lead.Status.QUALIFIED, Lead.Status.CONTACTED),
        (Lead.Status.QUALIFIED, Lead.Status.UNQUALIFIED),
        (Lead.Status.UNQUALIFIED, Lead.Status.QUALIFIED),
        (Lead.Status.LOST, Lead.Status.CONTACTED),
        (Lead.Status.LOST, Lead.Status.QUALIFIED),
        (Lead.Status.ARCHIVED, Lead.Status.CONTACTED),
    ],
)
def test_forbidden_lead_transitions(make_company, auth_client, from_status, to_status):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=from_status)
    client = auth_client(owner, company)
    resp = _post(
        client,
        lead,
        "change-status",
        {"to_status": to_status, "reason": "сабаб", "expected_version": lead.row_version},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "invalid_lead_transition"
    lead.refresh_from_db()
    assert lead.status == from_status


def test_transition_from_converted_is_rejected(make_company, auth_client):
    """Lead-и табдилёфта терминалист ва коди худро дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.CONVERTED)
    client = auth_client(owner, company)
    resp = _post(
        client,
        lead,
        "change-status",
        {"to_status": Lead.Status.LOST, "reason": "х", "expected_version": lead.row_version},
    )
    assert resp.status_code == 409
    assert _error(resp)["code"] == "lead_already_converted"


def test_change_status_to_converted_demands_convert_action(make_company, auth_client):
    """`converted` танҳо аз амали `convert` мегузарад — вагарна deal намебуд."""
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.QUALIFIED)
    client = auth_client(owner, company)
    resp = _post(
        client,
        lead,
        "change-status",
        {"to_status": Lead.Status.CONVERTED, "expected_version": lead.row_version},
    )
    assert resp.status_code == 409, resp.json()
    details = _error(resp)["details"]
    assert _error(resp)["code"] == "invalid_lead_transition"
    assert details["required_action"] == "convert"
    assert Opportunity.objects.filter(lead=lead).count() == 0


# --- сабаби ҳатмӣ ------------------------------------------------------------
@pytest.mark.parametrize("to_status", [Lead.Status.UNQUALIFIED, Lead.Status.LOST])
def test_reason_is_required_for_negative_outcomes(make_company, auth_client, to_status):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.CONTACTED)
    client = auth_client(owner, company)
    resp = _post(
        client,
        lead,
        "change-status",
        {"to_status": to_status, "reason": "   ", "expected_version": lead.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    assert _error(resp)["details"]["field"] == "reason"
    lead.refresh_from_db()
    assert lead.status == Lead.Status.CONTACTED


# --- optimistic locking ------------------------------------------------------
def test_stale_expected_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.NEW)
    client = auth_client(owner, company)
    resp = _post(
        client, lead, "change-status", {"to_status": Lead.Status.CONTACTED, "expected_version": 99}
    )
    assert resp.status_code == 409
    payload = _error(resp)
    assert payload["code"] == "stale_version"
    assert payload["details"]["current_version"] == lead.row_version
    lead.refresh_from_db()
    assert lead.status == Lead.Status.NEW


def test_expected_version_is_required(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    client = auth_client(owner, company)
    resp = _post(client, lead, "change-status", {"to_status": Lead.Status.CONTACTED})
    assert resp.status_code == 400
    assert _error(resp)["code"] in {"expected_version_required", "validation_error"}


def test_patch_cannot_change_status(make_company, auth_client):
    """`status` дар serializer-и навишт УМУМАН нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.NEW)
    client = auth_client(owner, company)
    resp = client.patch(
        f"{URL}{lead.id}/",
        {"status": Lead.Status.QUALIFIED, "title": "Нав", "expected_version": lead.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == Lead.Status.NEW
    lead.refresh_from_db()
    assert lead.status == Lead.Status.NEW
    assert lead.title == "Нав"


# --- таърих ------------------------------------------------------------------
def test_history_records_versions_and_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.CONTACTED)
    client = auth_client(owner, company)
    _post(
        client,
        lead,
        "change-status",
        {"to_status": Lead.Status.LOST, "reason": "буҷа намерасад", "expected_version": 1},
    )
    rows = client.get(f"{URL}{lead.id}/history/").json()["results"]
    assert rows[0]["from_status"] == Lead.Status.CONTACTED
    assert rows[0]["to_status"] == Lead.Status.LOST
    assert rows[0]["reason"] == "буҷа намерасад"
    assert rows[0]["version_before"] == 1
    assert rows[0]["version_after"] == 2


# --- иҷозатҳо ----------------------------------------------------------------
def test_change_status_requires_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")  # танҳо ҳуқуқи дидан
    client = auth_client(viewer, company)
    resp = _post(
        client,
        lead,
        "change-status",
        {"to_status": Lead.Status.CONTACTED, "expected_version": lead.row_version},
    )
    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "crm_lead.change_status"


def test_assign_requires_permission(make_company, make_user, auth_client):
    """Агент lead-ро таъин карда наметавонад — ин ҳуқуқи идоракунанда аст."""
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    client = auth_client(agent, company)
    resp = _post(
        client,
        lead,
        "assign",
        {"assigned_to": str(agent.id), "expected_version": lead.row_version},
    )
    assert resp.status_code == 403


# --- таъин -------------------------------------------------------------------
def test_assign_sets_assignee_and_advances_new_lead(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.NEW)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    client = auth_client(owner, company)
    resp = _post(
        client,
        lead,
        "assign",
        {"assigned_to": str(agent.id), "reason": "навбат", "expected_version": lead.row_version},
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["assigned_to"] == str(agent.id)
    assert body["status"] == Lead.Status.ASSIGNED


def test_assign_keeps_status_when_not_new(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.CONTACTED)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    client = auth_client(owner, company)
    resp = _post(
        client, lead, "assign", {"assigned_to": str(agent.id), "expected_version": lead.row_version}
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == Lead.Status.CONTACTED


def test_assign_cross_tenant_user_is_rejected(make_company, auth_client):
    """Корбари ширкати дигар масъул шуда наметавонад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    _company_b, owner_b, _ = make_company("Beta", slug="beta")
    lead = _lead(company_a)
    client = auth_client(owner_a, company_a)
    resp = _post(
        client,
        lead,
        "assign",
        {"assigned_to": str(owner_b.id), "expected_version": lead.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "cross_tenant_reference"
    lead.refresh_from_db()
    assert lead.assigned_to_id is None


def test_assign_inactive_member_is_rejected(make_company, make_user, auth_client):
    """Узви муваққатан боздошташуда низ масъул шуда наметавонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    suspended = make_user("suspended@example.com")
    _member(company, suspended, "sales_agent", status=Membership.Status.SUSPENDED)
    client = auth_client(owner, company)
    resp = _post(
        client,
        lead,
        "assign",
        {"assigned_to": str(suspended.id), "expected_version": lead.row_version},
    )
    assert resp.status_code == 400
    assert _error(resp)["code"] == "cross_tenant_reference"


# --- конверсия ---------------------------------------------------------------
def test_convert_creates_opportunity(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.QUALIFIED)
    client = auth_client(owner, company)
    resp = _post(
        client,
        lead,
        "convert",
        {
            "estimated_value": "150000.00",
            "probability_percent": 40,
            "expected_version": lead.row_version,
        },
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["created"] is True
    assert body["lead"]["status"] == Lead.Status.CONVERTED
    assert body["lead"]["converted_at"] is not None
    # 150000 * 40 / 100 = 60000.00 — пул ҳамеша Decimal.
    assert Decimal(body["opportunity"]["weighted_value"]) == Decimal("60000.00")
    assert Opportunity.objects.filter(lead=lead).count() == 1


def test_convert_is_idempotent(make_company, auth_client):
    """Дархости такрорӣ ҳамон deal-ро медиҳад ва дуюмашро НАМЕСОЗАД."""
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.QUALIFIED)
    client = auth_client(owner, company)
    first = _post(client, lead, "convert", {"expected_version": lead.row_version})
    assert first.status_code == 201, first.json()
    lead.refresh_from_db()
    second = _post(client, lead, "convert", {"expected_version": lead.row_version})
    assert second.status_code == 200, second.json()
    assert second.json()["created"] is False
    assert second.json()["opportunity"]["id"] == first.json()["opportunity"]["id"]
    assert Opportunity.objects.filter(lead=lead).count() == 1


def test_convert_only_from_qualified(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.CONTACTED)
    client = auth_client(owner, company)
    resp = _post(client, lead, "convert", {"expected_version": lead.row_version})
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "invalid_lead_transition"
    assert Opportunity.objects.filter(lead=lead).count() == 0


def test_convert_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.QUALIFIED)
    client = auth_client(owner, company)
    resp = _post(client, lead, "convert", {})
    assert resp.status_code == 400
    assert Opportunity.objects.filter(lead=lead).count() == 0


# --- reopen ------------------------------------------------------------------
def test_reopen_requires_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.LOST)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")  # crm_lead.reopen надорад
    client = auth_client(agent, company)
    resp = _post(client, lead, "reopen", {"reason": "мизоҷ баргашт", "expected_version": 1})
    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "crm_lead.reopen"


def test_reopen_moves_lost_lead_back_to_contacted(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.LOST, lost_comment="буҷа")
    manager = make_user("manager@example.com")
    _member(company, manager, "sales_manager")
    client = auth_client(manager, company)
    resp = _post(client, lead, "reopen", {"reason": "мизоҷ баргашт", "expected_version": 1})
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == Lead.Status.CONTACTED
    lead.refresh_from_db()
    assert lead.lost_at is None
    assert lead.lost_comment == ""


def test_reopen_requires_reason(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.LOST)
    manager = make_user("manager@example.com")
    _member(company, manager, "sales_manager")
    client = auth_client(manager, company)
    resp = _post(client, lead, "reopen", {"reason": "", "expected_version": 1})
    assert resp.status_code == 400
    lead.refresh_from_db()
    assert lead.status == Lead.Status.LOST


def test_reopen_only_from_lost(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.CONTACTED)
    manager = make_user("manager@example.com")
    _member(company, manager, "sales_manager")
    client = auth_client(manager, company)
    resp = _post(client, lead, "reopen", {"reason": "чаро не", "expected_version": 1})
    assert resp.status_code == 409
    assert _error(resp)["code"] == "invalid_lead_transition"


# --- allowed-actions ---------------------------------------------------------
def test_allowed_actions_reflects_status_and_permissions(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.CONTACTED)
    client = auth_client(owner, company)
    body = client.get(f"{URL}{lead.id}/allowed-actions/").json()
    targets = {item["to_status"] for item in body["allowed_status_transitions"]}
    assert targets == {Lead.Status.QUALIFIED, Lead.Status.UNQUALIFIED, Lead.Status.LOST}
    assert {"view", "update", "assign"} <= set(body["actions"])
    requires = {i["to_status"]: i["requires_reason"] for i in body["allowed_status_transitions"]}
    assert requires[Lead.Status.LOST] is True
    assert requires[Lead.Status.QUALIFIED] is False


def test_allowed_actions_offers_reopen_only_with_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, status=Lead.Status.LOST)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    manager = make_user("manager@example.com")
    _member(company, manager, "sales_manager")

    agent_body = auth_client(agent, company).get(f"{URL}{lead.id}/allowed-actions/").json()
    manager_body = auth_client(manager, company).get(f"{URL}{lead.id}/allowed-actions/").json()
    assert "reopen" not in agent_body["actions"]
    assert "reopen" in manager_body["actions"]


# --- изолятсияи tenant -------------------------------------------------------
def test_cross_tenant_lead_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    b_lead = _lead(company_b)
    client = auth_client(owner_a, company_a)
    assert client.get(f"{URL}{b_lead.id}/").status_code == 404
    assert client.get(f"{URL}{b_lead.id}/history/").status_code == 404
    resp = _post(
        client,
        b_lead,
        "change-status",
        {"to_status": Lead.Status.CONTACTED, "expected_version": b_lead.row_version},
    )
    assert resp.status_code == 404


def test_list_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _lead(company_a, title="аз они мо")
    _lead(company_b, title="аз они дигар")
    body = auth_client(owner_a, company_a).get(URL).json()
    assert body["count"] == 1
    assert body["results"][0]["title"] == "аз они мо"


# --- филтрҳо -----------------------------------------------------------------
def test_filter_by_status_and_budget(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _lead(company, status=Lead.Status.NEW)
    _lead(
        company,
        status=Lead.Status.CONTACTED,
        estimated_budget_min=Decimal("300000.00"),
        estimated_budget_max=Decimal("400000.00"),
    )
    client = auth_client(owner, company)
    assert client.get(f"{URL}?status=contacted").json()["count"] == 1
    # Доираи дархост бо доираи lead мепайвандад (250к..350к <-> 300к..400к).
    assert client.get(f"{URL}?budget_min=250000&budget_max=350000").json()["count"] == 1
