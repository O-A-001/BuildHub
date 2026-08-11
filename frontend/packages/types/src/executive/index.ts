// Barrel-и типҳои Маркази назорати роҳбарият (Phase 10).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5/7/8/9) ***
// `./common` типҳои БАЗАВИИ `packages/types/src/index.ts`-ро (`UUID`,
// `ISODate`, `ISODateTime`, `DecimalString`) `import type` мекунад. Агар
// barrel `export *` мекард, реша alias-и худро аз нав содир мекард ва
// TypeScript `TS2303: Circular definition of import alias` медод. Аз ин рӯ
// ҳар ном ошкоро номбар мешавад ва `export type` аз `export` ҶУДО меистад.

export type {
  DimensionCode,
  DimensionStatus,
  ExecutiveDomainErrorCode,
  ExecutiveEnvelope,
  ExecutiveErrorCodeLike,
  ExecutiveMoney,
  ExecutivePeriod,
  ExecutivePeriodEcho,
  ExecutiveQueryParams,
  ExecutiveViewPermissionCode,
  HealthStatus,
  KPIDirection,
  KPIDomain,
  KPIStatus,
  KPIUnit,
} from "./common";
export {
  BLOCKING_DIMENSION_CODES,
  DIMENSION_CODES,
  DIMENSION_STATUSES,
  EXECUTIVE_COMPARE_MAX,
  EXECUTIVE_COMPARE_MIN,
  EXECUTIVE_DEFAULT_PERIOD,
  EXECUTIVE_DOMAIN_ERROR_CODES,
  EXECUTIVE_MAX_ACTION_ITEMS,
  EXECUTIVE_PERIODS,
  EXECUTIVE_VIEW_PERMISSION_CODES,
  HEALTH_STATUSES,
  KPI_DIRECTIONS,
  KPI_DOMAINS,
  KPI_STATUSES,
  KPI_UNITS,
} from "./common";

export type {
  ExecutiveKPIDefinition,
  ExecutiveKPIRegistryParams,
  ExecutiveKPIRegistryTarget,
  ExecutiveKPITargetEcho,
  ExecutiveKPIValue,
  ExecutiveKPIValueList,
  ExecutiveKPIValueParams,
} from "./kpi";

export type {
  ExecutiveActionCode,
  ExecutiveActionItem,
  ExecutiveActionRequired,
  ExecutiveCardCode,
  ExecutiveCardUnit,
  ExecutiveDashboard,
  ExecutiveDashboardCard,
  ExecutiveHealthCounts,
  ExecutiveImpact,
  ExecutivePriorityInputs,
  ExecutiveSeverity,
  ExecutiveSourceLink,
  ExecutiveTotals,
} from "./dashboard";
export {
  EXECUTIVE_ACTION_CODES,
  EXECUTIVE_CARD_CODES,
  EXECUTIVE_IMPACTS,
  EXECUTIVE_SEVERITIES,
} from "./dashboard";

export type {
  ExecutiveCompareParams,
  ExecutiveCompareResponse,
  ExecutiveCompareRow,
  ExecutiveCustomerFields,
  ExecutiveFinanceFields,
  ExecutiveHealthDimension,
  ExecutiveHealthOverrideEcho,
  ExecutiveOperationsFields,
  ExecutiveProjectDetail,
  ExecutiveProjectHealth,
  ExecutiveProjectIdentity,
  ExecutiveProjectListResponse,
  ExecutiveProjectListRow,
  ExecutiveProjectRef,
  ExecutiveProjectRow,
  ExecutiveProjectSections,
  ExecutiveSalesFields,
  ExecutiveSectionCode,
  ExecutiveWorkforceFields,
} from "./project";
export { EXECUTIVE_SECTION_CODES } from "./project";

export type {
  ExecutiveHealthOverride,
  ExecutiveHealthOverrideEnvelope,
  ExecutiveHealthOverrideWriteBody,
  ExecutivePortfolio,
  ExecutivePortfolioFilters,
  ExecutivePortfolioProjectBody,
  ExecutivePortfolioWriteBody,
  PortfolioStatus,
} from "./portfolio";
export { PORTFOLIO_STATUSES } from "./portfolio";

