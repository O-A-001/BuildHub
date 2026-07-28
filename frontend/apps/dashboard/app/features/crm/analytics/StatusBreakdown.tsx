"use client";

// Тақсимоти «ҳолат -> шумора» ҳамчун диаграмма + ҷадвали ҳатмӣ.
//
// *** ҲЕҶ ENUM-и ХОМ ***
// Калидҳои `by_status` кодҳои мошинии backend мебошанд (`planned`,
// `in_progress`, `no_show` ...). Матни онҳо аз `useCrmDictionaries().label(...)`
// меояд, ки аввал калиди i18n-ро меҷӯяд ва баъд ба `label`-и `/crm/meta/enums/`
// бармегардад. Ҳолати нави backend ҳеҷ гоҳ ҳамчун `no_show`-и хом намоён
// намешавад.
//
// *** ФОИЗ ЯГОНА ҶОЕ, КИ КЛИЕНТ ҲИСОБ МЕКУНАД ***
// Сервер барои тақсимот ҳисса НАМЕДИҲАД (танҳо шумора). Ҳисоб дар
// `countPercentString` пурра БУТУН аст (`part * 10000 / total`), ва махраҷи 0
// `null` медиҳад — на `NaN`, на `Infinity`. Ҷамъбаст низ аз ҳамон шумораҳо
// гирифта мешавад ва ба ҳеҷ ҷамъбасти дигари сервер зид намеояд: `by_status`
// маҳз ҳамон маҷмӯаро тақсим мекунад.
//
// Тартиб: аз калон ба хурд, баъд аз рӯи код — то ду ҳолати ҳамшумора ҷои худро
// нағалтонанд ва ҷадвал дар ҳар render як хел бошад.

import { useLocale } from "../../../locale";
import { formatPercent } from "../shared";
import { useCrmDictionaries } from "../shared/hooks";
import { ChartBars, type AnalyticsChartRow } from "./AnalyticsChart";
import { AnalyticsTable, type AnalyticsTableColumn } from "./AnalyticsTable";
import { countPercentString, countRatio, maxCount, sumCounts } from "./math";
import { CountValue, NoValue } from "./values";

export interface StatusRow {
  code: string;
  label: string;
  count: number;
}

export interface StatusBreakdownProps {
  /** `by_status`-и ҷавоби backend. */
  counts: Readonly<Record<string, number>>;
  /**
   * Номи enum-и реестри `/crm/meta/enums/` (`"ActivityStatus"`,
   * `"ShowingStatus"`) — маҳз аз он матни ҳолат гирифта мешавад.
   */
  enumName: string;
  caption: string;
  statusHeader: string;
  countHeader: string;
  shareHeader: string;
  totalLabel: string;
}

/** Сатрҳои тартибдодашуда — функсияи СОФ, барои тест бе render. */
export function toStatusRows(
  counts: Readonly<Record<string, number>>,
  label: (code: string) => string
): StatusRow[] {
  return Object.entries(counts)
    .map(([code, count]) => ({ code, label: label(code), count }))
    .sort((a, b) => (b.count === a.count ? a.code.localeCompare(b.code) : b.count - a.count));
}

export function StatusBreakdown({
  counts,
  enumName,
  caption,
  statusHeader,
  countHeader,
  shareHeader,
  totalLabel,
}: StatusBreakdownProps) {
  const { locale, t } = useLocale();
  const dictionaries = useCrmDictionaries();

  const rows = toStatusRows(counts, (code) => dictionaries.label(enumName, code));
  const total = sumCounts(counts);
  const largest = maxCount(rows.map((row) => row.count));

  const bars: AnalyticsChartRow[] = rows.map((row) => ({
    key: row.code,
    label: row.label,
    value: <CountValue value={row.count} />,
    ratio: countRatio(row.count, largest),
  }));

  const columns: ReadonlyArray<AnalyticsTableColumn<StatusRow>> = [
    {
      key: "status",
      header: statusHeader,
      rowHeader: true,
      render: (row) => row.label,
    },
    {
      key: "count",
      header: countHeader,
      align: "end",
      render: (row) => <CountValue value={row.count} />,
    },
    {
      key: "share",
      header: shareHeader,
      align: "end",
      render: (row) => {
        const percent = countPercentString(row.count, total);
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
    <div className="stack" style={{ gap: 14 }}>
      <ChartBars rows={bars} />
      <AnalyticsTable
        caption={caption}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.code}
        footer={
          <tr>
            <th scope="row" style={{ textAlign: "start", padding: "6px 8px" }}>
              {totalLabel}
            </th>
            <td style={{ textAlign: "end", padding: "6px 8px", fontWeight: 700 }}>
              <CountValue value={total} />
            </td>
            <td style={{ textAlign: "end", padding: "6px 8px" }}>
              {total > 0 ? formatPercent("100.00", locale, 2) : <NoValue />}
            </td>
          </tr>
        }
      />
      {/*
        Хатои луғат саҳифаро намешиканад: ҳолатҳо матни «номаълум» мегиранд ва
        рақамҳо ба ҳар ҳол дурустанд. Огоҳии хомӯш беҳтар аз саҳифаи сафед аст.
      */}
      {dictionaries.error === null ? null : (
        <p className="muted" style={{ margin: 0, fontSize: 12 }} role="status">
          {t("crm.analytics.filters.optionsFailed")}
        </p>
      )}
    </div>
  );
}

export default StatusBreakdown;
