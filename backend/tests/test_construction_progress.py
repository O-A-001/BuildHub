"""Phase 5.5 — пешрафт, ченкунӣ, далел ва ҷамъбаст (rollup).

**Дар бораи ``ROOT_URLCONF``.** Ин файл URLconf-и ХУСУСИ худро НАМЕСОЗАД.
Ҳамаи роҳҳо аз ``ROOT_URLCONF``-и ВОҚЕИИ барнома (``config.urls`` →
``apps.common.api.urls_v1`` → ``apps.construction.urls``) бо ``reverse``
гирифта мешаванд. Сабаб: URLconf-и маҳаллӣ роҳи воқеиро иваз мекард ва тестҳо
сабз мемонданд, ҳатто вақте ки endpoint дар production меафтод (маҳз ҳамин
дар домени WBS рӯй дод). ``reverse`` бо ``basename``-и router кор мекунад —
агар роҳе ном иваз кунад ё нест шавад, ин файл ФАВРАН сурх мешавад.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад: ҷудокунии tenant, иҷозат,
version-и кӯҳна, матритсаи гузариш, леджери бозгардонӣ, идемпотентӣ, ҳисоби
детерминистии Decimal, буҷети пурсиш ва сиёсати PRIVATE будани далел.
"""

from __future__ import annotations

import datetime as dt
import re
import uuid
from decimal import Decimal

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.construction import models_progress
from apps.construction import services_progress as services
from apps.construction import services_rollup as rollup
from apps.construction.models import (
    ConstructionLocation,
    ConstructionProjectSettings,
    ConstructionRoleAssignment,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
from apps.construction.models_progress import (
    MeasurementUnit,
    ProgressApproval,
    ProgressEvidence,
    ProgressMeasurement,
    ProgressMethod,
    ProgressSnapshot,
    ProgressStatus,
    ProgressUpdate,
)
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building

pytestmark = pytest.mark.django_db

# --- Роҳҳо аз URLconf-и ВОҚЕӢ (ниг. docstring-и модул) ------------------------
#
# Ҳеҷ роҳ дастӣ навишта намешавад: ҳама аз ``reverse`` бо ҳамон ``basename``-е
# меоянд, ки ``apps/construction/urls.py`` сабт кардааст. Агар префикс ё номи
# action иваз шавад, ин ҷо ``NoReverseMatch`` мебарояд — на «сабзи бардурӯғ».


def UPDATES() -> str:
    """``/api/v1/construction/progress-updates/``"""
    return reverse("construction-progress-update-list")


def UPDATE(pk, action: str | None = None) -> str:
    """Сатри алоҳидаи эълон ё action-и он (``submit``/``approve``/…)."""
    name = "construction-progress-update-" + (action or "detail")
    return reverse(name, args=[pk])


def MEASUREMENTS() -> str:
    """``/api/v1/construction/measurements/``"""
    return reverse("construction-measurement-list")


def MEASUREMENT(pk, action: str | None = None) -> str:
    name = "construction-measurement-" + (action or "detail")
    return reverse(name, args=[pk])


def EVIDENCE() -> str:
    """``/api/v1/construction/progress-evidence/``"""
    return reverse("construction-progress-evidence-list")


def EVIDENCE_ITEM(pk, action: str | None = None) -> str:
    name = "construction-progress-evidence-" + (action or "detail")
    return reverse(name, args=[pk])


def PROJECT_PROGRESS(project_id) -> str:
    """Роҳи лоиҳа-scoped, ки дар ``urls.py`` бо ``path()`` васл шудааст."""
    return reverse("construction-project-progress", args=[project_id])


def PROJECT_SNAPSHOTS(project_id) -> str:
    """GET → ``snapshots``, POST → ``capture_snapshot`` (ҳамон як роҳ)."""
    return reverse("construction-project-progress-snapshots", args=[project_id])


#: Callable-и иҷозат барои даъватҳои мустақими service дар тестҳо.
def ALLOW(_code: str) -> bool:
    return True


def DENY(_code: str) -> bool:
    return False


_SEQ = {"n": 0}


# --- ёридиҳандаҳо ------------------------------------------------------------
def _tag() -> str:
    _SEQ["n"] += 1
    return f"P{_SEQ['n']:04d}"


def _project(company, **extra) -> Project:
    tag = _tag()
    defaults = {
        "planned_start_date": dt.date(2026, 1, 5),
        "planned_completion_date": dt.date(2026, 12, 31),
    }
    defaults.update(extra)
    return Project.objects.create(company=company, name=tag, code=tag, **defaults)


def _settings(project, **extra) -> ConstructionProjectSettings:
    return ConstructionProjectSettings.objects.create(
        company=project.company, project=project, **extra
    )


def _node(company, project, code: str, *, parent=None, weight="1", **extra) -> WorkBreakdownNode:
    path = "" if parent is None else f"{parent.path}/{parent.pk}"
    depth = 0 if parent is None else parent.depth + 1
    return WorkBreakdownNode.objects.create(
        company=company,
        project=project,
        parent=parent,
        code=code,
        name=code,
        path=path,
        depth=depth,
        weight=Decimal(weight),
        status=extra.pop("status", WorkBreakdownNode.Status.ACTIVE),
        **extra,
    )


def _building(company, project) -> Building:
    tag = _tag()
    return Building.objects.create(company=company, project=project, name=tag, code=tag)


def _location(company, project, building) -> ConstructionLocation:
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.BUILDING,
        building=building,
        label=building.code,
    )


def _member(company, user, role: str) -> Membership:
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _declare(company, project, node, percent, actor, *, approve: bool = True) -> ProgressUpdate:
    """Эълони пешрафтро месозад ва (бо нобаёнӣ) то тасдиқ мебарад."""
    row = services.record_progress_update(
        company=company, project=project, wbs_node=node, actor=actor, percent=percent
    )
    if not approve:
        return row
    row = services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.SUBMITTED,
        expected_version=row.row_version,
        actor=actor,
        has_permission=ALLOW,
    )
    return services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.APPROVED,
        expected_version=row.row_version,
        actor=actor,
        has_permission=ALLOW,
    )


def _measure(
    company,
    project,
    node,
    *,
    planned,
    completed,
    actor,
    approve: bool = True,
    unit: str = MeasurementUnit.CUBIC_METER,
    **extra,
) -> ProgressMeasurement:
    row, _created = services.record_measurement(
        company=company,
        project=project,
        wbs_node=node,
        unit=unit,
        planned_quantity=Decimal(planned),
        completed_quantity=Decimal(completed),
        actor=actor,
        has_permission=ALLOW,
        **extra,
    )
    if not approve:
        return row
    row = services.transition_measurement(
        instance=row,
        to_status=ProgressStatus.SUBMITTED,
        expected_version=row.row_version,
        actor=actor,
        has_permission=ALLOW,
    )
    return services.transition_measurement(
        instance=row,
        to_status=ProgressStatus.APPROVED,
        expected_version=row.row_version,
        actor=actor,
        has_permission=ALLOW,
    )


@pytest.fixture
def world(make_company, make_user):
    """Ширкат, лоиҳа, дарахти сесатҳа ва се корбар бо се сатҳи иҷозат."""
    company, owner, _ = make_company("Acme Build", slug=f"acme-{uuid.uuid4().hex[:8]}")
    project = _project(company)
    settings_row = _settings(project)
    root = _node(company, project, "R", node_type=WorkBreakdownNode.NodeType.PHASE)
    wp1 = _node(company, project, "WP1", parent=root)
    wp2 = _node(company, project, "WP2", parent=root)
    leaves = {
        "t1": _node(company, project, "T1", parent=wp1),
        "t2": _node(company, project, "T2", parent=wp1),
        "t3": _node(company, project, "T3", parent=wp2),
        "t4": _node(company, project, "T4", parent=wp2),
    }
    engineer = make_user(f"eng-{uuid.uuid4().hex[:8]}@example.com")
    _member(company, engineer, "engineer")
    viewer = make_user(f"con-{uuid.uuid4().hex[:8]}@example.com")
    _member(company, viewer, "contractor")
    # Ҳарду ``project.view_all`` надоранд — бе таъиноти лоиҳа доираашон ``()``
    # мешавад ва ҳатто GET-и ҷамъбасти лоиҳа 404 медиҳад. Тестҳо саволи
    # ИҶОЗАТро мепурсанд, бинобар ин доира кушода мешавад.
    for user, role in (
        (engineer, ConstructionRoleAssignment.Role.ENGINEER),
        (viewer, ConstructionRoleAssignment.Role.CONTRACTOR),
    ):
        ConstructionRoleAssignment.objects.create(
            company=company, project=project, user=user, role=role
        )
    return {
        "company": company,
        "owner": owner,
        "engineer": engineer,
        "viewer": viewer,
        "project": project,
        "settings": settings_row,
        "root": root,
        "wp1": wp1,
        "wp2": wp2,
        **leaves,
    }


