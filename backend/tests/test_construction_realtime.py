"""Phase 5 — realtime-и сохтмон (WebSocket) ва огоҳиномаҳо.

*** ЧАРО ИН ФАЙЛ CONSUMER-И ХУДРО ЗЕРСИНФ МЕКУНАД ***

``apps/notifications/consumers.py`` ба ин бахш тааллуқ надорад ва тағйир дода
намешавад. Вале Channels номи методи consumer-ро аз навъи паём ҳосил мекунад
(``"construction.event"`` -> ``construction_event``) ва методи набуда боиси
``ValueError: No handler for message type`` мешавад — яъне пайвастагӣ канда
мешавад. Барои он ки санҷиши e2e маҳз ҳамон стеки ВОҚЕИРО (middleware-и JWT,
дарвозаи узвият, гурӯҳи tenant) санҷад ва дар айни замон файли бегонаро таҳрир
накунад, ин ҷо ЗЕРСИНФИ хурд бо ҳамон се сатри handler сохта мешавад.

Ҳамин ки оркестратор ҳамон методро ба consumer-и воқеӣ илова кунад, зерсинф
рафтори онро иваз намекунад (метод меросӣ мешавад) ва тестҳо бе тағйир сабз
мемонанд. ``test_consumer_handler_name_matches_envelope_type`` дар айни замон
номи МАҲЗ ҳамон методро мустаҳкам мекунад, то қарордод ҷудо нашавад.

*** ЧАРО РӮЙХАТИ РӮЙДОДҲО ДАСТӢ НАВИШТА ШУДААСТ ***

Агар тест ҳамон ``events.EVENTS``-ро месанҷид, тасодуфан нест кардани як рӯйдод
ҳеҷ гоҳ дида намешуд. Рӯйхати дастӣ (§19) ягона нусхаи мустақил аст.
"""

from __future__ import annotations

import asyncio
import json
from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from asgiref.sync import async_to_sync, sync_to_async
from channels.consumer import get_handler_name
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.utils import timezone

from apps.authentication.channels_auth import JWTAuthMiddleware
from apps.construction import (
    events,
    notifications,
    services_daily,
    services_defect,
    services_document,
    services_inspection,
    services_progress,
    services_schedule,
    services_task,
)
from apps.construction.models import (
    ConstructionLocation,
    ConstructionRoleAssignment,
    WorkBreakdownNode,
)
from apps.construction.models_daily import DailyReportShift, DailyReportStatus, DailySiteReport
from apps.construction.models_defect import ConstructionDefect, DefectSeverity
from apps.construction.models_document import ConstructionDocument, ConstructionDocumentRevision
from apps.construction.models_inspection import Inspection, InspectionStatus, InspectionType
from apps.construction.models_progress import ProgressUpdate
from apps.construction.models_schedule import ConstructionMilestone
from apps.construction.models_task import (
    ConstructionTask,
    ConstructionTaskAssignee,
    TaskFollower,
)
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.notifications.consumers import NotificationConsumer
from apps.notifications.models import Notification
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

# =============================================================================
# Рӯйхати ДАСТИИ §19 — манбаи мустақили муқоиса
# =============================================================================
DOCUMENTED_EVENTS = (
    "construction.task.created",
    "construction.task.assigned",
    "construction.task.updated",
    "construction.task.blocked",
    "construction.task.completed",
    "construction.task.verified",
    "construction.daily_report.submitted",
    "construction.daily_report.approved",
    "construction.daily_report.rejected",
    "construction.progress.updated",
    "construction.progress.approved",
    "construction.inspection.scheduled",
    "construction.inspection.failed",
    "construction.inspection.passed",
    "construction.defect.created",
    "construction.defect.assigned",
    "construction.defect.resolved",
    "construction.defect.verified",
    "construction.defect.reopened",
    "construction.document.review_requested",
    "construction.document.approved",
    "construction.document.issued",
    "construction.milestone.at_risk",
    "construction.milestone.achieved",
    "construction.milestone.missed",
)

#: Матни дохилӣ, ки ҲЕҶ ГОҲ набояд аз модул берун барояд.
SECRET = "МАТНИ-ДОХИЛИИ-МАХФӢ"


# =============================================================================
# Consumer-и тестӣ — ниг. docstring-и модул
# =============================================================================
class _ConstructionAwareConsumer(NotificationConsumer):
    async def construction_event(self, event):
        await self.send_json({"type": "construction", "data": event["payload"]})


WS_APP = JWTAuthMiddleware(_ConstructionAwareConsumer.as_asgi())


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"T{_SEQ['n']:04d}"


def _member(company, user, *, status=Membership.Status.ACTIVE) -> Membership:
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, "employee")
    create_default_scope(membership, "company")
    return membership


def _project(company) -> Project:
    tag = _tag()
    return Project.objects.create(company=company, name=tag, code=tag)


def _task(company, project, **extra) -> ConstructionTask:
    extra.setdefault("title", "Бетонрезии таҳкурсӣ")
    return ConstructionTask.objects.create(company=company, project=project, **extra)


def _subscribe(company_id, channel: str = "test.construction"):
    layer = get_channel_layer()
    async_to_sync(layer.group_add)(events.group_for(company_id), channel)
    return layer, channel


def _receive(layer, channel):
    async def _recv():
        return await asyncio.wait_for(layer.receive(channel), timeout=2)

    return async_to_sync(_recv)()


def _token_for(user, company) -> str:
    """Эътимодномаи handshake — ws-ticket, на JWT (ниг. ``channels_auth``)."""
    from apps.notifications.ws_tickets import issue_ticket

    ticket, _ = issue_ticket(str(user.id), str(company.id))
    return ticket


