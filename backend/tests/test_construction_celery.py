"""Phase 5 §20 — корҳои даврии сохтмон (``apps.construction.tasks_maintenance``).

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад.
Се кафолат дар ҲАМАИ нӯҳ вазифа такрор мешаванд ва маҳз онҳо ҳастаи ин файланд:

1. **Идемпотентӣ.** Иҷрои дуюм бо ҲАМОН лаҳза набояд огоҳиномаи дуюм, тамғаи
   дуюм ё сатри дуюми таърих созад. Ин ҳам retry-и Celery, ҳам ду worker-и
   ҳамзамон ва ҳам ду beat-и тасодуфан фаъолро мепӯшонад.
2. **Изолятсияи tenant.** Маълумоти ширкати «B» ҳеҷ гоҳ ба огоҳиномаи ширкати
   «A» намерасад, ва корбаре, ки узви ширкати дигар аст, ҳатто дар сурати
   таъин шудан ба объекти бегона огоҳинома НАМЕГИРАД.
3. **Ҳудуди номзад.** Объекти берун аз тиреза (мӯҳлати оянда, ҳолати
   хотимавӣ, ревизияи кӯҳна) сканкунӣ намешавад.

**Чаро база воқеӣ аст.** Ҳамаи тестҳо бо ``django_db`` кор мекунанд: калиди
идемпотентӣ дар ҳамон ҷадвалҳои воқеӣ (``AuditEvent``, ``Notification``)
зиндагӣ мекунад, бинобар ин mock-и қабати огоҳинома маҳз он чизеро месӯзонд,
ки санҷида мешавад.

**Чаро вазифаҳо мустақим даъват мешаванд.** ``shared_task`` объекти даъватшаванда
аст ва ``bind=True``-ро худаш мебандад — ҳамон услуби ``tests/test_crm_reminders.py``.
Сабти онҳо дар registry-и ВОҚЕИИ worker кори ``test_celery_task_registry.py``
аст ва аз оркестратор як сатри import мехоҳад (ниг. ``needs_from_orchestrator``).
"""

from __future__ import annotations

import datetime as dt
import uuid

import pytest
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.construction import tasks_maintenance as tasks
from apps.construction.models import (
    ConstructionLocation,
    ConstructionProjectSettings,
    ConstructionRoleAssignment,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
from apps.construction.models_daily import DailySiteReport
from apps.construction.models_defect import ConstructionDefect, DefectStatus
from apps.construction.models_document import (
    ConstructionDocument,
    ConstructionDocumentApproval,
    ConstructionDocumentRevision,
    DocumentApprovalDecision,
    DocumentStatus,
)
from apps.construction.models_inspection import Inspection, InspectionStatus, InspectionType
from apps.construction.models_progress import ProgressSnapshot
from apps.construction.models_schedule import (
    ConstructionMilestone,
    NonWorkingDay,
    WorkingCalendar,
)
from apps.construction.models_task import ConstructionTask, ConstructionTaskAssignee
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.notifications.models import Notification
from apps.projects.models import Project

pytestmark = pytest.mark.django_db

#: Ҳисобкунаки ягона барои ``uq_project_company_code`` ва ``object_key``.
_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"CM{_SEQ['n']}"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _project(company, **extra) -> Project:
    tag = _tag()
    extra.setdefault("status", Project.Status.ACTIVE)
    return Project.objects.create(company=company, name=f"Лоиҳа {tag}", code=tag, **extra)


def _member(company, user) -> Membership:
    return Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)


def _role(company, project, user, role) -> ConstructionRoleAssignment:
    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _task_row(company, project, **extra) -> ConstructionTask:
    extra.setdefault("status", ConstructionTask.Status.IN_PROGRESS)
    extra.setdefault("title", "Девори блоки А")
    return ConstructionTask.objects.create(company=company, project=project, **extra)


def _milestone(company, project, **extra) -> ConstructionMilestone:
    extra.setdefault("name", "Супоридани фундамент")
    extra.setdefault("status", ConstructionMilestone.Status.PLANNED)
    return ConstructionMilestone.objects.create(company=company, project=project, **extra)


def _location(company, project) -> ConstructionLocation:
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.PROJECT,
        label="Тамоми объект",
    )


def _defect(company, project, **extra) -> ConstructionDefect:
    location = extra.pop("location", None) or _location(company, project)
    extra.setdefault("title", "Тарқиши девор")
    extra.setdefault("status", DefectStatus.ASSIGNED)
    extra.setdefault("short_code", f"D-{_tag()}")
    return ConstructionDefect.objects.create(
        company=company, project=project, location=location, **extra
    )


def _inspection(company, project, **extra) -> Inspection:
    extra.setdefault("title", "Санҷиши бетон")
    extra.setdefault("inspection_type", InspectionType.CONCRETE)
    extra.setdefault("status", InspectionStatus.SCHEDULED)
    return Inspection.objects.create(company=company, project=project, **extra)


def _file(company) -> FileObject:
    return FileObject.objects.create(
        company=company,
        original_filename="plan.pdf",
        object_key=f"companies/{company.pk}/docs/{uuid.uuid4()}",
        bucket="buildhub",
        content_type="application/pdf",
        size=1024,
        status=FileObject.Status.READY,
    )


