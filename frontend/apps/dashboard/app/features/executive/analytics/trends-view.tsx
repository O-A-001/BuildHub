"use client";

// `/executive/trends` — тренди ЯК ченак (§82, §136).
//
// *** РӮЙХАТИ ЧЕНАКҲО АЗ СЕРВЕР МЕОЯД, НА АЗ КОД ***
// `GET trends/metrics/` ченаки домени МАНЪШУДАро аз рӯйхат мебарорад. Агар
// UI рӯйхати собити худро месохт, роҳбар тугмаеро мебинад, ки ҳамеша 403
// медиҳад — ва ҳар ченаки нави backend то релизи frontend нонамоён мемонд.
//
// *** §136 — «АЗ СУРАТ» ЁКИ «ЗИНДА» ҲАМЕША НИШОН ДОДА МЕШАВАД ***
// Ду графики шабеҳ метавонанд ду чизи тамоман гуногун бошанд: яке таърихи
// яхкардашуда, дигаре ЯК нуқтаи имрӯза. Нишона ва санаи `as_of` дар сарлавҳа
// мемонанд, на дар tooltip.
//
// *** ҶАДВАЛ ҲАМЕША ДАР DOM АСТ (§124) ***
// `ChartWithTable` диаграмма ва ҷадвалро ЯКҶОЯ render мекунад — ҳатто вақте
// ки диаграмма `null` бошад. Рақами расмӣ ҳамеша матни ҷадвал аст.

