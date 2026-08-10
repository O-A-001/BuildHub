"""Шартномаи ЛОИҲА ва ӯҳдадории молиявӣ (Phase 7.4).

*** ФАРҚИ ``ProjectContract`` АЗ ``procurement.SupplierContract`` ***

Ин ду ҳуҷҷат ҳамном менамоянд, вале ду чизи тамоман гуногунанд ва қасдан
ҷудо мемонанд:

- ``procurement.SupplierContract`` — шартномаи ЧОРЧӯБАВӢ бо таъминкунанда дар
  сатҳи ХАРИДИ УМУМӢ: «бо ин ширкат то фалон маблағ кор мекунем, шартҳои
  пардохт чунинанд». Он ба ҳеҷ лоиҳа тааллуқ надорад ва ҳеҷ ӯҳдадории
  буҷетии лоиҳа намесозад.
- ``finance.ProjectContract`` — ӯҳдадории МОЛИЯВИИ як ЛОИҲА: маблағи он ба
  буҷети ҳамон лоиҳа зада мешавад, revision-и он план-фактро иваз мекунад ва
  тасдиқи он ``Commitment`` месозад.

Ҳамин сабаб ``source_supplier_contract`` FK-и ИХТИЁРӢ аст: шартномаи лоиҳа
метавонад аз шартномаи чорчӯбавӣ «зода» шавад, вале зиндагии мустақил дорад.
Такрори модел маънои ду ҳақиқати «маблағи шартнома» медод — яке дар таъминот,
дигаре дар молия — ва ҳисоботи буҷет ҳеҷ гоҳ бо ҳисоботи харид намехонд.

*** ЧАРО ``Commitment`` МОДЕЛИ ГЕНЕРИКӢ АСТ ***

Ӯҳдадорӣ (committed cost) аз чор манбаъ меояд: фармоиши харид, шартномаи
лоиҳа, фармоиши тағйирот ва сабти дастӣ. Барои ҳар манбаъ ҷадвали алоҳида
сохтан маънои чор роҳи ҳисоби «то имрӯз чӣ қадар ваъда додаем» медод ва
ҳисоботи буҷет маҷбур мешуд UNION-и чор ҷадвал созад. Бинобар ин ЯК ҷадвал бо
``(source_type, source_id)`` ва маҳдудияти ЯГОНАи ҳамин ҷуфт: манбаъ дар
ledger маҳз ЯК сатр дорад, ҳисоби дукарата дар сатҳи БАЗА номумкин аст.

*** ПУЛ ***

Ҳар маблағ ``DecimalField(16, 2)`` + ``currency``, ҳар миқдор
``DecimalField(16, 3)``, нархи воҳид ``DecimalField(16, 4)``. ``float`` ҳеҷ ҷо.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .models_foundation import CostCode

__all__ = [
    "Commitment",
    "ContractMilestone",
    "ContractRetention",
    "ContractRevision",
    "ProjectContract",
    "ProjectContractLine",
]

#: Ҳолатҳое, ки шартнома дар онҳо ӯҳдадории ЗИНДА дорад — яъне маблағаш ба
#: буҷети лоиҳа зада мешавад. Ҳам ``services_contract`` ҳам
#: ``services_commitment`` ба ҳамин як рӯйхат такя мекунанд.
LIVE_CONTRACT_STATUSES: tuple[str, ...] = ("approved", "active", "suspended")


class ProjectContract(InventoryModel):
    """Шартномаи молиявии ЛОИҲА — ниг. docstring-и модул барои фарқ аз
    ``SupplierContract``.

    【ЧАРО ДУ РАҚАМ】``number`` рақами ДОХИЛИИ BuildHub аст
    (``CON-2026-000001`` аз ``allocate_number``) ва ҳеҷ гоҳ такрор намешавад;
    ``contract_number`` рақами ҲУҶҶАТИ КОҒАЗӢ аст, ки тарафҳо имзо кардаанд.
    Якеро бо дигаре омехтан маънои он мебуд, ки ё рақами дохилӣ ба хоҳиши
    корбар тағйир меёфт (ва истинодҳо мешикастанд), ё рақами воқеии шартнома
    дар система намемонд.

    【ЧАРО ``current_value`` МАЙДОНИ АЛОҲИДА】 «маблағи имрӯзаи шартнома» дар
    ҳар ҳисоботи буҷет хонда мешавад. Ҳисоби он дар парвоз маънои ҷамъбасти
    ҳамаи revision-ҳо дар ҲАР сатри ҳисобот медод. Он кэши СЕРВЕР аст: танҳо
    ``services_contract.recalc_contract_value`` онро менависад ва формулааш
    ``original_value + Σ(value_delta-и revision-ҳои татбиқшуда)`` аст.
    """

    class ContractType(models.TextChoices):
        SUPPLIER = "supplier", "Supplier"
        SUBCONTRACTOR = "subcontractor", "Subcontractor"
        CONSULTANT = "consultant", "Consultant"
        SERVICE = "service", "Service"
        EQUIPMENT_RENTAL = "equipment_rental", "Equipment rental"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        APPROVED = "approved", "Approved"
        ACTIVE = "active", "Active"
        SUSPENDED = "suspended", "Suspended"
        COMPLETED = "completed", "Completed"
        TERMINATED = "terminated", "Terminated"
        CANCELLED = "cancelled", "Cancelled"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="finance_contracts"
    )
    contract_type = models.CharField(
        max_length=24, choices=ContractType.choices, default=ContractType.SUPPLIER
    )
    #: Тарафи дуюм. Агар ӯ дар феҳристи таъминкунандагон бошад — FK; вагарна
    #: (шахси воқеӣ, машваратчии яквақта) номи матнӣ. Маҳз ЯКЕ аз ин ду
    #: ҳатмист — ``ck_project_contract_counterparty``.
    counterparty_supplier = models.ForeignKey(
        "procurement.Supplier",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="project_contracts",
    )
    counterparty_name = models.CharField(max_length=255, blank=True, default="")
    #: Рақами ҳуҷҷати имзошуда (аз тарафи муқобил).
    contract_number = models.CharField(max_length=64)
    #: Рақами дохилии BuildHub — ``allocate_number(company, DocumentType.PROJECT_CONTRACT)``.
    number = models.CharField(max_length=32)
    title = models.CharField(max_length=255)
    currency = models.CharField(max_length=3, default="TJS")
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    #: Маблағи АСЛИИ имзошуда — пас аз тасдиқ ҲЕҶ ГОҲ тағйир намеёбад.
    original_value = models.DecimalField(max_digits=16, decimal_places=2)
    #: Кэши СЕРВЕР: ``original_value + Σ revision``. Ниг. docstring-и синф.
    current_value = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    retention_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    payment_terms = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    file = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    #: Шартномаи чорчӯбавии таъминот, ки ин шартномаи лоиҳа аз он бармеояд.
    #: ИХТИЁРӢ — ниг. docstring-и модул.
    source_supplier_contract = models.ForeignKey(
        "procurement.SupplierContract",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="project_contracts",
    )

    class Meta:
        db_table = "finance_project_contract"
        ordering = ["-start_date", "number"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "contract_number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_project_contract_company_contract_number",
            ),
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_project_contract_company_number",
            ),
            # Тарафи муқобил ҳатмист: ё FK-и таъминкунанда, ё ном. Шартномаи
            # бе тараф ҳуҷҷати ҳуқуқӣ нест ва ҳеҷ гоҳ пардохт намешавад.
            models.CheckConstraint(
                condition=models.Q(counterparty_supplier__isnull=False)
                | ~models.Q(counterparty_name=""),
                name="ck_project_contract_counterparty",
            ),
            models.CheckConstraint(
                condition=models.Q(original_value__gt=0),
                name="ck_project_contract_original_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(current_value__gte=0),
                name="ck_project_contract_current_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(retention_percent__gte=0, retention_percent__lte=100),
                name="ck_project_contract_retention_pct",
            ),
            models.CheckConstraint(
                condition=models.Q(end_date__isnull=True)
                | models.Q(end_date__gte=models.F("start_date")),
                name="ck_project_contract_dates",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "counterparty_supplier"]),
        ]

    def __str__(self) -> str:
        return f"{self.number} — {self.title}"

    @property
    def counterparty_label(self) -> str:
        """Номи тарафи муқобил, аз кадом манбае, ки пур шудааст."""
        if self.counterparty_supplier_id is not None:
            return str(self.counterparty_supplier)
        return self.counterparty_name


class ProjectContractLine(InventoryModel):
    """Тақсимоти маблағи шартнома аз рӯи кодҳои хароҷот.

    【ЧАРО ``amount`` СЕРВЕР-ҲИСОБ АСТ】 сатр метавонад «миқдор × нарх» бошад
    ё маблағи яклухт (миқдор холӣ). Дар ҳарду ҳолат ҷамъро СЕРВЕР ҳисоб
    мекунад: ``amount = (quantity ё 1) × unit_rate``. Агар клиент ``amount``-и
    худро мефиристод, дар ҳисобот ду ҳақиқат пайдо мешуд — яке аз сатр, дигаре
    аз зарб — ва фарқи як тини яклухт ба ҷамъбасти лоиҳа мерафт.

    【ЧАРО ``wbs_node`` ҳаст】 план-факт дар BuildHub на танҳо аз рӯи коди
    хароҷот, балки аз рӯи сохтори корҳо низ хонда мешавад; бе ин FK пайванди
    «ин ҷузъи шартнома кадом кор аст» дар ҳар ҳисобот аз нав тахмин мешуд.
    """

    contract = models.ForeignKey(ProjectContract, on_delete=models.CASCADE, related_name="lines")
    cost_code = models.ForeignKey(CostCode, on_delete=models.PROTECT, related_name="contract_lines")
    description = models.CharField(max_length=255, blank=True, default="")
    quantity = models.DecimalField(max_digits=16, decimal_places=3, null=True, blank=True)
    unit = models.CharField(max_length=32, blank=True, default="")
    unit_rate = models.DecimalField(max_digits=16, decimal_places=4, null=True, blank=True)
    #: СЕРВЕР-ҳисоб — ниг. docstring-и синф.
    amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "finance_project_contract_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__isnull=True) | models.Q(quantity__gt=0),
                name="ck_project_contract_line_qty_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(unit_rate__isnull=True) | models.Q(unit_rate__gte=0),
                name="ck_project_contract_line_rate_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(amount__gte=0),
                name="ck_project_contract_line_amount_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "contract"]),
            models.Index(fields=["company", "cost_code"]),
        ]

    def __str__(self) -> str:
        return f"{self.contract_id}: {self.description or self.cost_code_id}"


class ContractRevision(InventoryModel):
    """Тағйири расмии маблағи шартнома — ЯГОНА роҳи иваз кардани он.

    【ЧАРО ТАҲРИРИ МУСТАҚИМ МАНЪ АСТ】 шартномаи тасдиқшуда ҳуҷҷати ҳуқуқист,
    ки ба ӯҳдадории буҷет ва ба ҳисоботи расмӣ рафтааст. Агар ``current_value``
    бо PATCH-и оддӣ иваз мешуд, ҳисоботи дирӯза бе ҳеҷ нишона нодуруст мешуд ва
    ҳеҷ кас намедонист КӢ, КАЙ ва ЧАРО маблағро иваз кард. Revision ҳамаи серо
    сабт мекунад: ``reason`` ҳатмист, ``snapshot`` ҳолати пеш/баъдро нигоҳ
    медорад, ``value_delta`` метавонад манфӣ бошад (камкунии ҳаҷм).

    ``applied`` барои он ҳаст, ки сатри revision ва натиҷаи он ду чизи гуногун
    бошанд: revision-и сабтшуда, вале ҳанӯз татбиқнашуда ба ``current_value``
    зада намешавад — ва ``recalc_contract_value`` маҳз ҳаминро месанҷад.
    """

    contract = models.ForeignKey(
        ProjectContract, on_delete=models.CASCADE, related_name="revisions"
    )
    sequence = models.PositiveIntegerField()
    reason = models.TextField()
    #: Метавонад МАНФӢ бошад — камкунии ҳаҷми корҳо ҳамон қадар қонунӣ аст.
    value_delta = models.DecimalField(max_digits=16, decimal_places=2)
    snapshot = models.JSONField(default=dict, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    applied = models.BooleanField(default=False)

    class Meta:
        db_table = "finance_contract_revision"
        ordering = ["contract", "sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "contract", "sequence"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_contract_revision_company_contract_seq",
            ),
            models.CheckConstraint(
                condition=models.Q(sequence__gte=1),
                name="ck_contract_revision_sequence_gte1",
            ),
            # Сабаб дар сатҳи БАЗА ҳатмист: revision-и бесабаб таърихро
            # нигоҳ медорад, вале ҳеҷ чизро шарҳ намедиҳад.
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_contract_revision_reason_required",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "contract"]),
        ]

    def __str__(self) -> str:
        return f"{self.contract_id} rev.{self.sequence}"


class ContractMilestone(InventoryModel):
    """Марҳилаи пардохти шартнома — «кай ва барои чӣ пул дода мешавад».

    Ҳолат ҳаёти марҳиларо пай мекунад: ``pending`` -> ``achieved`` (кор қабул
    шуд) -> ``invoiced`` (ҳисобнома баромад) -> ``paid``. Гузариш ба қафо
    нест: марҳилаи пардохтшуда «нарасида» намешавад — ислоҳ танҳо тавассути
    сторнои пардохт (мавҷи 7.6).
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACHIEVED = "achieved", "Achieved"
        INVOICED = "invoiced", "Invoiced"
        PAID = "paid", "Paid"

    contract = models.ForeignKey(
        ProjectContract, on_delete=models.CASCADE, related_name="milestones"
    )
    name = models.CharField(max_length=255)
    due_date = models.DateField()
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)

    class Meta:
        db_table = "finance_contract_milestone"
        ordering = ["due_date", "created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gte=0),
                name="ck_contract_milestone_amount_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "contract", "status"]),
            models.Index(fields=["company", "due_date"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.due_date})"


class ContractRetention(InventoryModel):
    """Маблағи нигоҳдошта (retention) — ТАНҲО пайгирӣ, ҳеҷ муҳосибот.

    【ЧАРО СОДДА】 дар амалияи сохтмон як фоизи ҳар пардохт то қабули ниҳоӣ
    нигоҳ дошта мешавад. BuildHub дафтари бухгалтерӣ НЕСТ ва escrow-и воқеӣ
    надорад: ин ҷадвал танҳо ду рақамро нигоҳ медорад — чӣ қадар бояд нигоҳ
    дошта шавад ва чӣ қадар аллакай баргардонида шудааст. Агар мо ин ҷо
    проводкаи муҳосибӣ месохтем, система ба дафтари дуюми ҳақиқат табдил
    меёфт, ки бо барномаи муҳосибии ширкат ҳеҷ гоҳ намехонд.

    Сатр ба шартнома ЯКТОӢ аст (``uq_contract_retention_contract``) — ду сатри
    нигоҳдошт барои як шартнома ду ҷавоби гуногун ба «чӣ қадар нигоҳ дошта
    шуд» медод.
    """

    contract = models.ForeignKey(
        ProjectContract, on_delete=models.CASCADE, related_name="retentions"
    )
    #: СЕРВЕР-ҳисоб: ``current_value × retention_percent / 100``.
    retention_amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    released_amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "finance_contract_retention"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "contract"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_contract_retention_contract",
            ),
            models.CheckConstraint(
                condition=models.Q(retention_amount__gte=0, released_amount__gte=0),
                name="ck_contract_retention_amounts_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(released_amount__lte=models.F("retention_amount")),
                name="ck_contract_retention_released_lte_total",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "contract"]),
        ]

    def __str__(self) -> str:
        return f"retention({self.contract_id}) {self.retention_amount}"


