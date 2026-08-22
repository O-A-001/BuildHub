"""Доираи ЛОИҲА дар модули ТАЪМИНОТ — қабати дуюм пас аз ҷудокунии tenant.

*** КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ФАЙЛ МЕБАНДАД ***

То ин тағйир ҳамаи viewset-ҳои таъминот танҳо ``TenantScopedViewSetMixin``
доштанд, яъне ЯГОНА савол «кадом ширкат?» буд. Дар стеки зиндаи QA
(ширкати ``412123f1…``) мудири лоиҳае, ки ба ЯК лоиҳа таъин шуда буд, дар
``/procurement/purchase-orders/`` ҲАМОН фармоишҳоро мегирифт, ки соҳиб;
корбари БЕ ягон таъинот низ ҳамон рақамро. ``?project=`` дар analytics ҳеҷ
гоҳ бо таъиноти даъваткунанда санҷида намешуд.

Бандҳои сиёсат (ҳамон қарордоди ``test_finance_project_scope``):

УМУМИШИРКАТӢ  → ``owner`` ва нақшҳои дорои ``project.view_all`` → ҳама лоиҳа;
ДОИРАИ ЛОИҲА  → нақшҳои маҳдуд → ТАНҲО лоиҳаҳои ``ConstructionRoleAssignment``;
БЕ ТАЪИНОТ    → танҳо сатрҳои УМУМИШИРКАТӢ (FK-и лоиҳа ``NULL``), на ҳама;
БЕРУН АЗ ДОИРА→ **404**, на 403 — ҳамон қарордоди ҷудокунии tenant.

*** ЧАРО «БЕ ТАЪИНОТ» ИН ҶО РӮЙХАТИ ХОЛӢ НЕСТ ***

Дар молия ``VendorInvoice.project`` ҳатмист, бинобар ин «бе таъинот» = сифр
сатр. Дар таъминот ``PurchaseRequest.project``/``PurchaseOrder.project``
ИХТИЁРӢанд ва сатри бе лоиҳа хариди умумиширкатист (маводи идора, пуркунии
анбори марказӣ). Он ба ҳама дида мешавад — ҳамон қарори
``finance.CostCenter`` (``project_scope_nullable``). Маҳз барои ҳамин ҳар
тест сатри «бе лоиҳа»-ро низ дорад: вагарна «1 == 1»-и тасодуфӣ ин фарқро
пинҳон мекард.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest

from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.procurement.models_orders import (
    DeliverySchedule,
    PurchaseOrder,
    PurchaseOrderLine,
    SupplierDelivery,
)
from apps.procurement.models_requests import (
    MaterialRequirement,
    PurchaseRequest,
    PurchaseRequestLine,
)
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project
from apps.warehouse.models import Material, UnitOfMeasure, Warehouse

pytestmark = [pytest.mark.django_db, pytest.mark.security]

REQUESTS_URL = "/api/v1/procurement/purchase-requests/"
REQUEST_LINES_URL = "/api/v1/procurement/purchase-request-lines/"
REQUIREMENTS_URL = "/api/v1/procurement/material-requirements/"
ORDERS_URL = "/api/v1/procurement/purchase-orders/"
ORDER_LINES_URL = "/api/v1/procurement/purchase-order-lines/"
SCHEDULES_URL = "/api/v1/procurement/delivery-schedules/"
DELIVERIES_URL = "/api/v1/procurement/supplier-deliveries/"
SUPPLIERS_URL = "/api/v1/procurement/suppliers/"
SUMMARY_URL = "/api/v1/procurement/analytics/summary/"
PO_ANALYTICS_URL = "/api/v1/procurement/analytics/purchase-orders/"

TODAY = dt.date(2026, 5, 1)

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:05d}"


# --- ёридиҳандаҳо -------------------------------------------------------------
def _member(company, user, role):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _assign(company, user, project, role="project_manager"):
    """Таъиноти лоиҳа — манбаи ЯГОНАИ ҳақиқати доира."""
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _project(company, name) -> Project:
    return Project.objects.create(
        company=company, name=name, code=f"PP{_tag()}", status=Project.Status.ACTIVE
    )


def _request(company, project) -> PurchaseRequest:
    return PurchaseRequest.objects.create(
        company=company,
        number=f"PR-{_tag()}",
        project=project,
        required_date=TODAY,
        status=PurchaseRequest.Status.SUBMITTED,
    )


def _order(company, supplier, warehouse, project, *, total="1000.00") -> PurchaseOrder:
    return PurchaseOrder.objects.create(
        company=company,
        number=f"PO-{_tag()}",
        supplier=supplier,
        project=project,
        warehouse=warehouse,
        status=PurchaseOrder.Status.ISSUED,
        subtotal=Decimal(total),
        total_amount=Decimal(total),
    )


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ду лоиҳа + як «бе лоиҳа», ҳар кадом бо PR, PO, сатр ва интиқоли худ.

    ``pm`` МАҲЗ ба лоиҳаи A таъин шудааст; ``stranger`` (ҳамон нақш) ба ҳеҷ
    лоиҳа. ``accountant`` умумиширкатист (``project.view_all``).
    """
    company, owner, _ = make_company("Таъминот ҶДММ", slug=f"proc-{_tag()}")
    project_a = _project(company, "Лоиҳаи A")
    project_b = _project(company, "Лоиҳаи B")

    unit = UnitOfMeasure.objects.create(company=company, code=f"kg{_tag()}", name="Килограмм")
    material = Material.objects.create(
        company=company, sku=f"M-{_tag()}", name="Арматура", base_unit=unit
    )
    supplier = Supplier.objects.create(company=company, legal_name=f"Таъминкунанда {_tag()}")
    # Анбори МАРКАЗӢ (бе лоиҳа) — ҳамаи PO-ҳо ба ҳамин мераванд, то тести
    # доираи PO маҳз аз рӯи ``PurchaseOrder.project`` бошад, на аз анбор.
    warehouse = Warehouse.objects.create(company=company, code=f"WH{_tag()}", name="Марказӣ")

    rows: dict[str, dict] = {}
    for key, project in (("a", project_a), ("b", project_b), ("shared", None)):
        purchase_request = _request(company, project)
        PurchaseRequestLine.objects.create(
            company=company,
            request=purchase_request,
            material=material,
            quantity=Decimal("5.000"),
            unit=unit,
        )
        MaterialRequirement.objects.create(
            company=company,
            material=material,
            quantity=Decimal("5.000"),
            unit=unit,
            required_date=TODAY,
            project=project,
        )
        order = _order(
            company,
            supplier,
            warehouse,
            project,
            total={"a": "1000.00", "b": "9000.00", "shared": "50.00"}[key],
        )
        PurchaseOrderLine.objects.create(
            company=company,
            order=order,
            material=material,
            quantity=Decimal("5.000"),
            unit=unit,
            unit_price=Decimal("100.0000"),
        )
        DeliverySchedule.objects.create(company=company, order=order, expected_date=TODAY)
        SupplierDelivery.objects.create(
            company=company, order=order, delivery_reference=f"DN-{_tag()}"
        )
        rows[key] = {"request": purchase_request, "order": order}

    pm, stranger, accountant = make_user(), make_user(), make_user()
    _member(company, pm, "project_manager")
    _member(company, stranger, "project_manager")
    _member(company, accountant, "accountant")
    _assign(company, pm, project_a)

    return {
        "company": company,
        "owner": owner,
        "a": project_a,
        "b": project_b,
        "supplier": supplier,
        "rows": rows,
        "owner_client": auth_client(owner, company),
        # Мудири лоиҳаи A.
        "scoped_client": auth_client(pm, company),
        # Ҳамон нақш, вале БЕ ҳеҷ таъинот.
        "stranger_client": auth_client(stranger, company),
        # Нақши умумиширкатӣ (`project.view_all`).
        "wide_client": auth_client(accountant, company),
        "pm": pm,
        "stranger": stranger,
    }


