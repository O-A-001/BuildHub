// Barrel-и компонентҳои муштараки модули сохтмон.
//
// Ҳамаи онҳо маълумотро ҳамчун prop мегиранд ва ҲЕҶ дархост намефиристанд,
// ҲЕҶ иҷозат намесанҷанд ва ҲЕҶ ҳолати доменро нигоҳ намедоранд. Маҳз ҳамин
// сарҳад имкон медиҳад, ки як компонент дар ҳашт домени сохтмон (WBS, ҷадвал,
// вазифа, ҳисоботи рӯзона, пешрафт, санҷиш, нуқс, ҳуҷҷат) бе тағйир кор кунад.
//
// Танҳо экспорти НОМДОР истифода мешавад: бо `export * from "./X"` экспорти
// пешфарзи ҳар файл гум мешуд ва ду ном (`default`) бархӯрд мекард.

export {
  ConstructionPageHeader,
  type ConstructionBreadcrumbItem,
  type ConstructionPageHeaderProps,
} from "./ConstructionPageHeader";

export { ConstructionFilters, type ConstructionFiltersProps } from "./ConstructionFilters";

export {
  ConstructionStatusBadge,
  type ConstructionStatusBadgeProps,
} from "./ConstructionStatusBadge";
export {
  ConstructionPriorityBadge,
  PRIORITY_LEVEL_MAX,
  type ConstructionPriorityBadgeProps,
} from "./ConstructionPriorityBadge";

export {
  ConstructionLocationPicker,
  type ConstructionLocationPickerProps,
} from "./ConstructionLocationPicker";
export {
  ConstructionAssigneePicker,
  assigneeOptionText,
  assigneeRoleLabel,
  parseManualIds,
  type ConstructionAssigneePickerProps,
} from "./ConstructionAssigneePicker";

export {
  ConstructionTimeline,
  groupHistoryByDay,
  localDayKey,
  type ConstructionTimelineDay,
  type ConstructionTimelineProps,
  type ConstructionTimelineView,
} from "./ConstructionTimeline";

export {
  ConstructionEvidenceGallery,
  EVIDENCE_READY_STATUS,
  formatFileSize,
  isImageEvidence,
  type ConstructionEvidenceGalleryProps,
} from "./ConstructionEvidenceGallery";

export {
  ConstructionProgressBar,
  clampPercent,
  formatPercentText,
  parseProgressPercent,
  type ConstructionProgressBarProps,
} from "./ConstructionProgressBar";

export {
  ConstructionDateRange,
  computeDelay,
  dayDiff,
  isoDateToDayNumber,
  localToday,
  type ConstructionDateRangeProps,
  type ConstructionDateState,
  type ConstructionDelay,
} from "./ConstructionDateRange";

export { ConstructionDialog, type ConstructionDialogProps } from "./ConstructionDialog";
export {
  ConstructionVersionConflictDialog,
  type ConstructionVersionConflictDialogProps,
} from "./ConstructionVersionConflictDialog";

export {
  ConstructionApprovalPanel,
  type ConstructionApprovalPanelProps,
  type ConstructionDecision,
} from "./ConstructionApprovalPanel";

export {
  ConstructionAuditSummary,
  type ConstructionAuditSummaryProps,
} from "./ConstructionAuditSummary";

export {
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionField,
  ConstructionLoadingState,
  ConstructionSkeleton,
  controlStyle,
  hydratedAttribute,
  useHydrated,
  type ConstructionEmptyStateProps,
  type ConstructionEmptyVariant,
  type ConstructionErrorStateProps,
  type ConstructionErrorVariant,
  type ConstructionFieldErrors,
  type ConstructionFieldProps,
  type ConstructionLoadingStateProps,
  type ConstructionLoadingVariant,
  type ConstructionSkeletonProps,
} from "./primitives";
