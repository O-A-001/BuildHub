// Barrel-и домени таҳлил.
//
// Маршрут (`app/(protected)/crm/analytics/page.tsx`) ва саҳифаи асосии CRM
// ҳамаро аз ҳамин як роҳ мегиранд. Ҳеҷ мантиқ ин ҷо нест — танҳо содирот.
//
// Танҳо содироти НОМДОР: бо `export * from "./X"` экспорти пешфарзи ҳар файл ба
// як номи `default` бархӯрд мекард.

export { CrmAnalyticsPage } from "./CrmAnalyticsPage";

export {
  AnalyticsFilterPanel,
  type AnalyticsFilterPanelProps,
} from "./AnalyticsFilterPanel";

export {
  ChartBar,
  ChartBars,
  widthPercent,
  type AnalyticsChartRow,
  type ChartBarsProps,
} from "./AnalyticsChart";

export {
  AnalyticsTable,
  type AnalyticsAlign,
  type AnalyticsTableColumn,
  type AnalyticsTableProps,
} from "./AnalyticsTable";

export { EnvelopeNotice, type EnvelopeNoticeProps } from "./EnvelopeNotice";
export { MetricCard, MetricGrid, type MetricCardProps, type MetricKind } from "./MetricCard";
export { AnalyticsPanel, type PanelStateProps } from "./PanelState";
export {
  StatusBreakdown,
  toStatusRows,
  type StatusBreakdownProps,
  type StatusRow,
} from "./StatusBreakdown";

export {
  ANALYTICS_FILTER_DEFAULTS,
  ANALYTICS_FILTER_KEYS,
  activeFilterCount,
  dayEndIso,
  dayStartIso,
  filterKey,
  isValidRange,
  toAnalyticsParams,
  type AnalyticsFilterState,
} from "./filters";

export {
  countPercentString,
  countRatio,
  decimalRatio,
  isDecimalLike,
  maxCount,
  maxDecimal,
  ratePercentString,
  shiftDecimalString,
  sumCounts,
} from "./math";

export {
  CHART_COLORS,
  chartColor,
  useAnalyticsStyles,
} from "./styles";

export { useAnalyticsFilters, type AnalyticsFiltersState } from "./useAnalyticsFilters";
export {
  CRM_ANALYTICS_PERMISSIONS,
  CRM_TIMELINE_PERMISSIONS,
  useAnalyticsOptions,
  type AnalyticsOptions,
} from "./useAnalyticsOptions";
export { usePanelData, type AnalyticsLoader } from "./usePanelData";

export {
  CountValue,
  DurationValue,
  MoneyValue,
  NoValue,
  RateValue,
  type DurationUnit,
} from "./values";

export { ActivitiesPanel } from "./panels/ActivitiesPanel";
export { AgentsPanel } from "./panels/AgentsPanel";
export { FunnelPanel, funnelStepKey } from "./panels/FunnelPanel";
export { PipelinePanel } from "./panels/PipelinePanel";
export { ReservationsPanel } from "./panels/ReservationsPanel";
export { ShowingsPanel } from "./panels/ShowingsPanel";
export { SourcesPanel, isUnknownSource } from "./panels/SourcesPanel";
export { SummaryPanel } from "./panels/SummaryPanel";
