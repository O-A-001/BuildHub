// Barrel-и компонентҳои ПРЕЗЕНТАТСИОНИИ муштараки CRM.
//
// Ҳамаи онҳо маълумотро ҳамчун prop мегиранд ва ҳеҷ дархост намефиристанд,
// ҳеҷ иҷозат намесанҷанд ва ҳеҷ ҳолати доменро нигоҳ намедоранд. Компонентҳои
// ҲОЛАТДОР (`CrmPermissionGuard`, `CrmAllowedActions`, `CrmVersionConflictDialog`,
// `CrmFileUploader`) ва hook-ҳо дар модулҳои ҳамсоя зиндагӣ мекунанд.
//
// Танҳо экспорти НОМДОР истифода мешавад: бо `export * from "./X"` экспорти
// пешфарзи ҳар файл гум мешуд ва ду ном (`default`) бархӯрд мекард.
//
// `./form-fields` ба ғайр аз компонентҳо чанд hook-и СОФИ форма низ медиҳад
// (`useFormState`, `useFieldIds`, `useUnsavedGuard`). Онҳо ҳам дархост
// намефиристанд ва ҳам иҷозат намесанҷанд — танҳо ҳолати худи унсурҳои воридот
// нигоҳ медоранд, бинобар ин дар як модул бо ҳамон компонентҳо мемонанд.

export { CrmPageHeader, type CrmPageHeaderProps } from "./CrmPageHeader";
export {
  CrmBreadcrumbs,
  type CrmBreadcrumbItem,
  type CrmBreadcrumbsProps,
} from "./CrmBreadcrumbs";

export {
  CrmDataTable,
  type CrmColumn,
  type CrmColumnAlign,
  type CrmDataTableProps,
} from "./CrmDataTable";
export {
  CrmPagination,
  CRM_PAGE_SIZE_OPTIONS,
  type CrmPaginationProps,
} from "./CrmPagination";

export { CrmFilters, type CrmFiltersProps } from "./CrmFilters";
export {
  CrmTimelineFilters,
  type CrmTimelineFiltersProps,
} from "./CrmTimelineFilters";
export { CrmSearchInput, type CrmSearchInputProps } from "./CrmSearchInput";

export { CrmStatusBadge, type CrmStatusBadgeProps } from "./CrmStatusBadge";
export { CrmPriorityBadge, type CrmPriorityBadgeProps } from "./CrmPriorityBadge";

export { CrmEmptyState, type CrmEmptyStateProps, type CrmEmptyVariant } from "./CrmEmptyState";
export { CrmErrorState, type CrmErrorStateProps, type CrmErrorVariant } from "./CrmErrorState";
export {
  CrmLoadingState,
  CrmSkeleton,
  type CrmLoadingStateProps,
  type CrmLoadingVariant,
  type CrmSkeletonProps,
} from "./CrmLoadingState";

export {
  CrmActionMenu,
  type CrmActionMenuItem,
  type CrmActionMenuProps,
} from "./CrmActionMenu";
export { CrmConfirmDialog, type CrmConfirmDialogProps } from "./CrmConfirmDialog";

export {
  CrmTimeline,
  groupEventsByDay,
  timelineEventTitle,
  type CrmTimelineProps,
} from "./CrmTimeline";
export {
  CrmActivityFeed,
  type CrmActivityFeedItem,
  type CrmActivityFeedMeta,
  type CrmActivityFeedProps,
} from "./CrmActivityFeed";

export {
  CrmCurrency,
  CrmDecimal,
  isNegativeDecimal,
  type CrmCurrencyProps,
  type CrmDecimalProps,
} from "./CrmCurrency";
export {
  CrmDateTime,
  intlLocale,
  formatRelativeTime,
  localDayKey,
  localDayOffset,
  parseIsoDate,
  type CrmDateTimeMode,
  type CrmDateTimeProps,
  type CrmDateTimeTone,
} from "./CrmDateTime";

export {
  CrmCheckbox,
  CrmField,
  CrmForm,
  CrmFormError,
  CrmFormSection,
  CrmSelect,
  controlStyle,
  hydratedAttribute,
  useFieldIds,
  useFormState,
  useHydrated,
  useUnsavedGuard,
  type CrmFieldErrors,
  type CrmFieldProps,
  type CrmFormProps,
  type CrmOption,
} from "./form-fields";

export {
  BADGE_TONES,
  CRM_SHARED_CSS,
  CRM_STYLE_ELEMENT_ID,
  PRIORITY_TONES,
  STATUS_TONES,
  SUBJECT_TONES,
  badgeStyle,
  checkboxStyle,
  crmColors,
  panelStyle,
  srOnly,
  toneFromMap,
  useCrmSharedStyles,
  type BadgeTone,
  type BadgeToneStyle,
} from "./styles";
