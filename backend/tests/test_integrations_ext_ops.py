"""Phase 12 W1-C — доменҳои АМАЛИЁТИИ ``/api/ext/v1/``.

Ин файл на «пӯшиши код», балки сарҳадҳои ҚАРОРДОДи оммавиро месанҷад:

* ҳар endpoint маҳз ЯК доира мехоҳад ва бе он ``403 api_scope_denied`` медиҳад;
* ширкати бегона ``404`` мегирад, на ``403`` ва на сатри холии сирдор;
* **рӯйхати сафед**: музд, санаи таваллуд, суроға, нархи харид, маржа ва
  ``created_by`` дар ҳеҷ ҷавоб НЕСТАНД — тест номи маҳз ҳамон майдонҳоро
  медонад, то мавҷи оянда онҳоро хомӯшона илова карда натавонад;
* пул ҳамеша САТР аст, ҳеҷ гоҳ ``float``;
* параметри номаълуми пурсиш ``400`` мегирад, на ``200``-и хомӯш;
* марзи болоии сана рӯзи худро ДОХИЛ мекунад;
* буҷети пурсиш бо шумораи сатрҳо намеафзояд (N+1).
"""

from __future__ import annotations

import datetime as dt
import re
from decimal import Decimal
from types import SimpleNamespace

import pytest
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.common.api.errors import ErrorCode
from apps.construction.models import WorkBreakdownNode
from apps.construction.models_progress import ProgressStatus, ProgressUpdate
from apps.construction.models_task import ConstructionTask
from apps.finance.models_invoice import PaymentRecord, VendorInvoice
from apps.integrations import services_api_key as key_services
from apps.integrations.scope_registry import ApiScope
from apps.integrations.serializers_ext_ops import EXT_OPS_SERIALIZERS, declared_fields
from apps.procurement.models_orders import PurchaseOrder
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project
from apps.subscriptions.models import Subscription
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_stock import StockItem, StockMovement, Warehouse
from apps.workforce.models_attendance import AttendanceRecord, AttendanceStatus
from apps.workforce.models_qualification import Trade
from apps.workforce.models_worker import WorkerProfile

EXT = "/api/ext/v1"

#: Ҳар рӯйхат → доираи ЗАРУРИИ он. Ҳамин ҷадвал ҳам ба тести доира, ҳам ба
#: тести изолятсия, ҳам ба тести буҷет ва ҳам ба тести PII хӯрок медиҳад:
#: endpoint-и нав як сатр илова мекунад ва ФАВРАН аз ҳафт тараф санҷида
#: мешавад. Ҳафт рӯйхати алоҳида ҳатман рӯзе аз ҳам ҷудо мешуданд.
LIST_ENDPOINTS: dict[str, str] = {
    f"{EXT}/construction/tasks/": ApiScope.CONSTRUCTION_READ,
    f"{EXT}/construction/progress/": ApiScope.CONSTRUCTION_READ,
    f"{EXT}/procurement/orders/": ApiScope.PROCUREMENT_READ,
    f"{EXT}/procurement/suppliers/": ApiScope.PROCUREMENT_READ,
    f"{EXT}/warehouse/stock/": ApiScope.WAREHOUSE_READ,
    f"{EXT}/warehouse/movements/": ApiScope.WAREHOUSE_READ,
    f"{EXT}/finance/invoices/": ApiScope.FINANCE_READ,
    f"{EXT}/finance/payments/": ApiScope.FINANCE_READ,
    f"{EXT}/workforce/employees/": ApiScope.WORKFORCE_READ,
    f"{EXT}/workforce/attendance/": ApiScope.WORKFORCE_READ,
}

#: ``/{id}/``-и мавҷуда → (доира, номи объект дар ``world``).
DETAIL_ENDPOINTS: dict[str, tuple[str, str]] = {
    f"{EXT}/construction/tasks/": (ApiScope.CONSTRUCTION_READ, "task"),
    f"{EXT}/procurement/orders/": (ApiScope.PROCUREMENT_READ, "order"),
    f"{EXT}/finance/invoices/": (ApiScope.FINANCE_READ, "invoice"),
    f"{EXT}/workforce/employees/": (ApiScope.WORKFORCE_READ, "worker"),
}

ALL_READ_SCOPES = [
    ApiScope.CONSTRUCTION_READ,
    ApiScope.PROCUREMENT_READ,
    ApiScope.WAREHOUSE_READ,
    ApiScope.FINANCE_READ,
    ApiScope.WORKFORCE_READ,
]

