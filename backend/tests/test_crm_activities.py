"""Phase 3 — CRMActivity: матритсаи гузариш, ҷадвал, шахсият ва мӯҳлат.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:
кадом гузариш иҷозат дорад ва кадом не, чаро ``outcome`` барои хотима ҳатмист,
чаро ``status`` дар ``PATCH`` тағйир намеёбад, чаро фаъолияти шахсӣ барои
бегона умуман вуҷуд надорад ва чаро ``is_overdue`` дар база нигоҳ дошта
намешавад.

URL-ҳо аз URLconf-и ВОҚЕИИ лоиҳа гирифта мешаванд (``/api/v1/crm/...``) —
``pytest.mark.urls``-и хусусӣ истифода НАМЕШАВАД, вагарна васли
``apps/crm/urls.py`` санҷида намемонд.
"""

from __future__ import annotations

from datetime import timedelta
from urllib.parse import quote

import pytest
from django.utils import timezone

from apps.common import exceptions as err
from apps.crm import services_activities as services
from apps.crm.models import (
    ActivityType,
    CRMActivity,
    CRMActivityHistory,
    CRMContact,
    CRMHistorySource,
    Lead,
)
from apps.memberships.models import Membership
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope

pytestmark = pytest.mark.django_db

URL = "/api/v1/crm/activities/"

#: ``uq_crm_contact_company_phone`` такрорро манъ мекунад — ҳар контакт рақами худ.
_SEQ = {"phone": 0}

S = CRMActivity.Status

#: Ҳамаи ҷуфтҳои ИҶОЗАТДОДАШУДАи матритса — рӯйхат дастӣ навишта шудааст, то
#: тағйири тасодуфии ``activity_transitions()`` фавран дида шавад.
ALLOWED_PAIRS = [
    (S.PLANNED, S.IN_PROGRESS),
    (S.PLANNED, S.COMPLETED),
    (S.PLANNED, S.CANCELLED),
    (S.PLANNED, S.MISSED),
    (S.IN_PROGRESS, S.COMPLETED),
    (S.IN_PROGRESS, S.CANCELLED),
    (S.IN_PROGRESS, S.MISSED),
    (S.MISSED, S.PLANNED),
    (S.MISSED, S.COMPLETED),
    (S.MISSED, S.CANCELLED),
]

#: Ҷуфтҳои МАНЪШУДА (ҳамаи боқимондаи матритса).
BLOCKED_PAIRS = [
    (S.PLANNED, S.PLANNED),
    (S.IN_PROGRESS, S.PLANNED),
    (S.IN_PROGRESS, S.IN_PROGRESS),
    (S.MISSED, S.IN_PROGRESS),
    (S.MISSED, S.MISSED),
    (S.COMPLETED, S.PLANNED),
    (S.COMPLETED, S.IN_PROGRESS),
    (S.COMPLETED, S.CANCELLED),
    (S.COMPLETED, S.MISSED),
    (S.CANCELLED, S.PLANNED),
    (S.CANCELLED, S.IN_PROGRESS),
    (S.CANCELLED, S.COMPLETED),
    (S.CANCELLED, S.MISSED),
]


def _allow_all(_code: str) -> bool:
    """Иҷозати «ҳама чиз мумкин» барои даъвати мустақими service дар тестҳо."""
    return True


def _deny_all(_code: str) -> bool:
    """Корбари бе ягон иҷозат — барои санҷиши гейти ``reopen``."""
    return False


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _member_with_permissions(company, user, codes, *, role_code="custom"):
    """Узви дорои маҷмӯи ДАҚИҚи иҷозатҳо.

    Ҳеҷ нақши системавӣ маҳз ``crm_activity.view`` + ``view_private``-ро бе
    ҳуқуқи навиштан надорад, бинобар ин барои санҷиши дидани сатри шахсӣ нақши
    фармоишӣ лозим аст.
    """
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
    return membership


def _contact(company, **extra):
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name=extra.pop("display_name", "Тест Муштарӣ"),
        primary_phone=extra.pop("primary_phone", f"99294000{_SEQ['phone']:04d}"),
        **extra,
    )


def _activity_type(company, code=ActivityType.Code.CALL):
    activity_type, _created = ActivityType.objects.get_or_create(
        company=company, code=code, defaults={"name": str(code)}
    )
    return activity_type


def _activity(company, *, actor=None, contact=None, **extra):
    """Фаъолиятро тавассути ҳамон қабати service месозад (на bypass-и ORM)."""
    return services.create_activity(
        company=company,
        activity_type=extra.pop("activity_type", None) or _activity_type(company),
        contact=contact if contact is not None else _contact(company),
        actor=actor,
        **extra,
    )