# =============================================================================
# 1. Ҷудокунии tenant
# =============================================================================
@pytest.mark.isolation
def test_foreign_progress_update_returns_404(world, make_company, auth_client, make_user):
    other_company, other_owner, _ = make_company("Other", slug=f"other-{uuid.uuid4().hex[:8]}")
    other_project = _project(other_company)
    other_node = _node(other_company, other_project, "X1")
    foreign = _declare(other_company, other_project, other_node, "40", other_owner)

    client = auth_client(world["owner"], world["company"])
    assert client.get(UPDATE(foreign.pk)).status_code == 404


@pytest.mark.isolation
def test_foreign_measurement_returns_404(world, make_company, auth_client):
    other_company, other_owner, _ = make_company("Other", slug=f"other-{uuid.uuid4().hex[:8]}")
    other_project = _project(other_company)
    other_node = _node(other_company, other_project, "X2")
    foreign = _measure(
        other_company, other_project, other_node, planned="10", completed="5", actor=other_owner
    )

    client = auth_client(world["owner"], world["company"])
    assert client.get(MEASUREMENT(foreign.pk)).status_code == 404


@pytest.mark.isolation
def test_random_uuid_returns_404(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    assert client.get(UPDATE(uuid.uuid4())).status_code == 404


@pytest.mark.isolation
def test_list_never_shows_other_tenant_rows(world, make_company, auth_client):
    other_company, other_owner, _ = make_company("Other", slug=f"other-{uuid.uuid4().hex[:8]}")
    other_project = _project(other_company)
    other_node = _node(other_company, other_project, "X3")
    _declare(other_company, other_project, other_node, "77", other_owner)
    _declare(world["company"], world["project"], world["t1"], "10", world["owner"])

    client = auth_client(world["owner"], world["company"])
    body = client.get(UPDATES()).json()
    percents = {item["percent"] for item in body["results"]}
    assert percents == {"10.00"}


@pytest.mark.isolation
def test_create_with_cross_tenant_node_is_rejected(world, make_company, auth_client):
    other_company, _owner, _ = make_company("Other", slug=f"other-{uuid.uuid4().hex[:8]}")
    other_project = _project(other_company)
    other_node = _node(other_company, other_project, "X4")

    client = auth_client(world["owner"], world["company"])
    resp = client.post(
        UPDATES(), {"wbs_node": str(other_node.pk), "percent": "10.00"}, format="json"
    )
    # Гиреҳи tenant-и дигар умуман дар queryset нест — маълумоти он ошкор
    # намешавад, дархост дар қабати санҷиш меафтад.
    assert resp.status_code == 400


@pytest.mark.isolation
def test_service_rejects_node_from_another_project(world):
    other_project = _project(world["company"])
    with pytest.raises(err.WbsNodeNotFound) as excinfo:
        services.record_progress_update(
            company=world["company"],
            project=other_project,
            wbs_node=world["t1"],
            actor=world["owner"],
            percent="10",
        )
    assert excinfo.value.details["reason"] == "other_project"


@pytest.mark.isolation
def test_location_from_another_project_is_invalid(world):
    other_project = _project(world["company"])
    building = _building(world["company"], other_project)
    location = _location(world["company"], other_project, building)
    with pytest.raises(err.ConstructionLocationInvalid):
        services.record_progress_update(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            actor=world["owner"],
            percent="10",
            location=location,
        )


# =============================================================================
# 2. Иҷозатҳо
# =============================================================================
@pytest.mark.security
def test_view_only_role_cannot_create_update(world, auth_client):
    client = auth_client(world["viewer"], world["company"])
    resp = client.post(UPDATES(), {"wbs_node": str(world["t1"].pk), "percent": "5"}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.manage"


@pytest.mark.security
def test_view_only_role_can_list(world, auth_client):
    client = auth_client(world["viewer"], world["company"])
    assert client.get(UPDATES()).status_code == 200


@pytest.mark.security
def test_manage_role_cannot_approve(world, auth_client):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["engineer"], approve=False
    )
    row = services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.SUBMITTED,
        expected_version=row.row_version,
        actor=world["engineer"],
        has_permission=ALLOW,
    )
    client = auth_client(world["engineer"], world["company"])
    resp = client.post(
        UPDATE(row.pk, "approve"), {"expected_version": row.row_version}, format="json"
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.approve"


@pytest.mark.security
def test_service_blocks_approval_without_permission(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["engineer"], approve=False
    )
    row = services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.SUBMITTED,
        expected_version=row.row_version,
        actor=world["engineer"],
        has_permission=ALLOW,
    )
    with pytest.raises(err.PermissionDenied) as excinfo:
        services.transition_progress_update(
            instance=row,
            to_status=ProgressStatus.APPROVED,
            expected_version=row.row_version,
            actor=world["engineer"],
            has_permission=DENY,
        )
    assert excinfo.value.details["required_permission"] == "construction.approve"


@pytest.mark.security
def test_reverse_requires_approve_permission(world):
    row = _declare(world["company"], world["project"], world["t1"], "30", world["owner"])
    with pytest.raises(err.PermissionDenied) as excinfo:
        services.reverse_progress_update(
            instance=row,
            expected_version=row.row_version,
            reason="хато",
            actor=world["engineer"],
            has_permission=DENY,
        )
    assert excinfo.value.details["required_permission"] == "construction.approve"


# =============================================================================
# 3. Optimistic locking
# =============================================================================
def test_stale_version_on_approve_returns_409(world, auth_client):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    client = auth_client(world["owner"], world["company"])
    resp = client.post(
        UPDATE(row.pk, "submit"), {"expected_version": row.row_version}, format="json"
    )
    assert resp.status_code == 200
    # Version-и кӯҳна: сатр аллакай бо ``submit`` як қадам пеш рафт.
    stale = client.post(
        UPDATE(row.pk, "approve"), {"expected_version": row.row_version}, format="json"
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "stale_version"


def test_missing_expected_version_is_rejected(world, auth_client):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    client = auth_client(world["owner"], world["company"])
    resp = client.post(UPDATE(row.pk, "submit"), {}, format="json")
    assert resp.status_code == 400


def test_stale_version_on_edit_raises(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    with pytest.raises(err.StaleVersion):
        services.edit_progress_update(
            instance=row, expected_version=row.row_version + 5, actor=world["owner"], percent="40"
        )


def test_stale_version_on_measurement_transition_raises(world):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="10",
        actor=world["owner"],
        approve=False,
    )
    with pytest.raises(err.StaleVersion):
        services.transition_measurement(
            instance=row,
            to_status=ProgressStatus.SUBMITTED,
            expected_version=row.row_version + 3,
            actor=world["owner"],
            has_permission=ALLOW,
        )


# =============================================================================
# 4. Матритсаи гузариш
# =============================================================================
#
# *** ЧАРО ҶАДВАЛИ ДАСТӢ, НА IMPORT АЗ SERVICE ***
#
# Тесте, ки матритсаро аз худи реализатсия мегирад, ҳеҷ чизро санҷида
# наметавонад: ҳар тағйир — ҳатто тағйири хатогӣ — «дуруст» баромада мемонад.
# Бинобар ин ҷадвали зерин ДАСТӢ навишта шудааст ва аз ``services_progress``
# ВОРИД НАМЕШАВАД. Агар касе матритсаи service-ро иваз кунад, ин тест сурх
# мешавад ва ӯ бояд ҚАСДАН ҳарду ҷойро иваз кунад.
#
# Ҷадвал рафтори API-и ОММАВИРО тасвир мекунад
# (``transition_progress_update`` / ``transition_measurement``), на луғати
# дохилиро: ``approved → reversed`` дар луғати дохилӣ ҳаст, вале аз ин ду
# функсия дастрас НЕСТ — бозгардонӣ сатри НАВ месозад ва роҳи ҷудогона дорад
# (``reverse_*``).
_ALL_STATUSES: tuple[str, ...] = ("draft", "submitted", "approved", "rejected", "reversed")

_ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "draft": {"submitted", "rejected"},
    "submitted": {"draft", "approved", "rejected"},
    "approved": set(),
    "rejected": {"draft"},
    "reversed": set(),
}

#: Ҷуфтҳое, ки БЕ сабаб қабул намешаванд — низ дастӣ.
_REASON_REQUIRED_PAIRS: set[tuple[str, str]] = {
    ("draft", "rejected"),
    ("submitted", "rejected"),
}

#: Ҳадафҳое, ки иҷозати ҶУДОГОНАИ ``construction.approve`` мехоҳанд — низ дастӣ.
_APPROVE_ONLY_TARGETS: set[str] = {"approved", "reversed"}

