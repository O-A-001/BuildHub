"""Нақшаи қистҳо ва ҷадвали он (Phase 9.4).

*** ИНВАРИАНТИ АСОСӢ (§33): ҶАМЪИ ҶАДВАЛ == ``financed_amount`` ***

Баробарӣ, на ``<=``. Ҷадвале, ки аз қарз камтар аст, маънои онро дорад, ки як
қисми қарз ҳеҷ гоҳ ба ҳисоб гирифта намешавад — муштарӣ ҳамаи сатрҳоро
мепардозад ва система ӯро «пурра пардохтакарда» мешуморад, дар ҳоле ки пул
кам аст. Ҷадвале, ки зиёд аст, аз муштарӣ пули шартномавӣ надоштаро талаб
мекунад. Ҳарду хатои ҳисобӣ нестанд — ҳарду хатои ҲУҚУҚианд.

Санҷиш дар қабати сервис аст (``ensure_schedule_balanced``), на дар
``CheckConstraint``: constraint байни ҶАДВАЛҲО (ҷамъи фарзанд ↔ майдони
падар) дар PostgreSQL бе триггер имконнопазир аст, ва триггер мантиқи
доменро ба ҷои дуюм мебарад.

*** ЧАРО ``outstanding_amount`` МАЙДОН НЕСТ ***

``amount - paid_amount`` ҳамеша ҳосилшаванда аст. Майдони алоҳида маънои се
нависанда дошт (``amount``, ``paid_amount``, худи он) ва аввалин номувофиқӣ
дар байни онҳо тавозуни бардурӯғ медод. ``@property`` инро аз реша мебандад:
сатри номувофиқ сохта НАМЕШАВАД.

*** ЯГОНА НАВИСАНДАИ ``paid_amount`` ***

``services_payment.recalc_item_paid``. Ҳеҷ ҷо ``paid_amount += x`` нест —
ҳамеша ``Sum`` аз тақсимоти пардохтҳои ``confirmed``. Инкременти оддӣ пас аз
аввалин сторно, аввалин retry ё аввалин race тавозунро вайрон мекард ва
хатогӣ ХОМӮШ мемонд.

*** ЧАРО НАҚШАИ ``active`` ТАҲРИР НАМЕШАВАД ***

Ҷадвали қист ба муштарӣ фиристода шудааст ва ӯ аз рӯи он пул мегузаронад.
Тағйири хомӯшонаи сана ё маблағ маънои онро дорад, ки муштарӣ бе огоҳӣ ба
қарз меафтад. Тағйир танҳо тавассути ``restructure_plan`` (нақшаи ``v2`` +
сабаби ҳатмӣ) мегузарад.
"""

from __future__ import annotations

from decimal import Decimal

from django.db import models

from apps.common.domain import InventoryModel

from .models_contract import CustomerContract
from .models_customer import CustomerProfile
from .models_property import CustomerProperty

#: Псевдоними декоратори стандартии ``property`` — ниг. ``models_contract``:
#: майдони модел бо номи ``property`` онро дар БАДАНИ синф мепӯшонад.
python_property = property

__all__ = [
    "ACTIVE_SCHEDULE_STATUSES",
    "EDITABLE_PLAN_STATUSES",
    "OPEN_ITEM_STATUSES",
    "InstallmentAdjustment",
    "InstallmentAdjustmentKind",
    "InstallmentFrequency",
    "InstallmentItemStatus",
    "InstallmentPlan",
    "InstallmentPlanStatus",
    "InstallmentPlanVersion",
    "InstallmentScheduleItem",
]

_ZERO = Decimal("0.00")


class InstallmentFrequency(models.TextChoices):
    """Даврияти қистҳо.

    ``custom`` маънои «ҷадвалро корманд ДАСТӢ дод»-ро дорад (§35): генератор
    даъват намешавад, вале ҳамон санҷиши баробарӣ ба он низ тааллуқ дорад.
    """

    MONTHLY = "monthly", "Monthly"
    QUARTERLY = "quarterly", "Quarterly"
    CUSTOM = "custom", "Custom"


class InstallmentPlanStatus(models.TextChoices):
    """Ҳаёти нақша."""

    DRAFT = "draft", "Draft"
    ACTIVE = "active", "Active"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"
    RESTRUCTURED = "restructured", "Restructured"


class InstallmentItemStatus(models.TextChoices):
    """Ҳолати як сатри ҷадвал."""

    UPCOMING = "upcoming", "Upcoming"
    DUE = "due", "Due"
    PARTIALLY_PAID = "partially_paid", "Partially paid"
    PAID = "paid", "Paid"
    OVERDUE = "overdue", "Overdue"
    CANCELLED = "cancelled", "Cancelled"


#: Ҳолатҳое, ки таҳрири МУСТАҚИМи нақшаро мегузоранд.
EDITABLE_PLAN_STATUSES: frozenset[str] = frozenset({InstallmentPlanStatus.DRAFT})

