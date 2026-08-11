// Barrel-и мавҷи 10.2–10.4 (портфел, мизи корӣ, KPI).
//
// Саҳифаҳои `app/(protected)/executive/*` ТУНУКанд: танҳо `default export`,
// `ExecutiveGuard` ва як компоненти ин ҷо. Тамоми мантиқ дар ҳамин папка
// мемонад — ҳамон қарордоди Phase 8/9.

export { ActionRequiredPanel, actionReasonText } from "./action-required";
export { ExecutiveFiltersBar, ExecutiveSubnav, type ExecutiveOption } from "./chrome";
export { ExecutiveCompareView, parseCompareIds } from "./compare-view";
export {
  EXECUTIVE_FILTER_DEFAULTS,
  isExecutivePeriod,
  toExecutiveParams,
  useExecutiveFilters,
  type ExecutiveFilterState,
  type ExecutiveFilters,
} from "./filters";
export {
  BOOLEAN_FIELDS,
  DATE_FIELDS,
  MONEY_FIELDS,
  PERCENT_FIELDS,
  RATE_FIELDS,
  deltaDirection,
  fieldLabel,
  fieldText,
  has,
  invertDeltaTone,
  kpiValueText,
  rowCurrency,
  type FieldFormatContext,
} from "./format";
export {
  HealthDimensionList,
  HealthDistribution,
  HealthPanel,
  ProjectHealthCard,
} from "./health";
export { ExecutiveOverviewView, withSignal } from "./overview-view";
export { ExecutivePortfolioDetailView } from "./portfolio-detail-view";
export { ExecutivePortfolioListView } from "./portfolio-view";
export { ExecutiveProjectDetailView } from "./project-detail-view";
export { ExecutiveProjectsView } from "./projects-view";
export { executiveRoutes, sourceLinkHref } from "./routes";
export { ExecutiveSettingsView } from "./settings-view";
export { ExecutiveTargetsView } from "./targets-view";