def _document_approval(company, project, approver, **extra) -> ConstructionDocumentApproval:
    document = ConstructionDocument.objects.create(
        company=company,
        project=project,
        document_number=f"DOC-{_tag()}",
        title="Нақшаи меъморӣ",
        status=extra.pop("document_status", DocumentStatus.UNDER_REVIEW),
    )
    revision = ConstructionDocumentRevision.objects.create(
        company=company,
        document=document,
        revision_code="A",
        file=_file(company),
        checksum="a" * 64,
        file_size=1024,
        content_type="application/pdf",
    )
    document.current_revision = revision
    document.save(update_fields=["current_revision", "updated_at"])
    extra.setdefault("decision", DocumentApprovalDecision.PENDING)
    return ConstructionDocumentApproval.objects.create(
        company=company,
        document=document,
        revision=revision,
        approver=approver,
        sequence=1,
        **extra,
    )


def _settings_row(company, project, **extra) -> ConstructionProjectSettings:
    extra.setdefault("daily_report_required", True)
    return ConstructionProjectSettings.objects.create(company=company, project=project, **extra)


def _wbs(company, project, code: str = "WBS-1") -> WorkBreakdownNode:
    return WorkBreakdownNode.objects.create(
        company=company, project=project, code=code, name="Бастаи корӣ"
    )


def _events(action: str, company=None):
    queryset = AuditEvent.objects.filter(action=action)
    if company is not None:
        queryset = queryset.filter(company=company)
    return queryset


def _notes(event: str, recipient=None):
    queryset = Notification.objects.filter(type=event)
    if recipient is not None:
        queryset = queryset.filter(recipient=recipient)
    return queryset


@pytest.fixture
def now() -> dt.datetime:
    """Лаҳзаи собит — ҳамаи муқоисаҳои сана аз ҳамин ҷо мераванд.

    *** ЧАРО НИМРӮЗИ МАҲАЛЛӢ, НА 10:00 UTC ***

    Нусхаи пешина ``timezone.now().replace(hour=10)`` соатро дар UTC мегузошт.
    Дар тирезаи 19:00–00:00 UTC (пас аз нимашаби Душанбе, UTC+5) рӯзи UTC ва
    рӯзи маҳаллӣ аз ҳам фарқ мекунанд: ``localdate(now)`` он гоҳ РӮЗИ ДИРӮЗАи
    маҳаллиро медод, дар ҳоле ки сатрҳои воқеан сохташуда (``created_at``)
    дар рӯзи нави маҳаллӣ меафтоданд. Чор тест маҳз дар CI-и соати 20:01 UTC
    афтод ва маҳаллӣ (рӯзона) ҳеҷ гоҳ такрор намешуд.

    Нимрӯзи МАҲАЛЛӢ ҳарду хосиятро кафолат медиҳад: (1) ``localdate(now)`` =
    рӯзи маҳаллии воқеӣ дар ҲАР соати иҷро; (2) ``day_start(now + 1 рӯз)``
    ҳамеша дар оянда аст, пас дафтари dedup сатрҳои имрӯз сохташударо ба
    «фардо» намебарад.
    """
    local_now = timezone.localtime(timezone.now())
    return local_now.replace(hour=12, minute=0, second=0, microsecond=0)


@pytest.fixture
def world(make_company, make_user):
    """Ду ширкати мустақил бо як лоиҳа ва як корманди фаъол дар ҳар кадом.

    Ҳар тести изолятсия маҳз ҳамин ҷуфтро истифода мебарад: ҳамон сенария дар
    ду tenant сохта мешавад ва тест талаб мекунад, ки натиҷаи онҳо сарҳадро
    убур накунад.
    """
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="beta")
    worker_a = make_user()
    worker_b = make_user()
    _member(company_a, worker_a)
    _member(company_b, worker_b)
    return {
        "a": {
            "company": company_a,
            "owner": owner_a,
            "user": worker_a,
            "project": _project(company_a),
        },
        "b": {
            "company": company_b,
            "owner": owner_b,
            "user": worker_b,
            "project": _project(company_b),
        },
    }


# =============================================================================
# 1) mark_overdue_construction_tasks
# =============================================================================
def test_overdue_task_is_marked_in_audit_and_notified(world, now):
    side = world["a"]
    task = _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) - dt.timedelta(days=2),
        responsible_user=side["user"],
    )

    result = tasks.mark_overdue_construction_tasks(now=now)

    assert result["processed"] == 1
    assert result["notified"] == 1
    event = _events(tasks.AUDIT_TASK_OVERDUE, side["company"]).get()
    assert event.entity_id == str(task.pk)
    assert event.source == "system"
    assert event.severity == "warning"
    assert event.new_values["days_overdue"] == 2
    note = _notes(tasks.NOTIFY_TASK_OVERDUE, side["user"]).get()
    assert note.data["task_id"] == str(task.pk)
    assert note.data["days_overdue"] == 2


def test_overdue_task_marking_is_idempotent(world, now):
    """Такрори иҷро тамғаи дуюм ва огоҳиномаи дуюм намесозад."""
    side = world["a"]
    _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) - dt.timedelta(days=1),
        responsible_user=side["user"],
    )

    first = tasks.mark_overdue_construction_tasks(now=now)
    second = tasks.mark_overdue_construction_tasks(now=now)

    assert first["processed"] == 1
    # Иҷрои дуюм сатрро умуман намебинад: он бо истиснои SQL аз батч мебарояд.
    assert second["scanned"] == 0
    assert second["processed"] == 0
    assert _events(tasks.AUDIT_TASK_OVERDUE).count() == 1
    assert _notes(tasks.NOTIFY_TASK_OVERDUE).count() == 1