#: Нақшаи бузург, то 25 сатри матритса ҳеҷ гоҳ ба сиёсати over-plan нарасад.
_MATRIX_PLAN = Decimal("1000000")


def _update_in_status(world, status: str) -> ProgressUpdate:
    """Эълони НАВ дар ҳолати додашуда."""
    actor = world["owner"]
    row = services.record_progress_update(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        actor=actor,
        percent="30",
    )
    if status == ProgressStatus.DRAFT:
        return row
    if status == ProgressStatus.REJECTED:
        return services.transition_progress_update(
            instance=row,
            to_status=ProgressStatus.REJECTED,
            expected_version=row.row_version,
            actor=actor,
            reason="рад",
            has_permission=ALLOW,
        )
    row = services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.SUBMITTED,
        expected_version=row.row_version,
        actor=actor,
        has_permission=ALLOW,
    )
    if status == ProgressStatus.SUBMITTED:
        return row
    row = services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.APPROVED,
        expected_version=row.row_version,
        actor=actor,
        has_permission=ALLOW,
    )
    if status == ProgressStatus.APPROVED:
        return row
    original, _reversal = services.reverse_progress_update(
        instance=row,
        expected_version=row.row_version,
        reason="бозгардонӣ",
        actor=actor,
        has_permission=ALLOW,
    )
    return original


def _measurement_in_status(world, status: str) -> ProgressMeasurement:
    """Ченкунии НАВ дар ҳолати додашуда."""
    actor = world["owner"]
    row, _created = services.record_measurement(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        unit=MeasurementUnit.CUBIC_METER,
        planned_quantity=_MATRIX_PLAN,
        completed_quantity=Decimal("1"),
        actor=actor,
        has_permission=ALLOW,
    )
    if status == ProgressStatus.DRAFT:
        return row
    if status == ProgressStatus.REJECTED:
        return services.transition_measurement(
            instance=row,
            to_status=ProgressStatus.REJECTED,
            expected_version=row.row_version,
            actor=actor,
            reason="рад",
            has_permission=ALLOW,
        )
    row = services.transition_measurement(
        instance=row,
        to_status=ProgressStatus.SUBMITTED,
        expected_version=row.row_version,
        actor=actor,
        has_permission=ALLOW,
    )
    if status == ProgressStatus.SUBMITTED:
        return row
    row = services.transition_measurement(
        instance=row,
        to_status=ProgressStatus.APPROVED,
        expected_version=row.row_version,
        actor=actor,
        has_permission=ALLOW,
    )
    if status == ProgressStatus.APPROVED:
        return row
    original, _reversal = services.reverse_measurement(
        instance=row,
        expected_version=row.row_version,
        reason="бозгардонӣ",
        actor=actor,
        has_permission=ALLOW,
    )
    return original


def _matrix_deviations(world, kind: str) -> list[str]:
    """Ҳар ҷуфти (from, to)-ро бо ҷадвали дастӣ муқоиса мекунад.

    Сабаб ҲАМЕША дода мешавад: вагарна талаби сабаб метавонист набудани худи
    санҷиши матритсаро пӯшонад (``approved → reversed`` маҳз ҳамин тавр аз назар
    дур мемонд).
    """
    if kind == "update":
        build, transition = _update_in_status, services.transition_progress_update
    else:
        build, transition = _measurement_in_status, services.transition_measurement

    deviations: list[str] = []
    for from_status in _ALL_STATUSES:
        for to_status in _ALL_STATUSES:
            row = build(world, from_status)
            expected_ok = to_status in _ALLOWED_TRANSITIONS[from_status]
            try:
                moved = transition(
                    instance=row,
                    to_status=to_status,
                    expected_version=row.row_version,
                    actor=world["owner"],
                    reason="санҷиши матритса",
                    has_permission=ALLOW,
                )
            except err.AppError as exc:
                if expected_ok:
                    deviations.append(f"{kind} {from_status}→{to_status}: МАНЪ ({exc.code})")
                else:
                    row.refresh_from_db()
                    if row.status != from_status:
                        deviations.append(f"{kind} {from_status}→{to_status}: сатр тағйир ёфт")
                continue
            if not expected_ok:
                deviations.append(f"{kind} {from_status}→{to_status}: ИҶОЗАТ дода шуд")
            elif moved.status != to_status:
                deviations.append(f"{kind} {from_status}→{to_status}: ба {moved.status} расид")
    return deviations


def test_progress_update_transition_matrix_matches_independent_table(world):
    """Ҳар ҷуфти берун аз ҷадвали дастӣ бояд МАНЪ бошад."""
    assert _matrix_deviations(world, "update") == []


def test_measurement_transition_matrix_matches_independent_table(world):
    assert _matrix_deviations(world, "measurement") == []


def test_reason_requirement_matches_independent_table(world):
    """Талаби сабаб маҳз барои ҷуфтҳои ҷадвали дастӣ — на камтар, на бештар."""
    deviations: list[str] = []
    for from_status in _ALL_STATUSES:
        for to_status in sorted(_ALLOWED_TRANSITIONS[from_status]):
            row = _update_in_status(world, from_status)
            needs_reason = (from_status, to_status) in _REASON_REQUIRED_PAIRS
            try:
                services.transition_progress_update(
                    instance=row,
                    to_status=to_status,
                    expected_version=row.row_version,
                    actor=world["owner"],
                    reason="",
                    has_permission=ALLOW,
                )
            except err.ValidationError as exc:
                if not needs_reason or exc.details.get("field") != "reason":
                    deviations.append(f"{from_status}→{to_status}: {exc.details}")
                continue
            if needs_reason:
                deviations.append(f"{from_status}→{to_status}: БЕ сабаб гузашт")
    assert deviations == []


def test_extra_permission_matches_independent_table(world):
    """``construction.approve`` маҳз барои ҳадафҳои ҷадвали дастӣ талаб мешавад."""
    deviations: list[str] = []
    for from_status in _ALL_STATUSES:
        for to_status in sorted(_ALLOWED_TRANSITIONS[from_status]):
            row = _update_in_status(world, from_status)
            needs_approve = to_status in _APPROVE_ONLY_TARGETS
            try:
                services.transition_progress_update(
                    instance=row,
                    to_status=to_status,
                    expected_version=row.row_version,
                    actor=world["owner"],
                    reason="санҷиш",
                    has_permission=DENY,
                )
            except err.PermissionDenied as exc:
                if not needs_approve:
                    deviations.append(f"{from_status}→{to_status}: {exc.details}")
                continue
            if needs_approve:
                deviations.append(f"{from_status}→{to_status}: БЕ construction.approve гузашт")
    assert deviations == []


