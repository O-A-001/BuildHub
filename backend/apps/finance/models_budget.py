"""Буҷети лоиҳа (Phase 7.2): версия, сатрҳо ва snapshot-и тағйирнопазир.

*** ЧАРО БУҶЕТ ВЕРСИЯДОР АСТ, НА ТАҲРИРШАВАНДА ***

Буҷети тасдиқшуда асоси ҳамаи муқоисаҳои план-факт, ӯҳдадорӣ ва пешбинист.
Агар онро таҳрир кардан мумкин мебуд, ҳисоботи дирӯза бе ҳеҷ нишона нодуруст
мешуд — «план» дар ҳар лаҳза чизи дигаре мебуд. Бинобар ин ислоҳ ТАНҲО
тавассути версияи нав меравад: ``create_revision`` версияи ``v+1``-и draft
месозад, ва ҳангоми тасдиқи он версияи қаблӣ ``superseded`` мешавад. Таърих
пурра боқӣ мемонад ва ҳар ҳисобот метавонад бигӯяд «ин рақам аз версияи 2».

*** ЧАРО ЯК ВЕРСИЯИ ``approved`` ДАР ЯК ЛОИҲА ***

Ду буҷети тасдиқшудаи ҳамзамон маънои ду «план»-и гуногун барои ҳамон лоиҳа
дорад ва ҳар пурсиши «буҷети ҷорӣ» натиҷаи тасодуфӣ медод. Ин инвариант дар
сатҳи БАЗА баста шудааст (``uq_finance_budget_one_approved_per_project``) —
на дар қабати service: ду тасдиқи ҳамзамон аз ҳар санҷиши пеш аз навишт
мегузаранд ва танҳо constraint бозандаро мепартояд (-> ``BudgetVersionConflict``).

*** ЧАРО ``BudgetApproval`` НЕСТ ***

Муҳаррики тасдиқи Phase 6 (``procurement/services_approvals``) аллакай сиёсат,
занҷири қадамҳо, манъи худ-тасдиқ ва snapshot-и қарорро дорад ва
``ApprovalDocumentType.BUDGET`` дар он сабт аст. Ҷадвали дуюми «имзоҳо» ду
манбаи ҳақиқат медод.

*** ПУЛ ***

Ҳар маблағ ``DecimalField(16, 2)``, нарх ``(16, 4)``, миқдор ``(16, 3)``.
``float`` ҲЕҶ ҶО: ҷамъи ҳазор сатр дар ду мошин ду натиҷа медод.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.conf import settings
from django.db import models

from apps.common import exceptions as err
from apps.common.domain import InventoryModel

from .models_foundation import CostCategory, CostCode

__all__ = [
    "BudgetLine",
    "BudgetLineSource",
    "BudgetSnapshot",
    "ProjectBudget",
]


class BudgetLineSource(models.TextChoices):
    """Аз куҷо сатри буҷет омад — барои пайгирии этимоднокии рақам.

    【ЧАРО ЛОЗИМ АСТ】 сатри аз смета кӯчонидашуда ва сатри дастӣ этимоднокии
    гуногун доранд; ҳангоми таҳлили тафовут аввалин савол ҳамеша «ин рақам аз
    куҷост» мебошад. Бе ин сутун ҷавоб танҳо дар audit мемонд.
    """

    MANUAL = "manual", "Manual"
    ESTIMATE = "estimate", "Estimate"
    BOQ = "boq", "Bill of quantities"
    CONTRACT = "contract", "Contract"
    IMPORT = "import", "Import"


class ProjectBudget(InventoryModel):
    """Буҷети лоиҳа — сарлавҳаи версиядори маҷмӯи сатрҳо.

    ``total_budget`` ва ``contingency`` кэши СЕРВЕРанд: онҳоро танҳо
    ``services_budget.recalc_totals`` менависад ва ҳеҷ serializer қимати
    клиентро қабул намекунад (-> ``BudgetTotalInvalid``).
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        APPROVED = "approved", "Approved"
        SUPERSEDED = "superseded", "Superseded"
        CANCELLED = "cancelled", "Cancelled"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="budgets"
    )
    number = models.CharField(max_length=32)
    name = models.CharField(max_length=255)
    currency = models.CharField(max_length=3, default="TJS")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    #: Версияи буҷет дар доираи лоиҳа: 1, 2, 3… ``create_revision`` онро
    #: меафзояд ва ``uq_finance_budget_project_version`` такрорро мебандад.
    version = models.PositiveIntegerField(default=1)

    #: Ҷамъи ``amount``-и сатрҳо — ТАНҲО сервер менависад.
    total_budget = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    #: Ҷамъи ``contingency``-и сатрҳо — ТАНҲО сервер менависад. Захира ҷудо
    #: нигоҳ дошта мешавад, зеро «плани кор» ва «захираи хатар» ду рақами
    #: гуногуни идоракунианд ва омехтани онҳо тафовутро пинҳон мекард.
    contingency = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    #: *** Phase 7.8 *** Ҷамъи ``cost_impact``-и фармоишҳои тағйироти
    #: ТАТБИҚШУДА. Метавонад МАНФӢ бошад (камкунии ҳаҷм).
    #:
    #: 【ЧАРО МАЙДОНИ АЛОҲИДА, НА САТРИ НАВИ БУҶЕТ】 сатри нав дар ``lines``
    #: ба ``recalc_totals`` мерафт ва ``total_budget``-ро мебардошт — яъне
    #: «плани аслӣ» бесадо иваз мешуд ва саволи «буҷети аввал чӣ буд» дигар
    #: ҷавоб надошт. Бо ин сутун ``total_budget`` даст нахӯрда мемонад ва
    #: ``current_total = total_budget + approved_changes_total`` мешавад:
    #: ҳарду рақам дар API дида мешаванд ва ҳеҷ гоҳ омехта намешаванд.
    #:
    #: Танҳо ``services_change_order.apply`` инро менависад — ҳеҷ serializer
    #: ва ҳеҷ ҷои дигар.
    approved_changes_total = models.DecimalField(
        max_digits=16, decimal_places=2, default=Decimal("0.00")
    )

    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    #: Кадом версия ин версияро иваз кард (танҳо барои ``superseded``).
    superseded_by = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="supersedes"
    )
    #: Сметае, ки ин буҷет аз он сохта шуд (``create_budget_draft``). Пайванди
    #: ИХТИЁРӢ: буҷети дастӣ сарчашма надорад.
    source_estimate = models.ForeignKey(
        "finance.Estimate",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="budget_drafts",
    )
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "finance_project_budget"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_finance_budget_company_number",
            ),
            models.UniqueConstraint(
                fields=["company", "project", "version"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_finance_budget_project_version",
            ),
            # *** ИНВАРИАНТИ КАЛИДИИ 7.2 ***
            # Дар як лоиҳа маҳз ЯК буҷети тасдиқшудаи зинда. Ҳангоми тасдиқи
            # версияи нав, версияи кӯҳна дар ҲАМОН транзаксия аввал
            # `superseded` мешавад — вагарна ҳамин constraint кор мекунад ва
            # `services_budget` онро ба `BudgetVersionConflict` (409) табдил
            # медиҳад.
            models.UniqueConstraint(
                fields=["company", "project"],
                condition=models.Q(status="approved", deleted_at__isnull=True),
                name="uq_finance_budget_one_approved_per_project",
            ),
            models.CheckConstraint(
                condition=models.Q(total_budget__gte=0, contingency__gte=0),
                name="ck_finance_budget_amounts_non_negative",
            ),
            models.CheckConstraint(
                condition=models.Q(version__gte=1),
                name="ck_finance_budget_version_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.number} v{self.version}"

    @property
    def grand_total(self) -> Decimal:
        """План + захира. Ҳисоби соф — дар база сутун надорад."""
        return (self.total_budget or Decimal("0.00")) + (self.contingency or Decimal("0.00"))

    @property
    def original_total(self) -> Decimal:
        """Буҷети АСЛӢ — ҷамъи сатрҳо, ки фармоиши тағйирот ба он даст намезанад.

        Номи ошкоро қасдан: ``total_budget`` дар API метавонист ҳамчун «буҷети
        ҷорӣ» фаҳмида шавад. Пас аз 7.8 ду рақам ҳаст ва ҳар кадом номи худро
        дорад — ``original_total`` ва ``current_total``.
        """
        return self.total_budget or Decimal("0.00")

    @property
    def current_total(self) -> Decimal:
        """Буҷети ҶОРӢ = аслӣ + ҷамъи фармоишҳои тағйироти татбиқшуда."""
        return self.original_total + (self.approved_changes_total or Decimal("0.00"))


class BudgetLine(InventoryModel):
    """Сатри буҷет: «чӣ қадар пул ба кадом коди хароҷот ва куҷо».

    【ДУ ШАКЛИ САТР】
    1. **Ҳисобшаванда** — ``quantity`` ва ``unit_rate`` дода шудаанд; он гоҳ
       ``amount`` СЕРВЕР аст: ``quantize(quantity × unit_rate, 0.01)``.
       Қимати мухолифи клиент рад мешавад (``BudgetTotalInvalid``).
    2. **Яклухт (lump sum)** — миқдор/нарх маъно надоранд (масалан «иҷозатнома»
       ё «хизмати муҳандисӣ»); он гоҳ ``amount``-ро клиент медиҳад. Маҳз барои
       ҳамин ``quantity``/``unit_rate`` nullable-анд, на ``default=0``: сифр
       маънои «нархи нол» мебуд, на «нарх татбиқ намешавад».

    ``building``/``wbs_node`` доираи ҷойгиршавӣ мебахшанд ва ҲАТМАН ба ҳамон
    лоиҳаи буҷет тааллуқ доранд — санҷиши cross-project дар
    ``services_budget`` аст (база FK-и лоиҳаи бегонаро намебинад).
    """

    budget = models.ForeignKey(ProjectBudget, on_delete=models.CASCADE, related_name="lines")
    cost_code = models.ForeignKey(CostCode, on_delete=models.PROTECT, related_name="budget_lines")
    category = models.ForeignKey(
        CostCategory, null=True, blank=True, on_delete=models.SET_NULL, related_name="budget_lines"
    )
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

    description = models.CharField(max_length=500, blank=True, default="")
    quantity = models.DecimalField(max_digits=16, decimal_places=3, null=True, blank=True)
    unit = models.CharField(max_length=32, blank=True, default="")
    unit_rate = models.DecimalField(max_digits=16, decimal_places=4, null=True, blank=True)
    #: СЕРВЕР-ҳисоб ҳангоми мавҷудияти ``quantity``+``unit_rate``.
    amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    contingency = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    notes = models.TextField(blank=True, default="")
    source = models.CharField(
        max_length=16, choices=BudgetLineSource.choices, default=BudgetLineSource.MANUAL
    )
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "finance_budget_line"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gte=0, contingency__gte=0),
                name="ck_finance_budget_line_amounts_non_negative",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity__isnull=True) | models.Q(quantity__gte=0),
                name="ck_finance_budget_line_quantity_non_negative",
            ),
            models.CheckConstraint(
                condition=models.Q(unit_rate__isnull=True) | models.Q(unit_rate__gte=0),
                name="ck_finance_budget_line_rate_non_negative",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "budget"]),
            models.Index(fields=["company", "cost_code"]),
        ]

    def __str__(self) -> str:
        return f"{self.cost_code_id}: {self.amount}"


