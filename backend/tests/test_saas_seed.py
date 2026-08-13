"""Гейти ``seed_saas_demo`` — намоиши Phase 11 дар базаи ТОЗА кор кунад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

Сиди намоишӣ ягона ҷоест, ки тамоми занҷири Phase 11-ро пай дар пай даъват
мекунад: план → signup/provision → обуна → даъватнома → брендинг → банди
ҳудуд → гузариши ҳолат → ҳисобнома → пардохт → сурати истифода → онбординг →
нақши платформа → 2FA → боздоштан. Агар ягон дарвоза (валидатсияи signup,
матритсаи гузариши обуна, race-safe будани ``consume_slot``, инвариантҳои
ҳисобнома, шарти воқеии қадами онбординг, дарвозаи ``tenancy``) вайрон шавад,
маҳз ин ҷо аввал маълум мешавад — на дар браузери демонстратсия.

Кафолатҳои мушаххас:

1. иҷрои ДУЮМ чизи нав НАМЕСОЗАД («гузашт»);
2. ҳаҷми объектҳо ба §35/§36 мувофиқ аст (5 tenant, 3 ҳисоби платформа,
   профил, ҳисобнома, пардохт, сурат);
3. панҷ сенария ВОҚЕАН фарқ мекунанд — на бо тамға, балки бо ҳолати
   ҳисобшавандаи система;
4. B воқеан **3 рӯз** trial дорад;
5. C воқеан ба ҳад расидааст — ``can_consume`` ``False`` ва ``consume_slot``
   409 мепартояд;
6. D ``past_due`` бо ҳисобномаи мӯҳлатгузашта ва пардохти НОКОМ;
7. E боздошта аст ва корбари он аз API **403** мегирад (маълумот ҳамоно
   ҷои худ аст);
8. ҳисоби платформа ``PlatformMembership`` ва ``TOTPDevice``-и ТАСДИҚШУДА
   дорад — бе онҳо ``IsPlatformStaff`` ҳеҷ касро намегузаронад.
"""

from __future__ import annotations

from io import StringIO

import pytest
from django.core.management import call_command

from apps.accounts.models import User
from apps.authentication.models import TOTPDevice
from apps.common import exceptions as err
from apps.companies.models import Company
from apps.companies.models_onboarding import CompanyOnboarding
from apps.memberships.models import Invitation, Membership
from apps.platform_admin.constants import PlatformRole
from apps.platform_admin.models import CompanySuspension, PlatformMembership
from apps.projects.models import Project
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.limit_registry import Limit
from apps.subscriptions.management.commands.seed_saas_demo import (
    COMPANY_SPECS,
    DEMO_TOTP_SECRET,
    MARKER_SLUG,
    PLATFORM_ACCOUNTS,
    TRIAL_DAYS_LEFT,
)
from apps.subscriptions.models import Plan, Subscription, SubscriptionEvent
from apps.subscriptions.models_billing import (
    BillingInvoice,
    BillingPayment,
    BillingProfile,
    InvoiceStatus,
    PaymentStatus,
)
from apps.subscriptions.models_usage import UsageSnapshot

pytestmark = [pytest.mark.django_db]

#: Дар тест таърихи кӯтоҳ бас аст: ҳар рӯз як сурат + як навсозии counter
#: медиҳад ва 14 рӯзи намоишӣ suite-ро беҳуда суст мекард. Санҷиши МАЪНОӢ ин
#: аст, ки сурат умуман ҳаст ва график холӣ намемонад.
TEST_USAGE_DAYS = 2

SLUG_A = "saas-demo-a"
SLUG_B = "saas-demo-b"
SLUG_C = "saas-demo-c"
SLUG_D = "saas-demo-d"
SLUG_E = "saas-demo-e"

PLATFORM_EMAIL = "platform@demo.buildhub.local"


def _seed(**kwargs) -> str:
    out = StringIO()
    call_command(
        "seed_saas_demo",
        "--demo",
        "--usage-days",
        str(TEST_USAGE_DAYS),
        stdout=out,
        stderr=StringIO(),
        **kwargs,
    )
    return out.getvalue()


@pytest.fixture
def seeded():
    """Базаи тоза → сид. ``seed_plans`` қасдан даъват НАМЕШАВАД.

    Худи фармон бояд набудани каталогро бинад ва ``seed_plans``-ро даъват
    кунад (§35). Агар ин ҷо план пешакӣ сохта мешуд, ҳамон шоха ҳеҷ гоҳ
    санҷида намешуд.
    """
    _seed()
    return {spec.key: Company.objects.get(slug=spec.slug) for spec in COMPANY_SPECS}


