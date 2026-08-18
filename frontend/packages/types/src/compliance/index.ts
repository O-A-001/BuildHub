// Barrel-и типҳои МАРКАЗИ РИОЯИ ҚОНУН (Phase 17).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5–14) ***
// `./common`, `./export` ва `./deletion` типҳои БАЗАВИИ
// `packages/types/src/index.ts`-ро (`UUID`, `ISODateTime`) `import type`
// мекунанд. Агар barrel `export *` мекард, реша alias-и худро аз нав содир
// мекард ва TypeScript `TS2303: Circular definition of import alias` медод.

export type {
  CompliancePermission,
  ComplianceErrorCode,
  DataExportStatus,
  DeletionEffect,
  DeletionRequestStatus,
  DeletionScope,
  ExportScope,
} from "./common";
export {
  COMPLIANCE_ERROR_CODES,
  COMPLIANCE_PERMISSIONS,
  DATA_EXPORT_STATUSES,
  DELETION_EFFECTS,
  DELETION_REQUEST_STATUSES,
  DELETION_SCOPES,
  EXPORT_SCOPES,
  isComplianceErrorCode,
  isCompanyWideSubject,
  isDeletionCancellable,
  isDeletionOpen,
  isExportDownloadable,
  isExportInFlight,
  subjectUserId,
} from "./common";

export type {
  DataExportCreateBody,
  DataExportDataset,
  DataExportJob,
  DataExportListFilters,
  ExportDownloadUrl,
} from "./export";
export { datasetRowTotal, isExportExpiredAt, truncatedDatasetKeys } from "./export";

export type {
  AccountDeletionCreateBody,
  AccountDeletionRequest,
  AccountDeletionRequestCreated,
  DeletionDisclosure,
  DeletionRequestListFilters,
} from "./deletion";
export {
  deletionAffectedRows,
  deletionExecutionIsProven,
  deletionLeftDataUntouched,
  retainedEntries,
} from "./deletion";