#: Сатрҳое, ки ба ҷамъи ҷадвал ва ба тавозун дохил мешаванд.
ACTIVE_SCHEDULE_STATUSES: frozenset[str] = frozenset(
    set(InstallmentItemStatus.values) - {InstallmentItemStatus.CANCELLED}
)

#: Сатрҳое, ки ҳанӯз пурра пардохт нашудаанд (номзади тақсимоти пардохт).
OPEN_ITEM_STATUSES: frozenset[str] = frozenset(
    {
        InstallmentItemStatus.UPCOMING,
        InstallmentItemStatus.DUE,
        InstallmentItemStatus.PARTIALLY_PAID,
        InstallmentItemStatus.OVERDUE,
    }
)


class InstallmentPlan(InventoryModel):
    """Нақшаи қистҳои як муштарӣ барои як объект."""

    Frequency = InstallmentFrequency
    Status = InstallmentPlanStatus

    customer = models.ForeignKey(CustomerProfile, on_delete=models.CASCADE, related_name="plans")
    #: ``PROTECT``: объекте, ки нақшаи қист дорад, хомӯшона нест намешавад.
    property = models.ForeignKey(CustomerProperty, on_delete=models.PROTECT, related_name="plans")
    #: Ихтиёрӣ: нақша метавонад пеш аз ба имзо расидани шартнома сохта шавад.
    contract = models.ForeignKey(
        CustomerContract,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="plans",
    )
    plan_number = models.CharField(max_length=32)
    currency = models.CharField(max_length=3, default="TJS")
    total_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    down_payment = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    #: ``total_amount - down_payment`` — сервис онро ҳамеша аз нав ҳисоб
    #: мекунад, вале он майдон аст (на ``@property``), зеро ``Sum``-и SQL ва
    #: ҳисоботҳо бояд бе Python ба он расанд.
    financed_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    frequency = models.CharField(
        max_length=16, choices=InstallmentFrequency.choices, default=InstallmentFrequency.MONTHLY
    )
    status = models.CharField(
        max_length=16,
        choices=InstallmentPlanStatus.choices,
        default=InstallmentPlanStatus.DRAFT,
        db_index=True,
    )
    version = models.PositiveIntegerField(default=1)
    supersedes = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="superseded_by",
    )
    note = models.TextField(blank=True, default="")

    class Meta:
        db_table = "portal_installment_plan"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "plan_number"],
                name="uq_installment_plan_number",
            ),
            # Ҳеҷ маблағи МАНФӢ — на ҷамъ, на пешпардохт, на қарз.
            models.CheckConstraint(
                condition=models.Q(total_amount__gte=0)
                & models.Q(down_payment__gte=0)
                & models.Q(financed_amount__gte=0),
                name="ck_installment_plan_amounts_gte0",
            ),
            # Пешпардохт аз ҷамъ зиёд шуда наметавонад.
            models.CheckConstraint(
                condition=models.Q(down_payment__lte=models.F("total_amount")),
                name="ck_installment_plan_down_lte_total",
            ),
            models.CheckConstraint(
                condition=models.Q(version__gte=1),
                name="ck_installment_plan_version_gte1",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["customer", "status"]),
            models.Index(fields=["company", "property"]),
        ]

    @python_property
    def is_editable(self) -> bool:
        return self.status in EDITABLE_PLAN_STATUSES and not self.is_deleted

    def __str__(self) -> str:
        # БЕ маблағ ва БЕ PII.
        return self.plan_number


class InstallmentScheduleItem(InventoryModel):
    """Як сатри ҷадвали қист.

    ``principal`` + ``fee`` тақсими дохилии ҳамон ``amount``-анд ва барои
    ҳисоботи фоида лозиманд; тавозуни муштарӣ ҲАМЕША аз ``amount`` меояд, то
    ду манбаи ҳақиқат пайдо нашавад.
    """

    Status = InstallmentItemStatus

    plan = models.ForeignKey(InstallmentPlan, on_delete=models.CASCADE, related_name="items")
    sequence = models.PositiveIntegerField()
    due_date = models.DateField()
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    principal = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    fee = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    status = models.CharField(
        max_length=16,
        choices=InstallmentItemStatus.choices,
        default=InstallmentItemStatus.UPCOMING,
        db_index=True,
    )
    #: КЭШ. ЯГОНА нависанда — ``services_payment.recalc_item_paid``.
    paid_amount = models.DecimalField(max_digits=16, decimal_places=2, default=0)

    class Meta:
        db_table = "portal_installment_schedule_item"
        ordering = ["plan", "sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["plan", "sequence"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_installment_item_plan_seq",
            ),
            models.CheckConstraint(
                condition=models.Q(sequence__gte=1),
                name="ck_installment_item_seq_gte1",
            ),
            models.CheckConstraint(
                condition=models.Q(amount__gte=0)
                & models.Q(principal__gte=0)
                & models.Q(fee__gte=0)
                & models.Q(paid_amount__gte=0),
                name="ck_installment_item_amounts_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status", "due_date"]),
            models.Index(fields=["plan", "due_date"]),
        ]

    @property
    def outstanding_amount(self) -> Decimal:
        """``amount - paid_amount`` — ҲОСИЛШАВАНДА, на майдон (ниг. модул)."""
        return (self.amount or _ZERO) - (self.paid_amount or _ZERO)

    @property
    def is_open(self) -> bool:
        return self.status in OPEN_ITEM_STATUSES

    def __str__(self) -> str:
        return f"installment:{self.plan_id}:{self.sequence}"


