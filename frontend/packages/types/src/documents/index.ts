// Barrel-и типҳои МАРКАЗИ ҲУҶҶАТ (Phase 13).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5–12) ***
// `./registry` ва `./approval` типҳои БАЗАВИИ `packages/types/src/index.ts`-ро
// (`UUID`, `ISODate`, `ISODateTime`, `DecimalString`) `import type` мекунанд.
// Агар barrel `export *` мекард, реша alias-и худро аз нав содир мекард ва
// TypeScript `TS2303: Circular definition of import alias` медод. Аз ин рӯ ҳар
// ном ошкоро номбар мешавад ва `export type` аз `export` ҶУДО меистад.

export type {
  ApprovalInboxDecision,
  ApprovalInboxDecisionLike,
  ApprovalKindCode,
  ApprovalKindCodeLike,
  ApprovalKindSource,
  ApprovalKindSourceLike,
  DelegationInvalidReason,
  DelegationInvalidReasonLike,
  DocumentErrorCode,
  DocumentKindCode,
  DocumentKindCodeLike,
  DocumentModule,
  DocumentModuleLike,
} from "./common";
export {
  APPROVAL_INBOX_DECISIONS,
  APPROVAL_KIND_CODES,
  APPROVAL_KIND_SOURCES,
  DELEGATION_INVALID_REASONS,
  DOCUMENT_ERROR_CODES,
  DOCUMENT_KIND_CODES,
  DOCUMENT_MODULES,
  approvalKindLabelKey,
  documentKindLabelKey,
  documentModuleLabelKey,
  isDocumentErrorCode,
  isKnownDocumentKind,
} from "./common";

export type {
  DocumentAccessDeniedDetail,
  DocumentExportColumn,
  DocumentExportFilters,
  DocumentExportResult,
  DocumentIndexEntry,
  DocumentKind,
  DocumentKindUnknownDetail,
  DocumentListFilters,
  DocumentSearchFilters,
} from "./registry";
export {
  DOCUMENT_EXPORT_COLUMNS,
  DOCUMENT_EXPORT_HEADERS,
  DOCUMENT_EXPORT_TRUNCATION_MARKER,
} from "./registry";

export type {
  ApprovalDecideBody,
  ApprovalDecideResult,
  ApprovalDelegation,
  ApprovalKind,
  ApprovalDelegationCreateBody,
  ApprovalDelegationCycleDetail,
  ApprovalDelegationInvalidDetail,
  ApprovalDelegationListFilters,
  ApprovalDelegationRevokeBody,
  ApprovalDelegationUpdateBody,
  ApprovalInbox,
  ApprovalInboxFilters,
  ApprovalInboxItem,
  DelegationNotDelegatableDetail,
  DocumentMembershipRef,
  DocumentUserRef,
} from "./approval";
