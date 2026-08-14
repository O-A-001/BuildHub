"""Таъминкунандагон ва шартномаҳо (Phase 6.2 — W2).

*** ЧАРО ҲАМАИ ҲАШТ МОДЕЛ ДАР ЯК ФАЙЛАНД ***

Ҳамаашон як агрегатанд: ``Supplier`` реша аст, боқимонда (контакт, суроға,
реквизити бонкӣ, ҳуҷҷат, арзёбӣ, шартнома) сатрҳои тобеи ҳамин решаанд ва
берун аз он маъно надоранд. Ҳуҷҷатҳои гардиши таъминот (PR/RFQ/PO) дар
мавҷҳои дигар меоянд ва ба ин файл танҳо ЯКтарафа такя мекунанд.

*** PII: РЕКВИЗИТИ БОНКӢ ***

``SupplierBankDetail.account_number`` маълумоти ҳассос аст: дар serializer-и
оддӣ ҲАМЕША маск мешавад (танҳо 4 рақами охир), пурра танҳо тавассути
action-и ҷудогона бо ``procurement.manage`` дода мешавад ва дар audit/log
ҳеҷ гоҳ дар шакли пурра намебарояд (ниг. ``services_suppliers.mask_account``).

Ҳамаи моделҳо аз ``InventoryModel`` мерос мегиранд (tenant + soft-delete +
row_version + created_by/updated_by/archived_at) — қарордоди Phase 1–5.
"""

from __future__ import annotations

from django.db import models

from apps.common.domain import InventoryModel

__all__ = [
    "Supplier",
    "SupplierAddress",
    "SupplierBankDetail",
    "SupplierCategory",
    "SupplierContact",
    "SupplierContract",
    "SupplierDocument",
    "SupplierEvaluation",
]


class SupplierCategory(InventoryModel):
    """Категорияи таъминкунанда (масалан «семент», «интиқол», «иҷора»)."""

    name = models.CharField(max_length=255)
    code = models.CharField(max_length=64)

    class Meta:
        db_table = "procurement_supplier_category"
        ordering = ["code"]
        verbose_name_plural = "Supplier categories"
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_supplier_category_company_code",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


