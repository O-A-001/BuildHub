"""Phase 8.9 — realtime ва огоҳиномаҳои workforce.

*** НАЗОРАТИ МУСБАТ ***

Пахш ва огоҳинома дар ``transaction.on_commit`` мераванд: тест аввал нишон
медиҳад, ки БЕ иҷрои callback-ҳо ҳеҷ чиз намеравад (навбат холист), сипас
бо ``django_capture_on_commit_callbacks(execute=True)`` ҳамон амал натиҷа
медиҳад — вагарна тести «огоҳинома омад» метавонист тавассути роҳи дигаре
(масалан даъвати синхронӣ дар транзаксия) ҳам сабз шавад.

*** PII ***

Payload-и оммавӣ ТАНҲО worker_number/display_name/id-ро дошта метавонад.
Тестҳо инро бо калидҳои воқеии PII (personal_phone, certificate_number,
reason) мустаҳкам мекунанд.
"""

from __future__ import annotations

import asyncio
import datetime as dt
from decimal import Decimal
from uuid import uuid4

import pytest
from asgiref.sync import async_to_sync
from channels.consumer import get_handler_name
from channels.layers import get_channel_layer
from django.utils import timezone

from apps.memberships.models import Membership
from apps.notifications.consumers import NotificationConsumer
from apps.notifications.models import Notification
from apps.permissions.services import assign_role, create_default_scope
from apps.workforce import events, notifications, services_time, services_worker
from apps.workforce.models_time import LeaveType, TimesheetStatus
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db]

#: Рӯйхати ДАСТИИ §80 — нусхаи мустақил; тасодуфан нест шудани рӯйдод аз
#: ``events.EVENTS`` бе ин муқоиса ҳеҷ гоҳ дида намешуд.
DOCUMENTED_EVENTS = (
    "workforce.worker.assigned",
    "workforce.worker.assignment_ended",
    "workforce.attendance.missing_checkout",
    "workforce.attendance.absence_detected",
    "workforce.timesheet.submitted",
    "workforce.timesheet.approval_required",
    "workforce.timesheet.rejected",
    "workforce.overtime.approval_required",
    "workforce.leave.submitted",
    "workforce.leave.approved",
    "workforce.leave.rejected",
    "workforce.certification.expiring",
    "workforce.certification.expired",
    "workforce.worker_document.expiring",
    "workforce.worker_document.expired",
    "workforce.site_access.blocked",
    "workforce.team.assignment_changed",
)

SECRET = "МАТНИ-ДОХИЛИИ-МАХФӢ"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"WR{_SEQ['n']:04d}"


