"""Шартномаи муштарӣ ва ҳуҷҷатҳои ӯ (Phase 9.3).

*** ЧАРО ИН ДОМЕН АЗ ``apps.finance`` ПУРРА ҶУДОСТ ***

``apps/finance`` пули БАРОМАДА-ро идора мекунад: ``ProjectContract`` шартнома
бо ПУДРАТЧӢ аст, ``VendorInvoice`` ҳисобномаи ТАЪМИНКУНАНДА, ``PaymentRecord``
пардохти МО ба вай. Ин ҷо бошад пули ДАРОМАДА аст — шартнома бо ХАРИДОР.

Ҳарду «шартнома» ном доранд, вале ҳеҷ як инварианти муштарак надоранд:

* тарафи муқобил фарқ мекунад (``Supplier`` ↔ ``CustomerProfile``);
* объекти шартнома фарқ мекунад (ҳаҷми корҳо ↔ як воҳиди манзил);
* ҳаёти онҳо фарқ мекунад: шартномаи пудрат бо ``ContractRevision`` маблағашро
  тағйир медиҳад ва ҳамон сатр мемонад; шартномаи фурӯш пас аз имзо УМУМАН
  тағйир намеёбад — танҳо нусхаи НАВ (``supersedes``) ё ``addendum``;
* сарҳади дидан фарқ мекунад: ин ҷадвалро МУШТАРӢ мебинад, ва ҳар майдони
  дохилӣ (``internal_note``) бояд дар сатҳи serializer бурида шавад.

Reuse-и ``ProjectContract`` маънои онро дошт, ки ҳар тағйири AP хатари ошкор
шудани маълумоти AR-ро ба муштарӣ меовард. Ҷудоӣ қасдан аст.

*** ЧАРО ВЕРСИЯ, НА ТАҲРИР ***

Шартномаи имзошуда ҳуҷҷати ҳуқуқист. ``PATCH`` ба сатри ``signed`` маънои онро
дошт, ки нусхаи коғазии дар дасти муштарӣ буда ва сатри база бе ҳеҷ нишона аз
ҳам ҷудо мешаванд. Аз ин рӯ ``ensure_contract_editable`` таҳрирро танҳо дар
``draft``/``prepared`` мегузорад ва тағйири минбаъда ҳатман сатри НАВ
(``version + 1``, ``supersedes``) ё ``addendum`` месозад.

*** E-SIGNATURE НЕСТ ***

``signed`` маънои «имзои рақамӣ тасдиқ шуд»-ро НАДОРАД. Он маънои «корманд
санади имзошудаи коғазиро бор кард ва тасдиқ кард»-ро дорад. Сохтани майдони
``signature_hash``/``signed_by_customer`` бе инфрасохтори воқеии ЭРА кафолати
бардурӯғ медод — ва ҳамон кафолат дар суд истифода мешуд.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .models_customer import CustomerProfile
from .models_property import CustomerProperty

#: Псевдоними декоратори стандартии ``property``.
#:
#: 【ЧАРО ЛОЗИМ АСТ】Дар ``CustomerContract`` ва ``CustomerContractDocument``
#: майдони модел ``property`` ном дорад (алоқаи муштарӣ ↔ объект). Дар БАДАНИ
#: синф ин ном декоратори built-in-ро мепӯшонад ва ``@property``-и минбаъда
#: кӯшиши даъвати ``ForeignKey``-ро мекунад (``TypeError``). Псевдоними
#: сатҳи модул ин бархӯрдро дар як ҷо мебандад.
python_property = property

__all__ = [
    "CUSTOMER_VISIBLE_CONTRACT_STATUSES",
    "CUSTOMER_VISIBLE_DOCUMENT_VISIBILITIES",
    "EDITABLE_CONTRACT_STATUSES",
    "LOCKED_CONTRACT_STATUSES",
    "ContractApprovalDecision",
    "ContractPartyRole",
    "CustomerContract",
    "CustomerContractApproval",
    "CustomerContractDocument",
    "CustomerContractParty",
    "CustomerContractStatus",
    "CustomerContractType",
    "CustomerContractVersion",
    "CustomerDocumentType",
    "DocumentVisibility",
]


class CustomerContractType(models.TextChoices):
    """Навъи ҳуҷҷати шартномавӣ бо харидор."""

    RESERVATION_AGREEMENT = "reservation_agreement", "Reservation agreement"
    SALE_CONTRACT = "sale_contract", "Sale contract"
    INSTALLMENT_AGREEMENT = "installment_agreement", "Installment agreement"
    HANDOVER_AGREEMENT = "handover_agreement", "Handover agreement"
    ADDENDUM = "addendum", "Addendum"
    OTHER = "other", "Other"


class CustomerContractStatus(models.TextChoices):
    """Ҳаёти шартнома аз лоиҳа то хотима."""

    DRAFT = "draft", "Draft"
    PREPARED = "prepared", "Prepared"
    SENT_TO_CUSTOMER = "sent_to_customer", "Sent to customer"
    AWAITING_SIGNATURE = "awaiting_signature", "Awaiting signature"
    SIGNED = "signed", "Signed"
    ACTIVE = "active", "Active"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"
    SUPERSEDED = "superseded", "Superseded"


#: Ҳолатҳое, ки шартнома барои МУШТАРӢ вуҷуд дорад.
#:
#: 【ЧАРО РӮЙХАТИ САФЕД】``draft`` ва ``prepared`` ҳуҷҷати ДОХИЛИИ ҳанӯз
#: мувофиқанашуда мебошанд: маблағ, санаи супоридан ва шартҳои ҷарима дар онҳо
#: метавонанд даҳ бор иваз шаванд. Агар муштарӣ онҳоро медид, ҳар лоиҳаи
#: кории корманд ба «ваъдаи ширкат» табдил меёфт. Барои муштарӣ чунин сатр
#: умуман ВУҶУД НАДОРАД — 404, на 403 (ниг. ``mixins.py``).
CUSTOMER_VISIBLE_CONTRACT_STATUSES: frozenset[str] = frozenset(
    {
        CustomerContractStatus.SENT_TO_CUSTOMER,
        CustomerContractStatus.AWAITING_SIGNATURE,
        CustomerContractStatus.SIGNED,
        CustomerContractStatus.ACTIVE,
        CustomerContractStatus.COMPLETED,
    }
)

#: Ҳолатҳое, ки таҳрири МУСТАҚИМ иҷозат аст.
EDITABLE_CONTRACT_STATUSES: frozenset[str] = frozenset(
    {CustomerContractStatus.DRAFT, CustomerContractStatus.PREPARED}
)

#: Ҳолатҳое, ки тағйир танҳо тавассути версия/addendum мегузарад.
LOCKED_CONTRACT_STATUSES: frozenset[str] = frozenset(
    {
        CustomerContractStatus.SIGNED,
        CustomerContractStatus.ACTIVE,
        CustomerContractStatus.COMPLETED,
    }
)


class ContractPartyRole(models.TextChoices):
    """Нақши тараф дар шартнома."""

    BUYER = "buyer", "Buyer"
    CO_BUYER = "co_buyer", "Co-buyer"
    SELLER = "seller", "Seller"
    GUARANTOR = "guarantor", "Guarantor"
    REPRESENTATIVE = "representative", "Representative"


class CustomerDocumentType(models.TextChoices):
    """Навъи ҳуҷҷати ба муштарӣ марбут."""

    CONTRACT = "contract", "Contract"
    ADDENDUM = "addendum", "Addendum"
    PAYMENT_SCHEDULE = "payment_schedule", "Payment schedule"
    RECEIPT = "receipt", "Receipt"
    FLOOR_PLAN = "floor_plan", "Floor plan"
    HANDOVER_ACT = "handover_act", "Handover act"
    TECHNICAL_PASSPORT = "technical_passport", "Technical passport"
    CERTIFICATE = "certificate", "Certificate"
    WARRANTY = "warranty", "Warranty"
    OTHER = "other", "Other"


class DocumentVisibility(models.TextChoices):
    """Кӣ ҳуҷҷатро мебинад.

    ``customer_required`` низ намоён аст, вале илова бар он ба муштарӣ
    мефаҳмонад, ки ҲУҶҶАТ АЗ Ӯ ТАЛАБ мешавад (масалан нусхаи шиноснома).
    """

    INTERNAL = "internal", "Internal"
    CUSTOMER_VISIBLE = "customer_visible", "Customer visible"
    CUSTOMER_REQUIRED = "customer_required", "Customer required"


#: Ҳуҷҷатҳое, ки ба сарҳади муштарӣ мебароянд. ``internal`` ҚАСДАН берун аст.
CUSTOMER_VISIBLE_DOCUMENT_VISIBILITIES: frozenset[str] = frozenset(
    {DocumentVisibility.CUSTOMER_VISIBLE, DocumentVisibility.CUSTOMER_REQUIRED}
)


class ContractApprovalDecision(models.TextChoices):
    """Қарори тасдиқи ДОХИЛӢ (муштарӣ инро ҳеҷ гоҳ намебинад)."""

    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"


class CustomerContract(InventoryModel):
    """Шартномаи фурӯш/қист бо харидор.

    ``contract_number`` рақами ДОХИЛИИ мост (``CSC-2026-000001``);
    ``external_number`` рақами коғазии имзошуда аст, ки метавонад аз реестри
    нотариус ё аз ҳуҷҷатгузории кӯҳна ояд. Ҳарду лозиманд: аввалӣ калиди
    системаи мост ва ҳеҷ гоҳ иваз намешавад, дуюмӣ он чизест, ки муштарӣ дар
    даст дорад ва аз рӯи он ҷустуҷӯ мекунад.
    """

    Type = CustomerContractType
    Status = CustomerContractStatus

    customer = models.ForeignKey(
        CustomerProfile, on_delete=models.CASCADE, related_name="contracts"
    )
    #: ``PROTECT``: алоқаи объект, ки шартномаи имзошуда дорад, нест намешавад.
    property = models.ForeignKey(
        CustomerProperty, on_delete=models.PROTECT, related_name="contracts"
    )
    contract_number = models.CharField(max_length=32)
    #: Рақами коғазӣ/берунӣ — ихтиёрӣ, метавонад такрор шавад (реестри бегона).
    external_number = models.CharField(max_length=64, blank=True, default="")
    contract_type = models.CharField(
        max_length=32,
        choices=CustomerContractType.choices,
        default=CustomerContractType.SALE_CONTRACT,
    )
    status = models.CharField(
        max_length=24,
        choices=CustomerContractStatus.choices,
        default=CustomerContractStatus.DRAFT,
        db_index=True,
    )
    currency = models.CharField(max_length=3, default="TJS")
    contract_value = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    signed_date = models.DateField(null=True, blank=True)
    effective_date = models.DateField(null=True, blank=True)
    #: Рақами версия — бо ҳар ``create_version`` як воҳид зиёд мешавад.
    version = models.PositiveIntegerField(default=1)
    #: Шартномаи КӮҲНА, ки ин нусха онро иваз мекунад.
    supersedes = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="superseded_by",
    )
    #: Ёддошти ДОХИЛӢ — ба сарҳади муштарӣ ҲЕҶ ГОҲ намеравад (§81).
    internal_note = models.TextField(blank=True, default="")

    class Meta:
        db_table = "portal_customer_contract"
        ordering = ["-created_at"]
        constraints = [
            # Рақами дохилӣ ҳеҷ гоҳ такроран бахшида намешавад — шарти
            # ``deleted`` НАДОРАД (ҳамон мантиқи ``uq_customer_company_number``).
            models.UniqueConstraint(
                fields=["company", "contract_number"],
                name="uq_customer_contract_number",
            ),
            models.CheckConstraint(
                condition=models.Q(contract_value__gte=0),
                name="ck_customer_contract_value_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(version__gte=1),
                name="ck_customer_contract_version_gte1",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "contract_type"]),
            models.Index(fields=["customer", "status"]),
            models.Index(fields=["company", "property"]),
        ]

    @python_property
    def is_customer_visible(self) -> bool:
        return self.status in CUSTOMER_VISIBLE_CONTRACT_STATUSES and not self.is_deleted

    def __str__(self) -> str:
        # БЕ PII: ном ва маблағ ба ин сатр НАМЕОЯНД (он ба audit/log меравад).
        return self.contract_number


class CustomerContractParty(InventoryModel):
    """Тарафи шартнома.

    ``customer`` барои ҳамхаридори дорои профили портал пур мешавад;
    ``full_name`` барои тарафи БЕРУНА (кафил, намояндаи нотариус), ки профили
    портал надорад ва ҳеҷ гоҳ нахоҳад дошт.

    【ЧАРО НОМ ИН ҶО ТАКРОР МЕШАВАД】``CustomerProfile`` PII-ро дар CRM нигоҳ
    медорад ва такрори онро манъ мекунад. Вале тарафи беруна дар CRM УМУМАН
    НЕСТ: сохтани ``CRMContact``-и сохта барои кафиле, ки як бор имзо
    гузоштааст, реестри фурӯшро бо сатрҳои беистифода пур мекард. Аз ин рӯ
    ``full_name`` танҳо вақте пур мешавад, ки ``customer`` холӣ бошад — ва
    сервис маҳз ҳаминро месанҷад.
    """

    Role = ContractPartyRole

    contract = models.ForeignKey(CustomerContract, on_delete=models.CASCADE, related_name="parties")
    customer = models.ForeignKey(
        CustomerProfile,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="contract_parties",
    )
    party_role = models.CharField(
        max_length=20, choices=ContractPartyRole.choices, default=ContractPartyRole.BUYER
    )
    #: Танҳо барои тарафи БЕРУНА (``customer`` холӣ) — ниг. docstring.
    full_name = models.CharField(max_length=255, blank=True, default="")
    note = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "portal_customer_contract_party"
        ordering = ["contract", "party_role", "created_at"]
        constraints = [
            # Як муштарӣ дар як шартнома як бор бо як нақш. Партиал аст, то
            # сатри нестшуда ҷойро абадан банд накунад.
            models.UniqueConstraint(
                fields=["contract", "customer", "party_role"],
                condition=models.Q(deleted_at__isnull=True, customer__isnull=False),
                name="uq_contract_party_customer_role",
            ),
            # Ё профили портал, ё номи беруна — сатри бе ҳарду маъно надорад.
            models.CheckConstraint(
                condition=models.Q(customer__isnull=False) | ~models.Q(full_name=""),
                name="ck_contract_party_identity_required",
            ),
        ]
        indexes = [models.Index(fields=["company", "contract"])]

    def __str__(self) -> str:
        return f"party:{self.contract_id}:{self.party_role}"


class CustomerContractVersion(InventoryModel):
    """Сабти версиягузории шартнома — ЯГОНА роҳи тағйири шартномаи имзошуда.

    Намунаи ``apps/finance/models_contract.py::ContractRevision``: ``reason``
    дар сатҳи БАЗА ҳатмист ва ``snapshot`` ҳолати пеш/баъдро нигоҳ медорад.
    Фарқ дар он аст, ки ин ҷо ``snapshot["after"]`` ба сатри НАВи шартнома
    ишора мекунад (``new_contract``), на ба ҳамон сатр — шартномаи фурӯш пас
    аз имзо тағйир намеёбад.
    """

    contract = models.ForeignKey(
        CustomerContract, on_delete=models.CASCADE, related_name="versions"
    )
    sequence = models.PositiveIntegerField()
    reason = models.TextField()
    #: ``{"before": {...}, "after": {...}}`` — ЯХКАРДА, ҳеҷ гоҳ аз нав ҳисоб
    #: намешавад: маҳз ҳамин сабт мегӯяд, ки дар он лаҳза чӣ буд.
    snapshot = models.JSONField(default=dict, blank=True)
    #: Сатри НАВ, ки аз ин версия таваллуд шуд.
    new_contract = models.ForeignKey(
        CustomerContract,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="version_sources",
    )
    applied = models.BooleanField(default=False)

    class Meta:
        db_table = "portal_customer_contract_version"
        ordering = ["contract", "sequence"]
        constraints = [
            models.UniqueConstraint(
                fields=["contract", "sequence"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_customer_contract_version_seq",
            ),
            models.CheckConstraint(
                condition=models.Q(sequence__gte=1),
                name="ck_customer_contract_version_seq_gte1",
            ),
            # Сабаб дар сатҳи БАЗА ҳатмист: версияи бесабаб таърихро нигоҳ
            # медорад, вале ҳеҷ чизро шарҳ намедиҳад (дарси Phase 7).
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_customer_contract_version_reason_required",
            ),
        ]
        indexes = [models.Index(fields=["company", "contract"])]

    def __str__(self) -> str:
        return f"{self.contract_id} v.{self.sequence}"


class CustomerContractDocument(InventoryModel):
    """Файли ба муштарӣ марбут — бо дарвозаи ошкори намоён будан.

    ``customer`` ҲАТМИСТ, ``contract``/``property`` не: расиди пардохт ва
    нусхаи шиноснома ба ҳеҷ шартнома баста нестанд, вале ҳамеша ба як муштарӣ
    тааллуқ доранд. Маҳз ҳамин майдон филтри ``CustomerScopedViewSetMixin``-ро
    кор мефармояд.

    ``file`` бо ``PROTECT`` баста мешавад: ҳуҷҷате, ки муштарӣ мебинад,
    набояд бо нест кардани сатри ``FileObject`` ба пайванди шикаста табдил
    ёбад. ``object_key``/``bucket`` ба ҳеҷ ҷавоб намераванд — танҳо URL-и
    имзошудаи кӯтоҳмуддат (``FILE_SIGNED_URL_TTL``).
    """

    DocumentType = CustomerDocumentType
    Visibility = DocumentVisibility

    customer = models.ForeignKey(
        CustomerProfile, on_delete=models.CASCADE, related_name="documents"
    )
    contract = models.ForeignKey(
        CustomerContract,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="documents",
    )
    property = models.ForeignKey(
        CustomerProperty,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="documents",
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    document_type = models.CharField(
        max_length=24,
        choices=CustomerDocumentType.choices,
        default=CustomerDocumentType.OTHER,
    )
    #: Пешфарзи БЕХАТАР: ҳуҷҷати нав ДОХИЛӢ аст. Намоён кардан амали ОШКОР
    #: аст — фаромӯшӣ ба ошкоршавӣ намеорад, балки ба пинҳонӣ.
    visibility = models.CharField(
        max_length=20,
        choices=DocumentVisibility.choices,
        default=DocumentVisibility.INTERNAL,
        db_index=True,
    )
    title = models.CharField(max_length=255)
    issued_at = models.DateField(null=True, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "portal_customer_contract_document"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "visibility"]),
            models.Index(fields=["customer", "visibility"]),
            models.Index(fields=["company", "document_type"]),
            models.Index(fields=["company", "contract"]),
        ]

    @python_property
    def is_customer_visible(self) -> bool:
        return self.visibility in CUSTOMER_VISIBLE_DOCUMENT_VISIBILITIES and not self.is_deleted

    def __str__(self) -> str:
        # БЕ ном ва БЕ ``object_key`` — ин сатр ба audit ва log меравад.
        return f"document:{self.pk}:{self.document_type}"


class CustomerContractApproval(InventoryModel):
    """Сабти тасдиқи ДОХИЛӢ — append-only.

    Сатр ҳеҷ гоҳ таҳрир намешавад: қарори тағйирёфта қарори дуюм аст, на
    таҳрири якум. Маҳз ҳамин сатрҳо ҷавоби «кӣ иҷозат дод» -ро медиҳанд.
    """

    Decision = ContractApprovalDecision

    contract = models.ForeignKey(
        CustomerContract, on_delete=models.CASCADE, related_name="approvals"
    )
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    decision = models.CharField(max_length=16, choices=ContractApprovalDecision.choices)
    reason = models.TextField(blank=True, default="")
    decided_at = models.DateTimeField()

    class Meta:
        db_table = "portal_customer_contract_approval"
        ordering = ["contract", "decided_at"]
        constraints = [
            # Рад кардан БЕ сабаб маъно надорад: маҳз ҳамин матн ба корманди
            # ояндаи ҳамин шартнома мегӯяд, ки чиро ислоҳ кунад.
            models.CheckConstraint(
                condition=models.Q(decision=ContractApprovalDecision.APPROVED)
                | ~models.Q(reason=""),
                name="ck_contract_approval_reject_reason",
            ),
        ]
        indexes = [models.Index(fields=["company", "contract"])]

    def __str__(self) -> str:
        return f"approval:{self.contract_id}:{self.decision}"
