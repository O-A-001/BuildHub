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

// --- 16: брендинги ширкат ----------------------------------------------------
// Реестри канал ин ҷо ТИПИ ХУДРО НАДОРАД: он аллакай ҳамчун
// `NotificationChannel`/`NotificationChannelRegistry` дар `../notifications`
// эълон шудааст ва ҳарду сарҳад (кормандӣ ва портал) айнан ҳамон
// `channel_catalog_payload()`-и як реестри Python-ро медиҳанд. Типи дуюм ду
// шакли мустақил месохт, ки рӯзе аз ҳам ҷудо мешуданд.
export type { PortalBranding } from "./branding";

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

// --- 9.8: супоридани квартира ------------------------------------------------
// Номҳо ошкоро номбар мешаванд: домени `construction` аллакай `TaskChecklistItem`
// ва даҳҳо типи нуқс дорад, бинобар ин ҳар типи ин ҷо префикси ошкори
// `Customer`/`Staff`/`Handover` мегирад ва бархӯрди TS2308 рух намедиҳад.
export type {
  CustomerHandoverAcceptBody,
  CustomerHandoverAppointment,
  CustomerHandoverChecklistItem,
  CustomerHandoverDefect,
  CustomerHandoverDetail,
  CustomerHandoverDocument,
  CustomerHandoverFilters,
  CustomerHandoverListItem,
  HandoverAppointmentStatus,
  HandoverBlockerCode,
  HandoverChecklistResult,
  HandoverDefectReporter,
  HandoverDocumentType,
  HandoverPaymentPolicy,
  HandoverStatus,
  StaffHandoverAcceptBody,
  StaffHandoverAcceptance,
  StaffHandoverAppointment,
  StaffHandoverBlocker,
  StaffHandoverChecklist,
  StaffHandoverChecklistCreateBody,
  StaffHandoverChecklistItem,
  StaffHandoverChecklistItemUpdateBody,
  StaffHandoverChecklistMissing,
  StaffHandoverChecklistResponse,
  StaffHandoverCreateBody,
  StaffHandoverDefect,
  StaffHandoverDefectCreateBody,
  StaffHandoverDocument,
  StaffHandoverDocumentCreateBody,
  StaffHandoverFilters,
  StaffHandoverPolicy,
  StaffHandoverPolicyUpdateBody,
  StaffHandoverReadiness,
  StaffHandoverScheduleBody,
  StaffHandoverTemplate,
  StaffHandoverTemplateCreateBody,
  StaffHandoverTemplateFilters,
  StaffHandoverTemplateItem,
  StaffHandoverTemplateItemCreateBody,
  StaffHandoverTemplateItemUpdateBody,
  StaffHandoverTemplateReorderBody,
  StaffHandoverTemplateReorderItem,
  StaffHandoverTemplateState,
  StaffHandoverTemplateUpdateBody,
  StaffHandoverTransitionBody,
  StaffHandoverUpdateBody,
  StaffPropertyHandover,
} from "./handover";
export {
  ACTIVE_HANDOVER_STATUSES,
  STAFF_HANDOVER_TEMPLATE_STATES,
  HANDOVER_APPOINTMENT_STATUSES,
  HANDOVER_BLOCKER_CODES,
  HANDOVER_CHECKLIST_RESULTS,
  HANDOVER_DEFECT_REPORTERS,
  HANDOVER_DOCUMENT_TYPES,
  HANDOVER_PAYMENT_POLICIES,
  HANDOVER_STATUSES,
} from "./handover";

// --- 9.8: кафолат ------------------------------------------------------------
export type {
  CreateWarrantyRequestBody,
  CustomerWarrantyFilters,
  CustomerWarrantyPeriod,
  CustomerWarrantyRequest,
  CustomerWarrantyRequestDetail,
  StaffWarrantyPeriod,
  StaffWarrantyPeriodCreateBody,
  StaffWarrantyPeriodFilters,
  StaffWarrantyPeriodUpdateBody,
  StaffWarrantyRequest,
  StaffWarrantyRequestCreateBody,
  StaffWarrantyRequestFilters,
  StaffWarrantyStatusHistory,
  StaffWarrantyTransitionBody,
  WarrantyEvidenceBody,
  WarrantyRequestCategory,
  WarrantyRequestStatus,
  WarrantyType,
} from "./warranty";
export {
  CLOSED_WARRANTY_STATUSES,
  OPEN_WARRANTY_STATUSES,
  WARRANTY_REQUEST_CATEGORIES,
  WARRANTY_REQUEST_STATUSES,
  WARRANTY_TYPES,
} from "./warranty";

// --- 9.9: сарлавҳаи кабинет ва timeline-и корманд ----------------------------
export type {
  CustomerDashboard,
  CustomerDashboardDocumentRow,
  CustomerDashboardDocuments,
  CustomerDashboardFinance,
  CustomerDashboardHandover,
  CustomerDashboardNotifications,
  CustomerDashboardProgress,
  CustomerDashboardProgressUpdate,
  CustomerDashboardProperty,
  CustomerDashboardPropertyRow,
  CustomerDashboardRequests,
  StaffCustomerTimelineRow,
} from "./dashboard";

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
