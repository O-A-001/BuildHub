"""Ҳисобномаи таъминкунанда ва пардохт (Phase 7.5).

*** ЧАРО ДУ РАҚАМ ДАР ҲАР ҲУҶҶАТ ***

``number`` рақами ДОХИЛИИ BuildHub аст (``INV-2026-000001`` /
``PAY-2026-000001`` аз ``allocate_number``) — ҳеҷ гоҳ такрор намешавад ва
истинодҳои дохилӣ маҳз ба он баста мешаванд. ``invoice_number`` бошад рақами
ҲУҶҶАТИ КОҒАЗӢ аст, ки худи таъминкунанда навиштааст: он аз ширкат ба ширкат
такрор мешавад, шакли худро дорад ва аз ихтиёри мо берун аст. Якеро бо дигаре
омехтан ду бадӣ меовард — ё рақами дохилӣ ба хоҳиши таъминкунанда тағйир
меёфт, ё рақами воқеии ҳисобнома дар система намемонд ва мутобиқати
пардохтҳо бо ҳуҷҷати коғазӣ ғайриимкон мешуд.

*** ЧАРО ТАКРОРИ ҲИСОБНОМА ДАР САТҲИ БАЗА БАСТА АСТ ***

Пардохти дукаратаи ҳамон як ҳисобнома гаронтарин хатои маъмулии ҳисобдории
таъминот аст: ҳамон коғаз ду маротиба ворид мешавад (як бор аз почта, як бор
аз муҳосиби объект) ва ду маротиба пардохт мегардад. Санҷиши сатҳи барнома
кофӣ нест — ду дархости ҳамзамон ҳарду онро мегузаранд. Бинобар ин
``uq_vendor_invoice_supplier_number`` (таъминкунандаи феҳрист) ва
``uq_vendor_invoice_counterparty_number`` (тарафи бе феҳрист) дар БАЗА
меистанд ва хатои онҳо ба ``InvoiceDuplicate`` (409) табдил мешавад.

*** ЧАРО ``paid_amount`` МАЙДОН АСТ, ВАЛЕ ``outstanding_amount`` НЕ ***

``paid_amount`` кэши СЕРВЕР аст: он дар ҳар рӯйхати ҳисобномаҳо ва дар ҳар
ҳисоботи қарз хонда мешавад ва ҳисоби он дар парвоз (ҷамъи allocation-ҳо дар
ҳар сатр) ҳисоботро ба N+1 табдил медод. Танҳо ``services_payment`` онро
менависад. ``outstanding_amount`` бошад ТАРҲИ СОДДАи ду майдон аст — кэши
сеюм ду ҳақиқати боз ҳам бештар медод ва ҳеҷ пурсишро сабук намекард.

*** ПУЛ ***

Ҳар маблағ ``DecimalField(16, 2)`` + ``currency``, ҳар миқдор
``DecimalField(16, 3)``, нархи воҳид ``DecimalField(16, 4)``. ``float`` ҳеҷ ҷо.
"""

from __future__ import annotations

from decimal import Decimal

from django.db import models

from apps.common.domain import InventoryModel

from .models_contract import ProjectContract, ProjectContractLine
from .models_foundation import CostCode

__all__ = [
    "APPROVED_INVOICE_STATUSES",
    "MATCH_FLAGS",
    "PAYABLE_INVOICE_STATUSES",
    "InvoiceAttachment",
    "PaymentAllocation",
    "PaymentRecord",
    "VendorInvoice",
    "VendorInvoiceLine",
]

#: Маҷмӯи ПӮШИДАи flag-ҳои мутобиқати сеҷониба. Рӯйхати сахт қасдан аст:
#: ``match_flags`` ба UI, ба ҳисобот ва ба қоидаи блоки ``approve`` меравад ва
#: сатри «озод»-и тасодуфӣ ҳамаи серо хомӯшона мешикаст.
MATCH_FLAGS: tuple[str, ...] = (
    "quantity_variance",
    "price_variance",
    "missing_receipt",
    "over_invoice",
    "duplicate_invoice",
    "missing_po",
)

