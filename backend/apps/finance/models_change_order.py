"""Фармоиши тағйирот ва ислоҳи буҷет (Phase 7.8).

*** ЧАРО ФАРМОИШИ ТАҒЙИРОТ ҲУҶҶАТИ АЛОҲИДА АСТ, НА ТАҲРИРИ БУҶЕТ ***

Дар сохтмон «плани аввал» ҳеҷ гоҳ то охир нигоҳ дошта намешавад: заминаи
ғайричашмдошт, тағйири лоиҳакашӣ ё хоҳиши фармоишгар маблағро иваз мекунад.
Агар ин тағйирот бо PATCH-и оддии буҷет меомад, ду чизи муҳим НАБУД мешуд:

1. **«План чӣ буд»** — рақами аслӣ, ки лоиҳа бо он оғоз шуд ва ҳамаи
   ҳисоботҳои гузашта ба он такя мекунанд.
2. **«Чаро иваз шуд ва кӣ иҷозат дод»** — ҳар як тини иловагӣ бояд сабаб,
   намуди тағйирот ва имзои тасдиқкунандаи худро дошта бошад.

Бинобар ин ин ҷо се модел ҳаст ва ҳар кадом ба як савол ҷавоб медиҳад:
``ChangeOrder`` — «чӣ ва чаро», ``ChangeOrderLine`` — «дар кадом коди
хароҷот ва чӣ қадар», ``ChangeOrderImpact`` — «дар ВОҚЕЪ чӣ иваз шуд».

*** ЧАРО ``ChangeOrderImpact`` ҶУДО АЗ САТРҲО ***

Сатрҳо НИЯТанд («мехоҳем 25 000 илова кунем»), impact НАТИҶАи амалист («буҷет
аз 100 000 ба 125 000 гузашт, шартнома аз 80 000 ба 105 000»). Ин ду ҳеҷ гоҳ
як чиз нестанд: ният метавонад тағйир ёбад, вале натиҷа далели таърихист.
Бе ҷадвали натиҷа саволи «CO-и №7 буҷети кадом версияро ба кадом рақам бурд»
пас аз як сол ҷавоб надошт.

Ҳамин ҷадвал ИДЕМПОТЕНТИИ татбиқро дар сатҳи БАЗА мебандад:
``uq_change_order_impact_target`` кафолат медиҳад, ки як CO ба як ҳадаф маҳз
ЯК бор зада мешавад — ҳатто агар ду дархости ҳамзамон аз ҳамаи санҷишҳои
қабати service бигзаранд.

*** ЧАРО ``ChangeOrderApproval`` НЕСТ ***

Муҳаррики тасдиқи Phase 6 (``procurement/services_approvals``) сиёсат, занҷири
қадамҳо, манъи худ-тасдиқ ва snapshot-и қарорро дорад ва
``ApprovalDocumentType.CHANGE_ORDER`` дар он сабт аст. Ҷадвали дуюми «имзоҳо»
ду манбаи ҳақиқат медод.

*** ПУЛ ***

Ҳар маблағ ``DecimalField(16, 2)`` + ``currency``, ҳар миқдор ``(16, 3)``,
нархи воҳид ``(16, 4)``. ``float`` ҲЕҶ ҶО.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.conf import settings
from django.db import models

from apps.common import exceptions as err
from apps.common.domain import InventoryModel

from .models_contract import ProjectContract
from .models_foundation import CostCode

__all__ = [
    "ChangeOrder",
    "ChangeOrderImpact",
    "ChangeOrderLine",
]


class ChangeOrder(InventoryModel):
    """Фармоиши тағйирот — ҳуҷҷати расмии «план иваз мешавад».

    【ЧАРО ``cost_impact`` МЕТАВОНАД МАНФӢ БОШАД】 тағйирот на танҳо илова
    мекунад: бекор кардани як қисми ҳаҷм ҳамон қадар тағйироти қонунист.
    Агар мо танҳо рақами мусбатро мегирифтем, камкунии ҳаҷм маҷбур мешуд
    роҳи дигар пайдо кунад (таҳрири мустақими буҷет) — ва маҳз ҳамон сӯрохие
    кушода мешуд, ки ин ҳуҷҷат мебандад.

    【ЧАРО ``applied_at`` ҶУДО АЗ ``status``】 «тасдиқ шуд» ва «ба буҷет/шартнома
    зада шуд» ду ҳодисаи гуногунанд ва байни онҳо вақт мегузарад. Танҳо
    ``applied_at`` (зери қулф хонда мешавад) ҷавоби дақиқи «оё пул аллакай
    ҳисоб шудааст» аст; ``status`` барои корбар аст, ``applied_at`` барои
    ҳисоб. ``ck_change_order_applied_requires_implemented`` ин дуро дар сатҳи
    БАЗА ҳамоҳанг нигоҳ медорад.

    【ЧАРО ДУ РАҚАМИ ВАҚТ (``effective_date`` ва ``applied_at``)】
    ``effective_date`` санаи КОРИИ эътибор аст (аз кай тағйирот амал мекунад
    ва ба кадом давраи молиявӣ мерасад), ``applied_at`` лаҳзаи ТЕХНИКИИ
    навишт. Омехтани онҳо маънои онро дошт, ки CO-и «аз 1-уми март» ҳангоми
    татбиқи дермондаи 20-уми март ба моҳи нодуруст меафтод.
    """

    class ChangeType(models.TextChoices):
        SCOPE_CHANGE = "scope_change", "Scope change"
        QUANTITY_CHANGE = "quantity_change", "Quantity change"
        PRICE_CHANGE = "price_change", "Price change"
        DESIGN_CHANGE = "design_change", "Design change"
        CLIENT_CHANGE = "client_change", "Client change"
        UNFORESEEN_CONDITION = "unforeseen_condition", "Unforeseen condition"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        UNDER_REVIEW = "under_review", "Under review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"
        IMPLEMENTED = "implemented", "Implemented"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="change_orders"
    )
    #: Шартномае, ки ин тағйирот ба он мезанад. ИХТИЁРӢ: тағйироти дохилии
    #: лоиҳа (масалан хароҷоти иловагии кори худӣ) шартнома надорад, вале
    #: буҷетро ҳамон тавр иваз мекунад.
    contract = models.ForeignKey(
        ProjectContract,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="change_orders",
    )
    #: Рақами дохилӣ — ``allocate_number(company, DocumentType.CHANGE_ORDER)``.
    number = models.CharField(max_length=32)
    title = models.CharField(max_length=255)
    change_type = models.CharField(
        max_length=24, choices=ChangeType.choices, default=ChangeType.SCOPE_CHANGE
    )
    #: Сабаб ҲАТМӢ — дар сатҳи БАЗА низ (``ck_change_order_reason_required``).
    #: Фармоиши тағйироти бесабаб пас аз як сол танҳо як рақами номафҳум аст.
    reason = models.TextField()
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    #: Ҷамъи ``amount``-и сатрҳо — ТАНҲО сервер менависад; метавонад МАНФӢ бошад.
    cost_impact = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    #: Таъсир ба ҷадвал бо рӯз. Метавонад манфӣ бошад (тезонидани корҳо) —
    #: маҳдудият қасдан нест.
    schedule_impact_days = models.IntegerField(default=0)
    currency = models.CharField(max_length=3, default="TJS")
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Санаи эътибори тағйирот — давраи молиявии ҳамин сана санҷида мешавад.
    effective_date = models.DateField(null=True, blank=True)
    #: Лаҳзаи ВОҚЕИИ татбиқ. ``NULL`` = ҳанӯз ба ҳеҷ ҳадаф зада нашудааст.
    applied_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "finance_change_order"
        ordering = ["-created_at", "number"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_change_order_company_number",
            ),
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_change_order_reason_required",
            ),
            # ``applied_at`` танҳо ҳамроҳи ҳолати ``implemented`` вуҷуд дошта
            # метавонад: сатре, ки «зада шудааст», вале дар ҳолати дигар аст,
            # маънои ду ҳақиқати гуногун дар як сатр мебуд.
            models.CheckConstraint(
                condition=models.Q(applied_at__isnull=True) | models.Q(status="implemented"),
                name="ck_change_order_applied_requires_implemented",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "contract"]),
        ]

    def __str__(self) -> str:
        return f"{self.number} — {self.title}"

    @property
    def is_applied(self) -> bool:
        """Ягона ҷавоби дурусти «оё ин CO аллакай ба рақамҳо зада шудааст»."""
        return self.applied_at is not None


class ChangeOrderLine(InventoryModel):
    """Тақсимоти таъсири молиявӣ аз рӯи кодҳои хароҷот.

    【ЧАРО ``amount`` СЕРВЕР-ҲИСОБ АСТ】 сатр метавонад «миқдор × нарх» бошад
    ё яклухт (миқдор холӣ -> миқдор = 1). Дар ҳарду ҳолат ҷамъро СЕРВЕР
    ҳисоб мекунад. Агар клиент ``amount``-и худро мефиристод, ``cost_impact``
    ва ҷамъи сатрҳо метавонистанд фарқ кунанд — ва он гоҳ маълум намешуд,
    кадом рақам ба буҷет мезанад.

    【ЧАРО ``amount`` МЕТАВОНАД МАНФӢ БОШАД】 сатри камкунӣ (``unit_rate``-и
    манфӣ) роҳи ягонаи ифодаи «ин боби корҳо кам мешавад» аст. Маҳдудияти
    ``amount >= 0``-и сатрҳои шартнома ин ҷо ҚАСДАН нест: он ҷо маблағи
    имзошуда буд, ин ҷо — ТАФОВУТ.
    """

    change_order = models.ForeignKey(ChangeOrder, on_delete=models.CASCADE, related_name="lines")
    cost_code = models.ForeignKey(
        CostCode, on_delete=models.PROTECT, related_name="change_order_lines"
    )
    description = models.CharField(max_length=255, blank=True, default="")
    quantity = models.DecimalField(max_digits=16, decimal_places=3, null=True, blank=True)
    unit = models.CharField(max_length=32, blank=True, default="")
    #: Метавонад МАНФӢ бошад — ниг. docstring-и синф.
    unit_rate = models.DecimalField(max_digits=16, decimal_places=4, null=True, blank=True)
    #: СЕРВЕР-ҳисоб: ``(quantity ё 1) × unit_rate``.
    amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "finance_change_order_line"
        ordering = ["created_at"]
        constraints = [
            # Миқдор ҳамеша мусбат аст; «камкунӣ» тавассути нархи МАНФӢ ифода
            # мешавад. Ду роҳи ифодаи як чиз (миқдори манфӣ ё нархи манфӣ)
            # ҳисоби ҷамъро ду хел мекард.
            models.CheckConstraint(
                condition=models.Q(quantity__isnull=True) | models.Q(quantity__gt=0),
                name="ck_change_order_line_qty_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "change_order"]),
            models.Index(fields=["company", "cost_code"]),
        ]

    def __str__(self) -> str:
        return f"{self.change_order_id}: {self.description or self.cost_code_id}"


#: Майдонҳое, ки пас аз сохтани impact ҳанӯз навишта мешаванд — танҳо
#: soft-delete-и техникӣ, на мазмуни далели таърихӣ (ҳамон қарордоди
#: ``BudgetSnapshot``).
_IMPACT_MUTABLE_FIELDS = frozenset({"deleted_at", "deleted_by", "updated_at"})


class ChangeOrderImpact(InventoryModel):
    """Сабти ТАҒЙИРНОПАЗИРи он чи дар ВОҚЕЪ иваз шуд (пеш/баъд).

    【ЧАРО ``target_id`` UUID АСТ, НА FK】 ҳадаф се навъи гуногун дорад (буҷет,
    шартнома, ӯҳдадорӣ) ва се сутуни nullable-и FK маънои «кадомаш пур аст?»-и
    доимиро медод — ҳамон дарси ``Commitment.source_id``. Як ҷуфти
    ``(target_type, target_id)`` як ҳадафро якмаъно нишон медиҳад ва ҳисоботи
    «ба ин буҷет кадом CO-ҳо заданд» як пурсиш мешавад.

    【ЧАРО САТР ТАҒЙИРНОПАЗИР АСТ】 ин далели таърихист: «дар фалон лаҳза
    буҷет аз X ба Y гузашт». Агар онро таҳрир кардан мумкин мебуд, тафтиши
    баъдӣ ҳеҷ такягоҳ надошт. ``save()`` танҳо soft-delete-ро мегузаронад.
    """

    class TargetType(models.TextChoices):
        BUDGET = "budget", "Project budget"
        CONTRACT = "contract", "Project contract"
        COMMITMENT = "commitment", "Commitment"

    change_order = models.ForeignKey(ChangeOrder, on_delete=models.CASCADE, related_name="impacts")
    target_type = models.CharField(max_length=16, choices=TargetType.choices)
    target_id = models.UUIDField(db_index=True)
    amount_before = models.DecimalField(max_digits=16, decimal_places=2)
    amount_after = models.DecimalField(max_digits=16, decimal_places=2)
    applied_at = models.DateTimeField()

    class Meta:
        db_table = "finance_change_order_impact"
        ordering = ["applied_at", "created_at"]
        constraints = [
            # *** ИНВАРИАНТИ КАЛИДИИ 7.8 ***
            # Як CO ба як ҳадаф маҳз ЯК бор мезанад. Ин ҳимояи ОХИРИН аз
            # ҳисоби дукарата аст: агар ду дархости ҳамзамон аз санҷиши
            # ``applied_at`` бигзаранд, база бозандаро мепартояд ва
            # ``services_change_order`` онро ба 409 табдил медиҳад.
            models.UniqueConstraint(
                fields=["company", "change_order", "target_type", "target_id"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_change_order_impact_target",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "change_order"]),
            models.Index(fields=["company", "target_type", "target_id"]),
        ]

    def __str__(self) -> str:
        return f"{self.target_type}:{self.target_id} {self.amount_before}->{self.amount_after}"

    @property
    def delta(self) -> Decimal:
        return self.amount_after - self.amount_before

    def save(self, *args: Any, **kwargs: Any) -> None:
        if not self._state.adding:
            touched = set(kwargs.get("update_fields") or ())
            if not touched or not touched <= _IMPACT_MUTABLE_FIELDS:
                raise err.BusinessRuleViolation(
                    "Сабти таъсири фармоиши тағйирот тағйирнопазир аст.",
                    details={"reason": "impact_immutable", "impact_id": str(self.pk)},
                )
        super().save(*args, **kwargs)
