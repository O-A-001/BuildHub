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

// --- Phase 10.7/10.8: бахшҳои аналитикӣ -------------------------------------
export type {
  ExecutiveAnalyticsSection,
  ExecutiveAnalyticsSectionResponse,
  ExecutiveCashFlow,
  ExecutiveCashFlowMonth,
  ExecutiveConstructionByProject,
  ExecutiveConstructionDefects,
  ExecutiveConstructionDelay,
  ExecutiveConstructionMilestones,
  ExecutiveConstructionProgress,
  ExecutiveConstructionSchedule,
  ExecutiveConstructionSection,
  ExecutiveConstructionTasks,
  ExecutiveCrmFunnelStep,
  ExecutiveCrmLeadSource,
  ExecutiveCrmSnapshot,
  ExecutiveCustomerCollections,
  ExecutiveCustomersByProject,
  ExecutiveCustomersHandover,
  ExecutiveCustomersPortal,
  ExecutiveCustomersReceivables,
  ExecutiveCustomersRequests,
  ExecutiveCustomersSection,
  ExecutiveCustomersWarranty,
  ExecutiveFinanceByProject,
  ExecutiveFinanceSection,
  ExecutiveHandoverSnags,
  ExecutiveInventoryAging,
  ExecutiveInventoryAgingBucket,
  ExecutiveLateSupplier,
  ExecutiveProcurementByProject,
  ExecutiveProcurementSection,
  ExecutiveProcurementTotals,
  ExecutiveProjectCosts,
  ExecutiveProjectedMargin,
  ExecutivePurchaseOrders,
  ExecutivePurchaseRequests,
  ExecutiveQualityByProject,
  ExecutiveQualityDefects,
  ExecutiveQualityInspections,
  ExecutiveQualitySection,
  ExecutiveReceiptQuality,
  ExecutiveSalesByProject,
  ExecutiveSalesInventoryValue,
  ExecutiveSalesMonth,
  ExecutiveSalesSection,
  ExecutiveSalesSectionParams,
  ExecutiveSalesUnits,
  ExecutiveSalesVelocity,
  ExecutiveSectionBlock,
  ExecutiveSectionEnvelope,
  ExecutiveSectionFilters,
  ExecutiveSectionResponseMap,
  ExecutiveSectionRowIdentity,
  ExecutiveSectionUnavailable,
  ExecutiveWarehouseAlerts,
  ExecutiveWarehouseConsumption,
  ExecutiveWarehouseConsumptionMonth,
  ExecutiveWarehouseConsumptionProject,
  ExecutiveWarehouseSection,
  ExecutiveWarehouseStock,
  ExecutiveWarehouseValue,
  ExecutiveWorkforceAttendance,
  ExecutiveWorkforceByProject,
  ExecutiveWorkforceCertifications,
  ExecutiveWorkforceHours,
  ExecutiveWorkforceOnSite,
  ExecutiveWorkforceSection,
} from "./sections";
export {
  EXECUTIVE_AGING_BUCKETS,
  EXECUTIVE_AGING_DAYS_DEFAULT,
  EXECUTIVE_AGING_DAYS_MAX,
  EXECUTIVE_AGING_DAYS_MIN,
  EXECUTIVE_ANALYTICS_SECTIONS,
  EXECUTIVE_ANALYTICS_SECTION_PERMISSIONS,
  EXECUTIVE_LATE_SUPPLIER_LIMIT,
  EXECUTIVE_SECTION_PERMISSION_REASON_KEY,
  EXECUTIVE_SECTION_SCOPE_REASON_KEY,
} from "./sections";

// --- Phase 10.9: тренд ------------------------------------------------------
export type {
  ExecutiveTrend,
  ExecutiveTrendAggregate,
  ExecutiveTrendFilters,
  ExecutiveTrendMetric,
  ExecutiveTrendMetricCode,
  ExecutiveTrendMetricList,
  ExecutiveTrendParams,
  ExecutiveTrendPoint,
  ExecutiveTrendSource,
  ExecutiveTrendTableRow,
  ExecutiveTrendUnit,
  ExecutiveTrendWindow,
} from "./trends";
export {
  EXECUTIVE_TREND_AGGREGATES,
  EXECUTIVE_TREND_DEFAULT_WINDOW,
  EXECUTIVE_TREND_MAX_POINTS,
  EXECUTIVE_TREND_METRIC_CODES,
  EXECUTIVE_TREND_SOURCES,
  EXECUTIVE_TREND_UNITS,
  EXECUTIVE_TREND_WINDOWS,
} from "./trends";

// --- Phase 10.9: ҷустуҷӯи умумӣ ---------------------------------------------
export type {
  ExecutiveSearchParams,
  ExecutiveSearchResponse,
  ExecutiveSearchResult,
  ExecutiveSearchType,
} from "./search";
export {
  EXECUTIVE_SEARCH_MAX_TERM_LENGTH,
  EXECUTIVE_SEARCH_MIN_TERM_LENGTH,
  EXECUTIVE_SEARCH_PER_TYPE_LIMIT,
  EXECUTIVE_SEARCH_TOTAL_LIMIT,
  EXECUTIVE_SEARCH_TYPES,
  EXECUTIVE_SEARCH_TYPE_PERMISSIONS,
} from "./search";

// --- Phase 10.9: ҳисоботҳо --------------------------------------------------
export type {
  ExecutiveReportCatalog,
  ExecutiveReportCatalogItem,
  ExecutiveReportDownloadParams,
  ExecutiveReportFormat,
  ExecutiveReportSlug,
} from "./reports";
export {
  EXECUTIVE_REPORT_FORMATS,
  EXECUTIVE_REPORT_PERMISSION,
  EXECUTIVE_REPORT_SLUGS,
} from "./reports";

// --- Phase 10.9: бастаи баррасӣ (§84) ---------------------------------------
export type {
  ExecutiveReview,
  ExecutiveReviewOverview,
  ExecutiveReviewPortfolioHealth,
  ExecutiveReviewProjectHealth,
  ExecutiveReviewRisk,
  ExecutiveReviewRisksAndActions,
  ExecutiveReviewSection,
  ExecutiveReviewSections,
  ExecutiveReviewSummaryCode,
  ExecutiveReviewSummaryInputs,
  ExecutiveReviewSummaryItem,
} from "./review";
export {
  EXECUTIVE_REVIEW_MAX_RISKS,
  EXECUTIVE_REVIEW_SECTIONS,
  EXECUTIVE_REVIEW_SUMMARY_CODES,
} from "./review";