def test_overdue_task_marking_does_not_change_status_or_version(world, now):
    """Тамға ҳолат ва ``row_version``-ро даст намезанад — ниг. docstring-и модул."""
    side = world["a"]
    task = _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) - dt.timedelta(days=3),
        responsible_user=side["user"],
    )
    version_before = task.row_version

    tasks.mark_overdue_construction_tasks(now=now)

    task.refresh_from_db()
    assert task.status == ConstructionTask.Status.IN_PROGRESS
    assert task.row_version == version_before
    assert not ConstructionStatusHistory.objects.filter(entity_id=task.pk).exists()


def test_overdue_task_is_not_marked_twice_within_the_lookback_window(world, now):
    """Кӯчонидани мӯҳлат дар ҲАМОН тиреза тамғаи дуюм намедиҳад.

    Ин рафтори ҚАСДАН аст ва аз он бармеояд, ки истиснои SQL ва калиди дафтар
    бояд як гранулярнокӣ дошта бошанд (ниг. docstring-и модул): вагарна дар
    ширкати калон сатрҳои кӯҳна тамоми батчро мехӯрданд ва вазифаи НАВ ҳеҷ гоҳ
    тамға намегирифт.
    """
    side = world["a"]
    task = _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) - dt.timedelta(days=5),
        responsible_user=side["user"],
    )
    tasks.mark_overdue_construction_tasks(now=now)

    task.planned_end_date = timezone.localdate(now) - dt.timedelta(days=1)
    task.save(update_fields=["planned_end_date", "updated_at"])
    result = tasks.mark_overdue_construction_tasks(now=now)

    assert result["scanned"] == 0
    assert _events(tasks.AUDIT_TASK_OVERDUE).count() == 1


@pytest.mark.parametrize(
    "changes",
    [
        {"status": ConstructionTask.Status.COMPLETED},
        {"status": ConstructionTask.Status.DRAFT},
        {"actual_end_date": dt.date(2020, 1, 1)},
    ],
    ids=["completed", "draft", "already-finished"],
)
def test_overdue_task_scan_skips_non_candidates(world, now, changes):
    side = world["a"]
    _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) - dt.timedelta(days=2),
        responsible_user=side["user"],
        **changes,
    )

    assert tasks.mark_overdue_construction_tasks(now=now)["scanned"] == 0


def test_overdue_task_scan_skips_future_deadline(world, now):
    side = world["a"]
    _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) + dt.timedelta(days=1),
        responsible_user=side["user"],
    )

    assert tasks.mark_overdue_construction_tasks(now=now)["scanned"] == 0


def test_overdue_task_marking_is_tenant_isolated(world, now):
    """Ҳар ширкат тамға ва огоҳиномаи ХУДРО мегирад, на ҳамсояро."""
    for side in (world["a"], world["b"]):
        _task_row(
            side["company"],
            side["project"],
            planned_end_date=timezone.localdate(now) - dt.timedelta(days=1),
            responsible_user=side["user"],
        )

    tasks.mark_overdue_construction_tasks(now=now)

    for side in (world["a"], world["b"]):
        assert _events(tasks.AUDIT_TASK_OVERDUE, side["company"]).count() == 1
        assert _notes(tasks.NOTIFY_TASK_OVERDUE, side["user"]).count() == 1
        note = _notes(tasks.NOTIFY_TASK_OVERDUE, side["user"]).get()
        assert note.company_id == side["company"].pk


def test_overdue_task_does_not_notify_a_foreign_tenant_member(world, now):
    """Масъуле, ки узви ин ширкат НЕСТ, огоҳинома намегирад.

    Нақши лоиҳавӣ ҳангоми хориҷшавии корманд худ ба худ пок намешавад, бинобар
    ин ин ҷо танҳо узвияти ФАЪОЛ дарвоза аст — вагарна огоҳинома маълумоти
    tenant-ро ба берун мебурд.
    """
    side = world["a"]
    outsider = world["b"]["user"]
    _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) - dt.timedelta(days=1),
        responsible_user=outsider,
    )

    result = tasks.mark_overdue_construction_tasks(now=now)

    # Факт сабт мешавад (он ба гиранда вобаста нест), вале огоҳинома не.
    assert result["processed"] == 1
    assert result["notified"] == 0
    assert _events(tasks.AUDIT_TASK_OVERDUE, side["company"]).get().new_values["notified"] is False
    assert Notification.objects.filter(recipient=outsider).count() == 0


# =============================================================================
# 2) notify_due_tasks
# =============================================================================
def test_due_task_notifies_responsible_and_crew(world, now, make_user):
    side = world["a"]
    crew_member = make_user()
    _member(side["company"], crew_member)
    task = _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) + dt.timedelta(days=1),
        responsible_user=side["user"],
    )
    ConstructionTaskAssignee.objects.create(company=side["company"], task=task, user=crew_member)

    result = tasks.notify_due_tasks(now=now)

    assert result["processed"] == 1
    assert result["notified"] == 2
    assert _notes(tasks.NOTIFY_TASK_DUE, side["user"]).count() == 1
    assert _notes(tasks.NOTIFY_TASK_DUE, crew_member).count() == 1
    assert _notes(tasks.NOTIFY_TASK_DUE, side["user"]).get().data["days_left"] == 1


