"""Phase 9.4 — нақшаи қистҳо ва ҷадвали он.

Диққати ин файл (§98):

1. **``Σ(items.amount) == financed_amount`` ДАҚИҚ** — ``Decimal``, ҳеҷ хатои
   яклухткунӣ ҳатто барои маблағе, ки бе бақия тақсим намешавад.
2. **Санаҳо детерминистӣ**, аз ҷумла рӯзи охири моҳ (31 январ → 28 феврал →
   31 март), ва ҳисоб ҳамеша аз ЛАНГАР меравад, на аз қадами гузашта.
3. **Нақшаи ``active`` бе реструктуризатсия таҳрир НАМЕШАВАД**, ва
   реструктуризатсия сабаби ҲАТМӢ талаб мекунад ва ``v2`` месозад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.crm.models import CRMContact
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.portal import services_customer, services_installment, services_property
from apps.portal.models_installment import (
    InstallmentItemStatus,
    InstallmentPlanStatus,
    InstallmentPlanVersion,
    InstallmentScheduleItem,
)
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

pytestmark = [pytest.mark.django_db, pytest.mark.security]

STAFF_PLANS = "/api/v1/customers/installment-plans/"
PORTAL_ACTIVATE = "/api/v1/portal/auth/activate/"
PORTAL_INSTALLMENTS = "/api/v1/portal/installments/"
PASSWORD = "Str0ng-Passw0rd!"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _staff(company, user, role="director"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _unit(company, *, number="12"):
    project = Project.objects.create(company=company, name="Лоиҳа", code=f"P{number}")
    building = Building.objects.create(
        company=company, project=project, name="Бинои A", code=f"B{number}", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=3, label="3")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=number,
        status=Unit.Status.BOOKED,
        rooms=2,
        floor_number=3,
        total_area=Decimal("64.50"),
        living_area=Decimal("40.00"),
        currency="TJS",
        base_price=Decimal("500000.00"),
        final_price=Decimal("500000.00"),
        current_price=Decimal("500000.00"),
    )


def _customer(company, actor, *, email, phone):
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name="Муштарӣ",
        email=email,
        primary_phone=phone,
    )
    return services_customer.create_customer(company=company, contact=contact, actor=actor)


def _activate(api, company, customer, actor):
    _invitation, raw = services_customer.invite_customer(customer=customer, actor=actor)
    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 200, resp.content
    customer.refresh_from_db()
    return customer


def _portal_client(company, customer):
    from rest_framework.test import APIClient

    from apps.authentication import services as auth_services

    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(customer.user, company=company)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return client


def _plan(company, actor, *, total="100000.00", down="10000.00", number="12"):
    customer = _customer(
        company, actor, email=f"c{number}@example.com", phone=f"9924460061{number}"
    )
    link = services_property.link_property(
        company=company, customer=customer, unit=_unit(company, number=number), actor=actor
    )
    plan = services_installment.create_plan(
        company=company,
        customer=customer,
        property=link,
        total_amount=Decimal(total),
        down_payment=Decimal(down),
        actor=actor,
    )
    return customer, link, plan


def _activate_plan(plan, actor, *, count=7, first=dt.date(2026, 3, 10)):
    plan = services_installment.generate_schedule(
        plan=plan,
        count=count,
        first_due_date=first,
        expected_version=plan.row_version,
        actor=actor,
    )
    return services_installment.activate_plan(
        plan=plan, expected_version=plan.row_version, actor=actor
    )


# =============================================================================
# 1. Инварианти §33 — ҷамъи ДАҚИҚ
# =============================================================================
def test_financed_amount_is_derived_and_schedule_sums_exactly(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _customer_obj, _link, plan = _plan(company, owner, total="100000.00", down="10000.00")
    assert plan.financed_amount == Decimal("90000.00")

    # 90000 / 7 бе бақия тақсим намешавад — маҳз ҳамин ҳолати хатарнок.
    plan = _activate_plan(plan, owner, count=7)
    items = list(
        InstallmentScheduleItem.objects.for_company(company).filter(plan=plan).order_by("sequence")
    )
    assert len(items) == 7
    total = sum((item.amount for item in items), Decimal("0.00"))
    assert total == plan.financed_amount == Decimal("90000.00")
    # Сатри охирин фарқи яклухткуниро мегирад.
    assert items[0].amount == Decimal("12857.14")
    assert items[-1].amount == Decimal("12857.16")
    assert services_installment.schedule_total(plan) == Decimal("90000.00")


def test_unbalanced_manual_schedule_is_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _customer_obj, _link, plan = _plan(company, owner, total="100000.00", down="10000.00")
    rows = [
        {"due_date": dt.date(2026, 3, 10), "amount": Decimal("40000.00")},
        {"due_date": dt.date(2026, 4, 10), "amount": Decimal("40000.00")},
    ]
    with pytest.raises(err.InstallmentScheduleInvalid):
        services_installment.set_schedule(
            plan=plan, rows=rows, expected_version=plan.row_version, actor=owner
        )

    # Ҳамон ҷадвал бо ҷамъи ДУРУСТ қабул мешавад (§35 — ҷадвали дастӣ).
    rows[1]["amount"] = Decimal("50000.00")
    saved = services_installment.set_schedule(
        plan=plan, rows=rows, expected_version=plan.row_version, actor=owner
    )
    assert services_installment.schedule_total(saved) == Decimal("90000.00")
    assert saved.start_date == dt.date(2026, 3, 10)
    assert saved.end_date == dt.date(2026, 4, 10)


def test_down_payment_cannot_exceed_total(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    with pytest.raises(err.InstallmentScheduleInvalid):
        _plan(company, owner, total="1000.00", down="2000.00")


# =============================================================================
# 2. Детерминизми санаҳо (рӯзи охири моҳ)
# =============================================================================
def test_month_end_dates_do_not_drift():
    """31 январ -> 28 феврал -> 31 март: лангар намесурад."""
    assert services_installment.add_months(dt.date(2026, 1, 31), 1) == dt.date(2026, 2, 28)
    assert services_installment.add_months(dt.date(2026, 1, 31), 2) == dt.date(2026, 3, 31)
    assert services_installment.add_months(dt.date(2026, 1, 31), 3) == dt.date(2026, 4, 30)
    # Соли кабиса.
    assert services_installment.add_months(dt.date(2024, 1, 31), 1) == dt.date(2024, 2, 29)


def test_generated_rows_are_deterministic_and_quarterly_steps_by_three():
    first = services_installment.build_schedule_rows(
        financed_amount=Decimal("90000.00"),
        count=4,
        first_due_date=dt.date(2026, 1, 31),
        frequency="quarterly",
    )
    second = services_installment.build_schedule_rows(
        financed_amount=Decimal("90000.00"),
        count=4,
        first_due_date=dt.date(2026, 1, 31),
        frequency="quarterly",
    )
    assert first == second
    assert [row["due_date"] for row in first] == [
        dt.date(2026, 1, 31),
        dt.date(2026, 4, 30),
        dt.date(2026, 7, 31),
        dt.date(2026, 10, 31),
    ]
    assert sum((row["amount"] for row in first), Decimal("0.00")) == Decimal("90000.00")


def test_custom_frequency_has_no_generator():
    with pytest.raises(err.InstallmentScheduleInvalid):
        services_installment.build_schedule_rows(
            financed_amount=Decimal("100.00"),
            count=2,
            first_due_date=dt.date(2026, 1, 1),
            frequency="custom",
        )


# =============================================================================
# 3. Фаъолсозӣ ва қулфи таҳрир
# =============================================================================
def test_activation_requires_a_balanced_schedule(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _customer_obj, _link, plan = _plan(company, owner)
    # Ҳанӯз ҷадвал нест.
    with pytest.raises(err.InstallmentScheduleInvalid):
        services_installment.activate_plan(
            plan=plan, expected_version=plan.row_version, actor=owner
        )


def test_active_plan_is_not_editable_without_restructuring(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _customer_obj, _link, plan = _plan(company, owner)
    plan = _activate_plan(plan, owner)
    assert plan.status == InstallmentPlanStatus.ACTIVE

    with pytest.raises(err.CustomerPlanNotEditable) as exc:
        services_installment.ensure_plan_editable(plan)
    assert exc.value.details["reason"] == "plan_requires_restructuring"

    with pytest.raises(err.CustomerPlanNotEditable):
        services_installment.set_schedule(
            plan=plan,
            rows=[{"due_date": dt.date(2026, 5, 1), "amount": Decimal("90000.00")}],
            expected_version=plan.row_version,
            actor=owner,
        )


def test_adjust_can_move_a_due_date_but_not_the_amount_of_an_active_plan(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _customer_obj, _link, plan = _plan(company, owner)
    plan = _activate_plan(plan, owner)
    item = (
        InstallmentScheduleItem.objects.for_company(company)
        .filter(plan=plan)
        .order_by("sequence")
        .first()
    )

    moved = services_installment.adjust_schedule_item(
        item=item,
        kind="due_date_shift",
        reason="муштарӣ маош дертар мегирад",
        due_date=dt.date(2026, 3, 25),
        expected_version=item.row_version,
        actor=owner,
    )
    assert moved.due_date == dt.date(2026, 3, 25)
    assert services_installment.schedule_total(plan) == plan.financed_amount

    # Сабаб ҲАТМӢ.
    with pytest.raises(err.ValidationError):
        services_installment.adjust_schedule_item(
            item=moved,
            kind="due_date_shift",
            reason="   ",
            due_date=dt.date(2026, 4, 1),
            expected_version=moved.row_version,
            actor=owner,
        )
    # Маблағи нақшаи ФАЪОЛ танҳо аз реструктуризатсия мегузарад.
    with pytest.raises(err.CustomerPlanNotEditable):
        services_installment.adjust_schedule_item(
            item=moved,
            kind="amount_change",
            reason="тахфиф",
            amount=Decimal("1.00"),
            expected_version=moved.row_version,
            actor=owner,
        )


# =============================================================================
# 4. Реструктуризатсия
# =============================================================================
def test_restructuring_requires_a_reason_and_creates_v2(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _customer_obj, _link, plan = _plan(company, owner, total="100000.00", down="10000.00")
    plan = _activate_plan(plan, owner, count=3)
    assert services_installment.outstanding_total(plan) == Decimal("90000.00")

    new_rows = [
        {"due_date": dt.date(2026, 6, 10), "amount": Decimal("45000.00")},
        {"due_date": dt.date(2026, 7, 10), "amount": Decimal("45000.00")},
    ]
    with pytest.raises(err.ValidationError):
        services_installment.restructure_plan(
            plan=plan,
            reason="",
            new_items=new_rows,
            expected_version=plan.row_version,
            actor=owner,
        )

    fresh = services_installment.restructure_plan(
        plan=plan,
        reason="муштарӣ корашро гум кард",
        new_items=new_rows,
        effective_date=dt.date(2026, 6, 1),
        expected_version=plan.row_version,
        actor=owner,
    )
    plan.refresh_from_db()
    assert plan.status == InstallmentPlanStatus.RESTRUCTURED
    assert fresh.version == 2
    assert fresh.supersedes_id == plan.pk
    assert fresh.status == InstallmentPlanStatus.ACTIVE
    # v2 маҳз ҚАРЗИ БОҚИМОНДАро мебарад.
    assert fresh.financed_amount == Decimal("90000.00")
    assert fresh.total_amount == Decimal("90000.00")
    assert fresh.down_payment == Decimal("0.00")
    # Сатрҳои кушодаи v1 баста шуданд, то қарз ду бор ҳисоб нашавад.
    assert (
        InstallmentScheduleItem.objects.for_company(company)
        .filter(plan=plan)
        .exclude(status=InstallmentItemStatus.CANCELLED)
        .count()
        == 0
    )

    version_row = InstallmentPlanVersion.objects.for_company(company).get(plan=plan)
    assert version_row.applied is True
    assert version_row.effective_date == dt.date(2026, 6, 1)
    assert version_row.applied_at is not None
    assert version_row.snapshot["before"]["outstanding_amount"] == "90000.00"
    assert version_row.new_plan_id == fresh.pk


def test_restructuring_rejects_a_schedule_that_does_not_match_the_debt(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _customer_obj, _link, plan = _plan(company, owner)
    plan = _activate_plan(plan, owner, count=3)
    with pytest.raises(err.InstallmentScheduleInvalid):
        services_installment.restructure_plan(
            plan=plan,
            reason="кӯшиши кам кардани қарз",
            new_items=[{"due_date": dt.date(2026, 6, 10), "amount": Decimal("10.00")}],
            expected_version=plan.row_version,
            actor=owner,
        )


# =============================================================================
# 5. Сарҳади муштарӣ
# =============================================================================
def test_customer_sees_only_their_own_active_plan(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    link = services_property.link_property(
        company=company, customer=alice, unit=_unit(company, number="55"), actor=owner
    )
    plan = services_installment.create_plan(
        company=company,
        customer=alice,
        property=link,
        total_amount=Decimal("100000.00"),
        down_payment=Decimal("10000.00"),
        actor=owner,
    )
    client = _portal_client(company, alice)
    # Нақшаи ЛОИҲАВӢ барои муштарӣ вуҷуд НАДОРАД.
    assert client.get(PORTAL_INSTALLMENTS).json()["results"] == []
    assert client.get(f"{PORTAL_INSTALLMENTS}{plan.id}/").status_code == 404

    plan = _activate_plan(plan, owner, count=3)
    body = client.get(PORTAL_INSTALLMENTS).json()["results"]
    assert len(body) == 1
    row = body[0]
    assert row["id"] == str(plan.id)
    assert len(row["items"]) == 3
    # Ҷамъбастро СЕРВЕР медиҳад.
    assert row["summary"]["financed_amount"] == "90000.00"
    assert row["summary"]["outstanding_amount"] == "90000.00"
    assert row["summary"]["next_due_date"] is not None
    # Ва ҳеҷ майдони дохилӣ.
    assert not {"note", "customer", "created_by", "supersedes"} & set(row)

    # Нақшаи муштарии ДИГАР -> 404.
    _bob, _bob_link, bob_plan = _plan(company, owner, number="77")
    bob_plan = _activate_plan(bob_plan, owner, count=2)
    assert client.get(f"{PORTAL_INSTALLMENTS}{bob_plan.id}/").status_code == 404


def test_portal_installments_are_read_only(api, make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    client = _portal_client(company, alice)
    assert client.post(PORTAL_INSTALLMENTS, {}, format="json").status_code == 405


# =============================================================================
# 6. Мизи кории корманд
# =============================================================================
def test_staff_plan_flow_over_http(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    link = services_property.link_property(
        company=company, customer=customer, unit=_unit(company), actor=owner
    )
    client = auth_client(owner, company)

    created = client.post(
        STAFF_PLANS,
        {
            "customer": str(customer.id),
            "property": str(link.id),
            "total_amount": "100000.00",
            "down_payment": "10000.00",
        },
        format="json",
    )
    assert created.status_code == 201, created.content
    plan_id = created.json()["id"]
    assert created.json()["financed_amount"] == "90000.00"

    generated = client.post(
        f"{STAFF_PLANS}{plan_id}/generate-schedule/",
        {
            "count": 6,
            "first_due_date": "2026-03-31",
            "expected_version": created.json()["row_version"],
        },
        format="json",
    )
    assert generated.status_code == 200, generated.content

    activated = client.post(
        f"{STAFF_PLANS}{plan_id}/activate/",
        {"expected_version": generated.json()["row_version"]},
        format="json",
    )
    assert activated.status_code == 200, activated.content
    assert activated.json()["status"] == InstallmentPlanStatus.ACTIVE

    items = client.get(f"{STAFF_PLANS}{plan_id}/items/")
    assert items.status_code == 200
    assert items.json()["count"] == 6


def test_plan_endpoints_require_the_installments_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    link = services_property.link_property(
        company=company, customer=customer, unit=_unit(company), actor=owner
    )
    agent = make_user("agent@example.com")
    _staff(company, agent, role="sales_agent")
    payload = {
        "customer": str(customer.id),
        "property": str(link.id),
        "total_amount": "1000.00",
    }
    assert auth_client(agent, company).post(STAFF_PLANS, payload, format="json").status_code == 403
    assert auth_client(owner, company).post(STAFF_PLANS, payload, format="json").status_code == 201


# =============================================================================
# 7. Вазифаҳои даврӣ (§ Celery)
# =============================================================================
def test_mark_overdue_installments_is_idempotent(
    api, make_company, django_capture_on_commit_callbacks
):
    """Тамға идемпотентӣ аст ва огоҳиномаи ҳаррӯза такрор намешавад.

    *** ЧАРО ``django_capture_on_commit_callbacks`` ***

    То ``03e1fee`` вазифаи даврӣ сатри огоҳиномаро ДАСТӢ ва ФАВРАН менавишт
    (``apps.notifications.services.notify`` рост аз ``_notify``). Он commit
    вайро ба ``portal.notifications.notify_customer`` гузаронд, то ёдоварии
    қист ба почта ҳам равад — ва ``notify_customer`` сатрро ҚАСДАН дар
    ``transaction.on_commit`` менависад (ниг. docstring-и он: ``queue_delivery``
    ба ``notification.pk`` ниёз дорад ва worker метавонад task-ро пеш аз commit
    гирад). Дар тести ``django_db``-и оддӣ транзаксия ҳеҷ гоҳ commit намешавад,
    бинобар ин callback бе ин менеджер УМУМАН иҷро намешавад.

    Ҳадди санҷиш паст НАШУД: ҳамон «як сатр ва танҳо як сатр» талаб мешавад —
    танҳо акнун он ҷое санҷида мешавад, ки маҳсулот воқеан менависад. Ҳамон
    намуна дар ``test_portal_notifications_delivery.py`` аст.
    """
    from django.utils import timezone

    from apps.notifications.models import Notification
    from apps.portal.tasks_reminders import mark_overdue_installments

    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    link = services_property.link_property(
        company=company, customer=alice, unit=_unit(company, number="55"), actor=owner
    )
    plan = services_installment.create_plan(
        company=company,
        customer=alice,
        property=link,
        total_amount=Decimal("90000.00"),
        actor=owner,
    )
    today = timezone.localdate()
    plan = services_installment.generate_schedule(
        plan=plan,
        count=3,
        first_due_date=today + dt.timedelta(days=30),
        expected_version=plan.row_version,
        actor=owner,
    )
    plan = services_installment.activate_plan(
        plan=plan, expected_version=plan.row_version, actor=owner
    )
    assert not (
        InstallmentScheduleItem.objects.for_company(company)
        .filter(plan=plan, status=InstallmentItemStatus.OVERDUE)
        .exists()
    )

    # 40 рӯз баъдтар сатри якум мӯҳлаташро гузаронд.
    future = timezone.now() + dt.timedelta(days=40)
    with django_capture_on_commit_callbacks(execute=True):
        first = mark_overdue_installments(now=future.isoformat())
    assert first["processed"] == 1
    assert first["notified"] == 1
    assert (
        InstallmentScheduleItem.objects.for_company(company)
        .filter(plan=plan, status=InstallmentItemStatus.OVERDUE)
        .count()
        == 1
    )

    # Иҷрои ТАКРОРИИ ҳамон рӯз: сатр дигар номзад нест ва огоҳиномаи дуюм нест.
    with django_capture_on_commit_callbacks(execute=True):
        second = mark_overdue_installments(now=future.isoformat())
    assert second["processed"] == 0
    assert (
        Notification.objects.filter(
            company=company, recipient=alice.user, type="portal.installment.overdue"
        ).count()
        == 1
    )


def test_notify_installments_due_soon_uses_a_seven_day_window(
    api, make_company, django_capture_on_commit_callbacks
):
    """Тиреза 7 рӯз аст ва ҳамон рӯз огоҳиномаи дуюм намесозад.

    ``django_capture_on_commit_callbacks`` барои ҳамон сабабе, ки дар
    ``test_mark_overdue_installments_is_idempotent`` шарҳ дода шуд: пас аз
    ``03e1fee`` сатр аз ``transaction.on_commit`` меояд. Ин ҷо он ДУ КОР
    мекунад — ҳам сатрро намоён мекунад, ҳам дафтари идемпотентиро зинда
    мегардонад: даъвати такрорӣ маҳз ҳамон сатри навишташударо мебинад.
    """
    from django.utils import timezone

    from apps.notifications.models import Notification
    from apps.portal.tasks_reminders import notify_installments_due_soon

    company, owner, _ = make_company("Acme", slug="acme")
    alice = _activate(
        api, company, _customer(company, owner, email="a@example.com", phone="992446006161"), owner
    )
    link = services_property.link_property(
        company=company, customer=alice, unit=_unit(company, number="55"), actor=owner
    )
    plan = services_installment.create_plan(
        company=company,
        customer=alice,
        property=link,
        total_amount=Decimal("90000.00"),
        actor=owner,
    )
    today = timezone.localdate()
    plan = services_installment.generate_schedule(
        plan=plan,
        count=3,
        first_due_date=today + dt.timedelta(days=30),
        expected_version=plan.row_version,
        actor=owner,
    )
    services_installment.activate_plan(plan=plan, expected_version=plan.row_version, actor=owner)

    # Тирезаи ПЕШФАРЗ 7 рӯз аст — қисти 30-рӯза ба он намедарояд.
    with django_capture_on_commit_callbacks(execute=True):
        assert notify_installments_due_soon()["notified"] == 0

    # 【ЧАРО ``days``, НА ``now``】Дафтари идемпотентӣ тирезаи худро аз
    # ``moment`` мешуморад, вале ``Notification.created_at`` вақти ВОҚЕИИ
    # база аст. Ҷаҳиш ба оянда бо ``now=`` сатри навишташударо аз тиреза
    # берун мемонд ва тест дедупликатсияи ВОҚЕИРО санҷида наметавонист.
    # Васеъ кардани тиреза ҳамон роҳро бе сафари вақт месанҷад.
    with django_capture_on_commit_callbacks(execute=True):
        assert notify_installments_due_soon(days=35)["notified"] == 1
    # Такрори ҳамон рӯз огоҳиномаи дуюм намесозад.
    with django_capture_on_commit_callbacks(execute=True):
        assert notify_installments_due_soon(days=35)["notified"] == 0
    assert (
        Notification.objects.filter(
            company=company, recipient=alice.user, type="portal.installment.due_soon"
        ).count()
        == 1
    )
