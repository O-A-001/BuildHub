"use client";

// Панели «Фаъолиятҳо» — `GET /crm/analytics/activities/`.
//
// ДУ НАВЪИ РАҚАМ дар як ҷавоб:
//   * ДАВРА — `by_status` (фаъолиятҳои дар давра сохташуда),
//     `completed_in_period`, `avg_completion_hours`;
//   * ҲОЗИРА — `overdue_now`: он ба филтри сана итоат НАМЕКУНАД ва ҳамеша
//     ҳолати лаҳзаи ҷориро нишон медиҳад. Аломати корт маҳз ҳаминро мегӯяд.
//
// `avg_completion_hours` метавонад `null` бошад — маънои «дар давра ягон
// фаъолият анҷом наёфт», на «0 соат». `DurationValue` онро ҳамчун «маълумот
// нест» нишон медиҳад.

import type { CrmAnalyticsActivities } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { EnvelopeNotice } from "../EnvelopeNotice";
import { MetricCard, MetricGrid } from "../MetricCard";
import { AnalyticsPanel } from "../PanelState";
import { StatusBreakdown } from "../StatusBreakdown";
import { sumCounts } from "../math";
import type { AnalyticsFiltersState } from "../useAnalyticsFilters";
import { usePanelData } from "../usePanelData";
import { CountValue, DurationValue } from "../values";

/** Номи enum-и реестри `/crm/meta/enums/` барои ҳолати фаъолият. */
const ACTIVITY_STATUS_ENUM = "ActivityStatus";

export function ActivitiesPanel({ filters }: { filters: AnalyticsFiltersState }) {
  const { t } = useLocale();
  const query = usePanelData<CrmAnalyticsActivities>(filters, (api, params) =>
    api.activities(params)
  );

  const data = query.data;
  const counts = data?.by_status ?? {};
  const total = sumCounts(counts);
  // «Холӣ» маънои «дар давра фаъолият сохта нашуд» дорад. `overdue_now`
  // snapshot аст ва ба ин қарор дохил намешавад — вагарна панел ҳангоми
  // мавҷудияти вазифаи мӯҳлатгузашта холӣ намоён мешуд.
  const empty = data !== null && total === 0 && data.completed_in_period === 0;

  return (
    <AnalyticsPanel
      title={t("crm.analytics.activities.title")}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      empty={empty}
      emptyTitle={t("crm.analytics.activities.emptyTitle")}
      emptyHint={t("crm.analytics.activities.emptyHint")}
      meta={<EnvelopeNotice envelope={data} showTimezone={false} />}
    >
      {data === null ? null : (
        <div className="stack" style={{ gap: 16 }}>
          <MetricGrid>
            <MetricCard
              label={t("crm.analytics.activities.completedInPeriod")}
              hint={t("crm.analytics.activities.completedInPeriod.hint")}
              kind="period"
              value={<CountValue value={data.completed_in_period} />}
            />
            <MetricCard
              label={t("crm.analytics.activities.overdueNow")}
              hint={t("crm.analytics.activities.overdueNow.hint")}
              kind="snapshot"
              value={<CountValue value={data.overdue_now} />}
            />
            <MetricCard
              label={t("crm.analytics.activities.avgCompletionHours")}
              hint={t("crm.analytics.activities.avgCompletionHours.hint")}
              kind="period"
              value={<DurationValue value={data.avg_completion_hours} unit="hours" />}
            />
          </MetricGrid>

          <div className="stack" style={{ gap: 6 }}>
            <h3 style={{ margin: 0, fontSize: 14 }} title={t("crm.analytics.activities.byStatus.hint")}>
              {t("crm.analytics.activities.byStatus")}
            </h3>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("crm.analytics.activities.byStatus.hint")}
            </p>
            <StatusBreakdown
              counts={counts}
              enumName={ACTIVITY_STATUS_ENUM}
              caption={t("crm.analytics.activities.caption")}
              statusHeader={t("crm.analytics.activities.status")}
              countHeader={t("crm.analytics.activities.count")}
              shareHeader={t("crm.analytics.table.share")}
              totalLabel={t("crm.analytics.total")}
            />
          </div>
        </div>
      )}
    </AnalyticsPanel>
  );
}

export default ActivitiesPanel;