def _connect(token: str | None) -> WebsocketCommunicator:
    path = "/ws/notifications/" + (f"?ticket={token}" if token else "")
    return WebsocketCommunicator(WS_APP, path)


def _serialized(notification: Notification) -> str:
    """Ҳамаи матни ба гиранда мерафтаро дар як сатр ҷамъ мекунад."""
    return json.dumps(
        {
            "title": notification.title,
            "body": notification.body,
            "type": notification.type,
            "data": notification.data,
        },
        ensure_ascii=False,
    )


# =============================================================================
# 1. Луғати рӯйдодҳо
# =============================================================================
def test_event_catalogue_matches_the_documented_list():
    assert frozenset(DOCUMENTED_EVENTS) == events.EVENTS
    assert len(DOCUMENTED_EVENTS) == len(set(DOCUMENTED_EVENTS))


def test_every_event_is_namespaced_under_construction():
    """Дар як гурӯҳи ширкат рӯйдодҳои ``inventory.*`` низ мераванд."""
    assert all(name.startswith("construction.") for name in events.EVENTS)


def test_domain_sets_partition_the_catalogue():
    """Ҳар рӯйдод ба ЯК домен тааллуқ дорад — вагарна дарвозаи домен маъно надошт."""
    groups = (
        events.TASK_EVENTS,
        events.DAILY_REPORT_EVENTS,
        events.PROGRESS_EVENTS,
        events.INSPECTION_EVENTS,
        events.DEFECT_EVENTS,
        events.DOCUMENT_EVENTS,
        events.MILESTONE_EVENTS,
    )
    assert sum(len(group) for group in groups) == len(events.EVENTS)
    assert frozenset().union(*groups) == events.EVENTS


def test_every_event_has_a_notification_label():
    assert set(notifications.EVENT_LABELS) == set(events.EVENTS)


# =============================================================================
# 2. Қарордоди транспорт
# =============================================================================
def test_consumer_handler_name_matches_envelope_type():
    """Навъи лифофа -> номи методи consumer.

    Маҳз ҳамин ҷуфт қарордод байни ``events.py`` ва
    ``apps/notifications/consumers.py`` аст: агар навъ иваз шаваду метод не,
    ҳар пахш пайвастагиро мекушт.
    """
    assert get_handler_name({"type": events.EVENT_TYPE}) == events.CONSUMER_HANDLER
    assert events.CONSUMER_HANDLER == "construction_event"


def test_group_name_matches_the_consumer_group():
    company_id = uuid4()
    assert events.group_for(company_id) == f"company.{company_id}"