def _count(client, url, **params) -> int:
    response = client.get(url, params or None)
    assert response.status_code == 200, response.data
    return response.json()["count"]


# =============================================================================
# 1. Қабати authz — ``None`` ва ``()`` ду чизи ГУНОГУНАНД
# =============================================================================
def test_owner_has_no_project_restriction(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["owner"])
    assert authz.project_scope_ids(membership) is None


def test_assigned_user_is_narrowed_to_exactly_the_assignment(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["pm"])
    assert authz.project_scope_ids(membership) == (scene["a"].pk,)


def test_user_without_assignment_gets_the_empty_tuple_not_none(scene):
    """``()`` ≠ ``None``: маҳз ин фарқ тамоми ширкатро баста нигоҳ медорад."""
    membership = Membership.objects.get(company=scene["company"], user=scene["stranger"])
    scope = authz.project_scope_ids(membership)
    assert scope == ()
    assert scope is not None


def test_company_wide_access_follows_the_permission_not_the_role_name(scene, make_user):
    """Нақши ФАРМОИШӢ бо номи тасодуфӣ, вале бо коди дуруст → тамоми ширкат.

    Агар касе рӯзе ``if role.code == "procurement_manager"`` нависад, ин
    тест сурх мешавад.
    """
    company = scene["company"]
    user = make_user()
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(company=company, code=f"zzz{_tag()}", name="Нақши тасодуфӣ")
    for code in ("procurement.view", authz.PROJECT_VIEW_ALL):
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")

    assert authz.project_scope_ids(membership) is None


