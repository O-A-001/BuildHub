"""Пардохти муштарӣ, тақсимот, расид ва далели пардохт (Phase 9.5).

*** ЧАРО ``PaymentRecord``-и Phase 7 REUSE НАМЕШАВАД ***

``apps/finance/models_invoice.py::PaymentRecord`` пардохти МО ба таъминкунанда
аст: он ба ``VendorInvoice`` баста мешавад, ба ``ProjectCostTransaction``
харҷ месозад ва аз давраи молиявии AP мегузарад. Пардохти муштарӣ ба ҳеҷ
кадоми онҳо намерасад — он ДАРОМАД аст ва ба ҷадвали қист баста мешавад.
Ду домен дар як ҷадвал маънои онро дошт, ки ҳар ``Sum`` бе филтри ошкор
ҳарду ҷараёнро якҷоя мешумурд ва ҳисоботи cash-flow аломати нодуруст медод.

*** ТАНҲО ``confirmed`` БА ТАВОЗУН ТАЪСИР МЕКУНАД ***

``pending`` эълони муштарӣ ё сабти пешакии корманд аст. Агар он ба тавозун
мезад, ҳар касе, ки «пардохт кардам» мегӯяд, фавран қарзашро сифр мекард.
``recalc_item_paid`` маҳз аз ин рӯ ``Sum``-и худро бо ``status=confirmed``
маҳдуд мекунад.

*** ЧАРО ``reference`` ПАРТИАЛ UNIQUE АСТ ***

Рақами супоришномаи бонкӣ дар доираи як ширкат ЯГОНА аст. Ҳамин ки он калиди
ягона шуд, идемпотентӣ ТАБИӢ мешавад: такрори воридоти ҳамон выписка сатри
дуюм намесозад ва ``IntegrityError`` ба хатои фаҳмо табдил меёбад. Шарти
``~Q(reference="")`` ҳатмист — пардохти нақдӣ рақами супоришнома надорад ва
даҳҳо сатри холӣ набояд ба ҳам бархӯранд.

*** ``reference`` МАХФӢ АСТ ***

Он рақами ҳисоби бонкӣ ва рақами супоришномаро дар бар мегирад — ҳамон
дараҷаи ҳассосияти ``SupplierBankDetail``-и Phase 6. Дар ҷавоб танҳо бо
``customers.view_sensitive``; дар export маскшуда; дар log ҲЕҶ ГОҲ.

*** РАСИД ЯХКАРДА АСТ ***

``CustomerReceipt.snapshot`` маблағ, сана, объект ва тақсимотро дар лаҳзаи
чоп нигоҳ медорад. Агар расид ҳар бор аз сатрҳои зинда сохта мешуд, як
реструктуризатсияи баъдӣ ҳуҷҷати кайҳо ба муштарӣ додашударо бесадо тағйир
медод — ва ду нусхаи «ҳамон» расид аз ҳам фарқ мекарданд.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .models_contract import CustomerContract
from .models_customer import CustomerProfile
from .models_installment import InstallmentPlan, InstallmentScheduleItem
from .models_property import CustomerProperty

#: Псевдоними декоратори стандартии ``property`` — ниг. ``models_contract``:
#: майдони модел бо номи ``property`` онро дар БАДАНИ синф мепӯшонад.
python_property = property

__all__ = [
    "BALANCE_AFFECTING_PAYMENT_STATUSES",
    "CustomerPayment",
    "CustomerPaymentAllocation",
    "CustomerPaymentMethod",
    "CustomerPaymentStatus",
    "CustomerReceipt",
    "PaymentProof",
    "PaymentProofStatus",
]


class CustomerPaymentMethod(models.TextChoices):
    """Роҳи пардохт.

    ``card_manual`` — корти бонкӣ, ки корманд ДАСТӢ сабт мекунад. Эквайринги
    ХУДКОР ин ҷо НЕСТ: он callback, сверка ва reversal-и провайдерро талаб
    мекунад ва сохтани майдони «карта» бе он кафолати бардурӯғ медод.
    """

    BANK_TRANSFER = "bank_transfer", "Bank transfer"
    CASH = "cash", "Cash"
    CARD_MANUAL = "card_manual", "Card (manual)"
    OTHER = "other", "Other"


class CustomerPaymentStatus(models.TextChoices):
    """Ҳолати пардохт."""

    PENDING = "pending", "Pending"
    CONFIRMED = "confirmed", "Confirmed"
    REJECTED = "rejected", "Rejected"
    REVERSED = "reversed", "Reversed"


#: ЯГОНА ҳолате, ки ба тавозун таъсир мекунад (ниг. docstring-и модул).
BALANCE_AFFECTING_PAYMENT_STATUSES: frozenset[str] = frozenset({CustomerPaymentStatus.CONFIRMED})


class PaymentProofStatus(models.TextChoices):
    """Ҳолати далели пардохти боркардаи муштарӣ."""

    SUBMITTED = "submitted", "Submitted"
    UNDER_REVIEW = "under_review", "Under review"
    ACCEPTED = "accepted", "Accepted"
    REJECTED = "rejected", "Rejected"


class CustomerPayment(InventoryModel):
    """Пардохти ДАРОМАДАИ муштарӣ."""

    Method = CustomerPaymentMethod
    Status = CustomerPaymentStatus

    customer = models.ForeignKey(CustomerProfile, on_delete=models.CASCADE, related_name="payments")
    property = models.ForeignKey(
        CustomerProperty,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="payments",
    )
    contract = models.ForeignKey(
        CustomerContract,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="payments",
    )
    plan = models.ForeignKey(
        InstallmentPlan,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="payments",
    )
    payment_number = models.CharField(max_length=32)
    payment_date = models.DateField()
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    currency = models.CharField(max_length=3, default="TJS")
    method = models.CharField(
        max_length=20,
        choices=CustomerPaymentMethod.choices,
        default=CustomerPaymentMethod.BANK_TRANSFER,
    )
    #: МАХФӢ — ниг. docstring-и модул. Ҳамзамон калиди табиии идемпотентӣ.
    reference = models.CharField(max_length=128, blank=True, default="")
    status = models.CharField(
        max_length=16,
        choices=CustomerPaymentStatus.choices,
        default=CustomerPaymentStatus.PENDING,
        db_index=True,
    )
    #: Сатри ОИНАВӢ, ки ин пардохтро бекор кард (``reverse_payment``).
    reversed_by = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reverses",
    )
    reject_reason = models.CharField(max_length=500, blank=True, default="")
    #: Ёддошти ДОХИЛӢ — ба сарҳади муштарӣ намеравад.
    notes = models.TextField(blank=True, default="")
    confirmed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    confirmed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "portal_customer_payment"
        ordering = ["-payment_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "payment_number"],
                name="uq_customer_payment_number",
            ),
            # Идемпотентии ТАБИӢ — ниг. docstring-и модул.
            models.UniqueConstraint(
                fields=["company", "reference"],
                condition=models.Q(deleted_at__isnull=True) & ~models.Q(reference=""),
                name="uq_customer_payment_reference",
            ),
            # Пардохти сифр ё манфӣ маъно надорад: баргардонидани пул сатри
            # алоҳидаи сторно аст, на маблағи манфӣ.
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="ck_customer_payment_amount_gt0",
            ),
            # Рад БЕ сабаб маъно надорад — муштарӣ бояд донад, чаро.
            models.CheckConstraint(
                condition=~models.Q(status=CustomerPaymentStatus.REJECTED)
                | ~models.Q(reject_reason=""),
                name="ck_customer_payment_reject_reason",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status", "payment_date"]),
            models.Index(fields=["customer", "status"]),
            models.Index(fields=["company", "plan"]),
        ]

    @python_property
    def affects_balance(self) -> bool:
        return self.status in BALANCE_AFFECTING_PAYMENT_STATUSES and not self.is_deleted

    def __str__(self) -> str:
        # БЕ маблағ, БЕ ``reference``, БЕ PII — ин сатр ба audit ва log меравад.
        return self.payment_number


class CustomerPaymentAllocation(InventoryModel):
    """Тақсими пардохт ба сатрҳои ҷадвал.

    Ҷамъи тақсимот БАРОБАРИ маблағи пардохт аст (санҷиши сервис). Тақсими
    ХОЛӢ низ иҷозат аст ва маънои пешпардохтро дорад: пул расид, вале ҳанӯз
    ба кадом қист рафтанаш маълум нест.
    """

    payment = models.ForeignKey(
        CustomerPayment, on_delete=models.CASCADE, related_name="allocations"
    )
    item = models.ForeignKey(
        InstallmentScheduleItem, on_delete=models.PROTECT, related_name="allocations"
    )
    amount = models.DecimalField(max_digits=16, decimal_places=2)

    class Meta:
        db_table = "portal_customer_payment_allocation"
        ordering = ["payment", "item"]
        constraints = [
            # Як пардохт ба як сатр — ЯК тақсимот. Ду сатри ҷудо барои ҳамон
            # ҷуфт маънои онро дошт, ки ``Sum`` дуруст аст, вале «оё ин
            # пардохт ба ин қист рафт» ду ҷавоби гуногун медод.
            models.UniqueConstraint(
                fields=["payment", "item"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_customer_payment_allocation_pair",
            ),
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="ck_customer_payment_allocation_amount_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "item"]),
            models.Index(fields=["company", "payment"]),
        ]

    def __str__(self) -> str:
        return f"allocation:{self.payment_id}:{self.item_id}"


class CustomerReceipt(InventoryModel):
    """Расиди пардохти ТАСДИҚШУДА — ЯХКАРДА (ниг. docstring-и модул).

    Ин расиди ФИСКАЛӢ НЕСТ ва ҳеҷ гоҳ чунин намояд: он на рақами ККМ дорад,
    на имзои фискалӣ. Сохтани чунин намуд бе интегратсияи воқеӣ ҷиноятро
    осон мекард.
    """

    payment = models.OneToOneField(
        CustomerPayment, on_delete=models.PROTECT, related_name="receipt"
    )
    receipt_number = models.CharField(max_length=32)
    issued_at = models.DateTimeField()
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    #: Маблағ, сана, объект ва тақсимот дар лаҳзаи додани расид.
    snapshot = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "portal_customer_receipt"
        ordering = ["-issued_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "receipt_number"],
                name="uq_customer_receipt_number",
            ),
        ]
        indexes = [models.Index(fields=["company", "issued_at"])]

    def __str__(self) -> str:
        return self.receipt_number


class PaymentProof(InventoryModel):
    """Далели пардохт, ки МУШТАРӢ бор мекунад.

    *** ТАСДИҚИ МОЛИЯВИИ ХУДКОР НЕСТ ***

    Скриншоти боркардаи муштарӣ ҳеҷ гоҳ худ ба худ ба ``CustomerPayment``-и
    ``confirmed`` табдил намеёбад. Ҳадди аксар чизе, ки корманд ҳангоми
    ``accepted`` карда метавонад — сохтани пардохти ``pending`` ё пайваст
    кардан ба пардохти мавҷуда. Тасдиқ ҳамеша амали алоҳидаи инсонӣ бо
    иҷозати ҶУДОГОНАи ``customers.confirm_payments`` аст.

    ``amount_claimed``/``paid_at_claimed`` маҳз «даъво»-и муштарианд ва ҳеҷ
    гоҳ ба тавозун намераванд — номи майдонҳо қасдан ҳамин тавр аст.
    """

    Status = PaymentProofStatus

    customer = models.ForeignKey(CustomerProfile, on_delete=models.CASCADE, related_name="proofs")
    payment = models.ForeignKey(
        CustomerPayment,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="proofs",
    )
    property = models.ForeignKey(
        CustomerProperty,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="proofs",
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    amount_claimed = models.DecimalField(max_digits=16, decimal_places=2)
    paid_at_claimed = models.DateField()
    status = models.CharField(
        max_length=16,
        choices=PaymentProofStatus.choices,
        default=PaymentProofStatus.SUBMITTED,
        db_index=True,
    )
    review_note = models.CharField(max_length=500, blank=True, default="")
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    #: Пардохте, ки аз ҳамин далел ТАВАЛЛУД шуд (агар шуда бошад).
    created_payment = models.ForeignKey(
        CustomerPayment,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="source_proofs",
    )

    class Meta:
        db_table = "portal_payment_proof"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(amount_claimed__gt=0),
                name="ck_payment_proof_amount_gt0",
            ),
            models.CheckConstraint(
                condition=~models.Q(status=PaymentProofStatus.REJECTED) | ~models.Q(review_note=""),
                name="ck_payment_proof_reject_note",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["customer", "status"]),
        ]

    def __str__(self) -> str:
        return f"proof:{self.pk}:{self.status}"
