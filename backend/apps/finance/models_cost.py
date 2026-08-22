"""Хароҷоти ВОҚЕӢ, тақсим ва интиқоли он (Phase 7.6).

*** МАСЪАЛАИ МАРКАЗӢ: ҲИСОБИ ДУКАРАТА ***

Дар як лоиҳа СЕ ченаки пул вуҷуд дорад ва онҳо ҲЕҶ ГОҲ бо ҳам ҷамъ намешаванд:

===============  ====================================  =========================
Ченак            Аз куҷо меояд                         Ба кадом савол ҷавоб медиҳад
===============  ====================================  =========================
``committed``    ``Commitment`` (PO/шартнома)          «Чӣ қадар ваъда додаем?»
``accrual``      ``ProjectCostTransaction(accrual)``   «Мол омад — қарзи эҳтимолӣ чанд?»
``actual``       ``ProjectCostTransaction(actual)``    «Ҳисобномаи тасдиқшуда чанд аст?»
``cash``         ``ProjectCostTransaction(cash)``      «Аз касса чанд баромад?»
===============  ====================================  =========================

Ҳамон як хариди 10 000 сомонӣ ҳар чор ченакро мебинад: PO ӯҳдадорӣ месозад,
GRN accrual месозад, ҳисобномаи тасдиқшуда actual месозад, пардохт cash
месозад. Агар касе ин чорро ҷамъ кунад, лоиҳа 40 000 сомонӣ хароҷот нишон
медиҳад, дар ҳоле ки воқеан 10 000 харҷ шудааст. Бинобар ин ``basis`` МАЙДОНИ
ҶУДОКУНАНДА аст ва ҳар ҳисобот ҳар ченакро АЛОҲИДА мехонад
(``services_cost.project_cost_summary``).

*** ДОМИ АСОСӢ: GRN accrual + ҳисобномаи ҳамон GRN ***

Қабули мол (GRN) хароҷоти ЭҲТИМОЛӢ (accrual) месозад: мол дар анбор аст,
ҳисобнома ҳанӯз наомадааст, вале лоиҳа аллакай қарздор аст. Вақте ҳисобномаи
ҲАМОН қабул тасдиқ мешавад, ҳамон пул бори дуюм — ин дафъа ҳамчун ``actual`` —
меояд. Агар accrual боқӣ монад, ҳарду дар ҳисоботи «хароҷоти лоиҳа» пайдо
мешаванд ва рақам ДУ БАРОБАР мешавад.

Ҳимоя дар се қабат аст:

1. **База** — ``uq_cost_txn_company_source_basis``: як ``(манбаъ, basis)``
   маҳз ЯК сатр дорад. Retry-и шабака, celery-и дубора корандохта ё клики
   дубораи корбар сатри дуюм сохта НАМЕТАВОНАД.
2. **Сервис** — ``services_cost.actual_from_invoice`` ҳатман
   ``release_accrual``-и GRN-ҳои марбутро даъват мекунад: accrual сторно
   мешавад ва ҷамъи он ба сифр мефарояд.
3. **Ҳисобот** — ҷамъ ҳамеша аз рӯи ``basis`` ҷудо аст; ҳеҷ як endpoint
   «ҷамъи умумии хароҷот»-и ду ченакро намедиҳад.

*** ЧАРО СТОРНО ДУ САТР АСТ, НА ТАҲРИР ***

Сатри ``posted`` ҳуҷҷати ledger аст. Тағйири маблағи он маънои онро дошт, ки
ҳисоботи дирӯза бе ҳеҷ нишона нодуруст мешавад. Сторно сатри НАВи баръакс
(маблағи манфӣ) месозад ва аслиро ``reversed`` мекунад. Барои ҳамин
**ҷамъи ledger аз рӯи ``status IN (posted, reversed)`` меравад**: ҷуфти
«аслӣ + баръакс» худ ба худ ба сифр меафтад, дар ҳоле ки таърих пурра
мемонад. ``pending`` ягона ҳолати ҒАЙРИ-ledger аст.

*** ЧАРО САТРИ СТОРНО ``source_id`` НАДОРАД ***

Вагарна он ба ҳамон ``uq_cost_txn_company_source_basis`` мезад, ки маҳз барои
ҳимоя аз ҳисоби дукарата гузошта шудааст. Пайванди аслӣ ↔ сторно тавассути
``reversed_by`` нигоҳ дошта мешавад: ``original.reversed_by`` сатри баръаксро
нишон медиҳад, ``reversal.reverses`` — аслиро.

*** ПУЛ ***

Ҳар маблағ ``DecimalField(16, 2)`` + ``currency``, ҳар миқдор
``DecimalField(16, 3)``. ``float`` ҳеҷ ҷо.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .models_foundation import CostCategory, CostCode

__all__ = [
    "ALLOCATABLE_BASES",
    "LEDGER_STATUSES",
    "CostAllocation",
    "CostTransfer",
    "ProjectCostTransaction",
]

_ZERO = Decimal("0.00")


class ProjectCostTransaction(InventoryModel):
    """Як сатри ledger-и хароҷоти лоиҳа дар ЯК ченак (``basis``).

    【ЧАРО ``basis`` МАЙДОН АСТ, НА СЕ ҶАДВАЛИ ҶУДО】 се ҷадвал маънои се роҳи
    гуногуни «хароҷоти лоиҳа»-ро медод ва ҳар ҳисобот маҷбур мешуд UNION-и се
    ҷадвал созад — ҳамон дарси ``Commitment``-и 7.4. Як ҷадвал бо ``basis``
    имкон медиҳад, ки маҳдудияти ягонагӣ (``манбаъ + basis``) дар САТҲИ БАЗА
    гузошта шавад — маҳз он чизе, ки ҳисоби дукаратаро номумкин мекунад.

    【ЧАРО ``source_id`` FK НЕСТ】 манбаъ дар чор app-и гуногун аст (GRN дар
    анбор, ҳисобнома/пардохт дар молия, истеъмоли мавод дар анбор, истифодаи
    таҷҳизот дар equipment). Чор сутуни nullable-и FK ҳамон масъалаи «ду
    манбаи ҳамзамон пур»-ро меовард.

    【ЧАРО ``posted`` ТАҒЙИРНОПАЗИР АСТ】 ниг. docstring-и модул: ислоҳ танҳо
    сторно (``reverse_transaction``) ё интиқол (``CostTransfer``).
    """

    class SourceType(models.TextChoices):
        GOODS_RECEIPT = "goods_receipt", "Goods receipt"
        VENDOR_INVOICE = "vendor_invoice", "Vendor invoice"
        PAYMENT = "payment", "Payment"
        MATERIAL_CONSUMPTION = "material_consumption", "Material consumption"
        EQUIPMENT_USAGE = "equipment_usage", "Equipment usage"
        MANUAL = "manual", "Manual"

    class Basis(models.TextChoices):
        #: Қарзи ЭҲТИМОЛӢ: мол қабул шуд, ҳисобнома ҳанӯз нест.
        ACCRUAL = "accrual", "Accrual"
        #: Хароҷоти ВОҚЕӢ: ҳисобномаи ТАСДИҚШУДА.
        ACTUAL = "actual", "Actual"
        #: Ҳаракати ПУЛ: пардохт.
        CASH = "cash", "Cash"

    class Status(models.TextChoices):
        #: Ҳанӯз ба ledger нарафтааст — ягона ҳолати ТАҲРИРШАВАНДА.
        PENDING = "pending", "Pending"
        POSTED = "posted", "Posted"
        #: Сторно шуд. Сатр дар ledger МЕМОНАД (ниг. ``LEDGER_STATUSES``).
        REVERSED = "reversed", "Reversed"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="finance_cost_transactions"
    )
    cost_code = models.ForeignKey(
        CostCode, on_delete=models.PROTECT, related_name="cost_transactions"
    )
    #: Таснифи иқтисодӣ. ИХТИЁРӢ ва аз ``cost_code.category`` мерос гирифта
    #: мешавад — ниг. ``services_cost._resolve_category``.
    category = models.ForeignKey(
        CostCategory,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="cost_transactions",
    )
    source_type = models.CharField(max_length=24, choices=SourceType.choices)
    #: ID-и ҳуҷҷати манбаъ. ``NULL`` барои сабти дастӣ, сатри сторно ва
    #: сатрҳои интиқол — ниг. docstring-и модул.
    source_id = models.UUIDField(null=True, blank=True, db_index=True)
    basis = models.CharField(max_length=12, choices=Basis.choices)
    transaction_date = models.DateField()
    currency = models.CharField(max_length=3, default="TJS")
    #: Метавонад МАНФӢ бошад — маҳз сатри сторно ва тарафи «аз» -и интиқол.
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    quantity = models.DecimalField(max_digits=16, decimal_places=3, null=True, blank=True)
    description = models.CharField(max_length=512, blank=True, default="")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    posted_at = models.DateTimeField(null=True, blank=True)
    #: Сатри НАВе, ки инро сторно кард (пур танҳо дар сатри АСЛӢ).
    reversed_by = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="reverses"
    )
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    building = models.ForeignKey(
        "properties.Building", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )

    class Meta:
        db_table = "finance_project_cost_transaction"
        ordering = ["-transaction_date", "-created_at"]
        constraints = [
            # *** ҚУЛФИ АСОСИИ ЗИДДИ ҲИСОБИ ДУКАРАТА ***
            # Як ҳуҷҷати манбаъ дар ЯК ченак маҳз ЯК сатр дорад. Сатрҳои бе
            # манбаъ (дастӣ, сторно, интиқол) аз маҳдудият берунанд — вагарна
            # ду сабти дастии мустақил ба ҳам мезаданд.
            models.UniqueConstraint(
                fields=["company", "source_type", "source_id", "basis"],
                condition=models.Q(deleted_at__isnull=True, source_id__isnull=False),
                name="uq_cost_txn_company_source_basis",
            ),
            # Сатри сифрӣ ledger-ро васеъ мекунад ва ҳеҷ чизро намегӯяд.
            models.CheckConstraint(
                condition=~models.Q(amount=0),
                name="ck_cost_txn_amount_nonzero",
            ),
            # Миқдор ИШОРАИ маблағро такрор мекунад: сатри сторнои «10 тонна
            # бетон» ҳам маблағи манфӣ ҳам миқдори манфӣ дорад — вагарна
            # ҳисоботи «чанд тонна бетон харҷ шуд» пас аз сторно ҳамон 10-ро
            # нишон медод, дар ҳоле ки пул баргашта буд. Бинобар ин на
            # ``>= 0``, балки танҳо «сифр не».
            models.CheckConstraint(
                condition=models.Q(quantity__isnull=True) | ~models.Q(quantity=0),
                name="ck_cost_txn_quantity_nonzero",
            ),
            # ``posted_at`` ва ``status`` як ҳақиқатро мегӯянд — сатри
            # «posted бе вақти пост» дар ҳисоботи давра ноаён гум мешуд.
            models.CheckConstraint(
                condition=models.Q(status="pending", posted_at__isnull=True)
                | models.Q(status="posted", posted_at__isnull=False)
                | models.Q(status="reversed", posted_at__isnull=False),
                name="ck_cost_txn_posted_at_matches_status",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "basis"]),
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "cost_code"]),
            models.Index(fields=["company", "source_type", "source_id"]),
            models.Index(fields=["company", "transaction_date"]),
        ]

    def __str__(self) -> str:
        return f"{self.basis}:{self.amount} {self.currency} ({self.status})"

    @property
    def is_ledger(self) -> bool:
        """Оё ин сатр ба ҷамъбасти ledger дохил мешавад (ниг. модул)."""
        return self.status in LEDGER_STATUSES

    @property
    def allocated_amount(self) -> Decimal:
        """Ҷамъи тақсимҳо. Аз prefetch мехонад, то дар рӯйхат N+1 нашавад."""
        total = sum((row.amount for row in self.allocations.all()), _ZERO)
        return Decimal(total).quantize(Decimal("0.01"))

    @property
    def unallocated_amount(self) -> Decimal:
        """Қисми ҳанӯз тақсимнашуда — ``amount − Σ allocations``.

        Тақсими ҚИСМАН иҷозат аст: аксар вақт ҳисобнома фавран пурра ба
        кодҳои хароҷот тақсим намешавад ва боқимонда рӯзи дигар меояд. Маҳз
        барои ҳамин ин ҷо як рақами ошкор ҳаст — вагарна «чӣ қадар ҳанӯз
        тақсим нашудааст» дар ҳар ҳисобот аз нав ҳисоб мешуд.
        """
        return self.amount - self.allocated_amount


#: Ҳолатҳое, ки сатр ба ҷамъбасти ledger дохил мешавад.
#:
#: 【ЧАРО ``reversed`` ҲАМ ҲАСТ】 сторно сатри НАВи манфӣ месозад ва аслиро
#: ``reversed`` мекунад. Агар ҷамъ танҳо ``posted``-ро мегирифт, ҷуфт
#: ``0 + (−X) = −X`` медод — яъне сторно на танҳо хароҷотро бекор мекард,
#: балки лоиҳаро «даромаднок» нишон медод. Бо ҳарду ҳолат ҷуфт маҳз ба сифр
#: меафтад ва таърих пурра мемонад.
LEDGER_STATUSES: tuple[str, ...] = (
    ProjectCostTransaction.Status.POSTED,
    ProjectCostTransaction.Status.REVERSED,
)

#: Ченакҳое, ки ба кодҳои хароҷот ТАҚСИМ мешаванд (``CostAllocation``).
#:
#: 【ЧАРО ``cash`` ДАРУН НЕСТ】 ``cash`` ҳаракати ПУЛ аст, на хароҷот: ҳамон
#: ҳисобномаи 10 000 як бор ҳамчун ``actual`` меояд ва боз як бор ҳамчун
#: ``cash`` вақте пулаш рафт. Агар «тақсимнашуда» ҳарду (ва ба болои он
#: ``accrual``-ро) ҷамъ мекард, як хариди воқеӣ СЕ баробар ҳисоб мешуд ва
#: корти огоҳии «пули бесоҳиб» се баробар варам мекард. Тақсим танҳо ба
#: ченакҳои ХАРОҶОТ маъно дорад.
ALLOCATABLE_BASES: tuple[str, ...] = (
    ProjectCostTransaction.Basis.ACCRUAL,
    ProjectCostTransaction.Basis.ACTUAL,
)


class CostAllocation(InventoryModel):
    """Тақсими як сатри хароҷот байни кодҳо/гиреҳҳо/биноҳо.

    【ЧАРО ҶАДВАЛИ ҶУДО, НА МАЙДОНҲОИ ТРАНЗАКСИЯ】 як ҳисобномаи бетон ба се
    гиреҳи WBS ва ду бино рафта метавонад. Бе ҷадвали тақсим ё ҳар ҳисобнома
    маҷбур мешуд ба чанд ҳуҷҷат бурида шавад (ва мутобиқати сеҷониба
    мешикаст), ё «ин пул ба кадом кор рафт» умуман ҷавоб намедошт.

    【ИНВАРИАНТИ АСОСӢ】 ``Σ allocations ≤ transaction.amount``. Зиёдтар
    тақсим кардан маънои сохтани пули НАВ аз ҳеҷ буд: ҷамъи кодҳои хароҷот аз
    ҷамъи ҳуҷҷатҳо мегузашт ва план-факт ҳеҷ гоҳ намехонд. Санҷиш дар
    ``services_cost.allocate`` аст — база наметавонад ҷамъи сатрҳои хоҳарро
    бубинад.

    【ЧАРО ``percentage`` СЕРВЕР-ҲИСОБ АСТ】 фоиз ва маблағ ду ифодаи ҲАМОН
    рақаманд. Агар клиент ҳардуро мефиристод, дар ҳуҷҷат ду ҳақиқат пайдо
    мешуд ва фарқи ҳатто як тин ба ҷамъбасти лоиҳа мерафт.
    """

    transaction = models.ForeignKey(
        ProjectCostTransaction, on_delete=models.CASCADE, related_name="allocations"
    )
    cost_code = models.ForeignKey(
        CostCode, on_delete=models.PROTECT, related_name="cost_allocations"
    )
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    building = models.ForeignKey(
        "properties.Building", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    task = models.ForeignKey(
        "construction.ConstructionTask",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    #: СЕРВЕР-ҳисоб: ``amount / transaction.amount × 100``.
    percentage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    class Meta:
        db_table = "finance_cost_allocation"
        ordering = ["created_at"]
        constraints = [
            # Тақсими сифрӣ ё манфӣ маъно надорад: «ҳиссаи манфии кор» вуҷуд
            # надорад, ислоҳ тавассути ``CostTransfer`` меравад.
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="ck_cost_allocation_amount_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(percentage__isnull=True)
                | models.Q(percentage__gte=0, percentage__lte=100),
                name="ck_cost_allocation_percentage_range",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "transaction"]),
            models.Index(fields=["company", "cost_code"]),
        ]

    def __str__(self) -> str:
        return f"alloc({self.transaction_id}) {self.amount}"


class CostTransfer(InventoryModel):
    """Интиқоли хароҷот аз як коди хароҷот ба дигар — БЕ даст задан ба аслӣ.

    【ЧАРО САТРИ АСЛӢ ДАСТ НАМЕХӮРАД】 сатри ``posted`` ба ҳисоботи расмии моҳ
    рафтааст. Агар интиқол ``cost_code``-и онро иваз мекард, ҳисоботи дирӯза
    бе ҳеҷ нишона дигар мешуд ва «чаро рақам иваз шуд» ҷавоб намедошт.
    Бинобар ин ``apply`` ДУ сатри НАВ месозад: аз коди кӯҳна ``−amount``, ба
    коди нав ``+amount``. Ҷамъи умумии лоиҳа тағйир намеёбад, вале тақсим аз
    рӯи кодҳо дуруст мешавад ва ҳар ду ҳаракат дар ledger дида мешаванд.

    【ЧАРО СЕ ҲОЛАТ】 ``draft`` — лоиҳаи интиқол, ҳанӯз ҳеҷ чиз дар ledger нест;
    ``approved`` — тасдиқкунанда розӣ шуд (ваколати ҷудо: ``approve_budget``);
    ``applied`` — сатрҳо сохта шуданд. Бе ҳолати миёна ҳар кас метавонист
    хароҷотро байни кодҳо кӯчонад ва аз ҳадди буҷети як код халос шавад.

    【ЧАРО ``reason`` ДАР САТҲИ БАЗА ҲАТМИСТ】 интиқоли бесабаб маҳз он аст, ки
    аз аудит пинҳон карда мешавад: пул аз коди аз буҷет гузашта ба коди озод
    мекӯчад ва ҳеҷ кас намедонад чаро.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        APPROVED = "approved", "Approved"
        APPLIED = "applied", "Applied"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="finance_cost_transfers"
    )
    from_cost_code = models.ForeignKey(
        CostCode, on_delete=models.PROTECT, related_name="cost_transfers_out"
    )
    to_cost_code = models.ForeignKey(
        CostCode, on_delete=models.PROTECT, related_name="cost_transfers_in"
    )
    from_wbs = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    to_wbs = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    currency = models.CharField(max_length=3, default="TJS")
    #: Санаи ledger-и ду сатри сохташаванда — ``ensure_open`` маҳз инро
    #: месанҷад. Ҷудо аз ``created_at``: интиқол метавонад имрӯз сабт шавад,
    #: вале ба моҳи гузашта тааллуқ дошта бошад (агар он ҳанӯз кушода бошад).
    transfer_date = models.DateField()
    reason = models.TextField()
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    applied_at = models.DateTimeField(null=True, blank=True)
    #: Ду сатре, ки ``apply`` сохт. ``PROTECT``: сатри ledger бе ҳуҷҷати
    #: интиқоли худ намемонад ва баръакс.
    from_transaction = models.ForeignKey(
        ProjectCostTransaction,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="transfers_out",
    )
    to_transaction = models.ForeignKey(
        ProjectCostTransaction,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="transfers_in",
    )

    class Meta:
        db_table = "finance_cost_transfer"
        ordering = ["-transfer_date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="ck_cost_transfer_amount_gt0",
            ),
            # Интиқол ба ХУДИ ҳамон код ду сатри ба ҳам баробарро месохт, ки
            # ҳамдигарро бекор мекунанд — ledger шӯриш мегирифт, натиҷа сифр.
            models.CheckConstraint(
                condition=~models.Q(from_cost_code=models.F("to_cost_code")),
                name="ck_cost_transfer_codes_differ",
            ),
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_cost_transfer_reason_required",
            ),
            models.CheckConstraint(
                condition=models.Q(status="applied", applied_at__isnull=False)
                | (~models.Q(status="applied") & models.Q(applied_at__isnull=True)),
                name="ck_cost_transfer_applied_at_matches_status",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "from_cost_code"]),
            models.Index(fields=["company", "to_cost_code"]),
        ]

    def __str__(self) -> str:
        return f"transfer {self.amount} {self.currency} [{self.status}]"
