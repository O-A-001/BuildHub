"""Phase 11 W0 — ҳудудҳо, ҳисоби истифода ва race-safe будани банди ҷой.

Ду инвариант дар маркази ин файл:

1. **Ҳар resolver ТАНҲО ширкати худро мешуморад.** Резолвери «саҳван
   глобалӣ» дар SaaS бадтарин навъи бог аст: ширкати хурд ҳадди худро аз
   ҳисоби ҳамсоя пур мекунад ва ҳисоби мо дурӯғ мешавад.
2. **``consume_slot`` дар ҳамзамонӣ ҳадро НАМЕГУЗАРОНАД** (§8, §32).
"""

from __future__ import annotations

import threading
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.db import connection, connections

from apps.common import exceptions as err
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions import services_usage
from apps.subscriptions.models import Plan, Subscription
from apps.subscriptions.models_usage import CompanyUsage, UsageSnapshot


@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


def _attach_plan(company, code: str) -> Subscription:
    plan = Plan.objects.get(code=code)
    subscription = Subscription.objects.get(company=company)
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = Subscription.Status.ACTIVE
    subscription.save()
    return subscription


def _set_limit(company, key: str, value: int | None) -> Subscription:
    """Ҳадро дар сатҳи ОБУНА мегузорад (override) — планро даст намерасонад."""
    subscription = Subscription.objects.get(company=company)
    limits = dict(subscription.limits or {})
    limits[key] = value
    subscription.limits = limits
    subscription.save()
    return subscription


def _make_file(company, *, size: int, status=None, key: str | None = None):
    from apps.files.models import FileObject

    return FileObject.objects.create(
        company=company,
        original_filename="doc.pdf",
        object_key=key or f"k-{company.pk}-{size}-{FileObject.objects.count()}",
        bucket="test",
        content_type="application/pdf",
        size=size,
        status=status or FileObject.Status.READY,
    )


def _make_project(company, code: str):
    from apps.projects.models import Project

    return Project.objects.create(company=company, name="Лоиҳа", code=code)


def _make_unit(company, project, number: str):
    from apps.properties.models import Building, Floor, Unit

    building = Building.objects.create(
        company=company, project=project, name="A", code=f"B{number}", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=1, label="1")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=number,
        status=Unit.Status.AVAILABLE,
        rooms=2,
        floor_number=1,
        total_area=Decimal("50.00"),
        living_area=Decimal("35.00"),
        currency="TJS",
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


# =============================================================================
# 1. ``get_limit`` — ``None`` ≠ ``0``
# =============================================================================
@pytest.mark.django_db
def test_get_limit_reads_plan_then_override(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "starter")
    assert entitlements.get_limit(company, "users") == 10

    _set_limit(company, "users", 25)
    assert entitlements.get_limit(company, "users") == 25


@pytest.mark.django_db
def test_none_limit_means_unlimited_and_zero_means_forbidden(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "starter")

    # `starter` домени худӣ надорад — ин ``0`` аст, на «бе ҳад».
    assert entitlements.get_limit(company, "custom_domains") == 0
    assert entitlements.can_consume(company, "custom_domains") is False

    _set_limit(company, "custom_domains", None)
    assert entitlements.get_limit(company, "custom_domains") is None
    assert entitlements.can_consume(company, "custom_domains", amount=999) is True


@pytest.mark.django_db
def test_get_limit_rejects_unknown_metric(seeded_plans, make_company):
    company, _owner, _m = make_company()
    with pytest.raises(err.UsageMetricUnknown):
        entitlements.get_limit(company, "bogus_metric")
    with pytest.raises(err.UsageMetricUnknown):
        entitlements.get_usage(company, "bogus_metric")


# =============================================================================
# 2. ``get_usage`` барои ҳар шаш метрика
# =============================================================================
@pytest.mark.django_db
def test_usage_users_counts_only_active_staff(seeded_plans, make_company, make_user):
    """Муштарии портал ва узви боздошта ба ҳисоби КОРБАР намеафтанд."""
    from apps.memberships.models import Membership, MemberType

    company, _owner, _m = make_company()
    assert entitlements.get_usage(company, "users") == 1  # соҳиб

    Membership.objects.create(company=company, user=make_user(), status=Membership.Status.ACTIVE)
    assert entitlements.get_usage(company, "users") == 2

    # Муштарӣ — ҳамон ҷадвал, вале ҳисоб намешавад (доми Phase 9).
    Membership.objects.create(
        company=company,
        user=make_user(),
        status=Membership.Status.ACTIVE,
        member_type=MemberType.CUSTOMER,
    )
    # Узви боздошта низ не.
    Membership.objects.create(company=company, user=make_user(), status=Membership.Status.SUSPENDED)
    assert entitlements.get_usage(company, "users") == 2