def test_draft_cannot_jump_straight_to_approved(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    with pytest.raises(err.TaskTransitionInvalid) as excinfo:
        services.transition_progress_update(
            instance=row,
            to_status=ProgressStatus.APPROVED,
            expected_version=row.row_version,
            actor=world["owner"],
            has_permission=ALLOW,
        )
    assert excinfo.value.details["from"] == ProgressStatus.DRAFT
    assert ProgressStatus.APPROVED not in excinfo.value.details["allowed"]


def test_approved_row_cannot_go_back_to_submitted(world):
    row = _declare(world["company"], world["project"], world["t1"], "30", world["owner"])
    with pytest.raises(err.TaskTransitionInvalid):
        services.transition_progress_update(
            instance=row,
            to_status=ProgressStatus.SUBMITTED,
            expected_version=row.row_version,
            actor=world["owner"],
            has_permission=ALLOW,
        )


def test_generic_transition_cannot_set_reversed(world):
    row = _declare(world["company"], world["project"], world["t1"], "30", world["owner"])
    with pytest.raises(err.ProgressMeasurementInvalid) as excinfo:
        services.transition_progress_update(
            instance=row,
            to_status=ProgressStatus.REVERSED,
            expected_version=row.row_version,
            actor=world["owner"],
            has_permission=ALLOW,
        )
    assert excinfo.value.details["reason"] == "use_reverse_action"


def test_reject_without_reason_is_rejected(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    with pytest.raises(err.ValidationError) as excinfo:
        services.transition_progress_update(
            instance=row,
            to_status=ProgressStatus.REJECTED,
            expected_version=row.row_version,
            actor=world["owner"],
            has_permission=ALLOW,
        )
    assert excinfo.value.details["field"] == "reason"


def test_rejected_row_returns_to_draft(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    row = services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.REJECTED,
        expected_version=row.row_version,
        actor=world["owner"],
        reason="аксҳо нестанд",
        has_permission=ALLOW,
    )
    row = services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.DRAFT,
        expected_version=row.row_version,
        actor=world["owner"],
        has_permission=ALLOW,
    )
    assert row.status == ProgressStatus.DRAFT


def test_every_transition_writes_history(world):
    row = _declare(world["company"], world["project"], world["t1"], "30", world["owner"])
    history = list(
        ConstructionStatusHistory.objects.filter(
            entity_type=services.ENTITY_UPDATE, entity_id=row.pk
        ).order_by("occurred_at")
    )
    assert [item.to_status for item in history] == [
        ProgressStatus.DRAFT,
        ProgressStatus.SUBMITTED,
        ProgressStatus.APPROVED,
    ]


def test_approval_record_is_append_only(world):
    row = _declare(world["company"], world["project"], world["t1"], "30", world["owner"])
    approval = ProgressApproval.objects.get(progress_update=row)
    assert approval.approved_percent == Decimal("30.00")
    with pytest.raises(ValueError):
        approval.save()
    with pytest.raises(ValueError):
        approval.delete()


# =============================================================================
# 5. Қоидаҳои ченкунӣ (Decimal, манфӣ, аз нақша гузаштан)
# =============================================================================
def test_negative_quantity_is_rejected(world):
    with pytest.raises(err.ProgressMeasurementInvalid) as excinfo:
        services.record_measurement(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            unit=MeasurementUnit.CUBIC_METER,
            planned_quantity=Decimal("100"),
            completed_quantity=Decimal("-5"),
            actor=world["owner"],
            has_permission=ALLOW,
        )
    assert excinfo.value.details["reason"] == "negative"
    assert excinfo.value.http_status == 422


def test_zero_quantity_is_rejected(world):
    with pytest.raises(err.ProgressMeasurementInvalid) as excinfo:
        services.record_measurement(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            unit=MeasurementUnit.CUBIC_METER,
            planned_quantity=Decimal("100"),
            completed_quantity=Decimal("0"),
            actor=world["owner"],
            has_permission=ALLOW,
        )
    assert excinfo.value.details["reason"] == "zero"


def test_unknown_unit_is_rejected(world):
    with pytest.raises(err.ProgressMeasurementInvalid) as excinfo:
        services.record_measurement(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            unit="куб",
            planned_quantity=Decimal("100"),
            completed_quantity=Decimal("1"),
            actor=world["owner"],
            has_permission=ALLOW,
        )
    assert excinfo.value.details["field"] == "unit"


def test_cumulative_over_plan_is_blocked(world):
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="80",
        actor=world["owner"],
    )
    with pytest.raises(err.ProgressExceedsPlan) as excinfo:
        services.record_measurement(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            unit=MeasurementUnit.CUBIC_METER,
            planned_quantity=Decimal("100"),
            completed_quantity=Decimal("30"),
            actor=world["owner"],
            has_permission=ALLOW,
        )
    assert excinfo.value.details["excess"] == "10.0000"
    assert excinfo.value.http_status == 422


def test_over_plan_allowed_with_approve_permission(world):
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="80",
        actor=world["owner"],
    )
    row, created = services.record_measurement(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        unit=MeasurementUnit.CUBIC_METER,
        planned_quantity=Decimal("100"),
        completed_quantity=Decimal("30"),
        actor=world["owner"],
        allow_over_plan=True,
        has_permission=ALLOW,
    )
    assert created is True
    assert row.cumulative == Decimal("110.0000")


def test_over_plan_flag_still_needs_approve_permission(world):
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="80",
        actor=world["owner"],
    )
    with pytest.raises(err.PermissionDenied) as excinfo:
        services.record_measurement(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            unit=MeasurementUnit.CUBIC_METER,
            planned_quantity=Decimal("100"),
            completed_quantity=Decimal("30"),
            actor=world["engineer"],
            allow_over_plan=True,
            has_permission=DENY,
        )
    assert excinfo.value.details["required_permission"] == "construction.approve"


def test_pending_rows_count_towards_plan_check(world):
    """Ду ченкунии ҳанӯз тасдиқнашуда ҳам набояд аз нақша гузаранд."""
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="70",
        actor=world["owner"],
        approve=False,
    )
    with pytest.raises(err.ProgressExceedsPlan):
        services.record_measurement(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            unit=MeasurementUnit.CUBIC_METER,
            planned_quantity=Decimal("100"),
            completed_quantity=Decimal("40"),
            actor=world["owner"],
            has_permission=ALLOW,
        )


def test_inflated_plan_cannot_bypass_over_plan_policy(world):
    """Роҳи гурез: дар сатри НАВ нақшаи калонтар навиштан.

    Пеш аз ислоҳ санҷиш ҷамъро бо нақшаи ҲАМОН дархост муқоиса мекард, бинобар
    ин корбари дорои танҳо ``construction.manage`` барои гузаштан аз нақша
    кофӣ буд, ки рақами нақшаро калон нависад — ва ҳамон рақам (нақша аз сатри
    ОХИРИН гирифта мешавад) нақшаи расмии гиреҳ мешуд.
    """
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="80",
        actor=world["owner"],
    )
    with pytest.raises(err.PermissionDenied) as excinfo:
        services.record_measurement(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            unit=MeasurementUnit.CUBIC_METER,
            planned_quantity=Decimal("1000"),
            completed_quantity=Decimal("50"),
            actor=world["engineer"],
            has_permission=DENY,
        )
    assert excinfo.value.details["reason"] == "plan_change"
    assert excinfo.value.details["required_permission"] == "construction.approve"
    assert excinfo.value.details["established_quantity"] == "100.0000"
    totals = services.ledger_totals(company=world["company"], wbs_node=world["t1"])
    assert totals == {
        "approved": Decimal("80.0000"),
        "pending": Decimal("80.0000"),
        "planned": Decimal("100.0000"),
    }


def test_plan_cannot_be_wiped_to_zero_without_approve_permission(world):
    """``planned_quantity=0`` санҷиши over-plan-ро тамоман хомӯш мекард."""
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="80",
        actor=world["owner"],
    )
    with pytest.raises(err.PermissionDenied) as excinfo:
        services.record_measurement(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            unit=MeasurementUnit.CUBIC_METER,
            planned_quantity=Decimal("0"),
            completed_quantity=Decimal("500"),
            actor=world["engineer"],
            has_permission=DENY,
        )
    assert excinfo.value.details["reason"] == "plan_change"


def test_plan_change_with_approve_permission_is_recorded(world):
    """Ивази нақша иҷозат дорад, вале ҳатман ИЗ мегузорад."""
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="80",
        actor=world["owner"],
    )
    row, created = services.record_measurement(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        unit=MeasurementUnit.CUBIC_METER,
        planned_quantity=Decimal("1000"),
        completed_quantity=Decimal("50"),
        actor=world["owner"],
        has_permission=ALLOW,
    )
    assert created is True
    history = ConstructionStatusHistory.objects.get(
        entity_type=services.ENTITY_MEASUREMENT, entity_id=row.pk
    )
    assert history.metadata["planned_quantity_changed"] == {
        "from": "100.0000",
        "to": "1000.0000",
    }
    assert AuditEvent.objects.filter(
        entity_type=services.ENTITY_MEASUREMENT,
        entity_id=str(row.pk),
        action="progress_measurement.plan_changed",
    ).exists()


def test_repeating_the_established_plan_is_not_a_plan_change(world):
    """Дастгоҳи майдон ҳамон нақшаро такрор мефиристад — ин ҳодиса нест."""
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="10",
        actor=world["owner"],
    )
    row, created = services.record_measurement(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        unit=MeasurementUnit.CUBIC_METER,
        planned_quantity=Decimal("100.0000"),
        completed_quantity=Decimal("20"),
        actor=world["engineer"],
        has_permission=DENY,
    )
    assert created is True
    assert row.cumulative == Decimal("30.0000")
    assert not AuditEvent.objects.filter(action="progress_measurement.plan_changed").exists()


def test_quantities_are_stored_as_decimal(world):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="120.5",
        completed="10.25",
        actor=world["owner"],
    )
    row.refresh_from_db()
    for value in (row.planned_quantity, row.completed_quantity, row.increment, row.cumulative):
        assert isinstance(value, Decimal)
    assert row.increment == Decimal("10.2500")


def test_float_input_does_not_leak_binary_error(world):
    """``0.1`` ҳамчун float набояд ба леджер ``0.1000000000000000055`` диҳад."""
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="1",
        completed=0.1,
        actor=world["owner"],
    )
    assert row.increment == Decimal("0.1000")


def test_percent_outside_range_is_rejected(world):
    with pytest.raises(err.ValidationError):
        services.record_progress_update(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            actor=world["owner"],
            percent="120",
        )


def test_milestone_method_allows_only_0_or_100(world):
    with pytest.raises(err.ValidationError) as excinfo:
        services.record_progress_update(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            actor=world["owner"],
            method=ProgressMethod.MILESTONE,
            percent="50",
        )
    assert excinfo.value.details["field"] == "percent"


