"""Пойдевори модули таъминот (Phase 6.1): танзимот, рақамгузорӣ ва тасдиқ.

*** ЧАРО ИН ЧОР ДОМЕН ДАР ЯК ФАЙЛАНД ***

Ҳамаашон «инфраструктураи» таъминотанд, на ҳуҷҷатҳои он: танзимоти ширкат,
ҳисобкунаки рақами ҳуҷҷат ва матритсаи тасдиқ. Ҳуҷҷатҳои воқеӣ (PR/RFQ/PO/GRN)
дар мавҷҳои дигар меоянд ва ҲАМАИ онҳо маҳз ба ҳамин се механизм такя
мекунанд — бинобар ин пойдевор дар як ҷо, то вобастагӣ яктарафа бошад:
ҳуҷҷат -> пойдевор, ҳеҷ гоҳ баръакс.

Ҳамаи моделҳо аз ``InventoryModel`` мерос мегиранд (tenant + soft-delete +
row_version + created_by/updated_by/archived_at) — қарордоди Phase 1–5.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.domain import InventoryModel

__all__ = [
    "ApprovalDecision",
    "ApprovalDocumentType",
    "ApprovalPolicy",
    "ApprovalStep",
    "DocumentType",
    "NumberSequence",
    "ProcurementSettings",
]


class DocumentType(models.TextChoices):
    """Навъҳои ҳуҷҷате, ки рақами пайдарпай мегиранд (ниг. ``NumberSequence``)."""

    PURCHASE_REQUEST = "PR", "Purchase request"
    RFQ = "RFQ", "Request for quotation"
    PURCHASE_ORDER = "PO", "Purchase order"
    GOODS_RECEIPT = "GRN", "Goods receipt note"
    MATERIAL_ISSUE = "ISS", "Material issue"
    STOCK_TRANSFER = "TRF", "Stock transfer"
    STOCK_ADJUSTMENT = "ADJ", "Stock adjustment"
    # --- Phase 7 (молия) ---
    # 【ЧАРО ИН ҶО, НА ДАР `apps/finance`】`NumberSequence` ва муҳаррики тасдиқ
    # generic-анд ва як реестри навъи ҳуҷҷат доранд. Сохтани реестри дуюм дар
    # молия ду манбаи ҳақиқат медод ва рақами `BUD-2026-000001` метавонист бо
    # рақами дигар бархӯрад. Бинобар ин навъҳои молиявӣ ҳамин ҷо илова
    # мешаванд, вале моделҳояшон дар `apps/finance` мемонанд.
    BUDGET = "BUD", "Project budget"
    ESTIMATE = "EST", "Estimate / BOQ"
    PROJECT_CONTRACT = "CON", "Project contract"
    VENDOR_INVOICE = "INV", "Vendor invoice"
    PAYMENT = "PAY", "Payment record"
    CHANGE_ORDER = "CO", "Change order"
    # --- Phase 9 (портали муштарӣ) ---
    # ҲАМОН сабаби Phase 7: як реестри навъи ҳуҷҷат — як манбаи ҳақиқат.
    # Моделҳо дар `apps/portal` мемонанд, вале рақамро ҳамин ҳисобкунак медиҳад.
    #
    # ФАРҚИ МУҲИМ: `CUSTOMER` ягона навъест, ки рақами БЕ СОЛ мегирад
    # (`CUS-000001`), зеро рақами муштарӣ идентификатори доимии шахс аст, на
    # ҳуҷҷати як соли молиявӣ. Ниг. `services_sequences.allocate_number`
    # (параметри `include_year`) ва `YEARLESS_DOCUMENT_TYPES`.
    CUSTOMER = "CUS", "Customer"
    CUSTOMER_CONTRACT = "CSC", "Customer sale contract"
    INSTALLMENT_PLAN = "INS", "Installment plan"
    CUSTOMER_PAYMENT = "CPAY", "Customer payment"
    CUSTOMER_RECEIPT = "RCP", "Customer receipt"
    CUSTOMER_REQUEST = "REQ", "Customer request"
    HANDOVER = "HND", "Handover act"
    WARRANTY_REQUEST = "WRQ", "Warranty request"


class ApprovalDocumentType(models.TextChoices):
    """Навъҳои ҳуҷҷат барои сиёсат/қарори тасдиқ — ``DocumentType`` + SUPPLIER.

    【ЧАРО】``TextChoices`` мерос гирифта намешавад (маҳдудияти худи enum-и
    Python), бинобар ин рӯйхат қасдан такрор мешавад. Тести
    ``test_approval_document_type_superset`` ин дуро дар ҳамдигар месанҷад,
    то илова шудани навъи нав дар яке аз рӯйхатҳо хомӯшона гум нашавад.
    """

    PURCHASE_REQUEST = "PR", "Purchase request"
    RFQ = "RFQ", "Request for quotation"
    PURCHASE_ORDER = "PO", "Purchase order"
    GOODS_RECEIPT = "GRN", "Goods receipt note"
    MATERIAL_ISSUE = "ISS", "Material issue"
    STOCK_TRANSFER = "TRF", "Stock transfer"
    STOCK_ADJUSTMENT = "ADJ", "Stock adjustment"
    SUPPLIER = "SUPPLIER", "Supplier"
    # --- Phase 7 (молия) — оина ба `DocumentType` ---
    BUDGET = "BUD", "Project budget"
    ESTIMATE = "EST", "Estimate / BOQ"
    PROJECT_CONTRACT = "CON", "Project contract"
    VENDOR_INVOICE = "INV", "Vendor invoice"
    PAYMENT = "PAY", "Payment record"
    CHANGE_ORDER = "CO", "Change order"
    # --- Phase 9 (портали муштарӣ) — оина ба `DocumentType` ---
    # Такрор ҳатмист: `test_approval_document_type_superset` маҳз ҳамин ду
    # рӯйхатро дар ҳамдигар месанҷад, то навъи нав хомӯшона гум нашавад.
    CUSTOMER = "CUS", "Customer"
    CUSTOMER_CONTRACT = "CSC", "Customer sale contract"
    INSTALLMENT_PLAN = "INS", "Installment plan"
    CUSTOMER_PAYMENT = "CPAY", "Customer payment"
    CUSTOMER_RECEIPT = "RCP", "Customer receipt"
    CUSTOMER_REQUEST = "REQ", "Customer request"
    HANDOVER = "HND", "Handover act"
    WARRANTY_REQUEST = "WRQ", "Warranty request"


class ProcurementSettings(InventoryModel):
    """Танзимоти таъминоти ширкат — singleton дар доираи tenant.

    【ЧАРО】``company`` ин ҷо ``OneToOneField`` аст (майдони меросии
    ``TenantOwnedModel``-ро мепӯшонад): singleton будан дар сатҳи БАЗА кафолат
    мешавад, на танҳо дар қабати service — ду сатри танзимот барои як ширкат
    маънои ду ҳақиқати гуногуни tolerance/self-approval мебуд.
    """

    company = models.OneToOneField(
        "companies.Company",
        on_delete=models.CASCADE,
        related_name="procurement_settings",
    )
    #: Асъори пешфарзи ҳуҷҷатҳои нав. ISO 4217, се ҳарфи калон.
    default_currency = models.CharField(max_length=3, default="TJS")
    #: То чанд фоиз аз миқдори фармоиш зиёд қабул кардан мумкин аст (GRN).
    over_receipt_tolerance_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("0.00")
    )
    #: Оё захира метавонад ба минус равад (сиёсати анбор, Phase 6.3 истифода мебарад).
    allow_negative_stock = models.BooleanField(default=False)
    #: Оё муаллифи ҳуҷҷат худаш онро тасдиқ карда метавонад. Пешфарз НЕ —
    #: «худам харидам, худам тасдиқ кардам» маҳз ҳамон сӯиистифодаест, ки
    #: занҷири тасдиқ бояд манъ кунад.
    self_approval_allowed = models.BooleanField(default=False)

    class Meta:
        db_table = "procurement_settings"
        verbose_name = "Procurement settings"
        verbose_name_plural = "Procurement settings"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(
                    over_receipt_tolerance_percent__gte=0,
                    over_receipt_tolerance_percent__lte=100,
                ),
                name="ck_procurement_settings_tolerance_pct",
            ),
        ]

    def __str__(self) -> str:
        return f"ProcurementSettings({self.company_id})"


class NumberSequence(InventoryModel):
    """Ҳисобкунаки рақами ҳуҷҷат: (ширкат, навъи ҳуҷҷат, сол) -> охирин рақам.

    Танҳо тавассути ``services_sequences.allocate_number`` тағйир меёбад —
    он қулфи сатрро мегирад ва инкрементро атомӣ мекунад. API надорад.
    """

    document_type = models.CharField(max_length=8, choices=DocumentType.choices)
    #: Префикси рақам; холӣ монад — дар ``save`` худи коди навъи ҳуҷҷат мешавад.
    prefix = models.CharField(max_length=16, blank=True, default="")
    year = models.PositiveSmallIntegerField()
    last_number = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "procurement_number_sequence"
        ordering = ["document_type", "year"]
        constraints = [
            # 【ЧАРО】constraint БЕ шарти ``deleted_at__isnull`` аст — хилофи
            # намунаи маъмул. Рақами ҳуҷҷат пас аз бахшидан ҲЕҶ ГОҲ паст
            # намешавад; агар сатри soft-delete-шуда аз constraint мебаромад,
            # ҳисобкунаки нав аз 0 сар мекард ва рақамҳо такрор мешуданд.
            # Ҳисобкунак нест карда намешавад — умуман.
            models.UniqueConstraint(
                fields=["company", "document_type", "year"],
                name="uq_number_sequence_company_doc_year",
            ),
            models.CheckConstraint(
                condition=models.Q(year__gte=2000, year__lte=2200),
                name="ck_number_sequence_year_sane",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.prefix or self.document_type}-{self.year}: {self.last_number}"

    def save(self, *args, **kwargs) -> None:
        if not self.prefix:
            self.prefix = self.document_type
        super().save(*args, **kwargs)


class ApprovalPolicy(InventoryModel):
    """Сиёсати тасдиқ: барои кадом навъи ҳуҷҷат ва кадом ҳаҷм занҷир лозим аст.

    Диапазони маблағ ним-кушода аст: ``min_amount <= amount < max_amount``;
    ``max_amount IS NULL`` маънои «то беохир» дорад. Интихоби сиёсат дар
    ``services_approvals.resolve_policy`` аст — ЯК ҷо, на дар ҳар ҳуҷҷат.
    """

    document_type = models.CharField(max_length=8, choices=ApprovalDocumentType.choices)
    min_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    max_amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "procurement_approval_policy"
        ordering = ["document_type", "min_amount"]
        indexes = [
            models.Index(fields=["company", "document_type", "is_active"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(min_amount__gte=0),
                name="ck_approval_policy_min_nonnegative",
            ),
            # Диапазони холӣ (max <= min) ҳеҷ маблағеро намегирад ва танҳо
            # хатои конфигуратсияи хомӯш мебуд — база онро рад мекунад.
            models.CheckConstraint(
                condition=models.Q(max_amount__isnull=True)
                | models.Q(max_amount__gt=models.F("min_amount")),
                name="ck_approval_policy_range_valid",
            ),
        ]

    def __str__(self) -> str:
        upper = "∞" if self.max_amount is None else str(self.max_amount)
        return f"{self.document_type} [{self.min_amount}; {upper})"


class ApprovalStep(InventoryModel):
    """Қадами занҷири тасдиқ дар дохили сиёсат.

    Тасдиқкунанда ё бо НАҚШ (``approver_role`` — коди нақш, масалан
    "director") ё бо КОРБАРИ мушаххас дода мешавад; ақаллан яке ҳатмист
    (constraint-и база). ``is_parallel`` маънои «бо қадами ҳамсоя ҳамзамон»
    дорад — тартиби иҷро дар қабати service-и ҳуҷҷатҳо ҳал мешавад.
    """

    policy = models.ForeignKey(ApprovalPolicy, on_delete=models.CASCADE, related_name="steps")
    sequence = models.PositiveSmallIntegerField()
    approver_role = models.CharField(max_length=64, blank=True, default="")
    approver_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    is_parallel = models.BooleanField(default=False)

    class Meta:
        db_table = "procurement_approval_step"
        ordering = ["policy_id", "sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["policy", "sequence"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_approval_step_policy_sequence",
            ),
            # Қадами бе тасдиқкунанда занҷирро абадӣ мебандад — база рад кунад.
            models.CheckConstraint(
                condition=~models.Q(approver_role="") | models.Q(approver_user__isnull=False),
                name="ck_approval_step_has_approver",
            ),
        ]

    def __str__(self) -> str:
        who = self.approver_role or f"user:{self.approver_user_id}"
        return f"step {self.sequence}: {who}"


class ApprovalDecision(InventoryModel):
    """Қарори тасдиқ — сабти тағйирнопазири «кӣ, кай ва бо кадом асос».

    Ба ҳуҷҷат бо ҷуфти generic (``document_type`` + ``document_id``) ишора
    мекунад, на бо FK: ҳуҷҷатҳои PR/PO/GRN дар app-ҳои гуногун ва мавҷҳои
    гуногун меоянд ва FK-и мушаххас пойдеворро аз ҳамаи онҳо вобаста мекард.

    ҚОИДА: қарори такрории ҲАМОН approver барои ҳамон ҳуҷҷат/қадам idempotent
    аст — ``services_approvals.decide`` сатри мавҷударо бармегардонад, ва ду
    constraint-и поён ҳимояи охирини ҳамин қоида дар сатҳи базаанд (ду то,
    зеро ``step`` nullable аст ва NULL дар unique-и PostgreSQL «гуногун» аст).
    """

    class Decision(models.TextChoices):
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        RETURNED = "returned", "Returned"

    document_type = models.CharField(max_length=8, choices=ApprovalDocumentType.choices)
    document_id = models.UUIDField()
    step = models.ForeignKey(
        ApprovalStep, null=True, blank=True, on_delete=models.SET_NULL, related_name="decisions"
    )
    #: PROTECT, на SET_NULL: қарори «беимзо» аудитро бемаъно мекунад.
    approver = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    decision = models.CharField(max_length=16, choices=Decision.choices)
    reason = models.TextField(blank=True, default="")
    #: Ҳолати ҳуҷҷат дар ЛАҲЗАИ қарор — ҳуҷҷат баъдан тағйир меёбад, вале
    #: асоси қарор бояд ҳамон тавре монад, ки тасдиқкунанда дида буд.
    snapshot = models.JSONField(default=dict, blank=True)
    decided_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "procurement_approval_decision"
        ordering = ["-decided_at"]
        indexes = [
            models.Index(fields=["company", "document_type", "document_id"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "document_type", "document_id", "approver", "step"],
                condition=models.Q(deleted_at__isnull=True, step__isnull=False),
                name="uq_approval_decision_with_step",
            ),
            models.UniqueConstraint(
                fields=["company", "document_type", "document_id", "approver"],
                condition=models.Q(deleted_at__isnull=True, step__isnull=True),
                name="uq_approval_decision_no_step",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.document_type}:{self.document_id} {self.decision} by {self.approver_id}"