@pytest.mark.django_db
def test_usage_projects_excludes_archived(seeded_plans, make_company):
    from apps.projects.models import Project

    company, _owner, _m = make_company()
    assert entitlements.get_usage(company, "projects") == 0

    first = _make_project(company, "P1")
    _make_project(company, "P2")
    assert entitlements.get_usage(company, "projects") == 2

    first.status = Project.Status.ARCHIVED
    first.save()
    assert entitlements.get_usage(company, "projects") == 1


@pytest.mark.django_db
def test_usage_units_excludes_archived(seeded_plans, make_company):
    from apps.properties.models import Unit

    company, _owner, _m = make_company()
    project = _make_project(company, "P1")
    unit = _make_unit(company, project, "101")
    _make_unit(company, project, "102")
    assert entitlements.get_usage(company, "units") == 2

    unit.status = Unit.Status.ARCHIVED
    unit.save()
    assert entitlements.get_usage(company, "units") == 1


@pytest.mark.django_db
def test_usage_storage_sums_file_sizes(seeded_plans, make_company):
    from apps.files.models import FileObject

    company, _owner, _m = make_company()
    assert entitlements.get_usage(company, "storage_bytes") == 0

    _make_file(company, size=1_000)
    _make_file(company, size=2_500, status=FileObject.Status.UPLOADED)
    assert entitlements.get_usage(company, "storage_bytes") == 3_500

    # `pending` ҳанӯз ягон байт нанавиштааст — ҳисоб намешавад.
    _make_file(company, size=9_999, status=FileObject.Status.PENDING)
    _make_file(company, size=8_888, status=FileObject.Status.DELETED)
    assert entitlements.get_usage(company, "storage_bytes") == 3_500


@pytest.mark.django_db
def test_usage_storage_is_tenant_isolated(seeded_plans, make_company):
    """Файли ширкати дигар ҲЕҶ ГОҲ ба ҳисоби мо намеафтад."""
    company_a, _o, _m = make_company("Alpha", slug="alpha")
    company_b, _o2, _m2 = make_company("Beta", slug="beta")

    _make_file(company_a, size=1_000, key="a-1")
    _make_file(company_b, size=5_000_000, key="b-1")

    assert entitlements.get_usage(company_a, "storage_bytes") == 1_000
    assert entitlements.get_usage(company_b, "storage_bytes") == 5_000_000


@pytest.mark.django_db
def test_usage_custom_domains_counts_only_custom(seeded_plans, make_company):
    from apps.public_site.models import CompanyDomain

    company, _owner, _m = make_company()
    assert entitlements.get_usage(company, "custom_domains") == 0

    CompanyDomain.objects.create(
        company=company, domain="example.tj", domain_type=CompanyDomain.DomainType.CUSTOM
    )
    # Subdomain-и платформа ҳудуди «домени худӣ»-ро масраф намекунад.
    CompanyDomain.objects.create(
        company=company, domain="acme.buildhub.tj", domain_type=CompanyDomain.DomainType.SUBDOMAIN
    )
    CompanyDomain.objects.create(
        company=company,
        domain="off.example.tj",
        domain_type=CompanyDomain.DomainType.CUSTOM,
        status=CompanyDomain.Status.DISABLED,
    )
    assert entitlements.get_usage(company, "custom_domains") == 1


@pytest.mark.django_db
def test_usage_api_requests_reads_the_counter(seeded_plans, make_company):
    """Ягона метрикаи counter-ӣ — ҳақиқати он дар ``CompanyUsage`` аст."""
    company, _owner, _m = make_company()
    assert entitlements.get_usage(company, "api_requests_month") == 0

    CompanyUsage.objects.create(company=company, metric="api_requests_month", value=42)
    assert entitlements.get_usage(company, "api_requests_month") == 42