def test_quantity_method_derives_percent_from_ledger(world):
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="200",
        completed="50",
        actor=world["owner"],
    )
    row = services.record_progress_update(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        actor=world["owner"],
        method=ProgressMethod.QUANTITY,
        percent="99",  # нодида гирифта мешавад
    )
    assert row.percent == Decimal("25.00")


def test_quantity_method_without_plan_is_rejected(world):
    with pytest.raises(err.ProgressMeasurementInvalid) as excinfo:
        services.record_progress_update(
            company=world["company"],
            project=world["project"],
            wbs_node=world["t1"],
            actor=world["owner"],
            method=ProgressMethod.QUANTITY,
        )
    assert excinfo.value.details["reason"] == "no_planned_quantity"


# =============================================================================
# 6. Идемпотентӣ
# =============================================================================
def test_repeated_idempotency_key_returns_same_row(world):
    first, created_first = services.record_measurement(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        unit=MeasurementUnit.CUBIC_METER,
        planned_quantity=Decimal("100"),
        completed_quantity=Decimal("20"),
        actor=world["owner"],
        idempotency_key="field-device-42",
        has_permission=ALLOW,
    )
    second, created_second = services.record_measurement(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        unit=MeasurementUnit.CUBIC_METER,
        planned_quantity=Decimal("100"),
        completed_quantity=Decimal("20"),
        actor=world["owner"],
        idempotency_key="field-device-42",
        has_permission=ALLOW,
    )
    assert created_first is True and created_second is False
    assert first.pk == second.pk
    assert ProgressMeasurement.objects.filter(wbs_node=world["t1"]).count() == 1


def test_same_key_on_another_node_is_a_separate_measurement(world):
    for node in (world["t1"], world["t2"]):
        services.record_measurement(
            company=world["company"],
            project=world["project"],
            wbs_node=node,
            unit=MeasurementUnit.CUBIC_METER,
            planned_quantity=Decimal("100"),
            completed_quantity=Decimal("20"),
            actor=world["owner"],
            idempotency_key="shared-key",
            has_permission=ALLOW,
        )
    assert ProgressMeasurement.objects.filter(idempotency_key="shared-key").count() == 2


def test_concurrent_duplicate_key_returns_existing_row(world, monkeypatch):
    """Такрори ҲАМЗАМОН набояд 500 диҳад.

    Пеш аз ислоҳ ҷустуҷӯи сатри мавҷуда БЕРУН аз transaction буд: ду такрори
    ҳамзамон ҳарду аз пеш-санҷиш мегузаштанд ва дуюмаш ба
    ``uq_progress_meas_idem_key`` бархӯрда ``IntegrityError``-и коркарднашуда
    медод. Ин ҷо сатри ҷуфт МАҲЗ пас аз пеш-санҷиш (дар ``ledger_totals``)
    пайдо мешавад — ҳамон тартиби воқеии мусобиқа, вале детерминистӣ.
    """
    real_totals = services.ledger_totals
    state = {"injected": False}

    def _inject_then_totals(*, company, wbs_node):
        if not state["injected"]:
            state["injected"] = True
            ProgressMeasurement.objects.create(
                company=world["company"],
                project=world["project"],
                wbs_node=world["t1"],
                unit=MeasurementUnit.CUBIC_METER,
                planned_quantity=Decimal("100.0000"),
                completed_quantity=Decimal("20.0000"),
                previous_quantity=Decimal("0.0000"),
                increment=Decimal("20.0000"),
                cumulative=Decimal("20.0000"),
                status=ProgressStatus.DRAFT,
                measured_at=timezone.now(),
                idempotency_key="race-1",
            )
        return real_totals(company=company, wbs_node=wbs_node)

    monkeypatch.setattr(services, "ledger_totals", _inject_then_totals)
    row, created = services.record_measurement(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        unit=MeasurementUnit.CUBIC_METER,
        planned_quantity=Decimal("100"),
        completed_quantity=Decimal("20"),
        actor=world["owner"],
        idempotency_key="race-1",
        has_permission=ALLOW,
    )
    assert created is False
    assert row.idempotency_key == "race-1"
    assert ProgressMeasurement.objects.filter(idempotency_key="race-1").count() == 1


def test_idempotent_repeat_over_api_returns_200(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    payload = {
        "wbs_node": str(world["t1"].pk),
        "unit": MeasurementUnit.CUBIC_METER,
        "planned_quantity": "100.0000",
        "completed_quantity": "15.0000",
        "idempotency_key": "abc-1",
    }
    first = client.post(MEASUREMENTS(), payload, format="json")
    second = client.post(MEASUREMENTS(), payload, format="json")
    assert first.status_code == 201
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]


# =============================================================================
# 7. Бозгардонӣ ва тағйирнопазирӣ
# =============================================================================
def test_approved_measurement_is_immutable(world):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="20",
        actor=world["owner"],
    )
    with pytest.raises(err.ProgressMeasurementInvalid) as excinfo:
        services._assert_mutable(row, entity_type=services.ENTITY_MEASUREMENT)
    assert excinfo.value.details["remedy"] == "reverse"


def test_approved_update_cannot_be_edited(world):
    row = _declare(world["company"], world["project"], world["t1"], "30", world["owner"])
    with pytest.raises(err.ProgressMeasurementInvalid) as excinfo:
        services.edit_progress_update(
            instance=row, expected_version=row.row_version, actor=world["owner"], percent="40"
        )
    assert excinfo.value.details["reason"] == "immutable_status"


def test_measurement_api_has_no_patch(world, auth_client):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="20",
        actor=world["owner"],
        approve=False,
    )
    client = auth_client(world["owner"], world["company"])
    resp = client.patch(MEASUREMENT(row.pk), {"note": "x"}, format="json")
    assert resp.status_code == 405


def test_reversal_creates_negative_row_and_nets_to_zero(world):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="20",
        actor=world["owner"],
    )
    original, reversal = services.reverse_measurement(
        instance=row,
        expected_version=row.row_version,
        reason="дучандшуморӣ",
        actor=world["owner"],
        has_permission=ALLOW,
    )
    assert original.status == ProgressStatus.REVERSED
    assert reversal.increment == Decimal("-20.0000")
    # Вуруди хом ҳамеша мусбат мемонад — санҷиши база вайрон намешавад.
    assert reversal.completed_quantity == Decimal("20.0000")
    assert reversal.status == ProgressStatus.APPROVED
    totals = services.ledger_totals(company=world["company"], wbs_node=world["t1"])
    assert totals["approved"] == Decimal("0.0000")


def test_reversal_of_unapproved_measurement_is_rejected(world):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="20",
        actor=world["owner"],
        approve=False,
    )
    with pytest.raises(err.ProgressMeasurementInvalid) as excinfo:
        services.reverse_measurement(
            instance=row,
            expected_version=row.row_version,
            reason="хато",
            actor=world["owner"],
            has_permission=ALLOW,
        )
    assert excinfo.value.details["reason"] == "not_approved"


def test_reversal_requires_reason(world):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="20",
        actor=world["owner"],
    )
    with pytest.raises(err.ValidationError):
        services.reverse_measurement(
            instance=row,
            expected_version=row.row_version,
            reason="   ",
            actor=world["owner"],
            has_permission=ALLOW,
        )


def test_progress_update_reversal_restores_previous_percent(world):
    first = _declare(world["company"], world["project"], world["t1"], "30", world["owner"])
    second = _declare(world["company"], world["project"], world["t1"], "80", world["owner"])
    original, reversal = services.reverse_progress_update(
        instance=second,
        expected_version=second.row_version,
        reason="рақами хато",
        actor=world["owner"],
        has_permission=ALLOW,
    )
    assert original.status == ProgressStatus.REVERSED
    assert reversal.percent == Decimal("30.00")
    assert reversal.delta_percent == Decimal("-50.00")
    assert reversal.reversal_of_id == second.pk
    assert first.pk != reversal.pk
    assert services.current_declared_percent(
        company=world["company"], wbs_node=world["t1"]
    ) == Decimal("30.00")


def test_reversal_writes_history_for_both_rows(world):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="20",
        actor=world["owner"],
    )
    original, reversal = services.reverse_measurement(
        instance=row,
        expected_version=row.row_version,
        reason="ислоҳ",
        actor=world["owner"],
        has_permission=ALLOW,
    )
    assert ConstructionStatusHistory.objects.filter(
        entity_id=original.pk, to_status=ProgressStatus.REVERSED
    ).exists()
    assert ConstructionStatusHistory.objects.filter(
        entity_id=reversal.pk, to_status=ProgressStatus.APPROVED
    ).exists()


