"use client";

// Панели «Бандҳо» — `GET /crm/analytics/reservations/`.
//
// *** ДУ БЛОКИ ҚАСДАН ҶУДО ***
// Backend ҷавобро ба `current` (snapshot-и ҳозира, БЕ филтри сана) ва `period`
// (натиҷаи давра) тақсим мекунад. Ин ҷудокунӣ дар UI низ нигоҳ дошта мешавад:
// «3 банди фаъол» ва «5 банди дар давра тасдиқшуда» ҷавоби ду саволи гуногунанд
// ва дар як сатр гузоштани онҳо хонандаро гумроҳ мекард.
//
// *** ҲИССАИ ТАҚСИМОТ БО ҲАМОН МАХРАҶИ СЕРВЕР ***
// Диаграммаи натиҷа чор хотимаи давраро нишон медиҳад
// (тасдиқ/мӯҳлат/бекор/озод), ва ҳиссаи ҳар яке аз ҳамон ҷамъ ҳисоб мешавад, ки
// сервер барои `confirmation_rate`/`expiry_rate` истифода мебарад — ҷамъи ҳамаи
// хотимаҳо. Барои ҳамин рақами кортҳо (аз сервер) ва рақами ҷадвал (ҳисоби
// клиент) ҳеҷ гоҳ ба ҳам зид намеоянд.

import type { CrmAnalyticsReservations } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { formatPercent } from "../../shared";
import { ChartBars, type AnalyticsChartRow } from "../AnalyticsChart";
import { AnalyticsTable, type AnalyticsTableColumn } from "../AnalyticsTable";
import { EnvelopeNotice } from "../EnvelopeNotice";
import { MetricCard, MetricGrid } from "../MetricCard";
import { AnalyticsPanel } from "../PanelState";
import { countPercentString, countRatio, maxCount } from "../math";
import type { AnalyticsFiltersState } from "../useAnalyticsFilters";
import { usePanelData } from "../usePanelData";
import { CountValue, DurationValue, MoneyValue, NoValue, RateValue } from "../values";

/** Як хотимаи давра — калиди i18n + шумора. */
interface OutcomeRow {
  key: "confirmed" | "expired" | "cancelled" | "released";
  count: number;
}

export function ReservationsPanel({ filters }: { filters: AnalyticsFiltersState }) {
  const { locale, t } = useLocale();
  const query = usePanelData<CrmAnalyticsReservations>(filters, (api, params) =>
    api.reservations(params)
  );

  const data = query.data;
  const current = data?.current ?? null;
  const period = data?.period ?? null;

  const outcomes: OutcomeRow[] =
    period === null
      ? []
      : [
          { key: "confirmed", count: period.confirmed },
          { key: "expired", count: period.expired },
          { key: "cancelled", count: period.cancelled },
          { key: "released", count: period.released },
        ];

  // Ҳамон махраҷе, ки сервер барои `confirmation_rate`/`expiry_rate` мегирад.
  const endedTotal = outcomes.reduce((total, row) => total + row.count, 0);
  const largest = maxCount(outcomes.map((row) => row.count));

  const empty =
    data !== null && endedTotal === 0 && (current === null || current.active_holds === 0);

  const bars: AnalyticsChartRow[] = outcomes.map((row) => ({
    key: row.key,
    label: t(`crm.analytics.reservations.${row.key}`),
    value: <CountValue value={row.count} />,
    ratio: countRatio(row.count, largest),
  }));

  const columns: ReadonlyArray<AnalyticsTableColumn<OutcomeRow>> = [
    {
      key: "outcome",
      header: t("crm.analytics.table.metric"),
      rowHeader: true,
      render: (row) => (
        <span title={t(`crm.analytics.reservations.${row.key}.hint`)}>
          {t(`crm.analytics.reservations.${row.key}`)}
        </span>
      ),
    },
    {
      key: "count",
      header: t("crm.analytics.table.value"),
      align: "end",
      render: (row) => <CountValue value={row.count} />,
    },
    {
      key: "share",
      header: t("crm.analytics.table.share"),
      align: "end",
      render: (row) => {
        const percent = countPercentString(row.count, endedTotal);
        if (percent === null) return <NoValue />;
        return (
          <span style={{ fontVariantNumeric: "tabular-nums" }}>
            {formatPercent(percent, locale, 2)}
          </span>
        );
      },
    },
  ];

  return (
    <AnalyticsPanel
      title={t("crm.analytics.reservations.title")}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      empty={empty}
      emptyTitle={t("crm.analytics.reservations.emptyTitle")}
      emptyHint={t("crm.analytics.reservations.emptyHint")}
      meta={<EnvelopeNotice envelope={data} showTimezone={false} />}
    >
      {data === null || current === null || period === null ? null : (
        <div className="stack" style={{ gap: 18 }}>
          <div className="stack" style={{ gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>
              {t("crm.analytics.reservations.currentTitle")}
            </h3>
            <MetricGrid>
              <MetricCard
                label={t("crm.analytics.reservations.activeHolds")}
                hint={t("crm.analytics.reservations.activeHolds.hint")}
                kind="snapshot"
                value={<CountValue value={current.active_holds} />}
              />
              <MetricCard
                label={t("crm.analytics.reservations.expiringSoon")}
                hint={t("crm.analytics.reservations.expiringSoon.hint")}
                kind="snapshot"
                value={<CountValue value={current.expiring_soon} />}
              />
              <MetricCard
                label={t("crm.analytics.reservations.reservedInventoryValue")}
                hint={t("crm.analytics.reservations.reservedInventoryValue.hint")}
                kind="snapshot"
                value={<MoneyValue value={current.reserved_inventory_value} />}
              />
            </MetricGrid>
          </div>

          <div className="stack" style={{ gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>
              {t("crm.analytics.reservations.periodTitle")}
            </h3>
            <MetricGrid>
              <MetricCard
                label={t("crm.analytics.reservations.confirmationRate")}
                hint={t("crm.analytics.reservations.confirmationRate.hint")}
                kind="period"
                value={<RateValue value={period.confirmation_rate} />}
              />
              <MetricCard
                label={t("crm.analytics.reservations.expiryRate")}
                hint={t("crm.analytics.reservations.expiryRate.hint")}
                kind="period"
                value={<RateValue value={period.expiry_rate} />}
              />
              <MetricCard
                label={t("crm.analytics.reservations.avgHoldDurationHours")}
                hint={t("crm.analytics.reservations.avgHoldDurationHours.hint")}
                kind="period"
                value={<DurationValue value={period.avg_hold_duration_hours} unit="hours" />}
              />
            </MetricGrid>

            <ChartBars rows={bars} />
            <AnalyticsTable
              caption={t("crm.analytics.reservations.periodCaption")}
              columns={columns}
              rows={outcomes}
              rowKey={(row) => row.key}
              footer={
                <tr>
                  <th scope="row" style={{ textAlign: "start", padding: "6px 8px" }}>
                    {t("crm.analytics.total")}
                  </th>
                  <td style={{ textAlign: "end", padding: "6px 8px", fontWeight: 700 }}>
                    <CountValue value={endedTotal} />
                  </td>
                  <td style={{ textAlign: "end", padding: "6px 8px" }}>
                    {endedTotal > 0 ? formatPercent("100.00", locale, 2) : <NoValue />}
                  </td>
                </tr>
              }
            />
          </div>
        </div>
      )}
    </AnalyticsPanel>
  );
}

export default ReservationsPanel;
