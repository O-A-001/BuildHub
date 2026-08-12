"""Сиди ДЕТЕРМИНИСТӢ ва ИДЕМПОТЕНТИИ Маркази назорати роҳбарият (Phase 10).

Истифода::

    set PYTHONIOENCODING=utf-8
    python manage.py seed_executive --demo
    python manage.py seed_executive --demo --company-slug demo

``PYTHONIOENCODING=utf-8`` дар Windows ҲАТМӢ аст: ҷамъбасти stdout тоҷикист ва
консоли ``cp1251``/``cp866`` ҳарфи ``Ҷ``-ро рамзгузорӣ карда наметавонад.

*** ВОБАСТАГӢ ***

Фармон қабати ИДОРАКУНӢ месозад, на доменро. Пеш аз он лозим аст::

    python manage.py seed_foundation --demo          # ширкат, owner, approver
    python manage.py seed_property_inventory --demo  # бино/квартира
    python manage.py seed_sales_crm --demo
    python manage.py seed_project_finance --demo     # рамзи хароҷот, давраҳо
    python manage.py seed_workforce --demo           # кормандон
    python manage.py seed_portal --demo              # муштариён

*** ЧАРО СЕ ЛОИҲАИ НАВ ***

Маълумоти домении PRJ-DEMO ТАКРОР НАМЕШАВАД — он ҳамон тавр мемонад ва ба
портфелҳо дохил мешавад. Вале Маркази назорат бе ФАРҚ маъно надорад: агар
ҳамаи лоиҳаҳо як хел бошанд, CEO дар ``/executive`` як рангро мебинад ва
ҳеҷ гоҳ намефаҳмад, ки саломатӣ воқеан кор мекунад. Бинобар ин се лоиҳаи
намоишии ИЛОВАГӢ бо маълумоти ҲАДДИ АҚАЛИ домен сохта мешавад::

    PRJ-DEMO-A  «Боғи Шифо»       -> healthy   (пешрафт мутобиқи ҷадвал)
    PRJ-DEMO-B  «Маркази Сафед»   -> at_risk   (қафомонӣ, буҷет 94%, PO, қист)
    PRJ-DEMO-C  «Шаҳраки Наврӯз»  -> critical  (қафомонии калон, нуқс, захира)

Рақамҳо ба остонаҳои ``services_health`` ҲИСОБШУДА мувофиқанд, на тасодуфӣ:
A ҳеҷ ҷазо намегирад, B чор ҳушдор (score=4 → ``at_risk``), C се ченаки
ҲАТМИРО (``schedule``/``cost``/``quality``) ба ``critical`` мебарорад.

*** ЧАРО ҲАМА ЧИЗ ТАВАССУТИ СЕРВИСҲО ***

Ҳар объекти Phase 10 аз ``apps/executive/services_*`` мегузарад: портфел
(``services_portfolio``), хатар ва баҳогузорӣ (``services_risk``), огоҳӣ
(``services_alert.evaluate_rules`` — огоҳиҳо ВОҚЕАН аз қоида таваллуд
мешаванд ва ``fingerprint``/``occurrence_count``-и ҳақиқӣ доранд), сурат
(``services_trends.capture_executive_snapshots``). Сатри «аз паҳлӯ»
намоишро аз рӯзи аввал носоз мекард: хатари бе ``exposure``, огоҳии бе
``fingerprint``, портфели бе audit.

Истисноҳо ОШКОРанд ва айнан ҳамон роҳи расмии барномаанд — сатрҳое, ки
view-и худи барнома низ БЕ service, бо ``serializer.save()`` менависад:

* ``ExecutiveAlertRule`` — конфигуратсия; вале метрика тавассути
  ``services_alert.validate_metric`` тасдиқ мешавад (реестри сафед);
* ``ExecutiveKPITarget`` — конфигуратсия; вале коди KPI тавассути
  ``services_kpi.validate_target_payload`` тасдиқ мешавад;
* ``ExecutiveSavedView`` — филтри шахсии корбар;
* луғатҳои домен (``Warehouse``/``MaterialCategory``/``UnitOfMeasure``/
  ``Material``/``ConstructionLocation``/``WorkBreakdownNode``/``Building``/
  ``Floor``/``Unit``/``Project``/``DeliverySchedule``/
  ``ConstructionRoleAssignment``) — сатри бе гардиши ҳолат, ки сидҳои
  Phase 5–9 низ ҳамин тавр месозанд.

Ҳар гардиши ҲОЛАТ (буҷет, эълони пешрафт, PO, нақшаи қистҳо, хатар, огоҳӣ)
ТАНҲО аз service меравад.

*** ИДЕМПОТЕНТӢ ***

Тамоми ``handle`` дар ЯК транзаксия аст — иҷрои қисман анҷомёфта вуҷуд
надорад. Дар оғоз портфели маркердор (``DEMO-PF-RES``) ҷустуҷӯ мешавад:
агар бошад, фармон «гузашт» мегӯяд ва ҲЕҶ чиз наменависад. Портфел маркери
дурустест, зеро онро ТАНҲО ҳамин фармон месозад (лоиҳа ва муштариро сидҳои
дигар ҳам месозанд).

*** ВАҚТ ***

Ҳамаи санаҳо нисбат ба ``timezone.localdate()`` ҳисоб мешаванд, то намоиш
дар ҳар рӯзи иҷро ҳамон манзараро диҳад. Суратҳои таърихӣ рӯз ба рӯз ба
гузашта мераванд — бе онҳо саҳифаи ``/executive/trends`` холӣ мемонад.

*** PII ***

Ҳеҷ маълумоти шахсии воқеӣ нест: номҳо сохтаанд, телефон холӣ мемонад ва
ҷамъбасти stdout танҳо ШУМОРАи объектҳоро мегӯяд. Ягона парол дар вуруд
пароли ҳисоби НАМОИШИИ маҳаллист (``--manager-password``).
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.companies.models import Branch, Company
from apps.construction.models import (
    ConstructionLocation,
    ConstructionRoleAssignment,
    WorkBreakdownNode,
)
from apps.construction.models_progress import ProgressStatus
from apps.executive import (
    services_alert,
    services_health,
    services_kpi,
    services_portfolio,
    services_risk,
    services_trends,
)
from apps.executive.models_alert import (
    AlertCategory,
    AlertOperator,
    AlertSeverity,
    AlertStatus,
    ExecutiveAlert,
    ExecutiveAlertRule,
)
from apps.executive.models_foundation import ExecutiveKPITarget, ExecutiveSavedView, SavedViewScope
from apps.executive.models_portfolio import ProjectPortfolio
from apps.executive.models_risk import (
    MitigationStatus,
    ProjectRisk,
    RiskStatus,
    RiskVisibility,
)
from apps.memberships.models import Membership
from apps.projects.models import Project

# --- Маркерҳо ----------------------------------------------------------------
#: Маркери ягонаи «ин маълумот аз ҳамин сид аст» — ниг. блоки «ИДЕМПОТЕНТӢ».
DEMO_PREFIX = "DEMO-"
DEMO_PORTFOLIO_CODE = f"{DEMO_PREFIX}PF-RES"

OWNER_EMAIL = "owner@demo.buildhub.local"
APPROVER_EMAIL = "approver@demo.buildhub.local"

#: §159 — ҳисоби мудири лоиҳа барои санҷиши scope-и лоиҳа (§154).
MANAGER_EMAIL = "pm@demo.buildhub.local"
DEFAULT_MANAGER_PASSWORD = "DemoManager!2026"
MANAGER_ROLE = "project_manager"

CURRENCY = "TJS"

# --- Се сенария ---------------------------------------------------------------
#: (код, ном, навъ) — лоиҳаҳои иловагии намоишӣ.
SCENARIO_A = f"PRJ-{DEMO_PREFIX}A"
SCENARIO_B = f"PRJ-{DEMO_PREFIX}B"
SCENARIO_C = f"PRJ-{DEMO_PREFIX}C"

#: Тирезаи ягонаи нақша барои ҳар се лоиҳа: ним сол гузашта, ним сол пеш.
#: Он қасдан ЯКХЕЛА аст — фарқи саломатӣ бояд аз ПЕШРАФТ ояд, на аз тақвим.
PLAN_START_OFFSET_DAYS = 180
PLAN_END_OFFSET_DAYS = 180

#: (код, ном, фоизи ЭЪЛОНШУДАИ пешрафт, буҷет, хароҷоти воқеӣ).
#: Дар нимаи тиреза фоизи НАҚШАВӢ ≈50 аст (хатти рости рӯзҳои корӣ), бинобар
#: ин: A ``+2`` банд, B ``−8`` банд (ҳушдор), C ``−28`` банд (критикӣ).
SCENARIOS: tuple[tuple[str, str, str, str, str], ...] = (
    (SCENARIO_A, "Боғи Шифо", "52.00", "1200000.00", "480000.00"),
    (SCENARIO_B, "Маркази Сафед", "42.00", "1000000.00", "940000.00"),
    (SCENARIO_C, "Шаҳраки Наврӯз", "22.00", "2000000.00", "2600000.00"),
)

#: Нуқсҳо: (коди лоиҳа, критикии кушода, мӯҳлатгузашта).
DEFECT_SPECS: tuple[tuple[str, int, int], ...] = (
    (SCENARIO_B, 0, 2),
    (SCENARIO_C, 4, 8),
)

#: Фармоишҳои мӯҳлатгузашта: (коди лоиҳа, шумора).
#: B → 1 (ҳушдор), C → 5 (критикӣ, «камбудии захира»).
PURCHASE_ORDER_SPECS: tuple[tuple[str, int], ...] = (
    (SCENARIO_B, 1),
    (SCENARIO_C, 5),
)

#: Қистҳо: (коди лоиҳа, ном, насаб, ҷамъи нақша, шумораи сатр, чандтоаш
#: мӯҳлатгузашта). Ҳиссаи қарзи мӯҳлатгузашта: A ``0``, B ``2/12≈0.17``
#: (ҳушдор ≥0.10), C ``5/12≈0.42`` (критикӣ ≥0.30).
RECEIVABLE_SPECS: tuple[tuple[str, str, str, str, int, int], ...] = (
    (SCENARIO_A, "Сабрина", "Раҳимова", "240000.00", 12, 0),
    (SCENARIO_B, "Далер", "Назаров", "360000.00", 12, 2),
    (SCENARIO_C, "Фирӯза", "Шарипова", "480000.00", 12, 5),
)

#: Чанд корманд ба лоиҳаи C таъин мешаванд ва ҲЕҶ ҳозирӣ надоранд →
#: ``presence_ratio = 0`` → ченаки ``workforce`` критикӣ.
CRITICAL_CREW_SIZE = 4

# --- Портфелҳо ----------------------------------------------------------------
#: (код, ном, тавсиф, кодҳои лоиҳа). Лоиҳа метавонад дар ЧАНД портфел бошад —
#: PRJ-DEMO қасдан дар ҳарду аст, то тест «як лоиҳа — ду портфел»-ро бипӯшад.
PORTFOLIOS: tuple[tuple[str, str, str, tuple[str, ...]], ...] = (
    (
        DEMO_PORTFOLIO_CODE,
        "Портфели манзилӣ",
        "Лоиҳаҳои манзилии ширкат — квартира ва шаҳрак.",
        ("PRJ-DEMO", SCENARIO_A, SCENARIO_C),
    ),
    (
        f"{DEMO_PREFIX}PF-COM",
        "Портфели тиҷоратӣ",
        "Объектҳои тиҷоратӣ ва омехта.",
        ("PRJ-DEMO", SCENARIO_B),
    ),
)

# --- Ҳадафҳои KPI -------------------------------------------------------------
#: (коди KPI, ҳадаф, ҳушдор, критикӣ, эзоҳ). Ҳама дар сатҳи ШИРКАТ
#: (``project=None``) — ҳадафи пешфарзи §31. Кодҳо аз ``kpi_registry`` мераванд
#: ва ``validate_target_payload`` KPI-и ``informational``-ро рад мекунад.
KPI_TARGETS: tuple[tuple[str, str, str, str, str], ...] = (
    ("construction.progress_percent", "60.00", "50.00", "40.00", "Пешрафти миёнаи портфел."),
    ("finance.budget_utilization", "85.00", "95.00", "100.00", "Истифодаи буҷет."),
    ("schedule.delay_days_avg", "5.00", "15.00", "30.00", "Қафомонии миёна дар рӯзи корӣ."),
    ("quality.defects_open", "5.00", "15.00", "25.00", "Нуқсҳои кушода."),
    ("quality.inspection_pass_rate", "95.00", "85.00", "70.00", "Фоизи гузариши санҷиш."),
    ("cash.collection_rate", "95.00", "85.00", "70.00", "Фоизи ҷамъоварии қист."),
    ("cash.receivables_overdue", "0.00", "100000.00", "500000.00", "Қарзи мӯҳлатгузашта."),
    ("procurement.on_time_delivery_rate", "90.00", "80.00", "60.00", "Таҳвили саривақтӣ."),
    ("workforce.attendance_rate", "90.00", "75.00", "60.00", "Ҳозирии кормандон."),
    ("sales.win_rate", "30.00", "20.00", "10.00", "Фоизи бурди муомила."),
    ("risk.open_risks", "5.00", "10.00", "15.00", "Хатарҳои кушода."),
    ("handover.units_ready", "5.00", "3.00", "1.00", "Квартираҳои омодаи супоридан."),
)

# --- Хатарҳо ------------------------------------------------------------------
#: (калид, категория, эҳтимол, таъсир, унвон, коди лоиҳа|"", маҳдуд).
#: Ҷуфтҳо қасдан пароканда интихоб шудаанд, то матритсаи 5×5 холигии калон
#: надошта бошад ва ҳар чор сатҳ (``low``…``critical``) намояндагӣ дошта бошад.
RISK_SPECS: tuple[tuple[str, str, int, int, str, str, bool], ...] = (
    ("weather", "external", 2, 3, "Боришоти тобистона корҳои болоро мебандад", "", False),
    ("permit", "legal", 1, 5, "Иҷозати иловагии шаҳрсозӣ дер мешавад", "", False),
    ("supplier", "procurement", 4, 4, "Таъминкунандаи ягонаи армaтура", SCENARIO_B, False),
    ("fx", "finance", 3, 4, "Тағйири қурби асъор нархи воридотро мебардорад", "", False),
    ("crew", "workforce", 5, 3, "Норасоии кафшергарони тахассуснок", SCENARIO_C, False),
    ("concrete", "quality", 3, 5, "Сифати бетони таҳвилшуда ноустувор аст", SCENARIO_C, False),
    (
        "schedule_c",
        "schedule",
        5,
        5,
        "Қафомонии қабати заминӣ ба тамоми ҷадвал мезанад",
        SCENARIO_C,
        False,
    ),
    ("cost_b", "cost", 4, 3, "Буҷети масолеҳ то охири сол намерасад", SCENARIO_B, False),
    ("sales_a", "sales", 2, 2, "Суръати фурӯши квартираҳо аз нақша пасттар", SCENARIO_A, False),
    ("litigation", "legal", 3, 5, "Баҳси судӣ бо пудратчии пешин", "", True),
    ("safety", "safety", 2, 5, "Кор дар баландӣ бе дербасти пурра", SCENARIO_C, False),
    ("customer_b", "customer", 4, 2, "Норозигии харидорон аз мӯҳлати супоридан", SCENARIO_B, False),
)

#: Хатарҳое, ки ба ҳолати пешрафта бурда мешаванд: калид → занҷири гузариш.
RISK_FLOW: dict[str, tuple[str, ...]] = {
    "supplier": (RiskStatus.ASSESSING, RiskStatus.MITIGATING),
    "crew": (RiskStatus.ASSESSING, RiskStatus.MITIGATING, RiskStatus.MONITORING),
    "schedule_c": (RiskStatus.ASSESSING, RiskStatus.MITIGATING),
    "weather": (RiskStatus.ASSESSING,),
    "sales_a": (RiskStatus.ASSESSING, RiskStatus.MITIGATING, RiskStatus.MONITORING),
}

#: (калиди хатар, амал, ҳолат, фоиз) — чораҳои коҳиш.
MITIGATION_SPECS: tuple[tuple[str, str, str, int], ...] = (
    (
        "supplier",
        "Ҷустуҷӯи таъминкунандаи дуюм ва шартномаи эҳтиётӣ",
        MitigationStatus.IN_PROGRESS,
        40,
    ),
    ("supplier", "Захираи як моҳаи арматура дар анбор", MitigationStatus.PLANNED, 0),
    ("crew", "Ҷалби кафшергарон аз пудратчии беруна", MitigationStatus.IN_PROGRESS, 60),
    ("schedule_c", "Бастҳои дуюм барои қабати заминӣ", MitigationStatus.PLANNED, 0),
    ("concrete", "Санҷиши лабораторӣ барои ҳар партияи бетон", MitigationStatus.COMPLETED, 100),
)

#: Баҳогузории такрорӣ (``assess_risk``) — ``RiskAssessment`` + ``RiskReview``.
REASSESS_SPECS: tuple[tuple[str, int, int, str], ...] = (
    ("supplier", 3, 4, "Таъминкунандаи дуюм ёфт шуд — эҳтимол пастар."),
    ("crew", 4, 3, "Ду кафшергар аз пудратчӣ омад."),
    ("weather", 2, 2, "Пешгӯии обу ҳаво барои моҳи оянда беҳтар шуд."),
)

# --- Қоидаҳои огоҳӣ -----------------------------------------------------------
#: (код, ном, категория, метрика, оператор, остона, вазнинӣ, auto_resolve).
#: Ҳамаи метрикаҳо аз реестри сафеди ``alert_metrics.ALERT_METRICS`` мераванд —
#: ҳеҷ ``eval``, ҳеҷ ифодаи дилхоҳ.
ALERT_RULES: tuple[tuple[str, str, str, str, str, str, str, bool], ...] = (
    (
        f"{DEMO_PREFIX}AR-SCHED-DELAY",
        "Қафомонии ҷадвал аз 7 рӯз гузашт",
        AlertCategory.SCHEDULE,
        "schedule.delay_days",
        AlertOperator.GT,
        "7",
        AlertSeverity.WARNING,
        True,
    ),
    (
        f"{DEMO_PREFIX}AR-SCHED-VAR",
        "Инҳирофи пешрафт аз −5 банд поинтар",
        AlertCategory.SCHEDULE,
        "schedule.progress_variance",
        AlertOperator.LT,
        "-5",
        AlertSeverity.HIGH,
        True,
    ),
    (
        f"{DEMO_PREFIX}AR-FIN-UTIL",
        "Истифодаи буҷет аз 90% боло",
        AlertCategory.FINANCE,
        "finance.budget_utilization",
        AlertOperator.GT,
        "90",
        AlertSeverity.HIGH,
        True,
    ),
    (
        f"{DEMO_PREFIX}AR-QLT-CRIT",
        "Се ва зиёда нуқси критикии кушода",
        AlertCategory.QUALITY,
        "quality.defects_critical_open",
        AlertOperator.GTE,
        "3",
        AlertSeverity.CRITICAL,
        True,
    ),
    (
        f"{DEMO_PREFIX}AR-QLT-OVER",
        "Нуқсҳои мӯҳлатгузашта ҷамъ шуданд",
        AlertCategory.QUALITY,
        "quality.defects_overdue",
        AlertOperator.GTE,
        "2",
        AlertSeverity.WARNING,
        True,
    ),
    (
        f"{DEMO_PREFIX}AR-PRC-LATE",
        "Фармоиши мӯҳлатгузаштаи таҳвил",
        AlertCategory.PROCUREMENT,
        "procurement.orders_overdue",
        AlertOperator.GTE,
        "1",
        AlertSeverity.WARNING,
        True,
    ),
    (
        f"{DEMO_PREFIX}AR-CUS-OVER",
        "Қисти муштарии мӯҳлатгузашта",
        AlertCategory.CUSTOMER,
        "customer.receivables_overdue_items",
        AlertOperator.GTE,
        "1",
        AlertSeverity.WARNING,
        True,
    ),
    (
        f"{DEMO_PREFIX}AR-WF-PRES",
        "Ҳозирии кормандон аз 50% поин",
        AlertCategory.WORKFORCE,
        "workforce.presence_rate",
        AlertOperator.LT,
        "50",
        AlertSeverity.HIGH,
        False,
    ),
)

# --- Saved views --------------------------------------------------------------
#: (slug, ном, доира, роҳ, филтрҳо).
SAVED_VIEWS: tuple[tuple[str, str, str, str, dict[str, Any]], ...] = (
    (
        "problem-projects",
        "Лоиҳаҳои мушкилдор",
        SavedViewScope.COMPANY,
        "/executive/projects",
        {"health": ["at_risk", "critical"], "sort": "-score"},
    ),
    (
        "finance-review",
        "Баррасии молиявӣ",
        SavedViewScope.COMPANY,
        "/executive/portfolio",
        {"section": "finance", "range": "quarter_to_date"},
    ),
    (
        "weekly-meeting",
        "Ҷаласаи ҳафтагӣ",
        SavedViewScope.PRIVATE,
        "/executive",
        {"range": "last_7_days", "sections": ["construction", "finance", "quality"]},
    ),
)

#: Чанд рӯзи таърих барои графики тренд (30–90 аз рӯи вазифа).
DEFAULT_SNAPSHOT_DAYS = 60


class Command(BaseCommand):
    help = "Сохтани маълумоти намоишии Маркази назорати роҳбарият (Phase 10)."

    #: Контексти иҷро — дар ``handle`` пур мешавад ва то охири он зинда мемонад.
    company: Company
    author: Membership
    approver: Membership
    actor: Any
    manager: Any
    today: dt.date
    counts: dict[str, int]
    projects: dict[str, Project]
    portfolios: dict[str, ProjectPortfolio]
    risks: dict[str, ProjectRisk]
    snapshot_days: int
    #: ``коди лоиҳа -> healthy|watch|at_risk|critical`` — дар вуруд чоп мешавад.
    health: dict[str, str]

    def add_arguments(self, parser):
        parser.add_argument("--demo", action="store_true", help="Сохтани маълумоти намоишӣ")
        parser.add_argument("--company-slug", default="demo")
        parser.add_argument("--manager-password", default=DEFAULT_MANAGER_PASSWORD)
        parser.add_argument(
            "--snapshot-days",
            type=int,
            default=DEFAULT_SNAPSHOT_DAYS,
            help="Чанд рӯзи таърих барои графики тренд (пешфарз 60).",
        )

    # --- вуруд ---------------------------------------------------------------
    @transaction.atomic
    def handle(self, *args, **options):
        if not options["demo"]:
            self.stdout.write("Барои маълумоти намоишӣ --demo диҳед. Коре иҷро нашуд.")
            return

        slug = options["company_slug"]
        company = Company.objects.filter(slug=slug).first()
        if company is None:
            self.stderr.write(
                self.style.ERROR(
                    f"Ширкат бо slug '{slug}' нест. "
                    "Аввал давонед: python manage.py seed_foundation --demo"
                )
            )
            return

        author, approver = self._memberships(company)
        if author is None or approver is None:
            self.stderr.write(
                self.style.ERROR(
                    "Дар ширкати намоишӣ ду узви фаъол лозим аст (муаллиф ва "
                    f"{APPROVER_EMAIL}). Давонед: python manage.py seed_foundation --demo"
                )
            )
            return

        if self._already_seeded(company):
            self.stdout.write(
                self.style.WARNING(
                    "Маълумоти намоишии Маркази назорат аллакай мавҷуд аст — гузашт."
                )
            )
            return

        self.company = company
        self.author = author
        self.approver = approver
        self.actor = author.user
        self.today = timezone.localdate()
        self.counts = {}
        self.projects = {}
        self.portfolios = {}
        self.risks = {}
        self.snapshot_days = max(1, int(options["snapshot_days"]))
        self._seed(options["manager_password"])
        self._report(options["manager_password"])

    def _memberships(self, company):
        """Муаллиф ва тасдиқкунандаи ҷудогона — ҳамон қоидаи Phase 5–9."""
        active = Membership.objects.filter(company=company, status=Membership.Status.ACTIVE)
        approver = active.filter(user__email=APPROVER_EMAIL).first()
        author = active.filter(user__email=OWNER_EMAIL).first()
        if author is None:
            author = active.exclude(user__email=APPROVER_EMAIL).first()
        return author, approver

    def _already_seeded(self, company) -> bool:
        return (
            ProjectPortfolio.objects.for_company(company).filter(code=DEMO_PORTFOLIO_CODE).exists()
        )

    def _bump(self, key: str, value: int = 1) -> None:
        self.counts[key] = self.counts.get(key, 0) + value

    def _day(self, offset: int) -> dt.date:
        """Санаи «offset рӯз пеш» — тамоми тақвими намоиш аз ҳамин меравад."""
        return self.today - dt.timedelta(days=offset)

    @staticmethod
    def _permission_check(membership: Membership):
        """Санҷиши ВОҚЕИИ иҷозат барои сервисҳое, ки ``has_permission`` мехоҳанд.

        Қасдан ``lambda code: True`` НЕСТ: он дарвозаи ҷудоии вазифаро хомӯш
        мекард ва сид ҷараёнеро месохт, ки дар API умуман имконнопазир аст.
        """
        from apps.permissions.services import authz

        return lambda code: authz.has_permission(membership, code)

    # --- ҷараёни асосӣ -------------------------------------------------------
    def _seed(self, manager_password: str) -> None:
        self._seed_manager(manager_password)
        self._seed_scenario_projects()
        self._seed_portfolios()
        self._seed_kpi_targets()
        self._seed_risks()
        self._seed_alert_rules()
        self._seed_alerts()
        self._seed_saved_views()
        # Суратҳо ОХИРИН: онҳо ҳолати ҳозираро сабт мекунанд ва бояд хатару
        # огоҳии аллакай сохташударо бубинанд.
        self._seed_snapshots()
        self._collect_health()

    # =========================================================================
    # §159 — ҳисоби мудири лоиҳа
    # =========================================================================
    def _seed_manager(self, password: str) -> None:
        """Корбари ``pm@`` бо нақши ``project_manager``.

        Нақш ``executive.view_company`` НАДОРАД, бинобар ин
        ``authz.accessible_project_ids`` ба ``ConstructionRoleAssignment``
        меафтад ва ӯ ТАНҲО лоиҳаи таъиноти худро мебинад. Таъинот дар
        ``_seed_scenario_projects`` ба ЯК лоиҳа (B) гузошта мешавад — маҳз
        ҳамин имкон медиҳад, ки QA §154-ро дастӣ санҷад.
        """
        from apps.accounts.models import User
        from apps.permissions.services import assign_role, create_default_scope

        user, created = User.objects.get_or_create(
            email=MANAGER_EMAIL,
            defaults={"first_name": "Demo", "last_name": "Manager", "is_active": True},
        )
        if created:
            user.set_password(password)
            user.save(update_fields=["password"])
            self._bump("users")
        self.manager = user

        membership = Membership.all_objects.filter(company=self.company, user=user).first()
        if membership is None:
            head_branch = Branch.objects.filter(company=self.company, is_head_office=True).first()
            membership = Membership.objects.create(
                company=self.company,
                user=user,
                branch=head_branch,
                status=Membership.Status.ACTIVE,
                job_title="Мудири лоиҳа",
                joined_at=timezone.now(),
            )
            assign_role(membership, MANAGER_ROLE, assigned_by=self.actor)
            create_default_scope(membership, "company")
            self._bump("memberships")

    # =========================================================================
    # Се сенария
    # =========================================================================
    def _seed_scenario_projects(self) -> None:
        for code, name, progress, budget, actual in SCENARIOS:
            project = self._ensure_project(code, name)
            self.projects[code] = project
            self._seed_budget(project, Decimal(budget))
            self._seed_actual_cost(project, Decimal(actual))
            self._seed_progress(project, Decimal(progress))

        self._seed_defects()
        self._seed_purchase_orders()
        self._seed_receivables()
        self._seed_critical_crew()
        self._assign_manager_to_project()

    def _ensure_project(self, code: str, name: str) -> Project:
        """Лоиҳаи намоишӣ бо ТИРЕЗАИ нақшаи ошкор.

        ``planned_start_date``/``planned_completion_date`` ҳатмист: маҳз аз
        онҳо ``services_rollup.planned_percent_for`` фоизи НАҚШАВӢ ва
        ``schedule_delay_days``-ро ҳисоб мекунад. Бе онҳо ченаки ``schedule``
        ҳамеша ``unknown`` мемонд ва ҳар се сенария як хел менамуданд.
        """
        project = Project.objects.filter(company=self.company, code=code).first()
        if project is not None:
            return project
        project = Project.objects.create(
            company=self.company,
            code=code,
            name=name,
            status=Project.Status.ACTIVE,
            project_type=Project.Type.RESIDENTIAL,
            city="Душанбе",
            currency=CURRENCY,
            planned_start_date=self._day(PLAN_START_OFFSET_DAYS),
            actual_start_date=self._day(PLAN_START_OFFSET_DAYS),
            planned_completion_date=self.today + dt.timedelta(days=PLAN_END_OFFSET_DAYS),
            default_price_per_m2=Decimal("6500.00"),
            created_by=self.actor,
            updated_by=self.actor,
        )
        self._bump("projects")
        return project

    # --- буҷет ---------------------------------------------------------------
    def _cost_code(self):
        """Рамзи хароҷоти мавҷуд аз ``seed_project_finance`` — ТАКРОР намесозем."""
        from apps.finance.models_cost import CostCode

        code = CostCode.objects.for_company(self.company).order_by("code").first()
        if code is None:  # pragma: no cover — вобастагии эълоншуда набуд
            raise RuntimeError(
                "Рамзи хароҷот нест. Аввал давонед: manage.py seed_project_finance --demo"
            )
        return code

    def _seed_budget(self, project: Project, total: Decimal) -> None:
        """Буҷети ТАСДИҚШУДА — занҷири пурраи ``draft → submitted → approved``.

        Худ-тасдиқ манъ аст (Phase 7), бинобар ин муаллиф ``author`` ва
        тасдиқкунанда ``approver`` — ҳарду аз ``seed_foundation --demo``.
        """
        from apps.finance import services_budget

        code = self._cost_code()
        budget = services_budget.create_budget(
            self.company,
            project=project,
            name=f"Буҷети намоишии {project.code}",
            currency=CURRENCY,
            notes="Буҷети намоишии Phase 10.",
            lines=[
                {
                    "cost_code": code,
                    "category": code.category,
                    "description": "Корҳои умумисохтмонӣ",
                    "quantity": Decimal("1"),
                    "unit": "компл",
                    "unit_rate": total,
                    "sort_order": 1,
                }
            ],
            actor=self.actor,
            membership=self.author,
        )
        services_budget.submit(budget, membership=self.author)
        services_budget.approve(
            budget, membership=self.approver, reason="Буҷети намоишии Phase 10 тасдиқ шуд."
        )
        self._bump("budgets")

    def _seed_actual_cost(self, project: Project, amount: Decimal) -> None:
        """Хароҷоти ВОҚЕӢ (``basis=actual``, ``posted``) — маҳз он ба VAC меравад."""
        from apps.finance import services_cost
        from apps.finance.models_cost import ProjectCostTransaction

        txn = services_cost.create_transaction(
            self.company,
            project=project,
            cost_code=self._cost_code(),
            basis=ProjectCostTransaction.Basis.ACTUAL,
            source_type=ProjectCostTransaction.SourceType.MANUAL,
            transaction_date=self.today,
            amount=amount,
            currency=CURRENCY,
            description="Хароҷоти намоишии Phase 10.",
            actor=self.actor,
            membership=self.author,
        )
        services_cost.post_transaction(txn, actor=self.actor, membership=self.author)
        self._bump("cost_transactions")

    # --- пешрафт -------------------------------------------------------------
    def _seed_progress(self, project: Project, percent: Decimal) -> None:
        """Эълони ТАСДИҚШУДАИ пешрафт + сурати рӯз аз ``services_rollup``.

        Сурат ҲИСОБ мешавад, на навишта: ``capture_snapshots`` фоизи нақшавӣ,
        инҳироф, қафомонӣ ва пешгӯиро худаш аз тирезаи лоиҳа мебарорад. Маҳз
        барои ҳамин ``ProgressSnapshot`` ин ҷо бо ``objects.create`` сохта
        НАМЕШАВАД — вагарна рақами намоиш аз рақами барнома фарқ мекард.
        """
        from apps.construction import services_progress, services_rollup

        node = self._ensure_wbs_root(project)
        update = services_progress.record_progress_update(
            company=self.company,
            project=project,
            wbs_node=node,
            actor=self.actor,
            percent=percent,
            note="Эълони намоишии Phase 10.",
        )
        self._bump("progress_updates")
        # Тасдиқ иҷозати ҶУДОГОНА (``construction.approve``) мехоҳад ва аз
        # ТАСДИҚКУНАНДА меравад — ҳамон ҷудоии вазифаи Phase 5: муаллифи
        # эълон онро худаш қабул карда наметавонад.
        for to_status, membership in (
            (ProgressStatus.SUBMITTED, self.author),
            (ProgressStatus.APPROVED, self.approver),
        ):
            update = services_progress.transition_progress_update(
                instance=update,
                to_status=to_status,
                expected_version=update.row_version,
                actor=membership.user,
                has_permission=self._permission_check(membership),
            )
        saved = services_rollup.capture_snapshots(project, as_of=self.today, actor=self.actor)
        self._bump("progress_snapshots", len(saved))

    def _ensure_wbs_root(self, project: Project) -> WorkBreakdownNode:
        """Гиреҳи решагии WBS — луғати сохтор (ниг. истисноҳо дар docstring)."""
        existing = (
            WorkBreakdownNode.objects.for_company(self.company)
            .filter(project=project, parent__isnull=True)
            .order_by("code")
            .first()
        )
        if existing is not None:
            return existing
        node = WorkBreakdownNode.objects.create(
            company=self.company,
            project=project,
            parent=None,
            code="01",
            name="Корҳои умумисохтмонӣ",
            path="",
            depth=0,
            weight=Decimal("1"),
            node_type=WorkBreakdownNode.NodeType.WORK_PACKAGE,
            status=WorkBreakdownNode.Status.ACTIVE,
            created_by=self.actor,
            updated_by=self.actor,
        )
        self._bump("wbs_nodes")
        return node

    # --- нуқсҳо --------------------------------------------------------------
    def _project_location(self, project: Project) -> ConstructionLocation:
        existing = (
            ConstructionLocation.objects.for_company(self.company)
            .filter(project=project, kind=ConstructionLocation.Kind.PROJECT)
            .first()
        )
        if existing is not None:
            return existing
        row = ConstructionLocation.objects.create(
            company=self.company,
            project=project,
            kind=ConstructionLocation.Kind.PROJECT,
            label=project.code,
            created_by=self.actor,
            updated_by=self.actor,
        )
        self._bump("locations")
        return row

    def _seed_defects(self) -> None:
        """Нуқсҳо тавассути ``services_defect.create_defect`` (коди кӯтоҳ, audit)."""
        from apps.construction import services_defect
        from apps.construction.models_defect import DefectSeverity

        for code, critical, overdue in DEFECT_SPECS:
            project = self.projects[code]
            location = self._project_location(project)
            for index in range(critical):
                services_defect.create_defect(
                    company=self.company,
                    project=project,
                    location=location,
                    title=f"Тарқиши сохторӣ дар блоки {index + 1}",
                    severity=DefectSeverity.CRITICAL,
                    due_date=self.today + dt.timedelta(days=5),
                    actor=self.actor,
                )
                self._bump("defects")
            for index in range(overdue):
                services_defect.create_defect(
                    company=self.company,
                    project=project,
                    location=location,
                    title=f"Нуқси намоишии мӯҳлатгузашта {index + 1}",
                    severity=DefectSeverity.MEDIUM,
                    due_date=self._day(10 + index),
                    actor=self.actor,
                )
                self._bump("defects")

    # --- таъминот ------------------------------------------------------------
    def _procurement_catalog(self):
        """Анбор + воҳид + категория + масолеҳ — луғати Phase 6.

        Phase 6 сиди худро надорад, бинобар ин ин чор сатр ин ҷо сохта
        мешаванд. Онҳо луғатанд (бе гардиши ҳолат) ва view-и расмиашон низ
        ``serializer.save()`` мекунад — ниг. истисноҳо дар docstring.
        """
        from apps.warehouse.models import Material, MaterialCategory, UnitOfMeasure, Warehouse

        warehouse, created = Warehouse.objects.get_or_create(
            company=self.company,
            code=f"{DEMO_PREFIX}WH-01",
            defaults={
                "name": "Анбори марказӣ (намоишӣ)",
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("warehouses")
        unit, created = UnitOfMeasure.objects.get_or_create(
            company=self.company,
            code="t",
            defaults={"name": "тонна", "created_by": self.actor, "updated_by": self.actor},
        )
        if created:
            self._bump("units_of_measure")
        category, created = MaterialCategory.objects.get_or_create(
            company=self.company,
            code=f"{DEMO_PREFIX}MC-01",
            defaults={
                "name": "Металл ва арматура",
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("material_categories")
        material, created = Material.objects.get_or_create(
            company=self.company,
            sku=f"{DEMO_PREFIX}MAT-001",
            defaults={
                "name": "Арматураи A500C Ø12",
                "base_unit": unit,
                "category": category,
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("materials")
        return warehouse, unit, material

    def _supplier(self):
        from apps.procurement.models_suppliers import Supplier

        supplier = (
            Supplier.objects.for_company(self.company)
            .filter(status=Supplier.Status.APPROVED)
            .order_by("legal_name")
            .first()
        )
        if supplier is None:  # pragma: no cover — вобастагии эълоншуда набуд
            raise RuntimeError(
                "Таъминкунанда нест. Аввал давонед: manage.py seed_project_finance --demo"
            )
        return supplier

    def _seed_purchase_orders(self) -> None:
        """PO-и ИССUED бо ҷадвали таҳвили ГУЗАШТА → ``orders_overdue``.

        Занҷири пурраи расмӣ: ``create → submit → approve → issue``. Танҳо
        ``issued``/``partially_delivered`` ба ``OVERDUE_PO_STATUSES`` мераванд,
        бинобар ин PO-и ``draft`` намоишро намесохт.
        """
        from apps.procurement import services_orders
        from apps.procurement.models_orders import DeliverySchedule

        warehouse, unit, material = self._procurement_catalog()
        supplier = self._supplier()
        for code, count in PURCHASE_ORDER_SPECS:
            project = self.projects[code]
            for index in range(count):
                order = services_orders.create_purchase_order(
                    self.company,
                    actor=self.actor,
                    supplier=supplier,
                    project=project,
                    warehouse=warehouse,
                    currency=CURRENCY,
                    lines=[
                        {
                            "material": material,
                            "quantity": Decimal("12.000"),
                            "unit": unit,
                            "unit_price": Decimal("9800.00"),
                        }
                    ],
                )
                services_orders.submit_order(order, membership=self.author)
                services_orders.approve_order(
                    order, membership=self.approver, reason="Фармоиши намоишӣ тасдиқ шуд."
                )
                services_orders.issue_order(order, membership=self.approver)
                DeliverySchedule.objects.create(
                    company=self.company,
                    order=order,
                    expected_date=self._day(14 + index * 3),
                    note="Мӯҳлати таҳвил гузашт (намоишӣ).",
                    created_by=self.actor,
                    updated_by=self.actor,
                )
                self._bump("purchase_orders")
                self._bump("delivery_schedules")

    # --- қистҳои муштарӣ -----------------------------------------------------
    def _ensure_unit(self, project: Project, number: str):
        """Бино + ошёна + квартира — луғати Phase 2 (ниг. истисноҳо)."""
        from apps.properties.models import Building, Floor, Unit

        building, created = Building.objects.get_or_create(
            company=self.company,
            project=project,
            code=f"{project.code}-B1",
            defaults={
                "name": "Блоки 1",
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("buildings")
        # ``Floor`` майдони ``created_by`` НАДОРАД — он сатри сохтории соф аст.
        _floor, created = Floor.objects.get_or_create(
            company=self.company,
            building=building,
            number=1,
            defaults={"floor_type": Floor.FloorType.RESIDENTIAL},
        )
        if created:
            self._bump("floors")
        existing = (
            Unit.objects.for_company(self.company).filter(building=building, number=number).first()
        )
        if existing is not None:
            return existing
        area = Decimal("72.50")
        # ``default_price_per_m2`` дар модел ``null=True`` аст — лоиҳаи бегона
        # метавонад онро надошта бошад, бинобар ин фолбэки ошкор.
        price_per_m2 = project.default_price_per_m2 or Decimal("6500.00")
        base_price = (area * price_per_m2).quantize(Decimal("0.01"))
        unit = Unit.objects.create(
            company=self.company,
            project=project,
            building=building,
            number=number,
            floor_number=1,
            position=1,
            rooms=3,
            status=Unit.Status.SOLD,
            total_area=area,
            currency=CURRENCY,
            price_per_m2=price_per_m2,
            base_price=base_price,
            current_price=base_price,
            created_by=self.actor,
            updated_by=self.actor,
        )
        self._bump("units")
        return unit

    def _seed_receivables(self) -> None:
        """Муштарӣ → объект → нақшаи қистҳо → ҷадвал (ҳама аз сервисҳои Phase 9).

        Ҳисоби ПОРТАЛ (даъват/фаъолсозӣ) қасдан сохта намешавад: ин ҷо ҳадаф
        ҷамъбасти ҚАРЗ аст, на раванди вуруди муштарӣ — онро ``seed_portal``
        аллакай пурра нишон медиҳад.
        """
        from apps.crm.services_contacts import create_contact
        from apps.portal import services_customer, services_installment, services_property
        from apps.portal.models_installment import InstallmentFrequency
        from apps.portal.models_property import PropertyLinkStatus

        for index, (code, first_name, last_name, total, count, overdue) in enumerate(
            RECEIVABLE_SPECS
        ):
            project = self.projects[code]
            unit = self._ensure_unit(project, f"{index + 1:02d}1")
            contact = create_contact(
                company=self.company,
                data={
                    "contact_type": "person",
                    "first_name": first_name,
                    "last_name": last_name,
                    "email": f"exec-buyer{index + 1}@demo.buildhub.local",
                    # Телефон ҚАСДАН холист — ҳеҷ PII-и воқеӣ.
                    "primary_phone": "",
                    "city": "Душанбе",
                    "personal_data_consent": True,
                },
                actor=self.actor,
            )
            self._bump("contacts")
            customer = services_customer.create_customer(
                company=self.company,
                contact=contact,
                actor=self.actor,
                notes="Харидори намоишии Phase 10.",
            )
            self._bump("customers")
            link = services_property.link_property(
                company=self.company, customer=customer, unit=unit, actor=self.actor
            )
            for to_status in (
                PropertyLinkStatus.CONTRACT_PENDING,
                PropertyLinkStatus.CONTRACTED,
                PropertyLinkStatus.ACTIVE,
            ):
                link = services_property.transition_property(
                    link=link,
                    to_status=to_status,
                    expected_version=link.row_version,
                    actor=self.actor,
                )
            self._bump("customer_properties")

            plan = services_installment.create_plan(
                company=self.company,
                customer=customer,
                property=link,
                total_amount=Decimal(total),
                currency=CURRENCY,
                frequency=InstallmentFrequency.MONTHLY,
                note="Нақшаи намоишии Phase 10.",
                actor=self.actor,
            )
            # Аввалин мӯҳлат ``overdue`` моҳ пеш → маҳз ҳамон қадар сатр
            # ``overdue`` мешавад; агар ``overdue=0`` — ҳама дар оянда.
            first_due = services_installment.add_months(
                self.today.replace(day=1), -overdue if overdue else 1
            )
            plan = services_installment.generate_schedule(
                plan=plan,
                count=count,
                first_due_date=first_due,
                expected_version=plan.row_version,
                actor=self.actor,
            )
            plan = services_installment.activate_plan(
                plan=plan, expected_version=plan.row_version, actor=self.actor
            )
            services_installment.refresh_item_statuses(plan, today=self.today)
            self._bump("installment_plans")
            self._bump("installment_items", count)

    # --- қувваи корӣ ---------------------------------------------------------
    def _seed_critical_crew(self) -> None:
        """Бригадаи лоиҳаи C бе ҳозирӣ → ``presence_ratio = 0`` → критикӣ.

        Кормандони МАВҶУД (аз ``seed_workforce``) истифода мешаванд — рӯйхати
        нави корманд сохта НАМЕШАВАД. Танҳо онҳое гирифта мешаванд, ки
        таъиноти фаъол надоранд, вагарна ``check_capacity`` 100%-ро мешикаст.
        """
        from apps.workforce import services_assignment
        from apps.workforce.models_assignment import AssignmentStatus, WorkerAssignment
        from apps.workforce.models_worker import WorkerProfile

        busy = set(
            WorkerAssignment.objects.for_company(self.company)
            .exclude(status__in=(AssignmentStatus.CANCELLED, AssignmentStatus.COMPLETED))
            .values_list("worker_id", flat=True)
        )
        workers = [
            worker
            for worker in WorkerProfile.objects.for_company(self.company)
            .filter(status=WorkerProfile.Status.ACTIVE)
            .order_by("worker_number")
            if worker.pk not in busy
        ][:CRITICAL_CREW_SIZE]
        project = self.projects[SCENARIO_C]
        for worker in workers:
            assignment = services_assignment.create_worker_assignment(
                self.company,
                membership=self.author,
                worker=worker,
                project=project,
                start_date=self._day(30),
                allocation_percent=100,
            )
            services_assignment.worker_assignment_transition(
                assignment, AssignmentStatus.ACTIVE, membership=self.author
            )
            self._bump("worker_assignments")

    # --- scope-и мудири лоиҳа ------------------------------------------------
    def _assign_manager_to_project(self) -> None:
        """ТАНҲО ЯК лоиҳа (§154): ``pm@`` бояд A ва C-ро НАБИНАД."""
        project = self.projects[SCENARIO_B]
        _row, created = ConstructionRoleAssignment.objects.get_or_create(
            company=self.company,
            project=project,
            user=self.manager,
            role=ConstructionRoleAssignment.Role.PROJECT_MANAGER,
            defaults={
                "is_primary": True,
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("role_assignments")

    # =========================================================================
    # Портфелҳо
    # =========================================================================
    def _seed_portfolios(self) -> None:
        for sort_order, (code, name, description, project_codes) in enumerate(PORTFOLIOS):
            portfolio = services_portfolio.create_portfolio(
                company=self.company,
                actor=self.actor,
                membership=self.author,
                name=name,
                code=code,
                description=description,
                # ``manager`` КОРБАР аст, на узвият (``_check_manager_tenant``
                # худаш узвияти фаъоли ҳамон ширкатро талаб мекунад).
                manager=self.actor,
                sort_order=sort_order * 10,
            )
            self.portfolios[code] = portfolio
            self._bump("portfolios")
            for project_code in project_codes:
                project = self._project_by_code(project_code)
                if project is None:
                    continue
                services_portfolio.add_project(
                    portfolio=portfolio,
                    project=project,
                    actor=self.actor,
                    membership=self.author,
                    note="Тақсимоти намоишии Phase 10.",
                )
                self._bump("portfolio_memberships")

    def _project_by_code(self, code: str) -> Project | None:
        if code in self.projects:
            return self.projects[code]
        project = Project.objects.filter(company=self.company, code=code).first()
        if project is not None:
            self.projects[code] = project
        return project

    # =========================================================================
    # Ҳадафҳои KPI
    # =========================================================================
    def _seed_kpi_targets(self) -> None:
        """Ҳадафҳои сатҳи ширкат.

        ``ExecutiveKPITarget`` сервиси сохтан надорад (view-и расмӣ
        ``ModelViewSet`` аст), вале дарвозаи ВАЛИДАТСИЯ ҳамон аст:
        ``services_kpi.validate_target_payload`` коди бегона ва KPI-и
        ``informational``-ро рад мекунад.
        """
        effective_from = self._day(90)
        for kpi_code, target, warning, critical, note in KPI_TARGETS:
            services_kpi.validate_target_payload(kpi_code)
            ExecutiveKPITarget.objects.create(
                company=self.company,
                kpi_code=kpi_code,
                project=None,
                portfolio=None,
                target_value=Decimal(target),
                warning_threshold=Decimal(warning),
                critical_threshold=Decimal(critical),
                effective_from=effective_from,
                note=note,
                created_by=self.actor,
                updated_by=self.actor,
            )
            self._bump("kpi_targets")

    # =========================================================================
    # Хатарҳо
    # =========================================================================
    def _seed_risks(self) -> None:
        services_risk.ensure_system_categories(self.company)
        for key, category_code, probability, impact, title, project_code, restricted in RISK_SPECS:
            project = self._project_by_code(project_code) if project_code else None
            risk = services_risk.create_risk(
                company=self.company,
                actor=self.actor,
                membership=self.author,
                title=title,
                category=services_risk.resolve_category(self.company, category_code),
                probability=probability,
                impact=impact,
                description="Хатари намоишии Phase 10 — маълумоти воқеӣ нест.",
                project=project,
                owner=self.actor,
                identified_at=self._day(45),
                review_date=self.today + dt.timedelta(days=15),
                due_date=self.today + dt.timedelta(days=60),
                visibility=(RiskVisibility.RESTRICTED if restricted else RiskVisibility.NORMAL),
            )
            self.risks[key] = risk
            self._bump("risks")
            self._bump("risk_assessments")  # ``create_risk`` баҳои аввалро месозад

        self._seed_risk_flow()
        self._seed_mitigations()
        self._seed_reassessments()
        self._seed_system_risks()

    def _seed_risk_flow(self) -> None:
        for key, chain in RISK_FLOW.items():
            risk = self.risks[key]
            for to_status in chain:
                risk = services_risk.transition_risk(
                    risk=risk,
                    to_status=to_status,
                    actor=self.actor,
                    membership=self.author,
                    reason="Гузариши намоишии Phase 10.",
                )
            self.risks[key] = risk

    def _seed_mitigations(self) -> None:
        for key, action, status, progress in MITIGATION_SPECS:
            services_risk.create_mitigation(
                risk=self.risks[key],
                actor=self.actor,
                membership=self.author,
                action=action,
                owner=self.actor,
                due_date=self.today + dt.timedelta(days=30),
                status=status,
                progress_percent=progress,
            )
            self._bump("mitigations")

    def _seed_reassessments(self) -> None:
        """``assess_risk`` → ``RiskAssessment`` + ``RiskReview`` дар як транзаксия."""
        for key, probability, impact, comment in REASSESS_SPECS:
            risk = services_risk.assess_risk(
                risk=self.risks[key],
                probability=probability,
                impact=impact,
                actor=self.actor,
                membership=self.author,
                comment=comment,
            )
            self.risks[key] = risk
            self._bump("risk_assessments")
            self._bump("risk_reviews")

    def _seed_system_risks(self) -> None:
        """Хатари ХУДКОР аз қоидаҳои §54 — ва намоиши идемпотентии он.

        ``suggest_system_risks`` дуюм бор ҳамон хатарро ТАКРОР намесозад
        (constraint-и ``uq_executive_risk_system_rule`` + санҷиши кушода).
        Даъвати дуюм маҳз барои ҳамин ин ҷост — он бояд рӯйхати ХОЛӢ диҳад.
        """
        query = services_alert.system_query(self.company)
        created = services_risk.suggest_system_risks(
            query, actor=self.actor, membership=self.author
        )
        self._bump("system_risks", len(created))
        repeat = services_risk.suggest_system_risks(query, actor=self.actor, membership=self.author)
        if repeat:  # pragma: no cover — идемпотентӣ шикаст
            raise RuntimeError("suggest_system_risks идемпотентӣ нест: иҷрои дуюм сатри нав дод.")

    # =========================================================================
    # Огоҳиҳо
    # =========================================================================
    def _seed_alert_rules(self) -> None:
        """Қоидаҳо — конфигуратсия; метрика аз реестри САФЕД тасдиқ мешавад."""
        for code, name, category, metric, operator, threshold, severity, auto in ALERT_RULES:
            services_alert.validate_metric(metric)
            ExecutiveAlertRule.objects.create(
                company=self.company,
                code=code,
                name=name,
                description="Қоидаи намоишии Phase 10.",
                category=category,
                metric=metric,
                operator=operator,
                threshold=Decimal(threshold),
                severity=severity,
                is_active=True,
                auto_resolve=auto,
                cooldown_hours=12,
                created_by=self.actor,
                updated_by=self.actor,
            )
            self._bump("alert_rules")

    def _seed_alerts(self) -> None:
        """Огоҳиҳо ВОҚЕАН аз ``evaluate_rules`` таваллуд мешаванд.

        Ҳеҷ огоҳии «дастнавис» бо ``objects.create`` нест: танҳо ин роҳ
        ``fingerprint``, ``occurrence_count``, ``metric_value`` ва таъиноти
        ``rule``-ро дуруст мегузорад. Иҷрои ДУЮМ қасдан аст — он нишон
        медиҳад, ки дедупликатсия кор мекунад (``updated``, на ``created``).
        """
        first = services_alert.evaluate_rules(self.company)
        second = services_alert.evaluate_rules(self.company)
        self._bump("alerts", first["created"])
        self.counts["alert_updates"] = second["updated"]
        if second["created"]:  # pragma: no cover — дедупликатсия шикаст
            raise RuntimeError("evaluate_rules идемпотентӣ нест: иҷрои дуюм огоҳии нав сохт.")
        self._seed_manual_alerts()
        self._seed_alert_lifecycle()

    def _seed_manual_alerts(self) -> None:
        """Ду огоҳии ДАСТӢ, ки ба хатари воқеӣ ишора мекунанд (§132)."""
        for key, category, severity, title_key in (
            (
                "litigation",
                AlertCategory.COMPLIANCE,
                AlertSeverity.HIGH,
                "executive.alert.manual.legal_review",
            ),
            (
                "safety",
                AlertCategory.WORKFORCE,
                AlertSeverity.CRITICAL,
                "executive.alert.manual.safety_stop",
            ),
        ):
            risk = self.risks[key]
            services_alert.create_manual_alert(
                company=self.company,
                actor=self.actor,
                membership=self.author,
                category=category,
                severity=severity,
                title_key=title_key,
                detail={"risk_exposure": risk.exposure, "risk_level": risk.level},
                project=risk.project,
                source_type="risk",
                source_id=str(risk.pk),
            )
            self._bump("manual_alerts")

    def _seed_alert_lifecycle(self) -> None:
        """Якчанд огоҳӣ ба ``acknowledged``/``resolved`` бурда мешавад.

        Бе ин Inbox ҳамеша танҳо ``open`` медид ва филтри ҳолат дар UI
        санҷиднашуда мемонд. Гузаришҳо аз матритсаи ``ALERT_TRANSITIONS``
        мераванд: ``open → acknowledged → in_progress → resolved``.
        """
        alerts = list(
            ExecutiveAlert.objects.for_company(self.company)
            .filter(status=AlertStatus.OPEN)
            .order_by("first_seen_at", "fingerprint")
        )
        for alert in alerts[:3]:
            services_alert.acknowledge_alert(
                alert=alert,
                actor=self.actor,
                membership=self.author,
                note="Дида шуд (намоишӣ).",
            )
            self._bump("alerts_acknowledged")
        for alert in alerts[3:5]:
            services_alert.acknowledge_alert(
                alert=alert, actor=self.actor, membership=self.author, note="Дар кор."
            )
            services_alert.transition_alert(
                alert=alert,
                to_status=AlertStatus.IN_PROGRESS,
                actor=self.actor,
                membership=self.author,
            )
            services_alert.resolve_alert(
                alert=alert,
                actor=self.actor,
                membership=self.author,
                reason="Мушкил бартараф шуд (намоишӣ).",
            )
            self._bump("alerts_resolved")

    # =========================================================================
    # Saved views
    # =========================================================================
    def _seed_saved_views(self) -> None:
        for slug, name, scope, route, filters in SAVED_VIEWS:
            ExecutiveSavedView.objects.create(
                company=self.company,
                user=self.actor,
                name=name,
                slug=slug,
                scope=scope,
                filters=filters,
                route=route,
                created_by=self.actor,
                updated_by=self.actor,
            )
            self._bump("saved_views")

    # =========================================================================
    # Суратҳои таърихӣ
    # =========================================================================
    def _seed_snapshots(self) -> None:
        """Як сурат ба ҳар рӯзи гузашта — бе онҳо ``/executive/trends`` холист.

        ``capture_executive_snapshots`` ҳисобро ҳамеша аз ҳолати ҶОРИИ база
        мебарорад ва онро бо санаи ``as_of`` мемӯҳр мезанад. Яъне графики
        намоишӣ ҳамвор аст, вале ВОҚЕӢ: ҳар нуқта аз ҳамон муҳаррики
        ``project_kpi_rows`` омадааст, на аз рақами тасодуфӣ. Сатри рӯзи
        ГУЗАШТА дигар ҳеҷ гоҳ бознависӣ намешавад (``_upsert``).
        """
        total = 0
        for offset in range(self.snapshot_days, -1, -1):
            saved = services_trends.capture_executive_snapshots(
                self.company, as_of=self._day(offset), actor=self.actor
            )
            total += len(saved)
        self._bump("executive_snapshots", total)

    # =========================================================================
    # Саломатӣ — санҷиши ниҳоии «сенарияҳо воқеан фарқ мекунанд»
    # =========================================================================
    def _collect_health(self) -> dict[str, str]:
        """Саломатии ҳар лоиҳа аз ``services_health.project_health``.

        Ҷадвали алоҳидаи «саломатӣ» вуҷуд надорад — он ҳангоми ХОНИШ ҳисоб
        мешавад (``ProjectHealthOverride`` танҳо қарори ДАСТИРО нигоҳ медорад).
        Бинобар ин ин ҷо ҳеҷ чиз навишта намешавад: сид натиҷаро ҲИСОБ карда
        дар вуруд нишон медиҳад, то нофаҳмии «чаро ҳама сабз» набошад.
        """
        from apps.executive import services_engine as engine

        query = services_alert.system_query(self.company)
        overrides = services_health.override_map(self.company, None)
        result: dict[str, str] = {}
        for row in engine.project_kpi_rows(query):
            health = services_health.project_health(
                query, row, override=overrides.get(str(row["project_id"]))
            )
            result[str(row.get("project_code") or row["project_id"])] = health["status"]
        self.health = result
        return result

    # =========================================================================
    # Ҳисобот
    # =========================================================================
    def _report(self, manager_password: str) -> None:
        labels: tuple[tuple[str, str], ...] = (
            ("users", "Корбарони нав"),
            ("memberships", "Узвиятҳо"),
            ("projects", "Лоиҳаҳои намоишӣ"),
            ("wbs_nodes", "Гиреҳҳои WBS"),
            ("budgets", "Буҷетҳои тасдиқшуда"),
            ("cost_transactions", "Сатрҳои хароҷоти воқеӣ"),
            ("progress_updates", "Эълонҳои пешрафт"),
            ("progress_snapshots", "Суратҳои пешрафт"),
            ("locations", "Ҷойгиршавиҳо"),
            ("defects", "Нуқсҳо"),
            ("warehouses", "Анборҳо"),
            ("units_of_measure", "Воҳидҳои ченак"),
            ("material_categories", "Категорияҳои масолеҳ"),
            ("materials", "Масолеҳ"),
            ("purchase_orders", "Фармоишҳои харид"),
            ("delivery_schedules", "Ҷадвалҳои таҳвил"),
            ("buildings", "Биноҳо"),
            ("floors", "Ошёнаҳо"),
            ("units", "Квартираҳо"),
            ("contacts", "Контактҳои CRM"),
            ("customers", "Муштариён"),
            ("customer_properties", "Алоқаи муштарӣ ↔ объект"),
            ("installment_plans", "Нақшаҳои қистӣ"),
            ("installment_items", "Сатрҳои ҷадвали қист"),
            ("worker_assignments", "Таъиноти кормандон"),
            ("role_assignments", "Нақшҳои сохтмонӣ"),
            ("portfolios", "Портфелҳо"),
            ("portfolio_memberships", "Лоиҳаҳо дар портфелҳо"),
            ("kpi_targets", "Ҳадафҳои KPI"),
            ("risks", "Хатарҳо (дастӣ)"),
            ("system_risks", "Хатарҳои худкор"),
            ("risk_assessments", "Баҳогузориҳои хатар"),
            ("risk_reviews", "Баррасиҳои хатар"),
            ("mitigations", "Чораҳои коҳиш"),
            ("alert_rules", "Қоидаҳои огоҳӣ"),
            ("alerts", "Огоҳиҳо (аз қоида)"),
            ("manual_alerts", "Огоҳиҳои дастӣ"),
            ("alerts_acknowledged", "Огоҳиҳои тасдиқшуда"),
            ("alerts_resolved", "Огоҳиҳои ҳалшуда"),
            ("saved_views", "Намудҳои нигоҳдошташуда"),
            ("executive_snapshots", "Суратҳои роҳбарият"),
        )
        self.stdout.write(self.style.SUCCESS("Маълумоти намоишии Phase 10 сохта шуд:"))
        for key, label in labels:
            value = self.counts.get(key, 0)
            if value:
                self.stdout.write(f"  {label}: {value}")
        total = sum(
            value
            for key, value in self.counts.items()
            if key not in {"alert_updates", "alerts_acknowledged", "alerts_resolved"}
        )
        self.stdout.write(self.style.SUCCESS(f"Ҳамагӣ объектҳои нав: {total}"))

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS("Саломатии лоиҳаҳо (ҳисобшуда):"))
        for code in sorted(self.health):
            self.stdout.write(f"  {code}: {self.health[code]}")

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS("Ҳисоби мудири лоиҳа (танҳо барои QA-и маҳаллӣ):"))
        self.stdout.write(f"  {MANAGER_EMAIL} / {manager_password} — нақш: {MANAGER_ROLE}")
        self.stdout.write(
            f"  Таъинот ТАНҲО ба {SCENARIO_B}: дар /executive ӯ бояд лоиҳаҳои "
            f"{SCENARIO_A} ва {SCENARIO_C}-ро НАБИНАД (§154)."
        )
