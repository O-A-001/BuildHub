// Barrel-и домени deal.
//
// Саҳифаҳо ҳамаро аз ҳамин як роҳ мегиранд. Танҳо содироти НОМДОР истифода
// мешавад: бо `export *` содироти пешфарзи ҳар файл ба як номи `default`
// бархӯрд мекард.

export {
  OPPORTUNITIES_HREF,
  OPPORTUNITY_DEFAULT_ORDERING,
  OPPORTUNITY_ENUMS,
  OPPORTUNITY_ORDERING_FIELDS,
  OPPORTUNITY_PERMISSIONS,
  PIPELINE_HREF,
  opportunityEditHref,
  opportunityHref,
  opportunityNewHref,
  opportunityTimelineHref,
} from "./constants";

export { isStaleRow, stageAgeDays, type StaleMarkerInput } from "./stageAge";

export {
  MISSING_REQUIREMENTS_CODE,
  hasOverridableRequirement,
  missingRequirementsFromError,
  requirementLabelKey,
} from "./requirements";

export {
  OPPORTUNITY_LIST_DEFAULTS,
  toOpportunityFilters,
  type OpportunityListFilterValues,
  type OpportunityListRequest,
} from "./listFilters";

export {
  EMPTY_OPPORTUNITY_FORM,
  isOpportunityFormDirty,
  isoToLocalInput,
  localInputToIso,
  opportunityFormChanges,
  opportunityFormFromDetail,
  opportunityFormToCreateBody,
  validateOpportunityForm,
  type OpportunityFormErrors,
  type OpportunityFormValues,
} from "./formModel";

export {
  useOpportunityActions,
  type OpportunityActionsState,
  type UseOpportunityActionsOptions,
} from "./useOpportunityActions";

export { useOpportunityRow, type OpportunityRowState } from "./useOpportunityRow";

export { FieldShell, fieldAria, type FieldAria, type FieldShellProps } from "./FormField";

export {
  StageRequirementList,
  type StageRequirementListProps,
} from "./StageRequirementList";

export { StageChangeDialog, type StageChangeDialogProps } from "./StageChangeDialog";

export {
  AssignDialog,
  MarkLostDialog,
  MarkWonDialog,
  type AssignDialogProps,
  type DialogFieldErrors,
  type MarkLostDialogProps,
  type MarkWonDialogProps,
} from "./OutcomeDialogs";

export { AllowedStagesPanel, type AllowedStagesPanelProps } from "./AllowedStagesPanel";
export { OpportunityForm, type OpportunityFormProps } from "./OpportunityForm";
export {
  OpportunityFilterPanel,
  type OpportunityFilterPanelProps,
} from "./OpportunityFilterPanel";
export { OpportunityTable, type OpportunityTableProps } from "./OpportunityTable";
export { OpportunitySummary, type OpportunitySummaryProps } from "./OpportunitySummary";
export { OpportunityHistory, type OpportunityHistoryProps } from "./OpportunityHistory";
