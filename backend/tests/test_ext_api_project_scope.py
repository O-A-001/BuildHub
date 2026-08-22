"""Доираи ЛОИҲА дар сарҳади БЕРУНӢ ``/api/ext/v1/``.

*** КАМБУДИИ CRITICAL-и ЗИНДА, КИ ИН ФАЙЛ МЕБАНДАД ***

Калиди API ба УЗВИЯТ баста мешавад ва §W2-C аллакай талаб мекунад, ки калид аз
соҳиби худ пурқувваттар набошад — ``HasApiKeyScope`` иҷозатҳои ҲОЗИРАи ҳамон
узвиятро месанҷад. Вале доираи ЛОИҲАи ҳамон узвият сарфи назар мешуд:
``ExtApiViewSet`` танҳо ``TenantScopedViewSetMixin`` дошт ва дар тамоми
``views_ext.py``/``views_ext_ops.py`` ягон ``ProjectScopedViewSetMixin` набуд.

Дар стеки зиндаи QA бо корбари ба ЯК лоиҳа маҳдуд чунин чен шуд::

    POST /api/v1/integrations/api-keys/ {"scopes": [...]}  -> 201
    GET  /api/ext/v1/projects/           -> 4  ['HR221872','QALIM3','QALIM2','QA164616']
    GET  /api/ext/v1/finance/invoices/   -> 13
    GET  /api/ext/v1/construction/tasks/ -> 32
    # ҳамон корбар, ҳамон дам, бо JWT:
    GET  /api/v1/projects/               -> 1  ['HR221872']

Яъне сарҳади ОММАВӢ аз сарҳади ДОХИЛӢ кушодатар буд: як ``POST``-и сохтани
калид тамоми қабати доираро як қадам паҳлӯ мекард.

*** ИНВАРИАНТИ АСОСИИ ИН ФАЙЛ ***

Сарҳади берунӣ ҳеҷ гоҳ набояд сатреро диҳад, ки ҳамон узвият дар сарҳади
ДОХИЛӢ намебинад. Аз ин рӯ ду мизоҷ ҳамеша ҷуфт месанҷанд: калиди ҳамон
узвият ва токени JWT-и ҳамон одам.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.construction.models import ConstructionRoleAssignment, WorkBreakdownNode
from apps.construction.models_progress import ProgressStatus, ProgressUpdate
from apps.construction.models_task import ConstructionTask
from apps.finance.models_invoice import PaymentRecord, VendorInvoice
from apps.integrations import services_api_key as key_services
from apps.integrations.scope_registry import ApiScope
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement.models_orders import PurchaseOrder
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.models import Subscription
from apps.warehouse.models_catalog import Material, MaterialCategory, UnitOfMeasure
from apps.warehouse.models_stock import StockItem, StockMovement, Warehouse
from apps.workforce import services_worker
from apps.workforce.models_attendance import (
    AttendanceRecord,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

EXT = "/api/ext/v1"
DAY = dt.date(2026, 5, 4)

#: ҲАМАИ доираҳои ХОНИШ — калиди санҷишӣ ҳамаро мегирад, то доира ягона
#: тағйирёбандаи таҷриба бошад.
ALL_READ_SCOPES = [
    ApiScope.PROJECTS_READ,
    ApiScope.PROPERTIES_READ,
    ApiScope.CRM_READ,
    ApiScope.CONSTRUCTION_READ,
    ApiScope.PROCUREMENT_READ,
    ApiScope.WAREHOUSE_READ,
    ApiScope.FINANCE_READ,
    ApiScope.WORKFORCE_READ,
    ApiScope.CUSTOMERS_READ,
]

#: Роҳи БЕРУНӢ → роҳи ДОХИЛИИ ҳамон модел. Ҷуфт маҳз барои инварианти
#: «берунӣ ҳеҷ гоҳ кушодатар аз дохилӣ» лозим аст.
SCOPED_PAIRS: dict[str, str] = {
    f"{EXT}/projects/": "/api/v1/projects/",
    f"{EXT}/buildings/": "/api/v1/buildings/",
    f"{EXT}/units/": "/api/v1/units/",
    f"{EXT}/construction/tasks/": "/api/v1/construction/tasks/",
    f"{EXT}/construction/progress/": "/api/v1/construction/progress-updates/",
    f"{EXT}/procurement/orders/": "/api/v1/procurement/purchase-orders/",
    f"{EXT}/warehouse/stock/": "/api/v1/warehouse/stock-items/",
    f"{EXT}/warehouse/movements/": "/api/v1/warehouse/movements/",
    f"{EXT}/finance/invoices/": "/api/v1/finance/invoices/",
    f"{EXT}/finance/payments/": "/api/v1/finance/payments/",
    f"{EXT}/workforce/attendance/": "/api/v1/workforce/attendance-records/",
}

#: Ресурсҳое, ки доираи лоиҳа НАМЕГИРАНД — рӯйхати ОШКОР бо асос. Ҳар сатр
#: бояд ба ду шарт ҷавоб диҳад: (1) модел майдони лоиҳа надорад ё он ихтиёрии
#: «хоҳиш» аст, (2) endpoint-и ДОХИЛИИ ҳамон модел низ доира надорад.
COMPANY_WIDE_VIEWSETS: dict[str, str] = {
    "ExtContactViewSet": "CRMContact майдони лоиҳа надорад; CRMContactViewSet низ доира надорад",
    "ExtDealViewSet": "primary_project ихтиёрист ва OpportunityViewSet доира надорад",
    "ExtLeadViewSet": "preferred_project ХОҲИШи муштарист; LeadViewSet доира надорад",
    "ExtCustomerViewSet": "CustomerProfile майдони лоиҳа надорад",
    "ExtSupplierViewSet": "Supplier феҳристи умумиширкатист",
    "ExtEmployeeViewSet": "WorkerProfile феҳристи кадрист; WorkerViewSet доира надорад",
}

_SEQ = {"n": 0}


def _tag(prefix: str = "") -> str:
    _SEQ["n"] += 1
    return "{}{:05d}".format(prefix, _SEQ["n"])


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


def _narrow_member(company, user):
    """Узвияти ПУРҲУҚУҚ, вале БЕ кодҳои умумиширкатии лоиҳа.

    *** ЧАРО НАҚШИ ФАРМОИШӢ, НА ``manager`` ***

    Шаблонҳои тайёри ``manager``/``accountant`` коди ``project.view_all``-ро
    доранд ва он маҳдудияти лоиҳаро БАРМЕДОРАД — бо чунин нақш тест ҳамеша
    сабз мешуд ва ҳеҷ чизро исбот намекард. Аз тарафи дигар, калиди API
    танҳо вақте сохта мешавад, ки узвият ҲАМАИ иҷозатҳои scope-ро дошта
    бошад (``§W2-C``). Аз ин рӯ нақши фармоишӣ бо ҲАМАИ кодҳо ба ҷуз ду коди
    умумиширкатӣ сохта мешавад — маҳз ҳамон ҳолати корбари стеки зинда.
    """
    from apps.permissions.constants import ALL_CODES
    from apps.permissions.models import Permission, Role, RolePermission
    from apps.permissions.services.authz import COMPANY_WIDE_PROJECT_CODES

    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(
        company=company, code=_tag("narrow_"), name="Narrow role", is_system=False, is_active=True
    )
    codes = [code for code in ALL_CODES if code not in set(COMPANY_WIDE_PROJECT_CODES)]
    RolePermission.objects.bulk_create(
        [
            RolePermission(role=role, permission=permission)
            for permission in Permission.objects.filter(code__in=codes)
        ]
    )
    assign_role(membership, role.code)
    create_default_scope(membership, "company")
    return membership


def _at(hour: int, day: dt.date):
    return timezone.make_aware(dt.datetime.combine(day, dt.time(hour, 0)))


def _fill(company, project, *, supplier, material, worker, template, day: dt.date) -> dict:
    """Як сатри ҲАР ресурси лоиҳавии сарҳади берунӣ барои як лоиҳа.

    ``day`` барои ҳар лоиҳа ҶУДОст: ``uq_wf_shift_worker_date_template`` як
    коргарро дар як рӯз ду смена намедиҳад, ва ду лоиҳаи як коргар маҳз ҳамон
    ҳолати воқеист.
    """
    building = Building.objects.create(
        company=company, project=project, name="Бино " + _tag(), code=_tag("B")
    )
    unit = Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=_tag("U"),
        status=Unit.Status.AVAILABLE,
        currency="TJS",
        base_price=Decimal("250000.00"),
        discount_amount=Decimal("0.00"),
        final_price=Decimal("250000.00"),
        current_price=Decimal("250000.00"),
        total_area=Decimal("64.30"),
    )
    task = ConstructionTask.objects.create(company=company, project=project, title="Бетонрезӣ")
    node = WorkBreakdownNode.objects.create(
        company=company, project=project, code=_tag("W"), name="Таҳкурсӣ"
    )
    progress = ProgressUpdate.objects.create(
        company=company,
        project=project,
        wbs_node=node,
        reported_at=timezone.now(),
        reported_by=worker.user,
        status=ProgressStatus.APPROVED,
    )
    warehouse = Warehouse.objects.create(
        company=company,
        code=_tag("WH"),
        name="Анбори " + str(project.code),
        project=project,
        warehouse_type=Warehouse.WarehouseType.PROJECT,
    )
    stock = StockItem.objects.create(
        company=company,
        warehouse=warehouse,
        material=material,
        quantity_on_hand=Decimal("100.000"),
        average_cost=Decimal("2.00"),
    )
    movement = StockMovement.objects.create(
        company=company,
        number=_tag("MV"),
        movement_type=StockMovement.MovementType.RECEIPT,
        status=StockMovement.Status.POSTED,
        warehouse=warehouse,
        posted_at=timezone.now(),
    )
    order = PurchaseOrder.objects.create(
        company=company,
        number=_tag("PO"),
        supplier=supplier,
        project=project,
        warehouse=warehouse,
        status=PurchaseOrder.Status.ISSUED,
        subtotal=Decimal("500.00"),
        total_amount=Decimal("500.00"),
    )
    invoice = VendorInvoice.objects.create(
        company=company,
        project=project,
        counterparty_name="Таъминкунанда " + _tag(),
        number=_tag("INV"),
        invoice_number=_tag("S"),
        invoice_date=day,
        currency="TJS",
        subtotal=Decimal("500.00"),
        total_amount=Decimal("500.00"),
        status=VendorInvoice.Status.APPROVED,
    )
    payment = PaymentRecord.objects.create(
        company=company,
        project=project,
        counterparty_name="Таъминкунанда " + _tag(),
        number=_tag("PAY"),
        payment_date=day,
        amount=Decimal("100.00"),
        status=PaymentRecord.Status.POSTED,
    )
    shift = WorkShift.objects.create(
        company=company,
        worker=worker,
        project=project,
        template=template,
        date=day,
        planned_start=_at(8, day),
        planned_end=_at(17, day),
    )
    attendance = AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=project,
        shift=shift,
        date=day,
        status=AttendanceStatus.PRESENT,
    )
    return {
        "building": building,
        "unit": unit,
        "task": task,
        "progress": progress,
        "warehouse": warehouse,
        "stock": stock,
        "movement": movement,
        "order": order,
        "invoice": invoice,
        "payment": payment,
        "attendance": attendance,
    }


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ду лоиҳаи ПУРРА пуршуда ва як узвияти ба ЯКЕ аз онҳо маҳдуд.

    Нақши узв ``manager`` НЕСТ: ``_MANAGER`` коди ``project.view_all``-ро
    дорад ва он маҳдудиятро мебардорад. Ба ҷои он нақши фармоишии ширкат бо
    ҳамаи иҷозатҳои зарурӣ дода мешавад — маҳз ҳамин ҳолати ВОҚЕИИ стеки
    зинда буд.
    """
    company, _owner, _owner_membership = make_company("Ext Scope LLC", slug="ext-scope-" + _tag())
    subscription = Subscription.objects.get(company=company)
    # Ин тест ҳам сарҳади БЕРУНӢ ва ҳам endpoint-ҳои ДОХИЛИИ ҳамон доменҳоро
    # мезанад — вагарна инварианти «берунӣ аз дохилӣ кушодатар нест» бо
    # ``feature_not_available`` мемурд, на бо доира. Аз ин рӯ ҳар феҳристи
    # даркорӣ ошкоро кушода мешавад.
    entitlements = dict(subscription.entitlements or {})
    entitlements.update(
        {
            Feature.API_ACCESS: True,
            Feature.CRM: True,
            Feature.CONSTRUCTION: True,
            Feature.PROCUREMENT: True,
            Feature.WAREHOUSE: True,
            Feature.FINANCE: True,
            Feature.WORKFORCE: True,
            Feature.CUSTOMER_PORTAL: True,
        }
    )
    subscription.entitlements = entitlements
    subscription.save(update_fields=["entitlements", "updated_at"])

    project_a = Project.objects.create(
        company=company, name="Лоиҳаи A", code=_tag("EA"), status=Project.Status.ACTIVE
    )
    project_b = Project.objects.create(
        company=company, name="Лоиҳаи B", code=_tag("EB"), status=Project.Status.ACTIVE
    )

    supplier = Supplier.objects.create(company=company, legal_name="Таъминкунанда " + _tag())
    uom = UnitOfMeasure.objects.create(company=company, code=_tag("kg"), name="Килограмм")
    category = MaterialCategory.objects.create(company=company, code=_tag("C"), name="Мавод")
    material = Material.objects.create(
        company=company, sku=_tag("M-"), name="Семент", base_unit=uom, category=category
    )
    template = ShiftTemplate.objects.create(
        company=company, name=_tag("Смена"), start_time=dt.time(8, 0), end_time=dt.time(17, 0)
    )

    engineer = make_user()
    engineer_membership = _narrow_member(company, engineer)
    worker = services_worker.create_worker(
        company, actor=None, first_name="Фаррух", last_name="Раҳимов", user=engineer
    )

    rows = {
        "a": _fill(
            company,
            project_a,
            supplier=supplier,
            material=material,
            worker=worker,
            template=template,
            day=DAY,
        ),
        "b": _fill(
            company,
            project_b,
            supplier=supplier,
            material=material,
            worker=worker,
            template=template,
            day=DAY + dt.timedelta(days=1),
        ),
    }

    ConstructionRoleAssignment.objects.create(
        company=company, project=project_a, user=engineer, role="engineer"
    )

    _owner_key, owner_raw = key_services.create_api_key(
        company, _owner_membership, name="owner-key", scopes=list(ALL_READ_SCOPES)
    )
    _scoped_key, scoped_raw = key_services.create_api_key(
        company, engineer_membership, name="scoped-key", scopes=list(ALL_READ_SCOPES)
    )

    return {
        "company": company,
        "a": project_a,
        "b": project_b,
        "rows": rows,
        "owner_key_client": _key_client(owner_raw),
        "scoped_key_client": _key_client(scoped_raw),
        "scoped_jwt_client": auth_client(engineer, company),
    }