#: Санаи ҳисобнома — собит, то тести марзи рӯз аз «имрӯз» вобаста набошад.
INVOICE_DAY = dt.date(2026, 3, 17)
PAYMENT_DAY = dt.date(2026, 3, 19)
ATTENDANCE_DAY = dt.date(2026, 3, 20)

#: Майдонҳое, ки дар ҲЕҶ ҷавоби берунӣ набояд бошанд.
#:
#: Ду синф: FK-ҳои кормандони ДОХИЛии мо (ҳар яке як номи воқеиро мебарорад)
#: ва матни ЭЗОҲИ дохилӣ (он барои муколамаи дохилӣ навишта шудааст, на барои
#: намоиш дар ҳисоботи мизоҷ). ``description``-и вазифа қасдан дар ин рӯйхат
#: НЕСТ: он тавсифи худи КОР аст, на эзоҳи дохилӣ.
FORBIDDEN_EVERYWHERE = (
    "created_by",
    "updated_by",
    "deleted_by",
    "posted_by",
    "reported_by",
    "responsible_user",
    "completed_by",
    "verified_by",
    "manager",
    "note",
    "notes",
    "reason",
    "blocked_reason",
    "cancel_reason",
)

#: Кадрҳо: музд ва маълумоти шахсӣ. Баъзеашон ҳоло дар модел умуман нестанд —
#: ва маҳз барои ҳамин ин ҷо номбар мешаванд: мавҷи муздгирии оянда онҳоро
#: илова мекунад ва ҳамин тест ҳамон рӯз месӯзад.
FORBIDDEN_EMPLOYEE = (
    "salary",
    "hourly_rate",
    "rate",
    "pay_rate",
    "wage",
    "compensation",
    "date_of_birth",
    "birth_date",
    "gender",
    "passport",
    "passport_number",
    "document_number",
    "address",
    "addresses",
    "personal_phone",
    "personal_email",
    "work_phone",
    "work_email",
    "phone",
    "email",
    "photo",
    "user",
    "notes",
    "emergency_contacts",
    "primary_branch",
)

#: Молия: нархи харид, маржа ва фоидаи дохилӣ + реквизити бонкии ХОМ.
FORBIDDEN_FINANCE = (
    "cost",
    "unit_cost",
    "average_cost",
    "purchase_price",
    "margin",
    "markup",
    "profit",
    "discount_amount",
    "payment_reference",
    "bank_account",
    "account_number",
    "iban",
    "match_flags",
    "match_status",
    "notes",
)


