// Barrel-и домени «воридот».
//
// Танҳо экспорти НОМДОР: бо `export * from "./X"` экспорти пешфарзи ҳар файл
// ба як номи `default` бархӯрд мекард.

export {
  CrmImportWizard,
  CRM_IMPORT_PERMISSIONS,
  stepKeyFor,
  type CrmImportWizardProps,
} from "./CrmImportWizard";

export { CrmImportHistory, type CrmImportHistoryProps } from "./CrmImportHistory";

export {
  CRM_IMPORT_EDITABLE_STATUSES,
  CRM_IMPORT_TERMINAL_STATUSES,
  FORMULA_PREFIXES,
  SKIP_FIELD,
  canCancelImport,
  duplicateFields,
  fieldsFor,
  formulaRiskColumns,
  hasIdentityColumn,
  identityFieldsFor,
  initialMapping,
  isTerminalImport,
  looksLikeFormula,
  mappedColumnCount,
  toMappingBody,
  type CrmMappingState,
} from "./mapping";