def _key_client(raw: str):
    from rest_framework.test import APIClient

    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION="ApiKey " + raw)
    return client


def _ext_ids(client, path: str) -> set[str]:
    response = client.get(path + "?limit=200")
    assert response.status_code == 200, (path, response.status_code, response.data)
    return {str(row["id"]) for row in response.json()["results"]}


def _internal_ids(client, path: str) -> set[str]:
    response = client.get(path + "?page_size=200")
    assert response.status_code == 200, (path, response.status_code, response.data)
    body = response.json()
    rows = body["results"] if isinstance(body, dict) else body
    return {str(row["id"]) for row in rows}


# =============================================================================
# 1. Қарордоди ЭЪЛОН — ресурси нави фаромӯшшуда ҳамин ҷо сурх мешавад
# =============================================================================
def _ext_viewsets() -> dict[str, type]:
    """Ҳар синфи ресурси ``/api/ext/v1/`` аз ХУДИ URLconf, на аз рӯйхати дастӣ."""
    from django.urls import get_resolver

    from apps.integrations.views_ext import ExtApiViewSet

    found: dict[str, type] = {}

    def walk(patterns) -> None:
        for entry in patterns:
            nested = getattr(entry, "url_patterns", None)
            if nested is not None:
                walk(nested)
                continue
            callback = getattr(entry, "callback", None)
            cls = getattr(callback, "cls", None)
            if isinstance(cls, type) and issubclass(cls, ExtApiViewSet):
                found[cls.__name__] = cls

    walk(get_resolver().url_patterns)
    return found


