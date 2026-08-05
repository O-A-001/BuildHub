"""Phase 6 — аудити мухолифатӣ, Cluster C: tenant/амният + runtime.

Ҳар тест regression-и як бозёфти тасдиқшуда аст (ниг. рақами бозёфт дар
docstring). Тестҳо ROOT_URLCONF-и ВОҚЕИРО мезананд — ҳамон қарордоди
``test_warehouse_receiving``.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.common import exceptions as err
from apps.equipment import services_equipment
from apps.equipment.models_equipment import Equipment
from apps.memberships.models import Membership
from apps.notifications.models import Notification
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement.models_orders import PurchaseOrder
from apps.procurement.models_requests import PurchaseRequest
from apps.procurement.models_suppliers import Supplier
from apps.procurement.tasks_maintenance import (
    NOTIFY_PO_APPROVAL_PENDING,
    NOTIFY_PR_APPROVAL_PENDING,
    notify_pending_procurement_approvals,
)
from apps.projects.models import Project
from apps.warehouse import services_analytics
from apps.warehouse.models_catalog import Material, MaterialCategory, UnitOfMeasure
from apps.warehouse.models_stock import StockItem, Warehouse, WarehouseLocation
from apps.warehouse.serializers_catalog import MaterialCategorySerializer
from apps.warehouse.serializers_stock import WarehouseLocationSerializer
from apps.warehouse.tasks_maintenance import (
    NOTIFY_STOCK_LOW,
    NOTIFY_STOCK_OUT,
    notify_low_stock,
)
from apps.warehouse.views_catalog import MaterialCategoryViewSet
from apps.warehouse.views_stock import WarehouseLocationViewSet

pytestmark = [pytest.mark.django_db]

SUPPLIER_RETURNS_URL = "/api/v1/warehouse/supplier-returns/"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"X{_SEQ['n']:04d}"


def _member(company, user, role="warehouse_manager", *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _warehouse(company) -> Warehouse:
    return Warehouse.objects.create(company=company, code=f"WH-{_tag()}", name="Анбор")


def _unit(company) -> UnitOfMeasure:
    return UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="кг")


def _low_material(company, unit, *, on_hand="4", reorder="10") -> Material:
    material = Material.objects.create(
        company=company,
        sku=f"LOW-{_tag()}",
        name="Кам",
        base_unit=unit,
        reorder_level=Decimal(reorder),
        status=Material.Status.ACTIVE,
    )
    StockItem.objects.create(
        company=company,
        warehouse=_warehouse(company),
        material=material,
        quantity_on_hand=Decimal(on_hand),
    )
    return material


# =============================================================================
# [CRITICAL] action-и `dispatch` методи APIView.dispatch-ро мепӯшонд —
# ҲАМА route-ҳои supplier-returns бе аутентификатсия ба коди action меафтоданд
# =============================================================================
def test_supplier_returns_list_requires_authentication():
    response = APIClient().get(SUPPLIER_RETURNS_URL)

    # Пеш аз ислоҳ: 500 (HttpRequest-и хом ба коди action меафтод).
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "authentication_required"


def test_supplier_returns_dispatch_route_requires_authentication():
    response = APIClient().post(f"{SUPPLIER_RETURNS_URL}{uuid.uuid4()}/dispatch/", {})

    assert response.status_code == 401


def test_supplier_returns_dispatch_route_still_exists_for_authenticated_user(
    make_company, auth_client
):
    """URL-и берунӣ `/dispatch/` бетағйир мемонад — танҳо номи методи Python дигар шуд."""
    company, owner, _ = make_company("DispatchCo", slug=f"dsp-{_tag().lower()}")
    client = auth_client(owner, company)

    listing = client.get(SUPPLIER_RETURNS_URL)
    assert listing.status_code == 200

    missing = client.post(
        f"{SUPPLIER_RETURNS_URL}{uuid.uuid4()}/dispatch/", {"expected_version": 1}
    )
    # Route мавҷуд аст ва то action мерасад: сатри нобуда 404, на 405/500.
    assert missing.status_code == 404


# =============================================================================
# [HIGH] Таъини таҷҳизот масъули ширкати ДИГАРро қабул мекард
# =============================================================================
def _equipment(company, actor) -> Equipment:
    return Equipment.objects.create(
        company=company,
        code=f"EQ-{_tag()}",
        name="Экскаватор",
        created_by=actor,
        updated_by=actor,
    )


def _project(company) -> Project:
    return Project.objects.create(company=company, name="Лоиҳа", code=f"PRJ-{_tag()}")


def test_equipment_assign_rejects_foreign_company_responsible(make_company):
    company_a, owner_a, _ = make_company("AlphaEq", slug=f"aeq-{_tag().lower()}")
    _company_b, owner_b, _ = make_company("BetaEq", slug=f"beq-{_tag().lower()}")
    equipment = _equipment(company_a, owner_a)

    with pytest.raises(err.CrossTenantReference):
        services_equipment.assign(
            equipment,
            actor=owner_a,
            expected_version=equipment.row_version,
            project=_project(company_a),
            responsible=owner_b,  # узви ширкати ДИГАР
        )

    equipment.refresh_from_db()
    assert equipment.status == Equipment.Status.AVAILABLE


def test_equipment_assign_accepts_active_member_responsible(make_company, make_user):
    company, owner, _ = make_company("GammaEq", slug=f"geq-{_tag().lower()}")
    member = make_user()
    _member(company, member)
    equipment = _equipment(company, owner)

    assignment = services_equipment.assign(
        equipment,
        actor=owner,
        expected_version=equipment.row_version,
        project=_project(company),
        responsible=member,
    )

    assert assignment.responsible_id == member.pk


# =============================================================================
# [MEDIUM] Калиди кэши analytics-и stock филтрҳои project/date-ро надошт —
# ҷавоби кэшшуда филтрҳои дархости ДИГАРро echo мекард
# =============================================================================
def test_stock_cache_key_includes_project_and_dates(make_company):
    company, _owner, _ = make_company("CacheCo", slug=f"cch-{_tag().lower()}")
    base = services_analytics.build_query(company)
    with_project = services_analytics.build_query(company, project=uuid.uuid4())
    with_dates = services_analytics.build_query(
        company, date_from=dt.date(2020, 1, 1), date_to=dt.date(2020, 12, 31)
    )

    keys = {
        services_analytics.stock_cache_key(base),
        services_analytics.stock_cache_key(with_project),
        services_analytics.stock_cache_key(with_dates),
    }
    assert len(keys) == 3


def test_stock_analytics_cache_does_not_echo_other_requests_filters(make_company):
    company, _owner, _ = make_company("EchoCo", slug=f"ech-{_tag().lower()}")
    project_1, project_2 = uuid.uuid4(), uuid.uuid4()

    first = services_analytics.stock(
        services_analytics.build_query(company, project=project_1), use_cache=True
    )
    second = services_analytics.stock(
        services_analytics.build_query(company, project=project_2), use_cache=True
    )

    assert first["filters"]["project"] == str(project_1)
    # Пеш аз ислоҳ: second кэши first-ро мегирифт ва project_1-ро echo мекард.
    assert second["filters"]["project"] == str(project_2)


# =============================================================================
# [MEDIUM] N+1: get_depth занҷири parent-ро сатр ба сатр аз DB мегашт
# =============================================================================
def test_location_list_serialization_is_single_query(make_company):
    company, _owner, _ = make_company("DepthCo", slug=f"dep-{_tag().lower()}")
    warehouse = _warehouse(company)
    kinds = ["zone", "aisle", "rack", "shelf", "bin"]
    for chain in range(3):
        parent = None
        for level in range(5):  # MAX_LOCATION_DEPTH
            parent = WarehouseLocation.objects.create(
                company=company,
                warehouse=warehouse,
                parent=parent,
                kind=kinds[level],
                code=f"L{chain}-{level}-{_tag()}",
            )

    queryset = WarehouseLocationViewSet.queryset.filter(company=company)
    with CaptureQueriesContext(connection) as ctx:
        data = WarehouseLocationSerializer(list(queryset), many=True).data

    assert len(data) == 15
    assert {row["depth"] for row in data} == {1, 2, 3, 4, 5}
    # Занҷири select_related пурра аст — serialization ҳеҷ SELECT-и иловагӣ
    # намедиҳад (пеш аз ислоҳ: як пурсиш барои ҳар зинаи дуртар аз parent).
    assert len(ctx.captured_queries) == 1


def test_category_list_serialization_is_single_query(make_company):
    company, _owner, _ = make_company("CatCo", slug=f"cat-{_tag().lower()}")
    parent = None
    for level in range(4):  # MAX_CATEGORY_DEPTH
        parent = MaterialCategory.objects.create(
            company=company, parent=parent, code=f"C-{level}-{_tag()}", name=f"Кат {level}"
        )

    queryset = MaterialCategoryViewSet.queryset.filter(company=company)
    with CaptureQueriesContext(connection) as ctx:
        data = MaterialCategorySerializer(list(queryset), many=True).data

    assert {row["depth"] for row in data} == {1, 2, 3, 4}
    assert len(ctx.captured_queries) == 1


# =============================================================================
# [LOW] notify_low_stock: маводи аллакай огоҳишуда ҷойҳои батчро ишғол мекард
# =============================================================================
def test_low_stock_batch_slots_are_not_starved_by_already_notified(make_company):
    company, _owner, _ = make_company("StarveCo", slug=f"stv-{_tag().lower()}")
    unit = _unit(company)
    first = _low_material(company, unit)
    second = _low_material(company, unit)
    now = timezone.now()

    run_1 = notify_low_stock(now=now, batch_size=1)
    run_2 = notify_low_stock(now=now, batch_size=1)

    assert run_1["processed"] == 1
    # Пеш аз ислоҳ: иҷрои 2-юм боз ҳамон маводи 1-умро скан карда skip мекард
    # ва маводи 2-юм ҳеҷ гоҳ навбат намегирифт (processed == 0).
    assert run_2["processed"] == 1
    notified = {
        note.data["material_id"]
        for note in Notification.objects.filter(company=company, type=NOTIFY_STOCK_LOW)
    }
    assert notified == {str(first.pk), str(second.pk)}


def test_low_stock_escalation_low_to_out_still_notifies(make_company):
    """Истисно аз рӯи рӯйдоди ҶОРӢ аст: low→out бояд огоҳиномаи нав диҳад."""
    company, _owner, _ = make_company("EscCo", slug=f"esc-{_tag().lower()}")
    material = _low_material(company, _unit(company))
    now = timezone.now()

    notify_low_stock(now=now)
    StockItem.objects.filter(company=company, material=material).update(
        quantity_on_hand=Decimal("0")
    )
    escalated = notify_low_stock(now=now)

    assert escalated["processed"] == 1
    out_note = Notification.objects.get(company=company, type=NOTIFY_STOCK_OUT)
    assert out_note.data["material_id"] == str(material.pk)


# =============================================================================
# [LOW] notify_pending_procurement_approvals: `covered` аз пурсиши БЕМАҲДУД
# ҳисоб мешуд — tenant-и берун аз давраи якум дар давраи дуюм ҳам меафтод
# =============================================================================
def _pending_docs(company) -> tuple[PurchaseRequest, PurchaseOrder]:
    pr = PurchaseRequest.objects.create(
        company=company,
        number=f"PR-{_tag()}",
        required_date=timezone.localdate(),
        status=PurchaseRequest.Status.IN_REVIEW,
    )
    po = PurchaseOrder.objects.create(
        company=company,
        number=f"PO-{_tag()}",
        supplier=Supplier.objects.create(
            company=company, supplier_code=f"SUP-{_tag()}", legal_name="Таъминкунанда"
        ),
        warehouse=_warehouse(company),
        status=PurchaseOrder.Status.SUBMITTED,
    )
    return pr, po


def test_pending_approvals_covered_set_is_bounded_by_first_pass(make_company):
    company_1, _o1, _ = make_company("CovA", slug=f"cva-{_tag().lower()}")
    company_2, _o2, _ = make_company("CovB", slug=f"cvb-{_tag().lower()}")
    for company in (company_1, company_2):
        _pending_docs(company)

    result = notify_pending_procurement_approvals(now=timezone.now(), tenant_limit=1)

    # Давраи якум танҳо 1 ширкатро мегирад; ширкати дигар (дорои PO) бояд дар
    # давраи дуюм коркард шавад. Пеш аз ислоҳ `covered` ҲАРДУ ширкатро дошт ва
    # ширкати дуюм тамоман гурусна мемонд.
    assert result["processed"] == 4  # 2 ширкат × (PR + PO)
    for company in (company_1, company_2):
        assert Notification.objects.filter(
            company=company, type=NOTIFY_PR_APPROVAL_PENDING
        ).exists()
        assert Notification.objects.filter(
            company=company, type=NOTIFY_PO_APPROVAL_PENDING
        ).exists()
