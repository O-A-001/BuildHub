"""Phase 15 — ``GET /api/v1/field/today/``: ҷамъбасти «рӯзи ман».

Ин файл маҳз он чизеро месанҷад, ки дар ҷамъбасти бисёрбахши сатҳи корбар
ХОМӮШ вайрон мешавад:

1. ҳар бахш маълумоти ХУДРО медиҳад ва сатри бегона намегирад;
2. бахши бе иҷозат дар ҷавоб УМУМАН НЕСТ (муҳимтарин — «холӣ» дурӯғ мебуд);
3. бахши модуле, ки план намедиҳад, низ нест;
4. cross-tenant — ҳеҷ сатри ширкати дигар;
5. буҷети дархост аз ҲАҶМи маълумот вобаста нест (3 ↔ 30 объект);
6. throttle — аз ҳад зиёд → 429 бо коди устувор;
7. ``check_throttle_scopes`` тоза мемонад.

*** ЧАРО РОҲ БО ``reverse`` ГИРИФТА МЕШАВАД ***

Ҳамон дарси ``tests/test_construction_tasks.py``: роҳи дастнависи тест роҳи
худашро месанҷад, на роҳи production. ``reverse("field-today")`` аз URLconf-и
ВОҚЕӢ мехонад ва тағйири он фавран ``NoReverseMatch`` медиҳад.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.api.errors import ErrorCode
from apps.common.throttling import FIELD_SCOPES, ThrottleScope, missing_throttle_scopes
from apps.construction.models import ConstructionLocation, ConstructionRoleAssignment
from apps.construction.models_defect import ConstructionDefect, DefectStatus
from apps.construction.models_inspection import Inspection, InspectionStatus, InspectionType
from apps.construction.models_task import ConstructionTask, ConstructionTaskAssignee
from apps.equipment.models_equipment import Equipment, EquipmentAssignment
from apps.field import services_today
from apps.memberships.models import Membership
from apps.notifications.models import Notification
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.models import Plan, Subscription
from apps.warehouse.models_issues import MaterialIssue
from apps.warehouse.models_stock import Warehouse
from apps.workforce.models_attendance import (
    AttendanceRecord,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
)
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db, pytest.mark.security, pytest.mark.api]

URL = reverse("field-today")

#: Ҳамаи иҷозатҳое, ки ҳашт бахши ҷавоб талаб мекунанд.
ALL_SECTION_CODES = {section.code for section in services_today.SECTIONS}
SECTION_PERMISSIONS = {section.code: section.permission for section in services_today.SECTIONS}

#: Буҷети ЧЕНШУДАи як дархости пурра (ҳашт бахш) + захираи хурд.
#:
#: 【ЧАРО ДУ РАҚАМ ВА ЧАРО ОНҲО САХТДАСТӢ ҲАСТАНД】Баробарии «3 ↔ 30 объект»
#: N+1-ро мегирад, вале як хатои дигарро НЕ: пурсиши доимии беҳуда (масалан
#: даъвати такрории ``get_subscription`` барои ҳар бахш) ҳам дар 3 объект ва
#: ҳам дар 30 ЯК хел зиёд мешавад ва тести баробарӣ сабз мемонад. Ҳадди
#: мутлақ маҳз ҳаминро мегирад. Ҳангоми навиштан: 33 (HTTP) ва 27 (сервис).
MAX_HTTP_QUERIES = 36
MAX_SERVICE_QUERIES = 30

_SEQ = {"n": 0}


def _seq() -> int:
    _SEQ["n"] += 1
    return _SEQ["n"]


@pytest.fixture(autouse=True)
def _clean_throttle_cache():
    """Сатили throttle байни тестҳо «сироят» мекунад — ҳамон эҳтиёти Phase 10."""
    cache.clear()
    yield
    cache.clear()


# =============================================================================
# Фикстураҳо
# =============================================================================
def _member(company, user, role: str = "engineer") -> Membership:
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _member_with_codes(company, user, codes) -> Membership:
    """Узвият бо нақши фармоишии дорои МАҲЗ ҳамин кодҳо.

    Шаблонҳои системавӣ барои санҷиши бахш ба бахш кор намекунанд: нақши
    ``engineer`` ҳамаи ҳашт кодро дорад ва тести «бе иҷозат» ҳамеша сабз
    мешуд. Нақши фармоишӣ маҳз он чизро медиҳад, ки тест мехоҳад.
    """
    role = Role.objects.create(
        company=company,
        code=f"field-test-{_seq()}",
        name="Field test role",
        is_system=False,
        is_custom=True,
        is_active=True,
    )
    RolePermission.objects.bulk_create(
        [
            RolePermission(role=role, permission=permission)
            for permission in Permission.objects.filter(code__in=sorted(codes))
        ]
    )
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


def _project(company, code: str | None = None) -> Project:
    return Project.objects.create(
        company=company, name="Almos Residence", code=code or f"F{_seq():04d}", currency="TJS"
    )


def _worker(company, user) -> WorkerProfile:
    return WorkerProfile.objects.create(
        company=company,
        user=user,
        worker_number=f"W{_seq():04d}",
        first_name="Ҷамшед",
        last_name="Каримов",
        status=WorkerProfile.Status.ACTIVE,
    )


def _warehouse(company) -> Warehouse:
    return Warehouse.objects.create(company=company, code=f"WH{_seq():03d}", name="Анбори марказӣ")


def _task(company, project, **kwargs) -> ConstructionTask:
    kwargs.setdefault("title", "Бетонрезии таҳкурсӣ")
    kwargs.setdefault("status", ConstructionTask.Status.IN_PROGRESS)
    return ConstructionTask.objects.create(company=company, project=project, **kwargs)


def _location(company, project) -> ConstructionLocation:
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.PROJECT,
        label=f"Ҷой {_seq()}",
    )


def _defect(company, project, **kwargs) -> ConstructionDefect:
    kwargs.setdefault("title", "Тарқиши девор")
    kwargs.setdefault("short_code", f"D{_seq():04d}")
    kwargs.setdefault("status", DefectStatus.ASSIGNED)
    # ``location`` дар домен ҲАТМист (ниг. эзоҳи модел) — фикстура онро
    # ошкоро месозад, на «як бор барои ҳама», то ҳар нуқс ҷои худро дошта бошад.
    kwargs.setdefault("location", _location(company, project))
    return ConstructionDefect.objects.create(company=company, project=project, **kwargs)


def _inspection(company, project, **kwargs) -> Inspection:
    kwargs.setdefault("title", "Санҷиши арматура")
    kwargs.setdefault("inspection_type", InspectionType.STRUCTURAL)
    kwargs.setdefault("status", InspectionStatus.SCHEDULED)
    return Inspection.objects.create(company=company, project=project, **kwargs)


def _issue(company, project, warehouse, **kwargs) -> MaterialIssue:
    kwargs.setdefault("number", f"ISS{_seq():04d}")
    kwargs.setdefault("status", MaterialIssue.Status.REQUESTED)
    return MaterialIssue.objects.create(
        company=company, project=project, warehouse=warehouse, **kwargs
    )


def _assignment(company, project, user, **kwargs) -> EquipmentAssignment:
    equipment = Equipment.objects.create(
        company=company, code=f"EQ{_seq():04d}", name="Кран мунарало"
    )
    kwargs.setdefault("started_at", timezone.now())
    kwargs.setdefault("status", EquipmentAssignment.Status.ACTIVE)
    return EquipmentAssignment.objects.create(
        company=company, project=project, equipment=equipment, responsible=user, **kwargs
    )


@pytest.fixture
def world(make_company, make_user):
    """Як прораб бо маълумоти ҲАР ҳашт бахш — ва «шум»-и муқобил дар ҳар яке.

    Дар ҳар бахш қасдан сатрҳое ҳастанд, ки набояд шумурда шаванд: вазифаи
    касси дигар, нуқси басташуда, санҷиши дирӯза, додани аллакай иҷрошуда,
    таҷҳизоти баргардонидашуда ва огоҳиномаи хондашуда. Бе онҳо тест танҳо
    «чизе ҳаст» -ро исбот мекард, на «маҳз ҳамин ҳаст».
    """
    company, _owner, _owner_membership = make_company("Almos", slug=f"almos-{uuid.uuid4().hex[:8]}")
    user = make_user()
    other = make_user()
    membership = _member(company, user)
    _member(company, other)

    project = _project(company)
    ConstructionRoleAssignment.objects.create(
        company=company,
        project=project,
        user=user,
        role=ConstructionRoleAssignment.Role.FOREMAN,
    )
    today = timezone.localdate()
    warehouse = _warehouse(company)

    # --- баст ва ҳозирӣ ---
    worker = _worker(company, user)
    template = ShiftTemplate.objects.create(
        company=company, name="Рӯзона", start_time=dt.time(8, 0), end_time=dt.time(17, 0)
    )
    shift = WorkShift.objects.create(
        company=company,
        worker=worker,
        project=project,
        template=template,
        date=today,
        planned_start=timezone.now() - dt.timedelta(hours=2),
        planned_end=timezone.now() + dt.timedelta(hours=6),
    )
    attendance = AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=project,
        shift=shift,
        date=today,
        check_in=timezone.now() - dt.timedelta(hours=2),
        status=AttendanceStatus.PRESENT,
    )

    # --- вазифаҳо: 1 масъул + 1 иҷрокунанда + 1 мӯҳлатгузашта ---
    own = _task(company, project, responsible_user=user)
    shared = _task(company, project, title="Обногузаронӣ")
    ConstructionTaskAssignee.objects.create(company=company, task=shared, user=user)
    overdue_task = _task(
        company, project, responsible_user=user, planned_end_date=today - dt.timedelta(days=3)
    )
    _task(company, project, responsible_user=other, title="Кори каси дигар")
    _task(
        company,
        project,
        responsible_user=user,
        status=ConstructionTask.Status.VERIFIED,
        title="Кори қабулшуда",
    )

    # --- санҷишҳо: 1 имрӯза; дирӯза ва бекоршуда набояд ба ҳисоб раванд ---
    inspection = _inspection(company, project, inspector=user, scheduled_at=timezone.now())
    _inspection(
        company,
        project,
        inspector=user,
        scheduled_at=timezone.now() - dt.timedelta(days=1),
        title="Санҷиши дирӯза",
    )
    _inspection(
        company,
        project,
        inspector=user,
        scheduled_at=timezone.now(),
        status=InspectionStatus.CANCELLED,
        title="Санҷиши бекоршуда",
    )
    _inspection(company, project, inspector=other, scheduled_at=timezone.now())

    # --- нуқсҳо: 1 кушода + 1 мӯҳлатгузашта; басташуда ва бегона не ---
    defect = _defect(company, project, assigned_to=user)
    overdue_defect = _defect(
        company, project, assigned_to=user, due_date=today - dt.timedelta(days=2)
    )
    # ``verified`` бе ду мӯҳри вақт constraint-и базаро мешиканад
    # (``ck_defect_verified_has_timestamp``/``ck_defect_resolved_has_timestamp``).
    _defect(
        company,
        project,
        assigned_to=user,
        status=DefectStatus.VERIFIED,
        resolved_at=timezone.now(),
        verified_at=timezone.now(),
    )
    _defect(company, project, assigned_to=other)

    # --- расониданиҳо: 1 ба лоиҳаи ман + 1 бо дархости ман; иҷрошуда не ---
    issue_project = _issue(company, project, warehouse, requested_by=other)
    other_project = _project(company)
    issue_mine = _issue(company, other_project, warehouse, requested_by=user)
    _issue(
        company,
        project,
        warehouse,
        requested_by=other,
        status=MaterialIssue.Status.ISSUED,
    )
    _issue(company, other_project, warehouse, requested_by=other)

    # --- таҷҳизот: 1 фаъол + 1 мӯҳлатгузашта; баргардонидашуда не ---
    equipment = _assignment(company, project, user)
    _assignment(company, project, user, status=EquipmentAssignment.Status.OVERDUE)
    _assignment(
        company,
        project,
        user,
        status=EquipmentAssignment.Status.RETURNED,
        returned_at=timezone.now(),
    )
    _assignment(company, project, other)

    # --- огоҳиномаҳо ---
    Notification.objects.create(company=company, recipient=user, type="task.assigned", title="Нав")
    Notification.objects.create(
        company=company,
        recipient=user,
        type="task.assigned",
        title="Хондашуда",
        status=Notification.Status.READ,
    )
    Notification.objects.create(
        company=company, recipient=other, type="task.assigned", title="Бегона"
    )

    return {
        "company": company,
        "user": user,
        "other": other,
        "membership": membership,
        "project": project,
        "worker": worker,
        "shift": shift,
        "attendance": attendance,
        "tasks": (own, shared, overdue_task),
        "inspection": inspection,
        "defects": (defect, overdue_defect),
        "issues": (issue_project, issue_mine),
        "equipment": equipment,
        "warehouse": warehouse,
        "today": today,
    }


def _payload(world, auth_client, client=None):
    client = client or auth_client(world["user"], world["company"])
    response = client.get(URL)
    assert response.status_code == 200, response.data
    return response.json()


# =============================================================================
# 1. Ҳар бахш маълумоти ДУРУСТ медиҳад
# =============================================================================
def test_every_section_is_present_for_a_full_role(world, auth_client):
    body = _payload(world, auth_client)

    assert set(body["sections"]) == ALL_SECTION_CODES
    # `sections` бояд маҳз ҳамон калидҳоеро номбар кунад, ки дар ҷавобанд —
    # рӯйхати аз бадан ҷудошуда мизоҷро ба калиди мавҷуднабуда мебурд.
    assert all(code in body for code in body["sections"])
    assert body["date"] == world["today"].isoformat()
    assert body["timezone"]


def test_shift_section_reports_the_open_check_in(world, auth_client):
    shift = _payload(world, auth_client)["shift"]

    assert shift["worker_id"] == str(world["worker"].pk)
    assert shift["shift"]["id"] == str(world["shift"].pk)
    assert shift["shift"]["template_name"] == "Рӯзона"
    assert shift["attendance"]["id"] == str(world["attendance"].pk)
    assert shift["checked_in"] is True


def test_shift_section_exists_but_is_empty_without_a_worker_profile(world, auth_client):
    """«Иҷозат надорам» ва «профил надорам» ду ҷавоби гуногунанд."""
    WorkerProfile.objects.filter(pk=world["worker"].pk).delete()

    shift = _payload(world, auth_client)["shift"]

    assert shift == {"worker_id": None, "shift": None, "attendance": None, "checked_in": False}


def test_tasks_section_merges_both_assignment_paths(world, auth_client):
    """Масъул ВА иҷрокунанда — ҳарду роҳ, бе такрор."""
    tasks = _payload(world, auth_client)["tasks"]

    assert tasks["total"] == 3
    assert tasks["overdue"] == 1
    ids = [item["id"] for item in tasks["items"]]
    assert sorted(ids) == sorted(str(task.pk) for task in world["tasks"])
    assert len(ids) == len(set(ids))
    # Мӯҳлатгузашта аввал меистад — ҳамон тартиби экрани объект.
    assert tasks["items"][0]["is_overdue"] is True


def test_inspections_section_covers_only_today(world, auth_client):
    inspections = _payload(world, auth_client)["inspections"]

    assert inspections["total"] == 1
    assert [item["id"] for item in inspections["items"]] == [str(world["inspection"].pk)]


def test_defects_section_counts_overdue_separately(world, auth_client):
    defects = _payload(world, auth_client)["defects"]
    open_defect, overdue_defect = world["defects"]

    assert defects["total"] == 2
    assert defects["overdue"] == 1
    assert {item["id"] for item in defects["items"]} == {
        str(open_defect.pk),
        str(overdue_defect.pk),
    }
    overdue_row = next(item for item in defects["items"] if item["id"] == str(overdue_defect.pk))
    assert overdue_row["is_overdue"] is True


def test_deliveries_section_joins_my_projects_and_my_requests(world, auth_client):
    deliveries = _payload(world, auth_client)["deliveries"]
    by_project, by_request = world["issues"]

    assert deliveries["total"] == 2
    assert {item["id"] for item in deliveries["items"]} == {
        str(by_project.pk),
        str(by_request.pk),
    }


def test_deliveries_scope_never_falls_back_to_the_whole_company(world, auth_client, make_user):
    """Корбари бе таъиноти лоиҳа танҳо дархостҳои ХУДРО мебинад, на ҳамаро.

    Маҳз ҳамин ҷо хатари классикии ҳар қабати scope аст: рӯйхати холии
    лоиҳаҳо набояд ба «филтр нест» табдил ёбад.
    """
    stranger = make_user()
    _member(world["company"], stranger)

    body = _payload(world, auth_client, client=auth_client(stranger, world["company"]))

    assert body["deliveries"]["total"] == 0
    assert body["deliveries"]["items"] == []


def test_equipment_section_lists_only_what_is_in_my_hands(world, auth_client):
    equipment = _payload(world, auth_client)["equipment"]

    assert equipment["total"] == 2
    assert equipment["overdue"] == 1
    assert str(world["equipment"].pk) in {item["id"] for item in equipment["items"]}


def test_notifications_section_counts_only_my_unread(world, auth_client):
    assert _payload(world, auth_client)["notifications"] == {"unread": 1}


def test_preview_is_capped_but_the_total_is_not(world, auth_client):
    """``items`` буриши сабук аст; ``total`` рақами ҲАҚИҚӢ мемонад."""
    for _ in range(services_today.PREVIEW_LIMIT + 3):
        _task(world["company"], world["project"], responsible_user=world["user"])

    tasks = _payload(world, auth_client)["tasks"]

    assert tasks["total"] == 3 + services_today.PREVIEW_LIMIT + 3
    assert len(tasks["items"]) == services_today.PREVIEW_LIMIT


# =============================================================================
# 2. Бахши бе иҷозат УМУМАН НЕСТ (муҳимтарин)
# =============================================================================
@pytest.mark.parametrize("dropped", sorted(ALL_SECTION_CODES - {"tasks", "inspections", "defects"}))
def test_section_is_absent_without_its_permission(world, auth_client, make_user, dropped):
    """Бахш нест — на 403 ва на «холӣ».

    Бахши холӣ дурӯғи хатарнок аст: прораб «нуқс надорам» мехонад, дар ҳоле
    ки ӯ танҳо ҳаққи дидани нуқсро надорад.

    ``tasks``/``inspections``/``defects`` дар параметрҳо нестанд, зеро иҷозати
    онҳо худи дарвозаи ВУРУДи endpoint аст (``construction.view``) — бе он
    дархост то сервис намерасад ва ҳолати он бо тести 403-и алоҳида пӯшонида
    мешавад.
    """
    codes = (set(SECTION_PERMISSIONS.values()) - {SECTION_PERMISSIONS[dropped]}) | {
        "construction.view"
    }
    user = make_user()
    _member_with_codes(world["company"], user, codes)

    body = _payload(world, auth_client, client=auth_client(user, world["company"]))

    # Интизорӣ аз ҲАМОН реестр ҳисоб мешавад: `deliveries` ва `equipment` ЯК
    # иҷозат доранд, бинобар ин гирифтани `warehouse.view` ҲАРДУро мебарад ва
    # рақами сахтдастии «минус як» дурӯғ мебуд.
    expected = {code for code, need in SECTION_PERMISSIONS.items() if need in codes}
    assert dropped not in expected
    assert dropped not in body
    assert set(body["sections"]) == expected
    # Бахшҳои дигар мемонанд — дарвоза бахш ба бахш аст, на ҳама ё ҳеҷ.
    assert expected


def test_entry_gate_denies_a_user_without_construction_view(world, auth_client, make_user):
    user = make_user()
    _member_with_codes(world["company"], user, {"notification.view"})

    response = auth_client(user, world["company"]).get(URL)

    assert response.status_code == 403
    assert response.data["error"]["code"] == ErrorCode.PERMISSION_DENIED
    assert response.data["error"]["details"]["required_permission"] == "construction.view"


def test_unauthenticated_request_is_rejected(api):
    assert api.get(URL).status_code == 401


# =============================================================================
# 3. Имконияти план — бахши нахаридашуда нест
# =============================================================================
def _plan_without(company, missing: str) -> Plan:
    """Плане, ки ҲАМА чизро медиҳад, ғайр аз як имконият."""
    entitlement_map = {
        Feature.CONSTRUCTION: True,
        Feature.WORKFORCE: True,
        Feature.WAREHOUSE: True,
        Feature.EQUIPMENT: True,
    }
    entitlement_map[missing] = False
    plan = Plan.objects.create(
        code=f"field-{missing}-{_seq()}", name="Field test plan", entitlements=entitlement_map
    )
    Subscription.objects.filter(company=company).update(
        plan=plan, plan_code=plan.code, status=Subscription.Status.ACTIVE
    )
    return plan


@pytest.mark.parametrize(
    ("feature", "hidden", "kept"),
    [
        (Feature.WORKFORCE, "shift", "tasks"),
        (Feature.WAREHOUSE, "deliveries", "equipment"),
        (Feature.EQUIPMENT, "equipment", "deliveries"),
    ],
)
def test_section_is_absent_when_the_plan_does_not_include_it(
    world, auth_client, feature, hidden, kept
):
    """Дарвозаи план ҳам бахш ба бахш аст — на ҳама ё ҳеҷ.

    ``deliveries`` ва ``equipment`` ЯК иҷозат доранд, вале ДУ имконияти
    гуногун: бастани ``warehouse`` набояд таҷҳизотро гум кунад ва баръакс.
    """
    _plan_without(world["company"], feature)

    body = _payload(world, auth_client)

    assert hidden not in body
    assert kept in body


def test_core_sections_survive_a_plan_without_any_module(world, auth_client):
    """Зангӯла ва сабади тасдиқ ба ҳеҷ модул баста нестанд (ҳастаи маҳсул)."""
    plan = Plan.objects.create(
        code=f"field-bare-{_seq()}", name="Bare", entitlements={Feature.CONSTRUCTION: True}
    )
    Subscription.objects.filter(company=world["company"]).update(
        plan=plan, plan_code=plan.code, status=Subscription.Status.ACTIVE
    )

    body = _payload(world, auth_client)

    assert set(body["sections"]) == {
        "tasks",
        "inspections",
        "defects",
        "notifications",
        "approvals",
    }


def test_field_feature_gate_matches_requires_feature(world):
    """Дарвозаи нарми ин апп бо ``gate_feature``-и DRF як хел рафтор мекунад.

    ``feature_allowed`` қоидаи ``gate_feature``-ро аз ЯК сатри обуна такрор
    мекунад (сабаб дар docstring-и он). Такрор қарз аст ва ҳамин тест онро
    мебандад: ҳар ду натиҷа — ҳам «раво», ҳам «не» — санҷида мешаванд.
    """
    company = world["company"]

    # (1) манбаи entitlement умуман нест → ҳарду fail-OPEN.
    Subscription.objects.filter(company=company).update(plan=None, entitlements={})
    subscription = entitlements.get_subscription(company)
    entitlements.gate_feature(company, Feature.CONSTRUCTION)
    assert services_today.feature_allowed(subscription, Feature.CONSTRUCTION) is True

    # (2) план ҳаст, вале имконият нест → ҳарду рад мекунанд.
    _plan_without(company, Feature.WAREHOUSE)
    subscription = entitlements.get_subscription(company)
    with pytest.raises(err.FeatureNotAvailable):
        entitlements.gate_feature(company, Feature.WAREHOUSE)
    assert services_today.feature_allowed(subscription, Feature.WAREHOUSE) is False
    assert services_today.feature_allowed(subscription, Feature.CONSTRUCTION) is True

    # (3) обунаи ғайрифаъол → ҳатто имконияти харидашуда роҳ намедиҳад.
    Subscription.objects.filter(company=company).update(status=Subscription.Status.EXPIRED)
    subscription = entitlements.get_subscription(company)
    assert services_today.feature_allowed(subscription, Feature.CONSTRUCTION) is False


# =============================================================================
# 4. Cross-tenant
# =============================================================================
def test_no_row_from_another_company_leaks(world, auth_client, make_company):
    """ҲАМОН корбар дар ДУ ширкат — ҷавоб танҳо ширкати дархостро мебинад."""
    user = world["user"]
    other_company, _owner, _m = make_company("Beta", slug=f"beta-{uuid.uuid4().hex[:8]}")
    _member(other_company, user)
    other_project = _project(other_company)
    ConstructionRoleAssignment.objects.create(
        company=other_company,
        project=other_project,
        user=user,
        role=ConstructionRoleAssignment.Role.FOREMAN,
    )
    other_warehouse = _warehouse(other_company)
    _task(other_company, other_project, responsible_user=user, title="Кори ширкати Beta")
    _defect(other_company, other_project, assigned_to=user)
    _inspection(other_company, other_project, inspector=user, scheduled_at=timezone.now())
    _issue(other_company, other_project, other_warehouse, requested_by=user)
    _assignment(other_company, other_project, user)
    Notification.objects.create(
        company=other_company, recipient=user, type="task.assigned", title="Beta"
    )
    beta_worker = _worker(other_company, user)

    body = _payload(world, auth_client)

    assert body["tasks"]["total"] == 3
    assert body["defects"]["total"] == 2
    assert body["inspections"]["total"] == 1
    assert body["deliveries"]["total"] == 2
    assert body["equipment"]["total"] == 2
    assert body["notifications"]["unread"] == 1
    assert body["shift"]["worker_id"] != str(beta_worker.pk)


def test_soft_deleted_rows_are_invisible(world, auth_client):
    """``for_company`` рӯи manager-и зинда меравад — сатри ҳазфшуда намеояд."""
    world["tasks"][0].soft_delete(by=world["user"])
    world["defects"][0].soft_delete(by=world["user"])

    body = _payload(world, auth_client)

    assert body["tasks"]["total"] == 2
    assert body["defects"]["total"] == 1


# =============================================================================
# 5. Буҷети дархост
# =============================================================================
def _bulk(world, count: int) -> None:
    """Ҳаҷмро дар ҳар бахш зиёд мекунад — сохтори ҷавоб тағйир намеёбад."""
    company, project, user = world["company"], world["project"], world["user"]
    warehouse = world["warehouse"]
    for _ in range(count):
        _task(company, project, responsible_user=user)
        _defect(company, project, assigned_to=user)
        _inspection(company, project, inspector=user, scheduled_at=timezone.now())
        _issue(company, project, warehouse, requested_by=user)
        _assignment(company, project, user)
        Notification.objects.create(
            company=company, recipient=user, type="task.assigned", title="Нав"
        )


def test_query_budget_is_flat(world, auth_client, make_user):
    """3 объект ва 30 объект → ҲАМОН шумораи пурсиш.

    Ҳар бахш маҳдудияти сахти худро дорад (як ``aggregate`` + як пешнамоиши
    ``LIMIT``), иҷозатҳо ва обуна ЯК бор гирифта мешаванд. Агар рӯзе касе дар
    сохтани сатр ҳалқаи нав кушояд, маҳз ҳамин тест онро мегирад.
    """
    client = auth_client(world["user"], world["company"])

    _bulk(world, 3)
    with CaptureQueriesContext(connection) as small:
        assert client.get(URL).status_code == 200

    _bulk(world, 27)
    with CaptureQueriesContext(connection) as large:
        assert client.get(URL).status_code == 200

    assert len(large) == len(small), "\n".join(q["sql"] for q in large.captured_queries)
    # Ҳадди боло — то «собит, вале 200-то» ҳам камбудӣ ҳисоб шавад. Рақами
    # ЧЕНШУДА ҳангоми навиштани ин тест ҳашт бахши пурра дар як дархости HTTP
    # аст (auth + tenant + иҷозат + обуна + бахшҳо).
    assert len(small) <= MAX_HTTP_QUERIES, len(small)


def test_service_budget_does_not_grow_with_sections_data(world, django_assert_num_queries):
    """Ҳамон санҷиш дар сатҳи СЕРВИС — бе қабати HTTP ва бе шумориши auth."""
    _bulk(world, 3)
    with CaptureQueriesContext(connection) as small:
        services_today.build_today(
            world["company"], user=world["user"], membership=world["membership"]
        )

    _bulk(world, 27)
    with CaptureQueriesContext(connection) as large:
        services_today.build_today(
            world["company"], user=world["user"], membership=world["membership"]
        )

    assert len(large) == len(small), "\n".join(q["sql"] for q in large.captured_queries)
    assert len(small) <= MAX_SERVICE_QUERIES, len(small)


# =============================================================================
# 6. Throttle
# =============================================================================
def test_today_is_throttled(world, auth_client, settings):
    settings.REST_FRAMEWORK = {
        **settings.REST_FRAMEWORK,
        "DEFAULT_THROTTLE_RATES": {
            **settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"],
            ThrottleScope.FIELD_TODAY: "2/min",
        },
    }
    cache.clear()
    client = auth_client(world["user"], world["company"])

    assert client.get(URL).status_code == 200
    assert client.get(URL).status_code == 200
    blocked = client.get(URL)

    assert blocked.status_code == 429
    assert blocked.data["error"]["code"] == ErrorCode.RATE_LIMITED


def test_throttle_bucket_is_per_company_and_user(world, auth_client, make_company, settings):
    """Сатили ҳамон корбар дар ширкати ДИГАР ҷудост (``CompanyScopedRateThrottle``)."""
    settings.REST_FRAMEWORK = {
        **settings.REST_FRAMEWORK,
        "DEFAULT_THROTTLE_RATES": {
            **settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"],
            ThrottleScope.FIELD_TODAY: "1/min",
        },
    }
    cache.clear()
    other_company, _owner, _m = make_company("Gamma", slug=f"gamma-{uuid.uuid4().hex[:8]}")
    _member(other_company, world["user"])

    assert auth_client(world["user"], world["company"]).get(URL).status_code == 200
    assert auth_client(world["user"], world["company"]).get(URL).status_code == 429
    assert auth_client(world["user"], other_company).get(URL).status_code == 200


# =============================================================================
# 7. Танзимот
# =============================================================================
def test_field_scopes_are_configured():
    """``field_today`` бояд дар ``DEFAULT_THROTTLE_RATES`` rate дошта бошад."""
    assert missing_throttle_scopes(FIELD_SCOPES) == ()


def test_system_check_reports_no_missing_scope():
    from apps.common.throttling import check_throttle_scopes

    assert check_throttle_scopes() == []


def test_the_view_declares_the_field_scope():
    """Scope-и view ва реестри ``FIELD_SCOPES`` набояд аз ҳам ҷудо шаванд."""
    from apps.field.views import FieldTodayView

    assert FieldTodayView.throttle_scope in FIELD_SCOPES


def test_money_and_progress_stay_decimal(world, auth_client):
    """``progress_percent`` ``Decimal`` мемонад — ҳеҷ ҷо ``float``."""
    task = world["tasks"][0]
    ConstructionTask.objects.filter(pk=task.pk).update(progress_percent=Decimal("33.33"))

    payload = services_today.build_today(
        world["company"], user=world["user"], membership=world["membership"]
    )
    row = next(item for item in payload["tasks"]["items"] if item["id"] == str(task.pk))

    assert isinstance(row["progress_percent"], Decimal)