def test_every_ext_resource_declares_a_project_scope_or_is_listed_as_company_wide():
    """Ҳар ресурси берунӣ ё роҳи лоиҳа дорад, ё дар рӯйхати ОШКОР аст.

    Бе ин тест ресурси НАВи ``/api/ext/v1/`` метавонист бе ягон эълон пайдо
    шавад ва тамоми ширкатро дар як мавҷ кушояд — маҳз ҳамон тарзе, ки даҳ
    ресурси ``§W1-C`` пайдо шуданд.
    """
    viewsets = _ext_viewsets()
    assert viewsets, "ягон ресурси /api/ext/v1/ ёфт нашуд — тест бемаъно мешавад"

    undeclared = sorted(
        name
        for name, cls in viewsets.items()
        if not getattr(cls, "project_scope_field", None) and name not in COMPANY_WIDE_VIEWSETS
    )
    assert not undeclared, (
        "ин ресурсҳои /api/ext/v1/ на `project_scope_field` доранд ва на дар "
        "COMPANY_WIDE_VIEWSETS номбар шудаанд: " + ", ".join(undeclared)
    )

    stale = sorted(set(COMPANY_WIDE_VIEWSETS) - set(viewsets))
    assert not stale, "рӯйхати умумиширкатӣ синфҳои набударо номбар мекунад: " + ", ".join(stale)


