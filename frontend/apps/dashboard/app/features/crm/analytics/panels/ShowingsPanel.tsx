"use client";

// Панели «Намоишҳо» — `GET /crm/analytics/showings/`.
//
// СЕ НУКТАИ ДАҚИҚ, ки бе шарҳ рақамҳо зид ба назар мерасанд:
//   * `by_status` намоишҳоеро мешуморад, ки САНАИ ТАЪИНШУДАи онҳо дар давра
//     аст;
//   * `completed_in_period` бошад аз ҷадвали ТАЪРИХ меояд: намоише, ки моҳи
//     гузашта таъин шуда буд ва имрӯз анҷом ёфт, дар сутуни дуюм ҳисоб мешавад,
//     вале дар тақсимоти боло не. Ҳарду дуруст — саволҳо гуногунанд, ва tooltip
//     маҳз ҳаминро мегӯяд;
//   * `upcoming_7_days` snapshot аст ва ба филтри сана итоат намекунад.
//
// `no_show_rate` аз СЕРВЕР меояд — клиент онро аз нав ҳисоб намекунад, ҳарчанд
// маълумоти кофӣ дорад: рақами сервер ҳақиқат аст.

import type { CrmAnalyticsShowings } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { EnvelopeNotice } from "../EnvelopeNotice";
import { MetricCard, MetricGrid } from "../MetricCard";
import { AnalyticsPanel } from "../PanelState";
import { StatusBreakdown } from "../StatusBreakdown";
import type { AnalyticsFiltersState } from "../useAnalyticsFilters";
import { usePanelData } from "../usePanelData";
import { CountValue, RateValue } from "../values";

/** Номи enum-и реестри `/crm/meta/enums/` барои ҳолати намоиш. */
const SHOWING_STATUS_ENUM = "ShowingStatus";

export function ShowingsPanel({ filters }: { filters: AnalyticsFiltersState }) {
  const { t } = useLocale();
  const query = usePanelData<CrmAnalyticsShowings>(filters, (api, params) => api.showings(params));

  const data = query.data;
  const counts = data?.by_status ?? {};
  const empty = data !== null && data.total_in_period === 0 && data.completed_in_period === 0;

  return (
    <AnalyticsPanel
      title={t("crm.analytics.showings.title")}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      empty={empty}
      emptyTitle={t("crm.analytics.showings.emptyTitle")}
      emptyHint={t("crm.analytics.showings.emptyHint")}
      meta={<EnvelopeNotice envelope={data} showTimezone={false} />}
    >
      {data === null ? null : (
        <div className="stack" style={{ gap: 16 }}>
          <MetricGrid>
            <MetricCard
              label={t("crm.analytics.showings.totalInPeriod")}
              hint={t("crm.analytics.showings.totalInPeriod.hint")}
              kind="period"
              value={<CountValue value={data.total_in_period} />}
            />
            <MetricCard
              label={t("crm.analytics.showings.completedInPeriod")}
              hint={t("crm.analytics.showings.completedInPeriod.hint")}
              kind="period"
              value={<CountValue value={data.completed_in_period} />}
            />
            <MetricCard
              label={t("crm.analytics.showings.noShowRate")}
              hint={t("crm.analytics.showings.noShowRate.hint")}
              kind="period"
              value={<RateValue value={data.no_show_rate} />}
            />
            <MetricCard
              label={t("crm.analytics.showings.upcoming7Days")}
              hint={t("crm.analytics.showings.upcoming7Days.hint")}
              kind="snapshot"
              value={<CountValue value={data.upcoming_7_days} />}
            />
          </MetricGrid>

          <div className="stack" style={{ gap: 6 }}>
            <h3 style={{ margin: 0, fontSize: 14 }} title={t("crm.analytics.showings.byStatus.hint")}>
              {t("crm.analytics.showings.byStatus")}
            </h3>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("crm.analytics.showings.byStatus.hint")}
            </p>
            <StatusBreakdown
              counts={counts}
              enumName={SHOWING_STATUS_ENUM}
              caption={t("crm.analytics.showings.caption")}
              statusHeader={t("crm.analytics.showings.status")}
              countHeader={t("crm.analytics.showings.count")}
              shareHeader={t("crm.analytics.table.share")}
              totalLabel={t("crm.analytics.total")}
            />
          </div>
        </div>
      )}
    </AnalyticsPanel>
  );
}

export default ShowingsPanel;