def test_due_task_reminder_is_idempotent(world, now):
    side = world["a"]
    _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) + dt.timedelta(days=2),
        responsible_user=side["user"],
    )

    tasks.notify_due_tasks(now=now)
    second = tasks.notify_due_tasks(now=now)

    assert second["notified"] == 0
    assert _notes(tasks.NOTIFY_TASK_DUE).count() == 1


def test_due_task_reminder_is_not_repeated_on_the_next_day(world, now):
    """Ёддиҳонии «мӯҳлат наздик» ЯКБОРА аст — калид мӯҳлат аст, на рӯз."""
    side = world["a"]
    _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) + dt.timedelta(days=2),
        responsible_user=side["user"],
    )

    tasks.notify_due_tasks(now=now)
    tasks.notify_due_tasks(now=now + dt.timedelta(days=1))

    assert _notes(tasks.NOTIFY_TASK_DUE).count() == 1


def test_due_task_scan_skips_deadline_outside_the_lead_window(world, now, settings):
    settings.CONSTRUCTION_TASK_DUE_LEAD_DAYS = 2
    side = world["a"]
    _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) + dt.timedelta(days=3),
        responsible_user=side["user"],
    )

    assert tasks.notify_due_tasks(now=now)["scanned"] == 0


def test_due_task_without_recipient_writes_nothing(world, now):
    """Вазифаи бе масъул ва бе бригада ҳеҷ сатр намесозад."""
    side = world["a"]
    _task_row(
        side["company"],
        side["project"],
        planned_end_date=timezone.localdate(now) + dt.timedelta(days=1),
    )

    result = tasks.notify_due_tasks(now=now)

    assert result["scanned"] == 1
    assert result["processed"] == 0
    assert Notification.objects.count() == 0


def test_due_task_reminder_is_tenant_isolated(world, now):
    for side in (world["a"], world["b"]):
        _task_row(
            side["company"],
            side["project"],
            planned_end_date=timezone.localdate(now) + dt.timedelta(days=1),
            responsible_user=side["user"],
        )

    tasks.notify_due_tasks(now=now)

    for side in (world["a"], world["b"]):
        note = _notes(tasks.NOTIFY_TASK_DUE, side["user"]).get()
        assert note.company_id == side["company"].pk
        assert note.data["project_id"] == str(side["project"].pk)


# =============================================================================
# 3) notify_upcoming_milestones
# =============================================================================
def test_upcoming_milestone_notifies_owner_and_managers(world, now, make_user):
    side = world["a"]
    manager = make_user()
    _member(side["company"], manager)
    _role(
        side["company"],
        side["project"],
        manager,
        ConstructionRoleAssignment.Role.PROJECT_MANAGER,
    )
    milestone = _milestone(
        side["company"],
        side["project"],
        planned_date=timezone.localdate(now) + dt.timedelta(days=3),
        owner=side["user"],
    )

    result = tasks.notify_upcoming_milestones(now=now)

    assert result["notified"] == 2
    note = _notes(tasks.NOTIFY_MILESTONE_UPCOMING, manager).get()
    assert note.data["milestone_id"] == str(milestone.pk)
    assert note.data["days_left"] == 3


def test_upcoming_milestone_reminder_is_idempotent(world, now):
    side = world["a"]
    _milestone(
        side["company"],
        side["project"],
        planned_date=timezone.localdate(now) + dt.timedelta(days=1),
        owner=side["user"],
    )

    tasks.notify_upcoming_milestones(now=now)
    second = tasks.notify_upcoming_milestones(now=now)

    assert second["notified"] == 0
    assert _notes(tasks.NOTIFY_MILESTONE_UPCOMING).count() == 1


@pytest.mark.parametrize(
    "changes",
    [
        {"status": ConstructionMilestone.Status.ACHIEVED, "actual_date": dt.date(2020, 1, 1)},
        {"status": ConstructionMilestone.Status.CANCELLED},
    ],
    ids=["achieved", "cancelled"],
)
def test_upcoming_milestone_scan_skips_closed_states(world, now, changes):
    side = world["a"]
    _milestone(
        side["company"],
        side["project"],
        planned_date=timezone.localdate(now) + dt.timedelta(days=1),
        owner=side["user"],
        **changes,
    )

    assert tasks.notify_upcoming_milestones(now=now)["scanned"] == 0


def test_upcoming_milestone_reminder_is_tenant_isolated(world, now):
    for side in (world["a"], world["b"]):
        _milestone(
            side["company"],
            side["project"],
            planned_date=timezone.localdate(now) + dt.timedelta(days=1),
            owner=side["user"],
        )

    tasks.notify_upcoming_milestones(now=now)

    for side in (world["a"], world["b"]):
        assert _notes(tasks.NOTIFY_MILESTONE_UPCOMING, side["user"]).count() == 1