def _counts() -> dict[str, int]:
    """Аксбардории шумораи сатрҳо — асоси санҷиши идемпотентӣ."""
    return {
        "companies": Company.all_objects.filter(slug__startswith="saas-demo-").count(),
        "users": User.objects.count(),
        "memberships": Membership.all_objects.count(),
        "invitations": Invitation.all_objects.count(),
        "subscriptions": Subscription.all_objects.count(),
        "events": SubscriptionEvent.all_objects.count(),
        "profiles": BillingProfile.all_objects.count(),
        "invoices": BillingInvoice.all_objects.count(),
        "payments": BillingPayment.all_objects.count(),
        "projects": Project.all_objects.count(),
        "snapshots": UsageSnapshot.all_objects.count(),
        "onboardings": CompanyOnboarding.all_objects.count(),
        "platform_memberships": PlatformMembership.objects.count(),
        "totp": TOTPDevice.objects.count(),
        "suspensions": CompanySuspension.objects.count(),
    }


def _subscription(company: Company) -> Subscription:
    return Subscription.objects.select_related("plan").get(company=company)


# =============================================================================
# 1. Идемпотентӣ ва дарвозаи `--demo`
# =============================================================================
def test_second_run_creates_nothing_new(seeded) -> None:
    before = _counts()
    output = _seed()

    assert "гузашт" in output, "иҷрои дуюм бояд ошкоро «гузашт» гӯяд"
    assert _counts() == before


def test_command_without_demo_flag_does_nothing() -> None:
    out = StringIO()
    call_command("seed_saas_demo", stdout=out, stderr=StringIO())

    assert "--demo" in out.getvalue()
    assert not Company.all_objects.filter(slug__startswith="saas-demo-").exists()


def test_marker_company_is_the_idempotency_key(seeded) -> None:
    assert MARKER_SLUG == SLUG_A
    assert Company.all_objects.filter(slug=MARKER_SLUG).exists()


def test_missing_plan_catalog_is_created_by_the_command(seeded) -> None:
    """Фармон вобастагии худро месозад — ниг. docstring-и fixture."""
    assert (
        Plan.objects.filter(
            code__in=["trial", "starter", "professional", "business", "enterprise"]
        ).count()
        == 5
    )


# =============================================================================
# 2. Ҳаҷми маълумот (§35/§36)
# =============================================================================
def test_seed_creates_the_expected_object_graph(seeded) -> None:
    counts = _counts()

    assert counts["companies"] == 5 == len(COMPANY_SPECS)
    assert counts["subscriptions"] == 5
    assert counts["profiles"] == 5, "ҳар ширкат бояд реквизити ҳисобнома дошта бошад"
    assert counts["onboardings"] == 5
    # Даъватнома ва узвият: 5 соҳиб + 6 ҳамкор.
    assert counts["invitations"] == 6
    assert counts["memberships"] == 11
    assert counts["platform_memberships"] == 3 == len(PLATFORM_ACCOUNTS)
    assert counts["totp"] == 3, "бе 2FA ҳеҷ ҳисоби платформа ба панел роҳ надорад"
    assert counts["suspensions"] == 1
    assert counts["snapshots"] == 5 * (TEST_USAGE_DAYS + 1)
    assert counts["projects"] == 9


def test_every_company_has_one_to_three_invoices(seeded) -> None:
    for company in seeded.values():
        invoices = BillingInvoice.objects.for_company(company)
        assert 1 <= invoices.count() <= 3, f"{company.slug}: 1–3 ҳисобнома (§35)"


def test_invoice_states_cover_the_filters(seeded) -> None:
    """Саҳифаи ҳисобномаҳо бояд ҳар филтри ҳолатро санҷиданӣ дошта бошад."""
    statuses = set(BillingInvoice.all_objects.values_list("status", flat=True))

    assert InvoiceStatus.PAID in statuses
    assert InvoiceStatus.OPEN in statuses
    assert InvoiceStatus.DRAFT in statuses
    assert InvoiceStatus.VOID in statuses
    assert InvoiceStatus.PAST_DUE in statuses


def test_paid_invoice_amount_comes_from_payments(seeded) -> None:
    """``amount_paid`` ҳеҷ гоҳ дастӣ нест — он аз ``Sum``-и пардохтҳо меояд."""
    paid = BillingInvoice.all_objects.filter(status=InvoiceStatus.PAID)
    assert paid.exists()
    for invoice in paid:
        succeeded = BillingPayment.objects.filter(invoice=invoice, status=PaymentStatus.SUCCEEDED)
        assert succeeded.exists()
        assert invoice.amount_paid == sum(p.amount for p in succeeded)
        assert invoice.amount_due <= 0


def test_invoice_numbers_are_globally_unique(seeded) -> None:
    numbers = list(BillingInvoice.all_objects.values_list("number", flat=True))
    assert len(numbers) == len(set(numbers))
    assert all(number.startswith("BINV-") for number in numbers)