def _to_status(activity, to_status, **extra):
    """Фаъолиятро ба ҳолати лозима мебарад (барои омодасозии тест)."""
    activity, _history = services.change_activity_status(
        activity=activity,
        to_status=to_status,
        expected_version=activity.row_version,
        **extra,
    )
    return activity


def _post(client, activity, action, body):
    return client.post(f"{URL}{activity.id}/{action}/", body, format="json")


def _error(response):
    return response.json()["error"]


def _slot(offset_hours: int = 1, *, length_hours: int = 1):
    start = timezone.now() + timedelta(hours=offset_hours)
    return start, start + timedelta(hours=length_hours)


# --- A) матритсаи гузариш (функсияи тоза) ------------------------------------
@pytest.mark.parametrize(("from_status", "to_status"), ALLOWED_PAIRS)
def test_matrix_allows_documented_transitions(from_status, to_status):
    """Ҳар гузариши ҲУҶҶАТНОКШУДА дар матритса ҳаст."""
    assert to_status in services.allowed_activity_targets(from_status)


@pytest.mark.parametrize(("from_status", "to_status"), BLOCKED_PAIRS)
def test_matrix_blocks_undocumented_transitions(from_status, to_status):
    """Ҳар гузариши ҒАЙРИҲУҶҶАТӢ дар матритса НЕСТ."""
    assert to_status not in services.allowed_activity_targets(from_status)


def test_terminal_statuses_have_no_outgoing_transitions():
    """``completed``/``cancelled`` терминалӣанд — танҳо ``reopen`` мебарорад."""
    for status in services.TERMINAL_STATUSES:
        assert services.allowed_activity_targets(status) == set()


def test_transition_requirements_are_declared():
    """``cancel`` сабаб, ``complete`` натиҷа талаб мекунад — дар як ҷо эълон."""
    assert services.activity_transition_requires_reason(S.CANCELLED) is True
    assert services.activity_transition_requires_outcome(S.COMPLETED) is True
    assert services.activity_transition_requires_reason(S.COMPLETED) is False
    assert services.activity_transition_requires_outcome(S.CANCELLED) is False


# --- B) сохтан ---------------------------------------------------------------
def test_create_starts_as_planned_and_writes_history(make_company, auth_client):
    """Фаъолият ҳамеша аз ``planned`` сар мешавад ва сатри аввали таърих дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    activity_type = _activity_type(company)
    start, end = _slot()
    resp = auth_client(owner, company).post(
        URL,
        {
            "activity_type": str(activity_type.id),
            "contact": str(contact.id),
            "subject": "Занги аввал",
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == S.PLANNED
    assert body["row_version"] == 1
    rows = CRMActivityHistory.objects.filter(activity_id=body["id"])
    assert rows.count() == 1
    assert rows.first().from_status == ""
    assert rows.first().to_status == S.PLANNED
    assert rows.first().version_after == 1


def test_create_without_any_link_is_rejected(make_company, auth_client):
    """Фаъолияти «беватан» намешавад — ҳадди ақал як пайванд."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).post(
        URL, {"activity_type": str(_activity_type(company).id), "subject": "х"}, format="json"
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "link_required"
    assert CRMActivity.objects.count() == 0