#: Майдонҳое, ки пас аз сохтани snapshot ҳанӯз навишта мешаванд — танҳо
#: soft-delete-и техникӣ (нигоҳдории ҳаёт), на мазмуни snapshot.
_SNAPSHOT_MUTABLE_FIELDS = frozenset({"deleted_at", "deleted_by", "updated_at"})


class BudgetSnapshot(InventoryModel):
    """Нусхаи ЯХЗАДАи буҷет дар лаҳзаи тасдиқ.

    【ЧАРО JSON, НА ҶАДВАЛИ САТРҲОИ ТАКРОРӢ】 snapshot ҳеҷ гоҳ пурсида
    намешавад (``WHERE cost_code = …``) — он далели таърихист: «дар 2026-08-09
    буҷет маҳз ҳамин буд». Ҷадвали дуюми сатрҳо ҳамон схемаро дучанд мекард ва
    ҳар migration-и ``BudgetLine`` бояд ба он ҳам татбиқ мешуд.

    【ЧАРО ``save()`` МАҲДУД АСТ】 «тағйирнопазир» бояд ИНВАРИАНТ бошад, на
    қарордоди хушбоварона. API роҳи навсозӣ надорад, вале коди хидматии
    оянда метавонад тасодуфан ``snapshot.payload = …; save()`` кунад — ва
    далели таърихӣ бесадо тағйир меёфт. Ин ҷо чунин навишт хатои ошкоро
    медиҳад; танҳо soft-delete иҷозат аст.
    """

    budget = models.ForeignKey(ProjectBudget, on_delete=models.CASCADE, related_name="snapshots")
    taken_at = models.DateTimeField(db_index=True)
    #: Нусхаи пурраи сарлавҳа + сатрҳо ҳамчун JSON-и ҳамвор (ниг.
    #: ``services_budget.build_snapshot_payload``).
    payload = models.JSONField(default=dict)

    class Meta:
        db_table = "finance_budget_snapshot"
        ordering = ["-taken_at"]
        indexes = [
            models.Index(fields=["company", "budget"]),
        ]

    def __str__(self) -> str:
        return f"snapshot({self.budget_id})"

    def save(self, *args: Any, **kwargs: Any) -> None:
        if not self._state.adding:
            touched = set(kwargs.get("update_fields") or ())
            if not touched or not touched <= _SNAPSHOT_MUTABLE_FIELDS:
                raise err.BusinessRuleViolation(
                    "Snapshot-и буҷет тағйирнопазир аст.",
                    details={"reason": "snapshot_immutable", "snapshot_id": str(self.pk)},
                )
        super().save(*args, **kwargs)
