"""Phase 6.9 (Agent AN) — вазифаҳои даврии Celery-и се app.

Ҳар task се хосият дорад (қарордоди Phase 5):

* ИДЕМПОТЕНТӢ — иҷрои дуюм бо ҳамон ``now`` огоҳинома/тамғаи такрорӣ намесозад;
* ҶУДОИИ TENANT — ҳар ширкат танҳо огоҳиномаҳои худро мегирад;
* МАРЗИ НИМАШАБ — ``now``-и симулятсияшуда (20:30 UTC = 01:30-и фардои
  Душанбе) бояд ПУРРА эҳтиром шавад (намунаи
  ``test_construction_celery::test_missing_daily_report_follows_the_simulated_midnight_boundary``).

Task-ҳо мустақим (синхронӣ) даъват мешаванд — eager mode; сабти registry-и
worker дар ``tests/test_celery_task_registry.py`` санҷида мешавад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.equipment import events as equipment_events
from apps.equipment.models_equipment import (
    Equipment,
    EquipmentAssignment,
    EquipmentMaintenancePlan,
)
from apps.equipment.tasks_maintenance import (
    notify_due_maintenance,
    notify_overdue_equipment_returns,
)
from apps.memberships.models import Membership
from apps.notifications.models import Notification
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement.models_orders import DeliverySchedule, PurchaseOrder
from apps.procurement.models_requests import PurchaseRequest
from apps.procurement.models_suppliers import Supplier
from apps.procurement.tasks_maintenance import (
    AUDIT_PO_OVERDUE,
    NOTIFY_DELIVERY_EXPECTED,
    NOTIFY_PO_APPROVAL_PENDING,
    NOTIFY_PO_OVERDUE,
    NOTIFY_PR_APPROVAL_PENDING,
    mark_overdue_purchase_orders,
    notify_expected_deliveries,
    notify_pending_procurement_approvals,
)
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_stock import StockBatch, StockItem, Warehouse
from apps.warehouse.tasks_maintenance import (
    NOTIFY_EXPIRY_NEAR,
    NOTIFY_STOCK_LOW,
    NOTIFY_STOCK_OUT,
    notify_expiring_batches,
    notify_low_stock,
)

pytestmark = [pytest.mark.django_db]

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"C{_SEQ['n']:04d}"


def _notes(event, company=None):
    qs = Notification.objects.filter(type=event)
    return qs.filter(company=company) if company is not None else qs


def _events(action, company=None):
    qs = AuditEvent.objects.filter(action=action)
    return qs.filter(company=company) if company is not None else qs


def _member(company, user, role):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _supplier(company) -> Supplier:
    return Supplier.objects.create(
        company=company, supplier_code=f"SUP-{_tag()}", legal_name="Таъминкунанда"
    )


def _warehouse(company) -> Warehouse:
    return Warehouse.objects.create(company=company, code=f"WH-{_tag()}", name="Анбор")


def _po(company, status=PurchaseOrder.Status.ISSUED) -> PurchaseOrder:
    return PurchaseOrder.objects.create(
        company=company,
        number=f"PO-{_tag()}",
        supplier=_supplier(company),
        warehouse=_warehouse(company),
        status=status,
    )


@pytest.fixture
def now():
    return timezone.now()


# =============================================================================
# 1) mark_overdue_purchase_orders
# =============================================================================
@pytest.fixture
def overdue_world(make_company):
    """Ду ширкат, ҳар кадом як PO-и issued бо интиқоли гузашта."""
    sides = {}
    for key, slug in (("a", "acme"), ("b", "borax")):
        company, owner, _ = make_company(slug.title(), slug=f"{slug}-{_tag().lower()}")
        order = _po(company)
        DeliverySchedule.objects.create(
            company=company,
            order=order,
            expected_date=timezone.localdate() - dt.timedelta(days=2),
        )
        sides[key] = {"company": company, "owner": owner, "order": order}
    return sides


def test_overdue_po_marks_audit_and_notifies_each_tenant(overdue_world, now):
    result = mark_overdue_purchase_orders(now=now)

    assert result["processed"] == 2
    for side in overdue_world.values():
        event = _events(AUDIT_PO_OVERDUE, side["company"]).get()
        assert event.new_values["days_overdue"] == 2
        # Ҳолат ДАСТ НАХӮРДААСТ.
        side["order"].refresh_from_db()
        assert side["order"].status == PurchaseOrder.Status.ISSUED
        note = _notes(NOTIFY_PO_OVERDUE, side["company"]).get()
        assert note.recipient_id == side["owner"].pk
        assert note.data["purchase_order_id"] == str(side["order"].pk)


def test_overdue_po_marking_is_idempotent(overdue_world, now):
    mark_overdue_purchase_orders(now=now)
    second = mark_overdue_purchase_orders(now=now)

    assert second["processed"] == 0
    assert _events(AUDIT_PO_OVERDUE).count() == 2  # яктоӣ барои ҳар ширкат
    assert _notes(NOTIFY_PO_OVERDUE).count() == 2


def test_overdue_po_follows_the_simulated_midnight_boundary(make_company):
    """Қарордоди ``now`` бояд ПУРРА бошад — ҳатто дар марзи нимашаб.

    20:30 UTC = 01:30-и фардои Душанбе (UTC+5): «имрӯз»-и дуруст рӯзи
    маҳаллии НАВ аст. Интиқоли expected_date = дирӯзи маҳаллӣ бояд тамға
    гирад; expected_date = худи имрӯзи маҳаллӣ — не. Агар task вақти воқеиро
    истифода мебурд (се рӯз қафотар), ҳарду assert меафтоданд — назорати
    мусбати ҳамон нокомии CI-и Phase 5.
    """
    utc_evening = timezone.now().replace(hour=20, minute=30, second=0, microsecond=0)
    simulated = utc_evening + dt.timedelta(days=3)
    local_today = timezone.localdate(simulated)
    assert local_today == simulated.date() + dt.timedelta(days=1), (
        "пешфарзи тест: 20:30 UTC бояд дар минтақаи маҳаллӣ рӯзи нав бошад"
    )

    company, _owner, _ = make_company("Midnight", slug=f"mid-{_tag().lower()}")
    marked = _po(company)
    DeliverySchedule.objects.create(
        company=company, order=marked, expected_date=local_today - dt.timedelta(days=1)
    )
    untouched = _po(company)
    DeliverySchedule.objects.create(company=company, order=untouched, expected_date=local_today)

    mark_overdue_purchase_orders(now=simulated)

    marked_events = _events(AUDIT_PO_OVERDUE, company)
    assert marked_events.count() == 1
    event = marked_events.get()
    assert str(event.entity_id) == str(marked.pk)
    assert event.new_values["days_overdue"] == 1


# =============================================================================
# 2) notify_expected_deliveries
# =============================================================================
def test_expected_deliveries_notified_once_per_tenant(make_company, now):
    company_a, owner_a, _ = make_company("Alpha", slug=f"al-{_tag().lower()}")
    company_b, owner_b, _ = make_company("Beta", slug=f"be-{_tag().lower()}")
    for company in (company_a, company_b):
        order = _po(company)
        DeliverySchedule.objects.create(
            company=company,
            order=order,
            expected_date=timezone.localdate() + dt.timedelta(days=1),
        )

    first = notify_expected_deliveries(now=now)
    second = notify_expected_deliveries(now=now)

    assert first["processed"] == 2
    assert second["processed"] == 0
    assert _notes(NOTIFY_DELIVERY_EXPECTED, company_a).get().recipient_id == owner_a.pk
    assert _notes(NOTIFY_DELIVERY_EXPECTED, company_b).get().recipient_id == owner_b.pk


def test_far_future_delivery_is_not_notified(make_company, now):
    company, _owner, _ = make_company("Gamma", slug=f"ga-{_tag().lower()}")
    order = _po(company)
    DeliverySchedule.objects.create(
        company=company, order=order, expected_date=timezone.localdate() + dt.timedelta(days=30)
    )

    result = notify_expected_deliveries(now=now)

    assert result["processed"] == 0
    assert _notes(NOTIFY_DELIVERY_EXPECTED, company).count() == 0


# =============================================================================
# 3) notify_pending_procurement_approvals
# =============================================================================
def test_pending_approvals_daily_reminder_is_idempotent(make_company, now):
    company, owner, _ = make_company("Delta", slug=f"de-{_tag().lower()}")
    PurchaseRequest.objects.create(
        company=company,
        number=f"PR-{_tag()}",
        required_date=timezone.localdate(),
        status=PurchaseRequest.Status.IN_REVIEW,
    )
    _po(company, status=PurchaseOrder.Status.SUBMITTED)

    first = notify_pending_procurement_approvals(now=now)
    second = notify_pending_procurement_approvals(now=now)

    assert first["processed"] == 2  # PR + PO
    assert second["processed"] == 0
    assert _notes(NOTIFY_PR_APPROVAL_PENDING, company).get().recipient_id == owner.pk
    assert _notes(NOTIFY_PO_APPROVAL_PENDING, company).get().recipient_id == owner.pk


def test_pending_approvals_covers_po_only_tenants(make_company, now):
    """Ширкате, ки ТАНҲО PO-и мунтазир дорад, набояд аз назар афтад."""
    company, _owner, _ = make_company("Epsilon", slug=f"ep-{_tag().lower()}")
    _po(company, status=PurchaseOrder.Status.SUBMITTED)

    result = notify_pending_procurement_approvals(now=now)

    assert result["processed"] == 1
    assert _notes(NOTIFY_PO_APPROVAL_PENDING, company).count() == 1


# =============================================================================
# 4) notify_low_stock
# =============================================================================
@pytest.fixture
def stock_world(make_company):
    sides = {}
    for key in ("a", "b"):
        company, owner, _ = make_company(f"Stock{key}", slug=f"st{key}-{_tag().lower()}")
        unit = UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="кг")
        warehouse = _warehouse(company)
        low = Material.objects.create(
            company=company,
            sku=f"LOW-{_tag()}",
            name="Кам",
            base_unit=unit,
            reorder_level=Decimal("10"),
            status=Material.Status.ACTIVE,
        )
        StockItem.objects.create(
            company=company,
            warehouse=warehouse,
            material=low,
            quantity_on_hand=Decimal("4"),
        )
        out = Material.objects.create(
            company=company,
            sku=f"OUT-{_tag()}",
            name="Тамом",
            base_unit=unit,
            reorder_level=Decimal("5"),
            status=Material.Status.ACTIVE,
        )
        StockItem.objects.create(
            company=company,
            warehouse=warehouse,
            material=out,
            quantity_on_hand=Decimal("0"),
        )
        sides[key] = {
            "company": company,
            "owner": owner,
            "low": low,
            "out": out,
            "warehouse": warehouse,
            "unit": unit,
        }
    return sides


def test_low_stock_notifies_low_and_out_per_tenant(stock_world, now):
    result = notify_low_stock(now=now)

    assert result["processed"] == 4  # 2 мавод × 2 ширкат
    for side in stock_world.values():
        low_note = _notes(NOTIFY_STOCK_LOW, side["company"]).get()
        assert low_note.data["material_id"] == str(side["low"].pk)
        assert low_note.recipient_id == side["owner"].pk
        out_note = _notes(NOTIFY_STOCK_OUT, side["company"]).get()
        assert out_note.data["material_id"] == str(side["out"].pk)


def test_low_stock_is_idempotent(stock_world, now):
    notify_low_stock(now=now)
    second = notify_low_stock(now=now)

    assert second["processed"] == 0
    assert _notes(NOTIFY_STOCK_LOW).count() == 2
    assert _notes(NOTIFY_STOCK_OUT).count() == 2


def test_material_above_threshold_is_not_notified(make_company, now):
    company, _owner, _ = make_company("Full", slug=f"fu-{_tag().lower()}")
    unit = UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="кг")
    material = Material.objects.create(
        company=company,
        sku=f"OK-{_tag()}",
        name="Кофӣ",
        base_unit=unit,
        reorder_level=Decimal("10"),
        status=Material.Status.ACTIVE,
    )
    StockItem.objects.create(
        company=company,
        warehouse=_warehouse(company),
        material=material,
        quantity_on_hand=Decimal("50"),
    )

    result = notify_low_stock(now=now)

    assert result["processed"] == 0
    assert _notes(NOTIFY_STOCK_LOW, company).count() == 0


# =============================================================================
# 5) notify_expiring_batches
# =============================================================================
def test_expiring_batches_notified_once_and_tenant_scoped(make_company, now):
    companies = []
    for key in ("a", "b"):
        company, _owner, _ = make_company(f"Exp{key}", slug=f"ex{key}-{_tag().lower()}")
        unit = UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="кг")
        warehouse = _warehouse(company)
        material = Material.objects.create(
            company=company,
            sku=f"B-{_tag()}",
            name="Партиядор",
            base_unit=unit,
            batch_tracked=True,
            status=Material.Status.ACTIVE,
        )
        batch = StockBatch.objects.create(
            company=company,
            material=material,
            batch_number=f"BN-{_tag()}",
            expiry_date=timezone.localdate() + dt.timedelta(days=10),
        )
        StockItem.objects.create(
            company=company,
            warehouse=warehouse,
            material=material,
            batch=batch,
            quantity_on_hand=Decimal("5"),
        )
        # Партияи ХОЛӢ бо мӯҳлати наздик — набояд огоҳинома диҳад.
        StockBatch.objects.create(
            company=company,
            material=material,
            batch_number=f"BN-{_tag()}",
            expiry_date=timezone.localdate() + dt.timedelta(days=5),
        )
        companies.append(company)

    first = notify_expiring_batches(now=now)
    second = notify_expiring_batches(now=now)

    assert first["processed"] == 2  # яктоӣ барои ҳар ширкат
    assert second["processed"] == 0
    for company in companies:
        assert _notes(NOTIFY_EXPIRY_NEAR, company).count() == 1


# =============================================================================
# 6) notify_overdue_equipment_returns
# =============================================================================
@pytest.fixture
def returns_world(make_company, make_user):
    sides = {}
    for key in ("a", "b"):
        company, owner, _ = make_company(f"Ret{key}", slug=f"re{key}-{_tag().lower()}")
        responsible = make_user()
        _member(company, responsible, "warehouse_manager")
        equipment = Equipment.objects.create(
            company=company,
            code=f"EQ-{_tag()}",
            name="Кран",
            status=Equipment.Status.ASSIGNED,
        )
        tag = _tag()
        from apps.projects.models import Project

        project = Project.objects.create(
            company=company, name=tag, code=tag, slug=f"{tag.lower()}-{company.slug}"
        )
        assignment = EquipmentAssignment.objects.create(
            company=company,
            equipment=equipment,
            project=project,
            responsible=responsible,
            started_at=timezone.now() - dt.timedelta(days=10),
            expected_return_at=timezone.now() - dt.timedelta(days=2),
            status=EquipmentAssignment.Status.ACTIVE,
        )
        sides[key] = {
            "company": company,
            "owner": owner,
            "responsible": responsible,
            "assignment": assignment,
        }
    return sides


def test_overdue_returns_notified_daily_per_tenant(returns_world, now):
    result = notify_overdue_equipment_returns(now=now)
    second = notify_overdue_equipment_returns(now=now)

    assert result["processed"] == 2
    assert second["processed"] == 0  # ҳамон рӯз такрор намешавад
    for side in returns_world.values():
        notes = _notes(equipment_events.ASSIGNMENT_OVERDUE, side["company"])
        recipients = {note.recipient_id for note in notes}
        # Масъул ва роҳбарият (owner) — ҳарду мегиранд.
        assert side["responsible"].pk in recipients
        assert side["owner"].pk in recipients
        # Ҳолати таъин ДАСТ НАХӮРДААСТ.
        side["assignment"].refresh_from_db()
        assert side["assignment"].status == EquipmentAssignment.Status.ACTIVE


def test_overdue_returns_repeat_next_day(returns_world, now):
    """Калиди ҲАРРӮЗА: фардо огоҳиномаи нав меравад — то баргардонидан."""
    notify_overdue_equipment_returns(now=now)
    tomorrow = now + dt.timedelta(days=1)
    result = notify_overdue_equipment_returns(now=tomorrow)

    assert result["processed"] == 2


# =============================================================================
# 7) notify_due_maintenance
# =============================================================================
def test_due_maintenance_splits_due_and_overdue(make_company, now):
    company, owner, _ = make_company("Maint", slug=f"ma-{_tag().lower()}")
    equipment = Equipment.objects.create(
        company=company, code=f"EQ-{_tag()}", name="Бетономешалка"
    )
    overdue_plan = EquipmentMaintenancePlan.objects.create(
        company=company,
        equipment=equipment,
        next_due_at=now - dt.timedelta(days=2),
        is_active=True,
    )
    due_plan = EquipmentMaintenancePlan.objects.create(
        company=company,
        equipment=equipment,
        next_due_at=now + dt.timedelta(days=3),
        is_active=True,
    )
    # Нақшаи дури оянда — берун аз lead.
    EquipmentMaintenancePlan.objects.create(
        company=company,
        equipment=equipment,
        next_due_at=now + dt.timedelta(days=90),
        is_active=True,
    )


    first = notify_due_maintenance(now=now)
    second = notify_due_maintenance(now=now)

    assert first["processed"] == 2
    assert second["processed"] == 0
    overdue_note = _notes(equipment_events.MAINTENANCE_OVERDUE, company).get()
    assert overdue_note.data["maintenance_plan_id"] == str(overdue_plan.pk)
    assert overdue_note.recipient_id == owner.pk
    due_note = _notes(equipment_events.MAINTENANCE_DUE, company).get()
    assert due_note.data["maintenance_plan_id"] == str(due_plan.pk)


def test_due_maintenance_is_tenant_scoped(make_company, now):
    company_a, _o1, _ = make_company("MaintA", slug=f"mta-{_tag().lower()}")
    company_b, _o2, _ = make_company("MaintB", slug=f"mtb-{_tag().lower()}")
    equipment_b = Equipment.objects.create(company=company_b, code=f"EQ-{_tag()}", name="Кран")
    EquipmentMaintenancePlan.objects.create(
        company=company_b,
        equipment=equipment_b,
        next_due_at=now - dt.timedelta(days=1),
        is_active=True,
    )

    notify_due_maintenance(now=now)

    assert _notes(equipment_events.MAINTENANCE_OVERDUE, company_a).count() == 0
    assert _notes(equipment_events.MAINTENANCE_OVERDUE, company_b).count() == 1