@pytest.mark.django_db
def test_can_consume_for_every_metric(seeded_plans, make_company):
    """Ҳар шаш метрика бо ҳамон API кор мекунад — ҳеҷ истиснои махсус нест."""
    from apps.subscriptions.limit_registry import LIMIT_CODES

    company, _owner, _m = make_company()
    _attach_plan(company, "professional")
    for key in LIMIT_CODES:
        limit = entitlements.get_limit(company, key)
        usage = entitlements.get_usage(company, key)
        expected = True if limit is None else usage + 1 <= limit
        assert entitlements.can_consume(company, key) is expected, key


# =============================================================================
# 3. ``require_capacity`` → 409
# =============================================================================
@pytest.mark.django_db
def test_require_capacity_raises_409_with_contract_details(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "projects", 1)
    _make_project(company, "P1")

    with pytest.raises(err.PlanLimitReached) as exc:
        entitlements.require_capacity(company, "projects")

    error = exc.value
    assert error.code == "plan_limit_reached"
    assert error.http_status == 409
    assert error.details == {
        "resource": "projects",
        "current": 1,
        "limit": 1,
        "upgrade_required": True,
    }


@pytest.mark.django_db
def test_require_capacity_is_silent_when_unlimited(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "enterprise")
    entitlements.require_capacity(company, "projects", amount=10_000)


@pytest.mark.django_db
def test_require_capacity_respects_amount(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "projects", 3)
    _make_project(company, "P1")

    entitlements.require_capacity(company, "projects", amount=2)  # 1 + 2 = 3 → мумкин
    with pytest.raises(err.PlanLimitReached):
        entitlements.require_capacity(company, "projects", amount=3)


# =============================================================================
# 4. ``consume_slot`` — race-safe (§8, §32)
# =============================================================================
@pytest.mark.django_db
def test_consume_slot_returns_new_usage(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "projects", 2)

    assert entitlements.consume_slot(company, "projects") == 1
    # Counter-и намоиш нав мешавад, вале ҳақиқат ҳамоно resolver аст.
    row = CompanyUsage.objects.get(company=company, metric="projects")
    assert row.value == 1
    assert row.computed_at is not None


@pytest.mark.django_db
def test_consume_slot_without_subscription_is_fail_closed(make_company):
    company, _owner, _m = make_company()
    Subscription.objects.filter(company=company).delete()
    with pytest.raises(err.PlanLimitReached):
        entitlements.consume_slot(company, "projects")