import { useCallback, useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import {
  EXECUTIVE_TREND_DEFAULT_WINDOW,
  EXECUTIVE_TREND_WINDOWS,
  type ExecutiveTrend,
  type ExecutiveTrendMetric,
  type ExecutiveTrendTableRow,
  type ExecutiveTrendWindow,
} from "@buildhub/types";
import { useQueryState } from "../../../components/unit/useQueryState";
import { useLocale } from "../../../locale";
import {
  ChartWithTable,
  EXECUTIVE_TONES,
  ExecutiveEmptyState,
  ExecutiveFilterBar,
  ExecutiveFilterField,
  ExecutiveGuard,
  ExecutivePageHeader,
  ExecutiveSectionState,
  Sparkline,
  ChartBars,
  badgeStyle,
  chartValue,
  controlStyle,
  dateText,
  decimalText,
  executiveColors,
  useExecutiveError,
  useExecutiveQuery,
  withSignal,
  type ChartRow,
  type ExecutiveColumn,
} from "../shared";
import { ExecutiveSubnav, useExecutiveFilters } from "../overview";
import { amountText, sectionCountText, sectionPercentText } from "./format";

/** Ҳадди сатрҳои диаграмма — ҷадвал ҳамаро нишон медиҳад. */
const CHART_POINT_LIMIT = 24;

const TREND_DEFAULTS = { metric: "", window: EXECUTIVE_TREND_DEFAULT_WINDOW as string };

function isWindow(code: string): code is ExecutiveTrendWindow {
  return (EXECUTIVE_TREND_WINDOWS as readonly string[]).includes(code);
}

/**
 * Номи ченак; калиди ҳалнашуда худи кодро НАМЕДИҲАД (§127).
 *
 * Агар backend ченаки нав илова кунад ва луғат ҳанӯз онро надошта бошад,
 * роҳбар «Номаълум»-ро мебинад — на `sales.units_sold`-и хом.
 */
function metricLabel(t: (key: string) => string, nameKey: string): string {
  const text = t(nameKey);
  return text === nameKey ? t("executive.common.unknown") : text;
}

/** Қимат аз рӯи ВОҲИДи ченак — ҳеҷ ҷо `parseFloat` дар намоиш. */
function trendValueText(
  locale: Parameters<typeof decimalText>[0],
  unit: string,
  value: string | null
): string {
  if (unit === "percent") return sectionPercentText(locale, value);
  if (unit === "count") return decimalText(locale, value, 0);
  // `currency` бе асъори мушаххас меояд (сурат онро нигоҳ намедорад), бинобар
  // ин адади даҳӣ бе аломати сохта нишон дода мешавад.
  return amountText(locale, value, "");
}

function TrendsContent() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();

  const { filters, setFilters, params, key } = useExecutiveFilters();
  const [state, setState] = useQueryState<typeof TREND_DEFAULTS>(TREND_DEFAULTS);

  const windowCode: ExecutiveTrendWindow = isWindow(state.window)
    ? state.window
    : EXECUTIVE_TREND_DEFAULT_WINDOW;

  const catalog = useExecutiveQuery(
    (signal) => withSignal(signal, () => client.executive.trends.metrics(params)),
    { deps: [key], keepPreviousData: true }
  );

  const metrics: ExecutiveTrendMetric[] = useMemo(
    () => catalog.data?.metrics ?? [],
    [catalog.data]
  );

  // Ченаки интихобшуда ҳатман аз рӯйхати ДАСТРАС аст: ченаки нодуруст дар
  // URL (масалан аз истиноди ҳамкори дигар) ба аввалин дастрас бармегардад.
  const metric = useMemo(() => {
    const chosen = metrics.find((item) => item.code === state.metric);
    return chosen ?? metrics[0];
  }, [metrics, state.metric]);

  const metricCode = metric?.code ?? "";

  const trend = useExecutiveQuery<ExecutiveTrend>(
    (signal) =>
      withSignal(signal, () =>
        client.executive.trends.trend({ ...params, metric: metricCode, window: windowCode })
      ),
    { deps: [key, metricCode, windowCode], enabled: metricCode !== "", keepPreviousData: true }
  );

  const setMetric = useCallback((code: string) => setState({ metric: code }), [setState]);
  const setWindow = useCallback((code: string) => setState({ window: code }), [setState]);

  const windows = catalog.data?.windows ?? [...EXECUTIVE_TREND_WINDOWS];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutiveSubnav />

      <ExecutivePageHeader
        title={t("executive.trends.title")}
        subtitle={t("executive.trends.subtitle")}
      />

      <ExecutiveFilterBar
        summary={t("executive.common.filters")}
        toolbar={
          <>
            <ExecutiveFilterField
              label={t("executive.trends.metric")}
              htmlFor="executive-trend-metric"
            >
              {() => (
                <select
                  id="executive-trend-metric"
                  value={metricCode}
                  disabled={metrics.length === 0}
                  onChange={(event) => setMetric(event.target.value)}
                  style={controlStyle(false)}
                >
                  {metrics.map((item) => (
                    <option key={item.code} value={item.code}>
                      {metricLabel(t, item.name_key)}
                    </option>
                  ))}
                </select>
              )}
            </ExecutiveFilterField>

            <ExecutiveFilterField
              label={t("executive.trends.window")}
              htmlFor="executive-trend-window"
              hint={windowCode === "12m" ? t("executive.trends.window12mHint") : undefined}
            >
              {({ describedBy }) => (
                <select
                  id="executive-trend-window"
                  value={windowCode}
                  aria-describedby={describedBy}
                  onChange={(event) => setWindow(event.target.value)}
                  style={controlStyle(false)}
                >
                  {windows.map((code) => (
                    <option key={code} value={code}>
                      {t(`executive.trends.window.${code}`)}
                    </option>
                  ))}
                </select>
              )}
            </ExecutiveFilterField>

            <ExecutiveFilterField
              label={t("executive.common.field.project")}
              htmlFor="executive-trend-project"
            >
              {() => (
                <select
                  id="executive-trend-project"
                  value={filters.project}
                  onChange={(event) => setFilters({ project: event.target.value })}
                  style={controlStyle(false)}
                >
                  <option value="">{t("executive.dashboard.allProjects")}</option>
                </select>
              )}
            </ExecutiveFilterField>
          </>
        }
      >
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("executive.trends.noMetricsHint")}
        </p>
      </ExecutiveFilterBar>

      <ExecutiveSectionState
        loading={catalog.loading && catalog.data === null}
        error={catalog.error}
        errorMessage={errors.message(catalog.error)}
        requestId={errors.requestId(catalog.error)}
        requiredPermission={errors.requiredPermission(catalog.error)}
        forbidden={errors.isForbidden(catalog.error)}
        onRetry={catalog.reload}
        empty={catalog.data !== null && metrics.length === 0}
        emptyTitle={t("executive.trends.noMetrics")}
        emptyHint={t("executive.trends.noMetricsHint")}
      >
        <ExecutiveSectionState
          loading={trend.loading && trend.data === null}
          error={trend.error}
          errorMessage={errors.message(trend.error)}
          requestId={errors.requestId(trend.error)}
          requiredPermission={errors.requiredPermission(trend.error)}
          forbidden={errors.isForbidden(trend.error)}
          onRetry={trend.reload}
          loadingRows={5}
        >
          {trend.data === null ? null : <TrendPanel trend={trend.data} />}
        </ExecutiveSectionState>
      </ExecutiveSectionState>
    </div>
  );
}

