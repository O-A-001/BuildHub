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
