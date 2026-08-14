"""Phase 13 W1-A — делегатсияи ҳуқуқи тасдиқ.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад:

1. чор дарвозаи эътибор (худ, узвияти ғайрифаъол, санаҳо, давомнокӣ);
2. давр (A→B + B→A) → ``approval_delegation_cycle``;
3. занҷир A→B→C ҳуқуқи A-ро ба C НАМЕДИҲАД — қарори ОШКОРИ тарҳ;
4. **делегат ҳуҷҷати делегатор-муаллифро тасдиқ карда НАМЕТАВОНАД** — тести
   муҳимтарин: бе он делегатсия роҳи гардиши дарвозаи худ-тасдиқ мешуд;
5. делегат аз иҷозати ВОҚЕИИ делегатор зиёд намешавад;
6. танҳо тирезаи ФАЪОЛ кор мекунад (гузашта/оянда — не);
7. делегатсия барои каси дигар ``approval.delegate_for_others`` талаб мекунад;
8. аудит ҲАР ДУ корбарро дорад ва ``ApprovalDecision.snapshot`` «аз номи кӣ»-ро
   сабт мекунад;
9. узвияти ширкати бегона → 404.

URL-ҳо аз URLconf-и ВОҚЕИИ лоиҳа гирифта мешаванд.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.common.api.errors import ErrorCode
from apps.documents.models_approval import ApprovalDelegation
from apps.documents.services_delegation import active_delegations_for
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import create_default_scope
from apps.procurement.models_foundation import (
    ApprovalDecision,
    ApprovalDocumentType,
    ApprovalPolicy,
    ApprovalStep,
)
from apps.procurement.models_requests import PurchaseRequest

pytestmark = pytest.mark.django_db

DELEGATIONS_URL = "/api/v1/documents/delegations/"

#: Маҷмӯи иҷозати «тасдиқкунандаи харид» — ҳамон коде, ки ``views_requests``
#: талаб мекунад.
BUYER_APPROVER = (
    "procurement.view",
    "procurement.approve",
    "approval.inbox_view",
    "approval.delegate_manage",
)


# =============================================================================
# ёридиҳандаҳо
# =============================================================================
def member(company, user, codes, *, role_code=None):
    """Узви дорои маҷмӯи ДАҚИҚи иҷозатҳо — ҳамон намунаи ``test_documents_registry``."""
    role_code = role_code or f"role-{user.pk.hex[:8]}"
    role = Role.objects.create(
        company=company, code=role_code, name=role_code, is_system=False, is_custom=True
    )
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


def window(*, start_hours=-1, end_days=7):
    now = timezone.now()
    return now + dt.timedelta(hours=start_hours), now + dt.timedelta(days=end_days)


def delegate(company, delegator, delegatee, *, kinds=None, starts=None, ends=None):
    """Делегатсия мустақим аз сервис — бе сарҳади HTTP."""
    from apps.documents.services_delegation import create_delegation

    default_start, default_end = window()
    return create_delegation(
        company=company,
        delegator_id=delegator.pk,
        delegate_id=delegatee.pk,
        starts_at=starts or default_start,
        ends_at=ends or default_end,
        document_types=list(kinds or []),
        reason="рухсатӣ",
        actor=delegator.user,
        actor_membership=delegator,
    )


def purchase_request(company, *, author=None, amount="5000.00"):
    from apps.projects.models import Project

    project = Project.objects.filter(company=company).first() or Project.objects.create(
        company=company, name="Лоиҳа", code=f"P{PurchaseRequest.objects.count() + 1}"
    )
    return PurchaseRequest.objects.create(
        company=company,
        number=f"PR-{PurchaseRequest.objects.count() + 1:05d}",
        project=project,
        required_date=timezone.localdate() + dt.timedelta(days=10),
        status=PurchaseRequest.Status.SUBMITTED,
        total_estimated=Decimal(amount),
        created_by=author,
    )


def policy_for(company, membership):
    """Сиёсат бо ЯК қадами ШАХСӢ — супориш маҳз ба ``membership`` меафтад."""
    policy = ApprovalPolicy.objects.create(
        company=company,
        document_type=ApprovalDocumentType.PURCHASE_REQUEST,
        min_amount=Decimal("0"),
        is_active=True,
    )
    ApprovalStep.objects.create(
        company=company, policy=policy, sequence=1, approver_user=membership.user
    )
    return policy


def approve_as(document, membership, *, reason=""):
    from apps.procurement import services_requests

    return services_requests.approve_request(document, membership=membership, reason=reason)


@pytest.fixture
def team(make_company, make_user):
    """Ширкат бо се тасдиқкунандаи ҳуқуқбаробар: A (делегатор), B ва C."""
    company, _owner, _ = make_company("Acme", slug=f"acme-deleg-{timezone.now().timestamp()}")
    users = [make_user() for _ in range(3)]
    a, b, c = (member(company, user, BUYER_APPROVER) for user in users)
    return {"company": company, "a": a, "b": b, "c": c}


# =============================================================================
# 1. Чор дарвозаи эътибор
# =============================================================================
def test_self_delegation_is_rejected(team):
    with pytest.raises(err.ApprovalDelegationInvalid) as excinfo:
        delegate(team["company"], team["a"], team["a"])
    assert excinfo.value.details["reason"] == "self"


def test_inactive_membership_cannot_take_part(team):
    team["b"].status = Membership.Status.SUSPENDED
    team["b"].save(update_fields=["status"])

    with pytest.raises(err.ApprovalDelegationInvalid) as excinfo:
        delegate(team["company"], team["a"], team["b"])
    assert excinfo.value.details["reason"] == "inactive"
    assert excinfo.value.details["field"] == "delegate"


def test_window_must_move_forward(team):
    now = timezone.now()
    with pytest.raises(err.ApprovalDelegationInvalid) as excinfo:
        delegate(team["company"], team["a"], team["b"], starts=now, ends=now)
    assert excinfo.value.details["reason"] == "dates"


def test_window_longer_than_the_limit_is_rejected(team, settings):
    settings.APPROVAL_DELEGATION_MAX_DAYS = 30
    now = timezone.now()
    with pytest.raises(err.ApprovalDelegationInvalid) as excinfo:
        delegate(
            team["company"],
            team["a"],
            team["b"],
            starts=now,
            ends=now + dt.timedelta(days=31),
        )
    assert excinfo.value.details["reason"] == "duration"
    assert excinfo.value.details["max_days"] == 30


def test_unknown_document_type_is_rejected(team):
    with pytest.raises(err.ApprovalDelegationInvalid) as excinfo:
        delegate(team["company"], team["a"], team["b"], kinds=["no_such_kind"])
    assert excinfo.value.details["reason"] == "scope"
    assert excinfo.value.details["unknown"] == ["no_such_kind"]


@pytest.mark.parametrize("kind", ["construction_document", "customer_contract"])
def test_non_delegatable_document_type_is_rejected(team, kind):
    """Навъи ШИНОС, вале делегатсиянопазир (W3-A).

    Ин ду навъ дар САБАД ҳастанд, вале делегатсия танҳо дар муҳаррики МАРКАЗӢ
    ҳал мешавад (ниг. docstring-и ``services_inbox``). То ин мавҷ чунин доира
    бе ҳеҷ хато ба база меафтод ва делегатсия ХОМӮШОНА ҳеҷ супоришро
    намекӯчонид — корбар инро танҳо пас аз он мефаҳмид, ки ҳуҷҷат дар навбат
    мехобид ва ҳеҷ кас имзо намекард.
    """
    with pytest.raises(err.ApprovalDelegationInvalid) as excinfo:
        delegate(team["company"], team["a"], team["b"], kinds=[kind])
    assert excinfo.value.details["reason"] == "not_delegatable"
    assert excinfo.value.details["not_delegatable"] == [kind]
    assert "purchase_request" in excinfo.value.details["delegatable"]
    assert excinfo.value.http_status == 422


# =============================================================================
# 2. Давр
# =============================================================================
def test_two_step_cycle_is_rejected(team):
    delegate(team["company"], team["a"], team["b"])

    with pytest.raises(err.ApprovalDelegationCycle) as excinfo:
        delegate(team["company"], team["b"], team["a"])
    assert str(team["a"].pk) in excinfo.value.details["chain"]
    assert excinfo.value.http_status == 422


def test_deep_cycle_is_rejected(team):
    """A→B, B→C, сипас C→A — ҳалқаи сеқадама низ баста мешавад."""
    delegate(team["company"], team["a"], team["b"])
    delegate(team["company"], team["b"], team["c"])

    with pytest.raises(err.ApprovalDelegationCycle):
        delegate(team["company"], team["c"], team["a"])


def test_cycle_check_ignores_non_overlapping_windows(team):
    """Тирезаи ҷудо ҳалқа НЕСТ — «даври» тахайюлӣ набояд корро банд кунад."""
    now = timezone.now()
    delegate(
        team["company"],
        team["a"],
        team["b"],
        starts=now - dt.timedelta(days=20),
        ends=now - dt.timedelta(days=10),
    )
    row = delegate(
        team["company"],
        team["b"],
        team["a"],
        starts=now,
        ends=now + dt.timedelta(days=5),
    )
    assert row.pk is not None


# =============================================================================
# 3. Занҷир ҲАЛ НАМЕШАВАД — қарори ошкори тарҳ
# =============================================================================
def test_chain_does_not_grant_transitive_rights(team):
    """A→B ва B→C: C ҳуқуқи A-ро НАМЕГИРАД.

    Сохтани занҷир манъ НЕСТ (ҳар делегатсия қарори мустақили соҳиби худ аст),
    вале ҳал НАМЕШАВАД — ниг. сабаби пурра дар docstring-и
    ``apps/documents/services_delegation.py``.
    """
    company = team["company"]
    delegate(company, team["a"], team["b"])
    delegate(company, team["b"], team["c"])

    # B супориши A-ро мебинад, C — не.
    assert [row.delegator_id for row in active_delegations_for(team["b"])] == [team["a"].pk]
    assert [row.delegator_id for row in active_delegations_for(team["c"])] == [team["b"].pk]

    document = purchase_request(company)
    policy_for(company, team["a"])

    approve_as(document, team["b"])  # B метавонад — делегатсияи мустақим
    document.refresh_from_db()
    assert document.status == PurchaseRequest.Status.APPROVED

    other = purchase_request(company)
    with pytest.raises(err.BusinessRuleViolation) as excinfo:
        approve_as(other, team["c"])
    assert excinfo.value.details["reason"] == "approval_step_mismatch"


# =============================================================================
# 4. ТЕСТИ МУҲИМТАРИН — худ-тасдиқ аз роҳи делегатсия
# =============================================================================
def test_delegate_cannot_approve_a_document_authored_by_the_delegator(team):
    """Муаллиф ҳуқуқи худро «супорида» имзои худро гирифта НАМЕТАВОНАД.

    Бе ин дарвоза делегатсия роҳи ГАРДИШИ манъи худ-тасдиқ мешуд: ҳар муаллиф
    метавонист як делегатсияи якрӯза бисозад ва ҳуҷҷати худро аз номи худаш
    тасдиқ кунонад.
    """
    company = team["company"]
    document = purchase_request(company, author=team["a"].user)
    policy_for(company, team["a"])
    delegate(company, team["a"], team["b"])

    with pytest.raises(err.ApprovalSelfDecision) as excinfo:
        approve_as(document, team["b"])

    assert excinfo.value.http_status == 403
    assert excinfo.value.code == ErrorCode.APPROVAL_SELF_DECISION
    assert excinfo.value.details["reason"] == "delegator_is_author"
    document.refresh_from_db()
    assert document.status == PurchaseRequest.Status.SUBMITTED
    assert ApprovalDecision.objects.filter(document_id=document.pk).count() == 0


def test_direct_self_approval_is_still_blocked(team):
    """Рафтори пешина нашикастааст: муаллиф худаш ҳам имзо карда наметавонад."""
    company = team["company"]
    document = purchase_request(company, author=team["a"].user)
    policy_for(company, team["a"])

    with pytest.raises(err.BusinessRuleViolation) as excinfo:
        approve_as(document, team["a"])
    assert excinfo.value.details["reason"] == "self_approval_forbidden"


# =============================================================================
# 5. Делегат аз делегатор пурқувваттар намешавад
# =============================================================================
def test_delegate_is_never_stronger_than_the_delegator(team, make_user):
    """Делегатори бе ``procurement.approve`` ҳеҷ чиз намедиҳад."""
    company = team["company"]
    weak = member(company, make_user(), ["procurement.view"])
    document = purchase_request(company)
    policy_for(company, weak)
    delegate(company, weak, team["b"])

    with pytest.raises(err.BusinessRuleViolation) as excinfo:
        approve_as(document, team["b"])
    assert excinfo.value.details["reason"] == "approval_step_mismatch"


def test_delegated_item_disappears_when_the_delegator_loses_the_permission(team, make_user):
    """Ҳамон қоида дар СAБАД: банди делегатӣ бе иҷозати делегатор намеояд."""
    from apps.procurement.services_approvals import pending_approvals_for

    company = team["company"]
    weak = member(company, make_user(), ["procurement.view"])
    purchase_request(company)
    policy_for(company, weak)
    delegate(company, weak, team["b"])

    assert pending_approvals_for(team["b"]) == []


# =============================================================================
# 6. Танҳо тирезаи ФАЪОЛ
# =============================================================================
@pytest.mark.parametrize(
    ("start_days", "end_days"),
    [(-20, -10), (10, 20)],
    ids=["гузашта", "оянда"],
)
def test_only_the_live_window_grants_rights(team, start_days, end_days):
    company = team["company"]
    now = timezone.now()
    delegate(
        company,
        team["a"],
        team["b"],
        starts=now + dt.timedelta(days=start_days),
        ends=now + dt.timedelta(days=end_days),
    )
    assert active_delegations_for(team["b"]) == []

    document = purchase_request(company)
    policy_for(company, team["a"])
    with pytest.raises(err.BusinessRuleViolation):
        approve_as(document, team["b"])


def test_revoked_delegation_stops_working_immediately(team):
    from apps.documents.services_delegation import revoke_delegation

    company = team["company"]
    row = delegate(company, team["a"], team["b"])
    revoke_delegation(row, actor=team["a"].user, actor_membership=team["a"])

    assert active_delegations_for(team["b"]) == []
    # Сатр НЕСТ НАМЕШАВАД — далели аудит мемонад.
    assert ApprovalDelegation.objects.filter(pk=row.pk, is_active=False).exists()


def test_scoped_delegation_only_covers_the_declared_kinds(team):
    from apps.procurement.services_approvals import pending_approvals_for

    company = team["company"]
    purchase_request(company)
    policy_for(company, team["a"])
    delegate(company, team["a"], team["b"], kinds=["vendor_invoice"])

    assert pending_approvals_for(team["b"]) == []


# =============================================================================
# 7. ``approval.delegate_for_others``
# =============================================================================
def test_creating_a_delegation_for_somebody_else_needs_the_extra_permission(
    team, auth_client, make_user
):
    company = team["company"]
    manager = member(company, make_user(), ["approval.delegate_manage"])
    start, end = window()

    response = auth_client(manager.user, company).post(
        DELEGATIONS_URL,
        {
            "delegator": str(team["a"].pk),
            "delegate": str(team["b"].pk),
            "starts_at": start.isoformat(),
            "ends_at": end.isoformat(),
        },
        format="json",
    )

    assert response.status_code == 403
    assert response.data["error"]["details"]["required_permission"] == (
        "approval.delegate_for_others"
    )


def test_delegating_for_yourself_needs_only_delegate_manage(team, auth_client, make_user):
    company = team["company"]
    manager = member(company, make_user(), ["approval.delegate_manage"])
    start, end = window()

    response = auth_client(manager.user, company).post(
        DELEGATIONS_URL,
        {
            "delegate": str(team["b"].pk),
            "starts_at": start.isoformat(),
            "ends_at": end.isoformat(),
            "document_types": ["purchase_request"],
        },
        format="json",
    )

    assert response.status_code == 201
    assert response.data["delegator"]["membership_id"] == str(manager.pk)
    assert response.data["is_live"] is True


def test_delegate_for_others_unlocks_the_write(team, auth_client, make_user):
    company = team["company"]
    admin = member(
        company,
        make_user(),
        ["approval.delegate_manage", "approval.delegate_for_others"],
    )
    start, end = window()

    response = auth_client(admin.user, company).post(
        DELEGATIONS_URL,
        {
            "delegator": str(team["a"].pk),
            "delegate": str(team["b"].pk),
            "starts_at": start.isoformat(),
            "ends_at": end.isoformat(),
        },
        format="json",
    )

    assert response.status_code == 201
    assert response.data["delegator"]["membership_id"] == str(team["a"].pk)


def test_list_hides_other_peoples_delegations(team, auth_client, make_user):
    """Бе ``delegate_for_others`` корбар танҳо сатрҳои ХУДРО мебинад.

    Рӯйхати делегатсияҳои тамоми ширкат маънои «кӣ кай ба рухсатӣ меравад»-ро
    дорад — ин маълумоти кадрист, на маълумоти ҷараёни тасдиқ.
    """
    company = team["company"]
    delegate(company, team["a"], team["b"])
    outsider = member(company, make_user(), ["approval.delegate_manage"])

    mine = auth_client(team["b"].user, company).get(DELEGATIONS_URL)
    theirs = auth_client(outsider.user, company).get(DELEGATIONS_URL)

    assert mine.data["count"] == 1
    assert theirs.data["count"] == 0


# =============================================================================
# 8. Аудит ва ``ApprovalDecision``
# =============================================================================
def test_delegated_decision_records_both_users(team):
    company = team["company"]
    document = purchase_request(company)
    policy_for(company, team["a"])
    delegate(company, team["a"], team["b"])

    approve_as(document, team["b"], reason="аз номи роҳбар")

    row = ApprovalDecision.objects.get(document_id=document.pk)
    assert row.approver_id == team["b"].user_id
    assert row.snapshot["on_behalf_of"]["membership_id"] == str(team["a"].pk)
    assert row.snapshot["on_behalf_of"]["user_id"] == str(team["a"].user_id)
    assert row.snapshot["decided_by"]["membership_id"] == str(team["b"].pk)

    event = AuditEvent.objects.filter(action="procurement.approval.decided").latest("created_at")
    assert event.actor_id == team["b"].user_id
    assert event.metadata["on_behalf_of"]["user_id"] == str(team["a"].user_id)
    assert event.metadata["decided_by"]["user_id"] == str(team["b"].user_id)


def test_delegation_write_is_audited_with_both_sides(team):
    delegate(team["company"], team["a"], team["b"])

    event = AuditEvent.objects.filter(action="documents.approval_delegation.created").latest(
        "created_at"
    )
    assert event.metadata["delegator"]["membership_id"] == str(team["a"].pk)
    assert event.metadata["delegate"]["membership_id"] == str(team["b"].pk)
    assert event.entity_type == "approval_delegation"


def test_revoke_is_audited(team):
    from apps.documents.services_delegation import revoke_delegation

    row = delegate(team["company"], team["a"], team["b"])
    revoke_delegation(row, reason="баргашт", actor=team["a"].user, actor_membership=team["a"])

    assert AuditEvent.objects.filter(action="documents.approval_delegation.revoked").exists()


def test_delegation_events_are_published_from_real_code(team, monkeypatch):
    """``approval.delegation_created``/``revoked`` аз коди ВОҚЕӢ мераванд.

    Ин ҷо маҳз НУҚТАИ ВАСЛ санҷида мешавад, на муҳаррики webhook (он тести
    ``test_integrations_event_wiring`` -и худро дорад). Бинобар ин
    ``publish_domain_event_after_commit`` иваз карда мешавад — бе endpoint,
    бе DNS ва бе шабака.
    """
    from apps.documents import events as documents_events
    from apps.documents.services_delegation import revoke_delegation
    from apps.integrations import hooks

    published: list[tuple[str, dict]] = []
    monkeypatch.setattr(
        hooks,
        "publish_domain_event_after_commit",
        lambda company, code, payload=None, **kwargs: published.append((code, payload or {})),
    )

    row = delegate(team["company"], team["a"], team["b"])
    revoke_delegation(row, actor=team["a"].user, actor_membership=team["a"])

    codes = [code for code, _payload in published]
    assert codes == [documents_events.DELEGATION_CREATED, documents_events.DELEGATION_REVOKED]
    assert published[0][1]["scope"] == "all"
    assert published[1][1]["status"] == "revoked"


def test_delegated_decision_event_is_published(team, monkeypatch):
    """``approval.delegated_decision`` танҳо ҳангоми қарори делегатӣ меравад."""
    from apps.documents import events as documents_events
    from apps.integrations import hooks

    published: list[str] = []
    monkeypatch.setattr(
        hooks,
        "publish_domain_event_after_commit",
        lambda company, code, payload=None, **kwargs: published.append(code),
    )

    company = team["company"]
    document = purchase_request(company)
    policy_for(company, team["a"])
    delegate(company, team["a"], team["b"])
    approve_as(document, team["b"])

    assert documents_events.DELEGATED_DECISION in published


# =============================================================================
# 9. Изолятсияи tenant
# =============================================================================
def test_cross_tenant_membership_is_not_found(team, make_company, make_user, auth_client):
    company = team["company"]
    other_company, _owner, _ = make_company("Beta", slug="beta-deleg")
    stranger = member(other_company, make_user(), ["approval.delegate_manage"])
    admin = member(
        company, make_user(), ["approval.delegate_manage", "approval.delegate_for_others"]
    )
    start, end = window()

    response = auth_client(admin.user, company).post(
        DELEGATIONS_URL,
        {
            "delegate": str(stranger.pk),
            "starts_at": start.isoformat(),
            "ends_at": end.isoformat(),
        },
        format="json",
    )

    assert response.status_code == 404


def test_cross_tenant_delegation_row_is_not_found(team, make_company, make_user, auth_client):
    company = team["company"]
    other_company, _owner, _ = make_company("Gamma", slug="gamma-deleg")
    a = member(other_company, make_user(), ["approval.delegate_manage"])
    b = member(other_company, make_user(), ["approval.delegate_manage"])
    foreign = delegate(other_company, a, b)
    admin = member(
        company, make_user(), ["approval.delegate_manage", "approval.delegate_for_others"]
    )

    response = auth_client(admin.user, company).get(f"{DELEGATIONS_URL}{foreign.pk}/")

    assert response.status_code == 404


# =============================================================================
# 10. Таҳрир ва бекоркунӣ аз сарҳад
# =============================================================================
def test_patch_requires_expected_version(team, auth_client):
    company = team["company"]
    row = delegate(company, team["a"], team["b"])
    _start, end = window(end_days=3)

    response = auth_client(team["a"].user, company).patch(
        f"{DELEGATIONS_URL}{row.pk}/",
        {"ends_at": end.isoformat()},
        format="json",
    )
    assert response.status_code == 400

    ok = auth_client(team["a"].user, company).patch(
        f"{DELEGATIONS_URL}{row.pk}/",
        {"ends_at": end.isoformat(), "expected_version": row.row_version},
        format="json",
    )
    assert ok.status_code == 200
    assert ok.data["row_version"] == row.row_version + 1


def test_delete_revokes_instead_of_erasing(team, auth_client):
    company = team["company"]
    row = delegate(company, team["a"], team["b"])

    response = auth_client(team["a"].user, company).delete(f"{DELEGATIONS_URL}{row.pk}/")

    assert response.status_code == 204
    row.refresh_from_db()
    assert row.is_active is False
    assert row.revoked_at is not None


def test_revoke_endpoint_is_idempotent(team, auth_client):
    company = team["company"]
    row = delegate(company, team["a"], team["b"])
    client = auth_client(team["a"].user, company)

    first = client.post(f"{DELEGATIONS_URL}{row.pk}/revoke/", {"reason": "баргашт"}, format="json")
    second = client.post(f"{DELEGATIONS_URL}{row.pk}/revoke/", {"reason": "баргашт"}, format="json")

    assert first.status_code == 200
    assert second.status_code == 200
    assert second.data["is_active"] is False