function TrendPanel({ trend }: { trend: ExecutiveTrend }) {
  const { t, locale } = useLocale();

  const columns = useMemo<ExecutiveColumn<ExecutiveTrendTableRow>[]>(
    () => [
      {
        key: "date",
        header: t("executive.trends.date"),
        render: (row) => dateText(locale, row.date),
      },
      {
        key: "value",
        header: t("executive.trends.value"),
        numeric: true,
        render: (row) => trendValueText(locale, trend.unit, row.value),
      },
      {
        key: "delta",
        header: t("executive.trends.delta"),
        numeric: true,
        render: (row) => trendValueText(locale, trend.unit, row.delta),
      },
      {
        key: "delta_percent",
        header: t("executive.trends.deltaPercent"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => sectionPercentText(locale, row.delta_percent),
      },
    ],
    [locale, t, trend.unit]
  );

  const chartRows = useMemo<ChartRow[]>(() => {
    const slice = trend.points.slice(-CHART_POINT_LIMIT);
    let max = 0;
    for (const point of slice) {
      const magnitude = Math.abs(chartValue(point.value));
      if (magnitude > max) max = magnitude;
    }
    return slice.map((point) => ({
      key: point.date,
      label: dateText(locale, point.date),
      value: trendValueText(locale, trend.unit, point.value),
      ratio: max === 0 ? 0 : Math.abs(chartValue(point.value)) / max,
    }));
  }, [locale, trend.points, trend.unit]);

  const live = trend.source === "live";
  const tone = live ? EXECUTIVE_TONES.warning : EXECUTIVE_TONES.muted;

  return (
    <section className="stack" style={{ gap: 12 }} data-trend={trend.metric}>
      <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{metricLabel(t, trend.name_key)}</h2>

        {/* §136 — манбаи рақам МАТН аст, на ранг. */}
        <span
          data-trend-source={trend.source}
          style={{
            ...badgeStyle,
            background: tone.background,
            color: tone.color,
            borderColor: tone.border,
          }}
        >
          {`${t("executive.trends.source")}: ${t(`executive.trends.source.${trend.source}`)}`}
        </span>

        <span style={{ fontSize: 12, color: executiveColors.textMuted }}>
          {`${t("executive.trends.asOf")}: ${dateText(locale, trend.as_of)}`}
        </span>

        <span style={{ fontSize: 12, color: executiveColors.textMuted }}>
          {`${t("executive.trends.period")}: ${dateText(locale, trend.date_from)} – ${dateText(
            locale,
            trend.date_to
          )}`}
        </span>
      </div>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t(`executive.trends.sourceHint.${trend.source}`)}
      </p>

      {trend.points.length === 0 ? (
        <ExecutiveEmptyState
          compact
          title={t("executive.trends.noPoints")}
          hint={t("executive.trends.noPointsHint")}
        />
      ) : null}

      <ChartWithTable<ExecutiveTrendTableRow>
        title={t("executive.trends.chart")}
        chart={
          trend.points.length < 2 ? null : (
            <div className="stack" style={{ gap: 10 }}>
              <Sparkline values={trend.points.map((point) => point.value)} height={48} />
              <ChartBars rows={chartRows} />
            </div>
          )
        }
        columns={columns}
        rows={trend.table}
        rowKey={(row) => row.date}
        caption={t("executive.trends.tableCaption")}
      />

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {`${t("executive.trends.value")}: ${sectionCountText(locale, trend.table.length)}`}
      </p>
    </section>
  );
}

/** Гейти саҳифа `executive.view` аст — ҳар ченак дарвозаи ХУДРО дорад. */
export function ExecutiveTrendsView() {
  return (
    <ExecutiveGuard>
      <TrendsContent />
    </ExecutiveGuard>
  );
}
