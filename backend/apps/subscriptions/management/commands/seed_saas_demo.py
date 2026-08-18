"""Сиди ДЕТЕРМИНИСТӢ ва ИДЕМПОТЕНТИИ платформаи SaaS (Phase 11, §35–§36).

Истифода::

    set PYTHONIOENCODING=utf-8
    python manage.py seed_saas_demo --demo
    python manage.py seed_saas_demo --demo --password 'Digar!2026'

*** КОНСОЛИ WINDOWS ***

Тамоми баромади фармон тоҷикист (кириллӣ). Дар ``cmd.exe``/PowerShell саҳифаи
рамзии пешфарз ``cp866``/``cp1251`` аст ва чоп бо ``UnicodeEncodeError``
меафтад — ПЕШ аз иҷро ``PYTHONIOENCODING=utf-8`` гузоред::

    $env:PYTHONIOENCODING = "utf-8"      # PowerShell
    set PYTHONIOENCODING=utf-8           # cmd.exe

*** ВОБАСТАГӢ ***

Фармон ба каталоги план ниёз дорад. Агар ҳар панҷ плани ``seed_plans`` мавҷуд
набошанд, худи фармон онро даъват мекунад — ``seed_plans`` идемпотентӣ аст ва
такрори он ба каталог зарар намерасонад. ``seed_foundation`` ШАРТ НЕСТ: ин
фармон tenant-и худро месозад ва ба ширкати ``demo`` даст намерасонад.

*** ПАНҶ СЕНАРИЯИ §36 ***

Ҳар ширкат ЯК саволи маҳсулотро ҷавоб медиҳад ва бе ин фарқ панели платформа,
дарвозаи ҳудуд ва ҳисоботи биллинг носанҷида мемонанд::

    saas-demo-a  professional  active      истифодаи муқаррарӣ + ҳисобномаи пардохтшуда
    saas-demo-b  trial         trial       ТАНҲО 3 РӮЗ мондааст (баннери огоҳӣ)
    saas-demo-c  starter       active      ҳудуди ЛОИҲА ПУР (3/3) — сохтани нав 409
    saas-demo-d  professional  past_due    ҳисобномаи мӯҳлатгузашта + пардохти ноком
    saas-demo-e  starter       suspended   боздошта аз панели платформа бо сабаб

*** ЧАРО ҲАМА ЧИЗ ТАВАССУТИ СЕРВИСҲО ***

Ҳеҷ ``objects.create``-и хом барои амали ДОМЕН нест:

* сохтани tenant — ``companies.services_signup.signup`` (роҳи ВОҚЕИИ корбар:
  валидатсия → корбар → ``provision_company`` → мувофиқсозии обуна →
  онбординг → рамзи тасдиқи email → токен) ё, барои плани
  ғайриоммавии ``trial``, ``provision_company`` + ``services_subscription.start_trial``;
* гардиши ҳолати обуна — ТАНҲО ``services_subscription`` (``activate``,
  ``mark_past_due``, ``suspend``) бо матритсаи гузариши он;
* ҳисобнома ва пардохт — ТАНҲО ``services_billing`` (рақами глобалӣ,
  ``amount_paid`` аз ``Sum``, ҳолати ``paid`` худ ба худ);
* даъвати ҳамкор — ``memberships.services.create_invitation`` +
  ``accept_invitation`` (даъватномаи ВОҚЕӢ бо токен, на Membership-и дастӣ);
* банд кардани ҷои ҳудуд — ``services_entitlements.consume_slot`` (ҳамон
  роҳи race-safe, ки ҳар навиштани воқеӣ бояд гузарад);
* истифода ва таърих — ``services_usage.capture_usage_snapshot``;
* боздоштани ширкат — ``platform_admin.services_platform.suspend_company``;
* нақши платформа — ``platform_admin.services_platform.grant_membership``;
* онбординг — ``companies.services_onboarding.complete_step``/``finish``
  (қадам БЕ шарти воқеӣ баста намешавад — §5).

Истиснои ОШКОР ду ҷост ва ҳарду ҳамон роҳи расмии барномаанд:

* ``Project`` — дар система сервиси сохтани лоиҳа вуҷуд надорад; view-и
  расмӣ низ ``serializer.save()`` мекунад. Вале ҷои ҳудуд ҳатман тавассути
  ``consume_slot`` банд мешавад, то ширкати C ВОҚЕАН ба ҳад расад;
* ``TOTPDevice`` — сирри МАЪЛУМ ҳатмист (ниг. блоки 2FA поён); тасдиқи
  дастгоҳ бошад аз ``auth_services.confirm_totp``-и ВОҚЕӢ мегузарад.

*** 2FA-И ПАНЕЛИ ПЛАТФОРМА — ОГОҲИИ АМНИЯТӢ ***

``IsPlatformStaff`` дастгоҳи TOTP-и ТАСДИҚШУДАро талаб мекунад — бе он
ҳеҷ кас ба ``/api/v1/platform/**`` роҳ надорад. Барои он ки QA воқеан вориди
консоли платформа шавад, ин ҷо сирри TOTP СОБИТ ва дар код КУШОД аст
(``DEMO_TOTP_SECRET``), ва коди ҷории он дар вуруди фармон ЧОП мешавад.

**Ин ТАНҲО барои муҳити маҳаллии dev/QA аст.** Дар ҳар муҳити муштарак ё
истеҳсолӣ ин фармон набояд иҷро шавад: сирри маълум маънои онро дорад, ки
ҳар кас, ки ин файлро мехонад, коди 2FA-и ҳисоби super admin-ро сохта
метавонад. Худи ҳамин огоҳӣ дар вуруди фармон низ такрор мешавад.

*** ИДЕМПОТЕНТӢ ***

Тамоми ``handle`` дар ЯК транзаксия аст — иҷрои қисман анҷомёфта вуҷуд
надорад. Дар оғоз ширкати маркердор (``saas-demo-a``) ҷустуҷӯ мешавад: агар
бошад, фармон «гузашт» мегӯяд ва ҲЕҶ чиз наменависад. Slug маркери дурустест,
зеро онро ТАНҲО ҳамин фармон месозад.

*** ВАҚТ ***

Ҳамаи санаҳо нисбат ба ``timezone.now()``/``localdate()`` ҳисоб мешаванд, то
намоиш дар ҳар рӯзи иҷро ҳамон манзараро диҳад: trial-и B ҳамеша дақиқан се
рӯз мемонад, ҳисобномаи мӯҳлатгузаштаи D ҳамеша гузашта аст. Суратҳои
истифода рӯз ба рӯз ба гузашта мераванд — бе онҳо графики ``/settings/usage``
холӣ мемонад.

*** PII ***

Ҳеҷ маълумоти шахсии воқеӣ нест: номҳо сохтаанд, домени почта
``demo.buildhub.local`` (RFC 2606-и маҳаллӣ) аст ва телефон холӣ мемонад.
Паролҳо ва коди TOTP дар ``stdout`` чоп мешаванд — ин ЯГОНА ҷои чопи онҳост
ва он қасдан аст: фармон асбоби маҳаллии QA мебошад.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

import pyotp
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.authentication import services as auth_services
from apps.authentication.crypto import encrypt_secret
from apps.authentication.models import TOTPDevice
from apps.companies.models import Company
from apps.companies.services import provision_company
from apps.companies.services_onboarding import (
    complete_step,
    get_or_create_onboarding,
)
from apps.companies.services_onboarding import (
    finish as finish_onboarding,
)
from apps.companies.services_signup import signup
from apps.memberships.services import accept_invitation, create_invitation
from apps.platform_admin.constants import PlatformRole
from apps.platform_admin.services_platform import grant_membership, suspend_company
from apps.projects.models import Project
from apps.public_site import services as public_site
from apps.subscriptions import (
    services_billing as billing,
)
from apps.subscriptions import (
    services_entitlements as entitlements,
)
from apps.subscriptions import (
    services_subscription as subs,
)
from apps.subscriptions import (
    services_usage as usage,
)
from apps.subscriptions.limit_registry import Limit
from apps.subscriptions.models import Plan, Subscription
from apps.subscriptions.models_billing import PaymentStatus

# =============================================================================
# Маркерҳо ва константаҳо
# =============================================================================
#: Префикси ягонаи ҳамаи tenant-ҳои ин фармон.
DEMO_SLUG_PREFIX = "saas-demo-"
#: Маркери идемпотентӣ — ниг. блоки «ИДЕМПОТЕНТӢ»-и docstring.
MARKER_SLUG = f"{DEMO_SLUG_PREFIX}a"

DEFAULT_PASSWORD = "DemoSaas!2026"
DEFAULT_PLATFORM_PASSWORD = "DemoPlatform!2026"

#: Сирри СОБИТИ TOTP барои ҳисобҳои платформа — ниг. блоки «2FA» дар docstring.
#: Base32-и дурусти 32-аломата; ҳеҷ гоҳ ба муҳити воқеӣ намеравад.
DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"

#: Ҳисобҳои платформа: (email, нақш, ном, насаб).
PLATFORM_ACCOUNTS: tuple[tuple[str, str, str, str], ...] = (
    ("platform@demo.buildhub.local", PlatformRole.SUPER_ADMIN, "Платформа", "Админ"),
    ("support@demo.buildhub.local", PlatformRole.SUPPORT, "Дастгирӣ", "Оператор"),
    ("billing@demo.buildhub.local", PlatformRole.BILLING, "Ҳисобу", "Китоб"),
)

#: Ранги брендинг — қадами ``branding``-и онбординг маҳз фарқи рангро аз
#: пешфарз мебинад (``onboarding_steps._branding_applied``).
BRAND_COLOR = "#1E6F5C"

#: Чанд рӯзи таърихи истифода барои графики ``/settings/usage``.
DEFAULT_USAGE_DAYS = 14

#: Дархостҳои API дар як рӯз — метрикаи ``api_requests_month`` counter-ӣ аст
#: ва бе ин афзоиш графики истифода хатти комилан ҳамвор медод.
DAILY_API_CALLS = 120

#: Дар B trial дақиқан ҳамин қадар рӯз боқӣ мемонад (§36).
TRIAL_DAYS_LEFT = 3

CURRENCY = "TJS"


@dataclass(frozen=True)
class CompanySpec:
    """Таърифи ЯК ширкати намоишӣ — ҳамаи фарқи сенария ҳамин ҷост."""

    key: str
    name: str
    legal_name: str
    city: str
    plan_code: str
    #: ``active`` · ``trial`` · ``limit_reached`` · ``past_due`` · ``suspended``
    scenario: str
    owner_first: str
    owner_last: str
    #: (email, ном, насаб, нақш) — ҳамкорони тавассути ДАЪВАТНОМА воридшуда.
    teammates: tuple[tuple[str, str, str, str], ...]
    #: Чанд лоиҳа сохта шавад; ``None`` = то ПУР шудани ҳадди план.
    projects: int | None
    #: ``completed`` ё ``in_progress``.
    onboarding: str
    tax_id: str

    @property
    def slug(self) -> str:
        return f"{DEMO_SLUG_PREFIX}{self.key}"

    @property
    def owner_email(self) -> str:
        return f"owner-{self.key}@demo.buildhub.local"


COMPANY_SPECS: tuple[CompanySpec, ...] = (
    CompanySpec(
        key="a",
        name="Сохтмони Сомон",
        legal_name='ҶДММ "Сохтмони Сомон"',
        city="Душанбе",
        plan_code="professional",
        scenario="active",
        owner_first="Аҳмад",
        owner_last="Раҷабов",
        teammates=(
            ("pm-a@demo.buildhub.local", "Заррина", "Юсупова", "project_manager"),
            ("acc-a@demo.buildhub.local", "Фаррух", "Каримов", "accountant"),
        ),
        projects=2,
        onboarding="completed",
        tax_id="010101001",
    ),
    CompanySpec(
        key="b",
        name="Биноисозони Хатлон",
        legal_name='ҶДММ "Биноисозони Хатлон"',
        city="Бохтар",
        plan_code="trial",
        scenario="trial",
        owner_first="Нигина",
        owner_last="Сафарова",
        teammates=(("eng-b@demo.buildhub.local", "Рустам", "Ҳакимов", "engineer"),),
        projects=1,
        onboarding="in_progress",
        tax_id="020202002",
    ),
    CompanySpec(
        key="c",
        name="Меъмори Суғд",
        legal_name='ҶДММ "Меъмори Суғд"',
        city="Хуҷанд",
        plan_code="starter",
        scenario="limit_reached",
        owner_first="Сӯҳроб",
        owner_last="Назаров",
        teammates=(("eng-c@demo.buildhub.local", "Малика", "Ҷалилова", "engineer"),),
        #: ``None`` — то ПУР шудани ҳадди план (``starter`` = 3 лоиҳа).
        projects=None,
        onboarding="in_progress",
        tax_id="030303003",
    ),
    CompanySpec(
        key="d",
        name="Роҳсозони Помир",
        legal_name='ҶДММ "Роҳсозони Помир"',
        city="Хоруғ",
        plan_code="professional",
        scenario="past_due",
        owner_first="Далер",
        owner_last="Шарипов",
        teammates=(("acc-d@demo.buildhub.local", "Гулнора", "Раҳимова", "accountant"),),
        projects=2,
        onboarding="in_progress",
        tax_id="040404004",
    ),
    CompanySpec(
        key="e",
        name="Иншооти Рашт",
        legal_name='ҶДММ "Иншооти Рашт"',
        city="Рашт",
        plan_code="starter",
        scenario="suspended",
        owner_first="Ҷамшед",
        owner_last="Одинаев",
        teammates=(("eng-e@demo.buildhub.local", "Сабрина", "Мирзоева", "engineer"),),
        projects=1,
        onboarding="in_progress",
        tax_id="050505005",
    ),
)

#: Планҳое, ки ``seed_plans`` эълон мекунад — агар яктояш набошад, фармон
#: ``seed_plans``-ро худаш даъват мекунад.
REQUIRED_PLAN_CODES: tuple[str, ...] = (
    "trial",
    "starter",
    "professional",
    "business",
    "enterprise",
)


class Command(BaseCommand):
    help = "Сохтани маълумоти намоишии платформаи SaaS (Phase 11)."

    # --- контексти иҷро (дар ``handle`` пур мешавад) -------------------------
    counts: dict[str, int]
    plans: dict[str, Plan]
    platform_users: dict[str, User]
    usage_days: int
    now: dt.datetime
    #: ``key -> (company, owner, subscription)`` барои ҳисоботи охирин.
    tenants: dict[str, tuple[Company, User, Subscription]]

    def add_arguments(self, parser) -> None:
        parser.add_argument("--demo", action="store_true", help="Сохтани маълумоти намоишӣ")
        parser.add_argument(
            "--password",
            default=DEFAULT_PASSWORD,
            help=f"Пароли ҳисобҳои tenant (пешфарз {DEFAULT_PASSWORD}).",
        )
        parser.add_argument(
            "--platform-password",
            default=DEFAULT_PLATFORM_PASSWORD,
            help=f"Пароли ҳисобҳои платформа (пешфарз {DEFAULT_PLATFORM_PASSWORD}).",
        )
        parser.add_argument(
            "--usage-days",
            type=int,
            default=DEFAULT_USAGE_DAYS,
            help=f"Чанд рӯзи таърихи истифода (пешфарз {DEFAULT_USAGE_DAYS}).",
        )

    # =========================================================================
    # Вуруд
    # =========================================================================
    @transaction.atomic
    def handle(self, *args: Any, **options: Any) -> None:
        if not options["demo"]:
            self.stdout.write("Барои маълумоти намоишӣ --demo диҳед. Коре иҷро нашуд.")
            return

        if Company.all_objects.filter(slug=MARKER_SLUG).exists():
            self.stdout.write(
                self.style.WARNING("Маълумоти намоишии SaaS аллакай мавҷуд аст — гузашт.")
            )
            return

        self.counts = {}
        self.tenants = {}
        self.now = timezone.now()
        self.usage_days = max(1, int(options["usage_days"]))

        self._ensure_plans()
        self._seed_platform_accounts(options["platform_password"])
        for spec in COMPANY_SPECS:
            self._seed_company(spec, options["password"])
        self._report(options["password"], options["platform_password"])

    def _bump(self, key: str, amount: int = 1) -> None:
        self.counts[key] = self.counts.get(key, 0) + amount

    # =========================================================================
    # 1. Каталоги план
    # =========================================================================
    def _ensure_plans(self) -> None:
        """Каталог ҳатмист; ``seed_plans`` идемпотентӣ аст ва бехатар такрор мешавад."""
        existing = set(
            Plan.objects.filter(code__in=REQUIRED_PLAN_CODES).values_list("code", flat=True)
        )
        if set(REQUIRED_PLAN_CODES) - existing:
            call_command("seed_plans", stdout=self.stdout, stderr=self.stderr)
            self._bump("plans_seeded")
        self.plans = {plan.code: plan for plan in Plan.objects.filter(code__in=REQUIRED_PLAN_CODES)}

    # =========================================================================
    # 2. Ҳисобҳои платформа (§35)
    # =========================================================================
    def _seed_platform_accounts(self, password: str) -> None:
        """Се нақши платформа + 2FA-и тасдиқшуда бо сирри МАЪЛУМ.

        Ҳар се нақш лозиманд, на танҳо ``super_admin``: реестри
        ``PLATFORM_PERMISSIONS`` барои ``support`` ва ``billing`` маҷмӯаҳои
        ГУНОГУН медиҳад ва QA бояд бинад, ки оператори дастгирӣ тугмаи
        «боздоштан»-ро НАМЕБИНАД, вале оператори биллинг планҳоро идора
        мекунад. Бе се ҳисоб ин фарқ ҳеҷ гоҳ дар браузер санҷида намешуд.

        Ҳар се ҳамон сирри TOTP-ро мегиранд: як коди чопшуда барои ҳар се
        кор мекунад ва QA набояд се рақами гуногунро аз лог ҷӯяд.
        """
        self.platform_users = {}
        granter: User | None = None
        for email, role, first_name, last_name in PLATFORM_ACCOUNTS:
            user = User.objects.create_user(
                email=email,
                password=password,
                first_name=first_name,
                last_name=last_name,
                preferred_language="tg",
                timezone="Asia/Dushanbe",
            )
            # Ҳисоби платформа аз роҳи signup намеояд ва почтаи он аллакай
            # тасдиқшуда ҳисоб мешавад — вагарна дарвозаи мулоими
            # ``require_verified_email`` дар кори ҳаррӯзаи QA халал мекард.
            user.email_verified_at = timezone.now()
            user.save(update_fields=["email_verified_at", "updated_at"])
            self._bump("platform_users")

            self._enroll_demo_totp(user)
            grant_membership(user=user, role=role, granted_by=granter)
            self._bump("platform_memberships")
            # Аввалин super admin худаш bootstrap аст (``granted_by=None``);
            # ду ҳисоби боқимонда аллакай аз номи ӯ дода мешаванд.
            granter = granter or user
            self.platform_users[role] = user

    def _enroll_demo_totp(self, user: User) -> None:
        """Дастгоҳи TOTP бо сирри СОБИТ, вале бо тасдиқи ВОҚЕӢ.

        ``auth_services.setup_totp`` истифода НАМЕШАВАД: он сирри ТАСОДУФӢ
        месозад ва онро танҳо ба даъваткунанда бармегардонад — яъне пас аз
        иҷро ҳеҷ кас коди ҷориро ҳисоб карда наметавонист ва ҳисоби super
        admin амалан баста мемонд. Ба ҷои он сирри маълум навишта мешавад ва
        ТАСДИҚ аз роҳи расмии ``confirm_totp`` мегузарад: он худи рамзро
        месанҷад, кодҳои барқарорсозиро месозад ва аудити ``auth.2fa_enabled``
        мемонад.
        """
        TOTPDevice.objects.update_or_create(
            user=user,
            defaults={
                "secret_encrypted": encrypt_secret(DEMO_TOTP_SECRET),
                "confirmed": False,
                "confirmed_at": None,
                "recovery_code_hashes": [],
            },
        )
        # Объекти корбар метавонад ``totp_device``-и кэшшуда дошта бошад —
        # ``confirm_totp`` маҳз аз ҳамон атрибут мехонад.
        fresh = User.objects.get(pk=user.pk)
        auth_services.confirm_totp(fresh, pyotp.TOTP(DEMO_TOTP_SECRET).now())
        self._bump("totp_devices")

    # =========================================================================
    # 3. Ширкати намоишӣ
    # =========================================================================
    def _seed_company(self, spec: CompanySpec, password: str) -> None:
        company, owner, subscription = self._create_tenant(spec, password)
        # *** ЧАРО ПОЧТАИ СОҲИБ ТАСДИҚ КАРДА МЕШАВАД ***
        # `signup` почтаро ТАСДИҚНАШУДА мемонад — корбари воқеӣ ба мактуб
        # мезанад. Соҳиби НАМОИШӢ ҳеҷ гоҳ ба мактуб намезанад, бинобар ин ӯ дар
        # дарвозаи мулоими `require_verified_email` мемонд ва тугмаи «Даъват
        # кардан»-и `/settings/company/members` ҳамеша 403
        # `email_verification_required` медод — яъне қадами онбординги
        # `invite_team` ва тамоми ҷараёни даъват дар намоиш САНҶИДАНОШАВАНДА
        # буданд. Ҳисобҳои платформа аллакай бо ҳамин сабаб тасдиқ мешаванд
        # (ниг. `_seed_platform_accounts`); ин ҷо ҳамон қоида ба tenant низ
        # татбиқ мешавад.
        self._verify_email(owner)
        self._billing_profile(company, spec, owner)
        self._invite_teammates(company, spec, owner, password)
        self._branding(company, owner)
        self._projects(company, spec, owner)
        # *** ЧАРО ТАЪРИХИ БИЛЛИНГ ПЕШ АЗ ҲОЛАТИ ОБУНА ***
        # Тартиб пештар баръакс буд ва он ғайрисабабӣ буд: обуна аввал
        # `past_due` мешуд ва ТАНҲО баъд ҳисобномаҳо пайдо мешуданд. Дар
        # ҳаёти воқеӣ баръакс аст — обуна маҳз АЗ САБАБИ ҳисобномаи
        # пардохтнашуда қарзӣ мешавад.
        #
        # Ин тартиби баръакс як нуқсони воқеиро пинҳон мекард ва баъд онро
        # ошкор кард: `services_billing._revive_subscription_after_payment`
        # ҳангоми пардохти ҲАР ҳисобнома обунаи қарздорро зинда мекард, пас
        # пардохти ҳисобномаи ДУ МОҲ пеш сенарияи `d`-ро хомӯшона аз
        # `past_due` ба `active` мебурд. Ҳоло он функсия боқимондаи қарзро
        # месанҷад, ва seed низ ҳолатро ҳамчун НАТИҶАИ таърих мегузорад.
        self._invoices(company, spec, subscription, owner)
        subscription = self._apply_scenario(company, spec, subscription, owner)
        self._usage_history(company)
        self._onboarding(company, spec, owner)
        if spec.scenario == "suspended":
            # ОХИРИН қадам: пас аз ``suspend_company`` дарвозаи ``tenancy``
            # ҳар дархости API-и ин ширкатро мебандад ва ҳар амали дигари
            # сид дар браузер санҷиднашаванда мемонд.
            self._suspend(company, owner)
        self.tenants[spec.key] = (company, owner, subscription)

    def _verify_email(self, user: User) -> None:
        """Почтаи корбари намоишӣ тасдиқшуда ҳисоб мешавад (идемпотентӣ)."""
        if user.email_verified_at is not None:
            return
        user.email_verified_at = timezone.now()
        user.save(update_fields=["email_verified_at", "updated_at"])
        self._bump("emails_verified")

    def _create_tenant(
        self, spec: CompanySpec, password: str
    ) -> tuple[Company, User, Subscription]:
        """Tenant аз роҳи ВОҚЕӢ.

        Плани ``trial`` ошкоро ``is_public=False`` аст ва ``signup`` онро рад
        мекунад (``signup_plan_invalid``) — ин қоидаи дурусти маҳсулот аст ва
        сид онро дур намезанад. Барои ширкати B ҳамон роҳи дигари РАСМӢ
        гирифта мешавад: ``provision_company`` (ҳамон функсияе, ки худи
        ``signup`` даъват мекунад) + ``services_subscription.start_trial``.
        """
        if spec.plan_code == "trial":
            owner = User.objects.create_user(
                email=spec.owner_email,
                password=password,
                first_name=spec.owner_first,
                last_name=spec.owner_last,
                preferred_language="tg",
                timezone="Asia/Dushanbe",
            )
            company, _membership, _created = provision_company(
                name=spec.name,
                owner_user=owner,
                slug=spec.slug,
                legal_name=spec.legal_name,
                base_currency=CURRENCY,
            )
            subscription = subs.start_trial(company, self.plans["trial"], actor=owner)
        else:
            result = signup(
                account={
                    "email": spec.owner_email,
                    "password": password,
                    "first_name": spec.owner_first,
                    "last_name": spec.owner_last,
                },
                company={
                    "name": spec.name,
                    "legal_name": spec.legal_name,
                    "currency": CURRENCY,
                    "preferred_language": "tg",
                    "timezone": "Asia/Dushanbe",
                    "country": "Тоҷикистон",
                    "city": spec.city,
                },
                workspace={"slug": spec.slug},
                plan_code=spec.plan_code,
            )
            company, owner, subscription = (
                result["company"],
                result["user"],
                result["subscription"],
            )
        self._bump("companies")
        self._bump("owners")
        self._bump("memberships")
        self._bump("subscriptions")
        return company, owner, subscription

    def _billing_profile(self, company: Company, spec: CompanySpec, owner: User) -> None:
        billing.upsert_profile(
            company,
            actor=owner,
            legal_name=spec.legal_name,
            billing_email=f"billing-{spec.key}@demo.buildhub.local",
            address=f"кӯчаи Намоишӣ, {10 + ord(spec.key) - ord('a')}",
            city=spec.city,
            country="Тоҷикистон",
            tax_id=spec.tax_id,
            currency=CURRENCY,
        )
        self._bump("billing_profiles")

    def _invite_teammates(
        self, company: Company, spec: CompanySpec, owner: User, password: str
    ) -> None:
        """Ҳамкорон ТАВАССУТИ даъватномаи воқеӣ, на ``Membership``-и дастӣ.

        Ҷадвали ``Invitation`` худаш қисми намоиш аст (саҳифаи
        ``/settings/company/members``), ва қадами онбординги ``invite_team``
        маҳз мавҷудияти онро мебинад. Сохтани узвияти дастӣ ин ҳарду-ро
        холӣ мемонд.
        """
        for email, first_name, last_name, role in spec.teammates:
            _invitation, raw_token = create_invitation(
                company,
                invited_by=owner,
                email=email,
                roles=[role],
            )
            self._bump("invitations")
            membership = accept_invitation(
                raw_token,
                first_name=first_name,
                last_name=last_name,
                password=password,
            )
            # Ҳамкор низ ҳисоби намоишист ва ба мактуб намезанад — вагарна
            # ҳар санҷиши «даъват аз номи ҳамкор» ҳамон 403-ро мегирифт.
            self._verify_email(membership.user)
            self._bump("teammates")
            self._bump("memberships")

    def _branding(self, company: Company, owner: User) -> None:
        """Ранги бренд — шарти ВОҚЕИИ қадами ``branding``.

        Логотип вариант НЕСТ: он ``FileObject``-и воқеиро дар анбор талаб
        мекунад ва сид набояд файли қалбакии бе байт созад. Ранг бошад
        маҳз ҳамон чизест, ки ``_branding_applied`` низ қабул мекунад.
        """
        site = public_site.ensure_site_settings(company)
        public_site.apply_settings_update(site, {"primary_color": BRAND_COLOR}, actor=owner)
        self._bump("site_settings")

    def _projects(self, company: Company, spec: CompanySpec, owner: User) -> None:
        """Лоиҳаҳо бо банд кардани ВОҚЕИИ ҷои ҳудуд.

        ``consume_slot`` ҳамон дарвозаи race-safe аст, ки роҳи навиштани
        воқеӣ бояд гузарад: он обунаро қулф мекунад, истифодаро аз resolver
        аз нав мешуморад ва counter-и намоишро нав мекунад. Барои ширкати C
        маҳз ҳамин чиз кафолат медиҳад, ки пас аз сид ``can_consume`` ВОҚЕАН
        ``False`` бошад ва дархости навбатии сохтани лоиҳа 409 гирад.
        """
        limit = entitlements.get_limit(company, Limit.PROJECTS)
        target = spec.projects if spec.projects is not None else int(limit or 0)
        today = timezone.localdate(self.now)
        for index in range(target):
            entitlements.consume_slot(company, Limit.PROJECTS)
            Project.objects.create(
                company=company,
                created_by=owner,
                updated_by=owner,
                code=f"PRJ-{spec.key.upper()}-{index + 1}",
                name=f"{spec.name} — объекти {index + 1}",
                status=Project.Status.ACTIVE,
                project_type=Project.Type.RESIDENTIAL,
                city=spec.city,
                currency=CURRENCY,
                planned_start_date=today - dt.timedelta(days=120),
                planned_completion_date=today + dt.timedelta(days=240),
            )
            self._bump("projects")

    # =========================================================================
    # 4. Сенарияи обуна
    # =========================================================================
    def _apply_scenario(
        self,
        company: Company,
        spec: CompanySpec,
        subscription: Subscription,
        owner: User,
    ) -> Subscription:
        """Ҳолати обунаро ТАНҲО тавассути матритсаи гузариш мебарад."""
        if spec.scenario == "trial":
            return self._shorten_trial(subscription)

        subscription = subs.activate(subscription, reason="seed_demo_payment", actor=owner)
        self._bump("subscription_events")

        if spec.scenario == "past_due":
            subscription = subs.mark_past_due(subscription, reason="invoice_overdue")
            self._bump("subscription_events")
        elif spec.scenario == "suspended":
            subscription = subs.suspend(
                subscription, reason="Ҳисобномаи мӯҳлатгузашта пардохт нашуд.", actor=owner
            )
            self._bump("subscription_events")
        return subscription

    def _shorten_trial(self, subscription: Subscription) -> Subscription:
        """Trial-ро ба ``TRIAL_DAYS_LEFT`` рӯз мекӯтоҳ мекунад.

        Ин ЯГОНА ҷои фармон аст, ки майдони обунаро мустақим менависад, ва
        сабаби он ошкор аст: ҳеҷ сервиси «мӯҳлати trial-ро иваз кун» вуҷуд
        надорад ва набояд дошта бошад — мӯҳлат аз ``plan.trial_days`` меояд.
        Барои намоиш бошад маҳз ҳолати «се рӯз мондааст» лозим аст (баннери
        огоҳӣ, задачаи ``notify_trials_ending``, саҳифаи интихоби план).
        Гардиши ҲОЛАТ ҳамоно даст намехӯрад.

        ``+ 12 соат`` қасдан аст: ``trial_days_left`` фарқи ``datetime``-ро ба
        рӯзи ПУРРА мебарорад, бинобар ин фосилаи маҳз 3.0-рӯза дар лаҳзаи
        хониш метавонист 2 диҳад.
        """
        deadline = self.now + dt.timedelta(days=TRIAL_DAYS_LEFT, hours=12)
        subscription.trial_ends_at = deadline
        subscription.current_period_end = deadline
        subscription.save(
            update_fields=["trial_ends_at", "current_period_end", "updated_at"],
        )
        return subscription

    # =========================================================================
    # 5. Ҳисобномаҳо ва пардохтҳо
    # =========================================================================
    def _invoices(
        self,
        company: Company,
        spec: CompanySpec,
        subscription: Subscription,
        owner: User,
    ) -> None:
        """1–3 ҳисобнома бо ҳолатҳои ГУНОГУН — ҳамаашон аз ``services_billing``.

        Ҳар сенария маҷмӯи худро мегирад, то саҳифаи
        ``/settings/billing/invoices`` ҳамаи филтрҳоро дошта бошад::

            A → paid + open + void      (таърихи солим ва ҳуҷҷати бекоршуда)
            B → draft                   (давраи оянда, ҳанӯз бароварда нашуд)
            C → paid
            D → paid + past_due (+ пардохти НОКОМ)
            E → paid + past_due         (маҳз сабаби боздоштан)
        """
        plan = self.plans.get(spec.plan_code)
        price = Decimal(plan.monthly_price if plan else 0)
        if spec.scenario == "trial":
            # Trial ҳанӯз пул надорад — ҳисобномаи ``draft``-и давраи ОЯНДА
            # маҳз он чизест, ки муштарӣ дар «Ҳисоб» пеш аз пардохт мебинад.
            self._invoice(company, subscription, owner, price, months_ago=-1, issue=False)
            return

        self._invoice(company, subscription, owner, price, months_ago=2, pay=True)

        if spec.scenario == "active":
            # *** ЧАРО ``months_ago=0``, НА ``1`` ***
            # ``_invoice`` барои моҳи гузашта мӯҳлатро ``period_end`` мегузорад,
            # яъне ҳисобномаи «кушода» дарҳол мӯҳлатгузашта мешуд. Вазифаи
            # даврии ``process_past_due`` онро (дуруст) мегирифт ва обунаи
            # ширкати «солим»-ро ба ``past_due`` мебурд — сенарияи A худашро
            # мешикаст ва ҳамаи имкониятҳо баста мешуданд. Ҳисобномаи кушода
            # бояд давраи ҶОРӢ бо мӯҳлати ОЯНДА бошад.
            self._invoice(company, subscription, owner, price, months_ago=0)
            void_invoice = self._invoice(
                company, subscription, owner, price, months_ago=-1, issue=False
            )
            billing.void_invoice(
                void_invoice,
                reason="Ҳуҷҷат хато бароварда шуд (намоиш).",
                actor=owner,
            )
        elif spec.scenario == "limit_reached":
            self._invoice(company, subscription, owner, price, months_ago=1, pay=True)
        else:  # past_due / suspended
            overdue = self._invoice(company, subscription, owner, price, months_ago=1, overdue=True)
            billing.mark_invoice_past_due(overdue)
            if spec.scenario == "past_due":
                billing.record_payment(
                    company,
                    invoice=overdue,
                    provider="manual",
                    external_id=f"manual:demo-{spec.key}-failed",
                    amount=overdue.total,
                    currency=overdue.currency,
                    status=PaymentStatus.FAILED,
                    failure_reason="Маблағ дар ҳисоби бонкӣ кофӣ нест (намоиш).",
                    actor=owner,
                )
                self._bump("payments")

    def _invoice(
        self,
        company: Company,
        subscription: Subscription,
        owner: User,
        price: Decimal,
        *,
        months_ago: int,
        issue: bool = True,
        pay: bool = False,
        overdue: bool = False,
    ):
        """Як ҳисобнома бо давраи мушаххас. ``months_ago=-1`` = давраи оянда."""
        period_start = self.now - dt.timedelta(days=30 * (months_ago + 1))
        period_end = self.now - dt.timedelta(days=30 * months_ago)
        due = timezone.localdate(period_end)
        if overdue:
            # Мӯҳлат ҲАТМАН дар гузашта — вагарна ҳисобнома «мӯҳлатгузашта»
            # намебуд ва ҳисоботи қарзи платформа холӣ мемонд.
            due = timezone.localdate(self.now) - dt.timedelta(days=5)
        elif months_ago <= 0:
            due = timezone.localdate(self.now) + dt.timedelta(days=billing.DEFAULT_DUE_DAYS)

        invoice = billing.create_invoice(
            company,
            subscription=subscription,
            plan_code=subscription.plan_code,
            period_start=period_start,
            period_end=period_end,
            lines=[
                {
                    "description": (
                        f"Обунаи «{subscription.plan_code}» "
                        f"{timezone.localdate(period_start).isoformat()} — "
                        f"{timezone.localdate(period_end).isoformat()}"
                    ),
                    "quantity": "1",
                    "unit_price": price,
                }
            ],
            currency=CURRENCY,
            due_date=due,
            issue=issue,
            actor=owner,
        )
        self._bump("invoices")
        self._bump("invoice_lines")
        if pay:
            billing.record_payment(
                company,
                invoice=invoice,
                provider="manual",
                external_id=f"manual:demo-{company.slug}-{months_ago}",
                amount=invoice.total,
                currency=invoice.currency,
                status=PaymentStatus.SUCCEEDED,
                reference=f"Боҷи бонкӣ {invoice.number}",
                actor=owner,
            )
            self._bump("payments")
        return invoice

    # =========================================================================
    # 6. Истифода ва таърих
    # =========================================================================
    def _usage_history(self, company: Company) -> None:
        """Суратҳои РӮЗОНА — бе онҳо графики ``/settings/usage`` холист.

        Ҳар рӯз ду қадам дорад:

        1. ``consume_slot(api_requests_month)`` — метрикаи ягонаи counter-ӣ
           (``limit_registry``: ҳақиқати он дар ҳеҷ ҷадвали домен нест).
           Бе ин афзоиш ҳар нуқтаи график ҳамон рақамро медод ва «тренд»
           хатти комилан ҳамвор мешуд;
        2. ``capture_usage_snapshot(as_of=day)`` — сатри воқеии таърих.
           Метрикаҳои дигар (лоиҳа, корбар) ҳолати ҶОРИРО мегиранд, зеро
           resolver-ҳо таърихро намедонанд — ин ошкор аст ва қабулшаванда:
           намоиш графики холиро мебандад, на таърихи сохта эълон мекунад.
        """
        today = timezone.localdate(self.now)
        for offset in range(self.usage_days, -1, -1):
            entitlements.consume_slot(
                company, Limit.API_REQUESTS_MONTH, amount=DAILY_API_CALLS + offset * 7
            )
            usage.capture_usage_snapshot(company, as_of=today - dt.timedelta(days=offset))
            self._bump("usage_snapshots")

    # =========================================================================
    # 7. Онбординг
    # =========================================================================
    def _onboarding(self, company: Company, spec: CompanySpec, owner: User) -> None:
        """A — баста, боқимонда — дар ҷараён.

        ``finish`` ҳамаи қадамҳои ҳатмиро АЗ НАВ месанҷад (§5), бинобар ин
        он танҳо баъд аз профил, брендинг, ҳамкор ва лоиҳа даъват мешавад.
        Агар ягон шарт иҷро нашуда бошад, фармон бо ``onboarding_step_invalid``
        меафтад — ва ин дуруст аст: сид набояд хотимаи қалбакӣ созад.
        """
        # ``signup`` сатрро аллакай сохтааст; барои ширкати B (роҳи
        # ``provision_company``) он маҳз ин ҷо lazy пайдо мешавад.
        get_or_create_onboarding(company)
        self._bump("onboardings")
        if spec.onboarding == "completed":
            finish_onboarding(company, actor=owner)
            self._bump("onboardings_completed")
            return
        # Ҷараёни нимкора: ду қадами аллакай иҷрошуда тасдиқ мешаванд, то UI
        # ҳам «пешрафт», ҳам «қадами ҷорӣ»-ро нишон диҳад.
        for code in ("company_profile", "regional"):
            complete_step(company, code, actor=owner)
            self._bump("onboarding_steps")

    # =========================================================================
    # 8. Боздоштан (аз панели ПЛАТФОРМА)
    # =========================================================================
    def _suspend(self, company: Company, owner: User) -> None:
        """Дарвозаи ЯГОНА: ``Company.status`` — ҳеҷ санҷиши нав, ҳеҷ ҳазфи маълумот."""
        suspend_company(
            company,
            actor=self.platform_users[PlatformRole.SUPER_ADMIN],
            reason="Қарзи пардохтнашуда зиёда аз 30 рӯз (маълумоти намоишӣ).",
            metadata={"source": "seed_saas_demo"},
        )
        self._bump("suspensions")

    # =========================================================================
    # Ҳисобот
    # =========================================================================
    def _report(self, password: str, platform_password: str) -> None:
        labels: tuple[tuple[str, str], ...] = (
            ("plans_seeded", "Каталоги план сохта шуд (seed_plans)"),
            ("companies", "Ширкатҳои намоишӣ"),
            ("owners", "Соҳибон"),
            ("teammates", "Ҳамкорони даъватшуда"),
            ("memberships", "Узвиятҳо"),
            ("invitations", "Даъватномаҳо"),
            ("subscriptions", "Обунаҳо"),
            ("subscription_events", "Гузаришҳои ҳолати обуна"),
            ("billing_profiles", "Профилҳои ҳисобу китоб"),
            ("invoices", "Ҳисобномаҳо"),
            ("invoice_lines", "Сатрҳои ҳисобнома"),
            ("payments", "Пардохтҳо"),
            ("projects", "Лоиҳаҳо"),
            ("site_settings", "Танзимоти сайти оммавӣ"),
            ("usage_snapshots", "Суратҳои истифода"),
            ("onboardings", "Сатрҳои онбординг"),
            ("onboarding_steps", "Қадамҳои тасдиқшуда"),
            ("onboardings_completed", "Онбординги басташуда"),
            ("platform_users", "Корбарони платформа"),
            ("platform_memberships", "Узвиятҳои платформа"),
            ("totp_devices", "Дастгоҳҳои 2FA"),
            ("suspensions", "Боздоштҳо"),
        )
        self.stdout.write(self.style.SUCCESS("Маълумоти намоишии Phase 11 сохта шуд:"))
        for key, label in labels:
            value = self.counts.get(key, 0)
            if value:
                self.stdout.write(f"  {label}: {value}")
        total = sum(
            value
            for key, value in self.counts.items()
            if key not in {"plans_seeded", "onboardings_completed", "onboarding_steps"}
        )
        self.stdout.write(self.style.SUCCESS(f"Ҳамагӣ объектҳои нав: {total}"))

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS("Панҷ сенария:"))
        for spec in COMPANY_SPECS:
            company, _owner, subscription = self.tenants[spec.key]
            limit = entitlements.get_limit(company, Limit.PROJECTS)
            usage_now = entitlements.get_usage(company, Limit.PROJECTS)
            extra = ""
            if spec.scenario == "trial":
                extra = f" · trial: {subscription.trial_days_left} рӯз мондааст"
            elif spec.scenario == "limit_reached":
                extra = f" · лоиҳа {usage_now}/{limit} — ПУР (сохтани нав → 409)"
            self.stdout.write(
                f"  {company.slug}: план={subscription.plan_code} "
                f"обуна={subscription.status} ширкат={company.status}{extra}"
            )

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS("Ҳисобҳои tenant (танҳо барои QA-и маҳаллӣ):"))
        for spec in COMPANY_SPECS:
            self.stdout.write(f"  {spec.owner_email} / {password} — {spec.slug} (owner)")
            for email, _first, _last, role in spec.teammates:
                self.stdout.write(f"  {email} / {password} — {spec.slug} ({role})")

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS("Ҳисобҳои ПЛАТФОРМА (/platform/**):"))
        for email, role, _first, _last in PLATFORM_ACCOUNTS:
            self.stdout.write(f"  {email} / {platform_password} — нақш: {role}")
        self.stdout.write(f"  Коди ҷории 2FA: {pyotp.TOTP(DEMO_TOTP_SECRET).now()}")
        self.stdout.write(f"  Сирри TOTP: {DEMO_TOTP_SECRET}")
        self.stdout.write(
            self.style.WARNING(
                "  ОГОҲӢ: сирри 2FA дар код КУШОД аст ва танҳо барои муҳити маҳаллии "
                "dev/QA пешбинӣ шудааст. Ин фармонро дар муҳити муштарак ё истеҳсолӣ "
                "ИҶРО НАКУНЕД."
            )
        )