def test_reverse_endpoint_returns_both_rows(world, auth_client):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="20",
        actor=world["owner"],
    )
    client = auth_client(world["owner"], world["company"])
    resp = client.post(
        MEASUREMENT(row.pk, "reverse"),
        {"expected_version": row.row_version, "reason": "ислоҳи ҳисоб"},
        format="json",
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["original"]["status"] == ProgressStatus.REVERSED
    assert body["reversal"]["increment"] == "-20.0000"


# =============================================================================
# 8. Ҷамъбаст (rollup)
# =============================================================================
def test_rollup_equal_method_over_three_levels(world):
    _declare(world["company"], world["project"], world["t1"], "100", world["owner"])
    _declare(world["company"], world["project"], world["t2"], "0", world["owner"])
    _declare(world["company"], world["project"], world["t3"], "50", world["owner"])
    _declare(world["company"], world["project"], world["t4"], "50", world["owner"])

    result = rollup.rollup_project(world["project"])
    assert result.nodes[world["wp1"].pk].percent == Decimal("50.00")
    assert result.nodes[world["wp2"].pk].percent == Decimal("50.00")
    assert result.nodes[world["root"].pk].percent == Decimal("50.00")
    assert result.percent == Decimal("50.00")


def test_rollup_weighted_method_uses_node_weight(world):
    world["t1"].weight = Decimal("3")
    world["t1"].save(update_fields=["weight"])
    world["settings"].progress_method = ConstructionProjectSettings.ProgressMethod.WEIGHTED
    world["settings"].save(update_fields=["progress_method"])

    _declare(world["company"], world["project"], world["t1"], "100", world["owner"])
    _declare(world["company"], world["project"], world["t2"], "0", world["owner"])

    result = rollup.rollup_project(world["project"])
    assert result.nodes[world["wp1"].pk].percent == Decimal("75.00")


def test_rollup_quantity_method_weighs_by_planned_volume(world):
    world["settings"].progress_method = ConstructionProjectSettings.ProgressMethod.QUANTITY
    world["settings"].save(update_fields=["progress_method"])
    # T1: 300 м³ аз 300 (100%); T2: 100 м³ аз 100 (0% — ҳанӯз ҳеҷ чиз).
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="300",
        completed="300",
        actor=world["owner"],
    )
    _measure(
        world["company"],
        world["project"],
        world["t2"],
        planned="100",
        completed="1",
        actor=world["owner"],
    )
    result = rollup.rollup_project(world["project"])
    # (100 * 300 + 1 * 100) / 400 = 75.25
    assert result.nodes[world["wp1"].pk].percent == Decimal("75.25")


def test_measurement_beats_declared_percent(world):
    _declare(world["company"], world["project"], world["t1"], "90", world["owner"])
    _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="10",
        actor=world["owner"],
    )
    result = rollup.rollup_project(world["project"])
    assert result.nodes[world["t1"].pk].own_percent == Decimal("10.00")


def test_parent_own_declaration_never_overrides_children(world):
    _declare(world["company"], world["project"], world["t1"], "0", world["owner"])
    _declare(world["company"], world["project"], world["t2"], "0", world["owner"])
    _declare(world["company"], world["project"], world["wp1"], "100", world["owner"])
    result = rollup.rollup_project(world["project"])
    assert result.nodes[world["wp1"].pk].own_percent == Decimal("100.00")
    assert result.nodes[world["wp1"].pk].percent == Decimal("0.00")


def test_archived_node_is_excluded_from_rollup(world):
    _declare(world["company"], world["project"], world["t1"], "100", world["owner"])
    _declare(world["company"], world["project"], world["t2"], "0", world["owner"])
    world["t2"].status = WorkBreakdownNode.Status.ARCHIVED
    world["t2"].archived_at = timezone.now()
    world["t2"].save(update_fields=["status", "archived_at"])

    result = rollup.rollup_project(world["project"])
    assert world["t2"].pk not in result.nodes
    assert result.nodes[world["wp1"].pk].percent == Decimal("100.00")


def test_unapproved_progress_is_not_counted(world):
    _declare(world["company"], world["project"], world["t1"], "100", world["owner"], approve=False)
    result = rollup.rollup_project(world["project"])
    assert result.nodes[world["t1"].pk].percent == Decimal("0.00")
    assert result.nodes[world["t1"].pk].has_own_progress is False


def test_subtree_rollup_uses_path_prefix(world):
    _declare(world["company"], world["project"], world["t1"], "100", world["owner"])
    _declare(world["company"], world["project"], world["t2"], "0", world["owner"])
    _declare(world["company"], world["project"], world["t3"], "0", world["owner"])
    _declare(world["company"], world["project"], world["t4"], "0", world["owner"])

    result = rollup.rollup_project(world["project"], root=world["wp1"])
    assert set(result.nodes) == {world["wp1"].pk, world["t1"].pk, world["t2"].pk}
    assert result.percent == Decimal("50.00")


def test_building_rollup_groups_by_location(world):
    building = _building(world["company"], world["project"])
    location = _location(world["company"], world["project"], building)
    row = services.record_progress_update(
        company=world["company"],
        project=world["project"],
        wbs_node=world["t1"],
        actor=world["owner"],
        percent="60",
        location=location,
    )
    row = services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.SUBMITTED,
        expected_version=row.row_version,
        actor=world["owner"],
        has_permission=ALLOW,
    )
    services.transition_progress_update(
        instance=row,
        to_status=ProgressStatus.APPROVED,
        expected_version=row.row_version,
        actor=world["owner"],
        has_permission=ALLOW,
    )
    result = rollup.rollup_project(world["project"])
    assert [(item.building_id, item.percent) for item in result.buildings] == [
        (building.pk, Decimal("60.00"))
    ]


def test_rollup_is_deterministic_across_runs(world):
    _declare(world["company"], world["project"], world["t1"], "33.33", world["owner"])
    _declare(world["company"], world["project"], world["t2"], "66.67", world["owner"])
    first = rollup.rollup_project(world["project"]).percent
    second = rollup.rollup_project(world["project"]).percent
    assert first == second == Decimal("25.00")


def test_rollup_query_budget_is_constant(world, django_assert_num_queries):
    _declare(world["company"], world["project"], world["t1"], "50", world["owner"])
    with django_assert_num_queries(6):
        rollup.rollup_project(world["project"])

    # Дарахтро якбора калон мекунем — буҷет набояд тағйир ёбад.
    for index in range(30):
        _node(world["company"], world["project"], f"EXTRA{index}", parent=world["wp2"])
    with django_assert_num_queries(6):
        rollup.rollup_project(world["project"])


# =============================================================================
# 9. Тақвим ва нақша бар зидди воқеӣ
# =============================================================================
def test_working_day_counter_matches_manual_count():
    days = frozenset({0, 1, 2, 3, 4})
    # 2026-01-05 душанбе; то 2026-01-18 (ду ҳафтаи пурра) = 10 рӯзи корӣ.
    assert rollup.count_working_days(dt.date(2026, 1, 5), dt.date(2026, 1, 18), days) == 10
    # Ду рӯзи истироҳат танҳо.
    assert rollup.count_working_days(dt.date(2026, 1, 10), dt.date(2026, 1, 11), days) == 0
    assert rollup.count_working_days(dt.date(2026, 1, 18), dt.date(2026, 1, 5), days) == 0


def test_add_working_days_skips_weekend():
    days = frozenset({0, 1, 2, 3, 4})
    # Ҷумъа + 1 рӯзи корӣ = душанбе.
    assert rollup.add_working_days(dt.date(2026, 1, 9), 1, days) == dt.date(2026, 1, 12)
    assert rollup.add_working_days(dt.date(2026, 1, 5), 10, days) == dt.date(2026, 1, 19)
    assert rollup.add_working_days(dt.date(2026, 1, 5), 0, days) == dt.date(2026, 1, 5)


def test_planned_percent_is_linear_over_working_days():
    days = frozenset({0, 1, 2, 3, 4})
    start, end = dt.date(2026, 1, 5), dt.date(2026, 1, 16)  # 10 рӯзи корӣ
    assert rollup.planned_percent_for(start, end, dt.date(2026, 1, 2), days) == Decimal("0")
    assert rollup.planned_percent_for(start, end, dt.date(2026, 1, 9), days) == Decimal("50")
    assert rollup.planned_percent_for(start, end, dt.date(2026, 2, 1), days) == Decimal("100")
    assert rollup.planned_percent_for(None, end, dt.date(2026, 1, 9), days) is None


def test_working_days_fall_back_to_default_when_unset(world):
    assert rollup.working_days_of(None) == rollup.DEFAULT_WORKING_DAYS
    world["settings"].working_days = [0, 1, 2, 9, "x"]
    assert rollup.working_days_of(world["settings"]) == frozenset({0, 1, 2})


