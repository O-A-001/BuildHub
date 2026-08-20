"""Phase 5.9 — dashboard, analytics ва timeline-и сохтмон.

**Дар бораи ``ROOT_URLCONF``.** Ин файл URLconf-и ХУСУСӢ НАМЕСОЗАД. Ҳамаи
тестҳои HTTP роҳҳоро аз ``ROOT_URLCONF``-и ВОҚЕИИ барнома бо ``reverse()`` ва
номи роҳи router мегиранд. Сабаб: URLconf-и маҳаллӣ routing-и production-ро
пинҳон мекунад — маҳз ҳамин боис шуд, ки ҳамаи тестҳои WBS сабз буданд, дар
ҳоле ки endpoint-и воқеӣ ``AttributeError`` медод. Бо ``reverse()`` ҳар тағйири
роҳ ё номи он фавран ин ҷо сурх мешавад.

**Дар бораи ``occurred_at``/``created_at``.** Сатрҳои таърих append-only
мебошанд ва ``occurred_at`` ``auto_now_add`` дорад, бинобар ин вақти назоратӣ
бо ``queryset.update()`` гузошта мешавад — ин роҳи расмии тест аст, на убури
ҳимоя (``save()``-и такрорӣ дар ин моделҳо манъ аст).

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад: ҷудокунии tenant, иҷозат,
дурустии ҳар метрика бо рақами дастӣ ҳисобшуда, риояи ҳар филтр, БУҶЕТИ
ПУРСИШИ СОБИТ (ҳам рақами дақиқ ва ҳам «ҳаҷми дучанд — ҳамон буҷет»), кэши
tenant-aware ва тангкунии timeline аз рӯи махфияти ҳуҷҷат.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.urls import include, path, reverse
from django.utils import timezone

from apps.construction import services_analytics as analytics
from apps.construction.models import (
    ConstructionLocation,
    ConstructionProjectSettings,
    ConstructionRoleAssignment,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
from apps.construction.models_daily import (
    DailyReportEquipmentEntry,
    DailyReportIssue,
    DailyReportStatus,
    DailyReportWorkEntry,
    DailyReportWorkerEntry,
    DailySiteReport,
)
from apps.construction.models_defect import (
    ConstructionDefect,
    DefectCategory,
    DefectSeverity,
    DefectStatus,
)
from apps.construction.models_document import (
    ConstructionDocument,
    ConstructionDocumentApproval,
    ConstructionDocumentDistribution,
    ConstructionDocumentRevision,
    DocumentApprovalDecision,
    DocumentConfidentiality,
    DocumentStatus,
    DocumentTransmittal,
)
from apps.construction.models_inspection import (
    CertificateStatus,
    Inspection,
    InspectionItemResult,
    InspectionStatus,
    InspectionType,
    ItemResult,
    ItemSeverity,
    QualityCertificate,
)
from apps.construction.models_progress import (
    MeasurementUnit,
    ProgressMeasurement,
    ProgressSnapshot,
    ProgressStatus,
    ProgressUpdate,
)
from apps.construction.models_schedule import (
    ConstructionMilestone,
    ConstructionSchedule,
    ScheduleEntry,
)
from apps.construction.models_task import ConstructionTask
from apps.construction.services_rollup import count_working_days
from apps.construction.views_analytics import ANALYTICS_URLPATTERNS
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building

pytestmark = pytest.mark.django_db

# --- Роҳҳои ВОҚЕӢ аз ``ROOT_URLCONF`` (ниг. docstring-и модул) ----------------
# ``reverse()`` бо номи роҳ: агар касе роҳро иваз кунад ё сабтро бардорад,
# ин ҷо ``NoReverseMatch`` мешавад, на «сабзи бардурӯғ».
SUMMARY = reverse("construction-analytics-summary")
PROGRESS = reverse("construction-analytics-progress")
SCHEDULE = reverse("construction-analytics-schedule")
TASKS = reverse("construction-analytics-tasks")
DAILY = reverse("construction-analytics-daily-reports")
INSPECTIONS = reverse("construction-analytics-inspections")
DEFECTS = reverse("construction-analytics-defects")
DOCUMENTS = reverse("construction-analytics-documents")
TIMELINE = reverse("construction-timeline")

#: Ҳамаи ҳашт endpoint-и analytics — барои тестҳои такроршавандаи иҷозат ва
#: ҷудокунӣ. Timeline алоҳида аст: он рӯйхати саҳифабандишуда бармегардонад.
ANALYTICS_ENDPOINTS = (SUMMARY, PROGRESS, SCHEDULE, TASKS, DAILY, INSPECTIONS, DEFECTS, DOCUMENTS)

#: Рӯзҳои кории лоиҳаи тестӣ: душанбе–шанбе (меъёри минтақа).
WORKING_DAYS = frozenset({0, 1, 2, 3, 4, 5})

_SEQ = {"n": 0}


def _tag(prefix: str = "A") -> str:
    _SEQ["n"] += 1
    return f"{prefix}{_SEQ['n']:05d}"


# =============================================================================
# Ёридиҳандаҳои сохтани маълумот
# =============================================================================
def _member(company, user, role: str) -> Membership:
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, **extra) -> Project:
    tag = _tag("P")
    return Project.objects.create(company=company, name=tag, code=tag, **extra)


def _node(company, project, code, *, parent=None, node_type=None, weight="1") -> WorkBreakdownNode:
    node_path = "" if parent is None else f"{parent.path}/{parent.pk}"
    return WorkBreakdownNode.objects.create(
        company=company,
        project=project,
        parent=parent,
        code=code,
        name=code,
        path=node_path,
        depth=0 if parent is None else parent.depth + 1,
        weight=Decimal(weight),
        node_type=node_type or WorkBreakdownNode.NodeType.WORK_PACKAGE,
        status=WorkBreakdownNode.Status.ACTIVE,
    )


def _building(company, project) -> Building:
    tag = _tag("B")
    return Building.objects.create(company=company, project=project, name=tag, code=tag)


def _location(company, project, building) -> ConstructionLocation:
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.BUILDING,
        building=building,
        label=building.code,
    )


def _file(company) -> FileObject:
    tag = _tag("F")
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


def _snapshot(company, project, *, node, day, planned, actual, **extra) -> ProgressSnapshot:
    return ProgressSnapshot.objects.create(
        company=company,
        project=project,
        wbs_node=node,
        snapshot_date=day,
        method="weighted",
        planned_progress=Decimal(planned),
        actual_progress=Decimal(actual),
        variance=Decimal(actual) - Decimal(planned),
        **extra,
    )


def _touch(queryset, **fields) -> None:
    """Майдони ``auto_now_add`` -ро ба қимати назоратӣ мегузорад.

    ``save()`` дар моделҳои append-only манъ аст, бинобар ин ягона роҳи расмии
    гузоштани вақти таърихӣ дар тест ``queryset.update()`` мебошад.
    """
    queryset.update(**fields)


# =============================================================================
# Ҷаҳони тестӣ
# =============================================================================
@pytest.fixture
def world(make_company, make_user):
    """Як ширкат бо ҲАШТ домени пуркардашуда ва се сатҳи иҷозат.

    Ҳамаи санаҳо нисбат ба ``today`` ҳисоб мешаванд, то тест дар ҳар рӯзи
    иҷро ҳамон рақамҳоро диҳад.
    """
    cache.clear()
    company, owner, _ = make_company("Acme Build", slug=f"acme-{uuid.uuid4().hex[:8]}")
    engineer = make_user(f"eng-{uuid.uuid4().hex[:8]}@example.com")
    _member(company, engineer, "engineer")
    contractor = make_user(f"con-{uuid.uuid4().hex[:8]}@example.com")
    _member(company, contractor, "contractor")
    outsider = make_user(f"sale-{uuid.uuid4().hex[:8]}@example.com")
    _member(company, outsider, "sales_agent")

    now = timezone.now()
    today = timezone.localdate(now)
    project = _project(company)
    ConstructionProjectSettings.objects.create(
        company=company,
        project=project,
        working_days=sorted(WORKING_DAYS),
        daily_report_required=True,
    )

    ph1 = _node(company, project, "PH1", node_type=WorkBreakdownNode.NodeType.PHASE)
    ph2 = _node(company, project, "PH2", node_type=WorkBreakdownNode.NodeType.PHASE)
    wp1 = _node(company, project, "WP1", parent=ph1)
    wp2 = _node(company, project, "WP2", parent=ph2)
    leaf1 = _node(company, project, "L1", parent=wp1)
    leaf2 = _node(company, project, "L2", parent=wp2)

    building_a = _building(company, project)
    building_b = _building(company, project)
    loc_a = _location(company, project, building_a)
    loc_b = _location(company, project, building_b)

    # *** ЧАРО ИН ҶО ТАЪИНОТ ЛОЗИМ ШУД ***
    # Аз лаҳзаи ба кор даромадани доираи ЛОИҲА (``authz.project_scope_ids``)
    # корбари БЕ ``project.view_all`` ва БЕ ``ConstructionRoleAssignment``
    # доираи ``()`` мегирад — яъне analytics ва timeline барояш ХОЛӢ мешаванд.
    # ``engineer`` ва ``contractor`` дар ин fixture маҳз ҳамин корбаронанд ва
    # тестҳои timeline мепурсанд, ки ӯ ЧӢ-ро мебинад ва ЧӢ-ро НЕ — яъне савол
    # дар бораи қабати ИҶОЗАТ аст, на доира. Таъинот ба ЯГОНА лоиҳаи ин
    # fixture ҳамон ҳолати пештараро бармегардонад: доира ҳеҷ чизро пинҳон
    # намекунад ва тест маҳз иҷозатро месанҷад.
    for user in (engineer, contractor):
        ConstructionRoleAssignment.objects.create(
            company=company,
            project=project,
            user=user,
            role=ConstructionRoleAssignment.Role.ENGINEER
            if user is engineer
            else ConstructionRoleAssignment.Role.CONTRACTOR,
        )

    data = {
        "company": company,
        "owner": owner,
        "engineer": engineer,
        "contractor": contractor,
        "outsider": outsider,
        "project": project,
        "now": now,
        "today": today,
        "ph1": ph1,
        "ph2": ph2,
        "wp1": wp1,
        "wp2": wp2,
        "leaf1": leaf1,
        "leaf2": leaf2,
        "building_a": building_a,
        "building_b": building_b,
        "loc_a": loc_a,
        "loc_b": loc_b,
    }
    _seed_tasks(data)
    _seed_schedule(data)
    _seed_daily(data)
    _seed_inspections(data)
    _seed_defects(data)
    _seed_documents(data)
    _seed_progress(data)
    _seed_history(data)
    return data


def _seed_tasks(world) -> None:
    company, project, today = world["company"], world["project"], world["today"]
    now = world["now"]
    common = {"company": company, "project": project}
    world["task_overdue"] = ConstructionTask.objects.create(
        **common,
        title="overdue",
        status=ConstructionTask.Status.IN_PROGRESS,
        planned_end_date=today - dt.timedelta(days=5),
        responsible_user=world["engineer"],
        wbs_node=world["wp1"],
        location=world["loc_a"],
    )
    world["task_blocked"] = ConstructionTask.objects.create(
        **common,
        title="blocked",
        status=ConstructionTask.Status.BLOCKED,
        planned_end_date=today + dt.timedelta(days=5),
        wbs_node=world["wp1"],
        location=world["loc_a"],
    )
    ConstructionTask.objects.create(
        **common,
        title="completed",
        status=ConstructionTask.Status.COMPLETED,
        completed_at=now - dt.timedelta(days=3),
        wbs_node=world["wp2"],
        location=world["loc_b"],
    )
    ConstructionTask.objects.create(
        **common,
        title="verified",
        status=ConstructionTask.Status.VERIFIED,
        completed_at=now - dt.timedelta(days=2),
        verified_at=now - dt.timedelta(days=1),
        wbs_node=world["wp2"],
        location=world["loc_b"],
    )
    ConstructionTask.objects.create(
        **common, title="cancelled", status=ConstructionTask.Status.CANCELLED
    )


def _seed_schedule(world) -> None:
    company, project, today = world["company"], world["project"], world["today"]
    schedule = ConstructionSchedule.objects.create(
        company=company, project=project, status=ConstructionSchedule.Status.ACTIVE
    )
    world["schedule"] = schedule
    ScheduleEntry.objects.create(  # тамом — дар вақт
        company=company,
        schedule=schedule,
        node=world["wp1"],
        planned_start=today - dt.timedelta(days=20),
        planned_end=today - dt.timedelta(days=10),
        actual_start=today - dt.timedelta(days=20),
        actual_end=today - dt.timedelta(days=12),
    )
    ScheduleEntry.objects.create(  # тамом — 5 рӯз дер
        company=company,
        schedule=schedule,
        node=world["wp2"],
        planned_start=today - dt.timedelta(days=20),
        planned_end=today - dt.timedelta(days=10),
        actual_start=today - dt.timedelta(days=20),
        actual_end=today - dt.timedelta(days=5),
    )
    ScheduleEntry.objects.create(  # кушода — 3 рӯз мӯҳлатгузашта
        company=company,
        schedule=schedule,
        node=world["leaf1"],
        planned_start=today - dt.timedelta(days=8),
        planned_end=today - dt.timedelta(days=3),
    )
    ScheduleEntry.objects.create(  # кушода — пешгӯӣ лағжид
        company=company,
        schedule=schedule,
        node=world["leaf2"],
        planned_start=today,
        planned_end=today + dt.timedelta(days=10),
        forecast_end=today + dt.timedelta(days=15),
    )

    milestones = (
        (today - dt.timedelta(days=10), today - dt.timedelta(days=12), "achieved", False),
        (today - dt.timedelta(days=8), today - dt.timedelta(days=3), "achieved", False),
        (today - dt.timedelta(days=5), None, "missed", False),
        (today + dt.timedelta(days=5), None, "at_risk", True),
        (today + dt.timedelta(days=10), None, "planned", False),
    )
    for planned_date, actual_date, status, critical in milestones:
        ConstructionMilestone.objects.create(
            company=company,
            project=project,
            schedule=world["schedule"],
            name=_tag("M"),
            planned_date=planned_date,
            actual_date=actual_date,
            status=status,
            is_critical=critical,
            owner=world["engineer"] if status == "at_risk" else None,
        )


def _seed_daily(world) -> None:
    company, project, today = world["company"], world["project"], world["today"]
    now = world["now"]
    approved = DailySiteReport.objects.create(
        company=company,
        project=project,
        report_date=today - dt.timedelta(days=1),
        status=DailyReportStatus.APPROVED,
        author=world["engineer"],
        supervisor=world["owner"],
        submitted_at=now - dt.timedelta(hours=26),
        approved_at=now - dt.timedelta(hours=2),
        worker_count=10,
    )
    submitted = DailySiteReport.objects.create(
        company=company,
        project=project,
        report_date=today - dt.timedelta(days=2),
        status=DailyReportStatus.SUBMITTED,
        author=world["engineer"],
        submitted_at=now - dt.timedelta(hours=48),
        worker_count=8,
    )
    DailySiteReport.objects.create(
        company=company,
        project=project,
        report_date=today - dt.timedelta(days=3),
        status=DailyReportStatus.DRAFT,
    )
    DailySiteReport.objects.create(
        company=company,
        project=project,
        report_date=today - dt.timedelta(days=4),
        status=DailyReportStatus.REJECTED,
        reject_reason="бе сурат",
    )
    world["daily_approved"] = approved

    DailyReportWorkEntry.objects.create(
        company=company,
        report=approved,
        wbs_node=world["wp1"],
        location=world["loc_a"],
        description="бетонрезӣ",
        quantity=Decimal("12.000"),
        unit_of_measure="m3",
    )
    DailyReportWorkerEntry.objects.create(
        company=company, report=approved, trade="mason", count=4, hours=Decimal("8.00")
    )
    DailyReportWorkerEntry.objects.create(
        company=company, report=submitted, trade="electrician", count=2, hours=Decimal("6.00")
    )
    DailyReportEquipmentEntry.objects.create(
        company=company,
        report=approved,
        label="crane",
        hours_used=Decimal("6.00"),
        downtime_hours=Decimal("2.00"),
    )
    DailyReportIssue.objects.create(
        company=company,
        report=approved,
        severity=DailyReportIssue.Severity.CRITICAL,
        description="барқ набуд",
    )
    DailyReportIssue.objects.create(
        company=company,
        report=submitted,
        severity=DailyReportIssue.Severity.LOW,
        description="дер омаданд",
        resolved=True,
        resolved_at=now - dt.timedelta(hours=40),
    )


def _seed_inspections(world) -> None:
    company, project, today = world["company"], world["project"], world["today"]
    now = world["now"]
    Inspection.objects.create(
        company=company,
        project=project,
        location=world["loc_a"],
        title="passed",
        inspection_type=InspectionType.CONCRETE,
        status=InspectionStatus.PASSED,
        inspector=world["engineer"],
        started_at=now - dt.timedelta(hours=3),
        completed_at=now - dt.timedelta(hours=1),
    )
    failed = Inspection.objects.create(
        company=company,
        project=project,
        location=world["loc_a"],
        title="failed",
        inspection_type=InspectionType.ELECTRICAL,
        status=InspectionStatus.FAILED,
        reopened_count=1,
    )
    Inspection.objects.create(
        company=company,
        project=project,
        location=world["loc_b"],
        title="conditional",
        inspection_type=InspectionType.FINISHING,
        status=InspectionStatus.CONDITIONAL,
        conditions_due_at=now - dt.timedelta(hours=1),
    )
    Inspection.objects.create(
        company=company,
        project=project,
        title="scheduled",
        inspection_type=InspectionType.STRUCTURAL,
        status=InspectionStatus.SCHEDULED,
    )
    world["inspection_failed"] = failed

    InspectionItemResult.objects.create(
        company=company,
        inspection=failed,
        item_key="A",
        title="сипари барқ",
        is_critical=True,
        result=ItemResult.FAIL,
        severity=ItemSeverity.CRITICAL,
        corrective_action_required=True,
    )
    InspectionItemResult.objects.create(
        company=company, inspection=failed, item_key="B", title="заминкунӣ", result=ItemResult.PASS
    )
    InspectionItemResult.objects.create(
        company=company,
        inspection=failed,
        item_key="C",
        title="кабел",
        result=ItemResult.NOT_CHECKED,
    )

    QualityCertificate.objects.create(
        company=company,
        project=project,
        number=_tag("CERT"),
        issuer="Лаборатория",
        issue_date=today - dt.timedelta(days=100),
        expires_at=today - dt.timedelta(days=1),
        status=CertificateStatus.ISSUED,
    )
    QualityCertificate.objects.create(
        company=company,
        project=project,
        number=_tag("CERT"),
        issuer="Нозирот",
        issue_date=today - dt.timedelta(days=30),
        expires_at=today + dt.timedelta(days=10),
        status=CertificateStatus.ISSUED,
    )
    QualityCertificate.objects.create(
        company=company,
        project=project,
        number=_tag("CERT"),
        issuer="Дохилӣ",
        issue_date=today,
        status=CertificateStatus.DRAFT,
    )
    QualityCertificate.objects.create(
        company=company,
        project=project,
        number=_tag("CERT"),
        issuer="Бекоршуда",
        issue_date=today - dt.timedelta(days=5),
        status=CertificateStatus.REVOKED,
        revoked_at=world["now"],
    )


def _seed_defects(world) -> None:
    company, project, today = world["company"], world["project"], world["today"]
    now = world["now"]
    world["defect_critical"] = ConstructionDefect.objects.create(
        company=company,
        project=project,
        location=world["loc_a"],
        short_code=_tag("D"),
        title="тарқиши девор",
        category=DefectCategory.STRUCTURAL,
        severity=DefectSeverity.CRITICAL,
        status=DefectStatus.OPEN,
        due_date=today - dt.timedelta(days=2),
        detected_at=now - dt.timedelta(days=3),
    )
    ConstructionDefect.objects.create(
        company=company,
        project=project,
        location=world["loc_a"],
        short_code=_tag("D"),
        title="ранг",
        category=DefectCategory.FINISHING,
        severity=DefectSeverity.HIGH,
        status=DefectStatus.ASSIGNED,
        assigned_to=world["engineer"],
        due_date=today + dt.timedelta(days=5),
        detected_at=now - dt.timedelta(days=2),
    )
    ConstructionDefect.objects.create(
        company=company,
        project=project,
        location=world["loc_b"],
        short_code=_tag("D"),
        title="лаппиш",
        category=DefectCategory.FINISHING,
        severity=DefectSeverity.LOW,
        status=DefectStatus.VERIFIED,
        detected_at=now - dt.timedelta(hours=48),
        resolved_at=now - dt.timedelta(hours=24),
        verified_at=now - dt.timedelta(hours=12),
    )
    ConstructionDefect.objects.create(
        company=company,
        project=project,
        location=world["loc_b"],
        short_code=_tag("D"),
        title="радшуда",
        category=DefectCategory.ELECTRICAL,
        severity=DefectSeverity.MEDIUM,
        status=DefectStatus.REJECTED,
        detected_at=now - dt.timedelta(days=1),
        reopened_count=2,
    )


def _seed_documents(world) -> None:
    company, project, today = world["company"], world["project"], world["today"]
    now = world["now"]
    under_review = ConstructionDocument.objects.create(
        company=company,
        project=project,
        location=world["loc_a"],
        document_number=_tag("DOC"),
        title="нақшаи ошёна",
        status=DocumentStatus.UNDER_REVIEW,
        author=world["engineer"],
    )
    issued = ConstructionDocument.objects.create(
        company=company,
        project=project,
        location=world["loc_a"],
        document_number=_tag("DOC"),
        title="нақшаи фундамент",
        status=DocumentStatus.ISSUED,
        effective_date=today - dt.timedelta(days=10),
    )
    ConstructionDocument.objects.create(
        company=company,
        project=project,
        document_number=_tag("DOC"),
        title="нусхаи кӯҳна",
        status=DocumentStatus.SUPERSEDED,
    )
    confidential = ConstructionDocument.objects.create(
        company=company,
        project=project,
        document_number=_tag("DOC"),
        title="шартнома",
        status=DocumentStatus.DRAFT,
        confidentiality=DocumentConfidentiality.CONFIDENTIAL,
    )
    restricted = ConstructionDocument.objects.create(
        company=company,
        project=project,
        document_number=_tag("DOC"),
        title="усули корӣ",
        status=DocumentStatus.DRAFT,
        confidentiality=DocumentConfidentiality.RESTRICTED,
    )

    rev_issued = _revision(company, issued)
    rev_review = _revision(company, under_review)
    rev_confidential = _revision(company, confidential)
    issued.current_revision = rev_issued
    issued.save(update_fields=["current_revision"])

    transmittal = DocumentTransmittal.objects.create(
        company=company,
        project=project,
        transmittal_number=_tag("TR"),
        subject="нақшаи фундамент",
        due_date=today - dt.timedelta(days=1),
        issued_at=now - dt.timedelta(hours=48),
    )
    ConstructionDocumentDistribution.objects.create(
        company=company,
        transmittal=transmittal,
        document=issued,
        revision=rev_issued,
        recipient=world["engineer"],
        issued_at=now - dt.timedelta(hours=48),
    )
    ConstructionDocumentDistribution.objects.create(
        company=company,
        transmittal=transmittal,
        document=issued,
        revision=rev_issued,
        recipient=world["contractor"],
        issued_at=now - dt.timedelta(hours=48),
        acknowledged_at=now - dt.timedelta(hours=24),
    )

    decided = ConstructionDocumentApproval.objects.create(
        company=company,
        document=issued,
        revision=rev_issued,
        approver=world["owner"],
        decision=DocumentApprovalDecision.APPROVED,
        decided_at=now - dt.timedelta(hours=1),
    )
    _touch(
        ConstructionDocumentApproval.objects.filter(pk=decided.pk),
        created_at=now - dt.timedelta(hours=3),
    )
    ConstructionDocumentApproval.objects.create(
        company=company,
        document=under_review,
        revision=rev_review,
        approver=world["engineer"],
        decision=DocumentApprovalDecision.PENDING,
    )

    world.update(
        {
            "doc_under_review": under_review,
            "doc_issued": issued,
            "doc_confidential": confidential,
            "doc_restricted": restricted,
            "rev_issued": rev_issued,
            "rev_review": rev_review,
            "rev_confidential": rev_confidential,
        }
    )


def _revision(company, document) -> ConstructionDocumentRevision:
    return ConstructionDocumentRevision.objects.create(
        company=company,
        document=document,
        revision_code=_tag("R"),
        file=_file(company),
        checksum="b" * 32,
        file_size=2048,
        content_type="application/pdf",
    )


def _seed_progress(world) -> None:
    company, project, today = world["company"], world["project"], world["today"]
    now = world["now"]
    latest = today - dt.timedelta(days=1)
    _snapshot(
        company,
        project,
        node=None,
        day=latest,
        planned="50.00",
        actual="40.00",
        at_risk=True,
        schedule_delay_days=3,
    )
    _snapshot(
        company, project, node=None, day=today - dt.timedelta(days=5), planned="30", actual="25"
    )
    _snapshot(company, project, node=world["ph1"], day=latest, planned="60", actual="55")
    _snapshot(company, project, node=world["ph2"], day=latest, planned="40", actual="25")
    _snapshot(company, project, node=world["wp1"], day=latest, planned="60", actual="50")
    _snapshot(company, project, node=world["wp2"], day=latest, planned="40", actual="30")

    ProgressUpdate.objects.create(
        company=company,
        project=project,
        wbs_node=world["wp1"],
        location=world["loc_a"],
        percent=Decimal("50.00"),
        status=ProgressStatus.APPROVED,
        reported_at=now - dt.timedelta(days=1),
        approved_at=now - dt.timedelta(days=1),
    )
    ProgressMeasurement.objects.create(
        company=company,
        project=project,
        wbs_node=world["wp2"],
        location=world["loc_b"],
        unit=MeasurementUnit.CUBIC_METER,
        planned_quantity=Decimal("100"),
        completed_quantity=Decimal("30"),
        previous_quantity=Decimal("0"),
        increment=Decimal("30"),
        cumulative=Decimal("30"),
        status=ProgressStatus.APPROVED,
        measured_at=now - dt.timedelta(days=1),
        approved_at=now - dt.timedelta(days=1),
    )


def _seed_history(world) -> None:
    company, project = world["company"], world["project"]
    now = world["now"]
    rows = [
        ("construction_task", world["task_overdue"].pk, "planned", "in_progress", 5),
        ("construction_defect", world["defect_critical"].pk, "", "open", 4),
        ("construction_document", world["doc_confidential"].pk, "", "draft", 3),
        ("construction_document", world["doc_restricted"].pk, "", "draft", 2),
        ("construction_document_revision", world["rev_review"].pk, "", "issued", 1),
        ("construction_document_revision", world["rev_confidential"].pk, "", "issued", 6),
        ("daily_report", world["daily_approved"].pk, "submitted", "approved", 7),
    ]
    created = []
    for entity_type, entity_id, from_status, to_status, hours in rows:
        row = ConstructionStatusHistory.objects.create(
            company=company,
            project=project,
            entity_type=entity_type,
            entity_id=entity_id,
            from_status=from_status,
            to_status=to_status,
            changed_by=world["engineer"],
        )
        _touch(
            ConstructionStatusHistory.objects.filter(pk=row.pk),
            occurred_at=now - dt.timedelta(hours=hours),
        )
        created.append(row)
    world["history"] = created


@pytest.fixture
def rival(make_company, make_user):
    """Ширкати ДИГАР бо маълумоти шабеҳ — барои ҳар тести ҷудокунӣ."""
    company, owner, _ = make_company("Rival", slug=f"rival-{uuid.uuid4().hex[:8]}")
    now = timezone.now()
    today = timezone.localdate(now)
    project = _project(company)
    ConstructionProjectSettings.objects.create(
        company=company, project=project, working_days=sorted(WORKING_DAYS)
    )
    node = _node(company, project, "RPH", node_type=WorkBreakdownNode.NodeType.PHASE)
    building = _building(company, project)
    location = _location(company, project, building)
    data = {
        "company": company,
        "owner": owner,
        "project": project,
        "node": node,
        "building": building,
        "location": location,
        "now": now,
        "today": today,
    }
    for index in range(3):
        ConstructionTask.objects.create(
            company=company,
            project=project,
            title=f"rival-{index}",
            status=ConstructionTask.Status.IN_PROGRESS,
            planned_end_date=today - dt.timedelta(days=10),
            wbs_node=node,
            location=location,
        )
        ConstructionDefect.objects.create(
            company=company,
            project=project,
            location=location,
            short_code=_tag("RD"),
            title=f"rival-defect-{index}",
            severity=DefectSeverity.CRITICAL,
            status=DefectStatus.OPEN,
            due_date=today - dt.timedelta(days=1),
            detected_at=now - dt.timedelta(days=1),
        )
        Inspection.objects.create(
            company=company,
            project=project,
            title=f"rival-insp-{index}",
            inspection_type=InspectionType.CONCRETE,
            status=InspectionStatus.FAILED,
        )
        ConstructionDocument.objects.create(
            company=company,
            project=project,
            document_number=_tag("RDOC"),
            title=f"rival-doc-{index}",
            status=DocumentStatus.UNDER_REVIEW,
        )
        DailySiteReport.objects.create(
            company=company,
            project=project,
            report_date=today - dt.timedelta(days=index + 1),
            status=DailyReportStatus.APPROVED,
        )
        ConstructionMilestone.objects.create(
            company=company,
            project=project,
            name=f"rival-m-{index}",
            planned_date=today - dt.timedelta(days=1),
            status="missed",
        )
        ConstructionStatusHistory.objects.create(
            company=company,
            project=project,
            entity_type="construction_task",
            entity_id=uuid.uuid4(),
            to_status="in_progress",
        )
    _snapshot(company, project, node=None, day=today, planned="90", actual="90")
    _snapshot(company, project, node=node, day=today, planned="90", actual="90")
    return data


def _query(world, **kwargs) -> analytics.AnalyticsQuery:
    """``AnalyticsQuery``-и сатҳи service бо ҳамон лаҳзаи ҷаҳони тестӣ."""
    return analytics.build_query(world["company"], now=world["now"], **kwargs)


# =============================================================================
# 1. Ҷудокунии tenant
# =============================================================================
@pytest.mark.isolation
def test_every_metric_ignores_other_tenant_rows(world, rival):
    """Маълумоти ширкати дигар ба ҳеҷ рақами ҳашт endpoint намедарояд."""
    query = _query(world)
    assert analytics.tasks(query)["total"] == 5
    assert analytics.defects(query)["total"] == 4
    assert analytics.inspections(query)["total"] == 4
    assert analytics.documents(query)["total"] == 5
    assert analytics.daily_reports(query)["total"] == 4
    assert analytics.schedule(query)["milestones"]["total"] == 5
    assert analytics.progress(query)["projects"] == 1
    assert analytics.summary(query)["tasks"]["total"] == 5


@pytest.mark.isolation
def test_rival_sees_only_its_own_rows(world, rival):
    """Ҳамон санҷиш аз тарафи муқобил: ширкати дуюм ҷаҳони аввалро намебинад."""
    query = analytics.build_query(rival["company"], now=rival["now"])
    assert analytics.tasks(query)["total"] == 3
    assert analytics.defects(query)["total"] == 3
    assert analytics.progress(query)["projects"] == 1
    assert analytics.progress(query)["actual"] == "90.00"


@pytest.mark.isolation
def test_api_never_leaks_other_tenant(world, rival, auth_client):
    client = auth_client(world["owner"], world["company"])
    payload = client.get(TASKS).json()
    assert payload["total"] == 5
    timeline = client.get(TIMELINE).json()
    assert timeline["count"] == len(world["history"])


@pytest.mark.isolation
def test_foreign_filter_reference_returns_404(world, rival, auth_client):
    """ID-и лоиҳа/бино/гиреҳи ширкати бегона 404 медиҳад, на ҷавоби холӣ."""
    client = auth_client(world["owner"], world["company"])
    assert client.get(f"{TASKS}?project={rival['project'].pk}").status_code == 404
    assert client.get(f"{TASKS}?building={rival['building'].pk}").status_code == 404
    assert client.get(f"{TASKS}?phase={rival['node'].pk}").status_code == 404
    assert client.get(f"{DEFECTS}?work_package={rival['node'].pk}").status_code == 404
    assert client.get(f"{SUMMARY}?manager={rival['owner'].pk}").status_code == 404
    assert client.get(f"{TASKS}?project={uuid.uuid4()}").status_code == 404


# =============================================================================
# 2. Иҷозат
# =============================================================================
@pytest.mark.security
@pytest.mark.parametrize("url", [*ANALYTICS_ENDPOINTS, TIMELINE])
def test_endpoint_requires_construction_view(world, auth_client, url):
    """Корбари бе ``construction.view`` 403-и ошкоро мегирад."""
    client = auth_client(world["outsider"], world["company"])
    response = client.get(url)
    assert response.status_code == 403
    assert response.json()["error"]["details"]["required_permission"] == "construction.view"


@pytest.mark.security
@pytest.mark.parametrize("url", [*ANALYTICS_ENDPOINTS, TIMELINE])
def test_view_permission_is_enough(world, auth_client, url):
    """Пудратчӣ танҳо ``construction.view`` дорад ва ҳамин кофист."""
    client = auth_client(world["contractor"], world["company"])
    assert client.get(url).status_code == 200


@pytest.mark.security
@pytest.mark.parametrize("url", [*ANALYTICS_ENDPOINTS, TIMELINE])
def test_anonymous_is_rejected(world, api, url):
    assert api.get(url).status_code == 401


# =============================================================================
# 3. Пешрафт
# =============================================================================
def test_progress_uses_latest_snapshot_per_project(world):
    """Ҷамъ аз сурати ОХИРИН меояд, на аз миёнаи тамоми таърих."""
    result = analytics.progress(_query(world))
    assert result["projects"] == 1
    assert result["planned"] == "50.00"
    assert result["actual"] == "40.00"
    assert result["variance"] == "-10.00"
    assert result["average_delay_days"] == "3.00"
    assert result["at_risk_projects"] == 1
    assert result["stale_projects"] == 0


def test_progress_trend_is_chronological(world):
    result = analytics.progress(_query(world))
    trend = result["trend"]
    assert [row["date"] for row in trend] == [
        world["today"] - dt.timedelta(days=5),
        world["today"] - dt.timedelta(days=1),
    ]
    assert trend[0]["actual"] == "25.00"
    assert trend[1]["actual"] == "40.00"
    assert trend[1]["projects"] == 1


def test_progress_by_phase_only_uses_phase_nodes(world):
    """Дар тақсимоти марҳила танҳо гиреҳҳои ``node_type=phase`` мебошанд."""
    result = analytics.progress(_query(world))
    assert [row["code"] for row in result["by_phase"]] == ["PH1", "PH2"]
    assert result["by_phase"][0]["actual"] == "55.00"
    assert result["by_phase"][1]["variance"] == "-15.00"


def test_progress_by_building_uses_location_links(world):
    """Бино танҳо аз ``ConstructionLocation``-и сатрҳои пешрафт пайванд мешавад."""
    result = analytics.progress(_query(world))
    rows = {row["building_id"]: row for row in result["by_building"]}
    assert rows[str(world["building_a"].pk)]["actual"] == "50.00"
    assert rows[str(world["building_a"].pk)]["node_count"] == 1
    assert rows[str(world["building_b"].pk)]["actual"] == "30.00"


def test_progress_by_building_is_weighted_by_node_weight(world):
    """Ду гиреҳи вазни гуногун дар як бино — миёнаи ВАЗНДОР, на оддӣ."""
    heavy = _node(world["company"], world["project"], "HEAVY", parent=world["ph1"], weight="3")
    _snapshot(
        world["company"],
        world["project"],
        node=heavy,
        day=world["today"] - dt.timedelta(days=1),
        planned="100",
        actual="90",
    )
    ProgressUpdate.objects.create(
        company=world["company"],
        project=world["project"],
        wbs_node=heavy,
        location=world["loc_a"],
        percent=Decimal("90.00"),
        status=ProgressStatus.APPROVED,
        reported_at=world["now"],
        approved_at=world["now"],
    )
    rows = {row["building_id"]: row for row in analytics.progress(_query(world))["by_building"]}
    # (50 × 1 + 90 × 3) / 4 = 80.00 — миёнаи оддӣ 70.00 медод.
    assert rows[str(world["building_a"].pk)]["actual"] == "80.00"
    assert rows[str(world["building_a"].pk)]["node_count"] == 2


def test_progress_empty_scope_returns_zeros_not_history(world, make_company):
    """Набудани сурат ноль медиҳад — на тамоми таърих (доми ``Q()``-и холӣ)."""
    company, _owner, _ = make_company("Empty", slug=f"empty-{uuid.uuid4().hex[:8]}")
    result = analytics.progress(analytics.build_query(company))
    assert result["projects"] == 0
    assert result["actual"] == "0.00"
    assert result["trend"] == []
    assert result["by_phase"] == []
    assert result["by_building"] == []


# =============================================================================
# 4. Ҷадвал
# =============================================================================
def test_schedule_entry_metrics(world):
    result = analytics.schedule(_query(world))["entries"]
    assert result["total"] == 4
    assert result["completed"] == 2
    assert result["on_time"] == 1
    assert result["finished_late"] == 1
    assert result["overdue"] == 1
    assert result["at_risk"] == 1
    assert result["not_started"] == 2
    assert result["on_time_rate"] == "0.5000"
    assert result["average_finish_delay_days"] == "5.00"
    assert result["average_overdue_days"] == "3.00"
    # Миёнаи ВАЗНДОРИ ду гурӯҳ: (5×1 + 3×1) / 2 = 4.00.
    assert result["average_delay_days"] == "4.00"


def test_schedule_milestone_metrics(world):
    result = analytics.schedule(_query(world))["milestones"]
    assert result["total"] == 5
    assert result["achieved"] == 2
    assert result["missed"] == 1
    assert result["at_risk"] == 1
    assert result["planned"] == 1
    assert result["critical_open"] == 1
    assert result["completion_rate"] == "0.6667"
    assert result["on_time_rate"] == "0.5000"
    assert result["average_delay_days"] == "5.00"


def test_schedule_at_risk_excludes_already_overdue(world):
    """``at_risk`` ҳушдор аст: сатри мӯҳлатгузашта дигар «дар хатар» нест."""
    result = analytics.schedule(_query(world))["entries"]
    assert result["at_risk"] + result["overdue"] == 2


# =============================================================================
# 5. Вазифаҳо
# =============================================================================
def test_task_metrics(world):
    result = analytics.tasks(_query(world))
    assert result["total"] == 5
    assert result["by_status"]["in_progress"] == 1
    assert result["by_status"]["blocked"] == 1
    assert result["by_status"]["cancelled"] == 1
    assert result["open"] == 2
    assert result["overdue"] == 1
    assert result["blocked"] == 1
    assert result["unassigned"] == 1
    # (completed 1 + verified 1) / (total 5 − cancelled 1) = 0.5000
    assert result["completion_rate"] == "0.5000"
    assert result["average_verification_hours"] == "24.00"


def test_task_overdue_ignores_date_window(world):
    """``overdue`` snapshot аст — тирезаи сана онро пинҳон намекунад."""
    future = world["today"] + dt.timedelta(days=1)
    result = analytics.tasks(_query(world, date_from=future, date_to=future))
    assert result["overdue"] == 1
    assert result["created_in_period"] == 0


def test_task_verification_hours_is_null_without_data(world, make_company):
    company, _owner, _ = make_company("NoTasks", slug=f"nt-{uuid.uuid4().hex[:8]}")
    result = analytics.tasks(analytics.build_query(company))
    assert result["average_verification_hours"] is None
    assert result["completion_rate"] == "0.0000"


# =============================================================================
# 6. Ҳисоботи рӯзона
# =============================================================================
def test_daily_report_status_and_hours(world):
    result = analytics.daily_reports(_query(world))
    assert result["total"] == 4
    assert result["by_status"] == {
        "draft": 1,
        "submitted": 1,
        "approved": 1,
        "rejected": 1,
        "reopened": 0,
    }
    assert result["submitted"] == 2
    assert result["submission_rate"] == "0.5000"
    assert result["approval_rate"] == "0.5000"
    assert result["average_approval_hours"] == "24.00"
    # 4 × 8 + 2 × 6 = 44 соат-одам; сарлавҳаҳо 10 + 8 = 18 нафар.
    assert result["worker_hours"] == "44.00"
    assert result["worker_count_detailed"] == 6
    assert result["worker_count_reported"] == 18
    assert result["equipment_hours"] == "6.00"
    assert result["equipment_downtime_hours"] == "2.00"
    assert result["issues_total"] == 2
    assert result["issues_unresolved"] == 1
    assert result["issues_critical"] == 1


def test_daily_report_missing_days_uses_working_calendar(world):
    result = analytics.daily_reports(_query(world))
    end = world["today"]
    start = end - dt.timedelta(days=analytics.DEFAULT_MISSING_WINDOW_DAYS - 1)
    expected = count_working_days(start, end, WORKING_DAYS)
    assert result["missing_window_from"] == start
    assert result["missing_window_to"] == end
    assert result["expected_report_days"] == expected
    assert result["reported_days"] == 4
    assert result["missing_days"] == expected - 4
    assert result["missing_by_project"][0]["project_id"] == str(world["project"].pk)


def test_daily_report_missing_skips_projects_without_requirement(world):
    """Лоиҳаи бе ``daily_report_required`` «фаромӯшшуда» надорад."""
    ConstructionProjectSettings.objects.filter(project=world["project"]).update(
        daily_report_required=False
    )
    result = analytics.daily_reports(_query(world))
    assert result["expected_report_days"] == 0
    assert result["missing_days"] == 0
    assert result["missing_by_project"] == []


def test_daily_report_child_tables_are_not_double_counted(world):
    """Ҷамъи коргар ва техника бо JOIN-и муштарак чанд баробар намешавад."""
    DailyReportEquipmentEntry.objects.create(
        company=world["company"],
        report=world["daily_approved"],
        label="excavator",
        hours_used=Decimal("4.00"),
        downtime_hours=Decimal("0.00"),
    )
    result = analytics.daily_reports(_query(world))
    assert result["worker_hours"] == "44.00"
    assert result["equipment_hours"] == "10.00"
    assert result["equipment_entries"] == 2


# =============================================================================
# 7. Санҷишҳо
# =============================================================================
def test_inspection_rates_use_decided_denominator(world):
    """Санҷиши ``scheduled`` ба махраҷи ``pass_rate`` намедарояд."""
    result = analytics.inspections(_query(world))
    assert result["total"] == 4
    assert result["decided"] == 3
    assert result["pass_rate"] == "0.3333"
    assert result["fail_rate"] == "0.3333"
    assert result["conditional_rate"] == "0.3333"


def test_inspection_repeat_and_critical(world):
    result = analytics.inspections(_query(world))
    assert result["repeat_count"] == 1
    assert result["repeat_rate"] == "0.2500"
    assert result["average_reopened"] == "0.25"
    assert result["overdue_conditions"] == 1
    assert result["average_duration_hours"] == "2.00"
    assert result["items_checked"] == 2
    assert result["items_failed"] == 1
    assert result["item_fail_rate"] == "0.5000"
    assert result["critical_failures"] == 1
    assert result["inspections_with_critical_failure"] == 1
    assert result["corrective_actions_required"] == 1


def test_certificate_expiry_is_computed_not_stored(world):
    """``expired`` аз ``expires_at`` ҳисоб мешавад — модел чунин ҳолат надорад."""
    result = analytics.inspections(_query(world))["certificates"]
    assert result == {
        "total": 4,
        "draft": 1,
        "issued": 2,
        "revoked": 1,
        "expired": 1,
        "expiring_soon": 1,
    }


# =============================================================================
# 8. Нуқсҳо
# =============================================================================
def test_defect_metrics(world):
    result = analytics.defects(_query(world))
    assert result["total"] == 4
    assert result["open"] == 2
    assert result["closed"] == 2
    assert result["overdue"] == 1
    assert result["critical_open"] == 1
    assert result["unassigned"] == 1
    assert result["by_severity"] == {"low": 1, "medium": 1, "high": 1, "critical": 1}
    assert result["reopened_count"] == 1
    assert result["reopen_rate"] == "0.2500"
    assert result["average_resolution_hours"] == "24.00"
    assert result["average_verification_hours"] == "12.00"


def test_defect_breakdowns(world):
    result = analytics.defects(_query(world))
    categories = {row["code"]: row for row in result["by_category"]}
    assert categories["finishing"]["total"] == 2
    assert categories["structural"]["critical"] == 1
    assert result["by_category"][0]["code"] == "finishing"  # аз рӯи шумора тартиб

    locations = {row["location_id"]: row for row in result["by_location"]}
    assert locations[str(world["loc_a"].pk)]["total"] == 2
    assert locations[str(world["loc_a"].pk)]["open"] == 2
    assert locations[str(world["loc_b"].pk)]["open"] == 0


# =============================================================================
# 9. Ҳуҷҷатҳо
# =============================================================================
def test_document_metrics(world):
    result = analytics.documents(_query(world))
    assert result["total"] == 5
    assert result["by_status"]["under_review"] == 1
    assert result["by_status"]["issued"] == 1
    assert result["by_status"]["superseded"] == 1
    assert result["by_status"]["draft"] == 2
    assert result["pending_review"] == 1
    assert result["without_revision"] == 4


def test_document_distribution_and_approval_metrics(world):
    result = analytics.documents(_query(world))
    assert result["distributions"] == {
        "total": 2,
        "issued": 2,
        "acknowledged": 1,
        "unacknowledged": 1,
        "overdue_acknowledgement": 1,
        "acknowledgement_rate": "0.5000",
        "average_acknowledgement_hours": "24.00",
    }
    assert result["approvals"]["total"] == 2
    assert result["approvals"]["pending"] == 1
    assert result["approvals"]["approved"] == 1
    assert result["approvals"]["average_decision_hours"] == "2.00"


def test_document_endpoint_reports_both_kinds_of_expiry(world):
    """«Мӯҳлат» дар домени ҳуҷҷат ду маъно дорад — ҳарду ошкоро оварда мешаванд."""
    result = analytics.documents(_query(world))
    assert result["distributions"]["overdue_acknowledgement"] == 1
    assert result["certificates"]["expired"] == 1
    assert result["certificates"]["expiring_soon"] == 1


# =============================================================================
# 10. Ҷамъбаст ва кэш
# =============================================================================
def test_summary_combines_all_domains(world):
    result = analytics.summary(_query(world))
    assert result["progress"]["actual"] == "40.00"
    assert result["progress"]["at_risk_projects"] == 1
    assert result["schedule"]["achieved"] == 2
    assert result["schedule"]["completion_rate"] == "0.6667"
    assert result["tasks"]["overdue"] == 1
    assert result["tasks"]["completion_rate"] == "0.5000"
    assert result["daily_reports"]["approved"] == 1
    assert result["inspections"]["pass_rate"] == "0.3333"
    assert result["defects"]["critical_open"] == 1
    assert result["documents"]["unacknowledged"] == 1
    assert result["documents"]["expired_certificates"] == 1
    assert result["cached"] is False


def test_summary_cache_key_is_tenant_scoped(world, rival):
    """Ду ширкат бо филтри ЯКХЕЛА ҳеҷ гоҳ ба як калид намерасанд."""
    left = analytics.summary_cache_key(_query(world))
    right = analytics.summary_cache_key(analytics.build_query(rival["company"], now=world["now"]))
    assert left != right
    assert str(world["company"].pk) in left
    assert str(rival["company"].pk) in right


def test_summary_second_call_comes_from_cache(world, django_assert_num_queries):
    cache.clear()
    query = _query(world)
    first = analytics.summary(query, use_cache=True)
    assert first["cached"] is False
    with django_assert_num_queries(0):
        second = analytics.summary(query, use_cache=True)
    assert second["cached"] is True
    assert second["tasks"] == first["tasks"]


def test_cached_summary_never_crosses_tenants(world, rival):
    """Кэши ширкати аввал ба ҷавоби ширкати дуюм намедарояд."""
    cache.clear()
    mine = analytics.summary(_query(world), use_cache=True)
    theirs = analytics.summary(
        analytics.build_query(rival["company"], now=world["now"]), use_cache=True
    )
    assert mine["tasks"]["total"] == 5
    assert theirs["tasks"]["total"] == 3
    assert theirs["cached"] is False


def test_summary_cache_key_changes_with_filters(world):
    plain = analytics.summary_cache_key(_query(world))
    filtered = analytics.summary_cache_key(_query(world, project=world["project"]))
    assert plain != filtered


# =============================================================================
# 11. Филтрҳо
# =============================================================================
def test_project_filter_narrows_every_domain(world):
    other = _project(world["company"])
    ConstructionTask.objects.create(
        company=world["company"], project=other, title="other", status="in_progress"
    )
    assert analytics.tasks(_query(world))["total"] == 6
    assert analytics.tasks(_query(world, project=other))["total"] == 1
    assert analytics.tasks(_query(world, project=world["project"]))["total"] == 5


def test_building_filter_applies_where_expressible(world):
    result = analytics.tasks(_query(world, building=world["building_a"]))
    assert result["total"] == 2
    assert analytics.defects(_query(world, building=world["building_b"]))["total"] == 2
    assert analytics.inspections(_query(world, building=world["building_a"]))["total"] == 2


def test_building_filter_is_echoed_even_when_not_expressible(world):
    """Marra ҷойгиршавӣ надорад — филтр татбиқ намешавад, вале ошкор мемонад."""
    result = analytics.schedule(_query(world, building=world["building_a"]))
    assert result["milestones"]["total"] == 5
    assert result["filters"]["building"] == str(world["building_a"].pk)


def test_phase_filter_covers_the_whole_subtree(world):
    """Филтри марҳила ҳамаи наслҳоро мегирад — на танҳо фарзандони бевосита."""
    assert analytics.tasks(_query(world, phase=world["ph1"]))["total"] == 2
    assert analytics.tasks(_query(world, phase=world["ph2"]))["total"] == 2
    assert analytics.schedule(_query(world, phase=world["ph1"]))["entries"]["total"] == 2


def test_work_package_filter_narrows_further(world):
    assert analytics.tasks(_query(world, work_package=world["wp1"]))["total"] == 2
    assert analytics.tasks(_query(world, work_package=world["leaf1"]))["total"] == 0


def test_phase_and_work_package_intersect(world):
    """Ду филтри WBS ҲАМЗАМОН татбиқ мешаванд (буриш, на иттиҳод)."""
    result = analytics.tasks(_query(world, phase=world["ph1"], work_package=world["wp2"]))
    assert result["total"] == 0


def test_manager_filter_uses_each_subject_own_field(world):
    engineer = world["engineer"]
    assert analytics.tasks(_query(world, manager=engineer))["total"] == 1
    assert analytics.defects(_query(world, manager=engineer))["total"] == 1
    assert analytics.inspections(_query(world, manager=engineer))["total"] == 1
    # Ҳисоботи рӯзона ҳам муаллиф ва ҳам сарпарастро мегирад.
    assert analytics.daily_reports(_query(world, manager=engineer))["total"] == 2
    assert analytics.daily_reports(_query(world, manager=world["owner"]))["total"] == 1


def test_status_filter_applies_only_to_matching_vocabulary(world):
    """``status=passed`` вазифаҳоро ба ноль табдил НАМЕДИҲАД."""
    passed = _query(world, status="passed")
    assert analytics.inspections(passed)["total"] == 1
    assert analytics.tasks(passed)["total"] == 5
    blocked = _query(world, status="blocked")
    assert analytics.tasks(blocked)["total"] == 1
    assert analytics.inspections(blocked)["total"] == 4


def test_severity_filter_applies_only_to_matching_vocabulary(world):
    critical = _query(world, severity="critical")
    assert analytics.defects(critical)["total"] == 1
    assert analytics.daily_reports(critical)["issues_total"] == 1
    high = _query(world, severity="high")
    assert analytics.defects(high)["total"] == 1
    # ``high`` дар луғати банди санҷиш нест — филтр татбиқ намешавад.
    assert analytics.inspections(high)["items_checked"] == 2


def test_date_window_anchors_on_domain_specific_field(world):
    today = world["today"]
    window = {"date_from": today - dt.timedelta(days=2), "date_to": today}
    assert analytics.daily_reports(_query(world, **window))["total"] == 2
    assert analytics.defects(_query(world, **window))["total"] == 3
    assert analytics.progress(_query(world, **window))["planned"] == "50.00"


def test_date_window_excludes_older_snapshots_from_trend(world):
    today = world["today"]
    result = analytics.progress(
        _query(world, date_from=today - dt.timedelta(days=2), date_to=today)
    )
    assert [row["date"] for row in result["trend"]] == [today - dt.timedelta(days=1)]


def test_invalid_filter_values_are_rejected(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    assert client.get(f"{TASKS}?status=nonsense").status_code == 400
    assert client.get(f"{DEFECTS}?severity=nonsense").status_code == 400
    assert client.get(f"{TASKS}?date_from=2026-05-05&date_to=2026-05-01").status_code == 400
    assert client.get(f"{TIMELINE}?entity_type=nonsense").status_code == 400


def test_filters_are_echoed_in_every_response(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    response = client.get(f"{TASKS}?project={world['project'].pk}&status=blocked")
    assert response.status_code == 200
    body = response.json()
    assert body["filters"]["project"] == str(world["project"].pk)
    assert body["filters"]["status"] == "blocked"
    assert body["filters"]["building"] is None


# =============================================================================
# 12. Timeline
# =============================================================================
def test_timeline_returns_events_newest_first(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    body = client.get(TIMELINE).json()
    assert body["count"] == 7
    occurred = [row["occurred_at"] for row in body["results"]]
    assert occurred == sorted(occurred, reverse=True)
    assert body["results"][0]["entity_type"] == "construction_document_revision"


def test_timeline_exposes_actor_without_extra_queries(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    row = client.get(TIMELINE).json()["results"][0]
    assert row["changed_by"] == str(world["engineer"].pk)
    assert row["changed_by_name"]


@pytest.mark.security
def test_timeline_hides_confidential_document_events(world, auth_client):
    """Пудратчӣ рӯйдоди ҳуҷҷати махфӣ ва маҳдудро НАМЕбинад."""
    client = auth_client(world["contractor"], world["company"])
    body = client.get(TIMELINE).json()
    ids = {row["entity_id"] for row in body["results"]}
    assert str(world["doc_confidential"].pk) not in ids
    assert str(world["doc_restricted"].pk) not in ids
    assert str(world["rev_confidential"].pk) not in ids
    # Ревизияи ҳуҷҷати ``internal`` ҳамоно дида мешавад.
    assert str(world["rev_review"].pk) in ids
    assert body["count"] == 4


@pytest.mark.security
def test_timeline_manage_permission_unlocks_restricted_only(world, auth_client):
    """Муҳандис ``manage`` дорад: маҳдудро мебинад, махфиро не."""
    client = auth_client(world["engineer"], world["company"])
    ids = {row["entity_id"] for row in client.get(TIMELINE).json()["results"]}
    assert str(world["doc_restricted"].pk) in ids
    assert str(world["doc_confidential"].pk) not in ids
    assert str(world["rev_confidential"].pk) not in ids


def test_timeline_filters(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    task_id = world["task_overdue"].pk
    by_type = client.get(f"{TIMELINE}?entity_type=construction_task").json()
    assert by_type["count"] == 1
    assert by_type["results"][0]["entity_id"] == str(task_id)

    by_entity = client.get(f"{TIMELINE}?entity_id={task_id}").json()
    assert by_entity["count"] == 1

    by_status = client.get(f"{TIMELINE}?status=approved").json()
    assert by_status["count"] == 1
    assert by_status["results"][0]["entity_type"] == "daily_report"

    by_actor = client.get(f"{TIMELINE}?manager={world['engineer'].pk}").json()
    assert by_actor["count"] == 7

    by_project = client.get(f"{TIMELINE}?project={world['project'].pk}").json()
    assert by_project["count"] == 7


def test_timeline_date_window(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    today = world["today"]
    response = client.get(f"{TIMELINE}?date_from={today}&date_to={today}")
    assert response.status_code == 200
    # Ҳамаи рӯйдодҳо дар ҳафт соати охиранд — вале агар имрӯз пас аз нимишаб
    # оғоз шуда бошад, як қисми онҳо ба дирӯз меафтад. Санҷиши устувор: ҳеҷ
    # рӯйдоди берун аз тиреза бармегардад.
    for row in response.json()["results"]:
        assert row["occurred_at"][:10] == today.isoformat()


def test_timeline_is_paginated(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    body = client.get(f"{TIMELINE}?page_size=2").json()
    assert len(body["results"]) == 2
    assert body["count"] == 7
    assert body["next"]


# =============================================================================
# 13. Буҷети пурсиш — ҳеҷ N+1
# =============================================================================
@pytest.mark.parametrize(
    ("name", "budget"),
    [
        ("summary", 10),
        ("progress", 6),
        ("schedule", 2),
        ("tasks", 2),
        ("daily_reports", 6),
        ("inspections", 3),
        ("defects", 3),
        ("documents", 4),
    ],
)
def test_query_budget_is_exact(world, django_assert_num_queries, name, budget):
    """Ҳар endpoint буҷети ДАҚИҚ ва ҳуҷҷатгузоришуда дорад."""
    compute = getattr(analytics, name)
    query = _query(world)
    with django_assert_num_queries(budget):
        compute(query)


@pytest.mark.parametrize(
    "name",
    [
        "summary",
        "progress",
        "schedule",
        "tasks",
        "daily_reports",
        "inspections",
        "defects",
        "documents",
    ],
)
def test_query_budget_does_not_grow_with_data(world, django_assert_num_queries, name):
    """Ҳаҷми дучанди маълумот буҷетро тағйир НАМЕДИҲАД — санҷиши аслии N+1."""
    compute = getattr(analytics, name)
    baseline = _capture_queries(compute, _query(world))
    _double_the_world(world)
    with django_assert_num_queries(baseline):
        compute(_query(world))


def _capture_queries(compute, query) -> int:
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    with CaptureQueriesContext(connection) as captured:
        compute(query)
    return len(captured)


def _double_the_world(world) -> None:
    """Лоиҳаи дуюми пурра — ҳамон сохтор, вале сатрҳои нав."""
    company, today, now = world["company"], world["today"], world["now"]
    project = _project(company)
    ConstructionProjectSettings.objects.create(
        company=company,
        project=project,
        working_days=sorted(WORKING_DAYS),
        daily_report_required=True,
    )
    phase = _node(company, project, "XPH", node_type=WorkBreakdownNode.NodeType.PHASE)
    package = _node(company, project, "XWP", parent=phase)
    building = _building(company, project)
    location = _location(company, project, building)
    schedule = ConstructionSchedule.objects.create(company=company, project=project)
    document = ConstructionDocument.objects.create(
        company=company,
        project=project,
        document_number=_tag("XDOC"),
        title="нусхаи иловагӣ",
        status=DocumentStatus.UNDER_REVIEW,
    )
    for index in range(4):
        # Ҳар такрор ревизия ва transmittal-и ХУДРО мегирад: тақсимот дар доираи
        # (transmittal, ҳуҷҷат, гиранда) ва тасдиқ дар доираи (ревизия,
        # тасдиқкунанда) ягона мебошанд.
        revision = _revision(company, document)
        transmittal = DocumentTransmittal.objects.create(
            company=company,
            project=project,
            transmittal_number=_tag("XTR"),
            subject=f"иловагӣ {index}",
        )
        ConstructionTask.objects.create(
            company=company,
            project=project,
            title=f"extra-{index}",
            status=ConstructionTask.Status.IN_PROGRESS,
            planned_end_date=today - dt.timedelta(days=1),
            wbs_node=package,
            location=location,
            responsible_user=world["engineer"],
        )
        ScheduleEntry.objects.create(
            company=company,
            schedule=schedule,
            node=package if index == 0 else _node(company, project, f"XN{index}", parent=phase),
            planned_start=today - dt.timedelta(days=10),
            planned_end=today - dt.timedelta(days=2),
        )
        ConstructionMilestone.objects.create(
            company=company,
            project=project,
            name=f"extra-m-{index}",
            planned_date=today - dt.timedelta(days=1),
            status="missed",
        )
        report = DailySiteReport.objects.create(
            company=company,
            project=project,
            report_date=today - dt.timedelta(days=index + 1),
            status=DailyReportStatus.APPROVED,
            submitted_at=now - dt.timedelta(hours=30),
            approved_at=now - dt.timedelta(hours=2),
        )
        DailyReportWorkerEntry.objects.create(
            company=company, report=report, trade="helper", count=2, hours=Decimal("7.00")
        )
        DailyReportEquipmentEntry.objects.create(
            company=company, report=report, label=f"mixer-{index}", hours_used=Decimal("3.00")
        )
        DailyReportIssue.objects.create(
            company=company, report=report, description=f"монеа {index}"
        )
        inspection = Inspection.objects.create(
            company=company,
            project=project,
            location=location,
            title=f"extra-i-{index}",
            inspection_type=InspectionType.CONCRETE,
            status=InspectionStatus.PASSED,
        )
        InspectionItemResult.objects.create(
            company=company,
            inspection=inspection,
            item_key=f"K{index}",
            title="банд",
            result=ItemResult.PASS,
        )
        QualityCertificate.objects.create(
            company=company,
            project=project,
            number=_tag("XCERT"),
            issuer="Лаборатория",
            issue_date=today - dt.timedelta(days=10),
            status=CertificateStatus.ISSUED,
        )
        ConstructionDefect.objects.create(
            company=company,
            project=project,
            location=location,
            short_code=_tag("XD"),
            title=f"extra-d-{index}",
            severity=DefectSeverity.HIGH,
            status=DefectStatus.OPEN,
            detected_at=now - dt.timedelta(days=1),
        )
        ConstructionDocumentDistribution.objects.create(
            company=company,
            transmittal=transmittal,
            document=document,
            revision=revision,
            recipient=world["engineer"] if index % 2 else world["contractor"],
            issued_at=now - dt.timedelta(hours=10),
        )
        ConstructionDocumentApproval.objects.create(
            company=company,
            document=document,
            revision=revision,
            approver=world["engineer"] if index % 2 else world["contractor"],
            sequence=index + 1,
            decision=DocumentApprovalDecision.PENDING,
        )
        _snapshot(
            company,
            project,
            node=None if index == 0 else _node(company, project, f"XS{index}", parent=phase),
            day=today - dt.timedelta(days=1),
            planned="70",
            actual="60",
        )
        ProgressUpdate.objects.create(
            company=company,
            project=project,
            wbs_node=package,
            location=location,
            percent=Decimal("60.00"),
            status=ProgressStatus.APPROVED,
            reported_at=now,
            approved_at=now,
        )


def test_timeline_page_is_a_single_query(world, auth_client, django_assert_num_queries):
    """Саҳифаи timeline бо ``select_related`` ЯК пурсиши маълумот мебарад."""
    client = auth_client(world["owner"], world["company"])
    warm = client.get(TIMELINE)
    assert warm.status_code == 200

    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    with CaptureQueriesContext(connection) as captured:
        client.get(TIMELINE)
    history_queries = [
        entry["sql"] for entry in captured if "construction_status_history" in entry["sql"]
    ]
    # Як пурсиш барои ``count`` ва як барои саҳифа — ва ҳеҷ пурсиш барои ҳар сатр.
    assert len(history_queries) == 2


# =============================================================================
# 14. Қарордоди API
# =============================================================================
@pytest.mark.api
@pytest.mark.parametrize("url", ANALYTICS_ENDPOINTS)
def test_endpoints_return_envelope(world, auth_client, url):
    client = auth_client(world["owner"], world["company"])
    body = client.get(url).json()
    assert "generated_at" in body
    assert "filters" in body
    assert body["date_from"] is None
    assert body["date_to"] is None


@pytest.mark.api
def test_summary_endpoint_reports_cache_state(world, auth_client):
    cache.clear()
    client = auth_client(world["owner"], world["company"])
    assert client.get(SUMMARY).json()["cached"] is False
    assert client.get(SUMMARY).json()["cached"] is True


@pytest.mark.api
def test_decimal_values_are_exact_strings(world, auth_client):
    """Ҳар рақами ҳисобшуда САТРИ дақиқ аст, на float-и мудаввар."""
    client = auth_client(world["owner"], world["company"])
    body = client.get(PROGRESS).json()
    assert body["planned"] == "50.00"
    assert isinstance(body["variance"], str)
    tasks_body = client.get(TASKS).json()
    assert tasks_body["completion_rate"] == "0.5000"
    assert isinstance(tasks_body["average_verification_hours"], str)


# =============================================================================
# 15. Routing-и ВОҚЕӢ
# =============================================================================
@pytest.mark.api
def test_analytics_routes_resolve_in_the_real_urlconf():
    """Ҳар нӯҳ роҳ дар ``ROOT_URLCONF``-и production мавҷуд ва ҳамон view аст.

    Ин камбудиро мегирад, ки ``ANALYTICS_URLPATTERNS`` дар модул мавҷуд бошад,
    вале дар ``apps/construction/urls.py`` сабт нашуда монад: он гоҳ ҳамаи
    тестҳои HTTP-и боло 404 мегирифтанд ва сабабаш фавран аён мешавад.
    """
    from django.urls import resolve

    expected = {str(entry.pattern): entry.callback for entry in ANALYTICS_URLPATTERNS}
    for url in (*ANALYTICS_ENDPOINTS, TIMELINE):
        match = resolve(url)
        suffix = url.removeprefix("/api/v1/construction/")
        assert suffix in expected, f"роҳи {url} дар ANALYTICS_URLPATTERNS нест"
        assert match.func.cls is expected[suffix].cls


@pytest.mark.api
def test_schema_for_analytics_routes_has_no_warnings():
    """Нӯҳ роҳи нав бояд БЕ ягон огоҳии drf-spectacular тавлид шаванд.

    Генератор ТАНҲО бо роҳҳои ин домен сохта мешавад, на бо ``ROOT_URLCONF``-и
    пурра: вагарна ин тест аз огоҳиҳои домени ҳамсоя меафтод ва сигнали худро
    гум мекард. Ин ҷудокунӣ БЕХАТАР аст, зеро худи васлшавии роҳҳо дар
    ``test_analytics_routes_resolve_in_the_real_urlconf`` (болотар) ва дар
    гейти ``tests/test_construction_routing.py`` санҷида мешавад — ҳамон ҷо
    ``ANALYTICS_URLPATTERNS`` бо ``ROOT_URLCONF``-и воқеӣ муқоиса мешавад.
    """
    from drf_spectacular.drainage import GENERATOR_STATS
    from drf_spectacular.generators import SchemaGenerator

    GENERATOR_STATS.reset()
    generator = SchemaGenerator(
        patterns=[path("api/v1/construction/", include(ANALYTICS_URLPATTERNS))]
    )
    schema = generator.get_schema(request=None, public=True)
    problems = sorted({**GENERATOR_STATS._warn_cache, **GENERATOR_STATS._error_cache})
    assert problems == [], " | ".join(problems)
    assert "/api/v1/construction/analytics/summary/" in schema["paths"]
    assert "/api/v1/construction/timeline/" in schema["paths"]