def test_company_wide_resources_really_switch_the_scope_off():
    """Рӯйхати умумиширкатӣ бояд ошкоро ``ExtCompanyWideViewSet`` бошад.

    Танҳо номбар кардани ном кофӣ нест: агар синф аз ``ExtApiViewSet``-и
    оддӣ мерос гирад ва ``project_scope_field`` эълон накунад, аввалин
    дархост ``ImproperlyConfigured`` мепартояд — 500 ба ҷои маълумот.
    """
    from apps.integrations.views_ext import ExtCompanyWideViewSet

    viewsets = _ext_viewsets()
    for name in COMPANY_WIDE_VIEWSETS:
        assert issubclass(viewsets[name], ExtCompanyWideViewSet), name


# =============================================================================
# 2. РӮЙХАТ — калид доираи узвияти худро мегирад
# =============================================================================
@pytest.mark.parametrize("ext_path", sorted(SCOPED_PAIRS))
def test_scoped_key_never_returns_a_row_of_the_other_project(scene, ext_path):
    owner_ids = _ext_ids(scene["owner_key_client"], ext_path)
    scoped_ids = _ext_ids(scene["scoped_key_client"], ext_path)

    assert owner_ids, ext_path + ": соҳиб ҳеҷ сатр нагирифт — тест бемаъно мешавад"
    assert scoped_ids, ext_path + ": корбари маҳдуд сатри ЛОИҲАИ ХУДРО низ гум кард"
    assert scoped_ids < owner_ids, ext_path + ": доира ҳеҷ чизро набурид"


