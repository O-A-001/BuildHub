// Barrel-и домени «танзимот».
//
// Танҳо экспорти НОМДОР: бо `export * from "./X"` экспорти пешфарзи ҳар файл
// ба як номи `default` бархӯрд мекард.

export {
  CrmDictionaryManager,
  CRM_SETTINGS_VIEW_PERMISSION,
  extraFlag,
  extraText,
  toSortOrder,
  type CrmDictionaryFieldSpec,
  type CrmDictionaryFormState,
  type CrmDictionaryManagerProps,
} from "./CrmDictionaryManager";

export {
  CrmSalesTeamManager,
  CRM_SETTINGS_MANAGE_TEAMS_PERMISSION,
  formatIdList,
  isUuid,
  parseIdList,
} from "./CrmSalesTeamManager";

export { isDuplicateCodeError, isSystemLockError, systemLockedFields } from "./errors";
