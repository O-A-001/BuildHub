"""Phase 6.8 — таҷҳизот: таъин, ҳисобкунак, хизматрасонӣ, корношоямӣ, ҳуҷҷат.

Ҳамон қарордоди ``test_procurement_suppliers``: тестҳо ROOT_URLCONF-и
ВОҚЕИРО мезананд (бе ``pytest.mark.urls``) — вайрон шудани сабти router маҳз
ҳамин ҷо сурх мешавад.
"""

from __future__ import annotations

import uuid
from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.equipment import services_equipment
from apps.equipment.models_equipment import (
    Equipment,
    EquipmentAssignment,
    EquipmentDowntime,
    EquipmentMaintenancePlan,
    EquipmentMaintenanceRecord,
    EquipmentMeterReading,
    EquipmentUsageLog,
    MaintenanceKind,
)
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

CATEGORIES_URL = "/api/v1/equipment/categories/"
EQUIPMENT_URL = "/api/v1/equipment/equipment/"
ASSIGNMENTS_URL = "/api/v1/equipment/assignments/"
USAGE_URL = "/api/v1/equipment/usage-logs/"
PLANS_URL = "/api/v1/equipment/maintenance-plans/"
RECORDS_URL = "/api/v1/equipment/maintenance-records/"
DOWNTIMES_URL = "/api/v1/equipment/downtimes/"
DOCUMENTS_URL = "/api/v1/equipment/documents/"


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="warehouse_manager", *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _equipment(company, actor, **overrides) -> Equipment:
    data = {
        "company": company,
        "code": f"EQ-{uuid.uuid4().hex[:8]}",
        "name": "Экскаватор",
        "meter_type": Equipment.MeterType.HOURS,
        "created_by": actor,
        "updated_by": actor,
    }
    data.update(overrides)
    return Equipment.objects.create(**data)


def _project(company) -> Project:
    return Project.objects.create(
        company=company, name="Лоиҳаи асосӣ", code=f"PRJ-{uuid.uuid4().hex[:6]}"
    )


def _file(company) -> FileObject:
    return FileObject.objects.create(
        company=company,
        original_filename="doc.pdf",
        object_key=f"companies/{company.id}/equipment/{uuid.uuid4()}",
        bucket="test",
        content_type="application/pdf",
        status=FileObject.Status.READY,
    )


def _assign_body(project, responsible, version=1, **overrides) -> dict:
    body = {
        "expected_version": version,
        "project": str(project.pk),
        "responsible": str(responsible.pk),
        "condition_out": "Пурра коршоям",
    }
    body.update(overrides)
    return body


# =============================================================================
# Категория ва CRUD-и таҷҳизот
# =============================================================================
def test_category_create_and_duplicate_code_conflict(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)

    created = client.post(CATEGORIES_URL, {"name": "Кранҳо", "code": "CRANE"}, format="json")
    assert created.status_code == 201
    duplicate = client.post(CATEGORIES_URL, {"name": "Такрор", "code": "CRANE"}, format="json")
    assert duplicate.status_code == 409


def test_equipment_create_api_and_duplicate_code(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)

    created = client.post(
        EQUIPMENT_URL,
        {"code": "EXC-01", "name": "Экскаватор CAT", "meter_type": "hours"},
        format="json",
    )
    assert created.status_code == 201
    assert created.data["status"] == "available"
    assert Decimal(created.data["meter_value"]) == Decimal("0")

    duplicate = client.post(EQUIPMENT_URL, {"code": "EXC-01", "name": "Дигар"}, format="json")
    assert duplicate.status_code == 409


def test_equipment_create_forbidden_without_manage(make_company, make_user, auth_client):
    company, _, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # warehouse.view танҳо
    client = auth_client(viewer, company)
    response = client.post(EQUIPMENT_URL, {"code": "X", "name": "Мамнӯъ"}, format="json")
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


def test_equipment_patch_requires_version_and_stale_conflict(make_company, make_user, auth_client):
    company, _, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, manager)
    url = f"{EQUIPMENT_URL}{equipment.pk}/"

    no_version = client.patch(url, {"name": "Нав"}, format="json")
    assert no_version.status_code == 400

    stale = client.patch(url, {"name": "Нав", "expected_version": 99}, format="json")
    assert stale.status_code == 409
    assert stale.data["error"]["code"] == "stale_version"

    ok = client.patch(url, {"name": "Нав", "expected_version": 1}, format="json")
    assert ok.status_code == 200
    assert ok.data["name"] == "Нав"
    assert ok.data["row_version"] == 2