class InstallmentPlanVersion(InventoryModel):
    """Сабти реструктуризатсияи нақша (v1 -> v2).

    ``effective_date`` аз ``applied_at`` ҶУДОСТ ва ин қасдан аст: қарор
    метавонад имрӯз қабул шавад, вале аз якуми моҳи оянда амал кунад.
    Омехтани онҳо маънои онро дошт, ки ҳисоботи «кай тағйир дода шуд» ва
    «аз кай эътибор дорад» ҳеҷ гоҳ ҷудо намешуданд.
    """

    plan = models.ForeignKey(InstallmentPlan, on_delete=models.CASCADE, related_name="versions")
    sequence = models.PositiveIntegerField()
    reason = models.TextField()
    #: ``{"before": {...}, "after": {...}}`` — бо ТАВОЗУНИ БОҚИМОНДАИ он лаҳза.
    snapshot = models.JSONField(default=dict, blank=True)
    effective_date = models.DateField(null=True, blank=True)
    applied_at = models.DateTimeField(null=True, blank=True)
    applied = models.BooleanField(default=False)
    new_plan = models.ForeignKey(
        InstallmentPlan,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="version_sources",
    )

    class Meta:
        db_table = "portal_installment_plan_version"
        ordering = ["plan", "sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["plan", "sequence"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_installment_plan_version_seq",
            ),
            models.CheckConstraint(
                condition=models.Q(sequence__gte=1),
                name="ck_installment_plan_version_seq_gte1",
            ),
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_installment_plan_version_reason_required",
            ),
        ]
        indexes = [models.Index(fields=["company", "plan"])]

    def __str__(self) -> str:
        return f"{self.plan_id} v.{self.sequence}"


class InstallmentAdjustmentKind(models.TextChoices):
    """Навъи ислоҳи нуқтавии ҷадвал."""

    DUE_DATE_SHIFT = "due_date_shift", "Due date shift"
    AMOUNT_CHANGE = "amount_change", "Amount change"
    FEE_WAIVER = "fee_waiver", "Fee waiver"
    DISCOUNT = "discount", "Discount"
    WRITE_OFF = "write_off", "Write off"
    OTHER = "other", "Other"


class InstallmentAdjustment(InventoryModel):
    """Ислоҳи НУҚТАВИИ ҷадвал (як сатр), бе сохтани нақшаи нав.

    Фарқ аз ``InstallmentPlanVersion``: он ҷо тамоми нақша аз нав сохта
    мешавад, ин ҷо як сатр (санаи муҳлат, бахшидани ҷарима) тағйир меёбад.
    Ҳарду сабаби ҲАТМӢ ва snapshot доранд — вагарна ислоҳи нуқтавӣ роҳи
    гурез аз версиягузорӣ мешуд.
    """

    Kind = InstallmentAdjustmentKind

    plan = models.ForeignKey(InstallmentPlan, on_delete=models.CASCADE, related_name="adjustments")
    item = models.ForeignKey(
        InstallmentScheduleItem,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="adjustments",
    )
    sequence = models.PositiveIntegerField()
    kind = models.CharField(
        max_length=20,
        choices=InstallmentAdjustmentKind.choices,
        default=InstallmentAdjustmentKind.OTHER,
    )
    reason = models.TextField()
    #: Метавонад МАНФӢ бошад (бахшидани ҷарима) — ҳамон мантиқи ``value_delta``.
    amount_delta = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    snapshot = models.JSONField(default=dict, blank=True)
    effective_date = models.DateField(null=True, blank=True)
    applied_at = models.DateTimeField(null=True, blank=True)
    applied = models.BooleanField(default=False)

    class Meta:
        db_table = "portal_installment_adjustment"
        ordering = ["plan", "sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["plan", "sequence"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_installment_adjustment_seq",
            ),
            models.CheckConstraint(
                condition=models.Q(sequence__gte=1),
                name="ck_installment_adjustment_seq_gte1",
            ),
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_installment_adjustment_reason_required",
            ),
        ]
        indexes = [models.Index(fields=["company", "plan"])]

    def __str__(self) -> str:
        return f"adjustment:{self.plan_id}:{self.sequence}"