#: Ҳолатҳое, ки ҳисобнома дар онҳо ТАСДИҚШУДА ҳисоб мешавад — яъне сатрҳояш
#: ба ҳисоби «чӣ қадар аллакай ҳисобнома шудааст» дохил мешаванд.
#:
#: 【ЧАРО ЯК РӮЙХАТ】 ҳам ``services_invoice.match`` ҳам ҳисоботи қарз ба ҳамин
#: маҷмӯа такя мекунанд. Нусхаи дуюм ногузир аз аслаш ҷудо мешуд ва он гоҳ
#: ҳисобномаи пардохтшуда дар мутобиқат «ҳисоб намешуд» ва over-invoice ноаён
#: мемонд.
APPROVED_INVOICE_STATUSES: tuple[str, ...] = (
    "approved",
    "partially_paid",
    "paid",
    "disputed",
)

#: Ҳолатҳое, ки ба ҳисобнома пардохт баста мешавад. ``disputed`` қасдан НЕСТ:
#: ҳисобномаи баҳсӣ то ҳалли баҳс пардохт намешавад.
PAYABLE_INVOICE_STATUSES: tuple[str, ...] = ("approved", "partially_paid")


class VendorInvoice(InventoryModel):
    """Ҳисобномаи таъминкунанда — «ба мо чӣ қадар ҳисоб карданд».

    【ЧАРО СЕ ПАЙВАНДИ ИХТИЁРӢ (``contract``/``purchase_order``/сатрҳо)】
    Ҳисобнома дар сохтмон аз се роҳи гуногун меояд: аз фармоиши харид (мавод),
    аз шартномаи лоиҳа (зерпудрат, марҳила) ё бе ҳеҷ ҳуҷҷати пешакӣ (хизмати
    яквақта, коммуналӣ). Маҷбур кардани ҳар се маънои он мебуд, ки ҳисобномаи
    барқ бе фармоиши харид умуман ворид намешуд ва муҳосиб онро берун аз
    система нигоҳ медошт. Аз ин рӯ ҳар се nullable-анд, вале
    ``FinanceSettings.require_po_for_invoice`` ба ширкат имкон медиҳад
    сахтгирии худро интихоб кунад.

    【ЧАРО ``match_status`` ва ``match_flags`` НИГОҲ ДОШТА МЕШАВАНД】 натиҷаи
    мутобиқати сеҷониба ба ҳолати он лаҳза вобаста аст: миқдори қабулшуда
    фардо тағйир меёбад, вале «ҳангоми тасдиқ чӣ дида будем» бояд бетағйир
    монад. Ҳисоби он дар парвоз маънои он мебуд, ки сабаби тасдиқи дирӯза
    имрӯз дигар исбот намешавад.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        UNDER_REVIEW = "under_review", "Under review"
        APPROVED = "approved", "Approved"
        PARTIALLY_PAID = "partially_paid", "Partially paid"
        PAID = "paid", "Paid"
        DISPUTED = "disputed", "Disputed"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"

    class MatchStatus(models.TextChoices):
        NOT_REQUIRED = "not_required", "Not required"
        MATCHED = "matched", "Matched"
        VARIANCE = "variance", "Variance"
        FAILED = "failed", "Failed"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="vendor_invoices"
    )
    #: Тарафи муқобил. Маҳз ЯКЕ аз ``supplier``/``counterparty_name`` пур
    #: мешавад — ``ck_vendor_invoice_counterparty``.
    supplier = models.ForeignKey(
        "procurement.Supplier",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="vendor_invoices",
    )
    counterparty_name = models.CharField(max_length=255, blank=True, default="")
    contract = models.ForeignKey(
        ProjectContract,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="invoices",
    )
    purchase_order = models.ForeignKey(
        "procurement.PurchaseOrder",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="vendor_invoices",
    )
    #: Рақами ДОХИЛӢ — ``allocate_number(company, DocumentType.VENDOR_INVOICE)``.
    number = models.CharField(max_length=32)
    #: Рақами ТАЪМИНКУНАНДА — ниг. docstring-и модул.
    invoice_number = models.CharField(max_length=64)
    invoice_date = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=3, default="TJS")
    #: Чор ҷамъи поён ФАҚАТ СЕРВЕР-ҳисобанд (``services_invoice.recalc_totals``).
    subtotal = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    tax_amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    discount_amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    #: Кэши СЕРВЕР — танҳо ``services_payment`` менависад.
    paid_amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    #: Чӣ қадари ӯҳдадории манбаъ (PO/шартнома) МАҲЗ ин ҳисобнома озод кард.
    #:
    #: 【ЧАРО РАҚАМ САБТ МЕШАВАД, НА АЗ НАВ ҲИСОБ】 озодкунӣ бо ҳадди ӯҳдадории
    #: КУШОДАИ он лаҳза буриш мешавад (``min(ҷамъи ҳисобнома, current −
    #: released)``). Яъне «чӣ қадар озод шуд» на ҳамеша ба ҷамъи ҳисобнома
    #: баробар аст: ҳисобномаи дуюм метавонад аз 500 танҳо 200-и боқимондаро
    #: озод карда бошад. Бе ин сабт сторнои ҳамон ҳисобнома 500-ро бармегардонд
    #: ва ӯҳдадорӣ 300 сомонии аз ҳеҷ пайдошуда мегирифт. Ҳамин майдон
    #: ҳамзамон идемпотентии озодкуниро таъмин мекунад: сатри ғайрисифр
    #: маънои «ин ҳисобнома аллакай ӯҳдадориро мисраф кардааст».
    #:
    #: Танҳо ``services_invoice`` менависад (approve -> сабт, cancel -> сифр).
    commitment_released_amount = models.DecimalField(
        max_digits=16, decimal_places=2, default=Decimal("0.00")
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    match_status = models.CharField(
        max_length=16, choices=MatchStatus.choices, default=MatchStatus.NOT_REQUIRED
    )
    #: Рӯйхати flag-ҳо аз ``MATCH_FLAGS`` — ниг. docstring-и синф.
    match_flags = models.JSONField(default=list, blank=True)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "finance_vendor_invoice"
        ordering = ["-invoice_date", "number"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_vendor_invoice_company_number",
            ),
            # *** ҲИМОЯИ АСОСӢ АЗ ПАРДОХТИ ДУКАРАТА — ниг. docstring-и модул. ***
            # Ду маҳдудият лозим аст, на як: сутуни nullable дар индекси ягона
            # ҳар NULL-ро НОБАРОБАР мешуморад, бинобар ин як маҳдудияти
            # `(company, supplier, invoice_number)` барои тарафи бе феҳрист
            # (supplier IS NULL) ҳеҷ гоҳ кор намекард ва маҳз ҳамон ҷо
            # такрори ҳисобнома мегузашт.
            models.UniqueConstraint(
                fields=["company", "supplier", "invoice_number"],
                condition=models.Q(deleted_at__isnull=True, supplier__isnull=False),
                name="uq_vendor_invoice_supplier_number",
            ),
            models.UniqueConstraint(
                fields=["company", "counterparty_name", "invoice_number"],
                condition=models.Q(deleted_at__isnull=True, supplier__isnull=True),
                name="uq_vendor_invoice_counterparty_number",
            ),
            models.CheckConstraint(
                condition=models.Q(supplier__isnull=False) | ~models.Q(counterparty_name=""),
                name="ck_vendor_invoice_counterparty",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    subtotal__gte=0,
                    tax_amount__gte=0,
                    discount_amount__gte=0,
                    total_amount__gte=0,
                    paid_amount__gte=0,
                ),
                name="ck_vendor_invoice_amounts_gte0",
            ),
            # Пардохт ҳеҷ гоҳ аз худи ҳисобнома зиёд намешавад. Санҷиши
            # `PaymentExceedsOutstanding` дар сервис аст; ин маҳдудият
            # ҳимояи охирин аст — ҳисобномаи тасдиқшуда ҷамъашро дигар
            # тағйир намедиҳад, пас нобаробарӣ ҳамеша дуруст мемонад.
            models.CheckConstraint(
                condition=models.Q(paid_amount__lte=models.F("total_amount")),
                name="ck_vendor_invoice_paid_lte_total",
            ),
            models.CheckConstraint(
                condition=models.Q(due_date__isnull=True)
                | models.Q(due_date__gte=models.F("invoice_date")),
                name="ck_vendor_invoice_dates",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "supplier"]),
            models.Index(fields=["company", "purchase_order"]),
            models.Index(fields=["company", "invoice_date"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/finance/invoices/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            # ``invoice_date`` инро иваз намекунад — 1С пас аз тағйири ҳолат ё
            # пардохт бояд ҳамон ҳисобномаро дубора гирад, на аз рӯи санаи он.
            models.Index(fields=["company", "updated_at"], name="idx_vinvoice_company_updated"),
        ]

    def __str__(self) -> str:
        return f"{self.number} ({self.invoice_number})"

    @property
    def counterparty_label(self) -> str:
        """Номи тарафи муқобил, аз кадом манбае, ки пур шудааст."""
        if self.supplier_id is not None:
            return str(self.supplier)
        return self.counterparty_name

    @property
    def outstanding_amount(self) -> Decimal:
        """Қарзи боқимонда — ТАРҲ, на кэш (ниг. docstring-и модул)."""
        return self.total_amount - self.paid_amount


class VendorInvoiceLine(InventoryModel):
    """Сатри ҳисобнома бо чор пайванди ихтиёрии «ин сатр аз куҷост».

    【ЧАРО ЧОР FK-и ПАЙВАНД】 ``po_line`` мутобиқати сеҷониба медиҳад,
    ``goods_receipt_line`` пайванди «маҳз ҳамин қабул»-ро мебандад,
    ``contract_line`` сатри зерпудратро ба банди шартнома мечаспонад ва
    ``wbs_node`` план-фактро аз рӯи сохтори корҳо имконпазир мекунад. Бе онҳо
    ҳар яке аз ин чор ҳисобот маҷбур мешуд «ин сатр кадом фармоиш буд»-ро аз
    рӯи ном ва маблағ ТАХМИН кунад — ва тахмин дар пул хатост.

    【ЧАРО ``amount`` СЕРВЕР-ҲИСОБ АСТ】 ``amount = quantize(quantity ×
    unit_rate)``. Агар клиент онро мефиристод, ҷамъи ҳисобнома ду ҳақиқат
    медошт: яке аз сатрҳо, дигаре аз зарб — ва фарқи тинҳо ба қарзи
    таъминкунанда мерафт.
    """

    invoice = models.ForeignKey(VendorInvoice, on_delete=models.CASCADE, related_name="lines")
    cost_code = models.ForeignKey(CostCode, on_delete=models.PROTECT, related_name="invoice_lines")
    description = models.CharField(max_length=255, blank=True, default="")
    quantity = models.DecimalField(max_digits=16, decimal_places=3)
    unit_rate = models.DecimalField(max_digits=16, decimal_places=4)
    #: СЕРВЕР-ҳисоб — ниг. docstring-и синф.
    amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    tax_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("0.00"))
    po_line = models.ForeignKey(
        "procurement.PurchaseOrderLine",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="invoice_lines",
    )
    contract_line = models.ForeignKey(
        ProjectContractLine,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="invoice_lines",
    )
    goods_receipt_line = models.ForeignKey(
        "warehouse.GoodsReceiptLine",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="invoice_lines",
    )
    wbs_node = models.ForeignKey(
        "construction.WorkBreakdownNode",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        db_table = "finance_vendor_invoice_line"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gt=0),
                name="ck_vendor_invoice_line_qty_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(unit_rate__gte=0),
                name="ck_vendor_invoice_line_rate_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(amount__gte=0),
                name="ck_vendor_invoice_line_amount_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(tax_percent__gte=0, tax_percent__lte=100),
                name="ck_vendor_invoice_line_tax_pct",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "invoice"]),
            models.Index(fields=["company", "cost_code"]),
            models.Index(fields=["company", "po_line"]),
        ]

    def __str__(self) -> str:
        return f"{self.invoice_id}: {self.description or self.cost_code_id}"


class InvoiceAttachment(InventoryModel):
    """Скани ҳисобномаи коғазӣ — файл дар ``files.FileObject``, ин ҷо пайванд.

    Ҳамон қоидаҳои ``construction.DailyReportAttachment``: ``PROTECT`` барои
    файл (файли истифодашаванда тасодуфан нест намешавад) ва ҳеҷ
    ``object_key``/``bucket`` ба ҷавоби API намебарояд.
    """

    invoice = models.ForeignKey(VendorInvoice, on_delete=models.CASCADE, related_name="attachments")
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    title = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "finance_invoice_attachment"
        ordering = ["invoice", "created_at"]
        constraints = [
            # Ҳамон файл ду маротиба — хатои такрори дархост аст, на ният.
            models.UniqueConstraint(
                fields=["invoice", "file"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_invoice_attachment_invoice_file",
            ),
        ]
        indexes = [models.Index(fields=["company", "invoice"])]

    def __str__(self) -> str:
        return f"attachment:{self.invoice_id}:{self.pk}"


class PaymentRecord(InventoryModel):
    """Пардохт — «чӣ қадар ва кай воқеан додем».

    【ЧАРО ``invoice`` ИХТИЁРӢ АСТ】 пардохти АВАНСӢ (пешпардохт барои
    фармоиш, кафолати иштирок дар тендер) ҳисобнома надорад ва ҳеҷ гоҳ
    нахоҳад дошт. Агар FK ҳатмӣ мебуд, муҳосиб маҷбур мешуд «ҳисобномаи
    сохта»-и холӣ созад — ва ҳисоботи қарзи таъминкунандагон бо ҳуҷҷатҳои
    фиктивӣ пур мешуд.

    【ЧАРО ``payment_reference`` МАХФӢ АСТ】 он рақами супоришномаи бонкӣ /
    транзаксия аст ва бо реквизити ҳисоб як синфи маълумот дорад. Бе иҷозати
    ``finance.view_sensitive`` он маскшуда бармегардад (танҳо 4 аломати охир)
    — ҳамон қоидаи ``SupplierBankDetail``-и Phase 6. Дар log ҲЕҶ ГОҲ.

    【ЧАРО ``reversed_by`` БА ХУДИ МОДЕЛ】 сторно дар BuildHub ҳуҷҷати НАВ
    аст, на «тоза кардани» сатри кӯҳна: сабти пардохти постшуда
    ТАҒЙИРНОПАЗИР аст. ``reversed_by`` ба ҳамон ҳуҷҷати сторно ишора мекунад,
    то занҷири «кӣ киро бекор кард» аз ҳар ду тараф хонда шавад.
    """

    class Method(models.TextChoices):
        BANK_TRANSFER = "bank_transfer", "Bank transfer"
        CASH = "cash", "Cash"
        CARD = "card", "Card"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        POSTED = "posted", "Posted"
        REVERSED = "reversed", "Reversed"
        CANCELLED = "cancelled", "Cancelled"

    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="finance_payments"
    )
    supplier = models.ForeignKey(
        "procurement.Supplier",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="finance_payments",
    )
    counterparty_name = models.CharField(max_length=255, blank=True, default="")
    #: Ҳисобномаи асосӣ — ихтиёрӣ (ниг. docstring-и синф). Тақсими воқеӣ дар
    #: ``PaymentAllocation`` меистад, ҳатто барои як ҳисобнома.
    invoice = models.ForeignKey(
        VendorInvoice,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    #: Рақами ДОХИЛӢ — ``allocate_number(company, DocumentType.PAYMENT)``.
    number = models.CharField(max_length=32)
    #: МАХФӢ — ниг. docstring-и синф.
    payment_reference = models.CharField(max_length=128, blank=True, default="")
    payment_date = models.DateField()
    currency = models.CharField(max_length=3, default="TJS")
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    method = models.CharField(max_length=16, choices=Method.choices, default=Method.BANK_TRANSFER)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    reversed_by = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: МАХФӢ — метавонад тафсилоти бонкӣ дошта бошад, ҳамон қоидаи маскинг.
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "finance_payment_record"
        ordering = ["-payment_date", "number"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_payment_record_company_number",
            ),
            # Рақами супоришномаи бонкӣ дар доираи ширкат ЯГОНА аст — маҳз
            # ҳамин маҳдудият идемпотентии `record_payment`-ро дар сатҳи база
            # таъмин мекунад: retry-и шабака ба ҷои пардохти дуюм ба
            # `IntegrityError` мебарояд ва сервис сатри мавҷударо бармегардонад.
            # Сатри холӣ истисно аст: пардохти нақдӣ рақами супоришнома надорад.
            models.UniqueConstraint(
                fields=["company", "payment_reference"],
                condition=models.Q(deleted_at__isnull=True) & ~models.Q(payment_reference=""),
                name="uq_payment_record_company_reference",
            ),
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="ck_payment_record_amount_gt0",
            ),
            models.CheckConstraint(
                condition=models.Q(supplier__isnull=False) | ~models.Q(counterparty_name=""),
                name="ck_payment_record_counterparty",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project", "status"]),
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "supplier"]),
            models.Index(fields=["company", "invoice"]),
            models.Index(fields=["company", "payment_date"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/finance/payments/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            models.Index(fields=["company", "updated_at"], name="idx_payment_company_updated"),
        ]

    def __str__(self) -> str:
        return f"{self.number} {self.amount} {self.currency}"

    @property
    def counterparty_label(self) -> str:
        if self.supplier_id is not None:
            return str(self.supplier)
        return self.counterparty_name


class PaymentAllocation(InventoryModel):
    """Тақсими як пардохт байни ҳисобномаҳо.

    【ЧАРО ҶАДВАЛИ АЛОҲИДА, НА ЯК FK】 як супоришномаи бонкӣ дар амалия се-чор
    ҳисобномаи ҳамон таъминкунандаро мебандад. Бе ин ҷадвал муҳосиб маҷбур
    мешуд як пардохтро ба чор сабти сунъӣ тақсим кунад — ва он гоҳ рақами
    воқеии супоришнома дар чор ҷо такрор мешуд ва маҳдудияти ягонагии он кор
    намекард.

    ҚОИДАИ ОҲАНИН (дар ``services_payment``): ``Σ allocation.amount ==
    payment.amount``. Фарқ маънои «пул ба ҷое рафт, ки мо намедонем»-ро медод.
    """

    payment = models.ForeignKey(PaymentRecord, on_delete=models.CASCADE, related_name="allocations")
    invoice = models.ForeignKey(VendorInvoice, on_delete=models.PROTECT, related_name="allocations")
    amount = models.DecimalField(max_digits=16, decimal_places=2)

    class Meta:
        db_table = "finance_payment_allocation"
        ordering = ["created_at"]
        constraints = [
            # Як ҷуфт (пардохт, ҳисобнома) МАҲЗ як сатр: ду сатр барои ҳамон
            # ҷуфт ҳамон маблағро ду бор ба `paid_amount` мезад.
            models.UniqueConstraint(
                fields=["payment", "invoice"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_payment_allocation_payment_invoice",
            ),
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="ck_payment_allocation_amount_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "payment"]),
            models.Index(fields=["company", "invoice"]),
        ]

    def __str__(self) -> str:
        return f"{self.payment_id} -> {self.invoice_id}: {self.amount}"
