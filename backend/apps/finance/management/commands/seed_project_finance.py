"""Сиди ДЕТЕРМИНИСТӢ ва ИДЕМПОТЕНТИ маълумоти намоишии молия (Phase 7).

Истифода::

    python manage.py seed_project_finance --demo
    python manage.py seed_project_finance --demo --company-slug demo

Фармон дар ширкати намоишӣ занҷири ПУРРАи молиявиро месозад::

    CostCategory/CostCode -> Estimate/BOQ -> ProjectBudget(approved)
        -> ProjectContract -> Commitment -> VendorInvoice -> PaymentRecord
        -> ProjectCostTransaction (accrual/actual/cash)
        -> ChangeOrder(implemented) -> ProjectForecast + snapshot
        -> ProjectBudget v2 (draft)

*** ЧАРО ҲАМА ЧИЗ ТАВАССУТИ СЕРВИСҲО ***

Ҳеҷ ``objects.create``-и хом барои ҲУҶҶАТҲО нест. Ҳолат, рақами ҳуҷҷат,
ҷамъҳо, ӯҳдадорӣ, snapshot ва занҷири тасдиқ ҲАМА дар қабати ``services_*``
ҳисоб мешаванд; сохтани сатр «аз паҳлӯ» ҳуҷҷати намоиширо аз рӯзи аввал
носоз мекард — ``total_budget``-и холӣ, ҳисобномаи бе ӯҳдадорӣ, буҷете, ки
``current_total``-и он аз ``approved_changes_total`` фарқ намекунад. Ду
истисно ошкоранд ва ҳарду КОНФИГУРАТСИЯанд, на ҳуҷҷат:

* ``FinanceSettings`` — singleton-и танзимот; сервиси сохтани он вуҷуд надорад
  (ViewSet худаш ``get_or_create`` мекунад);
* ``CostCategory`` — сатри луғат бе гардиши ҳолат; сервиси алоҳида надорад.

*** ЧАРО ДУ КОРБАР ***

Ҷудоии вазифа дар молия ҲАМОН қоидаи Phase 5/6 аст:
``services_approvals.ensure_decision_guards`` муаллифро аз тасдиқи ҳуҷҷати
худаш манъ мекунад. Бинобар ин муаллиф ``owner@demo.buildhub.local`` аст ва
тасдиқкунанда ``approver@demo.buildhub.local`` — ҳарду дар
``seed_foundation --demo`` сохта мешаванд. Бе корбари дуюм ҳеҷ буҷет,
шартнома ё ҳисобномаи ТАСДИҚШУДА пайдо намешуд.

*** ИДЕМПОТЕНТӢ ***

Дар оғоз буҷети маркердор (``DEMO_BUDGET_NAME``) ҷустуҷӯ мешавад: агар бошад,
фармон «гузашт» мегӯяд ва ҲЕҶ чиз наменависад. Дарунсохтҳо низ ҳимояи худро
доранд (ҷустуҷӯ бо коди беназир, ``create_for_source``-и идемпотентӣ,
``record_payment`` бо реквизити такрорнашаванда), то иҷрои қисман анҷомёфта
дубликат насозад.

*** ПУЛ ВА МАХФИЯТ ***

Ҳар маблағ ``Decimal`` аст — ҳеҷ ``float``. Ҳеҷ парол ва ҳеҷ реквизити
пардохт ба ``stdout`` намеравад: ҷамъбаст танҳо ШУМОРАи объектҳоро мегӯяд.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal
from typing import Any

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.companies.models import Company
from apps.finance import (
    services_budget,
    services_change_order,
    services_commitment,
    services_contract,
    services_cost,
    services_costcodes,
    services_estimate,
    services_forecast,
    services_invoice,
    services_payment,
)
from apps.finance.models import (
    ChangeOrder,
    Commitment,
    CostCategory,
    CostCode,
    Estimate,
    FinanceSettings,
    PaymentRecord,
    ProjectBudget,
    ProjectContract,
    ProjectCostTransaction,
    ProjectForecast,
    VendorInvoice,
)
from apps.memberships.models import Membership
from apps.procurement import services_suppliers
from apps.procurement.models_orders import PurchaseOrder
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project
from apps.warehouse.models_receiving import GoodsReceipt

# --- Маркерҳо ----------------------------------------------------------------
#: Маркери ягонаи «ин маълумот аз ҳамин сид аст». Санҷиши идемпотентӣ маҳз
#: ба ҳамин ном такя мекунад, на ба мавҷудияти лоиҳа: лоиҳаи ``PRJ-DEMO``-ро
#: ``seed_property_inventory`` низ месозад.
DEMO_BUDGET_NAME = "DEMO — Буҷети умумии лоиҳа"
DEMO_PREFIX = "DEMO-"

OWNER_EMAIL = "owner@demo.buildhub.local"
APPROVER_EMAIL = "approver@demo.buildhub.local"

DEFAULT_PROJECT_CODE = "PRJ-DEMO"
CURRENCY = "TJS"

#: Фазои номи UUID-и v5 — манбаи сатрҳои «дастӣ» (ӯҳдадорӣ, accrual) бояд дар
#: ҳар иҷро ҲАМОН қимат бошад, вагарна иҷрои дуюм сатри нав месохт.
DEMO_NAMESPACE = uuid.UUID("6f2b0b6e-6d1a-5f1d-9a3c-7e0d4b21c001")


def _demo_uuid(company: Any, marker: str) -> uuid.UUID:
    """UUID-и устувор дар доираи (ширкат, маркер)."""
    return uuid.uuid5(DEMO_NAMESPACE, f"{company.pk}:{marker}")


# --- Луғати категорияҳо ------------------------------------------------------
#: (код, ном, навъ) — маҳз панҷ навъе, ки супориши §77 талаб мекунад.
CATEGORIES: tuple[tuple[str, str, str], ...] = (
    ("MAT", "Масолеҳ", CostCategory.Kind.MATERIAL),
    ("LAB", "Музди меҳнат", CostCategory.Kind.LABOR),
    ("EQP", "Техника ва таҷҳизот", CostCategory.Kind.EQUIPMENT),
    ("SUB", "Зерпудрат", CostCategory.Kind.SUBCONTRACT),
    ("OTH", "Дигар хароҷот", CostCategory.Kind.OTHER),
)

#: (код, ном, коди волидайн ё ``None``, коди категория ё ``None``).
#: Даҳ боби реша + даҳ зеркод, ду сатҳи он то умқи 2 мерасад (``02.20.10``,
#: ``09.10.10``) — дарахти ҳақиқии сесатҳа, на рӯйхати ҳамвор.
COST_CODES: tuple[tuple[str, str, str | None, str | None], ...] = (
    ("01", "Омодасозии майдон", None, None),
    ("02", "Пойдевор", None, None),
    ("03", "Конструксияҳо", None, None),
    ("04", "Хиштчинӣ", None, None),
    ("05", "Бомпӯшӣ", None, None),
    ("06", "Электрик", None, None),
    ("07", "Обрасонӣ ва канализатсия", None, None),
    ("08", "Гармидиҳӣ ва вентилятсия", None, None),
    ("09", "Корҳои пардозӣ", None, None),
    ("10", "Ободонии ҳудуд", None, "SUB"),
    ("01.10", "Тоза кардани майдон", "01", "LAB"),
    ("02.10", "Корҳои хокбардорӣ", "02", "EQP"),
    ("02.20", "Корҳои бетонӣ", "02", "MAT"),
    ("02.20.10", "Арматура", "02.20", "MAT"),
    ("03.10", "Насби каркас", "03", "SUB"),
    ("04.10", "Хиштчинии деворҳо", "04", "MAT"),
    ("06.10", "Кабел ва симкашӣ", "06", "MAT"),
    ("07.10", "Қубуркашӣ", "07", "MAT"),
    ("09.10", "Андова ва рангуборкунӣ", "09", "LAB"),
    ("09.10.10", "Рангуборкунии деворҳо", "09.10", "LAB"),
)

#: Даҳ сатри буҷет: (код, тавсиф, миқдор, воҳид, нархи воҳид, захира).
BUDGET_LINES: tuple[tuple[str, str, str, str, str, str], ...] = (
    ("01.10", "Тоза ва ҳамворкунии майдон", "1.000", "маҷмӯа", "85000.0000", "4250.00"),
    ("02.10", "Хокбардорӣ бо экскаватор", "3200.000", "м3", "45.0000", "7200.00"),
    ("02.20.10", "Арматураи А500С", "96.000", "т", "7500.0000", "36000.00"),
    ("02.20", "Бетони М300 барои пойдевор", "1450.000", "м3", "620.0000", "44950.00"),
    ("03.10", "Насби каркаси металлӣ", "1.000", "маҷмӯа", "1250000.0000", "62500.00"),
    ("04.10", "Хиштчинии деворҳои берунӣ", "5400.000", "м2", "210.0000", "56700.00"),
    ("06.10", "Кабелкашии дохилӣ", "12500.000", "м", "28.0000", "17500.00"),
    ("07.10", "Қубурҳои обрасонӣ", "3800.000", "м", "65.0000", "12350.00"),
    ("09.10.10", "Рангуборкунии деворҳои дохилӣ", "9200.000", "м2", "38.0000", "17480.00"),
    ("10", "Ободонии ҳудуди назди бино", "1.000", "маҷмӯа", "420000.0000", "21000.00"),
)

#: Сатрҳои смета: (код, тавсиф, миқдор, воҳид, нархи воҳид, фоизи талаф).
ESTIMATE_ITEMS: tuple[tuple[str, str, str, str, str, str], ...] = (
    ("02.10", "Хокбардории пойдевор", "3200.000", "м3", "44.0000", "2.00"),
    ("02.20", "Бетонрезии пойдевор", "1450.000", "м3", "605.0000", "3.00"),
    ("02.20.10", "Арматурабандӣ", "96.000", "т", "7350.0000", "1.50"),
    ("03.10", "Каркаси металлии бино", "1.000", "маҷмӯа", "1210000.0000", "0.00"),
)

BOQ_ITEMS: tuple[tuple[str, str, str, str, str, str], ...] = (
    ("04.10", "Хиштчинии девор, ғафсии 380 мм", "5400.000", "м2", "208.0000", "2.50"),
    ("06.10", "Симкашии гурӯҳҳои равшанӣ", "12500.000", "м", "27.5000", "3.00"),
    ("07.10", "Қубурҳои полипропиленӣ D25", "3800.000", "м", "63.0000", "2.00"),
    ("09.10.10", "Рангуборкунии дуқабата", "9200.000", "м2", "37.0000", "5.00"),
)


class Command(BaseCommand):
    help = "Сохтани маълумоти намоишии молия (Phase 7) барои як ширкат."

    #: Контексти иҷро — дар ``handle`` пур мешавад ва то охири он зинда мемонад.
    company: Company
    author: Membership
    approver: Membership
    actor: Any
    today: dt.date
    counts: dict[str, int]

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

        project = Project.objects.filter(company=company, code=options["project_code"]).first()
        if project is not None and self._already_seeded(company, project):
            self.stdout.write(
                self.style.WARNING("Маълумоти намоишии молия аллакай мавҷуд аст — гузашт.")
            )
            return

        self.company = company
        self.author = author
        self.approver = approver
        self.actor = author.user
        self.today = timezone.localdate()
        self.counts = {}
        self._seed(project, options["project_code"])
        self._report()

    def _memberships(self, company):
        """Муаллиф ва тасдиқкунандаи ҷудогона — ниг. блоки «ДУ КОРБАР»."""
        active = Membership.objects.filter(company=company, status=Membership.Status.ACTIVE)
        approver = active.filter(user__email=APPROVER_EMAIL).first()
        author = active.filter(user__email=OWNER_EMAIL).first()
        if author is None:
            author = active.exclude(user__email=APPROVER_EMAIL).first()
        return author, approver

    def _already_seeded(self, company, project) -> bool:
        return (
            ProjectBudget.objects.for_company(company)
            .filter(project=project, name=DEMO_BUDGET_NAME)
            .exists()
        )

    def _bump(self, key: str, value: int = 1) -> None:
        self.counts[key] = self.counts.get(key, 0) + value

    # --- ҷараёни асосӣ -------------------------------------------------------
    def _seed(self, project, project_code: str) -> None:
        self._ensure_settings()
        categories = self._ensure_categories()
        codes = self._ensure_cost_codes(categories)
        project = project or self._ensure_project(project_code)
        supplier = self._ensure_supplier()

        self._seed_estimates(project, codes)
        budget = self._seed_budget(project, codes)
        contract = self._seed_contracts(project, codes, supplier)
        order = self._seed_commitments(project, codes)
        invoices = self._seed_invoices(project, codes, supplier, contract, order)
        payments = self._seed_payments(project, invoices)
        self._seed_cost_ledger(project, codes, invoices, payments)
        self._seed_change_orders(project, codes, contract)
        self._seed_forecast(project)
        self._seed_budget_revision(budget)

    # --- пойдевор ------------------------------------------------------------
    def _ensure_settings(self) -> FinanceSettings:
        """Танзимоти молиявӣ — КОНФИГУРАТСИЯ, бинобар ин ``get_or_create``.

        ``self_approval_allowed=False`` қасдан аст: маҳз он ҷудоии вазифаро дар
        намоиш ЗИНДА мекунад. ``require_po_for_invoice=False`` низ қасдан —
        вагарна ҳисобномаи бе фармоиш (ҳолати муқаррарии шартномавӣ) тасдиқ
        намешуд.
        """
        row, created = FinanceSettings.objects.get_or_create(
            company=self.company,
            defaults={
                "default_currency": CURRENCY,
                "invoice_tolerance_percent": Decimal("2.00"),
                "self_approval_allowed": False,
                "require_po_for_invoice": False,
                "budget_overrun_block": False,
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("finance_settings")
        return row

    def _ensure_categories(self) -> dict[str, CostCategory]:
        result: dict[str, CostCategory] = {}
        for code, name, kind in CATEGORIES:
            row, created = CostCategory.objects.get_or_create(
                company=self.company,
                code=code,
                defaults={
                    "name": name,
                    "kind": kind,
                    "is_active": True,
                    "created_by": self.actor,
                    "updated_by": self.actor,
                },
            )
            if created:
                self._bump("cost_categories")
            result[code] = row
        return result

    def _ensure_cost_codes(self, categories: dict[str, CostCategory]) -> dict[str, CostCode]:
        """Дарахти кодҳо — ТАНҲО тавассути ``services_costcodes.create_cost_code``.

        ``path``/``depth`` кэши денормализатсияанд ва ҳисоби онҳо ба ҳамон
        сервис тааллуқ дорад; сатри дастӣ дарахтро бо префикси нодуруст
        мемонд ва ҳамаи ҳисоботи зердарахт хомӯшона нодуруст мешуд.
        """
        result: dict[str, CostCode] = {}
        for code, name, parent_code, category_code in COST_CODES:
            existing = CostCode.objects.for_company(self.company).filter(code=code).first()
            if existing is not None:
                result[code] = existing
                continue
            result[code] = services_costcodes.create_cost_code(
                self.company,
                code=code,
                name=name,
                parent=result.get(parent_code) if parent_code else None,
                category=categories.get(category_code) if category_code else None,
                actor=self.actor,
                membership=self.author,
            )
            self._bump("cost_codes")
        return result

    def _ensure_project(self, project_code: str) -> Project:
        project, created = Project.objects.get_or_create(
            company=self.company,
            code=project_code,
            defaults={
                "name": "Demo Residence",
                "status": Project.Status.ACTIVE,
                "project_type": Project.Type.RESIDENTIAL,
                "city": "Душанбе",
                "currency": CURRENCY,
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("projects")
        return project

    def _ensure_supplier(self) -> Supplier:
        """Таъминкунандаи Phase 6-ро ТАКРОР истифода мебарад, вагарна месозад."""
        existing = (
            Supplier.objects.for_company(self.company)
            .filter(status=Supplier.Status.APPROVED)
            .first()
        )
        if existing is not None:
            return existing
        marked = (
            Supplier.objects.for_company(self.company)
            .filter(legal_name__startswith=DEMO_PREFIX)
            .first()
        )
        if marked is None:
            marked = services_suppliers.create_supplier(
                self.company,
                actor=self.actor,
                legal_name=f"{DEMO_PREFIX}ҶДММ «Масолеҳи Сохтмон»",
                display_name=f"{DEMO_PREFIX}Масолеҳи Сохтмон",
                payment_terms="30 рӯз пас аз ҳисобнома",
                currency=CURRENCY,
                lead_time_days=7,
            )
            self._bump("suppliers")
        if marked.status == Supplier.Status.DRAFT:
            services_suppliers.transition(
                marked, Supplier.Status.PENDING_REVIEW, membership=self.author
            )
        if marked.status == Supplier.Status.PENDING_REVIEW:
            services_suppliers.transition(
                marked, Supplier.Status.APPROVED, membership=self.approver
            )
        return marked

    # --- смета ва BOQ --------------------------------------------------------
    def _seed_estimates(self, project, codes: dict[str, CostCode]) -> None:
        estimate = services_estimate.create_estimate(
            self.company,
            project=project,
            name=f"{DEMO_PREFIX}Сметаи лоиҳавӣ",
            kind=Estimate.Kind.ESTIMATE,
            currency=CURRENCY,
            items=self._estimate_payload(codes, ESTIMATE_ITEMS),
            actor=self.actor,
            membership=self.author,
        )
        services_estimate.submit(estimate, membership=self.author)
        services_estimate.approve(
            estimate, membership=self.approver, reason="Сметаи намоишӣ тасдиқ шуд."
        )
        self._bump("estimates")

        boq = services_estimate.create_estimate(
            self.company,
            project=project,
            name=f"{DEMO_PREFIX}Ведомости ҳаҷми корҳо",
            kind=Estimate.Kind.BOQ,
            currency=CURRENCY,
            items=self._estimate_payload(codes, BOQ_ITEMS),
            actor=self.actor,
            membership=self.author,
        )
        # BOQ қасдан дар ``submitted`` мемонад: саҳифаи намоиш бояд ҳам
        # ҳуҷҷати тасдиқшуда, ҳам ҳуҷҷати дар навбати тасдиқбударо нишон диҳад.
        services_estimate.submit(boq, membership=self.author)
        self._bump("estimates")

    def _estimate_payload(
        self,
        codes: dict[str, CostCode],
        rows: tuple[tuple[str, str, str, str, str, str], ...],
    ) -> list[dict[str, Any]]:
        return [
            {
                "cost_code": codes[code],
                "description": description,
                "quantity": Decimal(quantity),
                "uom": uom,
                "unit_rate": Decimal(rate),
                "waste_percentage": Decimal(waste),
                "sort_order": index,
            }
            for index, (code, description, quantity, uom, rate, waste) in enumerate(rows, start=1)
        ]

    # --- буҷет ---------------------------------------------------------------
    def _seed_budget(self, project, codes: dict[str, CostCode]) -> ProjectBudget:
        lines = [
            {
                "cost_code": codes[code],
                "category": codes[code].category,
                "description": description,
                "quantity": Decimal(quantity),
                "unit": unit,
                "unit_rate": Decimal(rate),
                "contingency": Decimal(contingency),
                "sort_order": index,
            }
            for index, (code, description, quantity, unit, rate, contingency) in enumerate(
                BUDGET_LINES, start=1
            )
        ]
        budget = services_budget.create_budget(
            self.company,
            project=project,
            name=DEMO_BUDGET_NAME,
            currency=CURRENCY,
            notes="Буҷети намоишӣ барои Phase 7.",
            lines=lines,
            actor=self.actor,
            membership=self.author,
        )
        services_budget.submit(budget, membership=self.author)
        services_budget.approve(
            budget, membership=self.approver, reason="Буҷети намоишӣ тасдиқ шуд."
        )
        self._bump("budgets")
        self._bump("budget_lines", len(lines))
        return budget

    def _seed_budget_revision(self, budget: ProjectBudget) -> None:
        """Версияи дуюми ``draft`` — то саҳифаи versions холӣ набошад.

        Маҳз ОХИРИН қадам: ``create_revision`` версияи кушодаи дигарро рад
        мекунад, ва фармоиши тағйирот пеш аз он буҷети ТАСДИҚШУДАро талаб
        мекунад.
        """
        services_budget.create_revision(
            budget,
            membership=self.author,
            reason="Версияи дуюм барои намоиши таърихи буҷет.",
        )
        self._bump("budgets")

    # --- шартномаҳо ----------------------------------------------------------
    def _seed_contracts(
        self, project, codes: dict[str, CostCode], supplier: Supplier
    ) -> ProjectContract:
        start = self.today - dt.timedelta(days=60)
        primary = services_contract.create_contract(
            self.company,
            actor=self.actor,
            membership=self.author,
            project=project,
            contract_type=ProjectContract.ContractType.SUPPLIER,
            counterparty_supplier=supplier,
            contract_number=f"{DEMO_PREFIX}CON-001",
            title="Таҳвили масолеҳи асосӣ",
            currency=CURRENCY,
            start_date=start,
            end_date=start + dt.timedelta(days=240),
            original_value=Decimal("1100000.00"),
            retention_percent=Decimal("5.00"),
            payment_terms="30 рӯз пас аз қабули мол",
            lines=[
                {
                    "cost_code": codes["02.20.10"],
                    "description": "Арматураи А500С",
                    "quantity": Decimal("40.000"),
                    "unit": "т",
                    "unit_rate": Decimal("7400.0000"),
                },
                {
                    "cost_code": codes["02.20"],
                    "description": "Бетони М300",
                    "quantity": Decimal("600.000"),
                    "unit": "м3",
                    "unit_rate": Decimal("610.0000"),
                },
                {
                    "cost_code": codes["04.10"],
                    "description": "Хишти сохтмонӣ",
                    "quantity": Decimal("1800.000"),
                    "unit": "м2",
                    "unit_rate": Decimal("205.0000"),
                },
            ],
        )
        services_contract.submit_contract(primary, membership=self.author)
        # Тасдиқ ӯҳдадории шартномаро ҲАМОН ЛАҲЗА месозад (ниг.
        # ``services_contract.approve_contract``) — бинобар ин ин ҷо ҳеҷ
        # даъвати ҷудогонаи ``create_for_source`` нест.
        services_contract.approve_contract(
            primary, membership=self.approver, reason="Шартномаи намоишӣ тасдиқ шуд."
        )
        services_contract.activate_contract(
            primary, membership=self.approver, reason="Кор оғоз шуд."
        )
        self._bump("contracts")
        self._bump("commitments")

        secondary = services_contract.create_contract(
            self.company,
            actor=self.actor,
            membership=self.author,
            project=project,
            contract_type=ProjectContract.ContractType.SUBCONTRACTOR,
            counterparty_name=f"{DEMO_PREFIX}ҶДММ «Пардоз Сервис»",
            contract_number=f"{DEMO_PREFIX}CON-002",
            title="Корҳои пардозӣ",
            currency=CURRENCY,
            start_date=self.today - dt.timedelta(days=20),
            end_date=self.today + dt.timedelta(days=160),
            original_value=Decimal("480000.00"),
            retention_percent=Decimal("10.00"),
            payment_terms="Аз рӯи марҳилаҳо",
            lines=[
                {
                    "cost_code": codes["09.10.10"],
                    "description": "Рангуборкунии деворҳо",
                    "quantity": Decimal("4000.000"),
                    "unit": "м2",
                    "unit_rate": Decimal("36.0000"),
                }
            ],
        )
        services_contract.submit_contract(secondary, membership=self.author)
        self._bump("contracts")
        return primary

    # --- ӯҳдадориҳо ----------------------------------------------------------
    def _reusable_order(self, project) -> PurchaseOrder | None:
        """Фармоиши хариди Phase 6-и ҲАМИН лоиҳа, агар бошад.

        Санҷиши лоиҳа ҳатмист: PO-и лоиҳаи дигар ҳисобномаро ба буҷети бегона
        мебаст ва мутобиқати сеҷониба ду ҳуҷҷати номарбутро муқоиса мекард.
        """
        return (
            PurchaseOrder.objects.for_company(self.company)
            .filter(
                project=project,
                status__in=[
                    PurchaseOrder.Status.APPROVED,
                    PurchaseOrder.Status.ISSUED,
                    PurchaseOrder.Status.PARTIALLY_DELIVERED,
                    PurchaseOrder.Status.DELIVERED,
                    PurchaseOrder.Status.CLOSED,
                ],
            )
            .order_by("number")
            .first()
        )

    def _seed_commitments(self, project, codes: dict[str, CostCode]) -> PurchaseOrder | None:
        """Ӯҳдадории дуюм ва сеюм — аз PO (агар бошад) ё дастӣ.

        Ӯҳдадории АВВАЛ дар ``approve_contract`` сохта шудааст. Агар PO-и
        Phase 6 бошад, роҳи расмии он ``sync_purchase_order_commitment`` аст:
        худи он месанҷад, ки шартномаи зинда ин PO-ро аллакай напӯшонидааст —
        вагарна ҳамон пул ду бор захира мешуд.
        """
        order = self._reusable_order(project)
        made = 0
        if order is not None:
            synced = services_commitment.sync_purchase_order_commitment(
                order, actor=self.actor, membership=self.author
            )
            if synced is not None:
                made += 1
        manual_specs = (
            ("commitment-manual-1", codes["06.10"], Decimal("250000.00")),
            ("commitment-manual-2", codes["08"], Decimal("180000.00")),
        )
        for marker, cost_code, amount in manual_specs:
            if made >= 2:
                break
            services_commitment.create_for_source(
                self.company,
                project=project,
                source_type=Commitment.SourceType.MANUAL,
                source_id=_demo_uuid(self.company, marker),
                amount=amount,
                currency=CURRENCY,
                cost_code=cost_code,
                actor=self.actor,
                membership=self.author,
            )
            made += 1
        self._bump("commitments", made)
        return order

    # --- ҳисобномаҳо ---------------------------------------------------------
    def _seed_invoices(
        self,
        project,
        codes: dict[str, CostCode],
        supplier: Supplier,
        contract: ProjectContract,
        order: PurchaseOrder | None,
    ) -> dict[str, VendorInvoice]:
        """Панҷ ҳисобнома дар панҷ ҳолати гуногун.

        ``partially_paid``/``paid`` ҳолатҳои ҲОСИЛАанд: онҳоро ``approve``
        намедиҳад, балки ``services_payment.recalc_paid_amount`` пас аз пости
        пардохт худаш мебарорад. Барои ҳамин ин ҷо танҳо то ``approved``
        мебарем ва боқӣ дар ``_seed_payments`` мешавад.
        """
        invoices: dict[str, VendorInvoice] = {}

        invoices["draft"] = services_invoice.create_invoice(
            self.company,
            actor=self.actor,
            membership=self.author,
            project=project,
            supplier=supplier,
            contract=contract,
            invoice_number=f"{DEMO_PREFIX}INV-0001",
            invoice_date=self.today - dt.timedelta(days=30),
            due_date=self.today,
            currency=CURRENCY,
            notes="Ҳисобномаи намоишӣ дар ҳолати draft.",
            lines=[
                {
                    "cost_code": codes["02.20.10"],
                    "description": "Арматура, партияи 1",
                    "quantity": Decimal("8.000"),
                    "unit_rate": Decimal("7400.0000"),
                },
                {
                    "cost_code": codes["02.20"],
                    "description": "Бетон, партияи 1",
                    "quantity": Decimal("120.000"),
                    "unit_rate": Decimal("610.0000"),
                },
            ],
        )

        invoices["submitted"] = self._invoice_with_order(project, codes, supplier, order)
        services_invoice.submit_invoice(invoices["submitted"], membership=self.author)

        approved_specs = (
            ("approved", "0003", "03.10", "Насби каркас, марҳилаи 1", "1.000", "180000.0000", 25),
            ("partially_paid", "0004", "06.10", "Кабели NYM 3x2.5", "2500.000", "28.0000", 20),
            ("paid", "0005", "07.10", "Қубурҳои PPR D25", "1200.000", "65.0000", 15),
        )
        for key, suffix, code, description, quantity, rate, age in approved_specs:
            invoice = services_invoice.create_invoice(
                self.company,
                actor=self.actor,
                membership=self.author,
                project=project,
                supplier=supplier,
                contract=contract if key == "approved" else None,
                invoice_number=f"{DEMO_PREFIX}INV-{suffix}",
                invoice_date=self.today - dt.timedelta(days=age),
                due_date=self.today + dt.timedelta(days=30 - age),
                currency=CURRENCY,
                lines=[
                    {
                        "cost_code": codes[code],
                        "description": description,
                        "quantity": Decimal(quantity),
                        "unit_rate": Decimal(rate),
                    }
                ],
            )
            services_invoice.submit_invoice(invoice, membership=self.author)
            services_invoice.approve_invoice(
                invoice, membership=self.approver, reason="Ҳисобномаи намоишӣ тасдиқ шуд."
            )
            invoices[key] = invoice

        self._bump("invoices", len(invoices))
        return invoices

    def _invoice_with_order(
        self,
        project,
        codes: dict[str, CostCode],
        supplier: Supplier,
        order: PurchaseOrder | None,
    ) -> VendorInvoice:
        """Ҳисобномаи бо мутобиқати сеҷониба, агар PO-и Phase 6 мавҷуд бошад.

        Бе PO ҳамон ҳисобнома сохта мешавад, вале ``match_status`` ба
        ``not_required`` меафтад — ин ҳолати муқаррарии базаи тоза аст, на хато.
        """
        po_line = None if order is None else order.lines.order_by("created_at").first()
        if order is not None and po_line is not None:
            line: dict[str, Any] = {
                "cost_code": codes["04.10"],
                "description": "Таҳвил аз рӯи фармоиши харид",
                "quantity": po_line.quantity,
                "unit_rate": po_line.unit_price,
                "po_line": po_line,
            }
            supplier_for_invoice = order.supplier
        else:
            line = {
                "cost_code": codes["04.10"],
                "description": "Хишти сохтмонӣ, партияи 1",
                "quantity": Decimal("300.000"),
                "unit_rate": Decimal("205.0000"),
                "tax_percent": Decimal("18.00"),
            }
            supplier_for_invoice = supplier
        return services_invoice.create_invoice(
            self.company,
            actor=self.actor,
            membership=self.author,
            project=project,
            supplier=supplier_for_invoice,
            purchase_order=order,
            invoice_number=f"{DEMO_PREFIX}INV-0002",
            invoice_date=self.today - dt.timedelta(days=28),
            due_date=self.today + dt.timedelta(days=2),
            currency=CURRENCY,
            lines=[line],
        )

    # --- пардохтҳо -----------------------------------------------------------
    def _seed_payments(
        self, project, invoices: dict[str, VendorInvoice]
    ) -> list[tuple[PaymentRecord, str]]:
        """Се пардохт: яке ҚИСМӢ, ду пардохт як ҳисобномаро мебанданд.

        ``record_payment`` (сохтан + пост дар як транзаксия) роҳи расмист:
        ҳолати ``partially_paid``/``paid`` маҳз аз пости пардохт меояд.

        Ҳамроҳи ҳар пардохт КОДИ ХАРОҶОТи он бармегардад: ``cash_from_payment``
        онро ошкоро мехоҳад (пардохт худаш код надорад) ва «аз сатри аввали
        ҳисобнома мегирем» дар ҳисобномаи бисёрсатрӣ рақамро ба коди тасодуфӣ
        мебаст.
        """
        partial_invoice = invoices["partially_paid"]
        full_invoice = invoices["paid"]
        partial_amount = (partial_invoice.total_amount * Decimal("0.40")).quantize(Decimal("0.01"))
        first_half = (full_invoice.total_amount * Decimal("0.60")).quantize(Decimal("0.01"))
        second_half = full_invoice.total_amount - first_half

        specs = (
            ("0001", partial_invoice, partial_amount, 8, "06.10"),
            ("0002", full_invoice, first_half, 6, "07.10"),
            ("0003", full_invoice, second_half, 3, "07.10"),
        )
        payments: list[tuple[PaymentRecord, str]] = []
        for suffix, invoice, amount, age, code in specs:
            payment = services_payment.record_payment(
                self.company,
                actor=self.actor,
                membership=self.author,
                project=project,
                invoice=invoice,
                amount=amount,
                currency=CURRENCY,
                payment_date=self.today - dt.timedelta(days=age),
                method=PaymentRecord.Method.BANK_TRANSFER,
                payment_reference=f"{DEMO_PREFIX}PAY-{suffix}",
            )
            payments.append((payment, code))
        self._bump("payments", len(payments))
        return payments

    # --- ledger-и хароҷот ----------------------------------------------------
    def _seed_cost_ledger(
        self,
        project,
        codes: dict[str, CostCode],
        invoices: dict[str, VendorInvoice],
        payments: list[tuple[PaymentRecord, str]],
    ) -> None:
        """Се ЧЕНАКИ ҶУДО: ``accrual``, ``actual``, ``cash``.

        Онҳо ҳеҷ гоҳ ҷамъ намешаванд (ниг. ``services_cost.project_cost_summary``):
        як хариди 78 000 ҳам ``actual`` ҳам ``cash`` дорад ва ҷамъи 156 000
        рақами бемаъно мебуд.
        """
        self._seed_accrual(project, codes)

        actual_specs = (
            ("approved", "03.10"),
            ("partially_paid", "06.10"),
            ("paid", "07.10"),
        )
        for key, code in actual_specs:
            if (
                services_cost.actual_from_invoice(
                    invoices[key],
                    cost_code=codes[code],
                    actor=self.actor,
                    membership=self.author,
                )
                is not None
            ):
                self._bump("cost_actual")

        for payment, code in payments:
            if (
                services_cost.cash_from_payment(
                    payment,
                    cost_code=codes[code],
                    actor=self.actor,
                    membership=self.author,
                )
                is not None
            ):
                self._bump("cost_cash")

    def _seed_accrual(self, project, codes: dict[str, CostCode]) -> None:
        """Accrual аз GRN-и Phase 6, вагарна сатри дастии ҳамон ченак.

        Қабули мол ба ҳисобномаи ``INV-0002`` (ки ``submitted`` мемонад) баста
        нест — бинобар ин accrual ЗИНДА мемонад ва саҳифаи ҳисобот ҳар се
        ченакро нишон медиҳад. Агар accrual ба ҳисобномаи ТАСДИҚШУДА мебаст,
        ``actual_from_invoice`` онро ҳамон лаҳза сторно мекард (ҳимоя аз
        ҳисоби дукарата).
        """
        receipt = (
            GoodsReceipt.objects.for_company(self.company)
            .filter(status=GoodsReceipt.Status.POSTED, order__project=project)
            .order_by("number")
            .first()
        )
        if receipt is not None:
            created = services_cost.accrue_from_goods_receipt(
                receipt,
                cost_code=codes["04.10"],
                actor=self.actor,
                membership=self.author,
            )
            if created is not None:
                self._bump("cost_accrual")
                return

        source_id = _demo_uuid(self.company, "accrual-manual-1")
        if (
            services_cost.for_source(
                self.company,
                source_type=ProjectCostTransaction.SourceType.MANUAL,
                source_id=source_id,
                basis=ProjectCostTransaction.Basis.ACCRUAL,
            )
            is not None
        ):
            return
        services_cost.record_posted(
            self.company,
            project=project,
            cost_code=codes["04.10"],
            basis=ProjectCostTransaction.Basis.ACCRUAL,
            source_type=ProjectCostTransaction.SourceType.MANUAL,
            source_id=source_id,
            transaction_date=self.today - dt.timedelta(days=12),
            amount=Decimal("61500.00"),
            currency=CURRENCY,
            description="Қабули хишт бе ҳисобнома (қарзи эҳтимолӣ).",
            actor=self.actor,
            membership=self.author,
        )
        self._bump("cost_accrual")

    # --- фармоишҳои тағйирот -------------------------------------------------
    def _seed_change_orders(
        self, project, codes: dict[str, CostCode], contract: ProjectContract
    ) -> None:
        """Ду CO: яке то ``implemented``, дигаре дар навбати тасдиқ.

        ``approve`` ҳанӯз ҳеҷ рақамро намезанад — маҳз ``apply_change_order``
        ``approved_changes_total``-и буҷетро мебардорад ва шартномаро revision
        мекунад. Бе қадами дуюм «буҷети ҷорӣ» аз «буҷети аслӣ» фарқ намекард
        ва саҳифаи намоиш ҳамон ду рақами якхеларо нишон медод.
        """
        applied = services_change_order.create_change_order(
            self.company,
            actor=self.actor,
            membership=self.author,
            project=project,
            contract=contract,
            title="Зиёдшавии ҳаҷми корҳои бетонӣ",
            change_type=ChangeOrder.ChangeType.QUANTITY_CHANGE,
            reason="Дар лоиҳаи корӣ ҳаҷми пойдевор зиёд шуд.",
            currency=CURRENCY,
            effective_date=self.today - dt.timedelta(days=5),
            schedule_impact_days=7,
            lines=[
                {
                    "cost_code": codes["02.20"],
                    "description": "Бетони иловагӣ",
                    "quantity": Decimal("120.000"),
                    "unit": "м3",
                    "unit_rate": Decimal("620.0000"),
                },
                {
                    "cost_code": codes["02.20.10"],
                    "description": "Арматураи иловагӣ",
                    "quantity": Decimal("6.000"),
                    "unit": "т",
                    "unit_rate": Decimal("7500.0000"),
                },
            ],
        )
        services_change_order.submit(applied, membership=self.author)
        services_change_order.approve(
            applied, membership=self.approver, reason="Тағйирот тасдиқ шуд."
        )
        services_change_order.apply_change_order(applied, membership=self.approver)
        self._bump("change_orders")

        pending = services_change_order.create_change_order(
            self.company,
            actor=self.actor,
            membership=self.author,
            project=project,
            title="Иловаи корҳои ободонӣ",
            change_type=ChangeOrder.ChangeType.SCOPE_CHANGE,
            reason="Фармоишгар майдончаи бозӣ илова кард.",
            currency=CURRENCY,
            effective_date=self.today,
            lines=[
                {
                    "cost_code": codes["10"],
                    "description": "Майдончаи бозӣ",
                    "quantity": Decimal("1.000"),
                    "unit": "маҷмӯа",
                    "unit_rate": Decimal("65000.0000"),
                }
            ],
        )
        services_change_order.submit(pending, membership=self.author)
        self._bump("change_orders")

    # --- пешбинӣ -------------------------------------------------------------
    def _seed_forecast(self, project) -> None:
        existing = services_forecast.load_forecast(self.company, project)
        services_forecast.set_forecast(
            self.company,
            project,
            etc_method=ProjectForecast.EtcMethod.BUDGET_REMAINING,
            currency=CURRENCY,
            expected_version=None if existing is None else existing.row_version,
            actor=self.actor,
            membership=self.author,
        )
        self._bump("forecasts")
        services_forecast.take_snapshot(project, actor=self.actor, membership=self.author)
        self._bump("forecast_snapshots")

    # --- ҷамъбаст ------------------------------------------------------------
    def _report(self) -> None:
        labels: tuple[tuple[str, str], ...] = (
            ("finance_settings", "Танзимоти молия"),
            ("cost_categories", "Категорияҳои хароҷот"),
            ("cost_codes", "Кодҳои хароҷот"),
            ("projects", "Лоиҳаҳо"),
            ("suppliers", "Таъминкунандагон"),
            ("estimates", "Сметаҳо (смета + BOQ)"),
            ("budgets", "Буҷетҳо (версияҳо)"),
            ("budget_lines", "Сатрҳои буҷет"),
            ("contracts", "Шартномаҳои лоиҳа"),
            ("commitments", "Ӯҳдадориҳо"),
            ("invoices", "Ҳисобномаҳо"),
            ("payments", "Пардохтҳо"),
            ("cost_accrual", "Хароҷот: accrual"),
            ("cost_actual", "Хароҷот: actual"),
            ("cost_cash", "Хароҷот: cash"),
            ("change_orders", "Фармоишҳои тағйирот"),
            ("forecasts", "Пешбиниҳо"),
            ("forecast_snapshots", "Snapshot-и пешбинӣ"),
        )
        self.stdout.write(self.style.SUCCESS("Маълумоти намоишии молия сохта шуд:"))
        for key, label in labels:
            value = self.counts.get(key, 0)
            if value:
                self.stdout.write(f"  {label}: {value}")
        self.stdout.write(self.style.SUCCESS(f"Ҳамагӣ объектҳои нав: {sum(self.counts.values())}"))