def test_equipment_destroy_with_active_assignment_conflict(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    project = _project(company)
    services_equipment.assign(
        equipment, actor=owner, expected_version=1, project=project, responsible=owner
    )

    equipment.refresh_from_db()
    response = client.delete(
        f"{EQUIPMENT_URL}{equipment.pk}/",
        {"expected_version": equipment.row_version},
        format="json",
    )
    assert response.status_code == 409
    assert Equipment.objects.filter(pk=equipment.pk).exists()


# =============================================================================
# Таъин: available -> assigned
# =============================================================================
def test_assign_from_available_api(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    project = _project(company)

    response = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/assign/",
        _assign_body(project, manager),
        format="json",
    )
    assert response.status_code == 201
    assert response.data["status"] == "active"
    assert response.data["condition_out"] == "Пурра коршоям"

    equipment.refresh_from_db()
    assert equipment.status == Equipment.Status.ASSIGNED
    assert equipment.current_project_id == project.pk
    assert AuditEvent.objects.filter(
        company=company, action="equipment.assigned", entity_id=str(equipment.pk)
    ).exists()


def test_double_assignment_conflict(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    project = _project(company)

    first = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/assign/", _assign_body(project, manager), format="json"
    )
    assert first.status_code == 201

    equipment.refresh_from_db()
    second = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/assign/",
        _assign_body(project, manager, version=equipment.row_version),
        format="json",
    )
    assert second.status_code == 409
    assert second.data["error"]["code"] == "equipment_already_assigned"
    assert (
        EquipmentAssignment.objects.filter(
            equipment=equipment, status=EquipmentAssignment.Status.ACTIVE
        ).count()
        == 1
    )


def test_assign_in_maintenance_unprocessable(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner, status=Equipment.Status.MAINTENANCE)
    project = _project(company)

    response = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/assign/", _assign_body(project, manager), format="json"
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "equipment_not_available"


@pytest.mark.parametrize("status", [Equipment.Status.OUT_OF_SERVICE, Equipment.Status.RETIRED])
def test_assign_from_dead_statuses_unprocessable(make_company, status):
    company, owner, _ = make_company()
    equipment = _equipment(company, owner, status=status)
    project = _project(company)
    with pytest.raises(err.EquipmentNotAvailable):
        services_equipment.assign(
            equipment, actor=owner, expected_version=1, project=project, responsible=owner
        )


def test_assign_maintenance_due_by_days(make_company):
    company, owner, _ = make_company()
    equipment = _equipment(
        company,
        owner,
        maintenance_interval_days=30,
        last_maintenance_at=timezone.now() - timedelta(days=40),
    )
    project = _project(company)
    with pytest.raises(err.EquipmentMaintenanceDue):
        services_equipment.assign(
            equipment, actor=owner, expected_version=1, project=project, responsible=owner
        )
    equipment.refresh_from_db()
    assert equipment.status == Equipment.Status.AVAILABLE


def test_assign_maintenance_due_by_plan_meter(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner, meter_value=Decimal("500.00"))
    EquipmentMaintenancePlan.objects.create(
        company=company,
        equipment=equipment,
        interval_meter=Decimal("250.00"),
        next_due_meter=Decimal("400.00"),
        is_active=True,
    )
    project = _project(company)

    response = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/assign/", _assign_body(project, manager), format="json"
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "equipment_maintenance_due"


def test_assign_requires_issue_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # view ҳаст, issue нест
    client = auth_client(viewer, company)
    equipment = _equipment(company, owner)
    project = _project(company)

    response = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/assign/", _assign_body(project, viewer), format="json"
    )
    assert response.status_code == 403


def test_assign_requires_expected_version(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    project = _project(company)

    body = _assign_body(project, manager)
    body.pop("expected_version")
    response = client.post(f"{EQUIPMENT_URL}{equipment.pk}/assign/", body, format="json")
    assert response.status_code == 400


def test_assign_stale_version_conflict(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    project = _project(company)

    response = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/assign/",
        _assign_body(project, manager, version=7),
        format="json",
    )
    assert response.status_code == 409
    assert response.data["error"]["code"] == "stale_version"
    equipment.refresh_from_db()
    assert equipment.status == Equipment.Status.AVAILABLE


# =============================================================================
# Баргардонӣ
# =============================================================================
def test_return_makes_available(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    project = _project(company)
    assignment = services_equipment.assign(
        equipment, actor=owner, expected_version=1, project=project, responsible=owner
    )

    equipment.refresh_from_db()
    response = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/return/",
        {"expected_version": equipment.row_version, "condition_in": "Харошида, коршоям"},
        format="json",
    )
    assert response.status_code == 200
    assert response.data["status"] == "returned"
    assert response.data["condition_in"] == "Харошида, коршоям"
    assert response.data["returned_at"] is not None

    equipment.refresh_from_db()
    assignment.refresh_from_db()
    assert equipment.status == Equipment.Status.AVAILABLE
    assert equipment.current_project is None
    assert assignment.status == EquipmentAssignment.Status.RETURNED


def test_return_without_active_assignment_conflict(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)

    response = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/return/", {"expected_version": 1}, format="json"
    )
    assert response.status_code == 409