@pytest.mark.django_db
def test_broadcast_delivers_to_company_group(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    layer, channel = _subscribe(company.id)

    events.broadcast_construction(company.id, events.TASK_CREATED, {"task_id": "t-1"})

    message = _receive(layer, channel)
    assert message["type"] == events.EVENT_TYPE
    assert message["payload"]["event"] == events.TASK_CREATED
    assert message["payload"]["task_id"] == "t-1"


@pytest.mark.django_db
def test_payload_cannot_overwrite_the_event_name(make_company):
    """Payload-и дорои калиди ``event`` номи рӯйдодро иваз карда наметавонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    layer, channel = _subscribe(company.id)

    events.broadcast_construction(
        company.id, events.DEFECT_CREATED, {"event": "construction.task.created"}
    )

    assert _receive(layer, channel)["payload"]["event"] == events.DEFECT_CREATED


@pytest.mark.django_db
def test_unknown_event_name_is_still_delivered_but_logged(make_company, monkeypatch):
    """Пахш best-effort аст — номи ношинос набояд паёмро нобуд кунад.

    Худи logger иваз карда мешавад, на ``caplog``: логгерҳои лоиҳа формати JSON-и
    худро доранд ва дар танзимоти тест сатҳи root ``CRITICAL`` аст, бинобар ин
    ``caplog`` сабтро намебинад ва тест сабаби бегона мегирифт.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    layer, channel = _subscribe(company.id)
    warnings: list[str] = []
    monkeypatch.setattr(events.log, "warning", lambda message, **_kwargs: warnings.append(message))

    events.broadcast_construction(company.id, "construction.task.typo", {})

    assert _receive(layer, channel)["payload"]["event"] == "construction.task.typo"
    assert warnings == ["construction_event_unknown"]


def test_broadcast_never_raises_when_channel_layer_fails(monkeypatch):
    """Афтидани Redis набояд амали кориро вайрон кунад."""

    def boom():
        raise RuntimeError("channel layer down")

    monkeypatch.setattr("channels.layers.get_channel_layer", boom)
    events.broadcast_construction(uuid4(), events.TASK_CREATED, {"task_id": "x"})


def test_broadcast_is_a_noop_without_a_channel_layer(monkeypatch):
    monkeypatch.setattr("channels.layers.get_channel_layer", lambda: None)
    events.broadcast_construction(uuid4(), events.TASK_CREATED, {"task_id": "x"})


# =============================================================================
# 3. Филтри payload — набудани ихроҷи маълумот
# =============================================================================
@pytest.mark.parametrize(
    "key",
    [
        "description",
        "note",
        "notes",
        "body",
        "reason",
        "blocked_reason",
        "cancel_reason",
        "reject_reason",
        "resolution_note",
        "comment",
        "site_conditions",
        "acceptance_criteria",
        "email",
        "phone",
        "storage_key",
        "url",
    ],
)
def test_internal_text_keys_never_reach_the_payload(key):
    assert events.scrub_payload({key: SECRET}) == {}


def test_identifiers_and_object_names_are_kept():
    payload = events.scrub_payload(
        {"task_id": "1", "wbs_node_ids": ["a", "b"], "title": "Девори блоки A", "status": "blocked"}
    )
    assert payload == {
        "task_id": "1",
        "wbs_node_ids": ["a", "b"],
        "title": "Девори блоки A",
        "status": "blocked",
    }


def test_decimal_is_serialised_exactly_not_as_float():
    """Фоиз ва маблағ бо ``Decimal`` мераванд — ``float`` хатои дуӣ медод."""
    payload = events.scrub_payload({"percent": Decimal("33.33"), "delta_percent": Decimal("0.10")})
    assert payload == {"percent": "33.33", "delta_percent": "0.10"}
    assert all(isinstance(value, str) for value in payload.values())


def test_uuid_and_dates_are_serialised_for_msgpack():
    task_id = uuid4()
    payload = events.scrub_payload(
        {
            "task_id": task_id,
            "planned_date": date(2026, 3, 1),
            "scheduled_at": timezone.datetime(2026, 3, 1, 8, 30),
        }
    )
    assert payload["task_id"] == str(task_id)
    assert payload["planned_date"] == "2026-03-01"
    assert payload["scheduled_at"].startswith("2026-03-01T08:30")
    json.dumps(payload)  # барои msgpack/JSON тайёр аст


@pytest.mark.django_db
def test_every_domain_payload_survives_the_whitelist(make_company, make_user):
    """Ҳар майдони созандаи payload бояд аз рӯйхати сафед гузарад.

    Бе ин тест майдони наве, ки касе ба созанда илова мекунад, ҳангоми
    ``scrub_payload`` ХОМӮШ мепарид ва frontend бе ҳеҷ хато маълумотро гум мекард.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    node = WorkBreakdownNode.objects.create(
        company=company, project=project, code=_tag(), name="Таҳкурсӣ"
    )
    location = ConstructionLocation.objects.create(
        company=company, project=project, kind=ConstructionLocation.Kind.PROJECT, label="Блоки A"
    )
    builders = {
        events.task_payload: _task(company, project),
        events.daily_report_payload: DailySiteReport.objects.create(
            company=company,
            project=project,
            report_date=date(2026, 3, 1),
            shift=DailyReportShift.DAY,
        ),
        events.progress_payload: ProgressUpdate.objects.create(
            company=company,
            project=project,
            wbs_node=node,
            percent=Decimal("10.00"),
            reported_by=owner,
            reported_at=timezone.now(),
        ),
        events.inspection_payload: Inspection.objects.create(
            company=company,
            project=project,
            title="Санҷиш",
            inspection_type=InspectionType.CONCRETE,
        ),
        events.defect_payload: ConstructionDefect.objects.create(
            company=company,
            project=project,
            location=location,
            title="Тарқиш",
            short_code="AB23CD47",
        ),
        events.document_payload: ConstructionDocument.objects.create(
            company=company, project=project, document_number="DR-9001", title="Нақша"
        ),
        events.milestone_payload: ConstructionMilestone.objects.create(
            company=company, project=project, name="Супоридан", planned_date=date(2026, 6, 1)
        ),
    }

    for builder, instance in builders.items():
        raw = builder(instance)
        assert set(events.scrub_payload(raw)) == set(raw), builder.__name__


def test_unserialisable_objects_are_dropped_not_stringified():
    """``str(model)`` роҳи маъмултарини ихроҷи матни дохилӣ мебуд."""

    class _Leaky:
        def __str__(self) -> str:
            return SECRET

    payload = events.scrub_payload({"task_id": _Leaky(), "status": "open"})
    assert payload == {"status": "open"}


def test_nested_dictionaries_are_filtered_recursively():
    payload = events.scrub_payload({"result": {"passed": 3, "description": SECRET}})
    assert payload == {"result": {"passed": 3}}


def test_sequences_are_coerced_element_by_element():
    first, second = uuid4(), uuid4()
    payload = events.scrub_payload({"defect_ids": [first, second]})
    assert payload == {"defect_ids": [str(first), str(second)]}


@pytest.mark.django_db
def test_broadcast_scrubs_the_payload_before_sending(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    layer, channel = _subscribe(company.id)

    events.broadcast_construction(
        company.id,
        events.TASK_BLOCKED,
        {"task_id": "t-1", "blocked_reason": SECRET, "percent": Decimal("12.50")},
    )

    payload = _receive(layer, channel)["payload"]
    assert SECRET not in json.dumps(payload, ensure_ascii=False)
    assert payload["percent"] == "12.50"


# =============================================================================
# 4. Изолятсияи tenant дар қабати гурӯҳ
# =============================================================================
@pytest.mark.django_db
def test_other_company_group_receives_nothing(make_company):
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    layer, channel = _subscribe(company_b.id, channel="test.beta")

    events.broadcast_construction(company_a.id, events.TASK_CREATED, {"task_id": "secret-a"})

    async def _empty():
        try:
            await asyncio.wait_for(layer.receive(channel), timeout=0.3)
        except TimeoutError:
            return True
        return False

    assert async_to_sync(_empty)(), "гурӯҳи ширкати B рӯйдоди ширкати A-ро гирифт"


# =============================================================================
# 5. WebSocket e2e тавассути middleware-и ВОҚЕӢ
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_member_receives_construction_event_over_websocket(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    token = _token_for(owner, company)

    async def run():
        comm = _connect(token)
        connected, _ = await comm.connect()
        assert connected is True
        assert (await comm.receive_json_from(timeout=3))["type"] == "connection.ready"
        await sync_to_async(events.broadcast_construction)(
            company.id, events.TASK_ASSIGNED, {"task_id": "t-1", "status": "ready"}
        )
        message = await comm.receive_json_from(timeout=3)
        await comm.disconnect()
        return message

    message = asyncio.run(run())
    assert message["type"] == "construction"
    assert message["data"]["event"] == events.TASK_ASSIGNED
    assert message["data"]["status"] == "ready"


@pytest.mark.django_db(transaction=True)
def test_company_b_never_receives_company_a_construction_event(make_company):
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    token_b = _token_for(owner_b, company_b)

    async def run():
        comm = _connect(token_b)
        connected, _ = await comm.connect()
        assert connected is True
        await comm.receive_json_from(timeout=3)  # connection.ready
        await sync_to_async(events.broadcast_construction)(
            company_a.id, events.DEFECT_CREATED, {"defect_id": "d-1", "short_code": "AB23CD45"}
        )
        leaked = await comm.receive_nothing(timeout=1)
        await comm.disconnect()
        return leaked

    assert asyncio.run(run()) is True, "ширкати B рӯйдоди ширкати A-ро гирифт"


@pytest.mark.django_db(transaction=True)
def test_non_member_cannot_subscribe_to_construction_events(make_company, make_user):
    """Дарвозаи иҷозат: бе узвияти фаъол пайвастагӣ намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    outsider = make_user("outsider@example.com")
    token = _token_for(outsider, company)

    async def run():
        comm = _connect(token)
        connected, _ = await comm.connect()
        await comm.disconnect()
        return connected

    assert asyncio.run(run()) is False


@pytest.mark.django_db(transaction=True)
def test_suspended_member_cannot_subscribe_to_construction_events(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    user = make_user("suspended@example.com")
    membership = _member(company, user)
    token = _token_for(user, company)
    Membership.objects.filter(pk=membership.pk).update(status=Membership.Status.SUSPENDED)

    async def run():
        comm = _connect(token)
        connected, _ = await comm.connect()
        await comm.disconnect()
        return connected

    assert asyncio.run(run()) is False


# =============================================================================
# 6. Огоҳиномаҳо — асос
# =============================================================================
@pytest.mark.django_db
def test_task_notification_reaches_responsible_assignees_and_followers(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    responsible = make_user("resp@example.com")
    assignee = make_user("assignee@example.com")
    follower = make_user("follower@example.com")
    for user in (responsible, assignee, follower):
        _member(company, user)
    task = _task(company, project, responsible_user=responsible)
    ConstructionTaskAssignee.objects.create(company=company, task=task, user=assignee)
    TaskFollower.objects.create(company=company, task=task, user=follower)

    created = notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner)

    assert {row.recipient_id for row in created} == {responsible.pk, assignee.pk, follower.pk}
    assert all(row.type == events.TASK_ASSIGNED for row in created)
    assert all(row.company_id == company.id for row in created)


@pytest.mark.django_db
def test_actor_never_notifies_themselves(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    foreman = make_user("foreman@example.com")
    _member(company, foreman)
    task = _task(company, project, responsible_user=foreman)

    assert notifications.notify_task_event(task, events.TASK_COMPLETED, actor=foreman) == []
    assert Notification.objects.count() == 0


@pytest.mark.django_db
def test_notification_carries_the_dedupe_key_and_event(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    responsible = make_user("resp@example.com")
    _member(company, responsible)
    task = _task(company, project, responsible_user=responsible)

    (row,) = notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner)

    assert row.data["event"] == events.TASK_ASSIGNED
    assert row.data[notifications.DEDUPE_FIELD] == notifications.dedupe_key(
        events.TASK_ASSIGNED, task.pk, task.row_version
    )
    assert row.data["task_id"] == str(task.pk)
    assert row.data["project_id"] == str(project.pk)


# =============================================================================
# 7. Идемпотентӣ ва бехатарии retry
# =============================================================================
@pytest.mark.django_db
def test_repeating_the_same_event_creates_nothing(make_company, make_user):
    """Retry-и Celery набояд ду паём диҳад."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    responsible = make_user("resp@example.com")
    _member(company, responsible)
    task = _task(company, project, responsible_user=responsible)

    first = notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner)
    second = notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner)

    assert len(first) == 1
    assert second == []
    assert Notification.objects.filter(type=events.TASK_ASSIGNED).count() == 1


@pytest.mark.django_db
def test_a_new_transition_produces_a_new_notification(make_company, make_user):
    """Идемпотентӣ набояд ҳодисаи ВОҚЕАН НАВРО хомӯш кунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    responsible = make_user("resp@example.com")
    _member(company, responsible)
    task = _task(company, project, responsible_user=responsible)

    notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner)
    task.row_version += 1
    task.save(update_fields=["row_version"])
    again = notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner)

    assert len(again) == 1
    assert Notification.objects.filter(type=events.TASK_ASSIGNED).count() == 2


@pytest.mark.django_db
def test_only_missing_recipients_are_topped_up(make_company, make_user):
    """Агар retry пас аз хатои қисман ояд, танҳо гирандаи бе паём мегирад."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    first_user = make_user("one@example.com")
    second_user = make_user("two@example.com")
    for user in (first_user, second_user):
        _member(company, user)
    task = _task(company, project, responsible_user=first_user)

    notifications.notify_task_event(task, events.TASK_BLOCKED, actor=owner)
    ConstructionTaskAssignee.objects.create(company=company, task=task, user=second_user)
    topped_up = notifications.notify_task_event(task, events.TASK_BLOCKED, actor=owner)

    assert [row.recipient_id for row in topped_up] == [second_user.pk]
    assert Notification.objects.filter(type=events.TASK_BLOCKED).count() == 2


@pytest.mark.django_db
def test_completion_marker_is_the_transition_stamp_not_row_version(make_company, make_user):
    """``completed_at`` мемонад, ҳатто агар сатр баъд боз сабт шавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    responsible = make_user("resp@example.com")
    _member(company, responsible)
    completed_at = timezone.now()
    task = _task(company, project, responsible_user=responsible, completed_at=completed_at)

    notifications.notify_task_event(task, events.TASK_COMPLETED, actor=owner)
    task.row_version += 1
    task.save(update_fields=["row_version"])
    retry = notifications.notify_task_event(task, events.TASK_COMPLETED, actor=owner)

    assert retry == []
    assert Notification.objects.filter(type=events.TASK_COMPLETED).count() == 1


# =============================================================================
# 8. Огоҳиномаҳо — набудани ихроҷи маълумот
# =============================================================================
@pytest.mark.django_db
def test_notification_never_carries_internal_task_text(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    responsible = make_user("resp@example.com")
    _member(company, responsible)
    task = _task(
        company,
        project,
        responsible_user=responsible,
        description=SECRET,
        blocked_reason=SECRET,
        cancel_reason=SECRET,
    )

    (row,) = notifications.notify_task_event(task, events.TASK_BLOCKED, actor=owner)

    assert SECRET not in _serialized(row)
    assert row.body == ""
    assert "Бетонрезии таҳкурсӣ" in row.title  # номи объект — иҷозат дорад


@pytest.mark.django_db
def test_notification_title_is_truncated_to_the_model_limit(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    responsible = make_user("resp@example.com")
    _member(company, responsible)
    task = _task(company, project, responsible_user=responsible, title="д" * 255)

    (row,) = notifications.notify_task_event(task, events.TASK_UPDATED, actor=owner)

    assert len(row.title) == notifications.TITLE_MAX_LENGTH
    assert Notification._meta.get_field("title").max_length == notifications.TITLE_MAX_LENGTH


# =============================================================================
# 9. Огоҳиномаҳо — изолятсияи tenant ва дарвозаи узвият
# =============================================================================
@pytest.mark.django_db
def test_user_of_another_company_is_never_notified(make_company, make_user):
    """Майдони ``responsible_user`` дар сатҳи база ба tenant баста нест."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user("beta-user@example.com")
    _member(company_b, outsider)
    task = _task(company_a, _project(company_a), responsible_user=outsider)

    assert notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner_a) == []
    assert Notification.objects.count() == 0
    assert notifications.resolve_users(company_a, [outsider.pk]) == []


@pytest.mark.django_db
def test_suspended_member_is_not_notified(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    user = make_user("suspended@example.com")
    membership = _member(company, user)
    Membership.objects.filter(pk=membership.pk).update(status=Membership.Status.SUSPENDED)
    task = _task(company, _project(company), responsible_user=user)

    assert notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner) == []


@pytest.mark.django_db
def test_deactivated_user_is_not_notified(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    user = make_user("gone@example.com")
    _member(company, user)
    user.is_active = False
    user.save(update_fields=["is_active"])
    task = _task(company, _project(company), responsible_user=user)

    assert notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner) == []


@pytest.mark.django_db
def test_notifications_are_scoped_to_the_owning_company(make_company, make_user):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    responsible = make_user("resp@example.com")
    _member(company_a, responsible)
    task = _task(company_a, _project(company_a), responsible_user=responsible)

    notifications.notify_task_event(task, events.TASK_ASSIGNED, actor=owner_a)

    assert Notification.objects.for_company(company_a).count() == 1
    assert Notification.objects.for_company(company_b).count() == 0


@pytest.mark.django_db
def test_dedupe_lookup_does_not_cross_tenants(make_company, make_user):
    """Ду ширкат метавонанд объектҳои гуногун бо ҳамон калид дошта бошанд."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    user_a = make_user("a@example.com")
    user_b = make_user("b@example.com")
    _member(company_a, user_a)
    _member(company_b, user_b)
    task_a = _task(company_a, _project(company_a), responsible_user=user_a)
    task_b = _task(company_b, _project(company_b), responsible_user=user_b)

    notifications.notify_task_event(task_a, events.TASK_CREATED, actor=owner_a)
    notifications.notify_task_event(task_b, events.TASK_CREATED, actor=owner_b)

    assert Notification.objects.for_company(company_a).count() == 1
    assert Notification.objects.for_company(company_b).count() == 1


# =============================================================================
# 10. Дарвозаи номи рӯйдод
# =============================================================================
@pytest.mark.django_db
def test_unknown_event_is_rejected(make_company, make_user):
    company, _owner, _ = make_company("Acme", slug="acme")
    recipient = make_user("r@example.com")
    _member(company, recipient)

    with pytest.raises(ValueError, match="unknown construction event"):
        notifications.notify_construction(
            company=company,
            event="construction.task.typo",
            entity_id=uuid4(),
            recipients=[recipient],
        )


@pytest.mark.django_db
def test_event_of_another_domain_is_rejected(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    task = _task(company, _project(company))

    with pytest.raises(ValueError, match="task domain"):
        notifications.notify_task_event(task, events.DEFECT_CREATED)


# =============================================================================
# 11. Набудани N+1
# =============================================================================
@pytest.mark.django_db
def test_recipient_lookup_is_constant_regardless_of_crew_size(
    make_company, make_user, django_assert_num_queries
):
    company, _owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    small = _task(company, project)
    large = _task(company, project)
    for index in range(6):
        user = make_user(f"crew{index}@example.com")
        _member(company, user)
        ConstructionTaskAssignee.objects.create(
            company=company, task=large if index else small, user=user
        )
        TaskFollower.objects.create(company=company, task=large if index else small, user=user)

    with django_assert_num_queries(2):
        notifications.task_recipient_ids(small)
    with django_assert_num_queries(2):
        assert len(notifications.task_recipient_ids(large)) == 5


@pytest.mark.django_db
def test_dedupe_check_is_one_query_for_all_recipients(
    make_company, make_user, django_assert_num_queries
):
    company, _owner, _ = make_company("Acme", slug="acme")
    recipients = []
    for index in range(5):
        user = make_user(f"r{index}@example.com")
        _member(company, user)
        recipients.append(user)
    entity_id = uuid4()
    kwargs = {
        "company": company,
        "event": events.MILESTONE_AT_RISK,
        "entity_id": entity_id,
        "recipients": recipients,
        "marker": "m1",
    }
    notifications.notify_construction(**kwargs)

    # Такрор: як SELECT барои ҳамаи панҷ гиранда, ҳеҷ INSERT.
    with django_assert_num_queries(1):
        assert notifications.notify_construction(**kwargs) == []


@pytest.mark.django_db
def test_role_lookup_is_one_query_for_all_roles(make_company, make_user, django_assert_num_queries):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    for index, role in enumerate(notifications.PROJECT_LEAD_ROLES):
        user = make_user(f"lead{index}@example.com")
        _member(company, user)
        ConstructionRoleAssignment.objects.create(
            company=company, project=project, user=user, role=role
        )
    report = DailySiteReport.objects.create(
        company=company,
        project=project,
        report_date=date.today() - timedelta(days=1),
        shift=DailyReportShift.DAY,
        author=owner,
    )

    with django_assert_num_queries(1):
        assert len(notifications.daily_report_recipient_ids(report, actor=owner)) == 2


# =============================================================================
# 12. Ҳар домен — ёридиҳандаи худ
# =============================================================================
@pytest.mark.django_db
def test_daily_report_notification_reaches_project_leads(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    lead = make_user("pm@example.com")
    _member(company, lead)
    ConstructionRoleAssignment.objects.create(
        company=company,
        project=project,
        user=lead,
        role=ConstructionRoleAssignment.Role.PROJECT_MANAGER,
    )
    report = DailySiteReport.objects.create(
        company=company,
        project=project,
        report_date=date(2026, 3, 1),
        shift=DailyReportShift.NIGHT,
        author=owner,
        site_conditions=SECRET,
        submitted_at=timezone.now(),
    )

    (row,) = notifications.notify_daily_report_event(
        report, events.DAILY_REPORT_SUBMITTED, actor=owner
    )

    assert row.recipient_id == lead.pk
    assert row.data["report_date"] == "2026-03-01"
    assert row.data["shift"] == DailyReportShift.NIGHT
    assert SECRET not in _serialized(row)


@pytest.mark.django_db
def test_progress_notification_keeps_percent_exact(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    lead = make_user("pm@example.com")
    _member(company, lead)
    ConstructionRoleAssignment.objects.create(
        company=company,
        project=project,
        user=lead,
        role=ConstructionRoleAssignment.Role.SITE_MANAGER,
    )
    node = WorkBreakdownNode.objects.create(
        company=company, project=project, code=_tag(), name="Таҳкурсӣ"
    )
    update = ProgressUpdate.objects.create(
        company=company,
        project=project,
        wbs_node=node,
        percent=Decimal("33.33"),
        previous_percent=Decimal("30.00"),
        delta_percent=Decimal("3.33"),
        note=SECRET,
        reported_by=owner,
        reported_at=timezone.now(),
    )

    (row,) = notifications.notify_progress_event(update, events.PROGRESS_UPDATED, actor=owner)

    assert row.data["percent"] == "33.33"
    assert row.data["delta_percent"] == "3.33"
    assert SECRET not in _serialized(row)


@pytest.mark.django_db
def test_inspection_notification_reaches_quality_inspectors(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    inspector = make_user("qc@example.com")
    _member(company, inspector)
    ConstructionRoleAssignment.objects.create(
        company=company,
        project=project,
        user=inspector,
        role=ConstructionRoleAssignment.Role.QUALITY_INSPECTOR,
    )
    inspection = Inspection.objects.create(
        company=company,
        project=project,
        title="Санҷиши бетон",
        inspection_type=InspectionType.CONCRETE,
        notes=SECRET,
        scheduled_at=timezone.now(),
    )

    (row,) = notifications.notify_inspection_event(
        inspection, events.INSPECTION_SCHEDULED, actor=owner
    )

    assert row.recipient_id == inspector.pk
    assert row.data["inspection_type"] == InspectionType.CONCRETE
    assert SECRET not in _serialized(row)


@pytest.mark.django_db
def test_reopened_inspection_notifies_again(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    inspector = make_user("qc@example.com")
    _member(company, inspector)
    completed_at = timezone.now()
    inspection = Inspection.objects.create(
        company=company,
        project=project,
        title="Санҷиши бетон",
        inspection_type=InspectionType.CONCRETE,
        inspector=inspector,
        completed_at=completed_at,
    )

    notifications.notify_inspection_event(inspection, events.INSPECTION_FAILED, actor=owner)
    assert (
        notifications.notify_inspection_event(inspection, events.INSPECTION_FAILED, actor=owner)
        == []
    )

    inspection.reopened_count = 1
    inspection.save(update_fields=["reopened_count"])
    assert (
        len(
            notifications.notify_inspection_event(inspection, events.INSPECTION_FAILED, actor=owner)
        )
        == 1
    )


@pytest.mark.django_db
def test_only_critical_defects_wake_up_project_leads(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    lead = make_user("pm@example.com")
    _member(company, lead)
    ConstructionRoleAssignment.objects.create(
        company=company,
        project=project,
        user=lead,
        role=ConstructionRoleAssignment.Role.PROJECT_MANAGER,
    )
    location = ConstructionLocation.objects.create(
        company=company, project=project, kind=ConstructionLocation.Kind.PROJECT, label="Блоки A"
    )
    minor = ConstructionDefect.objects.create(
        company=company,
        project=project,
        location=location,
        title="Ранги нотамом",
        short_code="AB23CD45",
        severity=DefectSeverity.LOW,
        description=SECRET,
    )
    critical = ConstructionDefect.objects.create(
        company=company,
        project=project,
        location=location,
        title="Тарқиши таҳкурсӣ",
        short_code="AB23CD46",
        severity=DefectSeverity.CRITICAL,
        description=SECRET,
    )

    assert notifications.notify_defect_event(minor, events.DEFECT_CREATED, actor=owner) == []
    (row,) = notifications.notify_defect_event(critical, events.DEFECT_CREATED, actor=owner)

    assert row.recipient_id == lead.pk
    assert row.data["severity"] == DefectSeverity.CRITICAL
    assert row.data["short_code"] == "AB23CD46"
    assert SECRET not in _serialized(row)


@pytest.mark.django_db
def test_document_notification_reaches_reviewer_and_approver(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    reviewer = make_user("reviewer@example.com")
    approver = make_user("approver@example.com")
    for user in (reviewer, approver):
        _member(company, user)
    document = ConstructionDocument.objects.create(
        company=company,
        project=project,
        document_number="DR-0001",
        title="Нақшаи таҳкурсӣ",
        description=SECRET,
        reviewer=reviewer,
        approver=approver,
    )

    created = notifications.notify_document_event(
        document, events.DOCUMENT_REVIEW_REQUESTED, actor=owner
    )

    assert {row.recipient_id for row in created} == {reviewer.pk, approver.pk}
    assert created[0].data["document_number"] == "DR-0001"
    assert all(SECRET not in _serialized(row) for row in created)


@pytest.mark.django_db
def test_milestone_notification_reaches_owner(make_company, make_user):
    company, actor, _ = make_company("Acme", slug="acme")
    project = _project(company)
    milestone_owner = make_user("owner@example.com")
    _member(company, milestone_owner)
    milestone = ConstructionMilestone.objects.create(
        company=company,
        project=project,
        name="Супоридани блоки A",
        code="M1",
        description=SECRET,
        planned_date=date(2026, 6, 1),
        owner=milestone_owner,
        is_critical=True,
    )

    (row,) = notifications.notify_milestone_event(milestone, events.MILESTONE_AT_RISK, actor=actor)

    assert row.recipient_id == milestone_owner.pk
    assert row.data["planned_date"] == "2026-06-01"
    assert row.data["is_critical"] is True
    assert SECRET not in _serialized(row)


# =============================================================================
# 13. Мувофиқати навъҳо байни ду қабат
# =============================================================================
@pytest.mark.django_db
def test_notification_data_is_json_round_trippable(make_company, make_user):
    """``data`` JSONField аст — ``Decimal``/``UUID``/сана бояд табдил шуда бошанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    responsible = make_user("resp@example.com")
    _member(company, responsible)
    task = _task(company, project, responsible_user=responsible)

    (row,) = notifications.notify_task_event(task, events.TASK_VERIFIED, actor=owner)
    row.refresh_from_db()

    assert json.loads(json.dumps(row.data)) == row.data
    assert UUID(row.data["task_id"]) == task.pk


# =============================================================================
# 14. Васлшавии service -> пахши realtime (§19)
# =============================================================================
# Ин бахш камбудии асосиро мебандад: то ин ҷо ҳеҷ service ``broadcast_construction``
# ва ``notify_*``-ро даъват намекард — қабати realtime мурда буд. Ҳар тест яке аз
# ҳафт доменро санҷида, тасдиқ мекунад, ки ПАС АЗ commit-и mutation рӯйдоди
# дурусти ``construction.*`` ВОҚЕАН ба гурӯҳи ``company.<id>`` мерасад.
#
# ``transaction.on_commit`` танҳо ҳангоми commit-и ВОҚЕӢ иҷро мешавад; дар тести
# ``django_db`` (ки дар як atomic-и баргардонидашаванда мегузарад) он ба таъхир
# меафтад, бинобар ин ``django_capture_on_commit_callbacks(execute=True)``
# ҳатмист — вагарна callback ҳеҷ гоҳ намедавид ва тест «сабз»-и бардурӯғ медод.


def _await_event(layer, channel, event, *, timeout=2):
    """Аз гурӯҳ то РӮЙДОДи construction-и дилхоҳ мехонад (паёмҳои дигарро мегузаронад)."""

    async def _recv():
        while True:
            message = await asyncio.wait_for(layer.receive(channel), timeout=timeout)
            if (
                message.get("type") == events.EVENT_TYPE
                and message.get("payload", {}).get("event") == event
            ):
                return message

    return async_to_sync(_recv)()


def _location(company, project):
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.PROJECT,
        label="Блоки A",
    )


def _ready_file(company):
    tag = _tag()
    return FileObject.objects.create(
        company=company,
        original_filename=f"{tag}.pdf",
        object_key=f"private/{tag}.pdf",
        bucket="buildhub-test",
        content_type="application/pdf",
        size=1024,
        checksum="a" * 32,
        status=FileObject.Status.READY,
    )


@pytest.mark.django_db
def test_transition_task_to_completed_broadcasts_over_company_group(
    make_company, django_capture_on_commit_callbacks
):
    """НУҚТАИ МАРКАЗӢ: ``transition_task(..., "completed")`` рӯйдод мефиристад."""
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    layer, channel = _subscribe(company.id)
    task = _task(
        company,
        project,
        responsible_user=owner,
        status=ConstructionTask.Status.IN_PROGRESS,
    )

    with django_capture_on_commit_callbacks(execute=True):
        services_task.transition_task(
            task=task,
            to_status=ConstructionTask.Status.COMPLETED,
            expected_version=task.row_version,
            actor=owner,
        )

    payload = _await_event(layer, channel, events.TASK_COMPLETED)["payload"]
    assert payload["task_id"] == str(task.pk)
    assert payload["status"] == ConstructionTask.Status.COMPLETED


@pytest.mark.django_db
def test_submit_daily_report_broadcasts(make_company, django_capture_on_commit_callbacks):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    layer, channel = _subscribe(company.id)
    report = DailySiteReport.objects.create(
        company=company,
        project=project,
        report_date=date(2020, 1, 1),
        shift=DailyReportShift.DAY,
        author=owner,
        status=DailyReportStatus.DRAFT,
    )

    with django_capture_on_commit_callbacks(execute=True):
        services_daily.submit_report(
            report=report, actor=owner, expected_version=report.row_version
        )

    payload = _await_event(layer, channel, events.DAILY_REPORT_SUBMITTED)["payload"]
    assert payload["report_id"] == str(report.pk)


@pytest.mark.django_db
def test_record_progress_update_broadcasts(make_company, django_capture_on_commit_callbacks):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    layer, channel = _subscribe(company.id)
    node = WorkBreakdownNode.objects.create(
        company=company, project=project, code=_tag(), name="Таҳкурсӣ"
    )

    with django_capture_on_commit_callbacks(execute=True):
        update = services_progress.record_progress_update(
            company=company,
            project=project,
            wbs_node=node,
            actor=owner,
            percent=Decimal("10.00"),
        )

    payload = _await_event(layer, channel, events.PROGRESS_UPDATED)["payload"]
    assert payload["progress_id"] == str(update.pk)
    assert payload["percent"] == "10.00"


@pytest.mark.django_db
def test_schedule_inspection_broadcasts(make_company, django_capture_on_commit_callbacks):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    layer, channel = _subscribe(company.id)
    inspection = Inspection.objects.create(
        company=company,
        project=project,
        title="Санҷиши бетон",
        inspection_type=InspectionType.CONCRETE,
        status=InspectionStatus.DRAFT,
    )

    with django_capture_on_commit_callbacks(execute=True):
        services_inspection.schedule_inspection(
            inspection=inspection,
            actor=owner,
            scheduled_at=timezone.now() + timedelta(days=1),
            inspector=owner,
            expected_version=inspection.row_version,
        )

    payload = _await_event(layer, channel, events.INSPECTION_SCHEDULED)["payload"]
    assert payload["inspection_id"] == str(inspection.pk)


@pytest.mark.django_db
def test_create_defect_broadcasts(make_company, django_capture_on_commit_callbacks):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    layer, channel = _subscribe(company.id)
    location = _location(company, project)

    with django_capture_on_commit_callbacks(execute=True):
        defect = services_defect.create_defect(
            company=company,
            project=project,
            location=location,
            title="Тарқиши таҳкурсӣ",
            actor=owner,
        )

    payload = _await_event(layer, channel, events.DEFECT_CREATED)["payload"]
    assert payload["defect_id"] == str(defect.pk)
    assert payload["short_code"] == defect.short_code


@pytest.mark.django_db
def test_submit_document_review_broadcasts(make_company, django_capture_on_commit_callbacks):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    layer, channel = _subscribe(company.id)
    document = ConstructionDocument.objects.create(
        company=company,
        project=project,
        document_number=f"DR-{_tag()}",
        title="Нақшаи таҳкурсӣ",
        author=owner,
    )
    revision = ConstructionDocumentRevision.objects.create(
        company=company,
        document=document,
        revision_code="A",
        file=_ready_file(company),
        checksum="a" * 32,
        file_size=1024,
        content_type="application/pdf",
    )
    document.current_revision = revision
    document.save(update_fields=["current_revision", "row_version"])

    with django_capture_on_commit_callbacks(execute=True):
        services_document.submit_review(
            document=document,
            actor=owner,
            approver_ids=[owner.pk],
            expected_version=document.row_version,
        )

    payload = _await_event(layer, channel, events.DOCUMENT_REVIEW_REQUESTED)["payload"]
    assert payload["document_id"] == str(document.pk)


@pytest.mark.django_db
def test_milestone_at_risk_broadcasts(make_company, django_capture_on_commit_callbacks):
    company, owner, _ = make_company("Acme", slug="acme")
    project = _project(company)
    layer, channel = _subscribe(company.id)
    milestone = ConstructionMilestone.objects.create(
        company=company,
        project=project,
        name="Супоридани блоки A",
        code="M1",
        planned_date=date(2026, 6, 1),
        owner=owner,
    )

    with django_capture_on_commit_callbacks(execute=True):
        services_schedule.change_milestone_status(
            milestone,
            to_status=ConstructionMilestone.Status.AT_RISK,
            expected_version=milestone.row_version,
            actor=owner,
        )

    payload = _await_event(layer, channel, events.MILESTONE_AT_RISK)["payload"]
    assert payload["milestone_id"] == str(milestone.pk)
