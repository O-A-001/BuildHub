"""Barrel-и моделҳои app-и portal (Phase 9 — портали муштарӣ).

Ҳамон қарордоди ``apps/procurement/models.py`` ва ``apps/workforce/models.py``:
Django моделро танҳо вақте мебинад, ки модули он ҳангоми бор шудани app
import шавад. Ҳар мавҷи Phase 9 файли ``models_<домен>.py``-и худро месозад ва
сатри import-и худро МАҲЗ ҲАМИН ҶО илова мекунад — то ягон модел аз
``makemigrations`` берун намонад.

Эзоҳи меъморӣ (аудити қабулшуда): ``CustomerProfile`` ба ``crm.CRMContact``
робитаи ``OneToOne`` мегирад ва PII-и муштарӣ (ном, телефон, email, суроға)
дар CRM мемонад — дар portal ТАКРОР НАМЕШАВАД.
"""

from __future__ import annotations

from .models_contract import (
    CUSTOMER_VISIBLE_CONTRACT_STATUSES,
    CUSTOMER_VISIBLE_DOCUMENT_VISIBILITIES,
    ContractApprovalDecision,
    ContractPartyRole,
    CustomerContract,
    CustomerContractApproval,
    CustomerContractDocument,
    CustomerContractParty,
    CustomerContractStatus,
    CustomerContractType,
    CustomerContractVersion,
    CustomerDocumentType,
    DocumentVisibility,
)
from .models_customer import (
    ACTIVE_PORTAL_STATUSES,
    CustomerInvitation,
    CustomerPreference,
    CustomerProfile,
    PortalLanguage,
    PortalStatus,
)
from .models_installment import (
    InstallmentAdjustment,
    InstallmentAdjustmentKind,
    InstallmentFrequency,
    InstallmentItemStatus,
    InstallmentPlan,
    InstallmentPlanStatus,
    InstallmentPlanVersion,
    InstallmentScheduleItem,
)
from .models_payment import (
    CustomerPayment,
    CustomerPaymentAllocation,
    CustomerPaymentMethod,
    CustomerPaymentStatus,
    CustomerReceipt,
    PaymentProof,
    PaymentProofStatus,
)
from .models_property import (
    ACTIVE_PROPERTY_STATUSES,
    CustomerProperty,
    PropertyLinkStatus,
    PropertyRole,
)

__all__: list[str] = [
    "ACTIVE_PORTAL_STATUSES",
    "ACTIVE_PROPERTY_STATUSES",
    "CUSTOMER_VISIBLE_CONTRACT_STATUSES",
    "CUSTOMER_VISIBLE_DOCUMENT_VISIBILITIES",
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
    "CustomerInvitation",
    "CustomerPayment",
    "CustomerPaymentAllocation",
    "CustomerPaymentMethod",
    "CustomerPaymentStatus",
    "CustomerPreference",
    "CustomerProfile",
    "CustomerProperty",
    "CustomerReceipt",
    "DocumentVisibility",
    "InstallmentAdjustment",
    "InstallmentAdjustmentKind",
    "InstallmentFrequency",
    "InstallmentItemStatus",
    "InstallmentPlan",
    "InstallmentPlanStatus",
    "InstallmentPlanVersion",
    "InstallmentScheduleItem",
    "PaymentProof",
    "PaymentProofStatus",
    "PortalLanguage",
    "PortalStatus",
    "PropertyLinkStatus",
    "PropertyRole",
]