def test_reassign_after_return_allowed(make_company):
    company, owner, _ = make_company()
    equipment = _equipment(company, owner)
    project = _project(company)
    services_equipment.assign(
        equipment, actor=owner, expected_version=1, project=project, responsible=owner
    )
    equipment.refresh_from_db()
    services_equipment.return_equipment(
        equipment, actor=owner, expected_version=equipment.row_version
    )
    equipment.refresh_from_db()
    second = services_equipment.assign(
        equipment,
        actor=owner,
        expected_version=equipment.row_version,
        project=project,
        responsible=owner,
    )
    assert second.status == EquipmentAssignment.Status.ACTIVE
    assert EquipmentAssignment.objects.filter(equipment=equipment).count() == 2


# =============================================================================
# Сабти истифода ва ҳисобкунаки монотонӣ
# =============================================================================
def test_usage_log_updates_meter_and_creates_reading(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)

    response = client.post(
        USAGE_URL,
        {
            "equipment": str(equipment.pk),
            "date": "2026-08-05",
            "hours": "8.50",
            "meter_reading": "120.00",
            "operator_label": "Раҳимҷон",
        },
        format="json",
    )
    assert response.status_code == 201

    equipment.refresh_from_db()
    assert equipment.meter_value == Decimal("120.00")
    reading = EquipmentMeterReading.objects.get(company=company, equipment=equipment)
    assert reading.reading == Decimal("120.00")
    assert reading.source == EquipmentMeterReading.Source.USAGE_LOG


def test_usage_log_meter_monotonic_decrease_rejected(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner, meter_value=Decimal("300.00"))

    response = client.post(
        USAGE_URL,
        {"equipment": str(equipment.pk), "date": "2026-08-05", "meter_reading": "250.00"},
        format="json",
    )
    assert response.status_code == 422
    assert response.data["error"]["code"] == "business_rule_violation"
    equipment.refresh_from_db()
    assert equipment.meter_value == Decimal("300.00")
    assert not EquipmentUsageLog.objects.filter(equipment=equipment).exists()


def test_usage_log_equal_meter_allowed(make_company):
    company, owner, _ = make_company()
    equipment = _equipment(company, owner, meter_value=Decimal("300.00"))
    usage = services_equipment.log_usage(
        equipment, actor=owner, date=date(2026, 8, 5), meter_reading=Decimal("300.00")
    )
    assert usage.meter_reading == Decimal("300.00")
    equipment.refresh_from_db()
    assert equipment.meter_value == Decimal("300.00")


def test_usage_log_meter_forbidden_for_meterless(make_company):
    company, owner, _ = make_company()
    equipment = _equipment(company, owner, meter_type=Equipment.MeterType.NONE)
    with pytest.raises(err.ValidationError):
        services_equipment.log_usage(
            equipment, actor=owner, date=date(2026, 8, 5), meter_reading=Decimal("10.00")
        )


def test_usage_log_requires_hours_or_meter(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)

    response = client.post(
        USAGE_URL, {"equipment": str(equipment.pk), "date": "2026-08-05"}, format="json"
    )
    assert response.status_code == 400


# =============================================================================
# Хизматрасонӣ: lifecycle ва блоки таъин
# =============================================================================
def test_start_maintenance_blocks_assignment(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    project = _project(company)

    started = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/start-maintenance/",
        {"expected_version": 1, "kind": "preventive"},
        format="json",
    )
    assert started.status_code == 201
    assert started.data["status"] == "in_progress"

    equipment.refresh_from_db()
    assert equipment.status == Equipment.Status.MAINTENANCE

    blocked = client.post(
        f"{EQUIPMENT_URL}{equipment.pk}/assign/",
        _assign_body(project, manager, version=equipment.row_version),
        format="json",
    )
    assert blocked.status_code == 422
    assert blocked.data["error"]["code"] == "equipment_not_available"