# =============================================================================
# 4) mark_missed_milestones
# =============================================================================
def test_missed_milestone_changes_status_and_records_history(world, now):
    side = world["a"]
    milestone = _milestone(
        side["company"],
        side["project"],
        planned_date=timezone.localdate(now) - dt.timedelta(days=2),
        owner=side["user"],
    )

    result = tasks.mark_missed_milestones(now=now)

    assert result["processed"] == 1
    milestone.refresh_from_db()
    assert milestone.status == ConstructionMilestone.Status.MISSED
    history = ConstructionStatusHistory.objects.filter(entity_id=milestone.pk).get()
    assert history.to_status == ConstructionMilestone.Status.MISSED
    assert history.reason  # гузариш ба «missed» сабаби ҲАТМӢ дорад
    note = _notes(tasks.NOTIFY_MILESTONE_MISSED, side["user"]).get()
    assert note.data["days_late"] == 2


def test_missed_milestone_marking_is_idempotent(world, now):
    """Идемпотентӣ аз ХУДИ ҳолат меояд: сатри ``missed`` дигар номзад нест."""
    side = world["a"]
    _milestone(
        side["company"],
        side["project"],
        planned_date=timezone.localdate(now) - dt.timedelta(days=1),
        owner=side["user"],
    )

    tasks.mark_missed_milestones(now=now)
    second = tasks.mark_missed_milestones(now=now)

    assert second["scanned"] == 0
    assert _notes(tasks.NOTIFY_MILESTONE_MISSED).count() == 1
    assert ConstructionStatusHistory.objects.count() == 1


def test_missed_milestone_scan_skips_recorded_actual_date(world, now):
    """Marra бо санаи воқеӣ расидааст — ҳатто агар ҳолат ҳанӯз ``planned`` бошад."""
    side = world["a"]
    _milestone(
        side["company"],
        side["project"],
        planned_date=timezone.localdate(now) - dt.timedelta(days=1),
        actual_date=timezone.localdate(now) - dt.timedelta(days=1),
        owner=side["user"],
    )

    assert tasks.mark_missed_milestones(now=now)["scanned"] == 0


def test_missed_milestone_marking_is_tenant_isolated(world, now):
    for side in (world["a"], world["b"]):
        _milestone(
            side["company"],
            side["project"],
            planned_date=timezone.localdate(now) - dt.timedelta(days=1),
            owner=side["user"],
        )

    tasks.mark_missed_milestones(now=now)

    for side in (world["a"], world["b"]):
        assert _notes(tasks.NOTIFY_MILESTONE_MISSED, side["user"]).count() == 1
        assert ConstructionStatusHistory.objects.filter(company=side["company"]).count() == 1


# =============================================================================
# 5) find_missing_daily_reports
# =============================================================================
@pytest.fixture
def daily(world, settings):
    """Як лоиҳаи ҳисоботталаб бо тирезаи ЯКРӮЗА ва тақвими ҳафтрӯза.

    Тиреза ба як рӯз кӯтоҳ карда мешавад, то тест ба рӯзи ҳафтаи иҷро вобаста
    набошад ва натиҷа ҳамеша «дирӯз» бошад.
    """
    settings.CONSTRUCTION_DAILY_REPORT_LOOKBACK_DAYS = 1
    for side in (world["a"], world["b"]):
        _settings_row(side["company"], side["project"], working_days=[0, 1, 2, 3, 4, 5, 6])
        _role(
            side["company"],
            side["project"],
            side["user"],
            ConstructionRoleAssignment.Role.FOREMAN,
        )
    return world


def test_missing_daily_report_is_marked_and_notified(daily, now):
    side = daily["a"]
    yesterday = timezone.localdate(now) - dt.timedelta(days=1)

    result = tasks.find_missing_daily_reports(now=now)

    # Ду ширкат × як рӯзи гумшуда: натиҷа ҷамъи БАТЧИ TENANT аст.
    assert result["missing_days"] == 2
    event = _events(tasks.AUDIT_DAILY_REPORT_MISSING, side["company"]).get()
    assert event.new_values["missing_date"] == yesterday.isoformat()
    note = _notes(tasks.NOTIFY_DAILY_REPORT_MISSING, side["user"]).get()
    assert note.data["missing_date"] == yesterday.isoformat()


def test_missing_daily_report_follows_the_simulated_midnight_boundary(daily):
    """Қарордоди ``now`` бояд ПУРРА бошад — ҳатто дар марзи нимашаб.

    *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД (назорати мусбат) ***

    CI run 30939681609 соати 20:01 UTC (01:01-и Душанбе) давид ва чор тести
    ин файл афтод: ``cal.today(spec)`` вақти ВОҚЕИРО мегирифт, дар ҳоле ки
    ``server_today`` аз ``moment`` меомад — ду «имрӯз»-и гуногун дар як иҷро.
    Иҷроҳои рӯзонаи маҳаллӣ инро ҳеҷ гоҳ намедиданд.

    Ин тест марзро СИМУЛЯТСИЯ мекунад: ``now`` қасдан 20:30 UTC аст, ки дар
    Душанбе 01:30-и рӯзи НАВ аст. «Дирӯз»-и дуруст рӯзи маҳаллии пешин аст.
    Бе ислоҳи ``cal.today(spec, moment)`` натиҷа ба вақти воқеии иҷро вобаста
    мешуд ва ин assert-ҳо маҳз бо ҳамон нокомии CI меафтоданд.
    """
    side = daily["a"]
    # 20:30 UTC = 01:30-и фардои маҳаллӣ (Asia/Dushanbe, UTC+5).
    utc_evening = timezone.now().replace(hour=20, minute=30, second=0, microsecond=0)
    simulated = utc_evening + dt.timedelta(days=3)
    local_today = timezone.localdate(simulated)
    assert local_today == (
        simulated.date() + dt.timedelta(days=1)
    ), "пешфарзи тест: 20:30 UTC бояд дар минтақаи маҳаллӣ рӯзи нав бошад"
    yesterday = local_today - dt.timedelta(days=1)

    result = tasks.find_missing_daily_reports(now=simulated)

    assert result["missing_days"] == 2
    event = _events(tasks.AUDIT_DAILY_REPORT_MISSING, side["company"]).get()
    assert event.new_values["missing_date"] == yesterday.isoformat()