# =============================================================================
# 2. Рӯйхатҳо — ҳамон endpoint, се ҷавоби гуногун
# =============================================================================
@pytest.mark.parametrize(
    "url",
    [
        REQUESTS_URL,
        REQUEST_LINES_URL,
        REQUIREMENTS_URL,
        ORDERS_URL,
        ORDER_LINES_URL,
        SCHEDULES_URL,
        DELIVERIES_URL,
    ],
)
def test_every_project_scoped_registry_follows_the_same_rule(scene, url):
    """Се лоиҳа-«сатҳ»: A + B + умумиширкатӣ = 3 барои соҳиб.

    Мудири лоиҳаи A → 2 (аз они худаш + умумиширкатӣ); корбари бе таъинот
    → 1 (танҳо умумиширкатӣ). Ҳеҷ кадоме 3 нест — ва маҳз ин исботи он аст,
    ки филтр воқеан кор мекунад.
    """
    assert _count(scene["owner_client"], url) == 3
    assert _count(scene["wide_client"], url) == 3
    assert _count(scene["scoped_client"], url) == 2
    assert _count(scene["stranger_client"], url) == 1


def test_scoped_user_sees_exactly_the_assigned_and_the_shared_order(scene):
    response = scene["scoped_client"].get(ORDERS_URL)
    assert response.status_code == 200, response.data
    seen = {row["project"] for row in response.json()["results"]}
    assert seen == {str(scene["a"].pk), None}


def test_foreign_project_filter_returns_zero_rows_not_the_foreign_data(scene):
    """``?project=<B>`` барои мудири A — филтр аз ДОИРА гузашта наметавонад."""
    assert _count(scene["owner_client"], ORDERS_URL, project=str(scene["b"].pk)) == 1
    assert _count(scene["scoped_client"], ORDERS_URL, project=str(scene["b"].pk)) == 0


# =============================================================================
# 3. Объекти берун аз доира → 404, на 403
# =============================================================================
def test_out_of_scope_order_is_404_not_403(scene):
    foreign = scene["rows"]["b"]["order"]
    own = scene["rows"]["a"]["order"]
    scoped = scene["scoped_client"]
    assert scoped.get(f"{ORDERS_URL}{foreign.pk}/").status_code == 404
    assert scoped.get(f"{ORDERS_URL}{own.pk}/").status_code == 200
    # Соҳиб ҳамон ID-ро мебинад — яъне 404 маҳз аз ДОИРА аст, на аз набудан.
    assert scene["owner_client"].get(f"{ORDERS_URL}{foreign.pk}/").status_code == 200


def test_out_of_scope_request_is_404_not_403(scene):
    foreign = scene["rows"]["b"]["request"]
    scoped = scene["scoped_client"]
    assert scoped.get(f"{REQUESTS_URL}{foreign.pk}/").status_code == 404
    assert scene["owner_client"].get(f"{REQUESTS_URL}{foreign.pk}/").status_code == 200