@pytest.mark.parametrize("ext_path,internal_path", sorted(SCOPED_PAIRS.items()))
def test_the_external_boundary_is_never_wider_than_the_internal_one(scene, ext_path, internal_path):
    """ИНВАРИАНТИ асосӣ: калид набояд аз JWT-и ҲАМОН одам зиёдтар бинад."""
    key_ids = _ext_ids(scene["scoped_key_client"], ext_path)
    jwt_ids = _internal_ids(scene["scoped_jwt_client"], internal_path)
    assert key_ids <= jwt_ids, (
        ext_path
        + ": сарҳади БЕРУНӢ сатрҳоеро дод, ки ҳамон корбар дар "
        + internal_path
        + " намебинад: "
        + ", ".join(sorted(key_ids - jwt_ids))
    )


def test_projects_list_shows_exactly_the_assigned_project(scene):
    """Ҳамон ченаки зинда: 4 -> 1."""
    assert _ext_ids(scene["owner_key_client"], EXT + "/projects/") == {
        str(scene["a"].pk),
        str(scene["b"].pk),
    }
    assert _ext_ids(scene["scoped_key_client"], EXT + "/projects/") == {str(scene["a"].pk)}


# =============================================================================
# 3. ДЕТАЛ — 404, на 403
# =============================================================================
@pytest.mark.parametrize(
    "path,key",
    [
        (EXT + "/projects/", None),
        (EXT + "/buildings/", "building"),
        (EXT + "/units/", "unit"),
        (EXT + "/construction/tasks/", "task"),
        (EXT + "/procurement/orders/", "order"),
        (EXT + "/finance/invoices/", "invoice"),
    ],
)
def test_detail_of_an_out_of_scope_row_is_404_not_403(scene, path, key):
    obj = scene["b"] if key is None else scene["rows"]["b"][key]
    response = scene["scoped_key_client"].get(f"{path}{obj.pk}/")
    assert response.status_code == 404, (path, response.status_code, response.data)

    # Ҳамон роҳ бо калиди соҳиб 200 медиҳад — яъне 404 маҳз аз ДОИРА меояд,
    # на аз хатои роҳ ё набудани сатр.
    assert scene["owner_key_client"].get(f"{path}{obj.pk}/").status_code == 200


# =============================================================================
# 4. Ресурсҳои УМУМИШИРКАТӢ бетағйир мемонанд
# =============================================================================
@pytest.mark.parametrize(
    "path",
    [
        EXT + "/crm/contacts/",
        EXT + "/crm/leads/",
        EXT + "/crm/deals/",
        EXT + "/customers/",
        EXT + "/procurement/suppliers/",
        EXT + "/workforce/employees/",
    ],
)
def test_company_wide_lists_are_identical_for_both_keys(scene, path):
    """Истиснои асоснок набояд ба филтри тасодуфӣ табдил ёбад."""
    assert _ext_ids(scene["scoped_key_client"], path) == _ext_ids(scene["owner_key_client"], path)


def test_supplier_directory_is_not_emptied_by_the_scope(scene):
    """Далели мушаххас: феҳристи таъминкунанда набояд холӣ шавад."""
    assert _ext_ids(scene["scoped_key_client"], EXT + "/procurement/suppliers/")
