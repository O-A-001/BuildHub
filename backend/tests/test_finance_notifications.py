"""Phase 7.9 — рӯйдодҳо, огоҳиномаҳо ва корҳои даврии молия.

*** ТЕСТИ МАРКАЗӢ: НАЗОРАТИ МУСБАТ-И ``on_commit`` ***

``test_budget_submit_writes_nothing_until_the_commit`` ягона тестест, ки
исбот мекунад васлкунӣ ВОҚЕАН аз ``transaction.on_commit`` мегузарад: агар
касе рӯзе даъватро мустақим кунад, ҳамаи тестҳои дигар (ки бо
``django_capture_on_commit_callbacks(execute=True)`` кор мекунанд) боз ҳам
сабз мемонанд ва танҳо ҳамин тест сурх мешавад.

*** МАРЗИ НИМАШАБ (дарси Phase 5) ***

``test_overdue_invoices_use_the_local_day_not_utc`` иҷрои соати 20:30-и UTC-ро
тақлид мекунад: дар Осиё/Душанбе (+05) ин аллакай 01:30-и рӯзи ОЯНДА аст.
Агар вазифа ``timezone.now()``-и хом мегирифт, ҳисобномаи дирӯза «ҳанӯз
мӯҳлаташ нагузашта» менамуд.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.finance import (
    events,
    services_budget,
    services_change_order,
    services_contract,
    services_costcodes,
    services_invoice,
    services_payment,
)
from apps.finance import notifications as finance_notifications
from apps.finance import services_analytics as analytics
from apps.finance import tasks_maintenance as maintenance
from apps.finance.models_budget import BudgetLine, ProjectBudget
from apps.finance.models_change_order import ChangeOrder, ChangeOrderLine
from apps.finance.models_contract import ProjectContract
from apps.finance.models_cost import ProjectCostTransaction
from apps.finance.models_invoice import VendorInvoice, VendorInvoiceLine
from apps.memberships.models import Membership
from apps.notifications.consumers import NotificationConsumer
from apps.notifications.models import Notification
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

TODAY = dt.date(2026, 5, 15)
_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"N9{_SEQ['n']:05d}"


@pytest.fixture(autouse=True)
def _clean_cache():
    cache.clear()
    yield
    cache.clear()


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _member(company, user, role="accountant"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _actors(company, make_user):
    """Муаллиф (``accountant``) ва тасдиқкунанда (``director``).

    Ду корбари ҶУДО ҳатмист: ``ensure_decision_guards`` худ-тасдиқро манъ
    мекунад ва як корбар ҳуҷҷати худро тасдиқ карда наметавонад.
    """
    author = make_user()
    approver = make_user()
    return _member(company, author), _member(company, approver, role="director")


def _project(company, name="Осмон Резиденс") -> Project:
    return Project.objects.create(
        company=company, name=name, code=_tag(), status=Project.Status.ACTIVE
    )


def _cost_code(company):
    code = _tag()
    return services_costcodes.create_cost_code(company, code=code, name=f"Хароҷоти {code}")


def _draft_budget(company, project, author, *, amount="1000.00") -> ProjectBudget:
    budget = ProjectBudget.objects.create(
        company=company,
        project=project,
        number=f"BUD-{_tag()}",
        name="Буҷети асосӣ",
        status=ProjectBudget.Status.DRAFT,
        created_by=author.user,
        updated_by=author.user,
    )
    BudgetLine.objects.create(
        company=company,
        budget=budget,
        cost_code=_cost_code(company),
        amount=Decimal(amount),
        description="Корҳои бетонӣ",
        created_by=author.user,
    )
    return budget


def _approved_budget(company, project, author, approver, *, amount="1000.00") -> ProjectBudget:
    budget = _draft_budget(company, project, author, amount=amount)
    services_budget.submit(budget, membership=author)
    return services_budget.approve(budget, membership=approver)


def _draft_contract(company, project, author) -> ProjectContract:
    return ProjectContract.objects.create(
        company=company,
        project=project,
        counterparty_name="Пудратчии ҶДММ",
        contract_number=f"C-{_tag()}",
        number=f"CTR-{_tag()}",
        title="Корҳои бетонӣ",
        start_date=TODAY,
        original_value=Decimal("5000.00"),
        current_value=Decimal("5000.00"),
        status=ProjectContract.Status.DRAFT,
        created_by=author.user,
        updated_by=author.user,
    )


def _draft_invoice(company, project, author, *, total="1000.00") -> VendorInvoice:
    invoice = VendorInvoice.objects.create(
        company=company,
        project=project,
        counterparty_name="Таъминкунандаи ҶДММ",
        number=f"INV-{_tag()}",
        invoice_number=f"S-{_tag()}",
        invoice_date=TODAY,
        status=VendorInvoice.Status.DRAFT,
        created_by=author.user,
        updated_by=author.user,
    )
    VendorInvoiceLine.objects.create(
        company=company,
        invoice=invoice,
        cost_code=_cost_code(company),
        quantity=Decimal("1.000"),
        unit_rate=Decimal(total),
        amount=Decimal(total),
        description="Бетон М300",
        created_by=author.user,
    )
    return invoice


def _draft_change_order(company, project, author) -> ChangeOrder:
    change_order = ChangeOrder.objects.create(
        company=company,
        project=project,
        number=f"CO-{_tag()}",
        title="Иловаи ҳаҷм",
        change_type=ChangeOrder.ChangeType.SCOPE_CHANGE,
        reason="Талаби фармоишгар",
        status=ChangeOrder.Status.DRAFT,
        created_by=author.user,
        updated_by=author.user,
    )
    ChangeOrderLine.objects.create(
        company=company,
        change_order=change_order,
        cost_code=_cost_code(company),
        amount=Decimal("500.00"),
        description="Иловаи бетон",
        created_by=author.user,
    )
    return change_order


def _types(company=None) -> list[str]:
    rows = Notification.objects.all()
    if company is not None:
        rows = rows.filter(company=company)
    return list(rows.values_list("type", flat=True))


# =============================================================================
# 1. НАЗОРАТИ МУСБАТ — бе commit навбат холӣ мемонад
# =============================================================================
def test_budget_submit_writes_nothing_until_the_commit(make_company, make_user):
    """Бе иҷрои callback-ҳои ``on_commit`` ҳеҷ огоҳинома НЕСТ."""
    company, _owner, _m = make_company()
    author, _approver = _actors(company, make_user)
    budget = _draft_budget(company, _project(company), author)

    services_budget.submit(budget, membership=author)

    assert Notification.objects.count() == 0


def test_budget_submit_notifies_the_approvers_after_commit(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, owner, _m = make_company()
    author, approver = _actors(company, make_user)
    budget = _draft_budget(company, _project(company), author)

    with django_capture_on_commit_callbacks(execute=True):
        services_budget.submit(budget, membership=author)

    rows = Notification.objects.filter(type=events.BUDGET_APPROVAL_REQUIRED)
    # Гирандаҳо — дорандагони ``finance.approve_budget``: director + owner.
    recipients = set(rows.values_list("recipient_id", flat=True))
    assert approver.user_id in recipients
    assert owner.id in recipients
    # Муаллиф худаш огоҳинома намегирад.
    assert author.user_id not in recipients
    payload = rows.first().data
    assert payload["event"] == events.BUDGET_APPROVAL_REQUIRED
    assert payload["dedupe_key"].startswith(events.BUDGET_APPROVAL_REQUIRED)
    assert payload["current_total"] == "1000.00"
    assert rows.first().body == ""  # матни озод ҳеҷ гоҳ намеравад


def test_budget_approve_and_reject_notify_the_author(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, _owner, _m = make_company()
    author, approver = _actors(company, make_user)
    budget = _draft_budget(company, _project(company), author)
    services_budget.submit(budget, membership=author)

    with django_capture_on_commit_callbacks(execute=True):
        services_budget.approve(budget, membership=approver)
    approved = Notification.objects.filter(type=events.BUDGET_APPROVED)
    assert list(approved.values_list("recipient_id", flat=True)) == [author.user_id]

    other = _draft_budget(company, _project(company, name="Дуюм"), author)
    services_budget.submit(other, membership=author)
    with django_capture_on_commit_callbacks(execute=True):
        services_budget.reject(other, membership=approver, reason="Рақамҳо нодурустанд")
    rejected = Notification.objects.filter(type=events.BUDGET_REJECTED)
    assert list(rejected.values_list("recipient_id", flat=True)) == [author.user_id]
    # Сабаби рад матни озод аст ва ба payload НАМЕРАВАД.
    assert "reason" not in rejected.first().data


def test_contract_submit_and_approve_are_wired(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, _owner, _m = make_company()
    author, approver = _actors(company, make_user)
    contract = _draft_contract(company, _project(company), author)

    with django_capture_on_commit_callbacks(execute=True):
        services_contract.submit_contract(contract, membership=author)
    assert Notification.objects.filter(type=events.CONTRACT_APPROVAL_REQUIRED).exists()

    with django_capture_on_commit_callbacks(execute=True):
        services_contract.approve_contract(contract, membership=approver)
    approved = Notification.objects.filter(type=events.CONTRACT_APPROVED)
    assert list(approved.values_list("recipient_id", flat=True)) == [author.user_id]
    assert approved.first().data["current_value"] == "5000.00"


def test_invoice_submit_approve_reject_are_wired(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, _owner, _m = make_company()
    author, approver = _actors(company, make_user)
    project = _project(company)
    invoice = _draft_invoice(company, project, author)

    with django_capture_on_commit_callbacks(execute=True):
        services_invoice.submit_invoice(invoice, membership=author)
    assert Notification.objects.filter(type=events.INVOICE_APPROVAL_REQUIRED).exists()

    with django_capture_on_commit_callbacks(execute=True):
        services_invoice.approve_invoice(invoice, membership=approver)
    assert list(
        Notification.objects.filter(type=events.INVOICE_APPROVED).values_list(
            "recipient_id", flat=True
        )
    ) == [author.user_id]

    second = _draft_invoice(company, project, author)
    services_invoice.submit_invoice(second, membership=author)
    with django_capture_on_commit_callbacks(execute=True):
        services_invoice.reject_invoice(second, membership=approver, reason="Нархи нодуруст")
    assert Notification.objects.filter(type=events.INVOICE_REJECTED).exists()


def test_record_payment_is_wired(make_company, make_user, django_capture_on_commit_callbacks):
    company, _owner, _m = make_company()
    author, _approver = _actors(company, make_user)
    project = _project(company)

    with django_capture_on_commit_callbacks(execute=True):
        payment = services_payment.record_payment(
            company,
            actor=author.user,
            membership=author,
            project=project,
            counterparty_name="Таъминкунандаи ҶДММ",
            payment_date=TODAY,
            amount=Decimal("750.00"),
        )

    rows = Notification.objects.filter(type=events.PAYMENT_RECORDED)
    assert rows.exists()
    payload = rows.first().data
    assert payload["amount"] == "750.00"
    assert payload["payment_id"] == str(payment.pk)
    # Реквизити бонкӣ ҳеҷ гоҳ ба payload намеравад.
    assert "payment_reference" not in payload


def test_change_order_submit_and_approve_are_wired(
    make_company, make_user, django_capture_on_commit_callbacks
):
    company, _owner, _m = make_company()
    author, approver = _actors(company, make_user)
    project = _project(company)
    _approved_budget(company, project, author, approver, amount="10000.00")
    change_order = _draft_change_order(company, project, author)

    with django_capture_on_commit_callbacks(execute=True):
        services_change_order.submit(change_order, membership=author)
    assert Notification.objects.filter(type=events.CHANGE_ORDER_APPROVAL_REQUIRED).exists()

    with django_capture_on_commit_callbacks(execute=True):
        services_change_order.approve(change_order, membership=approver)
    approved = Notification.objects.filter(type=events.CHANGE_ORDER_APPROVED)
    assert list(approved.values_list("recipient_id", flat=True)) == [author.user_id]
    assert approved.first().data["cost_impact"] == "500.00"


def test_notifications_never_cross_the_tenant_border(
    make_company, make_user, django_capture_on_commit_callbacks
):
    """Тасдиқкунандаи ширкати дигар ҳеҷ гоҳ огоҳинома намегирад."""
    company, _owner, _m = make_company()
    other, other_owner, _m2 = make_company(name="Дигар ҶДММ", slug="digar")
    author, _approver = _actors(company, make_user)
    budget = _draft_budget(company, _project(company), author)

    with django_capture_on_commit_callbacks(execute=True):
        services_budget.submit(budget, membership=author)

    assert not Notification.objects.filter(recipient=other_owner).exists()
    assert not Notification.objects.filter(company=other).exists()


# =============================================================================
# 2. Ҳастаи огоҳинома ва филтри payload
# =============================================================================
def test_notify_finance_is_idempotent(make_company, make_user):
    company, owner, _m = make_company()
    budget = _draft_budget(company, _project(company), _member(company, make_user()))

    for _ in range(3):
        finance_notifications.notify_finance(
            company=company,
            event=events.BUDGET_APPROVED,
            entity_id=budget.pk,
            recipients=[owner],
            subject=budget.number,
            marker=budget.status,
            data=events.budget_payload(budget),
        )

    assert Notification.objects.filter(type=events.BUDGET_APPROVED).count() == 1


def test_notify_finance_rejects_an_unknown_event(make_company, make_user):
    company, owner, _m = make_company()

    with pytest.raises(ValueError):
        finance_notifications.notify_finance(
            company=company,
            event="finance.budget.exploded",
            entity_id=owner.pk,
            recipients=[owner],
        )


def test_payload_filter_drops_free_text_and_keeps_decimals_exact():
    """Рӯйхати САФЕД: ``notes`` намеравад, ``Decimal`` сатри дақиқ мешавад."""
    clean = events.scrub_payload(
        {
            "invoice_id": "abc",
            "total_amount": Decimal("1234.56"),
            "notes": "матни дохилии махфӣ",
            "reason": "сабаби рад",
            "payment_reference": "TJ0000111122223333",
        }
    )

    assert clean == {"invoice_id": "abc", "total_amount": "1234.56"}
    assert isinstance(clean["total_amount"], str)


def test_broadcast_never_raises_without_a_channel_layer():
    """Пахш best-effort аст — набудани Redis дархости кориро намешиканад."""
    events.broadcast_finance("no-such-company", events.BUDGET_APPROVED, {"number": "BUD-1"})


def test_consumer_has_the_handler_the_event_type_demands():
    """``finance.event`` -> методи ``finance_event``; вагарна dispatch мешиканад."""
    assert events.CONSUMER_HANDLER == "finance_event"
    assert hasattr(NotificationConsumer, events.CONSUMER_HANDLER)


# =============================================================================
# 3. Корҳои даврӣ
# =============================================================================
def _overdue_invoice(company, project, author, *, due: dt.date, total="1000.00", paid="0.00"):
    return VendorInvoice.objects.create(
        company=company,
        project=project,
        counterparty_name="Таъминкунандаи ҶДММ",
        number=f"INV-{_tag()}",
        invoice_number=f"S-{_tag()}",
        invoice_date=due - dt.timedelta(days=30),
        due_date=due,
        subtotal=Decimal(total),
        total_amount=Decimal(total),
        paid_amount=Decimal(paid),
        status=VendorInvoice.Status.APPROVED,
        created_by=author.user,
        updated_by=author.user,
    )


def test_overdue_invoice_task_is_idempotent_within_the_day(make_company, make_user):
    company, _owner, _m = make_company()
    author, _approver = _actors(company, make_user)
    project = _project(company)
    _overdue_invoice(company, project, author, due=dt.date(2026, 5, 1))
    moment = timezone.make_aware(dt.datetime(2026, 5, 15, 9, 0))

    first = maintenance.notify_overdue_invoices(now=moment)
    created = Notification.objects.filter(type=events.INVOICE_OVERDUE).count()
    assert first["processed"] == 1
    assert created > 0

    second = maintenance.notify_overdue_invoices(now=moment)
    assert second["processed"] == 0
    assert Notification.objects.filter(type=events.INVOICE_OVERDUE).count() == created


def test_overdue_invoice_task_skips_a_fully_paid_invoice(make_company, make_user):
    company, _owner, _m = make_company()
    author, _approver = _actors(company, make_user)
    _overdue_invoice(
        company, _project(company), author, due=dt.date(2026, 5, 1), total="500.00", paid="500.00"
    )

    result = maintenance.notify_overdue_invoices(
        now=timezone.make_aware(dt.datetime(2026, 5, 15, 9, 0))
    )

    assert result["scanned"] == 0
    assert not Notification.objects.filter(type=events.INVOICE_OVERDUE).exists()


def test_overdue_invoice_task_keeps_tenants_apart(make_company, make_user):
    company, _owner, _m = make_company()
    other, _owner2, _m2 = make_company(name="Дигар ҶДММ", slug="digar")
    author, _approver = _actors(company, make_user)
    other_author, _other_approver = _actors(other, make_user)
    _overdue_invoice(company, _project(company), author, due=dt.date(2026, 5, 1))
    _overdue_invoice(other, _project(other), other_author, due=dt.date(2026, 5, 1))

    maintenance.notify_overdue_invoices(now=timezone.make_aware(dt.datetime(2026, 5, 15, 9, 0)))

    for row in Notification.objects.filter(type=events.INVOICE_OVERDUE):
        # Гиранда бояд узви ҲАМОН ширкати огоҳинома бошад.
        assert Membership.objects.filter(
            company=row.company, user=row.recipient, status=Membership.Status.ACTIVE
        ).exists()


def test_overdue_invoices_use_the_local_day_not_utc(make_company, make_user):
    """20:30-и UTC дар Душанбе аллакай 01:30-и рӯзи ОЯНДА аст.

    Ҳисобномаи мӯҳлаташ 2026-05-15 дар рӯзи маҳаллии 2026-05-16 гузашта ҳисоб
    мешавад; агар вазифа санаи UTC-ро мегирифт, он ҳанӯз «имрӯза» менамуд ва
    ҳеҷ огоҳинома намерафт.
    """
    company, _owner, _m = make_company()
    author, _approver = _actors(company, make_user)
    _overdue_invoice(company, _project(company), author, due=dt.date(2026, 5, 15))
    midnight_edge = dt.datetime(2026, 5, 15, 20, 30, tzinfo=dt.UTC)
    assert timezone.localdate(midnight_edge) == dt.date(2026, 5, 16)

    result = maintenance.notify_overdue_invoices(now=midnight_edge.isoformat())

    assert result["processed"] == 1
    row = Notification.objects.filter(type=events.INVOICE_OVERDUE).first()
    assert row.data["dedup_key"].endswith("2026-05-16")
    assert row.data["days_overdue"] == 1


def test_budget_threshold_task_sends_both_alerts_once(make_company, make_user):
    """Ҳадди 90% ва пешбинии барзиёд ду рӯйдоди ҶУДОанд."""
    company, _owner, _m = make_company()
    author, approver = _actors(company, make_user)
    project = _project(company)
    budget = _approved_budget(company, project, author, approver, amount="10000.00")
    ProjectCostTransaction.objects.create(
        company=company,
        project=project,
        cost_code=_cost_code(company),
        source_type=ProjectCostTransaction.SourceType.MANUAL,
        basis=ProjectCostTransaction.Basis.ACTUAL,
        transaction_date=TODAY,
        amount=Decimal("12000.00"),
        status=ProjectCostTransaction.Status.POSTED,
        posted_at=timezone.now(),
    )
    moment = timezone.make_aware(dt.datetime(2026, 5, 15, 9, 0))

    maintenance.notify_budget_thresholds(now=moment)

    assert Notification.objects.filter(type=events.BUDGET_THRESHOLD_EXCEEDED).exists()
    assert Notification.objects.filter(type=events.FORECAST_OVERRUN).exists()
    keys = set(
        Notification.objects.filter(type=events.BUDGET_THRESHOLD_EXCEEDED).values_list(
            "data__dedup_key", flat=True
        )
    )
    assert keys == {f"{events.BUDGET_THRESHOLD_EXCEEDED}:{budget.pk}:2026-05-15"}

    before = Notification.objects.count()
    maintenance.notify_budget_thresholds(now=moment)
    assert Notification.objects.count() == before


def test_budget_threshold_task_leaves_a_healthy_project_alone(make_company, make_user):
    company, _owner, _m = make_company()
    author, approver = _actors(company, make_user)
    project = _project(company)
    _approved_budget(company, project, author, approver, amount="10000.00")
    ProjectCostTransaction.objects.create(
        company=company,
        project=project,
        cost_code=_cost_code(company),
        source_type=ProjectCostTransaction.SourceType.MANUAL,
        basis=ProjectCostTransaction.Basis.ACTUAL,
        transaction_date=TODAY,
        amount=Decimal("1000.00"),
        status=ProjectCostTransaction.Status.POSTED,
        posted_at=timezone.now(),
    )

    maintenance.notify_budget_thresholds(now=timezone.make_aware(dt.datetime(2026, 5, 15, 9, 0)))

    assert not Notification.objects.filter(type=events.BUDGET_THRESHOLD_EXCEEDED).exists()
    assert not Notification.objects.filter(type=events.FORECAST_OVERRUN).exists()


def test_refresh_finance_analytics_warms_the_cache_per_tenant(make_company, make_user):
    company, _owner, _m = make_company()
    other, _owner2, _m2 = make_company(name="Дигар ҶДММ", slug="digar")
    author, approver = _actors(company, make_user)
    project = _project(company)
    _approved_budget(company, project, author, approver, amount="4000.00")
    moment = timezone.make_aware(dt.datetime(2026, 5, 15, 9, 0))
    key = analytics.portfolio_cache_key(analytics.build_query(company.pk, now=moment))
    other_key = analytics.portfolio_cache_key(analytics.build_query(other.pk, now=moment))
    assert cache.get(key) is None

    first = maintenance.refresh_finance_analytics(now=moment)

    assert first["refreshed"] == 1
    assert cache.get(key) is not None
    # Ширкати бе лоиҳа ба scope намеафтад ва калиди он холӣ мемонад.
    assert cache.get(other_key) is None

    # Идемпотентӣ: иҷрои дуюм ҳамон қиматро аз нав менависад.
    second = maintenance.refresh_finance_analytics(now=moment)
    assert second["refreshed"] == 1
    assert cache.get(key)["projects"][0]["current_budget"] == "4000.00"


def test_maintenance_tasks_are_registered_under_the_finance_namespace():
    """Ном ``apps.finance.tasks.X`` — вагарна worker онҳоро бо KeyError рад мекунад."""
    assert maintenance.notify_overdue_invoices.name == "apps.finance.tasks.notify_overdue_invoices"
    assert (
        maintenance.notify_budget_thresholds.name == "apps.finance.tasks.notify_budget_thresholds"
    )
    assert (
        maintenance.refresh_finance_analytics.name == "apps.finance.tasks.refresh_finance_analytics"
    )
    for task in (
        maintenance.notify_overdue_invoices,
        maintenance.notify_budget_thresholds,
        maintenance.refresh_finance_analytics,
    ):
        assert task.queue == "maintenance"