def test_locked_action_on_an_out_of_scope_order_is_404(scene):
    """``@action``-и мутатсия низ аз ҳамон queryset мегузарад (``get_object``).

    Ин банди муҳимтарин аст: 403 тасдиқ мекард, ки фармоиши бо ин ID
    ВУҶУД ДОРАД.
    """
    foreign = scene["rows"]["b"]["order"]
    response = scene["scoped_client"].post(
        f"{ORDERS_URL}{foreign.pk}/cancel/",
        {"expected_version": foreign.row_version, "reason": "тест"},
        format="json",
    )
    assert response.status_code == 404, response.data


def test_out_of_scope_line_is_404(scene):
    """Роҳи ВОБАСТА (``order__project_id``) низ ҳамон ҷавобро медиҳад."""
    foreign_line = PurchaseOrderLine.objects.get(order=scene["rows"]["b"]["order"])
    scoped = scene["scoped_client"]
    assert scoped.get(f"{ORDER_LINES_URL}{foreign_line.pk}/").status_code == 404
    own_line = PurchaseOrderLine.objects.get(order=scene["rows"]["a"]["order"])
    assert scoped.get(f"{ORDER_LINES_URL}{own_line.pk}/").status_code == 200


# =============================================================================
# 4. FILTER FIRST → THEN AGGREGATE
# =============================================================================
def test_purchase_order_analytics_is_computed_after_the_scope_filter(scene):
    """Ҷамъи мудири лоиҳа фармоиши лоиҳаи B-ро НАБОЯД дар бар гирад."""
    owner_data = scene["owner_client"].get(PO_ANALYTICS_URL).json()
    assert owner_data["total"] == 3
    assert Decimal(owner_data["total_amount"]) == Decimal("10050.00")

    scoped_data = scene["scoped_client"].get(PO_ANALYTICS_URL).json()
    assert scoped_data["total"] == 2
    assert Decimal(scoped_data["total_amount"]) == Decimal("1050.00")

    stranger_data = scene["stranger_client"].get(PO_ANALYTICS_URL).json()
    assert stranger_data["total"] == 1
    assert Decimal(stranger_data["total_amount"]) == Decimal("50.00")


def test_summary_totals_follow_the_scope(scene):
    owner_data = scene["owner_client"].get(SUMMARY_URL).json()
    assert owner_data["open_purchase_requests"] == 3
    assert Decimal(owner_data["purchase_order_total"]) == Decimal("10050.00")

    scoped_data = scene["scoped_client"].get(SUMMARY_URL).json()
    assert scoped_data["open_purchase_requests"] == 2
    assert Decimal(scoped_data["purchase_order_total"]) == Decimal("1050.00")


def test_summary_cache_is_not_shared_between_scopes(scene):
    """Кэш бояд ба ДОИРА баста бошад, на танҳо ба ширкат.

    Соҳиб аввал мехонад ва кэшро пур мекунад; мудири лоиҳа пас аз ӯ набояд
    рақамҳои ӯро гирад — ин холигоҳ на дар SQL, балки дар Redis мешавад.
    """
    first = scene["owner_client"].get(SUMMARY_URL).json()
    assert Decimal(first["purchase_order_total"]) == Decimal("10050.00")

    second = scene["scoped_client"].get(SUMMARY_URL).json()
    assert Decimal(second["purchase_order_total"]) == Decimal("1050.00")


def test_explicit_project_filter_outside_scope_is_404(scene):
    """``?project=<B>`` дар analytics → 404 (пештар **200** бо рақамҳои B)."""
    scoped = scene["scoped_client"]
    ok = scoped.get(PO_ANALYTICS_URL, {"project": str(scene["a"].pk)})
    assert ok.status_code == 200, ok.data

    denied = scoped.get(PO_ANALYTICS_URL, {"project": str(scene["b"].pk)})
    assert denied.status_code == 404, denied.data

    # Соҳиб ҳамон ID-ро мебинад — 404 маҳз аз ДОИРА аст.
    assert (
        scene["owner_client"].get(PO_ANALYTICS_URL, {"project": str(scene["b"].pk)}).status_code
        == 200
    )


def test_summary_project_filter_outside_scope_is_404(scene):
    denied = scene["scoped_client"].get(SUMMARY_URL, {"project": str(scene["b"].pk)})
    assert denied.status_code == 404, denied.data