def test_missing_daily_report_detection_is_idempotent(daily, now):
    tasks.find_missing_daily_reports(now=now)
    second = tasks.find_missing_daily_reports(now=now)

    assert second["missing_days"] == 0
    assert _events(tasks.AUDIT_DAILY_REPORT_MISSING).count() == 2  # яктоӣ барои ҳар ширкат
    assert _notes(tasks.NOTIFY_DAILY_REPORT_MISSING).count() == 2


def test_existing_daily_report_is_not_reported_as_missing(daily, now):
    side = daily["a"]
    DailySiteReport.objects.create(
        company=side["company"],
        project=side["project"],
        report_date=timezone.localdate(now) - dt.timedelta(days=1),
    )

    tasks.find_missing_daily_reports(now=now)

    assert _events(tasks.AUDIT_DAILY_REPORT_MISSING, side["company"]).count() == 0


def test_non_working_day_is_not_reported_as_missing(daily, now):
    """Рӯзи идона ҳисобот талаб намекунад — вагарна ҳар Наврӯз огоҳии бардурӯғ."""
    side = daily["a"]
    calendar = WorkingCalendar.objects.create(
        company=side["company"],
        project=side["project"],
        code=f"CAL-{_tag()}",
        name="Тақвими объект",
        working_days=[0, 1, 2, 3, 4, 5, 6],
    )
    NonWorkingDay.objects.create(
        company=side["company"],
        calendar=calendar,
        day=timezone.localdate(now) - dt.timedelta(days=1),
        name="Иди Наврӯз",
    )

    tasks.find_missing_daily_reports(now=now)

    assert _events(tasks.AUDIT_DAILY_REPORT_MISSING, side["company"]).count() == 0


def test_project_without_daily_report_policy_is_skipped(world, now, settings):
    settings.CONSTRUCTION_DAILY_REPORT_LOOKBACK_DAYS = 1
    side = world["a"]
    _settings_row(side["company"], side["project"], daily_report_required=False)

    assert tasks.find_missing_daily_reports(now=now)["scanned"] == 0


def test_missing_daily_report_detection_is_tenant_isolated(daily, now):
    tasks.find_missing_daily_reports(now=now)

    for side in (daily["a"], daily["b"]):
        event = _events(tasks.AUDIT_DAILY_REPORT_MISSING, side["company"]).get()
        assert event.new_values["project_id"] == str(side["project"].pk)
        assert _notes(tasks.NOTIFY_DAILY_REPORT_MISSING, side["user"]).count() == 1


# =============================================================================
# 6) notify_overdue_defects
# =============================================================================
def test_overdue_defect_notifies_the_assignee(world, now):
    side = world["a"]
    defect = _defect(
        side["company"],
        side["project"],
        due_date=timezone.localdate(now) - dt.timedelta(days=4),
        assigned_to=side["user"],
    )

    result = tasks.notify_overdue_defects(now=now)

    assert result["notified"] == 1
    note = _notes(tasks.NOTIFY_DEFECT_OVERDUE, side["user"]).get()
    assert note.data["defect_id"] == str(defect.pk)
    assert note.data["days_overdue"] == 4


def test_overdue_defect_falls_back_to_quality_roles(world, now, make_user):
    """Нуқси бе масъул ба назоратчии сифат меравад, на ба ҳеҷ кас."""
    side = world["a"]
    inspector = make_user()
    _member(side["company"], inspector)
    _role(
        side["company"],
        side["project"],
        inspector,
        ConstructionRoleAssignment.Role.QUALITY_INSPECTOR,
    )
    _defect(
        side["company"],
        side["project"],
        due_date=timezone.localdate(now) - dt.timedelta(days=1),
    )

    tasks.notify_overdue_defects(now=now)

    assert _notes(tasks.NOTIFY_DEFECT_OVERDUE, inspector).count() == 1


def test_overdue_defect_reminder_is_idempotent_within_the_day(world, now):
    side = world["a"]
    _defect(
        side["company"],
        side["project"],
        due_date=timezone.localdate(now) - dt.timedelta(days=1),
        assigned_to=side["user"],
    )

    tasks.notify_overdue_defects(now=now)
    second = tasks.notify_overdue_defects(now=now)

    assert second["notified"] == 0
    assert _notes(tasks.NOTIFY_DEFECT_OVERDUE).count() == 1


def test_overdue_defect_reminder_repeats_on_the_next_day(world, now):
    """Нуқси кушода ҳар рӯз ёдоварӣ мешавад — маҳз ҳамин такрор мақсад аст."""
    side = world["a"]
    _defect(
        side["company"],
        side["project"],
        due_date=timezone.localdate(now) - dt.timedelta(days=1),
        assigned_to=side["user"],
    )

    tasks.notify_overdue_defects(now=now)
    tasks.notify_overdue_defects(now=now + dt.timedelta(days=1))

    assert _notes(tasks.NOTIFY_DEFECT_OVERDUE).count() == 2


