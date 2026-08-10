"""Смета ва BOQ (Phase 7.3) — ЯК меъморӣ, фарқ танҳо дар ``kind``.

*** ЧАРО ЯК МОДЕЛ БАРОИ СМЕТА ВА BOQ ***

Смета (estimate) ва ведомости ҳаҷми корҳо (bill of quantities) як сохтор
доранд: сарлавҳа -> бахшҳо -> сатрҳо бо миқдор, воҳид ва нархи воҳид. Фарқ
дар МАҚСАД аст, на дар маълумот: смета арзёбии дохилист, BOQ ҳуҷҷати тендерӣ.
Ду модели ҷудогона маънои дукарата кардани ``recalc``, тасдиқ, муқоиса ва
``create_budget_draft`` — ва ногузир гум шудани яке аз санҷишҳо дар нусхаи
дуюм — медод. Бинобар ин як модел бо ``kind`` мемонад.

*** ЧАРО ``waste_percentage`` ДАР САТҲИ САТР ***

Ҳадарравии мавод аз кор ба кор фарқ мекунад (бетон ~2%, сафолпӯшӣ ~10%) ва
маҳз ҳамин дар сметаи сохтмон фарқи «нархи назариявӣ» ва «нархи воқеӣ»-ро
месозад. Фоизи умумии сатҳи ҳуҷҷат ин фарқро ҳамвор мекард ва сметаро
нодуруст мебаровард. Формула: ``amount = qty × (1 + waste/100) × rate``.

*** ПУЛ ***

``float`` ҲЕҶ ҶО. Ҷамъҳо ТАНҲО дар сервер (``services_estimate.recalc``).
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .models_foundation import CostCode

__all__ = [
    "Estimate",
    "EstimateItem",
    "EstimateSection",
]


class Estimate(InventoryModel):
    """Сарлавҳаи сметa/BOQ — версиядор, бо ҳамон lifecycle-и буҷет."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        APPROVED = "approved", "Approved"
        SUPERSEDED = "superseded", "Superseded"
        CANCELLED = "cancelled", "Cancelled"

    class Kind(models.TextChoices):
        ESTIMATE = "estimate", "Estimate"
        BOQ = "boq", "Bill of quantities"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="estimates"
    )
    number = models.CharField(max_length=32)
    name = models.CharField(max_length=255)
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.ESTIMATE)
    currency = models.CharField(max_length=3, default="TJS")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    version = models.PositiveIntegerField(default=1)

    #: Ҷамъи ``amount``-и сатрҳо — ТАНҲО ``services_estimate.recalc`` менависад.
    total = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))

    #: Се нақши одамӣ. ҲАР СЕ nullable: сметаи воридотӣ метавонад муаллифи
    #: дохилӣ надошта бошад, ва «тасдиқкунанда» то тасдиқ вуҷуд надорад.
    prepared_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    #: Кадом версия ин версияро иваз кард (танҳо барои ``superseded``).
    superseded_by = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="supersedes"
    )
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "finance_estimate"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_finance_estimate_company_number",
            ),
            models.UniqueConstraint(
                fields=["company", "project", "kind", "version"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_finance_estimate_project_kind_version",
            ),
            # Ҳамон сабаби буҷет: ду сметаи тасдиқшудаи ҳамзамони ҳамон навъ
            # ду «ҳақиқат»-и ҳаҷму нарх медод. Тасдиқи версияи нав версияи
            # кӯҳнаро дар ҲАМОН транзаксия `superseded` мекунад.
            models.UniqueConstraint(
                fields=["company", "project", "kind"],
                condition=models.Q(status="approved", deleted_at__isnull=True),
                name="uq_finance_estimate_one_approved_per_kind",
            ),
            models.CheckConstraint(
                condition=models.Q(total__gte=0),
                name="ck_finance_estimate_total_non_negative",
            ),
            models.CheckConstraint(
                condition=models.Q(version__gte=1),
                name="ck_finance_estimate_version_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "kind"]),
            models.Index(fields=["company", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.number} v{self.version}"


class EstimateSection(InventoryModel):
    """Бахши смета — гурӯҳбандии хондашавандаи сатрҳо (боби 1, боби 2…).

    Бахш ИХТИЁРӢ аст: сатр метавонад бе бахш бошад. Бахш ҳисоби худро надорад
    — ҷамъи бахш дар API аз рӯи сатрҳо ҳисоб мешавад, то ду манбаи ҳақиқат
    (сутуни кэш + сатрҳо) пайдо нашавад.
    """

    estimate = models.ForeignKey(Estimate, on_delete=models.CASCADE, related_name="sections")
    code = models.CharField(max_length=32)
    name = models.CharField(max_length=255)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "finance_estimate_section"
        ordering = ["sort_order", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "estimate", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_finance_estimate_section_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "estimate"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} — {self.name}"


class EstimateItem(InventoryModel):
    """Сатри смета/BOQ: миқдор × (1 + ҳадаррав) × нархи воҳид.

    Бар хилофи ``BudgetLine``, ин ҷо ``quantity`` ва ``unit_rate`` ҲАТМИАНД:
    сметa ҳамеша ҳаҷмро месанҷад — сатри «яклухт» ба смета тааллуқ надорад, он
    ба буҷет меравад.
    """

    estimate = models.ForeignKey(Estimate, on_delete=models.CASCADE, related_name="items")
    section = models.ForeignKey(
        EstimateSection, null=True, blank=True, on_delete=models.SET_NULL, related_name="items"
    )
    cost_code = models.ForeignKey(CostCode, on_delete=models.PROTECT, related_name="estimate_items")
    description = models.CharField(max_length=500, blank=True, default="")
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    uom = models.CharField(max_length=32, blank=True, default="")
    unit_rate = models.DecimalField(max_digits=16, decimal_places=4)
    waste_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    #: СЕРВЕР-ҳисоб — ниг. ``services_estimate.item_amount``.
    amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    building = models.ForeignKey(
        "properties.Building", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "finance_estimate_item"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_finance_estimate_item_quantity_positive",
            ),
            models.CheckConstraint(
                condition=models.Q(unit_rate__gte=0, amount__gte=0),
                name="ck_finance_estimate_item_money_non_negative",
            ),
            models.CheckConstraint(
                condition=models.Q(waste_percentage__gte=0, waste_percentage__lte=100),
                name="ck_finance_estimate_item_waste_range",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "estimate"]),
            models.Index(fields=["company", "cost_code"]),
        ]

    def __str__(self) -> str:
        return f"{self.cost_code_id}: {self.amount}"