# =============================================================================
# 5. Луғатҳо ва маълумоти умумиширкатӣ танг карда НАМЕШАВАНД
# =============================================================================
def test_supplier_registry_is_never_narrowed(scene):
    """Таъминкунанда ЛУҒАТИ ширкат аст — сатри лоиҳа надорад.

    Танг кардани он номи таъминкунандаро аз сатри фармоиши ҳамон мудир
    пинҳон мекард ва ҳуҷҷаташ бе тарафи муқобил мемонд.
    """
    owner_count = _count(scene["owner_client"], SUPPLIERS_URL)
    assert owner_count > 0
    assert _count(scene["scoped_client"], SUPPLIERS_URL) == owner_count
    assert _count(scene["stranger_client"], SUPPLIERS_URL) == owner_count


def test_rfq_and_quotations_stay_company_wide_and_that_is_deliberate(scene):
    """ХОЛИГОҲИ ҲУҶҶАТШУДА, ки бо тест мехкӯб мешавад.

    ``RequestForQuotation`` ва ``SupplierQuotation`` ченаки лоиҳа НАДОРАНД:
    як RFQ қасдан сатрҳои чанд лоиҳаро якҷоя мекунад, то нархи беҳтар
    гирад. Ягона роҳи ғайримустақим
    (``lines__source_request_line__request__project_id``) FK-и ихтиёрӣ
    дорад ва JOIN-и many-to-one рӯйхатро fan-out мекард.

    Ин тест ҳолати ҲОЗИРАРО мехкӯб мекунад, то рӯзе ки касе қарори дигар
    қабул кунад, ин ҷо СУРХ шавад ва қарор ошкоро бошад — на регрессияи
    хомӯш. Маълумоти ҳассоси лоиҳа (нарх ва маблағи он лоиҳа) дар PR ва PO
    аст, ва ҳарду доира гирифтаанд.
    """
    for url in ("/api/v1/procurement/rfqs/", "/api/v1/procurement/supplier-quotations/"):
        owner_count = _count(scene["owner_client"], url)
        assert _count(scene["scoped_client"], url) == owner_count, url
        assert _count(scene["stranger_client"], url) == owner_count, url


def test_overdue_order_ids_helper_honours_the_scope(scene):
    """Ёридиҳандаи содиршуда набояд ягона роҳи БЕ доира бошад.

    Имрӯз онро танҳо вазифаи даврӣ (``project_scope=None``) даъват
    мекунад; ин тест кафолат медиҳад, ки васлкунии он ба endpoint фардо
    сӯрохи нав намекушояд.
    """
    from apps.procurement import services_analytics

    order_b = scene["rows"]["b"]["order"]
    assert order_b.status in services_analytics.OVERDUE_PO_STATUSES
    DeliverySchedule.objects.filter(order=order_b).update(
        expected_date=TODAY - dt.timedelta(days=10)
    )

    def ids(scope):
        query = services_analytics.build_query(
            scene["company"],
            now=dt.datetime.combine(TODAY, dt.time(12, 0), tzinfo=dt.UTC),
            project_scope=scope,
        )
        return {str(pk) for pk in services_analytics.overdue_order_ids(query)}

    assert str(order_b.pk) in ids(None)
    assert str(order_b.pk) not in ids((scene["a"].pk,))
    assert ids(()) == set()


def test_shared_order_without_a_project_stays_visible_to_everyone(scene):
    """FK-и ИХТИЁРӢ: хариди умумиширкатӣ ба ҳама дида мешавад."""
    shared = scene["rows"]["shared"]["order"]
    for key in ("owner_client", "scoped_client", "stranger_client", "wide_client"):
        assert scene[key].get(f"{ORDERS_URL}{shared.pk}/").status_code == 200, key