def test_usage_snapshots_are_not_empty(seeded) -> None:
    """График бе нуқта маънои «намоиш кор намекунад»-ро дорад."""
    for company in seeded.values():
        rows = UsageSnapshot.objects.for_company(company).order_by("snapshot_date")
        assert rows.count() == TEST_USAGE_DAYS + 1
        for row in rows:
            assert row.metrics, "сурати бе метрика бефоида аст"
            assert row.metrics[Limit.API_REQUESTS_MONTH] > 0


# =============================================================================
# 3. Панҷ сенария ВОҚЕАН фарқ мекунанд
# =============================================================================
def test_five_scenarios_have_five_different_states(seeded) -> None:
    actual = {
        key: (_subscription(company).plan_code, _subscription(company).status, company.status)
        for key, company in seeded.items()
    }

    assert actual["a"] == ("professional", Subscription.Status.ACTIVE, Company.Status.ACTIVE)
    assert actual["b"] == ("trial", Subscription.Status.TRIAL, Company.Status.ACTIVE)
    assert actual["c"] == ("starter", Subscription.Status.ACTIVE, Company.Status.ACTIVE)
    assert actual["d"] == ("professional", Subscription.Status.PAST_DUE, Company.Status.ACTIVE)
    assert actual["e"] == ("starter", Subscription.Status.SUSPENDED, Company.Status.SUSPENDED)


def test_scenario_b_trial_really_has_three_days_left(seeded) -> None:
    subscription = _subscription(seeded["b"])

    assert subscription.is_trial
    assert subscription.is_active, "trial ҳанӯз дастрасии кориро медиҳад"
    assert subscription.trial_days_left == TRIAL_DAYS_LEFT == 3


def test_scenario_c_really_reached_the_project_limit(seeded) -> None:
    """Ҳадди C сунъӣ нест — он аз ҳисоби ВОҚЕИИ resolver меояд."""
    company = seeded["c"]
    limit = entitlements.get_limit(company, Limit.PROJECTS)
    usage = entitlements.get_usage(company, Limit.PROJECTS)

    assert limit is not None and limit > 0
    assert usage == limit, "истифода бояд маҳз ба ҳад расида бошад"
    assert entitlements.can_consume(company, Limit.PROJECTS) is False


def test_scenario_c_next_project_is_rejected_with_409(seeded) -> None:
    with pytest.raises(err.PlanLimitReached) as excinfo:
        entitlements.consume_slot(seeded["c"], Limit.PROJECTS)

    assert excinfo.value.http_status == 409
    details = excinfo.value.details
    assert details["resource"] == Limit.PROJECTS
    assert details["upgrade_required"] is True


def test_other_companies_still_have_room(seeded) -> None:
    """Дарвоза бояд ТАНҲО ба C расад — вагарна ҳад глобалӣ мешуд."""
    for key in ("a", "b", "d"):
        assert entitlements.can_consume(seeded[key], Limit.PROJECTS) is True


def test_scenario_d_has_an_overdue_invoice_and_a_failed_payment(seeded) -> None:
    company = seeded["d"]

    assert (
        BillingInvoice.objects.for_company(company).filter(status=InvoiceStatus.PAST_DUE).exists()
    )
    assert BillingPayment.objects.for_company(company).filter(status=PaymentStatus.FAILED).exists()


def test_scenario_e_is_suspended_with_a_recorded_reason(seeded) -> None:
    company = seeded["e"]
    row = CompanySuspension.objects.get(company=company)

    assert row.action == CompanySuspension.Action.SUSPENDED
    assert row.reason, "§18: боздоштан бе сабаб манъ аст"
    assert row.metadata["previous_status"] == Company.Status.ACTIVE


def test_suspension_deletes_no_data(seeded) -> None:
    """Боздоштан ТАНҲО ``status``-ро мегардонад (§18)."""
    company = seeded["e"]

    assert Membership.objects.for_company(company).count() == 2
    assert Project.objects.for_company(company).exists()
    assert BillingInvoice.objects.for_company(company).exists()
    assert UsageSnapshot.objects.for_company(company).exists()


# =============================================================================
# 4. Дарвозаи API — корбари ширкати боздошта
# =============================================================================
def test_user_of_suspended_company_gets_403_from_the_api(seeded, auth_client) -> None:
    company = seeded["e"]
    owner = User.objects.get(email="owner-e@demo.buildhub.local")
    client = auth_client(owner, company)

    response = client.get("/api/v1/subscriptions/current/")

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "company_inactive"