def test_schedule_variance_reports_delay_and_forecast(world):
    world["settings"].working_days = [0, 1, 2, 3, 4]
    world["settings"].save(update_fields=["working_days"])
    project = world["project"]
    project.planned_start_date = dt.date(2026, 1, 5)
    project.planned_completion_date = dt.date(2026, 1, 16)  # 10 рӯзи корӣ
    project.save(update_fields=["planned_start_date", "planned_completion_date"])

    variance = rollup.schedule_variance(
        project,
        actual_progress=Decimal("20.00"),
        last_progress_at=timezone.now(),
        as_of=dt.date(2026, 1, 9),  # 5 рӯзи корӣ гузашт → нақша 50%
        settings_row=world["settings"],
    )
    assert variance.planned_progress == Decimal("50.00")
    assert variance.variance == Decimal("-30.00")
    assert variance.schedule_delay_days == 3  # 5 - ceil(10*0.2)=2
    assert variance.at_risk is True
    assert variance.forecast_completion == dt.date(2026, 2, 6)


def test_progress_is_stale_after_configured_days(world):
    world["settings"].stale_progress_days = 3
    world["settings"].save(update_fields=["stale_progress_days"])
    old = timezone.now() - dt.timedelta(days=10)
    variance = rollup.schedule_variance(
        world["project"],
        actual_progress=Decimal("50.00"),
        last_progress_at=old,
        as_of=timezone.localdate(),
        settings_row=world["settings"],
    )
    assert variance.is_stale is True
    assert variance.at_risk is True


def test_project_not_started_yet_is_not_stale(world):
    project = world["project"]
    project.planned_start_date = timezone.localdate() + dt.timedelta(days=30)
    project.save(update_fields=["planned_start_date"])
    variance = rollup.schedule_variance(
        project,
        actual_progress=Decimal("0.00"),
        last_progress_at=None,
        as_of=timezone.localdate(),
        settings_row=world["settings"],
    )
    assert variance.is_stale is False


def test_forecast_is_none_when_velocity_is_meaningless(world):
    project = world["project"]
    project.planned_start_date = dt.date(2020, 1, 1)
    project.save(update_fields=["planned_start_date"])
    variance = rollup.schedule_variance(
        project,
        actual_progress=Decimal("0.01"),
        last_progress_at=timezone.now(),
        as_of=timezone.localdate(),
        settings_row=world["settings"],
    )
    assert variance.forecast_completion is None


# =============================================================================
# 10. API-и ҳисоботи лоиҳа
# =============================================================================
def test_project_progress_endpoint_returns_tree_and_variance(world, auth_client):
    _declare(world["company"], world["project"], world["t1"], "100", world["owner"])
    client = auth_client(world["owner"], world["company"])
    resp = client.get(PROJECT_PROGRESS(world["project"].pk))
    assert resp.status_code == 200
    body = resp.json()
    assert body["percent"] == "25.00"
    assert body["method"] == ConstructionProjectSettings.ProgressMethod.EQUAL
    assert len(body["nodes"]) == 7
    assert "schedule_delay_days" in body and "at_risk" in body


@pytest.mark.isolation
def test_project_progress_of_other_tenant_is_404(world, make_company, auth_client):
    other_company, _owner, _ = make_company("Other", slug=f"other-{uuid.uuid4().hex[:8]}")
    other_project = _project(other_company)
    client = auth_client(world["owner"], world["company"])
    assert client.get(PROJECT_PROGRESS(other_project.pk)).status_code == 404