class Supplier(InventoryModel):
    """Корти таъминкунанда — решаи агрегати 6.2.

    【ЧАРО】``supplier_code`` аз ``NumberSequence`` НАМЕОЯД: рақами ҳуҷҷат
    ба сол вобаста аст (``PR-2026-000001``), коди таъминкунанда бошад
    идентификатори ДОИМИИ бе сол аст. Ҳисобкунаки худӣ дар
    ``services_suppliers.create_supplier`` (max+1 зери қулф) кофист.

    【ЧАРО】constraint-и ``supplier_code`` шарти ``deleted_at__isnull``
    НАДОРАД: код ба ҳуҷҷатҳо ва бойгонӣ дохил мешавад ва ҳатто пас аз
    soft-delete набояд аз нав бахшида шавад — ҳамон мантиқи NumberSequence.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PENDING_REVIEW = "pending_review", "Pending review"
        APPROVED = "approved", "Approved"
        SUSPENDED = "suspended", "Suspended"
        BLOCKED = "blocked", "Blocked"
        ARCHIVED = "archived", "Archived"

    class RiskStatus(models.TextChoices):
        NORMAL = "normal", "Normal"
        WATCH = "watch", "Watch"
        HIGH = "high", "High"

    legal_name = models.CharField(max_length=255)
    display_name = models.CharField(max_length=255, blank=True, default="")
    tax_id = models.CharField(max_length=32, blank=True, default="")
    registration_number = models.CharField(max_length=64, blank=True, default="")
    supplier_code = models.CharField(max_length=32)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    categories = models.ManyToManyField(SupplierCategory, blank=True, related_name="suppliers")
    payment_terms = models.CharField(max_length=255, blank=True, default="")
    currency = models.CharField(max_length=3, default="TJS")
    lead_time_days = models.PositiveIntegerField(null=True, blank=True)
    minimum_order_amount = models.DecimalField(
        max_digits=14, decimal_places=2, null=True, blank=True
    )
    rating = models.DecimalField(max_digits=3, decimal_places=2, null=True, blank=True)
    risk_status = models.CharField(
        max_length=16, choices=RiskStatus.choices, default=RiskStatus.NORMAL
    )
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "procurement_supplier"
        ordering = ["supplier_code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "supplier_code"],
                name="uq_supplier_company_code",
            ),
            # 【ЧАРО】шартӣ: tax_id-и холӣ такрор шуда метавонад (таъминкунандаи
            # хориҷӣ ё шахси воқеӣ бе РМА), вале ду сатри ЗИНДА бо як РМА
            # маънои дублликат дорад — база ҳимояи охирин аст, service 409-и
            # хушсифат медиҳад.
            models.UniqueConstraint(
                fields=["company", "tax_id"],
                condition=models.Q(deleted_at__isnull=True) & ~models.Q(tax_id=""),
                name="uq_supplier_company_tax_id",
            ),
            models.CheckConstraint(
                condition=models.Q(rating__isnull=True) | models.Q(rating__gte=0, rating__lte=5),
                name="ck_supplier_rating_0_5",
            ),
            models.CheckConstraint(
                condition=models.Q(minimum_order_amount__isnull=True)
                | models.Q(minimum_order_amount__gte=0),
                name="ck_supplier_min_order_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "risk_status"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/procurement/suppliers/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            models.Index(fields=["company", "updated_at"], name="idx_supplier_company_updated"),
        ]

    def __str__(self) -> str:
        return f"{self.supplier_code} {self.display_name or self.legal_name}"


class SupplierContact(InventoryModel):
    """Шахси тамос; дар як таъминкунанда танҳо ЯК контакти асосии зинда."""

    class Locale(models.TextChoices):
        TG = "tg", "Тоҷикӣ"
        RU = "ru", "Русский"
        EN = "en", "English"

    supplier = models.ForeignKey(Supplier, on_delete=models.CASCADE, related_name="contacts")
    name = models.CharField(max_length=255)
    role = models.CharField(max_length=128, blank=True, default="")
    phone = models.CharField(max_length=32, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    is_primary = models.BooleanField(default=False)
    locale = models.CharField(max_length=2, choices=Locale.choices, default=Locale.TG)
    notify = models.BooleanField(default=True)

    class Meta:
        db_table = "procurement_supplier_contact"
        ordering = ["-is_primary", "name"]
        constraints = [
            # Ду контакти асосии зинда ду «рақами асосии» гуногун медод —
            # serializer 409-и хушсифат медиҳад, база ҳимояи охирин аст.
            models.UniqueConstraint(
                fields=["supplier"],
                condition=models.Q(is_primary=True, deleted_at__isnull=True),
                name="uq_supplier_contact_single_primary",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "supplier"]),
        ]

    def __str__(self) -> str:
        return self.name


class SupplierAddress(InventoryModel):
    """Суроғаи таъминкунанда — ҳуқуқӣ, воқеӣ ё анбор."""

    class Kind(models.TextChoices):
        LEGAL = "legal", "Legal"
        PHYSICAL = "physical", "Physical"
        WAREHOUSE = "warehouse", "Warehouse"

    supplier = models.ForeignKey(Supplier, on_delete=models.CASCADE, related_name="addresses")
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.LEGAL)
    address_line = models.CharField(max_length=512)
    city = models.CharField(max_length=128, blank=True, default="")
    country = models.CharField(max_length=2, default="TJ")

    class Meta:
        db_table = "procurement_supplier_address"
        ordering = ["kind", "created_at"]
        verbose_name_plural = "Supplier addresses"
        indexes = [
            models.Index(fields=["company", "supplier"]),
        ]

    def __str__(self) -> str:
        return f"{self.kind}: {self.address_line[:64]}"


class SupplierBankDetail(InventoryModel):
    """Реквизити бонкӣ — PII.

    ``account_number`` дар API-и оддӣ ҲАМЕША маск мешавад (танҳо 4 рақами
    охир); намоиши пурра танҳо бо ``procurement.manage`` тавассути action-и
    ҷудогонаи ``bank-details``. Дар audit/log шакли пурра ҳеҷ гоҳ навишта
    намешавад — ниг. ``services_suppliers.mask_account``.
    """

    supplier = models.ForeignKey(Supplier, on_delete=models.CASCADE, related_name="bank_details")
    bank_name = models.CharField(max_length=255)
    account_number = models.CharField(max_length=64)
    bik = models.CharField(max_length=32, blank=True, default="")
    swift = models.CharField(max_length=32, blank=True, default="")
    comment = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "procurement_supplier_bank_detail"
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["company", "supplier"]),
        ]

    def __str__(self) -> str:
        # ҚАСДАН маск: __str__ ба audit (entity_label) ва log меравад.
        from .services_suppliers import mask_account

        return f"{self.bank_name} {mask_account(self.account_number)}"


class SupplierDocument(InventoryModel):
    """Ҳуҷҷати таъминкунанда — файл дар ``files.FileObject``, ин ҷо пайванд.

    Файл private аст ва танҳо тавассути флоуи signed-URL-и мавҷудаи app-и
    ``files`` дода мешавад; ``PROTECT`` ҳазфи файлеро, ки ҳуҷҷати зинда дорад,
    мебандад.
    """

    class Kind(models.TextChoices):
        REGISTRATION = "registration", "Registration"
        TAX = "tax", "Tax"
        QUALITY = "quality", "Quality"
        CONTRACT = "contract", "Contract"
        LICENSE = "license", "License"
        OTHER = "other", "Other"

    supplier = models.ForeignKey(Supplier, on_delete=models.CASCADE, related_name="documents")
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.OTHER)
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    title = models.CharField(max_length=255)
    expires_at = models.DateField(null=True, blank=True)

    class Meta:
        db_table = "procurement_supplier_document"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "supplier", "kind"]),
        ]

    def __str__(self) -> str:
        return f"{self.kind}: {self.title}"


class SupplierEvaluation(InventoryModel):
    """Арзёбии даврии таъминкунанда — панҷ меъёр, ҳар кадом 0..10.

    ``manual=True`` — арзёбии дастии одам; метрикаҳои derived (аз GRN/PO)
    дар W4 меоянд ва бо ``manual=False`` фарқ карда мешаванд.
    """

    supplier = models.ForeignKey(Supplier, on_delete=models.CASCADE, related_name="evaluations")
    period = models.CharField(max_length=32)
    quality = models.DecimalField(max_digits=3, decimal_places=1)
    delivery = models.DecimalField(max_digits=3, decimal_places=1)
    price = models.DecimalField(max_digits=3, decimal_places=1)
    communication = models.DecimalField(max_digits=3, decimal_places=1)
    compliance = models.DecimalField(max_digits=3, decimal_places=1)
    notes = models.TextField(blank=True, default="")
    manual = models.BooleanField(default=True)

    class Meta:
        db_table = "procurement_supplier_evaluation"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quality__gte=0, quality__lte=10),
                name="ck_supplier_eval_quality_0_10",
            ),
            models.CheckConstraint(
                condition=models.Q(delivery__gte=0, delivery__lte=10),
                name="ck_supplier_eval_delivery_0_10",
            ),
            models.CheckConstraint(
                condition=models.Q(price__gte=0, price__lte=10),
                name="ck_supplier_eval_price_0_10",
            ),
            models.CheckConstraint(
                condition=models.Q(communication__gte=0, communication__lte=10),
                name="ck_supplier_eval_communication_0_10",
            ),
            models.CheckConstraint(
                condition=models.Q(compliance__gte=0, compliance__lte=10),
                name="ck_supplier_eval_compliance_0_10",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "supplier", "period"]),
        ]

    def __str__(self) -> str:
        return f"{self.supplier_id} {self.period}"


class SupplierContract(InventoryModel):
    """Шартномаи чорчӯбавӣ бо таъминкунанда.

    ``status`` дастӣ идора мешавад (draft/active/terminated); гузариши
    ``active -> expired`` аз рӯи ``end_date`` тавассути
    ``services_suppliers.refresh_contract_status`` ҳисоб мешавад — сатр
    худ аз худ дар база «кӯҳна» намешавад.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ACTIVE = "active", "Active"
        EXPIRED = "expired", "Expired"
        TERMINATED = "terminated", "Terminated"

    supplier = models.ForeignKey(Supplier, on_delete=models.CASCADE, related_name="contracts")
    contract_number = models.CharField(max_length=64)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=3, default="TJS")
    payment_terms = models.CharField(max_length=255, blank=True, default="")
    delivery_terms = models.CharField(max_length=255, blank=True, default="")
    limit_amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    file = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )

    class Meta:
        db_table = "procurement_supplier_contract"
        ordering = ["-start_date", "contract_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "contract_number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_supplier_contract_company_number",
            ),
            models.CheckConstraint(
                condition=models.Q(end_date__isnull=True)
                | models.Q(end_date__gte=models.F("start_date")),
                name="ck_supplier_contract_dates",
            ),
            models.CheckConstraint(
                condition=models.Q(limit_amount__isnull=True) | models.Q(limit_amount__gte=0),
                name="ck_supplier_contract_limit_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "supplier", "status"]),
        ]

    def __str__(self) -> str:
        return self.contract_number