@pytest.mark.parametrize(
    "status",
    [DefectStatus.VERIFIED, DefectStatus.RESOLVED, DefectStatus.CANCELLED],
    ids=["verified", "resolved", "cancelled"],
)
def test_overdue_defect_scan_skips_statuses_without_pending_work(world, now, status):
    side = world["a"]
    extra = {}
    if status in (DefectStatus.VERIFIED, DefectStatus.RESOLVED):
        extra["resolved_at"] = now
    if status == DefectStatus.VERIFIED:
        extra["verified_at"] = now
    _defect(
        side["company"],
        side["project"],
        due_date=timezone.localdate(now) - dt.timedelta(days=1),
        assigned_to=side["user"],
        status=status,
        **extra,
    )

    assert tasks.notify_overdue_defects(now=now)["scanned"] == 0


def test_overdue_defect_reminder_is_tenant_isolated(world, now):
    for side in (world["a"], world["b"]):
        _defect(
            side["company"],
            side["project"],
            due_date=timezone.localdate(now) - dt.timedelta(days=1),
            assigned_to=side["user"],
        )

    tasks.notify_overdue_defects(now=now)

    for side in (world["a"], world["b"]):
        note = _notes(tasks.NOTIFY_DEFECT_OVERDUE, side["user"]).get()
        assert note.company_id == side["company"].pk


# =============================================================================
# 7) notify_pending_inspections
# =============================================================================
def test_pending_inspection_notifies_the_inspector(world, now):
    side = world["a"]
    inspection = _inspection(
        side["company"],
        side["project"],
        scheduled_at=now - dt.timedelta(hours=2),
        inspector=side["user"],
    )

    result = tasks.notify_pending_inspections(now=now)

    assert result["notified"] == 1
    note = _notes(tasks.NOTIFY_INSPECTION_PENDING, side["user"]).get()
    assert note.data["inspection_id"] == str(inspection.pk)
    assert note.data["is_late"] is True


def test_pending_inspection_reminder_is_idempotent_within_the_day(world, now):
    side = world["a"]
    _inspection(
        side["company"],
        side["project"],
        scheduled_at=now - dt.timedelta(hours=1),
        inspector=side["user"],
    )

    tasks.notify_pending_inspections(now=now)
    second = tasks.notify_pending_inspections(now=now)

    assert second["notified"] == 0
    assert _notes(tasks.NOTIFY_INSPECTION_PENDING).count() == 1


def test_pending_inspection_scan_skips_far_future_and_finished(world, now, settings):
    settings.CONSTRUCTION_INSPECTION_LEAD_HOURS = 12
    side = world["a"]
    _inspection(
        side["company"],
        side["project"],
        scheduled_at=now + dt.timedelta(days=3),
        inspector=side["user"],
    )
    _inspection(
        side["company"],
        side["project"],
        scheduled_at=now - dt.timedelta(hours=1),
        inspector=side["user"],
        status=InspectionStatus.PASSED,
    )

    assert tasks.notify_pending_inspections(now=now)["scanned"] == 0


def test_pending_inspection_reminder_is_tenant_isolated(world, now):
    for side in (world["a"], world["b"]):
        _inspection(
            side["company"],
            side["project"],
            scheduled_at=now - dt.timedelta(hours=1),
            inspector=side["user"],
        )

    tasks.notify_pending_inspections(now=now)

    for side in (world["a"], world["b"]):
        note = _notes(tasks.NOTIFY_INSPECTION_PENDING, side["user"]).get()
        assert note.data["project_id"] == str(side["project"].pk)


# =============================================================================
# 8) notify_pending_document_reviews
# =============================================================================
def test_pending_document_review_notifies_the_approver(world, now):
    side = world["a"]
    approval = _document_approval(side["company"], side["project"], side["user"])

    result = tasks.notify_pending_document_reviews(now=now)

    assert result["notified"] == 1
    note = _notes(tasks.NOTIFY_DOCUMENT_REVIEW_PENDING, side["user"]).get()
    assert note.data["approval_id"] == str(approval.pk)
    assert note.data["revision_id"] == str(approval.revision_id)


def test_pending_document_review_is_idempotent_within_the_day(world, now):
    side = world["a"]
    _document_approval(side["company"], side["project"], side["user"])

    tasks.notify_pending_document_reviews(now=now)
    second = tasks.notify_pending_document_reviews(now=now)

    assert second["notified"] == 0
    assert _notes(tasks.NOTIFY_DOCUMENT_REVIEW_PENDING).count() == 1


def test_pending_document_review_skips_a_superseded_revision(world, now):
    """Сатри тасдиқи ревизияи КӮҲНА ёддиҳонӣ намегирад — ниг. docstring."""
    side = world["a"]
    approval = _document_approval(side["company"], side["project"], side["user"])
    newer = ConstructionDocumentRevision.objects.create(
        company=side["company"],
        document=approval.document,
        revision_code="B",
        file=_file(side["company"]),
        checksum="b" * 64,
        file_size=2048,
        content_type="application/pdf",
    )
    document = approval.document
    document.current_revision = newer
    document.save(update_fields=["current_revision", "updated_at"])

    assert tasks.notify_pending_document_reviews(now=now)["scanned"] == 0


