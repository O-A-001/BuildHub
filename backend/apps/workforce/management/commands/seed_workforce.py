"""Сиди ДЕТЕРМИНИСТӢ ва ИДЕМПОТЕНТИИ маълумоти намоишии workforce (Phase 8).

Истифода::

    python manage.py seed_workforce --demo
    python manage.py seed_workforce --demo --company-slug demo

Фармон дар ширкати намоишӣ занҷири ПУРРАи Phase 8-ро месозад::

    Луғатҳо (Trade/Skill/CertificationType/DocumentType/LeaveType/ShiftTemplate)
        -> 30 корманд (ҳолатҳои гуногун) -> сертификатҳо (expired/expiring_soon)
        -> пудратчиён (яке blocked) -> бригадаҳо бо бригадир
        -> таъинотҳо (50%+50%, foreman) -> бастҳо + ҳозирии 7 рӯз
        -> varaqaҳои корвақт -> изофакорӣ -> рухсатӣ (яке approved)
        -> ҳуҷҷатҳо (яке expired) -> safety induction -> SiteAccessRule

*** ЧАРО ҲАМА ЧИЗ ТАВАССУТИ СЕРВИСҲО ***

Ҳеҷ ``objects.create``-и хом барои амалиёти ДОМЕН нест: рақами корманд,
гузаришҳои ҳолат, иқтидори таъинот, дақиқаҳои ҳозирӣ, ҷамъи varaqa ва
таъсири рухсатӣ ба worker ҲАМА дар қабати ``services_*`` ҳисоб мешаванд —
сатри «аз паҳлӯ» намоишро аз рӯзи аввал носоз мекард (worker-и бе рақам,
attendance-и бе late_minutes, varaqaи бе ҷамъ). Истисноҳо ошкоранд ва айнан
роҳи расмии худи барномаанд:

* луғатҳо (Trade/Skill/CertificationType/WorkerDocumentType/LeaveType/
  ShiftTemplate) ва конфигуратсия (SiteAccessRule, QualificationRequirement)
  — сатри бе гардиши ҳолат; view-и онҳо низ ``serializer.save`` мекунад;
* сатрҳое, ки view-и расмиашон низ БЕ service месозад (WorkerCertification,
  WorkerDocument, SafetyInduction, WorkerSkill, WorkforceContractor, WorkTeam,
  OvertimeRequest, TimesheetEntry-и дастӣ) — сохтан ``objects.create`` аст,
  вале ҲАР гузариши минбаъда (verify/block/submit/approve) танҳо аз service.

*** ЧАРО ДУ КОРБАР ***

Ҷудоии вазифа ҳамон қоидаи Phase 5/6/7 аст: муаллифи varaqa худашро тасдиқ
карда наметавонад (``services_time.timesheet_transition``). Бинобар ин
муаллиф ``owner@demo.buildhub.local`` аст ва тасдиқкунанда
``approver@demo.buildhub.local`` — ҳарду дар ``seed_foundation --demo``
сохта мешаванд.

*** ИДЕМПОТЕНТӢ ***

Тамоми ``handle`` дар ЯК транзаксия аст — иҷрои қисман анҷомёфта вуҷуд
надорад. Дар оғоз пудратчии маркердор (``DEMO-WFC-001``) ҷустуҷӯ мешавад:
агар бошад, фармон «гузашт» мегӯяд ва ҲЕҶ чиз наменависад.

*** ВАҚТ ВА PII ***

Ҳамаи лаҳзаҳои check-in/out аз MOMENT-и симулятсияшудаи aware мераванд
(дарси марзи нимашаб — басти шабона санаи ОҒОЗро асос мегирад). Ҳеҷ PII-и
воқеӣ нест: номҳо сохтаи тоҷикианд, телефон/email/санаи таваллуд холӣ
мемонанд ва ҷамъбасти stdout танҳо ШУМОРАи объектҳоро мегӯяд.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.companies.models import Company
from apps.memberships.models import Membership
from apps.projects.models import Project
from apps.workforce import (
    services_assignment,
    services_attendance,
    services_org,
    services_qualification,
    services_safety,
    services_time,
    services_worker,
)
from apps.workforce.models_assignment import AssignmentStatus
from apps.workforce.models_attendance import (
    AttendanceSource,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
)
from apps.workforce.models_org import WorkforceContractor, WorkTeam, WorkTeamMember
from apps.workforce.models_qualification import (
    CertificationType,
    Skill,
    SkillLevel,
    Trade,
    WorkerCertification,
    WorkerSkill,
    WorkforceQualificationRequirement,
)
from apps.workforce.models_safety import (
    SafetyInduction,
    SiteAccessRule,
    WorkerDocument,
    WorkerDocumentType,
)
from apps.workforce.models_time import (
    LeaveKind,
    LeaveStatus,
    LeaveType,
    OvertimeRequest,
    OvertimeStatus,
    TimesheetEntry,
    TimesheetEntrySource,
    TimesheetStatus,
)
from apps.workforce.models_worker import WorkerProfile

# --- Маркерҳо ----------------------------------------------------------------
#: Маркери ягонаи «ин маълумот аз ҳамин сид аст»: пудратчиёнро ТАНҲО ҳамин
#: фармон месозад, бинобар ин мавҷудияти коди аввалаш далели иҷрои пешина аст
#: (лоиҳа ва кормандонро сидҳои дигар ҳам сохта метавонанд).
DEMO_PREFIX = "DEMO-"
DEMO_CONTRACTOR_CODE = f"{DEMO_PREFIX}WFC-001"

OWNER_EMAIL = "owner@demo.buildhub.local"
APPROVER_EMAIL = "approver@demo.buildhub.local"

DEFAULT_PROJECT_CODE = "PRJ-DEMO"

# --- Луғатҳо -----------------------------------------------------------------
#: (код, ном) — панҷ касби §99.
TRADES: tuple[tuple[str, str], ...] = (
    ("mason", "Хиштчин"),
    ("electrician", "Барқчӣ"),
    ("welder", "Кафшергар"),
    ("crane_operator", "Кранчӣ"),
    ("general_labor", "Коргари умумӣ"),
)

#: (код, ном, коди касб) — даҳ малака, ду малака ба ҳар касб.
SKILLS: tuple[tuple[str, str, str], ...] = (
    ("bricklaying", "Хиштчинии деворҳо", "mason"),
    ("plastering", "Андовакорӣ", "mason"),
    ("wiring", "Симкашии дохилӣ", "electrician"),
    ("panel_install", "Насби лавҳаҳои тақсимот", "electrician"),
    ("arc_welding", "Кафшери камонӣ", "welder"),
    ("gas_welding", "Кафшери газӣ", "welder"),
    ("tower_crane", "Идораи крани манора", "crane_operator"),
    ("rigging", "Стропалчигӣ", "crane_operator"),
    ("concrete_works", "Корҳои бетонӣ", "general_labor"),
    ("scaffolding", "Васли дербасту чӯбаст", "general_labor"),
)

#: (код, ном, requires_expiry, validity_months) — ҳашт навъи сертификат.
CERTIFICATION_TYPES: tuple[tuple[str, str, bool, int | None], ...] = (
    ("crane_license", "Литсензияи кранчӣ", True, 60),
    ("safety_induction", "Инструктажи бехатарӣ", True, 12),
    ("working_at_height", "Кор дар баландӣ", True, 24),
    ("electrical_safety", "Бехатарии барқӣ", True, 36),
    ("welding_cert", "Сертификати кафшергар", True, 36),
    ("first_aid", "Ёрии аввалияи тиббӣ", True, 24),
    ("forklift_license", "Литсензияи погрузчик", True, 60),
    ("confined_space", "Кор дар фазои маҳдуд", True, 12),
)

#: (код, ном, requires_expiry, required_for_site_access) — чор навъи ҳуҷҷат.
DOCUMENT_TYPES: tuple[tuple[str, str, bool, bool], ...] = (
    ("passport", "Шиноснома", False, False),
    ("work_permit", "Иҷозати кор", True, True),
    ("contract", "Шартномаи меҳнатӣ", False, False),
    ("medical_fitness", "Хулосаи тиббӣ", True, True),
)

#: (код, ном, навъ, квотаи рӯз).
LEAVE_TYPES: tuple[tuple[str, str, str, int | None], ...] = (
    ("annual", "Рухсатии меҳнатӣ", LeaveKind.ANNUAL, 24),
    ("sick", "Рухсатии беморӣ", LeaveKind.SICK, 10),
    ("unpaid", "Рухсатии бемузд", LeaveKind.UNPAID, None),
)

#: калид -> (ном, оғоз, анҷом, танаффус, аз нимашаб мегузарад, grace).
SHIFT_TEMPLATES: dict[str, tuple[str, dt.time, dt.time, int, bool, int]] = {
    "day": (f"{DEMO_PREFIX}Басти рӯзона", dt.time(8, 0), dt.time(17, 0), 60, False, 15),
    "night": (f"{DEMO_PREFIX}Басти шабона", dt.time(20, 0), dt.time(5, 0), 30, True, 15),
    "half": (f"{DEMO_PREFIX}Ним рӯз", dt.time(8, 0), dt.time(12, 0), 0, False, 10),
    "custom": (f"{DEMO_PREFIX}Басти махсус", dt.time(10, 0), dt.time(19, 0), 45, False, 5),
}

# --- Кормандон ---------------------------------------------------------------
#: Номҳои СОХТАи тоҷикӣ (ҳеҷ шахси воқеӣ дар назар нест). 15×10 бо ҲКК=30
#: маҳз 30 ҷуфти беназир медиҳад: (i % 15, i % 10).
FIRST_NAMES: tuple[str, ...] = (
    "Фирдавс",
    "Баҳром",
    "Далер",
    "Шерзод",
    "Сӯҳроб",
    "Манучеҳр",
    "Исфандиёр",
    "Ромиш",
    "Парвиз",
    "Хуршед",
    "Ҷамшед",
    "Комрон",
    "Раҳмон",
    "Умед",
    "Насим",
)
LAST_NAMES: tuple[str, ...] = (
    "Раҳимзода",
    "Каримзода",
    "Шарифзода",
    "Азизӣ",
    "Насриддинзода",
    "Юсуфзода",
    "Собирзода",
    "Қодирӣ",
    "Маҳмадзода",
    "Олимзода",
)

WORKER_COUNT = 30
#: Се навъи асосии §99 давр мезанад: employee/contract_worker/subcontractor.
EMPLOYMENT_CYCLE: tuple[str, ...] = (
    WorkerProfile.EmploymentType.EMPLOYEE,
    WorkerProfile.EmploymentType.CONTRACT_WORKER,
    WorkerProfile.EmploymentType.SUBCONTRACTOR_WORKER,
)
#: Индексҳои ҳолатҳои махсус (боқимонда фаъол мешаванд).
SUSPENDED_IDX = (22, 23)
DRAFT_IDX = (28, 29)
#: W5 бо рухсатии ТАСДИҚШУДА ба on_leave меравад (роҳи расмӣ, на transition-и дастӣ).
ON_LEAVE_IDX = 5
#: W3 — кранчӣ бо литсензияи МӮҲЛАТГУЗАШТА (таъинот намегирад, дастрасӣ баста).
EXPIRED_CERT_IDX = 3
#: W0 — бригадир (foreman): дар таъиноти дигарон supervisor аст.
FOREMAN_IDX = 0

#: (idx, коди сертификат, рӯзи додан, рӯзи гузаштан, тасдиқ шавад?) — 20 сатр.
#: Сатри 1 EXPIRED (кранчӣ), сатри 2 EXPIRING_SOON (+10 рӯз, тасдиқшуда).
CERTIFICATION_SPECS: tuple[tuple[int, str, int, int, bool], ...] = (
    (3, "crane_license", -2000, -30, False),
    (8, "crane_license", -1700, 10, True),
    (0, "safety_induction", -100, 265, True),
    (0, "working_at_height", -200, 500, True),
    (1, "safety_induction", -90, 275, True),
    (1, "electrical_safety", -400, 330, True),
    (2, "welding_cert", -300, 430, True),
    (2, "first_aid", -100, 265, False),
    (4, "safety_induction", -80, 285, True),
    (5, "first_aid", -150, 215, True),
    (6, "electrical_safety", -365, 365, True),
    (6, "safety_induction", -60, 305, True),
    (7, "first_aid", -30, 335, False),
    (9, "forklift_license", -700, 1100, True),
    (10, "confined_space", -100, 265, False),
    (11, "welding_cert", -500, 230, True),
    (12, "working_at_height", -400, 330, False),
    (13, "safety_induction", -45, 320, True),
    (14, "first_aid", -20, 345, False),
    (15, "forklift_license", -900, 900, False),
)

#: (idx, коди малака, сатҳ, тасдиқшуда?) — малакаҳои кормандон.
WORKER_SKILL_SPECS: tuple[tuple[int, str, str, bool], ...] = (
    (0, "bricklaying", SkillLevel.ADVANCED, True),
    (0, "plastering", SkillLevel.INTERMEDIATE, False),
    (1, "wiring", SkillLevel.EXPERT, True),
    (1, "panel_install", SkillLevel.ADVANCED, False),
    (2, "arc_welding", SkillLevel.ADVANCED, True),
    (2, "gas_welding", SkillLevel.INTERMEDIATE, False),
    (8, "tower_crane", SkillLevel.ADVANCED, False),
    (9, "rigging", SkillLevel.INTERMEDIATE, False),
    (4, "concrete_works", SkillLevel.BEGINNER, False),
    (7, "scaffolding", SkillLevel.INTERMEDIATE, False),
)

#: (idx-и корманд, коди ҳуҷҷат, рӯзи додан, рӯзи гузаштан|None, тасдиқ?).
#: Сатри work_permit-и W4 EXPIRED аст (-10 рӯз) — талаби §99.
DOCUMENT_SPECS: tuple[tuple[int, str, int, int | None, bool], ...] = (
    (0, "passport", -3000, 1500, False),
    (0, "work_permit", -100, 265, True),
    (0, "medical_fitness", -50, 315, True),
    (0, "contract", -400, None, False),
    (4, "work_permit", -375, -10, False),
    (1, "passport", -2500, 2000, False),
    (5, "medical_fitness", -265, 100, False),
    (2, "work_permit", -115, 250, True),
)

#: (idx, allocation, коди касб|None, supervisor idx|None, ҳолати ниҳоӣ) — 20 таъинот.
#: W1 ду сатри 50%+50% дорад (иқтидор маҳз 100), supervisor-и чанд сатр W0 (foreman).
ASSIGNMENT_SPECS: tuple[tuple[int, int | None, str | None, int | None, str], ...] = (
    (0, None, "mason", None, AssignmentStatus.ACTIVE),
    (1, 50, None, FOREMAN_IDX, AssignmentStatus.ACTIVE),
    (1, 50, None, FOREMAN_IDX, AssignmentStatus.ACTIVE),
    (2, None, "welder", FOREMAN_IDX, AssignmentStatus.ACTIVE),
    (4, None, None, FOREMAN_IDX, AssignmentStatus.ACTIVE),
    (5, None, None, None, AssignmentStatus.ACTIVE),
    (6, None, None, None, AssignmentStatus.ACTIVE),
    (7, None, None, None, AssignmentStatus.ACTIVE),
    (9, 100, None, None, AssignmentStatus.ACTIVE),
    (10, None, "mason", None, AssignmentStatus.ACTIVE),
    (11, None, None, None, AssignmentStatus.ACTIVE),
    (12, None, None, None, AssignmentStatus.ACTIVE),
    (13, None, None, None, AssignmentStatus.ACTIVE),
    (14, None, None, None, AssignmentStatus.ACTIVE),
    (15, None, None, None, AssignmentStatus.PLANNED),
    (16, None, None, None, AssignmentStatus.PLANNED),
    (17, None, None, None, AssignmentStatus.PLANNED),
    (18, None, None, None, AssignmentStatus.PLANNED),
    (19, None, None, None, AssignmentStatus.COMPLETED),
    (20, None, None, None, AssignmentStatus.CANCELLED),
)

#: (код, ном, навъ, [idx-ҳои аъзо] — аввалаш бригадир).
TEAM_SPECS: tuple[tuple[str, str, str, tuple[int, ...]], ...] = (
    (f"{DEMO_PREFIX}BRG-01", "Бригадаи хиштчинӣ", WorkTeam.TeamType.BRIGADE, (0, 1, 2, 4)),
    (f"{DEMO_PREFIX}BRG-02", "Гурӯҳи барқчиён", WorkTeam.TeamType.CREW, (6, 7, 9)),
    (f"{DEMO_PREFIX}BRG-03", "Бригадаи кафшергарон", WorkTeam.TeamType.BRIGADE, (10, 11, 12)),
    (
        f"{DEMO_PREFIX}BRG-04",
        "Дастаи хизматрасонӣ",
        WorkTeam.TeamType.MAINTENANCE_TEAM,
        (13, 14, 15),
    ),
    (f"{DEMO_PREFIX}BRG-05", "Гурӯҳи назорат", WorkTeam.TeamType.INSPECTION_TEAM, (16, 17)),
)

#: (код, ном, ихтисос, [idx-ҳои link], blocked?) — се пудратчӣ, сеюм blocked.
#: Кормандони пудратчии blocked ҚАСДАН бе таъинотанд: дарвозаи
#: ensure_worker_contractors_usable таъиноти нави онҳоро 422 мекунад.
CONTRACTOR_SPECS: tuple[tuple[str, str, str, tuple[int, ...], bool], ...] = (
    (DEMO_CONTRACTOR_CODE, "ҶДММ «Сохтмонсервис»", "Корҳои умумисохтмонӣ", (10, 11), False),
    (f"{DEMO_PREFIX}WFC-002", "ҶДММ «Барқи Ваҳдат»", "Корҳои электромонтажӣ", (12, 13), False),
    (f"{DEMO_PREFIX}WFC-003", "ҶДММ «Пудратчии Шимол»", "Корҳои пардозӣ", (26, 27), True),
)


class Command(BaseCommand):
    help = "Сохтани маълумоти намоишии workforce (Phase 8) барои як ширкат."

    #: Контексти иҷро — дар ``handle`` пур мешавад ва то охири он зинда мемонад.
    company: Company
    author: Membership
    approver: Membership
    actor: Any
    project: Project
    today: dt.date
    counts: dict[str, int]
    workers: list[WorkerProfile]
    trades: dict[str, Trade]
    skills: dict[str, Skill]
    cert_types: dict[str, CertificationType]
    doc_types: dict[str, WorkerDocumentType]
    leave_types: dict[str, LeaveType]
    templates: dict[str, ShiftTemplate]

    def add_arguments(self, parser):
        parser.add_argument("--demo", action="store_true", help="Сохтани маълумоти намоишӣ")
        parser.add_argument("--company-slug", default="demo")
        parser.add_argument("--project-code", default=DEFAULT_PROJECT_CODE)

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
                self.style.WARNING("Маълумоти намоишии workforce аллакай мавҷуд аст — гузашт.")
            )
            return

        self.company = company
        self.author = author
        self.approver = approver
        self.actor = author.user
        self.today = timezone.localdate()
        self.counts = {}
        self.project = self._ensure_project(options["project_code"])
        self._seed()
        self._report()

    def _memberships(self, company):
        """Муаллиф ва тасдиқкунандаи ҷудогона — ниг. блоки «ДУ КОРБАР»."""
        active = Membership.objects.filter(company=company, status=Membership.Status.ACTIVE)
        approver = active.filter(user__email=APPROVER_EMAIL).first()
        author = active.filter(user__email=OWNER_EMAIL).first()
        if author is None:
            author = active.exclude(user__email=APPROVER_EMAIL).first()
        return author, approver

    def _already_seeded(self, company) -> bool:
        return (
            WorkforceContractor.objects.for_company(company)
            .filter(code=DEMO_CONTRACTOR_CODE)
            .exists()
        )

    def _bump(self, key: str, value: int = 1) -> None:
        self.counts[key] = self.counts.get(key, 0) + value

    # --- ёридиҳандаҳои вақт --------------------------------------------------
    def _day(self, offset: int) -> dt.date:
        """Санаи «offset рӯз пеш» — тамоми ҷадвали 7-рӯза аз ҳамин меравад."""
        return self.today - dt.timedelta(days=offset)

    @staticmethod
    def _at(day: dt.date, hour: int, minute: int = 0) -> dt.datetime:
        """MOMENT-и aware дар минтақаи ҷории лоиҳа (Asia/Dushanbe)."""
        return timezone.make_aware(dt.datetime.combine(day, dt.time(hour, minute)))

    # --- ҷараёни асосӣ -------------------------------------------------------
    def _seed(self) -> None:
        self._ensure_dictionaries()
        self._seed_workers()
        self._seed_worker_skills()
        self._seed_certifications()
        self._seed_qualification_requirements()
        self._seed_contractors()
        self._seed_teams()
        self._seed_assignments()
        self._seed_shifts_and_attendance()
        self._seed_leaves()  # пеш аз varaqaҳо: рухсатӣ attendance-ро тағйир медиҳад
        self._seed_timesheets()
        self._seed_overtime()
        self._seed_documents()
        self._seed_inductions()
        self._seed_site_access_rule()

    # --- луғатҳо -------------------------------------------------------------
    def _ensure_project(self, project_code: str) -> Project:
        """Лоиҳаи мавҷударо ТАКРОР истифода мебарад (PRJ-DEMO аз сидҳои дигар)."""
        project = Project.objects.filter(company=self.company, code=project_code).first()
        if project is not None:
            return project
        project = Project.objects.filter(company=self.company, status=Project.Status.ACTIVE).first()
        if project is not None:
            return project
        project = Project.objects.create(
            company=self.company,
            code=project_code,
            name="Demo Residence",
            status=Project.Status.ACTIVE,
            project_type=Project.Type.RESIDENTIAL,
            city="Душанбе",
            currency="TJS",
            created_by=self.actor,
            updated_by=self.actor,
        )
        self._bump("projects")
        return project

    def _ensure_dictionaries(self) -> None:
        """Луғатҳои tenant — конфигуратсия, бинобар ин ``get_or_create``."""
        base = {"created_by": self.actor, "updated_by": self.actor}
        self.trades = {}
        for code, name in TRADES:
            row, created = Trade.objects.get_or_create(
                company=self.company, code=code, defaults={"name": name, **base}
            )
            if created:
                self._bump("trades")
            self.trades[code] = row

        self.skills = {}
        for code, name, trade_code in SKILLS:
            row, created = Skill.objects.get_or_create(
                company=self.company,
                code=code,
                defaults={"name": name, "trade": self.trades[trade_code], **base},
            )
            if created:
                self._bump("skills")
            self.skills[code] = row

        self.cert_types = {}
        for code, name, requires_expiry, validity in CERTIFICATION_TYPES:
            row, created = CertificationType.objects.get_or_create(
                company=self.company,
                code=code,
                defaults={
                    "name": name,
                    "requires_expiry": requires_expiry,
                    "validity_months": validity,
                    **base,
                },
            )
            if created:
                self._bump("certification_types")
            self.cert_types[code] = row

        self.doc_types = {}
        for code, name, requires_expiry, for_site in DOCUMENT_TYPES:
            row, created = WorkerDocumentType.objects.get_or_create(
                company=self.company,
                code=code,
                defaults={
                    "name": name,
                    "requires_expiry": requires_expiry,
                    "required_for_site_access": for_site,
                    **base,
                },
            )
            if created:
                self._bump("document_types")
            self.doc_types[code] = row

        self.leave_types = {}
        for code, name, kind, quota in LEAVE_TYPES:
            row, created = LeaveType.objects.get_or_create(
                company=self.company,
                code=code,
                defaults={"name": name, "kind": kind, "quota_days": quota, **base},
            )
            if created:
                self._bump("leave_types")
            self.leave_types[code] = row

        self.templates = {}
        for key, (name, start, end, break_minutes, crosses, grace) in SHIFT_TEMPLATES.items():
            row, created = ShiftTemplate.objects.get_or_create(
                company=self.company,
                name=name,
                defaults={
                    "start_time": start,
                    "end_time": end,
                    "break_minutes": break_minutes,
                    "crosses_midnight": crosses,
                    "grace_minutes": grace,
                    **base,
                },
            )
            if created:
                self._bump("shift_templates")
            self.templates[key] = row

    # --- кормандон -----------------------------------------------------------
    def _seed_workers(self) -> None:
        """30 корманд аз ``create_worker`` (рақами autogen) + гузаришҳои расмӣ.

        Ҳолатҳо: аксарият active, ду suspended (бо сабаб — REASON_REQUIRED),
        ду draft; W5 баъдтар бо рухсатии ТАСДИҚШУДА on_leave мешавад — маҳз
        роҳи расмии ``approve_leave``, на transition-и дастӣ.
        """
        trade_codes = [code for code, _ in TRADES]
        self.workers = []
        for i in range(WORKER_COUNT):
            worker = services_worker.create_worker(
                self.company,
                actor=self.actor,
                first_name=FIRST_NAMES[i % len(FIRST_NAMES)],
                last_name=LAST_NAMES[i % len(LAST_NAMES)],
                employment_type=EMPLOYMENT_CYCLE[i % len(EMPLOYMENT_CYCLE)],
                hire_date=self.today - dt.timedelta(days=200 + i),
                primary_trade=self.trades[trade_codes[i % len(trade_codes)]],
                notes="Корманди намоишии Phase 8.",
            )
            self.workers.append(worker)
            self._bump("workers")

        for i, worker in enumerate(self.workers):
            if i in DRAFT_IDX:
                continue  # ду корманд ҚАСДАН draft мемонанд
            services_worker.transition(worker, WorkerProfile.Status.ACTIVE, membership=self.author)
        for i in SUSPENDED_IDX:
            services_worker.transition(
                self.workers[i],
                WorkerProfile.Status.SUSPENDED,
                membership=self.author,
                reason="Вайронкунии қоидаҳои бехатарӣ (намоишӣ).",
            )

    def _seed_worker_skills(self) -> None:
        """Малакаҳо: view-и расмӣ низ бе service месозад — сатри маълумотӣ."""
        now = timezone.now()
        for idx, skill_code, level, verified in WORKER_SKILL_SPECS:
            WorkerSkill.objects.create(
                company=self.company,
                worker=self.workers[idx],
                skill=self.skills[skill_code],
                level=level,
                verified=verified,
                verified_by=self.approver.user if verified else None,
                verified_at=now if verified else None,
                created_by=self.actor,
                updated_by=self.actor,
            )
            self._bump("worker_skills")

    def _seed_certifications(self) -> None:
        """20 сертификат; тасдиқ ТАНҲО аз ``verify_certification`` (approver).

        Сертификати EXPIRED тасдиқ НАМЕШАВАД — худи service инро 422 мекунад;
        статуси expired деривативӣ аст ва аз болои pending ҳам афзалият дорад.
        """
        for order, (idx, code, issued_off, expiry_off, verify) in enumerate(
            CERTIFICATION_SPECS, start=1
        ):
            certification = WorkerCertification.objects.create(
                company=self.company,
                worker=self.workers[idx],
                certification_type=self.cert_types[code],
                certificate_number=f"{DEMO_PREFIX}CRT-{order:04d}",
                issued_by="Маркази омӯзишии намоишӣ",
                issued_date=self.today + dt.timedelta(days=issued_off),
                expiry_date=self.today + dt.timedelta(days=expiry_off),
                created_by=self.actor,
                updated_by=self.actor,
            )
            if verify:
                services_qualification.verify_certification(certification, membership=self.approver)
            self._bump("certifications")

    def _seed_qualification_requirements(self) -> None:
        """Талаботи scope=TRADE: кранчӣ бе литсензияи амалкунанда кор намекунад.

        Маҳз ҳамин талабот W3-ро (литсензияи гузашта) дар worker_availability
        ба ``certification_block`` мебарад — бинобар ин W3 ҳеҷ таъинот намегирад.
        """
        _, created = WorkforceQualificationRequirement.objects.get_or_create(
            company=self.company,
            scope=WorkforceQualificationRequirement.Scope.TRADE,
            trade=self.trades["crane_operator"],
            required_certification_type=self.cert_types["crane_license"],
            defaults={"created_by": self.actor, "updated_by": self.actor},
        )
        if created:
            self._bump("qualification_requirements")

    # --- пудратчиён ва бригадаҳо --------------------------------------------
    def _seed_contractors(self) -> None:
        """3 пудратчӣ; link-ҳо ПЕШ аз блок — пудратчии blocked link намегирад."""
        for code, name, specialization, member_idx, blocked in CONTRACTOR_SPECS:
            contractor = WorkforceContractor.objects.create(
                company=self.company,
                code=code,
                name=name,
                specialization=specialization,
                created_by=self.actor,
                updated_by=self.actor,
            )
            self._bump("contractors")
            for idx in member_idx:
                services_org.link_worker(contractor, self.workers[idx], membership=self.author)
                self._bump("contractor_links")
            if blocked:
                services_org.contractor_transition(
                    contractor,
                    WorkforceContractor.Status.BLOCKED,
                    membership=self.approver,
                    reason="Қарордод бо сабаби қарздорӣ боздошта шуд (намоишӣ).",
                )
            else:
                services_org.contractor_transition(
                    contractor,
                    WorkforceContractor.Status.APPROVED,
                    membership=self.approver,
                )
        # Пудратчии аввал то ҳолати ФАЪОЛ бурда мешавад — намоиш ҳарду зинаро бинад.
        first = WorkforceContractor.objects.for_company(self.company).get(code=DEMO_CONTRACTOR_CODE)
        services_org.contractor_transition(
            first, WorkforceContractor.Status.ACTIVE, membership=self.approver
        )

    def _seed_teams(self) -> None:
        """5 бригада; аъзо аз ``add_member``, бригадир аз ``set_leader``."""
        for code, name, team_type, member_idx in TEAM_SPECS:
            team = WorkTeam.objects.create(
                company=self.company,
                code=code,
                name=name,
                team_type=team_type,
                project=self.project,
                created_by=self.actor,
                updated_by=self.actor,
            )
            self._bump("teams")
            leader = self.workers[member_idx[0]]
            for position, idx in enumerate(member_idx):
                services_org.add_member(
                    team,
                    self.workers[idx],
                    membership=self.author,
                    role=(
                        WorkTeamMember.Role.LEADER if position == 0 else WorkTeamMember.Role.MEMBER
                    ),
                    joined_at=self.today - dt.timedelta(days=90),
                    is_primary=position == 0,
                )
                self._bump("team_members")
            services_org.set_leader(team, leader, membership=self.author)

    # --- таъинотҳо -----------------------------------------------------------
    def _seed_assignments(self) -> None:
        """20 таъинот аз дарвозаи ``create_worker_assignment`` (иқтидор+тахассус).

        50%+50%-и W1 маҳз ҳадди иқтидорро (100) нишон медиҳад; фаъолсозӣ
        ре-валидатсияи пурраи service аст, completed/cancelled — гузариши расмӣ.
        """
        start = self.today - dt.timedelta(days=30)
        for idx, alloc, trade_code, supervisor_idx, final_status in ASSIGNMENT_SPECS:
            assignment = services_assignment.create_worker_assignment(
                self.company,
                membership=self.author,
                worker=self.workers[idx],
                project=self.project,
                trade=self.trades[trade_code] if trade_code else None,
                supervisor=self.workers[supervisor_idx] if supervisor_idx is not None else None,
                start_date=start,
                end_date=self.today + dt.timedelta(days=30) if alloc else None,
                allocation_percent=alloc,
            )
            self._bump("assignments")
            if final_status == AssignmentStatus.PLANNED:
                continue
            if final_status == AssignmentStatus.CANCELLED:
                services_assignment.worker_assignment_transition(
                    assignment,
                    AssignmentStatus.CANCELLED,
                    membership=self.author,
                    reason="Нақша тағйир ёфт (намоишӣ).",
                )
                continue
            services_assignment.worker_assignment_transition(
                assignment, AssignmentStatus.ACTIVE, membership=self.author
            )
            if final_status == AssignmentStatus.COMPLETED:
                services_assignment.worker_assignment_transition(
                    assignment,
                    AssignmentStatus.COMPLETED,
                    membership=self.author,
                    reason="Кор анҷом ёфт (намоишӣ).",
                )

    # --- бастҳо ва ҳозирӣ ----------------------------------------------------
    def _schedule(self, idx: int, template_key: str, day: dt.date) -> WorkShift:
        shift = services_attendance.schedule_shift(
            self.company,
            membership=self.author,
            worker=self.workers[idx],
            project=self.project,
            template=self.templates[template_key],
            date=day,
        )
        self._bump("shifts")
        return shift

    def _check_in_out(
        self,
        idx: int,
        shift: WorkShift,
        moment_in: dt.datetime,
        moment_out: dt.datetime | None,
        *,
        source: str = AttendanceSource.WEB,
    ) -> Any:
        """Check-in (+ihtiyoran check-out) бо MOMENT-и симулятсияшуда."""
        record = services_attendance.check_in(
            self.workers[idx],
            self.project,
            shift,
            source=source,
            membership=self.author,
            moment=moment_in,
        )
        self._bump("attendance")
        if moment_out is not None:
            record = services_attendance.check_out(
                self.workers[idx], self.project, membership=self.author, moment=moment_out
            )
        return record

    def _seed_shifts_and_attendance(self) -> None:
        """Ҳозирии 7 рӯзи охир — ҳамаи ҳолатҳои §99 дар як ҷадвали хурд.

        * W0: шаш рӯзи present + имрӯз check-in-и КУШОДА (ҳузур дар объект);
        * W1: present, вале рӯзи -3 дер (08:45, grace 15 -> late 30);
        * W2: рӯзи -2 ғоиб (``detect_absences``), рӯзи -1 present;
        * W4: рӯзи -1 check-out нест -> correction ба ``missing_checkout``;
        * W5: се рӯз кор — рӯзи -1 баъд аз тасдиқи рухсатӣ ``on_leave`` мешавад;
        * W6: басти ШАБОНА рӯзи -2 (санаи сабт = санаи ОҒОЗ, check-out фардо);
        * W7: ним рӯз — дирӯз пурра, имрӯз бо баромади барвақт (partial).
        """
        # W0 — шаш рӯзи пурра + имрӯз кушода.
        for offset in range(6, 0, -1):
            day = self._day(offset)
            shift = self._schedule(0, "day", day)
            self._check_in_out(0, shift, self._at(day, 7, 55), self._at(day, 17, 10))
        today_shift = self._schedule(0, "day", self.today)
        self._check_in_out(0, today_shift, self._at(self.today, 8, 0), None)

        # W1 — рӯзи -3 дермонӣ.
        for offset in range(6, 0, -1):
            day = self._day(offset)
            shift = self._schedule(1, "day", day)
            arrive = self._at(day, 8, 45) if offset == 3 else self._at(day, 7, 58)
            self._check_in_out(1, shift, arrive, self._at(day, 17, 0))

        # W2 — рӯзи -2 бастро мегирад, вале намеояд (поёнтар flag мешавад).
        self._schedule(2, "day", self._day(2))
        shift = self._schedule(2, "day", self._day(1))
        self._check_in_out(
            2,
            shift,
            self._at(self._day(1), 8, 2),
            self._at(self._day(1), 17, 0),
            source=AttendanceSource.SUPERVISOR,
        )

        # W4 — check-out фаромӯш шудааст.
        shift = self._schedule(4, "day", self._day(1))
        missing = self._check_in_out(4, shift, self._at(self._day(1), 8, 5), None)

        # W5 — се рӯзи кор пеш аз рухсатӣ.
        for offset in (3, 2, 1):
            day = self._day(offset)
            shift = self._schedule(5, "day", day)
            self._check_in_out(5, shift, self._at(day, 8, 0), self._at(day, 17, 0))

        # W6 — басти шабонаи аз нимашаб гузаранда: date = санаи ОҒОЗ (-2).
        night_day = self._day(2)
        shift = self._schedule(6, "night", night_day)
        self._check_in_out(6, shift, self._at(night_day, 20, 5), self._at(self._day(1), 5, 0))

        # W7 — ним рӯз: дирӯз пурра, имрӯз баромади барвақт (partial).
        shift = self._schedule(7, "half", self._day(1))
        self._check_in_out(7, shift, self._at(self._day(1), 8, 0), self._at(self._day(1), 12, 0))
        shift = self._schedule(7, "half", self.today)
        self._check_in_out(7, shift, self._at(self.today, 8, 0), self._at(self.today, 11, 30))

        # Ошкорсозии ғоибӣ барои рӯзи -2: танҳо W2 бе сабт мемонад.
        flagged = services_time.detect_absences(self.company, self._day(2), actor=self.actor)
        self._bump("attendance", len(flagged))

        # Ислоҳи расмӣ: сабти аслӣ ҲЕҶ ГОҲ бе AttendanceCorrection тағйир намеёбад.
        services_attendance.correct_attendance(
            missing,
            field="status",
            new_value=AttendanceStatus.MISSING_CHECKOUT,
            reason="Корманд check-out-ро сабт накард; супервайзер тафтиш кард.",
            membership=self.author,
        )
        self._bump("attendance_corrections")

    # --- рухсатӣ -------------------------------------------------------------
    def _seed_leaves(self) -> None:
        """3 дархост; тасдиқи W5 ҳам worker-ро on_leave мекунад, ҳам сабти
        ҳозирии рӯзи -1-ро — маҳз таъсироти расмии ``approve_leave``."""
        approved = services_time.create_leave_request(
            self.company,
            membership=self.author,
            worker=self.workers[ON_LEAVE_IDX],
            leave_type=self.leave_types["annual"],
            start_date=self._day(1),
            end_date=self.today + dt.timedelta(days=3),
            reason="Рухсатии меҳнатии намоишӣ.",
        )
        services_time.leave_transition(approved, LeaveStatus.SUBMITTED, membership=self.author)
        services_time.approve_leave(approved, membership=self.approver)
        self._bump("leave_requests")

        submitted = services_time.create_leave_request(
            self.company,
            membership=self.author,
            worker=self.workers[4],
            leave_type=self.leave_types["sick"],
            start_date=self.today + dt.timedelta(days=7),
            end_date=self.today + dt.timedelta(days=10),
            reason="Муоинаи тиббӣ.",
        )
        services_time.leave_transition(submitted, LeaveStatus.SUBMITTED, membership=self.author)
        self._bump("leave_requests")

        services_time.create_leave_request(
            self.company,
            membership=self.author,
            worker=self.workers[2],
            leave_type=self.leave_types["unpaid"],
            start_date=self.today + dt.timedelta(days=14),
            end_date=self.today + dt.timedelta(days=15),
            reason="Корҳои оилавӣ.",
        )
        self._bump("leave_requests")

    # --- корвақт ва изофакорӣ ------------------------------------------------
    def _seed_timesheets(self) -> None:
        """3 varaqa: генератсия аз attendance (draft), submitted, approved.

        Тасдиқ аз APPROVER аст — муаллиф худашро тасдиқ карда наметавонад
        (``timesheet_transition`` инро 403 мекунад). Сатри дастӣ айнан бо
        роҳи view меравад: ``validate_entry_rules`` -> create -> recompute.
        """
        period = (self._day(6), self._day(1))

        generated = services_time.create_timesheet(
            self.company,
            membership=self.author,
            worker=self.workers[0],
            period_start=period[0],
            period_end=period[1],
        )
        result = services_time.generate_from_attendance(generated, membership=self.author)
        self._bump("timesheets")
        self._bump("timesheet_entries", result["created"])

        submitted = services_time.create_timesheet(
            self.company,
            membership=self.author,
            worker=self.workers[1],
            period_start=period[0],
            period_end=period[1],
        )
        result = services_time.generate_from_attendance(submitted, membership=self.author)
        services_time.timesheet_transition(
            submitted, TimesheetStatus.SUBMITTED, membership=self.author
        )
        self._bump("timesheets")
        self._bump("timesheet_entries", result["created"])

        manual = services_time.create_timesheet(
            self.company,
            membership=self.author,
            worker=self.workers[9],
            period_start=period[0],
            period_end=period[1],
        )
        entry_day = self._day(3)
        services_time.validate_entry_rules(
            manual,
            date=entry_day,
            regular_minutes=480,
            overtime_minutes=0,
            project=self.project,
            source=TimesheetEntrySource.MANUAL,
        )
        TimesheetEntry.objects.create(
            company=self.company,
            timesheet=manual,
            date=entry_day,
            project=self.project,
            regular_minutes=480,
            overtime_minutes=0,
            source=TimesheetEntrySource.MANUAL,
            notes="Сатри дастии намоишӣ.",
            created_by=self.actor,
            updated_by=self.actor,
        )
        services_time.recompute_timesheet_totals(manual)
        services_time.timesheet_transition(
            manual, TimesheetStatus.SUBMITTED, membership=self.author
        )
        services_time.timesheet_transition(
            manual, TimesheetStatus.APPROVED, membership=self.approver
        )
        self._bump("timesheets")
        self._bump("timesheet_entries")

    def _seed_overtime(self) -> None:
        """2 дархост: яке аз approver ТАСДИҚШУДА, дигаре дар навбат."""
        specs = (
            (0, 3, 120, "Бетонрезии бетанаффус то анҷоми қолаб.", True),
            (1, 2, 90, "Насби лавҳаи тақсимот берун аз баст.", False),
        )
        for idx, day_offset, minutes, reason, approve in specs:
            overtime = OvertimeRequest.objects.create(
                company=self.company,
                worker=self.workers[idx],
                date=self._day(day_offset),
                minutes=minutes,
                reason=reason,
                created_by=self.actor,
                updated_by=self.actor,
            )
            services_time.overtime_transition(
                overtime, OvertimeStatus.SUBMITTED, membership=self.author
            )
            if approve:
                services_time.overtime_transition(
                    overtime, OvertimeStatus.APPROVED, membership=self.approver
                )
            self._bump("overtime_requests")

    # --- ҳуҷҷатҳо ва бехатарӣ ------------------------------------------------
    def _seed_documents(self) -> None:
        """Ҳуҷҷатҳо; тасдиқ ТАНҲО аз ``verify_document`` (approver).

        Ҳуҷҷати EXPIRED (work_permit-и W4) pending мемонад — verify-и он
        422 аст ва статуси деривативӣ худаш expired-ро медиҳад.
        """
        for order, (idx, code, issued_off, expiry_off, verify) in enumerate(
            DOCUMENT_SPECS, start=1
        ):
            document = WorkerDocument.objects.create(
                company=self.company,
                worker=self.workers[idx],
                document_type=self.doc_types[code],
                document_number=f"{DEMO_PREFIX}DOC-{order:04d}",
                issued_date=self.today + dt.timedelta(days=issued_off),
                expiry_date=(
                    self.today + dt.timedelta(days=expiry_off) if expiry_off is not None else None
                ),
                created_by=self.actor,
                updated_by=self.actor,
            )
            if verify:
                services_safety.verify_document(document, membership=self.approver)
            self._bump("worker_documents")

    def _seed_inductions(self) -> None:
        """5 safety induction дар лоиҳаи асосӣ (амал то +345 рӯз)."""
        completed = self._at(self.today - dt.timedelta(days=20), 9, 0)
        expires = self._at(self.today + dt.timedelta(days=345), 9, 0)
        for idx in (0, 1, 2, 6, 7):
            SafetyInduction.objects.create(
                company=self.company,
                worker=self.workers[idx],
                project=self.project,
                induction_type=SafetyInduction.InductionType.SITE_INDUCTION,
                completed_at=completed,
                expires_at=expires,
                trainer="Муҳандиси бехатарии намоишӣ",
                created_by=self.actor,
                updated_by=self.actor,
            )
            self._bump("safety_inductions")

    def _seed_site_access_rule(self) -> None:
        """Қоидаи дастрасӣ: induction + сертификат + ҳуҷҷат — ва санҷиши зинда.

        W0 (таъинот+induction+сертификат+ҳуҷҷатҳо) бояд ALLOWED бошад, W3
        (кранчии литсензияаш гузашта, бе таъинот) — BLOCKED; натиҷа дар
        ҷамъбаст меравад, то намоиш ҳарду ҷавобро дошта бошад.
        """
        rule, created = SiteAccessRule.objects.get_or_create(
            company=self.company,
            project=self.project,
            defaults={
                "require_active_assignment": True,
                "require_safety_induction": True,
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("site_access_rules")
        rule.required_certification_types.add(self.cert_types["safety_induction"])
        rule.required_document_types.add(self.doc_types["work_permit"])

        moment = self._at(self.today, 12, 0)
        allowed = services_safety.evaluate_site_access(
            self.workers[FOREMAN_IDX], self.project, moment=moment
        )
        blocked = services_safety.evaluate_site_access(
            self.workers[EXPIRED_CERT_IDX], self.project, moment=moment
        )
        self.counts["site_access_allowed"] = int(allowed["allowed"])
        self.counts["site_access_blocked"] = int(not blocked["allowed"])

    # --- ҷамъбаст ------------------------------------------------------------
    def _report(self) -> None:
        labels: tuple[tuple[str, str], ...] = (
            ("projects", "Лоиҳаҳо"),
            ("trades", "Касбҳо"),
            ("skills", "Малакаҳо (луғат)"),
            ("certification_types", "Навъҳои сертификат"),
            ("document_types", "Навъҳои ҳуҷҷат"),
            ("leave_types", "Навъҳои рухсатӣ"),
            ("shift_templates", "Қолибҳои баст"),
            ("workers", "Кормандон"),
            ("worker_skills", "Малакаҳои кормандон"),
            ("certifications", "Сертификатҳо"),
            ("qualification_requirements", "Талаботи тахассусӣ"),
            ("contractors", "Пудратчиён"),
            ("contractor_links", "Пайвандҳои пудратчӣ"),
            ("teams", "Бригадаҳо"),
            ("team_members", "Аъзои бригадаҳо"),
            ("assignments", "Таъинотҳо"),
            ("shifts", "Бастҳо"),
            ("attendance", "Сабтҳои ҳозирӣ"),
            ("attendance_corrections", "Ислоҳҳои ҳозирӣ"),
            ("leave_requests", "Дархостҳои рухсатӣ"),
            ("timesheets", "Varaqaҳои корвақт"),
            ("timesheet_entries", "Сатрҳои корвақт"),
            ("overtime_requests", "Дархостҳои изофакорӣ"),
            ("worker_documents", "Ҳуҷҷатҳои кормандон"),
            ("safety_inductions", "Инструктажҳои бехатарӣ"),
            ("site_access_rules", "Қоидаҳои дастрасӣ"),
            ("site_access_allowed", "Арзёбии дастрасӣ: allowed"),
            ("site_access_blocked", "Арзёбии дастрасӣ: blocked"),
        )
        self.stdout.write(self.style.SUCCESS("Маълумоти намоишии workforce сохта шуд:"))
        for key, label in labels:
            value = self.counts.get(key, 0)
            if value:
                self.stdout.write(f"  {label}: {value}")
        total = sum(
            value
            for key, value in self.counts.items()
            if key not in {"site_access_allowed", "site_access_blocked"}
        )
        self.stdout.write(self.style.SUCCESS(f"Ҳамагӣ объектҳои нав: {total}"))