def test_create_rejects_end_before_start(make_company, auth_client):
    """``scheduled_end < scheduled_start`` — хатои ВОЗЕҲ, на 500-и constraint."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    start, _end = _slot()
    resp = auth_client(owner, company).post(
        URL,
        {
            "activity_type": str(_activity_type(company).id),
            "contact": str(contact.id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": (start - timedelta(minutes=30)).isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    payload = _error(resp)
    assert payload["code"] == "validation_error"
    assert payload["details"]["reason"] == "end_before_start"
    assert payload["details"]["field"] == "scheduled_end"


def test_create_rejects_cross_tenant_contact(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign_contact = _contact(company_b)
    resp = auth_client(owner_a, company_a).post(
        URL,
        {
            "activity_type": str(_activity_type(company_a).id),
            "contact": str(foreign_contact.id),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "cross_tenant_reference"
    assert CRMActivity.objects.count() == 0


def test_create_rejects_assignee_from_other_company(make_company, make_user, auth_client):
    """``assigned_to`` бояд узви ФАЪОЛИ ҳамон ширкат бошад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user("outsider@example.com")
    _member(company_b, outsider, "sales_agent")
    resp = auth_client(owner_a, company_a).post(
        URL,
        {
            "activity_type": str(_activity_type(company_a).id),
            "contact": str(_contact(company_a).id),
            "assigned_to": str(outsider.id),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    payload = _error(resp)
    assert payload["code"] == "cross_tenant_reference"
    assert payload["details"]["field"] == "assigned_to"
    assert CRMActivity.objects.count() == 0


def test_create_rejects_inactive_member_as_assignee(make_company, make_user):
    """Узви боздошташуда иҷрокунанда шуда наметавонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    suspended = make_user("suspended@example.com")
    _member(company, suspended, "sales_agent", status=Membership.Status.SUSPENDED)
    with pytest.raises(err.CrossTenantReference):
        _activity(company, assigned_to=suspended)


def test_create_ignores_status_in_payload(make_company, auth_client):
    """``status`` дар serializer-и навишт нест — payload онро тағйир намедиҳад."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).post(
        URL,
        {
            "activity_type": str(_activity_type(company).id),
            "contact": str(_contact(company).id),
            "status": S.COMPLETED,
            "outcome": "худам навиштам",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["status"] == S.PLANNED
    assert resp.json()["outcome"] == ""


def test_create_accepts_lead_link_without_contact(make_company, auth_client):
    """Пайванд метавонад танҳо lead бошад — контакт ҳатмӣ нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    lead = Lead.objects.create(
        company=company, contact=_contact(company), status=Lead.Status.NEW, currency="TJS"
    )
    resp = auth_client(owner, company).post(
        URL,
        {"activity_type": str(_activity_type(company).id), "lead": str(lead.id)},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["lead"] == str(lead.id)


def test_create_rejects_schedule_conflict(make_company, auth_client):
    """Ду вохӯрии ҳамзамони ҳамон иҷрокунанда — ``activity_schedule_conflict``."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    first = _activity(company, assigned_to=owner, scheduled_start=start, scheduled_end=end)
    resp = auth_client(owner, company).post(
        URL,
        {
            "activity_type": str(_activity_type(company).id),
            "contact": str(_contact(company).id),
            "assigned_to": str(owner.id),
            "scheduled_start": (start + timedelta(minutes=30)).isoformat(),
            "scheduled_end": (end + timedelta(minutes=30)).isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "activity_schedule_conflict"
    assert payload["details"]["activity_id"] == str(first.id)
    assert CRMActivity.objects.count() == 1


def test_touching_slots_are_not_a_conflict(make_company):
    """10:00–11:00 ва 11:00–12:00 бархӯрд НЕСТАНД — ҷадвали пайдарпай мумкин."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    _activity(company, assigned_to=owner, scheduled_start=start, scheduled_end=end)
    second = _activity(
        company, assigned_to=owner, scheduled_start=end, scheduled_end=end + timedelta(hours=1)
    )
    assert second.status == S.PLANNED
    assert CRMActivity.objects.count() == 2


def test_allow_overlap_accepts_schedule_conflict(make_company, auth_client):
    """``allow_overlap=True`` бархӯрдро бо ҷавобгарии иҷрокунанда мекушояд."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    _activity(company, assigned_to=owner, scheduled_start=start, scheduled_end=end)
    resp = auth_client(owner, company).post(
        URL,
        {
            "activity_type": str(_activity_type(company).id),
            "contact": str(_contact(company).id),
            "assigned_to": str(owner.id),
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
            "allow_overlap": True,
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert CRMActivity.objects.count() == 2


def test_cancelled_activity_does_not_block_the_slot(make_company):
    """Вохӯрии бекоршуда ҷои вақтро банд намекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    first = _activity(company, assigned_to=owner, scheduled_start=start, scheduled_end=end)
    services.cancel_activity(
        activity=first, expected_version=first.row_version, reason="муштарӣ гуфт"
    )
    second = _activity(company, assigned_to=owner, scheduled_start=start, scheduled_end=end)
    assert second.pk != first.pk


# --- C) навсозӣ --------------------------------------------------------------
def test_patch_does_not_change_status(make_company, auth_client):
    """*** ``PATCH`` ҳеҷ гоҳ ҳолатро тағйир намедиҳад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{activity.id}/",
        {
            "status": S.COMPLETED,
            "outcome": "ҳакер",
            "subject": "сарлавҳаи нав",
            "expected_version": activity.row_version,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    activity.refresh_from_db()
    assert activity.status == S.PLANNED
    assert activity.outcome == ""
    assert activity.subject == "сарлавҳаи нав"


def test_service_update_rejects_fields_outside_whitelist(make_company):
    """Рӯйхати САФЕД: майдони берун аз он ба хатои ошкоро меафтад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    with pytest.raises(err.ValidationError) as excinfo:
        services.update_activity(
            activity=activity, expected_version=activity.row_version, status=S.COMPLETED
        )
    assert excinfo.value.details["fields"] == ["status"]
    assert "subject" in excinfo.value.details["allowed"]


def test_patch_rejects_end_before_start(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot()
    activity = _activity(company, scheduled_start=start, scheduled_end=end)
    resp = auth_client(owner, company).patch(
        f"{URL}{activity.id}/",
        {
            "scheduled_end": (start - timedelta(hours=2)).isoformat(),
            "expected_version": activity.row_version,
        },
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "end_before_start"


def test_patch_of_completed_activity_is_rejected(make_company, auth_client):
    """Фаъолияти хотимаёфта далели таърих аст — таҳрир намешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    activity, _h = services.complete_activity(
        activity=activity, expected_version=activity.row_version, outcome="гап задем"
    )
    resp = auth_client(owner, company).patch(
        f"{URL}{activity.id}/",
        {"subject": "дигар", "expected_version": activity.row_version},
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "invalid_activity_transition"
    assert payload["details"]["remedy"] == "reopen"


def test_patch_can_reassign_and_notifies(make_company, make_user, auth_client):
    """Иваз кардани иҷрокунанда мумкин аст — узвияти фаъол санҷида мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    activity = _activity(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{activity.id}/",
        {"assigned_to": str(agent.id), "expected_version": activity.row_version},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["assigned_to"] == str(agent.id)
    from apps.notifications.models import Notification

    assert Notification.objects.filter(recipient=agent, type="crm.activity.assigned").exists()


# --- D) хотима ---------------------------------------------------------------
def test_complete_requires_outcome(make_company, auth_client):
    """*** Бе ``outcome`` хотима вуҷуд надорад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    resp = _post(
        auth_client(owner, company),
        activity,
        "complete",
        {"outcome": "   ", "expected_version": activity.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    activity.refresh_from_db()
    assert activity.status == S.PLANNED


def test_service_complete_requires_outcome(make_company):
    """Ҳамон талабот дар қабати service — job/import низ аз он намегузарад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    with pytest.raises(err.ValidationError) as excinfo:
        services.complete_activity(
            activity=activity, expected_version=activity.row_version, outcome=""
        )
    assert excinfo.value.details["field"] == "outcome"


def test_complete_records_outcome_and_history(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    resp = _post(
        auth_client(owner, company),
        activity,
        "complete",
        {
            "outcome": "муштарӣ розӣ шуд",
            "next_action": "шартнома",
            "expected_version": activity.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == S.COMPLETED
    assert body["outcome"] == "муштарӣ розӣ шуд"
    assert body["next_action"] == "шартнома"
    assert body["completed_at"] is not None
    row = CRMActivityHistory.objects.filter(activity=activity, to_status=S.COMPLETED).first()
    assert row is not None
    assert row.from_status == S.PLANNED
    assert row.source == CRMHistorySource.API


def test_complete_from_missed_is_allowed(make_company, auth_client):
    """``missed -> completed``: вохӯрӣ нашуд, вале бо занг ҳал шуд."""
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _to_status(_activity(company), S.MISSED)
    resp = _post(
        auth_client(owner, company),
        activity,
        "complete",
        {"outcome": "телефонӣ ҳал шуд", "expected_version": activity.row_version},
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.COMPLETED


def test_complete_twice_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    activity, _h = services.complete_activity(
        activity=activity, expected_version=activity.row_version, outcome="бори якум"
    )
    resp = _post(
        auth_client(owner, company),
        activity,
        "complete",
        {"outcome": "бори дуюм", "expected_version": activity.row_version},
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "invalid_activity_transition"
    assert payload["details"]["reason"] == "terminal_status"


# --- E) бекоркунӣ ------------------------------------------------------------
def test_cancel_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    resp = _post(
        auth_client(owner, company),
        activity,
        "cancel",
        {"reason": "   ", "expected_version": activity.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"
    activity.refresh_from_db()
    assert activity.status == S.PLANNED


def test_cancel_records_reason_and_timestamp(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    resp = _post(
        auth_client(owner, company),
        activity,
        "cancel",
        {"reason": "муштарӣ даст кашид", "expected_version": activity.row_version},
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == S.CANCELLED
    assert body["cancelled_at"] is not None
    row = CRMActivityHistory.objects.filter(activity=activity, to_status=S.CANCELLED).first()
    assert row.reason == "муштарӣ даст кашид"


def test_cancel_of_completed_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    activity, _h = services.complete_activity(
        activity=activity, expected_version=activity.row_version, outcome="иҷро шуд"
    )
    resp = _post(
        auth_client(owner, company),
        activity,
        "cancel",
        {"reason": "дер шуд", "expected_version": activity.row_version},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "invalid_activity_transition"


# --- F) азнавтаъинкунии вақт -------------------------------------------------
def test_reschedule_returns_missed_activity_to_planned(make_company, auth_client):
    """*** ``missed -> planned`` маҳз аз ``reschedule`` мегузарад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot(-3)
    activity = _activity(company, scheduled_start=start, scheduled_end=end)
    activity = _to_status(activity, S.MISSED)
    new_start, new_end = _slot(24)
    resp = _post(
        auth_client(owner, company),
        activity,
        "reschedule",
        {
            "scheduled_start": new_start.isoformat(),
            "scheduled_end": new_end.isoformat(),
            "reason": "муштарӣ хоҳиш кард",
            "expected_version": activity.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == S.PLANNED
    activity.refresh_from_db()
    assert activity.scheduled_start == new_start
    row = CRMActivityHistory.objects.filter(activity=activity, from_status=S.MISSED).first()
    assert row.to_status == S.PLANNED
    assert row.metadata["action"] == "reschedule"
    assert row.reason == "муштарӣ хоҳиш кард"


def test_reschedule_keeps_planned_status_and_clears_marks(make_company, auth_client):
    """Вақти нав маънои ёддиҳонии навро дорад — тамғаҳо пок мешаванд."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot(-3)
    activity = _activity(company, scheduled_start=start, scheduled_end=end)
    CRMActivity.objects.filter(pk=activity.pk).update(
        reminder_sent_at=timezone.now(), overdue_marked_at=timezone.now()
    )
    new_start, new_end = _slot(48)
    resp = _post(
        auth_client(owner, company),
        activity,
        "reschedule",
        {
            "scheduled_start": new_start.isoformat(),
            "scheduled_end": new_end.isoformat(),
            "expected_version": activity.row_version,
        },
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == S.PLANNED
    assert body["reminder_sent_at"] is None
    assert body["overdue_marked_at"] is None


def test_reschedule_rejects_end_before_start(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    start, _end = _slot(5)
    resp = _post(
        auth_client(owner, company),
        activity,
        "reschedule",
        {
            "scheduled_start": start.isoformat(),
            "scheduled_end": (start - timedelta(hours=1)).isoformat(),
            "expected_version": activity.row_version,
        },
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "end_before_start"


def test_reschedule_of_completed_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    activity, _h = services.complete_activity(
        activity=activity, expected_version=activity.row_version, outcome="иҷро шуд"
    )
    start, end = _slot(5)
    resp = _post(
        auth_client(owner, company),
        activity,
        "reschedule",
        {
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
            "expected_version": activity.row_version,
        },
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["required_action"] == "reopen"


def test_reschedule_detects_schedule_conflict(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    busy_start, busy_end = _slot(10)
    _activity(company, assigned_to=owner, scheduled_start=busy_start, scheduled_end=busy_end)
    activity = _activity(company, assigned_to=owner)
    resp = _post(
        auth_client(owner, company),
        activity,
        "reschedule",
        {
            "scheduled_start": busy_start.isoformat(),
            "scheduled_end": busy_end.isoformat(),
            "expected_version": activity.row_version,
        },
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "activity_schedule_conflict"


# --- G) аз нав кушодан -------------------------------------------------------
def test_reopen_requires_reason(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    activity, _h = services.cancel_activity(
        activity=activity, expected_version=activity.row_version, reason="бекор"
    )
    resp = _post(
        auth_client(owner, company),
        activity,
        "reopen",
        {"reason": "  ", "expected_version": activity.row_version},
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "validation_error"


def test_reopen_requires_dedicated_permission(make_company, make_user, auth_client):
    """Агент фаъолияти хотимаёфтаро эҳё карда наметавонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    activity = _activity(company)
    activity, _h = services.complete_activity(
        activity=activity, expected_version=activity.row_version, outcome="иҷро шуд"
    )
    resp = _post(
        auth_client(agent, company),
        activity,
        "reopen",
        {"reason": "хато буд", "expected_version": activity.row_version},
    )
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "crm_activity.reopen"


def test_service_reopen_checks_permission(make_company):
    """Гейт дар қабати service низ ҳаст — на танҳо дар view."""
    company, _owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    activity, _h = services.cancel_activity(
        activity=activity, expected_version=activity.row_version, reason="бекор"
    )
    with pytest.raises(err.PermissionDenied) as excinfo:
        services.reopen_activity(
            activity=activity,
            expected_version=activity.row_version,
            reason="хато буд",
            has_permission=_deny_all,
        )
    assert excinfo.value.details["required_permission"] == "crm_activity.reopen"


@pytest.mark.parametrize("terminal", [S.COMPLETED, S.CANCELLED])
def test_reopen_restores_planned_and_clears_outcome(make_company, auth_client, terminal):
    """*** ``reopen`` ягона роҳи баромадан аз ҳолати терминалӣ аст. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    if terminal == S.COMPLETED:
        activity, _h = services.complete_activity(
            activity=activity, expected_version=activity.row_version, outcome="иҷро шуд"
        )
    else:
        activity, _h = services.cancel_activity(
            activity=activity, expected_version=activity.row_version, reason="бекор"
        )
    resp = _post(
        auth_client(owner, company),
        activity,
        "reopen",
        {"reason": "хатои оператор", "expected_version": activity.row_version},
    )
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["status"] == S.PLANNED
    assert body["outcome"] == ""
    assert body["completed_at"] is None
    assert body["cancelled_at"] is None
    row = CRMActivityHistory.objects.filter(activity=activity, from_status=terminal).first()
    assert row.reason == "хатои оператор"


def test_reopen_of_open_activity_is_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    resp = _post(
        auth_client(owner, company),
        activity,
        "reopen",
        {"reason": "чаро не", "expected_version": activity.row_version},
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "not_terminal"


# --- H) optimistic locking ---------------------------------------------------
@pytest.mark.parametrize("action", ["complete", "cancel", "reschedule", "reopen"])
def test_stale_expected_version_conflicts(make_company, auth_client, action):
    """Ҳар action-и mutation version-и кӯҳнаро рад мекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    start, end = _slot(6)
    resp = _post(
        auth_client(owner, company),
        activity,
        action,
        {
            "reason": "сабаб",
            "outcome": "натиҷа",
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
            "expected_version": 99,
        },
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "stale_version"
    assert payload["details"]["current_version"] == activity.row_version


def test_patch_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    resp = auth_client(owner, company).patch(
        f"{URL}{activity.id}/", {"subject": "нав", "expected_version": 99}, format="json"
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "stale_version"


@pytest.mark.parametrize("action", ["complete", "cancel", "reschedule", "reopen"])
def test_expected_version_is_required(make_company, auth_client, action):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    start, end = _slot(6)
    resp = _post(
        auth_client(owner, company),
        activity,
        action,
        {
            "reason": "сабаб",
            "outcome": "натиҷа",
            "scheduled_start": start.isoformat(),
            "scheduled_end": end.isoformat(),
        },
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] in {"expected_version_required", "validation_error"}


# --- I) фаъолияти ШАХСӢ ------------------------------------------------------
def test_private_activity_is_hidden_from_others_in_list(make_company, make_user, auth_client):
    """*** Бегона сатри шахсиро дар рӯйхат УМУМАН намебинад. ***"""
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    stranger = make_user("stranger@example.com")
    _member(company, author, "sales_agent")
    _member(company, stranger, "accountant")  # танҳо ҳуқуқи дидан
    _activity(company, actor=author, is_private=True, subject="шахсӣ")
    _activity(company, actor=author, subject="оддӣ")

    body = auth_client(stranger, company).get(URL).json()
    assert body["count"] == 1
    assert body["results"][0]["subject"] == "оддӣ"


def test_private_activity_detail_is_404_for_others(make_company, make_user, auth_client):
    """Дар detail 404, на 403: худи мавҷудияти вохӯрии шахсӣ низ маълумот аст."""
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    stranger = make_user("stranger@example.com")
    _member(company, author, "sales_agent")
    _member(company, stranger, "accountant")
    activity = _activity(company, actor=author, is_private=True)

    client = auth_client(stranger, company)
    assert client.get(f"{URL}{activity.id}/").status_code == 404
    assert client.get(f"{URL}{activity.id}/history/").status_code == 404
    assert client.get(f"{URL}{activity.id}/allowed-actions/").status_code == 404


def test_private_activity_is_visible_to_author(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    _member(company, author, "sales_agent")
    activity = _activity(company, actor=author, is_private=True)
    client = auth_client(author, company)
    assert client.get(f"{URL}{activity.id}/").status_code == 200
    assert client.get(URL).json()["count"] == 1


def test_private_activity_is_visible_to_assignee(make_company, make_user, auth_client):
    """Иҷрокунанда бояд вазифаи худро бинад, ҳатто агар онро дигар кас сохта бошад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    assignee = make_user("assignee@example.com")
    _member(company, author, "sales_agent")
    _member(company, assignee, "sales_agent")
    activity = _activity(company, actor=author, assigned_to=assignee, is_private=True)
    assert auth_client(assignee, company).get(f"{URL}{activity.id}/").status_code == 200


def test_view_private_permission_reveals_private_activity(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    supervisor = make_user("supervisor@example.com")
    _member(company, author, "sales_agent")
    _member_with_permissions(
        company,
        supervisor,
        ["crm_activity.view", "crm_activity.view_private"],
        role_code="private_viewer",
    )
    activity = _activity(company, actor=author, is_private=True)
    client = auth_client(supervisor, company)
    assert client.get(f"{URL}{activity.id}/").status_code == 200
    assert client.get(URL).json()["count"] == 1


# --- J) мӯҳлат гузашт --------------------------------------------------------
def test_is_overdue_is_true_for_open_activity_in_the_past(make_company, auth_client):
    """``is_overdue`` ҳисоб мешавад — дар база чунин майдон НЕСТ."""
    company, owner, _ = make_company("Acme", slug="acme")
    start, end = _slot(-5)
    activity = _activity(company, scheduled_start=start, scheduled_end=end)
    body = auth_client(owner, company).get(f"{URL}{activity.id}/").json()
    assert body["is_overdue"] is True
    assert "is_overdue" not in [field.name for field in CRMActivity._meta.get_fields()]


def test_is_overdue_is_false_for_future_and_closed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    future_start, future_end = _slot(5)
    future = _activity(company, scheduled_start=future_start, scheduled_end=future_end)
    past_start, past_end = _slot(-5)
    closed = _activity(company, scheduled_start=past_start, scheduled_end=past_end)
    closed, _h = services.complete_activity(
        activity=closed, expected_version=closed.row_version, outcome="иҷро шуд"
    )
    no_schedule = _activity(company)

    client = auth_client(owner, company)
    assert client.get(f"{URL}{future.id}/").json()["is_overdue"] is False
    assert client.get(f"{URL}{closed.id}/").json()["is_overdue"] is False
    assert client.get(f"{URL}{no_schedule.id}/").json()["is_overdue"] is False


def test_overdue_filter_matches_the_computed_rule(make_company, auth_client):
    """Филтри SQL ва ҳисоби Python бояд ҲАМОН натиҷаро диҳанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    past_start, past_end = _slot(-5)
    overdue = _activity(company, scheduled_start=past_start, scheduled_end=past_end)
    future_start, future_end = _slot(5)
    _activity(company, scheduled_start=future_start, scheduled_end=future_end)
    _activity(company)  # бе ҷадвал — ҳеҷ гоҳ overdue нест

    client = auth_client(owner, company)
    body = client.get(f"{URL}?overdue=true").json()
    assert body["count"] == 1
    assert body["results"][0]["id"] == str(overdue.id)
    assert client.get(f"{URL}?overdue=false").json()["count"] == 2


# --- K) транспорт, иҷозат, филтр ва ҳудуди дархост ---------------------------
def test_delete_is_not_allowed(make_company, auth_client):
    """``DELETE`` вуҷуд надорад — танҳо ``cancel``."""
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    resp = auth_client(owner, company).delete(f"{URL}{activity.id}/")
    assert resp.status_code == 405
    assert CRMActivity.objects.filter(pk=activity.pk).exists()


def test_put_is_not_allowed(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    resp = auth_client(owner, company).put(
        f"{URL}{activity.id}/", {"subject": "х", "expected_version": 1}, format="json"
    )
    assert resp.status_code == 405


def test_list_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _activity(company_a)
    _activity(company_b)
    assert auth_client(owner_a, company_a).get(URL).json()["count"] == 1


def test_cross_tenant_activity_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _activity(company_b)
    client = auth_client(owner_a, company_a)
    assert client.get(f"{URL}{foreign.id}/").status_code == 404
    assert client.get(f"{URL}{foreign.id}/history/").status_code == 404
    resp = _post(client, foreign, "cancel", {"reason": "х", "expected_version": 1})
    assert resp.status_code == 404


def test_view_permission_cannot_create(make_company, make_user, auth_client):
    """``crm_activity.view`` барои сохтан кофӣ нест."""
    company, _owner, _ = make_company("Acme", slug="acme")
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")
    resp = auth_client(viewer, company).post(
        URL,
        {"activity_type": str(_activity_type(company).id), "contact": str(_contact(company).id)},
        format="json",
    )
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "crm_activity.create"


def test_sales_agent_can_create_and_complete(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    client = auth_client(agent, company)
    created = client.post(
        URL,
        {"activity_type": str(_activity_type(company).id), "contact": str(_contact(company).id)},
        format="json",
    )
    assert created.status_code == 201, created.json()
    resp = client.post(
        f"{URL}{created.json()['id']}/complete/",
        {"outcome": "занг задем", "expected_version": created.json()["row_version"]},
        format="json",
    )
    assert resp.status_code == 200, resp.json()


def test_allowed_actions_for_planned_activity(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    body = auth_client(owner, company).get(f"{URL}{activity.id}/allowed-actions/").json()
    assert set(body["actions"]) == {"view", "update", "complete", "cancel", "reschedule"}
    requires = {item["action"]: item["requires_reason"] for item in body["allowed_actions"]}
    assert requires["cancel"] is True
    assert requires["update"] is False
    assert body["row_version"] == activity.row_version
    assert body["is_overdue"] is False
    targets = {item["to_status"] for item in body["allowed_status_transitions"]}
    assert targets == {S.IN_PROGRESS, S.COMPLETED, S.CANCELLED, S.MISSED}


def test_allowed_actions_for_completed_activity(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    activity, _h = services.complete_activity(
        activity=activity, expected_version=activity.row_version, outcome="иҷро шуд"
    )
    body = auth_client(owner, company).get(f"{URL}{activity.id}/allowed-actions/").json()
    assert set(body["actions"]) == {"view", "reopen"}
    assert body["allowed_status_transitions"] == []


def test_allowed_actions_hide_reopen_without_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    activity = _activity(company)
    activity, _h = services.complete_activity(
        activity=activity, expected_version=activity.row_version, outcome="иҷро шуд"
    )
    body = auth_client(agent, company).get(f"{URL}{activity.id}/allowed-actions/").json()
    assert body["actions"] == ["view"]


def test_history_endpoint_returns_full_trail(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company)
    client = auth_client(owner, company)
    _post(
        client,
        activity,
        "cancel",
        {"reason": "муштарӣ гуфт", "expected_version": activity.row_version},
    )
    activity.refresh_from_db()
    _post(
        client,
        activity,
        "reopen",
        {"reason": "аз нав кушодем", "expected_version": activity.row_version},
    )
    rows = client.get(f"{URL}{activity.id}/history/").json()["results"]
    assert len(rows) == 3
    assert {row["to_status"] for row in rows} == {S.PLANNED, S.CANCELLED}
    reopened = next(row for row in rows if row["from_status"] == S.CANCELLED)
    assert reopened["reason"] == "аз нав кушодем"
    assert reopened["version_before"] == 2
    assert reopened["version_after"] == 3


def test_filter_by_type_status_assignee_and_privacy(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    call_type = _activity_type(company, ActivityType.Code.CALL)
    meeting_type = _activity_type(company, ActivityType.Code.MEETING)
    first = _activity(company, actor=owner, activity_type=call_type, assigned_to=agent)
    _activity(company, actor=owner, activity_type=meeting_type, is_private=True)
    services.cancel_activity(activity=first, expected_version=first.row_version, reason="бекор")

    client = auth_client(owner, company)
    assert client.get(f"{URL}?activity_type={call_type.id}").json()["count"] == 1
    assert client.get(f"{URL}?status={S.CANCELLED}").json()["count"] == 1
    assert client.get(f"{URL}?assigned_to={agent.id}").json()["count"] == 1
    assert client.get(f"{URL}?is_private=true").json()["count"] == 1
    assert client.get(f"{URL}?is_private=false").json()["count"] == 1


def test_scheduled_range_filter(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    soon_start, soon_end = _slot(2)
    _activity(company, scheduled_start=soon_start, scheduled_end=soon_end)
    later_start, later_end = _slot(72)
    _activity(company, scheduled_start=later_start, scheduled_end=later_end)
    # ``+00:00``-и isoformat дар query string ба фосила табдил меёбад — quote лозим.
    boundary = quote((timezone.now() + timedelta(hours=24)).isoformat())

    client = auth_client(owner, company)
    assert client.get(f"{URL}?scheduled_before={boundary}").json()["count"] == 1
    assert client.get(f"{URL}?scheduled_after={boundary}").json()["count"] == 1


def test_list_query_count_is_bounded(make_company, auth_client, django_assert_max_num_queries):
    """``select_related`` N+1-ро мебандад — саҳифа шумораи собит дархост дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    for index in range(6):
        _activity(company, actor=owner, contact=contact, subject=f"фаъолият {index}")
    client = auth_client(owner, company)
    # 13, на 12: дарвозаи entitlement (Phase 11 W5) як ``SELECT``-и СОБИТ ба
    # обуна илова мекунад. Он аз шумораи сатрҳо вобаста НЕСТ, бинобар ин
    # маънои тест — «N+1 нест» — бетағйир мемонад.
    with django_assert_max_num_queries(13):
        resp = client.get(URL)
    assert resp.status_code == 200, resp.json()
    body = resp.json()
    assert body["count"] == 6
    # Майдонҳои алоқаманд воқеан render мешаванд — вагарна тест N+1-ро намесанҷид.
    assert body["results"][0]["activity_type_code"]
    assert body["results"][0]["contact_name"]