export type {
  ExecutiveDateRangeCode,
  ExecutivePreference,
  ExecutivePreferenceWriteBody,
} from "./preferences";
export {
  EXECUTIVE_DATE_RANGES,
  EXECUTIVE_MAX_WIDGET_KEYS,
  EXECUTIVE_MAX_WIDGET_KEY_LENGTH,
} from "./preferences";

export type {
  ExecutiveSavedView,
  ExecutiveSavedViewFilters,
  ExecutiveSavedViewWriteBody,
  SavedViewScope,
} from "./savedView";
export { SAVED_VIEW_SCOPES } from "./savedView";

export type {
  ExecutiveKPITarget,
  ExecutiveKPITargetFilters,
  ExecutiveKPITargetWriteBody,
} from "./target";

// --- Phase 10.5: феҳристи хавф ----------------------------------------------
export type {
  ExecutiveRisk,
  ExecutiveRiskAssessBody,
  ExecutiveRiskAssessment,
  ExecutiveRiskCategory,
  ExecutiveRiskCategoryFilters,
  ExecutiveRiskCategoryWriteBody,
  ExecutiveRiskFilters,
  ExecutiveRiskMatrix,
  ExecutiveRiskMatrixCell,
  ExecutiveRiskMatrixParams,
  ExecutiveRiskMitigation,
  ExecutiveRiskMitigationWriteBody,
  ExecutiveRiskReview,
  ExecutiveRiskStatusHistory,
  ExecutiveRiskTransitionBody,
  ExecutiveRiskWriteBody,
  MitigationStatus,
  RiskLevel,
  RiskSource,
  RiskStatus,
  RiskVisibility,
  SystemRiskCategoryCode,
} from "./risk";
export {
  MITIGATION_STATUSES,
  OPEN_RISK_STATUSES,
  RISK_LEVELS,
  RISK_MATRIX_SIZE,
  RISK_REASON_REQUIRED_STATUSES,
  RISK_SCORE_MAX,
  RISK_SCORE_MIN,
  RISK_SOURCES,
  RISK_STATUSES,
  RISK_TRANSITIONS,
  RISK_VISIBILITY,
  SYSTEM_RISK_CATEGORY_CODES,
} from "./risk";

// --- Phase 10.6: огоҳӣ ------------------------------------------------------
export type {
  AlertCategory,
  AlertMetricUnit,
  AlertOperator,
  AlertResolvedReason,
  AlertSeverity,
  AlertStatus,
  ExecutiveAlert,
  ExecutiveAlertAcknowledgeBody,
  ExecutiveAlertAssignBody,
  ExecutiveAlertDismissBody,
  ExecutiveAlertEvaluateResult,
  ExecutiveAlertFilters,
  ExecutiveAlertMetric,
  ExecutiveAlertResolveBody,
  ExecutiveAlertRule,
  ExecutiveAlertRuleFilters,
  ExecutiveAlertRuleWriteBody,
  ExecutiveAlertSourceLink,
  ExecutiveAlertTransitionBody,
  ExecutiveManualAlertBody,
} from "./alert";
export {
  ALERT_CATEGORIES,
  ALERT_COOLDOWN_MAX_HOURS,
  ALERT_METRIC_UNITS,
  ALERT_OPERATORS,
  ALERT_RESOLVED_REASONS,
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  ALERT_TRANSITIONS,
  OPEN_ALERT_STATUSES,
} from "./alert";

// --- Phase 10.6: Management Inbox -------------------------------------------
export type {
  ExecutiveInbox,
  ExecutiveInboxEntry,
  ExecutiveInboxItem,
  ExecutiveInboxItemExtras,
  ExecutiveInboxItemKind,
  ExecutiveInboxParams,
  ExecutiveInboxSection,
  ExecutiveInboxSourceLink,
} from "./inbox";
export {
  INBOX_ITEM_KINDS,
  INBOX_MAX_SECTION_ITEMS,
  INBOX_RESOLVED_WINDOW_DAYS,
  INBOX_SECTIONS,
} from "./inbox";