# =============================================================================
# 8. Занҷири ВОҚЕИИ таъминот — «майдон дархост мекунад → харидор мехарад»
# =============================================================================
# 【КАМБУДИИ ЗИНДА, КИ ИН БЛОК МЕБАНДАД — QA-и чандинақшии §13】
#
# Дар стеки зинда (ширкати ``412123f1…``) чен шуд:
#
#   POST /api/v1/procurement/purchase-requests/ {project: A} (муҳандис) → 201
#        PR-2026-000009
#   GET  /api/v1/procurement/purchase-requests/              (харидор)  → count=0
#   GET  /api/v1/procurement/purchase-requests/<id>/         (харидор)  → 404
#   POST /api/v1/procurement/purchase-requests/ {project: A} (харидор)  → 400
#        details=[{field: "project", code: "does_not_exist"}]
#
# ``procurement_manager`` ``project.view_all`` надошт, ва
# ``ConstructionRoleAssignment.Role`` қимати ``procurement`` НАДОРАД — яъне
# ягона роҳи доира додан ба харидор нақши сохтмонии БЕГОНА (``engineer``)
# буд, ҳамон тавре ки ``tests/test_finance_commitment.py::_assign_to_project``
# маҷбур шуда буд. Ин ҷо ҳамон занҷир БЕ ягон таъиноти лоиҳа санҷида мешавад.
def _procurement_manager(company, user):
    return _member(company, user, "procurement_manager")


def test_buyer_without_any_project_assignment_sees_the_site_request(scene, make_user, auth_client):
    """Харидори БЕ ягон таъинот дархости лоиҳавиро мебинад ва мекушояд."""
    buyer = make_user()
    _procurement_manager(scene["company"], buyer)
    client = auth_client(buyer, scene["company"])

    membership = Membership.objects.get(company=scene["company"], user=buyer)
    assert authz.project_scope_ids(membership) is None

    request_a = scene["rows"]["a"]["request"]
    assert client.get(f"{REQUESTS_URL}{request_a.pk}/").status_code == 200
    assert _count(client, REQUESTS_URL) == _count(scene["owner_client"], REQUESTS_URL)


def test_buyer_without_any_project_assignment_can_raise_a_project_request(
    scene, make_user, auth_client
):
    """``project`` ба ``does_not_exist`` намеафтад — ин ҳамон 400-и зинда буд."""
    buyer = make_user()
    _procurement_manager(scene["company"], buyer)
    client = auth_client(buyer, scene["company"])

    response = client.post(
        REQUESTS_URL,
        {"project": str(scene["a"].pk), "required_date": TODAY.isoformat(), "priority": "normal"},
        format="json",
    )
    assert response.status_code == 201, response.data
    assert response.json()["project"] == str(scene["a"].pk)


def test_buyer_sees_orders_of_every_project(scene, make_user, auth_client):
    """Фармоиши ҳар ду лоиҳа — вагарна харидор нимаи кори худро гум мекунад."""
    buyer = make_user()
    _procurement_manager(scene["company"], buyer)
    client = auth_client(buyer, scene["company"])

    for key in ("a", "b", "shared"):
        order = scene["rows"][key]["order"]
        assert client.get(f"{ORDERS_URL}{order.pk}/").status_code == 200, key


def test_the_wide_scope_does_not_hand_the_buyer_an_approval(scene, make_user, auth_client):
    """ДОИРА ≠ ИҶОЗАТ: харидор ҳамон тавр тасдиқ карда наметавонад.

    Агар рӯзе касе ``project.view_all``-ро бо ``procurement.approve`` омехта
    кунад, ин тест сурх мешавад — ва ҳамон лаҳза ҷудокунии вазифаҳо
    (худаш дархост мекунад, худаш тасдиқ мекунад) вайрон мешуд.
    """
    buyer = make_user()
    membership = _procurement_manager(scene["company"], buyer)
    assert authz.has_permission(membership, authz.PROJECT_VIEW_ALL)
    assert not authz.has_permission(membership, "procurement.approve")

    request_a = scene["rows"]["a"]["request"]
    response = auth_client(buyer, scene["company"]).post(
        f"{REQUESTS_URL}{request_a.pk}/approve/",
        {"expected_version": request_a.row_version},
        format="json",
    )
    assert response.status_code == 403, response.data


def test_a_project_scoped_construction_role_is_still_narrowed(scene, make_user, auth_client):
    """Кушодани харид доираи нақшҳои МАЙДОНро нашикаст."""
    membership = Membership.objects.get(company=scene["company"], user=scene["stranger"])
    assert authz.project_scope_ids(membership) == ()
    request_b = scene["rows"]["b"]["request"]
    assert scene["stranger_client"].get(f"{REQUESTS_URL}{request_b.pk}/").status_code == 404