def test_project_progress_rejects_bad_as_of(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    resp = client.get(f"{PROJECT_PROGRESS(world['project'].pk)}?as_of=05-01-2026")
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["field"] == "as_of"


@pytest.mark.security
def test_project_progress_needs_view_permission(world, make_user, auth_client):
    outsider = make_user(f"out-{uuid.uuid4().hex[:8]}@example.com")
    _member(world["company"], outsider, "accountant")
    client = auth_client(outsider, world["company"])
    resp = client.get(PROJECT_PROGRESS(world["project"].pk))
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.view"


def test_project_snapshots_endpoint_lists_and_captures(world, auth_client):
    """Роҳи дуюми лоиҳа-scoped — ҳамон синфи камбудӣ, ҳеҷ тест онро намезад.

    ``projects/<uuid:project_id>/progress/snapshots/`` ду action-и ҷудогонаро
    васл мекунад (``snapshots`` барои GET, ``capture_snapshot`` барои POST).
    Ҳарду низ kwarg-и ``project_id`` мегиранд ва мисли ``progress`` дар
    production 500 медоданд, вале ягон тест ба ин роҳ намерасид.
    """
    _declare(world["company"], world["project"], world["t1"], "100", world["owner"])
    client = auth_client(world["owner"], world["company"])

    empty = client.get(PROJECT_SNAPSHOTS(world["project"].pk))
    assert empty.status_code == 200
    assert empty.json() == []

    captured = client.post(PROJECT_SNAPSHOTS(world["project"].pk), {}, format="json")
    assert captured.status_code == 201

    listed = client.get(PROJECT_SNAPSHOTS(world["project"].pk))
    assert listed.status_code == 200
    assert [item["actual_progress"] for item in listed.json()] == ["25.00"]


@pytest.mark.isolation
def test_project_snapshots_of_other_tenant_is_404(world, make_company, auth_client):
    other_company, _owner, _ = make_company("Other", slug=f"other-{uuid.uuid4().hex[:8]}")
    other_project = _project(other_company)
    client = auth_client(world["owner"], world["company"])
    assert client.get(PROJECT_SNAPSHOTS(other_project.pk)).status_code == 404


@pytest.mark.security
def test_capture_snapshot_needs_manage_permission(world, auth_client):
    """GET иҷозати ``view`` дорад, вале POST бояд ``construction.manage`` талаб кунад."""
    client = auth_client(world["viewer"], world["company"])
    assert client.get(PROJECT_SNAPSHOTS(world["project"].pk)).status_code == 200
    resp = client.post(PROJECT_SNAPSHOTS(world["project"].pk), {}, format="json")
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.manage"


# =============================================================================
# 11. Суратҳои таърихӣ
# =============================================================================
def test_capture_snapshot_writes_project_and_node_rows(world):
    _declare(world["company"], world["project"], world["t1"], "100", world["owner"])
    rows = rollup.capture_snapshots(world["project"], actor=world["owner"])
    assert len(rows) == 8  # 1 сатҳи лоиҳа + 7 гиреҳ
    project_row = ProgressSnapshot.objects.get(project=world["project"], wbs_node__isnull=True)
    assert project_row.actual_progress == Decimal("25.00")


def test_past_snapshot_is_frozen(world):
    yesterday = timezone.localdate() - dt.timedelta(days=1)
    _declare(world["company"], world["project"], world["t1"], "100", world["owner"])
    rollup.capture_snapshots(world["project"], as_of=yesterday, include_nodes=False)
    _declare(world["company"], world["project"], world["t2"], "100", world["owner"])
    rollup.capture_snapshots(world["project"], as_of=yesterday, include_nodes=False)

    row = ProgressSnapshot.objects.get(
        project=world["project"], wbs_node__isnull=True, snapshot_date=yesterday
    )
    assert row.actual_progress == Decimal("25.00")


def test_today_snapshot_is_refreshed(world):
    _declare(world["company"], world["project"], world["t1"], "100", world["owner"])
    rollup.capture_snapshots(world["project"], include_nodes=False)
    _declare(world["company"], world["project"], world["t2"], "100", world["owner"])
    rollup.capture_snapshots(world["project"], include_nodes=False)

    rows = ProgressSnapshot.objects.filter(project=world["project"], wbs_node__isnull=True)
    assert rows.count() == 1
    assert rows.first().actual_progress == Decimal("50.00")


# =============================================================================
# 12. Далел (ҳамаи файлҳо PRIVATE)
# =============================================================================
def test_evidence_upload_creates_private_file(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    evidence, presign = services.request_evidence_upload(
        company=world["company"],
        actor=world["owner"],
        progress_update=row,
        kind=ProgressEvidence.Kind.PHOTO,
        filename="devor.jpg",
        content_type="image/jpeg",
        size=2048,
        caption="Девори блоки А",
    )
    assert evidence.file.is_private is True
    assert evidence.file.status == FileObject.Status.PENDING
    assert presign["method"] == "PUT"
    assert evidence.file.object_key.startswith(f"companies/{world['company'].pk}/construction/")


def test_evidence_requires_exactly_one_target(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    measurement = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="1",
        actor=world["owner"],
        approve=False,
    )
    with pytest.raises(err.ValidationError) as excinfo:
        services.request_evidence_upload(
            company=world["company"],
            actor=world["owner"],
            progress_update=row,
            measurement=measurement,
            filename="a.jpg",
            content_type="image/jpeg",
            size=10,
        )
    assert excinfo.value.details["expected"] == "exactly_one"


def test_evidence_extension_spoofing_is_rejected(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    with pytest.raises(err.AppError) as excinfo:
        services.request_evidence_upload(
            company=world["company"],
            actor=world["owner"],
            progress_update=row,
            kind=ProgressEvidence.Kind.PHOTO,
            filename="devor.png",
            content_type="image/jpeg",
            size=10,
        )
    assert excinfo.value.code == "file_extension_mismatch"
    assert excinfo.value.http_status == 415


def test_evidence_type_not_allowed_for_photo(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    with pytest.raises(err.AppError) as excinfo:
        services.request_evidence_upload(
            company=world["company"],
            actor=world["owner"],
            progress_update=row,
            kind=ProgressEvidence.Kind.PHOTO,
            filename="akt.pdf",
            content_type="application/pdf",
            size=10,
        )
    assert excinfo.value.code == "file_type_not_allowed"


def test_evidence_filename_is_sanitized(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    evidence, _presign = services.request_evidence_upload(
        company=world["company"],
        actor=world["owner"],
        progress_update=row,
        filename="../../etc/passwd.jpg",
        content_type="image/jpeg",
        size=10,
    )
    assert evidence.file.original_filename == "passwd.jpg"


def test_evidence_api_flow_upload_complete_download(world, auth_client):
    """Ҳамон ҷараён, вале аз болои HTTP — то виҷет ва иҷозат ҳам санҷида шаванд."""
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    client = auth_client(world["owner"], world["company"])
    created = client.post(
        EVIDENCE(),
        {
            "progress_update": str(row.pk),
            "kind": ProgressEvidence.Kind.PHOTO,
            "filename": "beton.jpg",
            "content_type": "image/jpeg",
            "size": 4096,
            "caption": "Рехтани бетон",
        },
        format="json",
    )
    assert created.status_code == 201
    body = created.json()
    assert body["evidence"]["is_private"] is True
    assert body["upload"]["method"] == "PUT"

    evidence_id = body["evidence"]["id"]
    completed = client.post(
        EVIDENCE_ITEM(evidence_id, "complete"),
        {"expected_version": body["evidence"]["row_version"]},
        format="json",
    )
    assert completed.status_code == 200
    assert completed.json()["file_status"] == FileObject.Status.READY

    download = client.get(EVIDENCE_ITEM(evidence_id, "download"))
    assert download.status_code == 200
    assert download.json()["expires_in"] > 0


@pytest.mark.security
def test_evidence_upload_needs_manage_permission(world, auth_client):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    client = auth_client(world["viewer"], world["company"])
    resp = client.post(
        EVIDENCE(),
        {
            "progress_update": str(row.pk),
            "filename": "a.jpg",
            "content_type": "image/jpeg",
            "size": 10,
        },
        format="json",
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["details"]["required_permission"] == "construction.manage"


def test_evidence_download_url_is_audited(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    evidence, _presign = services.request_evidence_upload(
        company=world["company"],
        actor=world["owner"],
        progress_update=row,
        filename="a.jpg",
        content_type="image/jpeg",
        size=10,
    )
    evidence = services.complete_evidence_upload(
        evidence=evidence, actor=world["owner"], expected_version=evidence.row_version
    )
    url, ttl = services.evidence_download_url(evidence=evidence, actor=world["owner"])
    assert url and ttl > 0
    assert AuditEvent.objects.filter(action="progress_evidence.downloaded").exists()


def test_evidence_completion_is_idempotent(world):
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    evidence, _presign = services.request_evidence_upload(
        company=world["company"],
        actor=world["owner"],
        progress_update=row,
        filename="a.jpg",
        content_type="image/jpeg",
        size=10,
    )
    first = services.complete_evidence_upload(
        evidence=evidence, actor=world["owner"], expected_version=evidence.row_version
    )
    second = services.complete_evidence_upload(
        evidence=first, actor=world["owner"], expected_version=first.row_version
    )
    assert second.file.status == FileObject.Status.READY
    assert second.row_version == first.row_version


def test_evidence_is_blocked_on_reversed_row(world):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="20",
        actor=world["owner"],
    )
    original, _reversal = services.reverse_measurement(
        instance=row,
        expected_version=row.row_version,
        reason="ислоҳ",
        actor=world["owner"],
        has_permission=ALLOW,
    )
    with pytest.raises(err.Conflict) as excinfo:
        services.request_evidence_upload(
            company=world["company"],
            actor=world["owner"],
            measurement=original,
            filename="a.jpg",
            content_type="image/jpeg",
            size=10,
        )
    assert excinfo.value.details["reason"] == "reversed"


# =============================================================================
# 13. Audit
# =============================================================================
def test_creation_and_approval_are_audited(world):
    _declare(world["company"], world["project"], world["t1"], "30", world["owner"])
    actions = set(
        AuditEvent.objects.filter(entity_type=services.ENTITY_UPDATE).values_list(
            "action", flat=True
        )
    )
    assert {"progress_update.created", "progress_update.approved"} <= actions


def test_reject_endpoint_of_update_accepts_documented_payload(world, auth_client):
    """``reject/`` маҳз ``expected_version`` + ``reason`` мехоҳад.

    Пеш аз ислоҳ view serializer-и умумии гузаришро мегирифт, ки дар он
    ``to_status`` майдони ҲАТМӢ буд, вале худи view онро мепартофт ва ҳамеша
    ``rejected`` мефиристод — яъне маҳз ҳамон payload-е, ки дар ҳуҷҷат навишта
    шудааст, 400 мегирифт. Ҳеҷ тест ин роҳро намезад: ҳамаи тестҳои рад танҳо
    қабати service-ро мезаданд.
    """
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    client = auth_client(world["owner"], world["company"])
    submitted = client.post(
        UPDATE(row.pk, "submit"), {"expected_version": row.row_version}, format="json"
    )
    assert submitted.status_code == 200
    rejected = client.post(
        UPDATE(row.pk, "reject"),
        {"expected_version": submitted.json()["row_version"], "reason": "аксҳо нестанд"},
        format="json",
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == ProgressStatus.REJECTED
    approval = ProgressApproval.objects.get(progress_update=row)
    assert approval.decision == ProgressStatus.REJECTED
    assert approval.note == "аксҳо нестанд"


def test_reject_endpoint_of_measurement_accepts_documented_payload(world, auth_client):
    row = _measure(
        world["company"],
        world["project"],
        world["t1"],
        planned="100",
        completed="20",
        actor=world["owner"],
        approve=False,
    )
    client = auth_client(world["owner"], world["company"])
    submitted = client.post(
        MEASUREMENT(row.pk, "submit"), {"expected_version": row.row_version}, format="json"
    )
    assert submitted.status_code == 200
    rejected = client.post(
        MEASUREMENT(row.pk, "reject"),
        {"expected_version": submitted.json()["row_version"], "reason": "ҳаҷм тасдиқ нашуд"},
        format="json",
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == ProgressStatus.REJECTED


def test_reject_endpoint_without_reason_fails_on_the_domain_rule(world, auth_client):
    """Рад бе сабаб бояд аз ҚОИДАИ ДОМЕН афтад, на аз майдони гумшудаи serializer.

    Фарқ дар шакли ``details`` дида мешавад: хатои домен луғат аст
    (``{"field": "reason", "from": …, "to": …}``), хатои serializer бошад массив.
    """
    row = _declare(
        world["company"], world["project"], world["t1"], "30", world["owner"], approve=False
    )
    client = auth_client(world["owner"], world["company"])
    resp = client.post(
        UPDATE(row.pk, "reject"), {"expected_version": row.row_version}, format="json"
    )
    assert resp.status_code == 400
    details = resp.json()["error"]["details"]
    assert details == {
        "field": "reason",
        "from": ProgressStatus.DRAFT,
        "to": ProgressStatus.REJECTED,
    }
    assert ProgressUpdate.objects.get(pk=row.pk).status == ProgressStatus.DRAFT


def test_module_docstrings_reference_existing_rollup_functions():
    """Истиноди ``services_rollup.X`` дар docstring бояд воқеан вуҷуд дошта бошад."""
    names = set(re.findall(r"services_rollup\.([A-Za-z_][A-Za-z0-9_]*)", models_progress.__doc__))
    assert names
    assert sorted(name for name in names if not hasattr(rollup, name)) == []


def test_full_api_flow_from_draft_to_approved(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    created = client.post(
        UPDATES(),
        {"wbs_node": str(world["t1"].pk), "percent": "45.00", "note": "девор"},
        format="json",
    )
    assert created.status_code == 201
    row_id = created.json()["id"]
    version = created.json()["row_version"]

    submitted = client.post(UPDATE(row_id, "submit"), {"expected_version": version}, format="json")
    assert submitted.status_code == 200
    approved = client.post(
        UPDATE(row_id, "approve"),
        {"expected_version": submitted.json()["row_version"]},
        format="json",
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == ProgressStatus.APPROVED
    assert approved.json()["approved_at"] is not None
    assert ProgressUpdate.objects.get(pk=row_id).percent == Decimal("45.00")