# =============================================================================
# Fixtures
# =============================================================================
@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Сатилҳои throttle байни тестҳо мерос намемонанд."""
    cache.clear()
    yield
    cache.clear()


def _enable_api_access(company) -> None:
    subscription = Subscription.objects.get(company=company)
    subscription.entitlements = {"api_access": True}
    subscription.save(update_fields=["entitlements", "updated_at"])


@pytest.fixture
def ops_company(make_company):
    company, owner, membership = make_company(name="Ops LLC", slug="ops-llc")
    _enable_api_access(company)
    return company, owner, membership


@pytest.fixture
def make_key(db):
    def _make(company, membership, *, scopes=None):
        return key_services.create_api_key(
            company,
            membership,
            name="Ops integration",
            scopes=list(scopes if scopes is not None else ALL_READ_SCOPES),
        )

    return _make


@pytest.fixture
def key_client(db):
    from rest_framework.test import APIClient

    def _make(raw: str):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"ApiKey {raw}")
        return client

    return _make


def _build_world(company, *, prefix: str = "A") -> SimpleNamespace:
    """Як сатри ЗИНДА дар ҳар яке аз даҳ ресурс.

    Объектҳо мустақиман сохта мешаванд, на тавассути қабати service: ин ҷо
    маҳз шакли ҶАВОБ санҷида мешавад ва гузаштан аз ҳамаи гузаришҳои ҳолат
    танҳо тестро шикананда мекард. Ҳар қимат қасдан «ғайрисифр» аст, то
    майдони фаромӯшшуда ҳамчун ``0``/``""`` пинҳон нашавад.
    """
    world = SimpleNamespace()
    world.project = Project.objects.create(
        company=company, name=f"{prefix} лоиҳа", code=f"{prefix}-P1"
    )
    world.wbs = WorkBreakdownNode.objects.create(
        company=company, project=world.project, code=f"{prefix}-W1", name="Бунёди пойдевор"
    )
    world.task = ConstructionTask.objects.create(
        company=company,
        project=world.project,
        wbs_node=world.wbs,
        title="Девори берунӣ",
        description="Ғишти сурх, ду қабат.",
        status=ConstructionTask.Status.IN_PROGRESS,
        progress_percent=Decimal("35.50"),
        estimated_hours=Decimal("120.00"),
        blocked_reason="",
    )
    world.progress = ProgressUpdate.objects.create(
        company=company,
        project=world.project,
        wbs_node=world.wbs,
        status=ProgressStatus.APPROVED,
        percent=Decimal("35.50"),
        previous_percent=Decimal("10.00"),
        delta_percent=Decimal("25.50"),
        reported_at=timezone.now(),
        approved_at=timezone.now(),
        note="эзоҳи дохилӣ",
    )
    world.supplier = Supplier.objects.create(
        company=company,
        legal_name=f"{prefix} Таъминот ҶДММ",
        display_name=f"{prefix}-Таъминот",
        supplier_code=f"{prefix}-S1",
        tax_id=f"{prefix}0101010101",
        status=Supplier.Status.APPROVED,
        rating=Decimal("4.50"),
        risk_status=Supplier.RiskStatus.WATCH,
        notes="таъхир дошт",
    )
    world.warehouse = Warehouse.objects.create(
        company=company, code=f"{prefix}-WH1", name="Анбори марказӣ"
    )
    world.unit = UnitOfMeasure.objects.create(company=company, code="kg", name="Килограмм")
    world.material = Material.objects.create(
        company=company, sku=f"{prefix}-M1", name="Семент М400", base_unit=world.unit
    )
    world.order = PurchaseOrder.objects.create(
        company=company,
        number=f"{prefix}-PO-000001",
        supplier=world.supplier,
        project=world.project,
        warehouse=world.warehouse,
        subtotal=Decimal("10000.00"),
        discount_amount=Decimal("750.00"),
        tax_percent=Decimal("18.00"),
        tax_amount=Decimal("1665.00"),
        total_amount=Decimal("10915.00"),
        status=PurchaseOrder.Status.ISSUED,
    )
    world.stock = StockItem.objects.create(
        company=company,
        warehouse=world.warehouse,
        material=world.material,
        quantity_on_hand=Decimal("500.000"),
        quantity_reserved=Decimal("120.000"),
        quantity_in_transit=Decimal("30.000"),
        average_cost=Decimal("42.50"),
    )
    world.movement = StockMovement.objects.create(
        company=company,
        number=f"{prefix}-MV-000001",
        movement_type=StockMovement.MovementType.RECEIPT,
        status=StockMovement.Status.POSTED,
        warehouse=world.warehouse,
        reference_type="goods_receipt",
        reference_id="GRN-1",
        reason="эзоҳи дохилӣ",
        posted_at=timezone.now(),
    )
    world.invoice = VendorInvoice.objects.create(
        company=company,
        project=world.project,
        supplier=world.supplier,
        number=f"{prefix}-INV-000001",
        invoice_number=f"{prefix}-100",
        invoice_date=INVOICE_DAY,
        due_date=INVOICE_DAY + dt.timedelta(days=30),
        subtotal=Decimal("10000.00"),
        discount_amount=Decimal("0.00"),
        tax_amount=Decimal("1800.00"),
        total_amount=Decimal("11800.00"),
        paid_amount=Decimal("1800.00"),
        status=VendorInvoice.Status.PARTIALLY_PAID,
        notes="эзоҳи дохилӣ",
    )
    world.payment = PaymentRecord.objects.create(
        company=company,
        project=world.project,
        supplier=world.supplier,
        invoice=world.invoice,
        number=f"{prefix}-PAY-000001",
        payment_reference=f"{prefix}998877665544",
        payment_date=PAYMENT_DAY,
        amount=Decimal("1800.00"),
        status=PaymentRecord.Status.POSTED,
        notes="эзоҳи дохилӣ",
    )
    world.trade = Trade.objects.create(company=company, code=f"{prefix}-ele", name="Барқчӣ")
    world.worker = WorkerProfile.objects.create(
        company=company,
        worker_number=f"{prefix}-WRK-000001",
        first_name="Аҳмад",
        last_name="Раҳимов",
        primary_trade=world.trade,
        employment_type=WorkerProfile.EmploymentType.EMPLOYEE,
        status=WorkerProfile.Status.ACTIVE,
        hire_date=dt.date(2025, 5, 1),
        date_of_birth=dt.date(1990, 2, 3),
        personal_phone="+992900000001",
        personal_email="ahmad@example.com",
        work_phone="+992900000002",
        work_email="ahmad@buildhub.tj",
        notes="эзоҳи дохилӣ",
    )
    world.attendance = AttendanceRecord.objects.create(
        company=company,
        worker=world.worker,
        project=world.project,
        date=ATTENDANCE_DAY,
        check_in=timezone.now() - dt.timedelta(hours=9),
        check_out=timezone.now() - dt.timedelta(hours=1),
        worked_minutes=480,
        break_minutes=60,
        late_minutes=7,
        overtime_minutes=15,
        status=AttendanceStatus.PRESENT,
    )
    return world


@pytest.fixture
def world(ops_company):
    company, _owner, _membership = ops_company
    return _build_world(company)


@pytest.fixture
def full_client(ops_company, make_key, key_client, world):
    """Мизоҷ бо ҲАМАИ панҷ доираи хониш ва ҷаҳони пур."""
    company, _owner, membership = ops_company
    _key, raw = make_key(company, membership)
    return key_client(raw)


def _add_rows(company, world: SimpleNamespace, count: int) -> None:
    """``count`` сатри иловагӣ дар ҳар ресурс — барои тести буҷети пурсиш.

    Ҳар сатр калидҳои ягонаи худро мегирад (рақами ҳуҷҷат, SKU, сана): бе
    он ``UniqueConstraint``-ҳо тестро на ба сабаби N+1, балки ба сабаби
    маълумот меафтонданд.
    """
    for index in range(count):
        tag = f"X{index}"
        ConstructionTask.objects.create(company=company, project=world.project, title=f"Кори {tag}")
        ProgressUpdate.objects.create(
            company=company,
            project=world.project,
            wbs_node=world.wbs,
            status=ProgressStatus.APPROVED,
            percent=Decimal("5.00"),
            reported_at=timezone.now(),
        )
        supplier = Supplier.objects.create(
            company=company,
            legal_name=f"{tag} ҶДММ",
            supplier_code=f"S-{tag}",
            status=Supplier.Status.APPROVED,
        )
        PurchaseOrder.objects.create(
            company=company,
            number=f"PO-{tag}",
            supplier=supplier,
            warehouse=world.warehouse,
            total_amount=Decimal("100.00"),
        )
        material = Material.objects.create(
            company=company, sku=f"M-{tag}", name=f"Мавод {tag}", base_unit=world.unit
        )
        StockItem.objects.create(
            company=company,
            warehouse=world.warehouse,
            material=material,
            quantity_on_hand=Decimal("10.000"),
        )
        StockMovement.objects.create(
            company=company,
            number=f"MV-{tag}",
            movement_type=StockMovement.MovementType.ISSUE,
            warehouse=world.warehouse,
        )
        invoice = VendorInvoice.objects.create(
            company=company,
            project=world.project,
            supplier=supplier,
            number=f"INV-{tag}",
            invoice_number=f"IN-{tag}",
            invoice_date=INVOICE_DAY,
            total_amount=Decimal("100.00"),
        )
        PaymentRecord.objects.create(
            company=company,
            project=world.project,
            supplier=supplier,
            invoice=invoice,
            number=f"PAY-{tag}",
            payment_reference=f"REF-{tag}",
            payment_date=PAYMENT_DAY,
            amount=Decimal("10.00"),
        )
        worker = WorkerProfile.objects.create(
            company=company,
            worker_number=f"WRK-{tag}",
            first_name="Ном",
            last_name=tag,
        )
        AttendanceRecord.objects.create(
            company=company,
            worker=worker,
            project=world.project,
            date=ATTENDANCE_DAY - dt.timedelta(days=index + 1),
            status=AttendanceStatus.PRESENT,
        )


def _rows(response) -> list[dict]:
    return list(response.data["results"])


# =============================================================================
# 1. Доира: дуруст → 200, нодуруст → 403
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize(("url", "scope"), sorted(LIST_ENDPOINTS.items()))
def test_list_with_the_right_scope_returns_rows(
    ops_company, make_key, key_client, world, url, scope
):
    company, _owner, membership = ops_company
    _key, raw = make_key(company, membership, scopes=[scope])

    response = key_client(raw).get(url)
    assert response.status_code == 200, response.data
    assert len(_rows(response)) == 1, url


@pytest.mark.django_db
@pytest.mark.parametrize(("url", "scope"), sorted(LIST_ENDPOINTS.items()))
def test_list_without_its_scope_is_403(ops_company, make_key, key_client, world, url, scope):
    """Калид доираи ДИГАРро дорад — ҳамон 403, на 200-и холӣ.

    ``projects.read`` қасдан интихоб шуд: он воқеан дар реестр ҳаст ва калид
    бо он комилан кор мекунад — яъне рад маҳз аз рӯи ДОИРА меравад, на аз
    рӯи носоз будани калид.
    """
    company, _owner, membership = ops_company
    _key, raw = make_key(company, membership, scopes=[ApiScope.PROJECTS_READ])

    response = key_client(raw).get(url)
    assert response.status_code == 403, url
    body = response.data["error"]
    assert body["code"] == ErrorCode.API_SCOPE_DENIED
    assert body["details"]["required_scopes"] == [scope]


@pytest.mark.django_db
@pytest.mark.parametrize(("url", "spec"), sorted(DETAIL_ENDPOINTS.items()))
def test_detail_with_the_right_scope_returns_the_object(
    ops_company, make_key, key_client, world, url, spec
):
    scope, attribute = spec
    company, _owner, membership = ops_company
    _key, raw = make_key(company, membership, scopes=[scope])

    obj = getattr(world, attribute)
    response = key_client(raw).get(f"{url}{obj.pk}/")
    assert response.status_code == 200, response.data
    assert response.data["id"] == str(obj.pk)


# =============================================================================
# 2. Изолятсия: ширкати бегона 404 мегирад, на 403
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize(("url", "spec"), sorted(DETAIL_ENDPOINTS.items()))
def test_cross_tenant_detail_is_404(
    ops_company, make_company, make_key, key_client, world, url, spec
):
    """``403`` мавҷудияти ҳамон ID-ро ба бегона ТАСДИҚ мекард — аз ин рӯ 404."""
    scope, attribute = spec
    company_a, _owner, membership_a = ops_company
    company_b, _owner_b, _membership_b = make_company(name="Other LLC", slug="other-llc")
    foreign = getattr(_build_world(company_b, prefix="B"), attribute)
    _key, raw = make_key(company_a, membership_a, scopes=[scope])

    assert key_client(raw).get(f"{url}{foreign.pk}/").status_code == 404


@pytest.mark.django_db
@pytest.mark.parametrize("url", sorted(LIST_ENDPOINTS))
def test_cross_tenant_rows_never_appear_in_a_list(
    ops_company, make_company, make_key, key_client, world, url
):
    company_a, _owner, membership_a = ops_company
    company_b, _owner_b, _membership_b = make_company(name="Other LLC", slug="other-llc")
    _build_world(company_b, prefix="B")
    _key, raw = make_key(company_a, membership_a)

    response = key_client(raw).get(url)
    assert response.status_code == 200, response.data
    # Ду ширкат — ду сатр дар база, вале мизоҷ маҳз ЯКеро мебинад.
    assert len(_rows(response)) == 1, url


# =============================================================================
# 3. Рӯйхати сафед — тести ошкори PII ва молия
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("url", sorted(LIST_ENDPOINTS))
def test_internal_actor_fields_never_leave_the_boundary(full_client, url):
    row = _rows(full_client.get(url))[0]
    for field in FORBIDDEN_EVERYWHERE:
        assert field not in row, f"{url} → {field}"


@pytest.mark.django_db
def test_employees_never_expose_pii_or_pay(full_client, world):
    """Кадрҳо: танҳо шиноса, ном, вазифа, ҳолат ва сана-ҳои шуғл."""
    row = _rows(full_client.get(f"{EXT}/workforce/employees/"))[0]

    for field in FORBIDDEN_EMPLOYEE:
        assert field not in row, field

    assert set(row) == {
        "id",
        "worker_number",
        "first_name",
        "last_name",
        "display_name",
        "employment_type",
        "trade",
        "status",
        "hire_date",
        "end_date",
        "created_at",
        "updated_at",
    }
    # Маълумоти ШАХСИИ сабтшуда дар ҳеҷ шакл берун намеравад.
    body = str(row)
    assert "1990-02-03" not in body
    assert "+992900000001" not in body
    assert "ahmad@example.com" not in body


@pytest.mark.django_db
def test_attendance_exposes_only_time_and_status(full_client, world):
    row = _rows(full_client.get(f"{EXT}/workforce/attendance/"))[0]
    assert set(row) == {
        "id",
        "employee",
        "date",
        "check_in",
        "check_out",
        "worked_minutes",
        "break_minutes",
        "late_minutes",
        "early_leave_minutes",
        "overtime_minutes",
        "status",
        "created_at",
        "updated_at",
    }
    assert row["employee"] == str(world.worker.pk)


@pytest.mark.django_db
@pytest.mark.parametrize(
    "url",
    [
        f"{EXT}/finance/invoices/",
        f"{EXT}/finance/payments/",
        f"{EXT}/warehouse/stock/",
        f"{EXT}/procurement/orders/",
    ],
)
def test_cost_and_margin_never_leave_the_boundary(full_client, url):
    """Нархи харид → маржа бо як тарҳ. Аз ин рӯ ҳеҷ яке аз онҳо намебарояд."""
    row = _rows(full_client.get(url))[0]
    for field in FORBIDDEN_FINANCE:
        assert field not in row, f"{url} → {field}"


@pytest.mark.django_db
def test_bank_reference_is_masked_never_raw(full_client, world):
    row = _rows(full_client.get(f"{EXT}/finance/payments/"))[0]
    assert "payment_reference" not in row
    masked = row["payment_reference_masked"]
    assert world.payment.payment_reference not in masked
    # Танҳо чор аломати охир — ҳамон қоидаи ``mask_reference``-и Phase 6.
    assert masked.endswith(world.payment.payment_reference[-4:])


@pytest.mark.django_db
def test_supplier_internal_assessment_stays_inside(full_client, world):
    row = _rows(full_client.get(f"{EXT}/procurement/suppliers/"))[0]
    for field in ("rating", "risk_status", "notes"):
        assert field not in row, field
    assert row["supplier_code"] == world.supplier.supplier_code


@pytest.mark.django_db
def test_stock_hides_average_cost_but_gives_available(full_client, world):
    row = _rows(full_client.get(f"{EXT}/warehouse/stock/"))[0]
    assert "average_cost" not in row
    # 500 - 120 = 380: мизоҷ ин тарҳро худаш такрор намекунад.
    assert row["quantity_available"] == "380.000"
    assert row["unit"] == world.unit.code
    assert row["material_sku"] == world.material.sku


# =============================================================================
# 4. Шакли қарордод: ``id`` + ``updated_at``, пул САТР, вақт бо минтақа
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("url", sorted(LIST_ENDPOINTS))
def test_every_row_has_id_and_updated_at(full_client, url):
    row = _rows(full_client.get(url))[0]
    assert row.get("id")
    assert row.get("updated_at")


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("url", "fields"),
    [
        (f"{EXT}/finance/invoices/", ("subtotal", "tax_amount", "total_amount", "paid_amount")),
        (f"{EXT}/finance/payments/", ("amount",)),
        (f"{EXT}/procurement/orders/", ("subtotal", "tax_amount", "total_amount")),
    ],
)
def test_money_is_a_string_never_a_float(full_client, url, fields):
    """``1234.56`` дар ``float``-и JS ба ``1234.5599999999999`` табдил меёфт."""
    row = _rows(full_client.get(url))[0]
    for field in fields:
        assert isinstance(row[field], str), f"{url} → {field} = {row[field]!r}"
        assert "." in row[field]


@pytest.mark.django_db
def test_invoice_outstanding_is_computed_and_stringly_typed(full_client, world):
    row = _rows(full_client.get(f"{EXT}/finance/invoices/"))[0]
    assert row["outstanding_amount"] == "10000.00"
    assert row["total_amount"] == "11800.00"


@pytest.mark.django_db
@pytest.mark.parametrize("url", sorted(LIST_ENDPOINTS))
def test_timestamps_carry_a_timezone(full_client, url):
    row = _rows(full_client.get(url))[0]
    assert re.search(r"(Z|[+-]\d{2}:\d{2})$", row["updated_at"]), row["updated_at"]


def test_no_serializer_uses_a_blanket_field_list():
    """``__all__``/``exclude`` дар сарҳади берунӣ дари кушода буд."""
    for serializer_class in EXT_OPS_SERIALIZERS:
        meta = serializer_class.Meta
        fields = declared_fields(serializer_class)
        assert not hasattr(meta, "exclude"), serializer_class.__name__
        assert fields != "__all__", serializer_class.__name__
        assert isinstance(fields, tuple), serializer_class.__name__
        assert len(set(fields)) == len(fields), serializer_class.__name__
        assert "id" in fields and "updated_at" in fields, serializer_class.__name__


def test_serializer_registry_matches_the_module_exports():
    """Реестр ва ``__all__`` ҳеҷ гоҳ аз ҳам ҷудо намешаванд.

    Бе ин санҷиш serializer-и НАВ метавонист ба ``__all__`` дарояд, вале ба
    ``EXT_OPS_SERIALIZERS`` не — ва он гоҳ ҳамаи тестҳои рӯйхати сафеди боло
    онро хомӯшона нодида мегузаштанд.
    """
    from apps.integrations import serializers_ext_ops as module

    exported = {name for name in module.__all__ if name.endswith("Serializer")}
    assert {cls.__name__ for cls in EXT_OPS_SERIALIZERS} == exported


def test_component_names_are_namespaced_for_openapi():
    """Номи компонент бо ``Ext`` — вагарна бо схемаи ДОХИЛӢ бархӯрд мекард."""
    for serializer_class in EXT_OPS_SERIALIZERS:
        assert serializer_class.__name__.startswith("Ext")
        assert serializer_class.__name__.endswith("Serializer")


# =============================================================================
# 5. Пагинатсия ва ``updated_since``
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("url", sorted(LIST_ENDPOINTS))
def test_updated_since_is_wired_on_every_list(full_client, url):
    future = (timezone.now() + dt.timedelta(days=1)).isoformat()
    past = (timezone.now() - dt.timedelta(days=1)).isoformat()

    assert _rows(full_client.get(url, {"updated_since": future})) == []
    assert len(_rows(full_client.get(url, {"updated_since": past}))) == 1


@pytest.mark.django_db
def test_updated_since_selects_only_the_touched_row(full_client, world, ops_company):
    """Синхронизатсияи инкременталӣ: сатри кӯҳна дигар кашида намешавад."""
    company, _owner, _membership = ops_company
    old = timezone.now() - dt.timedelta(days=10)
    stale = ConstructionTask.objects.create(
        company=company, project=world.project, title="Кори кӯҳна"
    )
    # ``auto_now`` танҳо дар ``save()`` кор мекунад — ``update()`` онро убур
    # мекунад ва маҳз ҳамин ба тест имкони назорати вақтро медиҳад.
    ConstructionTask.objects.filter(pk=stale.pk).update(updated_at=old)

    cutoff = (timezone.now() - dt.timedelta(days=1)).isoformat()
    rows = _rows(full_client.get(f"{EXT}/construction/tasks/", {"updated_since": cutoff}))
    assert [row["id"] for row in rows] == [str(world.task.pk)]


@pytest.mark.django_db
@pytest.mark.parametrize("url", sorted(LIST_ENDPOINTS))
def test_limit_above_the_cap_is_clamped_not_rejected(full_client, url):
    """``?limit=500`` хато НЕСТ — он то ҳадди 200 бурида мешавад."""
    response = full_client.get(url, {"limit": 500})
    assert response.status_code == 200, response.data
    assert len(_rows(response)) <= 200


@pytest.mark.django_db
def test_limit_splits_the_page_and_gives_a_cursor(full_client, world, ops_company):
    company, _owner, _membership = ops_company
    _add_rows(company, world, 4)

    response = full_client.get(f"{EXT}/construction/tasks/", {"limit": 2})
    assert response.status_code == 200
    assert len(_rows(response)) == 2
    assert response.data["next"], "курсори саҳифаи дуюм лозим аст"


# =============================================================================
# 6. Параметри номаълум → 400
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("url", sorted(LIST_ENDPOINTS))
def test_unknown_query_parameter_is_400_with_its_name(full_client, url):
    """Хатои имло набояд ``200``-и «филтр кор кард»-ро диҳад."""
    response = full_client.get(url, {"statuss": "paid"})
    assert response.status_code == 400, url
    body = response.data["error"]
    assert body["code"] == ErrorCode.VALIDATION_ERROR
    # Номи МАҲЗ ҳамон параметр дар ҷавоб аст — вагарна мизоҷ намедонист
    # кадоми даҳ параметри худро ислоҳ кунад.
    assert body["details"]["unknown_params"] == ["statuss"]
    assert "updated_since" in body["details"]["allowed_params"]


@pytest.mark.django_db
def test_ordering_and_search_are_not_part_of_the_public_contract(full_client):
    """Курсор ба тартиби СОБИТ такя мекунад — ``?ordering=`` онро мешикаст."""
    for param in ("ordering", "search", "page", "page_size"):
        response = full_client.get(f"{EXT}/finance/invoices/", {param: "x"})
        assert response.status_code == 400, param


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("url", "params"),
    [
        (f"{EXT}/construction/tasks/", {"status": "in_progress", "project": None}),
        (f"{EXT}/procurement/orders/", {"status": "issued", "supplier": None}),
        (f"{EXT}/warehouse/stock/", {"warehouse": None, "material": None}),
        (f"{EXT}/finance/invoices/", {"status": "partially_paid"}),
        (f"{EXT}/workforce/attendance/", {"employee": None}),
    ],
)
def test_declared_filters_are_accepted(full_client, world, url, params):
    """Ҳар филтри эълоншуда воқеан кор мекунад (на ``400``-и «номаълум»)."""
    resolved = {
        key: (value if value is not None else str(_filter_target(world, key).pk))
        for key, value in params.items()
    }
    response = full_client.get(url, resolved)
    assert response.status_code == 200, response.data
    assert len(_rows(response)) == 1


def _filter_target(world: SimpleNamespace, param: str):
    return {
        "project": world.project,
        "supplier": world.supplier,
        "warehouse": world.warehouse,
        "material": world.material,
        "employee": world.worker,
    }[param]


@pytest.mark.django_db
def test_a_malformed_uuid_filter_is_400(full_client):
    response = full_client.get(f"{EXT}/construction/tasks/", {"project": "not-a-uuid"})
    assert response.status_code == 400
    assert response.data["error"]["code"] == ErrorCode.VALIDATION_ERROR


@pytest.mark.django_db
def test_a_malformed_date_filter_is_400_with_its_name(full_client):
    response = full_client.get(f"{EXT}/finance/invoices/", {"issued_to": "дирӯз"})
    assert response.status_code == 400
    body = response.data["error"]
    assert body["code"] == ErrorCode.VALIDATION_ERROR
    assert body["details"][0]["field"] == "issued_to"


# =============================================================================
# 7. Марзи болоии сана рӯзи худро ДОХИЛ мекунад
# =============================================================================
@pytest.mark.django_db
def test_issued_to_includes_the_invoice_of_that_very_day(full_client, world):
    """Доми классикии off-by-one: ``time.min`` рӯзи худро мепартофт."""
    same_day = full_client.get(f"{EXT}/finance/invoices/", {"issued_to": INVOICE_DAY.isoformat()})
    assert [row["id"] for row in _rows(same_day)] == [str(world.invoice.pk)]

    day_before = full_client.get(
        f"{EXT}/finance/invoices/", {"issued_to": (INVOICE_DAY - dt.timedelta(days=1)).isoformat()}
    )
    assert _rows(day_before) == []

    from_same_day = full_client.get(
        f"{EXT}/finance/invoices/", {"issued_from": INVOICE_DAY.isoformat()}
    )
    assert len(_rows(from_same_day)) == 1


@pytest.mark.django_db
def test_received_to_and_date_to_share_the_same_rule(full_client, world):
    payments = full_client.get(f"{EXT}/finance/payments/", {"received_to": PAYMENT_DAY.isoformat()})
    assert len(_rows(payments)) == 1

    attendance = full_client.get(
        f"{EXT}/workforce/attendance/", {"date_to": ATTENDANCE_DAY.isoformat()}
    )
    assert len(_rows(attendance)) == 1

    empty = full_client.get(
        f"{EXT}/workforce/attendance/",
        {"date_to": (ATTENDANCE_DAY - dt.timedelta(days=1)).isoformat()},
    )
    assert _rows(empty) == []


@pytest.mark.django_db
def test_a_full_iso_datetime_is_accepted_as_a_day_bound(full_client, world):
    """Мизоҷи мошинӣ аксаран ``datetime``-и пурра мефиристад, на санаро."""
    moment = dt.datetime.combine(INVOICE_DAY, dt.time(9, 30))
    aware = timezone.make_aware(moment)
    response = full_client.get(f"{EXT}/finance/invoices/", {"issued_to": aware.isoformat()})
    assert response.status_code == 200
    assert len(_rows(response)) == 1


# =============================================================================
# 8. Буҷети пурсиш — N+1
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("url", sorted(LIST_ENDPOINTS))
def test_query_budget_does_not_grow_with_rows(
    full_client, world, ops_company, django_assert_num_queries, url
):
    """Буҷет бо шумораи сатрҳо намеафзояд.

    Рақами МУТЛАҚ санҷида намешавад: он аз қабатҳои умумӣ (эътимоднома,
    tenant, квота, ҳисоби истифода) вобаста аст ва мавҷи дигар метавонад
    онро қонунан иваз кунад. Маҳз РУШД аломати N+1 аст.

    Дархости «гармкунӣ» ҳатмист: аввалин дархости калид ``last_used_at``-ро
    менависад ва сатри ``CompanyUsage``-ро месозад — ҳарду ЯК бор.
    """
    company, _owner, _membership = ops_company
    full_client.get(url)

    with CaptureQueriesContext(connection) as captured:
        full_client.get(url)
    baseline = len(captured)
    assert baseline > 0

    _add_rows(company, world, 4)
    with django_assert_num_queries(baseline):
        response = full_client.get(url)
    assert len(_rows(response)) == 5, url
