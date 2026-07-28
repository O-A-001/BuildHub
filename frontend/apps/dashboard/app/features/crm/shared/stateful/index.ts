// Barrel-и компонентҳои ҲОЛАТДОРи муштараки CRM.
//
// Фарқи онҳо аз `../components`: инҳо ба контекст ВОБАСТАанд — иҷозати корбар
// (`useAuth`), дархости `allowed-actions`, ҷараёни боркунӣ ба MinIO. Барои
// ҳамин онҳо дар модули ҷудогонаанд: компоненти презентатсионӣ бояд бе ҳеҷ
// provider render шавад, ва омехта кардани ду навъ ин кафолатро мешикаст.
//
// Танҳо экспорти НОМДОР: бо `export * from "./X"` экспорти пешфарзи ҳар файл
// ба як номи `default` бархӯрд мекард.

export {
  CrmPermissionGuard,
  crmGuardCodes,
  type CrmPermissionGuardProps,
} from "./CrmPermissionGuard";

export {
  CrmAllowedActions,
  type CrmAllowedActionContext,
  type CrmAllowedActionItem,
  type CrmAllowedActionsProps,
} from "./CrmAllowedActions";

export {
  CrmVersionConflictDialog,
  type CrmVersionConflictDialogProps,
} from "./CrmVersionConflictDialog";

export {
  CrmReferencePicker,
  loadCompanyUsers,
  loadProjects,
  loadUnitTypes,
  type CrmReferencePickerProps,
} from "./reference-picker";

export {
  CrmFileUploader,
  CrmUploadAbortedError,
  CrmUploadHttpError,
  formatFileSize,
  getCrmUploadTransport,
  putPresigned,
  registerCrmUploadTransport,
  resetCrmUploadTransport,
  type CrmAttachmentSummary,
  type CrmCompleteUploadBody,
  type CrmFileUploaderProps,
  type CrmPresignedUpload,
  type CrmRequestUploadBody,
  type CrmRequestUploadResponse,
  type CrmUploadPhase,
  type CrmUploadTarget,
  type CrmUploadTransport,
  type PresignedPutOptions,
} from "./CrmFileUploader";
