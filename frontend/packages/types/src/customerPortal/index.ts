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

// --- 9.6: пешрафти сохтмон ---------------------------------------------------
// Номҳо ошкоро номбар мешаванд: домени `construction` аллакай даҳҳо типи
// `Progress*` дорад (`ProgressUpdate`, `ProgressSnapshot`, `ProgressEvidence`)
// ва реша `export *` мекунад — бархӯрди ном TS2308 медиҳад. Ҳамин сабаб типи
// нашр `CustomerProgressPublication*` ном дорад, на `Publication*`.
export type {
  CustomerProgressFilters,
  CustomerProgressPublicationDetail,
  CustomerProgressPublicationListItem,
  ProgressMedia,
  ProgressMilestone,
  PublicationStatus,
  StaffProgressBlockers,
  StaffProgressMedia,
  StaffProgressMediaCreateBody,
  StaffProgressPublication,
  StaffProgressPublicationCreateBody,
  StaffProgressPublicationFilters,
  StaffProgressPublicationUpdateBody,
  StaffProgressTranslation,
  StaffProgressTranslationBody,
  StaffProgressUnpublishBody,
} from "./progress";
export { PROGRESS_PUBLICATION_STATUSES } from "./progress";

// --- 9.7: дархостҳо ----------------------------------------------------------
export type {
  CreateMessageBody,
  CreateRequestBody,
  CustomerRequestCancelBody,
  CustomerRequestDetail,
  CustomerRequestFilters,
  CustomerRequestListItem,
  CustomerRequestMessage,
  RequestAttachment,
  RequestAuthorKind,
  RequestPriority,
  RequestStatus,
  RequestType,
  StaffCustomerRequest,
  StaffRequestAssignBody,
  StaffRequestAttachment,
  StaffRequestCreateBody,
  StaffRequestFilters,
  StaffRequestMessage,
  StaffRequestMessageCreateBody,
  StaffRequestStatusHistory,
  StaffRequestTransitionBody,
  StaffRequestUpdateBody,
} from "./request";
export {
  CLOSED_REQUEST_STATUSES,
  OPEN_REQUEST_STATUSES,
  REQUEST_AUTHOR_KINDS,
  REQUEST_PRIORITIES,
  REQUEST_STATUSES,
  REQUEST_TYPES,
} from "./request";

// --- 9.7: огоҳиномаҳо --------------------------------------------------------
export type {
  NotificationReadAllResult,
  PortalNotification,
  PortalNotificationFilters,
  PortalNotificationStatus,
  UnreadCount,
} from "./notification";
export { PORTAL_NOTIFICATION_STATUSES } from "./notification";

// --- 9.8: боркунии файли муштарӣ (лозими замимаи 9.7) ------------------------
export type {
  PortalUploadCategory,
  PortalUploadCompleteBody,
  PortalUploadFile,
  PortalUploadPresignBody,
  PortalUploadPresignResponse,
  PortalUploadTarget,
} from "./upload";
export { PORTAL_UPLOAD_CATEGORIES } from "./upload";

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