def test_user_of_active_company_still_reaches_the_api(seeded, auth_client) -> None:
    """Санҷиши муқобил: 403-и боло аз боздоштан аст, на аз носозии сид."""
    company = seeded["a"]
    owner = User.objects.get(email="owner-a@demo.buildhub.local")
    client = auth_client(owner, company)

    response = client.get("/api/v1/subscriptions/current/")

    assert response.status_code == 200
    assert response.json()["plan_code"] == "professional"


# =============================================================================
# 5. Онбординг
# =============================================================================
def test_onboarding_states_differ_between_companies(seeded) -> None:
    completed = CompanyOnboarding.objects.for_company(seeded["a"]).get()
    in_progress = CompanyOnboarding.objects.for_company(seeded["b"]).get()

    assert completed.status == CompanyOnboarding.Status.COMPLETED
    assert completed.completed_at is not None
    assert in_progress.status == CompanyOnboarding.Status.IN_PROGRESS
    assert in_progress.completed_steps, "қадами тасдиқшуда бояд бошад"
    assert not in_progress.is_completed


def test_completed_onboarding_rests_on_real_conditions(seeded) -> None:
    """§5: ``finish`` шартҳоро аз домен мехонад — сид онҳоро воқеан сохт."""
    from apps.companies.onboarding_steps import ONBOARDING_STEP_MAP, REQUIRED_STEP_CODES

    company = seeded["a"]
    for code in REQUIRED_STEP_CODES:
        assert ONBOARDING_STEP_MAP[code].completion_check(company), code


# =============================================================================
# 6. Ҳисобҳои платформа ва 2FA
# =============================================================================
def test_platform_accounts_have_live_memberships(seeded) -> None:
    roles = {}
    for email, role, _first, _last in PLATFORM_ACCOUNTS:
        user = User.objects.get(email=email)
        membership = PlatformMembership.objects.get(user=user)
        assert membership.is_live
        roles[role] = membership.role

    assert roles[PlatformRole.SUPER_ADMIN] == PlatformRole.SUPER_ADMIN
    assert roles[PlatformRole.SUPPORT] == PlatformRole.SUPPORT
    assert roles[PlatformRole.BILLING] == PlatformRole.BILLING


def test_platform_super_admin_has_a_confirmed_totp_device(seeded) -> None:
    """Бе ``confirmed`` дастгоҳ ``IsPlatformStaff`` 403 медиҳад — панел баста."""
    from apps.platform_admin.permissions_platform import has_confirmed_totp

    user = User.objects.get(email=PLATFORM_EMAIL)
    device = TOTPDevice.objects.get(user=user)

    assert device.confirmed is True
    assert device.confirmed_at is not None
    assert device.recovery_code_hashes, "confirm_totp кодҳои барқарорсозӣ месозад"
    assert has_confirmed_totp(user) is True


def test_printed_totp_code_actually_works(seeded) -> None:
    """Коди чопшуда бояд ВОҚЕАН вуруд диҳад — вагарна панел санҷиднашаванда аст."""
    import pyotp

    from apps.authentication import services as auth_services

    user = User.objects.get(email=PLATFORM_EMAIL)
    assert auth_services.verify_totp(user, pyotp.TOTP(DEMO_TOTP_SECRET).now()) is True


def test_platform_users_have_no_tenant_membership(seeded) -> None:
    """Ҳисоби платформа набояд ба ҳеҷ tenant баста бошад (ниг. `constants.py`)."""
    for email, _role, _first, _last in PLATFORM_ACCOUNTS:
        user = User.objects.get(email=email)
        assert not Membership.all_objects.filter(user=user).exists()


# =============================================================================
# 7. Ҳисобҳои намоишӣ
# =============================================================================
def test_demo_password_is_configurable() -> None:
    """Пароли намоишӣ бояд иваз шавад — вагарна муҳити муштарак хатарнок мешавад."""
    output = _seed(password="OtherDemo!2026")

    user = User.objects.get(email="owner-a@demo.buildhub.local")
    assert user.check_password("OtherDemo!2026")
    assert "OtherDemo!2026" in output, "вуруд бояд ҳисобҳоро эълон кунад"


def test_output_announces_accounts_and_the_security_warning() -> None:
    output = _seed()

    assert PLATFORM_EMAIL in output
    assert "Коди ҷории 2FA" in output
    assert "ИҶРО НАКУНЕД" in output, "огоҳии амниятӣ бояд дар вуруд бошад"


def test_seed_does_not_touch_the_foundation_demo_company() -> None:
    """Сид tenant-и ХУДРО месозад ва ба ширкати ``demo`` даст намерасонад."""
    call_command("seed_foundation", "--demo", stdout=StringIO(), stderr=StringIO())
    before = Membership.all_objects.filter(company__slug="demo").count()

    _seed()

    assert Membership.all_objects.filter(company__slug="demo").count() == before
    assert Company.objects.get(slug="demo").status == Company.Status.ACTIVE