def test_start_maintenance_while_assigned_conflict(make_company):
    company, owner, _ = make_company()
    equipment = _equipment(company, owner)
    project = _project(company)
    services_equipment.assign(
        equipment, actor=owner, expected_version=1, project=project, responsible=owner
    )
    equipment.refresh_from_db()
    with pytest.raises(err.EquipmentAlreadyAssigned):
        services_equipment.start_maintenance(
            equipment,
            actor=owner,
            expected_version=equipment.row_version,
            kind=MaintenanceKind.CORRECTIVE,
        )
    equipment.refresh_from_db()
    assert equipment.status == Equipment.Status.ASSIGNED


def test_complete_maintenance_recalculates_plan_and_frees_equipment(make_company):
    company, owner, _ = make_company()
    equipment = _equipment(company, owner, meter_value=Decimal("500.00"))
    plan = EquipmentMaintenancePlan.objects.create(
        company=company,
        equipment=equipment,
        interval_days=30,
        interval_meter=Decimal("250.00"),
        is_active=True,
    )
    record = services_equipment.start_maintenance(
        equipment, actor=owner, expected_version=1, kind=MaintenanceKind.PREVENTIVE, plan=plan
    )
    before = timezone.now()
    result = services_equipment.complete_maintenance(
        record,
        actor=owner,
        expected_version=record.row_version,
        cost=Decimal("1500.00"),
        performed_by="Сервиси CAT",
    )
    assert result.status == EquipmentMaintenanceRecord.Status.COMPLETED
    assert result.cost == Decimal("1500.00")

    equipment.refresh_from_db()
    plan.refresh_from_db()
    assert equipment.status == Equipment.Status.AVAILABLE
    assert equipment.last_maintenance_at is not None
    assert equipment.last_maintenance_at >= before
    assert plan.next_due_meter == Decimal("750.00")
    assert plan.next_due_at is not None
    assert plan.next_due_at >= before + timedelta(days=29)


def test_maintenance_record_lifecycle_api(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)

    created = client.post(
        RECORDS_URL,
        {"equipment": str(equipment.pk), "kind": "inspection"},
        format="json",
    )
    assert created.status_code == 201
    assert created.data["status"] == "planned"
    url = f"{RECORDS_URL}{created.data['id']}/"

    scheduled = client.post(
        f"{url}schedule/",
        {"expected_version": created.data["row_version"], "scheduled_at": "2026-08-10T09:00:00Z"},
        format="json",
    )
    assert scheduled.status_code == 200
    assert scheduled.data["status"] == "scheduled"

    started = client.post(
        f"{url}start/", {"expected_version": scheduled.data["row_version"]}, format="json"
    )
    assert started.status_code == 200
    assert started.data["status"] == "in_progress"
    equipment.refresh_from_db()
    assert equipment.status == Equipment.Status.MAINTENANCE

    completed = client.post(
        f"{url}complete/",
        {"expected_version": started.data["row_version"], "cost": "800.00"},
        format="json",
    )
    assert completed.status_code == 200
    assert completed.data["status"] == "completed"
    equipment.refresh_from_db()
    assert equipment.status == Equipment.Status.AVAILABLE
    assert equipment.last_maintenance_at is not None