@pytest.mark.parametrize(
    "changes",
    [
        {"decision": DocumentApprovalDecision.APPROVED},
        {"document_status": DocumentStatus.DRAFT},
    ],
    ids=["already-decided", "not-under-review"],
)
def test_pending_document_review_scan_skips_non_candidates(world, now, changes):
    side = world["a"]
    _document_approval(side["company"], side["project"], side["user"], **changes)

    assert tasks.notify_pending_document_reviews(now=now)["scanned"] == 0


def test_pending_document_review_is_tenant_isolated(world, now):
    for side in (world["a"], world["b"]):
        _document_approval(side["company"], side["project"], side["user"])

    tasks.notify_pending_document_reviews(now=now)

    for side in (world["a"], world["b"]):
        note = _notes(tasks.NOTIFY_DOCUMENT_REVIEW_PENDING, side["user"]).get()
        assert note.company_id == side["company"].pk


# =============================================================================
# 9) refresh_construction_analytics_cache
# =============================================================================
def test_analytics_refresh_writes_a_project_snapshot(world, now):
    side = world["a"]
    _wbs(side["company"], side["project"])

    result = tasks.refresh_construction_analytics_cache(now=now)

    assert result["processed"] == 1
    assert result["snapshots"] == 1
    snapshot = ProgressSnapshot.objects.get(project=side["project"], wbs_node__isnull=True)
    assert snapshot.snapshot_date == timezone.localdate(now)


def test_analytics_refresh_is_idempotent(world, now):
    """Иҷрои дуюми ҳамон рӯз сатри дуюм намесозад — upsert аз рӯи (лоиҳа, сана)."""
    side = world["a"]
    _wbs(side["company"], side["project"])

    tasks.refresh_construction_analytics_cache(now=now)
    tasks.refresh_construction_analytics_cache(now=now)

    assert ProgressSnapshot.objects.filter(project=side["project"]).count() == 1


def test_analytics_refresh_skips_projects_without_a_wbs(world, now):
    assert tasks.refresh_construction_analytics_cache(now=now)["scanned"] == 0
    assert ProgressSnapshot.objects.count() == 0


def test_analytics_refresh_skips_inactive_projects(world, now):
    side = world["a"]
    project = _project(side["company"], status=Project.Status.COMPLETED)
    _wbs(side["company"], project, code="WBS-DONE")

    assert tasks.refresh_construction_analytics_cache(now=now)["scanned"] == 0


def test_analytics_refresh_is_tenant_isolated(world, now):
    for side in (world["a"], world["b"]):
        _wbs(side["company"], side["project"])

    tasks.refresh_construction_analytics_cache(now=now)

    for side in (world["a"], world["b"]):
        snapshot = ProgressSnapshot.objects.get(project=side["project"])
        assert snapshot.company_id == side["company"].pk


# =============================================================================
# Қарордоди Celery
# =============================================================================
#: Ном → навбат. Ном қисми ҚАРОРДОД аст: он ба паём меравад ва дар registry-и
#: worker бо ҳамин ҷустуҷӯ мешавад. Тағйири он бе навсозии
#: ``CELERY_BEAT_SCHEDULE`` job-ро хомӯшона мекушад.
EXPECTED_TASKS = {
    "apps.construction.tasks_maintenance.mark_overdue_construction_tasks": "maintenance",
    "apps.construction.tasks_maintenance.notify_due_tasks": "maintenance",
    "apps.construction.tasks_maintenance.notify_upcoming_milestones": "maintenance",
    "apps.construction.tasks_maintenance.mark_missed_milestones": "maintenance",
    "apps.construction.tasks_maintenance.find_missing_daily_reports": "maintenance",
    "apps.construction.tasks_maintenance.notify_overdue_defects": "maintenance",
    "apps.construction.tasks_maintenance.notify_pending_inspections": "maintenance",
    "apps.construction.tasks_maintenance.notify_pending_document_reviews": "maintenance",
    "apps.construction.tasks_maintenance.refresh_construction_analytics_cache": "maintenance",
}


@pytest.mark.parametrize("name,queue", sorted(EXPECTED_TASKS.items()))
def test_task_keeps_its_name_and_queue(name, queue):
    from config.celery import app

    assert name in app.tasks, (
        f"{name} дар registry нест. Агар модул аз ``tasks.py`` ошкоро import "
        "нашуда бошад, worker онро бо KeyError рад мекунад."
    )
    assert app.tasks[name].queue == queue


def test_every_task_is_exported_by_the_module():
    """Ҳар нӯҳ вазифа бояд ба номи модул дастрас бошад — рӯйхати §20."""
    for name in EXPECTED_TASKS:
        assert hasattr(tasks, name.rsplit(".", 1)[1])


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def test_resolve_moment_accepts_iso_string_from_celery():
    """Celery аргументҳоро ба JSON мебарорад — ``datetime`` то worker намерасад."""
    moment = tasks.resolve_moment("2026-03-21T08:30:00+05:00")

    assert timezone.is_aware(moment)
    assert moment.year == 2026


def test_resolve_moment_makes_naive_input_aware():
    moment = tasks.resolve_moment(dt.datetime(2026, 3, 21, 8, 30))

    assert timezone.is_aware(moment)


def test_resolve_moment_rejects_garbage():
    with pytest.raises(ValueError):
        tasks.resolve_moment("не-сана")