@pytest.mark.django_db(transaction=True)
def test_consume_slot_never_exceeds_the_limit_under_concurrency(make_company):
    """§8/§32: ду (ва бештар) даъвати ҲАМЗАМОН ҳадро нагузаранд.

    Дар PostgreSQL thread-ҳои ҳақиқӣ мераванд ва ``select_for_update`` онҳоро
    навбат мекунонад. Дар SQLite ``select_for_update`` no-op аст ва файли
    база якто — thread-ҳо танҳо «database is locked» медоданд, бинобар ин
    ҳамон ҳаҷми кор ПАЙ ДАР ПАЙ иҷро мешавад. Тест дар ҳарду муҳит маънидор
    аст ва ҳеҷ гоҳ skip намешавад (намунаи
    ``test_worker_number_concurrent_creations_are_unique``).
    """
    call_command("seed_plans")
    company, _owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "projects", 3)

    granted: list[int] = []
    rejected: list[Exception] = []
    unexpected: list[Exception] = []
    guard = threading.Lock()
    counter = {"n": 0}

    def attempt() -> None:
        try:
            with guard:
                counter["n"] += 1
                sequence = counter["n"]
            value = entitlements.consume_slot(company, "projects")
            # Ҷой воқеан гирифта мешавад — вагарна resolver ҳамеша 0 медид ва
            # тест ҳеҷ чизро исбот намекард.
            _make_project(company, f"RACE{sequence}")
            with guard:
                granted.append(value)
        except err.PlanLimitReached as exc:
            with guard:
                rejected.append(exc)
        except Exception as exc:  # pragma: no cover — танҳо ҳангоми шикаст
            with guard:
                unexpected.append(exc)
        finally:
            connections.close_all()

    attempts = 6
    if connection.vendor == "postgresql":
        threads = [threading.Thread(target=attempt) for _ in range(attempts)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
    else:
        for _ in range(attempts):
            attempt()

    assert unexpected == [], unexpected
    # ИНВАРИАНТИ АСОСӢ: аз ҳад зиёд ҳеҷ гоҳ дода намешавад.
    assert len(granted) <= 3, granted
    assert len(granted) + len(rejected) == attempts
    assert entitlements.get_usage(company, "projects") <= 3


@pytest.mark.django_db(transaction=True)
def test_consume_slot_rolls_back_when_limit_is_hit(make_company):
    """Ҳангоми 409 ҳеҷ counter ва ҳеҷ сатр боқӣ намемонад."""
    call_command("seed_plans")
    company, _owner, _m = make_company()
    _attach_plan(company, "starter")
    _set_limit(company, "projects", 1)
    _make_project(company, "P1")

    with pytest.raises(err.PlanLimitReached):
        entitlements.consume_slot(company, "projects")

    assert not CompanyUsage.objects.filter(company=company, metric="projects").exists()
    assert entitlements.get_usage(company, "projects") == 1


# =============================================================================
# 5. Ҳисоб ва суратгирии истифода
# =============================================================================
@pytest.mark.django_db
def test_recompute_usage_writes_counters(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _make_project(company, "P1")
    _make_file(company, size=777)

    result = services_usage.recompute_usage(company)
    from apps.subscriptions.limit_registry import LIMIT_CODES

    assert set(result) == set(LIMIT_CODES)
    assert result["projects"] == 1
    assert result["storage_bytes"] == 777
    assert result["users"] == 1

    stored = dict(CompanyUsage.objects.filter(company=company).values_list("metric", "value"))
    assert stored["projects"] == 1
    assert stored["storage_bytes"] == 777
    # Метрикаи counter-ӣ бо recompute НАВИШТА НАМЕШАВАД (ниг. services_usage).
    assert "api_requests_month" not in stored


@pytest.mark.django_db
def test_recompute_usage_is_idempotent_and_selective(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _make_project(company, "P1")

    services_usage.recompute_usage(company)
    services_usage.recompute_usage(company)
    assert CompanyUsage.objects.filter(company=company, metric="projects").count() == 1

    result = services_usage.recompute_usage(company, metrics=["projects"])
    assert set(result) == {"projects"}

    with pytest.raises(err.UsageMetricUnknown):
        services_usage.recompute_usage(company, metrics=["nope"])


@pytest.mark.django_db
def test_capture_usage_snapshot_is_one_row_per_day(seeded_plans, make_company):
    company, _owner, _m = make_company()
    _make_project(company, "P1")

    first = services_usage.capture_usage_snapshot(company)
    assert first.metrics["projects"] == 1

    _make_project(company, "P2")
    second = services_usage.capture_usage_snapshot(company)
    assert second.pk == first.pk  # ҳамон рӯз → ҳамон сатр
    assert second.metrics["projects"] == 2
    assert UsageSnapshot.objects.filter(company=company).count() == 1


@pytest.mark.django_db
def test_usage_snapshot_is_tenant_isolated(seeded_plans, make_company):
    company_a, _o, _m = make_company("Alpha", slug="alpha")
    company_b, _o2, _m2 = make_company("Beta", slug="beta")
    _make_project(company_a, "A1")

    services_usage.capture_usage_snapshot(company_a)
    services_usage.capture_usage_snapshot(company_b)

    assert UsageSnapshot.objects.get(company=company_a).metrics["projects"] == 1
    assert UsageSnapshot.objects.get(company=company_b).metrics["projects"] == 0


# =============================================================================
# 6. Журнали append-only
# =============================================================================
@pytest.mark.django_db
def test_subscription_event_is_append_only(seeded_plans, make_company):
    from django.core.exceptions import ValidationError as DjangoValidationError

    from apps.subscriptions.models import SubscriptionEvent

    company, _owner, _m = make_company()
    subscription = Subscription.objects.get(company=company)
    event = SubscriptionEvent.objects.create(
        company=company,
        subscription=subscription,
        event_type=SubscriptionEvent.EventType.TRIAL_STARTED,
        to_status=Subscription.Status.TRIAL,
        to_plan_code="trial",
    )
    event.reason = "тағйири баъдӣ"
    with pytest.raises(DjangoValidationError):
        event.save()