def test_maintenance_cancel_in_progress_frees_equipment(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    record = services_equipment.start_maintenance(
        equipment, actor=owner, expected_version=1, kind=MaintenanceKind.CORRECTIVE
    )

    response = client.post(
        f"{RECORDS_URL}{record.pk}/cancel/",
        {"expected_version": record.row_version},
        format="json",
    )
    assert response.status_code == 200
    assert response.data["status"] == "cancelled"
    equipment.refresh_from_db()
    assert equipment.status == Equipment.Status.AVAILABLE


def test_maintenance_invalid_transition_conflict(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    record = services_equipment.start_maintenance(
        equipment, actor=owner, expected_version=1, kind=MaintenanceKind.PREVENTIVE
    )
    completed = services_equipment.complete_maintenance(
        record, actor=owner, expected_version=record.row_version
    )

    # completed ҳолати ниҳоист — на schedule, на start.
    response = client.post(
        f"{RECORDS_URL}{record.pk}/start/",
        {"expected_version": completed.row_version},
        format="json",
    )
    assert response.status_code == 409
    assert response.data["error"]["code"] == "invalid_status_transition"


def test_maintenance_record_start_blocked_when_assigned(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    project = _project(company)

    planned = client.post(
        RECORDS_URL, {"equipment": str(equipment.pk), "kind": "preventive"}, format="json"
    ).data
    services_equipment.assign(
        equipment, actor=owner, expected_version=1, project=project, responsible=owner
    )

    response = client.post(
        f"{RECORDS_URL}{planned['id']}/start/",
        {"expected_version": planned["row_version"]},
        format="json",
    )
    assert response.status_code == 409
    assert response.data["error"]["code"] == "equipment_already_assigned"


# =============================================================================
# Корношоямӣ (downtime)
# =============================================================================
def test_downtime_open_and_resolve(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)

    opened = client.post(
        DOWNTIMES_URL,
        {
            "equipment": str(equipment.pk),
            "started_at": "2026-08-05T08:00:00Z",
            "reason": "Мотор аз кор монд",
            "severity": "high",
        },
        format="json",
    )
    assert opened.status_code == 201
    assert opened.data["status"] == "open"
    assert AuditEvent.objects.filter(
        company=company, action="equipment_downtime.opened", entity_id=opened.data["id"]
    ).exists()

    resolved = client.post(
        f"{DOWNTIMES_URL}{opened.data['id']}/resolve/",
        {"expected_version": opened.data["row_version"]},
        format="json",
    )
    assert resolved.status_code == 200
    assert resolved.data["status"] == "resolved"
    assert resolved.data["ended_at"] is not None


def test_downtime_opens_with_the_exact_body_the_ui_sends(make_company, make_user, auth_client):
    """Бе `started_at` — маҳз ҳамон бадане, ки диалоги UI мефиристад.

    【КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ТЕСТ МЕБАНДАД】
    `frontend/apps/dashboard/app/(protected)/equipment/downtime/page.tsx` танҳо
    `{equipment, reason, severity}` мефиристад — диалог майдони сана НАДОРАД.
    Backend бошад `started_at`-ро ҳатмӣ мекард, пас ҳар пахши «Сабти нав»
    HTTP 400 медод: экран 100% ноком буд.

    Тести мавҷуди `test_downtime_open_and_resolve` инро НАМЕДИД, зеро он
    ҳамеша `started_at`-и ошкоро мефиристад. Ҳамин холигоҳ камбудиро зинда
    нигоҳ дошт.

    Се қабат аллакай `None`-ро интизор буданд: сервис `started_at or now()`
    мекунад, view `data.get("started_at")` мефиристад, ва қарордоди типҳо
    `started_at?` — ихтиёрӣ эълон мекард. Танҳо serializer мухолиф буд.
    """
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)

    before = timezone.now()
    opened = client.post(
        DOWNTIMES_URL,
        {
            "equipment": str(equipment.pk),
            "reason": "Насоси гидравликӣ шикаст",
            "severity": "high",
        },
        format="json",
    )
    assert opened.status_code == 201, opened.data
    assert opened.data["status"] == "open"

    # Набудани сана маънои «ҳозир шикаст»-ро дорад — на сана НЕСТ.
    row = EquipmentDowntime.objects.get(pk=opened.data["id"])
    assert row.started_at is not None
    assert before <= row.started_at <= timezone.now()


def test_downtime_resolve_twice_conflict(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    downtime = services_equipment.open_downtime(
        equipment, actor=owner, reason="Садама", severity=EquipmentDowntime.Severity.MEDIUM
    )
    services_equipment.resolve_downtime(
        downtime, actor=owner, expected_version=downtime.row_version
    )
    downtime.refresh_from_db()

    response = client.post(
        f"{DOWNTIMES_URL}{downtime.pk}/resolve/",
        {"expected_version": downtime.row_version},
        format="json",
    )
    assert response.status_code == 409
    assert response.data["error"]["code"] == "invalid_status_transition"


# =============================================================================
# Ҳуҷҷатҳо: файли хусусӣ
# =============================================================================
def test_document_create_with_own_file(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    file = _file(company)

    response = client.post(
        DOCUMENTS_URL,
        {
            "equipment": str(equipment.pk),
            "kind": "registration",
            "file": str(file.pk),
            "title": "Шаҳодатномаи қайд",
            "expires_at": "2027-01-01",
        },
        format="json",
    )
    assert response.status_code == 201
    assert response.data["kind"] == "registration"


def test_document_foreign_file_rejected(make_company, make_user, auth_client):
    company_a, _, _ = make_company(name="Alpha LLC", slug="eq-alpha")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="eq-beta")
    manager = make_user()
    _member(company_a, manager)
    client = auth_client(manager, company_a)
    equipment = _equipment(company_a, manager)
    foreign_file = _file(company_b)

    response = client.post(
        DOCUMENTS_URL,
        {
            "equipment": str(equipment.pk),
            "kind": "manual",
            "file": str(foreign_file.pk),
            "title": "Файли бегона",
        },
        format="json",
    )
    assert response.status_code == 400


# =============================================================================
# Tenant isolation
# =============================================================================
def test_equipment_cross_tenant_returns_404(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="eq-alpha2")
    company_b, _, _ = make_company(name="Beta LLC", slug="eq-beta2")
    equipment_a = _equipment(company_a, owner_a)
    project_b = _project(company_b)
    outsider = make_user()
    _member(company_b, outsider)
    client = auth_client(outsider, company_b)

    assert client.get(f"{EQUIPMENT_URL}{equipment_a.pk}/").status_code == 404
    listing = client.get(EQUIPMENT_URL)
    assert listing.data["count"] == 0
    blocked = client.post(
        f"{EQUIPMENT_URL}{equipment_a.pk}/assign/",
        _assign_body(project_b, outsider),
        format="json",
    )
    assert blocked.status_code == 404
    equipment_a.refresh_from_db()
    assert equipment_a.status == Equipment.Status.AVAILABLE


def test_usage_log_cannot_reference_foreign_equipment(make_company, make_user, auth_client):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="eq-alpha3")
    company_b, _, _ = make_company(name="Beta LLC", slug="eq-beta3")
    equipment_a = _equipment(company_a, owner_a)
    manager_b = make_user()
    _member(company_b, manager_b)
    client = auth_client(manager_b, company_b)

    response = client.post(
        USAGE_URL,
        {"equipment": str(equipment_a.pk), "date": "2026-08-05", "hours": "4.00"},
        format="json",
    )
    assert response.status_code == 400
    assert not EquipmentUsageLog.objects.filter(equipment=equipment_a).exists()


def test_assignment_listing_is_tenant_scoped(make_company):
    company_a, owner_a, _ = make_company(name="Alpha LLC", slug="eq-alpha4")
    company_b, owner_b, _ = make_company(name="Beta LLC", slug="eq-beta4")
    equipment_a = _equipment(company_a, owner_a)
    project_a = _project(company_a)
    services_equipment.assign(
        equipment_a, actor=owner_a, expected_version=1, project=project_a, responsible=owner_a
    )
    assert EquipmentAssignment.objects.for_company(company_b).count() == 0
    assert EquipmentAssignment.objects.for_company(company_a).count() == 1


# =============================================================================
# Матритсаи иҷозатҳо: view бе manage танҳо GET
# =============================================================================
@pytest.mark.parametrize(
    ("url", "body"),
    [
        (CATEGORIES_URL, {"name": "X", "code": "X"}),
        (EQUIPMENT_URL, {"code": "X", "name": "X"}),
        (PLANS_URL, {"equipment": None, "interval_days": 10}),
        (RECORDS_URL, {"equipment": None, "kind": "preventive"}),
        (DOWNTIMES_URL, {"equipment": None, "reason": "X", "started_at": "2026-08-05T08:00:00Z"}),
        (DOCUMENTS_URL, {"equipment": None, "kind": "manual", "file": None, "title": "X"}),
        (USAGE_URL, {"equipment": None, "date": "2026-08-05", "hours": "1.00"}),
    ],
)
def test_view_only_role_can_get_but_not_post(make_company, make_user, auth_client, url, body):
    company, owner, _ = make_company()
    viewer = make_user()
    _member(company, viewer, role="accountant")  # warehouse.view танҳо
    equipment = _equipment(company, owner)
    client = auth_client(viewer, company)

    listing = client.get(url)
    assert listing.status_code == 200

    payload = {
        key: (str(equipment.pk) if key == "equipment" and value is None else value)
        for key, value in body.items()
    }
    response = client.post(url, payload, format="json")
    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"


def test_assignments_read_only_endpoint(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    client = auth_client(manager, company)
    equipment = _equipment(company, owner)
    project = _project(company)
    services_equipment.assign(
        equipment, actor=owner, expected_version=1, project=project, responsible=owner
    )

    listing = client.get(ASSIGNMENTS_URL)
    assert listing.status_code == 200
    assert listing.data["count"] == 1

    # POST-и мустақим нест — таъин танҳо аз /equipment/{id}/assign/.
    response = client.post(ASSIGNMENTS_URL, {}, format="json")
    assert response.status_code == 405