def _member(company, user, role="hr_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _worker(company, **extra) -> WorkerProfile:
    data = {"first_name": "Фаррух", "last_name": "Раҳимов", **extra}
    worker = services_worker.create_worker(company, actor=None, **data)
    worker.status = WorkerProfile.Status.ACTIVE
    worker.save(update_fields=["status", "updated_at"])
    return worker


def _open_channel(company_id):
    layer = get_channel_layer()
    channel = async_to_sync(layer.new_channel)()
    async_to_sync(layer.group_add)(events.group_for(company_id), channel)
    return layer, channel


def _receive(layer, channel):
    async def _get():
        return await asyncio.wait_for(layer.receive(channel), timeout=2)

    return async_to_sync(_get)()


# =============================================================================
# Қарордоди транспорт
# =============================================================================
def test_documented_events_match_registry():
    assert frozenset(DOCUMENTED_EVENTS) == events.EVENTS


def test_consumer_handler_name_matches_envelope_type():
    assert get_handler_name({"type": events.EVENT_TYPE}) == events.CONSUMER_HANDLER
    assert hasattr(NotificationConsumer, events.CONSUMER_HANDLER)


def test_scrub_payload_whitelists_and_coerces():
    clean = events.scrub_payload(
        {
            "worker_id": uuid4(),
            "worker_number": "WRK-000001",
            "display_name": "Фаррух Раҳимов",
            "minutes": Decimal("90.5"),
            "date": dt.date(2026, 8, 3),
            # PII ва матни озод — бояд партофта шаванд:
            "personal_phone": "+992901234567",
            "personal_email": "x@y.tj",
            "certificate_number": "AB-123",
            "reason": SECRET,
            "notes": SECRET,
        }
    )
    assert clean["worker_number"] == "WRK-000001"
    assert clean["minutes"] == "90.5"  # Decimal -> сатр, на float
    assert clean["date"] == "2026-08-03"
    for key in ("personal_phone", "personal_email", "certificate_number", "reason", "notes"):
        assert key not in clean


def test_broadcast_delivers_scrubbed_payload_to_company_group(make_company):
    company, _owner, _ = make_company()
    layer, channel = _open_channel(company.id)
    events.broadcast_workforce(
        company.id,
        events.WORKER_ASSIGNED,
        {"worker_number": "WRK-000009", "reason": SECRET},
    )
    message = _receive(layer, channel)
    assert message["type"] == events.EVENT_TYPE
    assert message["payload"]["event"] == events.WORKER_ASSIGNED
    assert message["payload"]["worker_number"] == "WRK-000009"
    assert SECRET not in str(message)


def test_broadcast_never_raises_without_channel_layer(monkeypatch):
    monkeypatch.setattr("channels.layers.get_channel_layer", lambda: None)
    events.broadcast_workforce(uuid4(), events.WORKER_ASSIGNED, {"worker_number": "x"})


# =============================================================================
# Wiring: пешниҳоди varaqa — бо назорати мусбат
# =============================================================================
def _submit_ready_timesheet(company, membership, worker):
    timesheet = services_time.create_timesheet(
        company,
        membership=membership,
        worker=worker,
        period_start=dt.date(2026, 8, 1),
        period_end=dt.date(2026, 8, 15),
    )
    return timesheet


def test_timesheet_submit_defers_until_commit_then_notifies(
    make_company, make_user, auth_client, django_capture_on_commit_callbacks
):
    company, owner, _ = make_company()
    author = make_user()
    membership = _member(company, author, role="hr_manager")  # бе approve_timesheets
    worker = _worker(company)

    # --- назорати мусбат: БЕ иҷрои on_commit ҳеҷ огоҳинома нест -------------
    control = _submit_ready_timesheet(company, membership, worker)
    services_time.timesheet_transition(control, TimesheetStatus.SUBMITTED, membership=membership)
    assert Notification.objects.filter(company=company).count() == 0

    # --- ҳамон амал бо иҷрои callback-ҳо — огоҳинома меояд -------------------
    worker2 = _worker(company)
    timesheet = _submit_ready_timesheet(company, membership, worker2)
    layer, channel = _open_channel(company.id)
    with django_capture_on_commit_callbacks(execute=True):
        services_time.timesheet_transition(
            timesheet, TimesheetStatus.SUBMITTED, membership=membership
        )
    rows = Notification.objects.filter(company=company, type=events.TIMESHEET_APPROVAL_REQUIRED)
    # Тасдиқкунанда (owner — дорандаи approve_timesheets) огоҳинома мегирад.
    assert rows.filter(recipient=owner).exists()
    payload = rows.first().data
    assert payload["worker_number"] == worker2.worker_number
    for key in ("personal_phone", "personal_email", "reason", "notes"):
        assert key not in payload
    # Пахши submitted низ ба гурӯҳи ширкат рафт.
    message = _receive(layer, channel)
    assert message["payload"]["event"] in (
        events.TIMESHEET_SUBMITTED,
        events.TIMESHEET_APPROVAL_REQUIRED,
    )


def test_leave_approve_notifies_author(make_company, make_user, django_capture_on_commit_callbacks):
    company, _owner, _ = make_company()
    author = make_user()
    membership = _member(company, author, role="hr_manager")
    approver = make_user()
    approver_membership = _member(company, approver, role="hr_manager")
    worker = _worker(company)
    leave_type = LeaveType.objects.create(company=company, code=_tag(), name="Меҳнатӣ")
    today = timezone.localdate()
    leave = services_time.create_leave_request(
        company,
        membership=membership,
        worker=worker,
        leave_type=leave_type,
        start_date=today + dt.timedelta(days=30),
        end_date=today + dt.timedelta(days=32),
    )
    with django_capture_on_commit_callbacks(execute=True):
        services_time.leave_transition(leave, "submitted", membership=membership)
        services_time.approve_leave(leave, membership=approver_membership)
    approved = Notification.objects.filter(company=company, type=events.LEAVE_APPROVED)
    assert approved.filter(recipient=author).exists()
    payload = approved.first().data
    assert "reason" not in payload
    assert payload["worker_number"] == worker.worker_number


# =============================================================================
# Идемпотентӣ ва изолятсияи tenant
# =============================================================================
def test_notify_workforce_is_idempotent(make_company, make_user):
    company, _owner, _ = make_company()
    recipient = make_user()
    _member(company, recipient)
    for _ in range(2):
        notifications.notify_workforce(
            company=company,
            event=events.TIMESHEET_REJECTED,
            entity_id="ts-1",
            recipients=[recipient],
            marker="rejected",
            data={"worker_number": "WRK-000001"},
        )
    assert Notification.objects.filter(company=company, type=events.TIMESHEET_REJECTED).count() == 1


def test_resolve_users_gates_foreign_tenant(make_company, make_user):
    company_a, _owner_a, _ = make_company(slug=f"ra-{_tag()}".lower())
    company_b, _owner_b, _ = make_company(slug=f"rb-{_tag()}".lower())
    foreign = make_user()
    _member(company_b, foreign)  # узви ширкати ДИГАР
    assert notifications.resolve_users(company_a, [foreign.pk]) == []
    created = notifications.notify_workforce(
        company=company_a,
        event=events.LEAVE_SUBMITTED,
        entity_id="lv-1",
        recipients=notifications.resolve_users(company_a, [foreign.pk]),
        data={},
    )
    assert created == []
    assert Notification.objects.filter(recipient=foreign).count() == 0


def test_other_company_group_receives_nothing(make_company):
    company_a, _oa, _ = make_company(slug=f"ga-{_tag()}".lower())
    company_b, _ob, _ = make_company(slug=f"gb-{_tag()}".lower())
    layer, channel_b = _open_channel(company_b.id)
    events.broadcast_workforce(company_a.id, events.WORKER_ASSIGNED, {"worker_number": "secret"})

    async def _try_receive():
        try:
            return await asyncio.wait_for(layer.receive(channel_b), timeout=0.3)
        except TimeoutError:
            return None

    assert async_to_sync(_try_receive)() is None


# =============================================================================
# Payload-и доменҳо — БЕ PII
# =============================================================================
def test_worker_ref_exposes_only_identity_fields(make_company):
    company, _owner, _ = make_company()
    worker = _worker(company, personal_phone="+992901234567", personal_email="x@y.tj")
    ref = events.worker_ref(worker)
    assert set(ref) == {"worker_id", "worker_number", "display_name"}
    assert "+992901234567" not in str(ref)