class Commitment(InventoryModel):
    """Ӯҳдадории молиявии лоиҳа — «ваъда додаем, вале ҳанӯз пардохт накардаем».

    Ledger-и генерикӣ барои чор манбаъ (ниг. docstring-и модул). Ду қоидаи
    оҳанин:

    1. **Манбаъ ЯГОНА аст.** ``uq_commitment_company_source`` кафолат медиҳад,
       ки як ``(source_type, source_id)`` ҳеҷ гоҳ ду сатр надорад. Ин маҳз
       ҳимоя аз ҲИСОБИ ДУКАРАТА аст: ``issue``-и такрории як PO ё retry-и
       шабака ба ҷои ду ӯҳдадорӣ ҳамон сатрро бармегардонад.
    2. **Манбаъ ТАҒЙИРНОПАЗИР аст.** ``source_type``/``source_id`` пас аз
       сохтан навишта намешаванд (``services_commitment``). Иваз кардани
       манбаъ маънои «ин ӯҳдадорӣ акнун аз ҷои дигар аст»-ро медод ва тамоми
       занҷири аудит мешикаст. Маблағ бо ``adjust``, озодкунӣ бо ``release``.

    ``released_amount`` алоҳида аз ``current_amount`` аст: «чӣ қадар ваъда
    додаем» ва «чӣ қадар аз ваъда аллакай баста шуд» ду саволи гуногунанд ва
    ҳисоботи буҷет ҳардуро мехоҳад (open commitment = current − released).
    """

    class SourceType(models.TextChoices):
        PURCHASE_ORDER = "purchase_order", "Purchase order"
        CONTRACT = "contract", "Project contract"
        CHANGE_ORDER = "change_order", "Change order"
        MANUAL = "manual", "Manual"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        PARTIALLY_RELEASED = "partially_released", "Partially released"
        RELEASED = "released", "Released"
        CANCELLED = "cancelled", "Cancelled"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="finance_commitments"
    )
    cost_code = models.ForeignKey(
        CostCode, null=True, blank=True, on_delete=models.PROTECT, related_name="commitments"
    )
    source_type = models.CharField(max_length=20, choices=SourceType.choices)
    #: ID-и ҳуҷҷати манбаъ. FK НЕСТ — манбаъ дар чор app-и гуногун аст ва
    #: чор сутуни nullable-и FK ҳамон масъалаи «ду манбаи пур»-ро меовард.
    source_id = models.UUIDField(db_index=True)
    original_amount = models.DecimalField(max_digits=16, decimal_places=2)
    current_amount = models.DecimalField(max_digits=16, decimal_places=2)
    released_amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    committed_at = models.DateTimeField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    currency = models.CharField(max_length=3, default="TJS")

    class Meta:
        db_table = "finance_commitment"
        ordering = ["-committed_at", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "source_type", "source_id"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_commitment_company_source",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    original_amount__gte=0, current_amount__gte=0, released_amount__gte=0
                ),
                name="ck_commitment_amounts_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(released_amount__lte=models.F("current_amount")),
                name="ck_commitment_released_lte_current",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "source_type"]),
            models.Index(fields=["company", "cost_code"]),
        ]

    def __str__(self) -> str:
        return f"{self.source_type}:{self.source_id} {self.current_amount} {self.currency}"

    @property
    def open_amount(self) -> Decimal:
        """Ӯҳдадории КУШОДА — маблағе, ки ҳанӯз ба хароҷот/пардохт нарафтааст."""
        if self.status == self.Status.CANCELLED:
            return Decimal("0.00")
        return self.current_amount - self.released_amount
