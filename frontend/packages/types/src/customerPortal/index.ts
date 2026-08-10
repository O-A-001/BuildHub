// Barrel-и типҳои портали муштарӣ (Phase 9).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5/7/8) ***
// `./common` типи БАЗАВИИ `packages/types/src/index.ts`-ро (`UUID`,
// `ISODateTime`, `DecimalString`) `import type` мекунад. Агар barrel
// `export *` мекард, реша alias-и худро аз нав содир мекард ва TypeScript
// `TS2303: Circular definition of import alias` медод. Ҳар ном ошкоро
// номбар мешавад.

export type {
  CustomerNotificationPreference,
  CustomerPortalActivateBody,
  CustomerPortalDomainErrorCode,
  CustomerPortalErrorCodeLike,
  CustomerPortalLoginBody,
  CustomerPortalMe,
  CustomerPortalMeUpdateBody,
  CustomerPortalRefreshResponse,
  CustomerPortalSessionResponse,
  CustomerProfileSummary,
  CustomerPropertyId,
  PortalLanguage,
  PortalStatus,
} from "./common";
export {
  CUSTOMER_PORTAL_DOMAIN_ERROR_CODES,
  PORTAL_LANGUAGES,
  PORTAL_STATUSES,
} from "./common";

export type {
  CustomerPropertyDetail,
  CustomerPropertyFilters,
  CustomerPropertyListItem,
  PortalBuildingRef,
  PortalFloorRef,
  PortalPendingSection,
  PortalProjectRef,
  PortalUnitRef,
  PropertyLinkStatus,
  PropertyRole,
} from "./property";
export { PROPERTY_LINK_STATUSES, PROPERTY_ROLES } from "./property";

export type {
  ContractApprovalBody,
  ContractApprovalDecision,
  ContractPartyBody,
  ContractPartyRole,
  ContractStatus,
  ContractTransitionBody,
  ContractVersionBody,
  CustomerContractDetail,
  CustomerContractFilters,
  CustomerContractListItem,
  CustomerContractParty,
  CustomerContractType,
  CustomerDocument,
  CustomerDocumentDownload,
  CustomerDocumentFilters,
  DocumentType,
  DocumentVisibility,
  DocumentVisibilityBody,
  StaffContractCreateBody,
  StaffContractFilters,
  StaffContractUpdateBody,
  StaffCustomerContract,
  StaffCustomerDocument,
  StaffDocumentCreateBody,
  StaffDocumentFilters,
} from "./contract";
export {
  CONTRACT_APPROVAL_DECISIONS,
  CONTRACT_PARTY_ROLES,
  CONTRACT_STATUSES,
  CUSTOMER_CONTRACT_TYPES,
  DOCUMENT_TYPES,
  DOCUMENT_VISIBILITIES,
} from "./contract";

export type {
  AdjustScheduleItemBody,
  CancelPlanBody,
  CustomerInstallmentFilters,
  CustomerInstallmentPlan,
  GenerateScheduleBody,
  InstallmentAdjustmentKind,
  InstallmentPlanSummary,
  InstallmentScheduleItem,
  PlanFrequency,
  PlanStatus,
  RestructurePlanBody,
  ScheduleItemStatus,
  ScheduleRowBody,
  SetScheduleBody,
  StaffInstallmentPlan,
  StaffInstallmentPlanCreateBody,
  StaffInstallmentPlanFilters,
  StaffInstallmentScheduleItem,
} from "./installment";
export {
  INSTALLMENT_ADJUSTMENT_KINDS,
  PLAN_FREQUENCIES,
  PLAN_STATUSES,
  SCHEDULE_ITEM_STATUSES,
} from "./installment";

export type {
  CustomerBalance,
  CustomerPayment,
  CustomerPaymentAllocateBody,
  CustomerPaymentFilters,
  CustomerPaymentMethod,
  CustomerPaymentProofFilters,
  CustomerPaymentStatus,
  CustomerReceipt,
  CustomerReceiptAllocation,
  PaymentAllocationRow,
  PaymentProof,
  PaymentProofCreateBody,
  PaymentProofReviewBody,
  PaymentReasonBody,
  ProofStatus,
  StaffCustomerPayment,
  StaffPaymentCreateBody,
  StaffPaymentFilters,
  StaffPaymentProof,
  StaffPaymentProofFilters,
} from "./payment";
export {
  CUSTOMER_PAYMENT_METHODS,
  CUSTOMER_PAYMENT_STATUSES,
  PROOF_STATUSES,
} from "./payment";

export type {
  CustomerInvitationChannel,
  CustomerInvitationResult,
  CustomerInviteBody,
  CustomerPropertyTransitionBody,
  CustomerStatusBody,
  StaffCustomerCreateBody,
  StaffCustomerDetail,
  StaffCustomerFilters,
  StaffCustomerListItem,
  StaffCustomerPropertyCreateBody,
  StaffCustomerPropertyLink,
  StaffCustomerUpdateBody,
  StaffPropertyLinkFilters,
} from "./staff";
export { CUSTOMER_INVITATION_CHANNELS } from "./staff";
