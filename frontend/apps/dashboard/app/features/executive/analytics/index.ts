// Barrel-и мавҷи 10.7–10.9: ҳашт бахши аналитикӣ, тренд, баррасӣ, ҳисобот
// ва ҷустуҷӯи умумӣ.
//
// Саҳифаҳои `app/(protected)/executive/*` ТУНУКанд: танҳо `default export`,
// `ExecutiveGuard`-и дохилии компонент ва як ном аз ҳамин ҷо.
//
// *** ЧАРО `search-view` АЗ ИН BARREL ҲАМ СОДИР МЕШАВАД ***
// `ExecutiveSearch` дар `overview/chrome.tsx` истифода мешавад ва он ҷо
// МУСТАҚИМАН аз `../analytics/search-view` ворид мегардад — вагарна barrel
// ҳамаи view-ҳоро мекашид ва ҳалқаи модулҳо (`overview` ⇄ `analytics`)
// пайдо мешуд. Содироти ин ҷо барои саҳифаҳо ва тестҳост.

export {
  AnalyticsBlock,
  AnalyticsSectionShell,
  BlockOrNotice,
  MetricCards,
  UnavailableBlock,
  projectOptions,
  useAnalyticsSection,
  type AnalyticsSectionState,
  type MetricItem,
} from "./chrome";

export {
  agingBucketLabel,
  amountText,
  funnelStepLabel,
  hoursText,
  isAvailable,
  monthText,
  quantityText,
  rateText,
  sectionCountText,
  sectionCurrency,
  sectionPercentText,
  unavailableReasonKey,
} from "./format";

export {
  ANALYTICS_NAV_ITEMS,
  executiveDownloadHref,
  type ExecutiveNavItem,
} from "./routes";

export { ByProjectTable, CHART_MIN_ROWS, CHART_ROW_LIMIT } from "./table";

export { ExecutiveSalesSectionView } from "./sales-view";
export { ExecutiveFinanceSectionView } from "./finance-view";
export {
  ExecutiveConstructionSectionView,
  ExecutiveProcurementSectionView,
  ExecutiveQualitySectionView,
  ExecutiveWarehouseSectionView,
} from "./operations-views";
export {
  ExecutiveCustomersSectionView,
  ExecutiveWorkforceSectionView,
} from "./people-views";

export { ExecutiveTrendsView } from "./trends-view";
export { ExecutiveReviewView } from "./review-view";
export { ExecutiveReportsView } from "./reports-view";
export { ExecutiveSearch, EXECUTIVE_SEARCH_DEBOUNCE_MS } from "./search-view";
