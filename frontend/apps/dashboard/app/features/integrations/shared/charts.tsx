"use client";

// Диаграммаи ХУДИИ МАРКАЗИ ИНТЕГРАТСИЯ — SVG-и дастӣ, бе ягон китобхона.
//
// *** ЯГОН КИТОБХОНАИ ДИАГРАММА илова карда намешавад — талаботи қатъии
// лоиҳа.*** Ҳамон қарордоди `features/crm/analytics/AnalyticsChart.tsx`
// (Phase 5), `features/finance/insights/charts.tsx` (Phase 7) ва
// `features/executive/shared/charts.tsx` (Phase 10).
//
// *** ДИАГРАММА МАЪЛУМОТИ РАСМӢ НЕСТ (§124) ***
// Ҳар SVG комилан `aria-hidden` аст. Маълумоти расмӣ ҲАМЕША ҷадвали ҳамсоя
// мебошад. Барои он ки «фаромӯш кардани ҷадвал» ғайриимкон бошад, ин ҷо танҳо
// ЯК export-и оммавӣ ҳаст — `DeliveryChartWithTable`, ки диаграмма ва ҷадвалро
// ЯКҶОЯ render мекунад.
//
// *** ЧАРО ДАР SVG МАТН НЕСТ ***
// Матни дохили `viewBox` ҳамроҳи контейнер миқёс мешавад: дар экрани васеъ
// хеле калон, дар танг — хонданашаванда. Ном ва қимат матни ОДДИИ HTML
// мебошанд.

import type { CSSProperties } from "react";
import { useLocale } from "../../../locale";
import { countText } from "./constants";
import { bhColors, numericStyle } from "@buildhub/ui";
import { INTEGRATION_TONES, srOnly, useIntegrationStyles } from "./styles";

/** Як рӯзи диаграмма — рақамҳо ҳамеша аз сатрҳои ВОҚЕИИ журнал ҳисоб мешаванд. */
export interface DeliveryDayPoint {
  /** `YYYY-MM-DD` — калиди устувори React ва тартиб. */
  day: string;
  /** Матни аллакай форматшудаи сана. */
  label: string;
  succeeded: number;
  failed: number;
}

/**
 * Ду сутуни як рӯз дар як SVG.
 *
 * `viewBox="0 0 100 N"`: бари 100 воҳиди шартӣ аст ва `preserveAspectRatio="none"`
 * онро ба бари контейнер мекашад. Барои росткунҷаи бе ҳошия ин ҳеҷ чизро
 * таҳриф намекунад — сутун танҳо дароз мешавад.
 */
function DeliveryBars({
  succeeded,
  failed,
  max,
}: {
  succeeded: number;
  failed: number;
  max: number;
}) {
  const scale = (value: number): number => {
    if (!Number.isFinite(value) || value <= 0 || max <= 0) return 0;
    return Math.min(100, (value / max) * 100);
  };

  return (
    <svg
      viewBox="0 0 100 14"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      style={{
        display: "block",
        width: "100%",
        height: 16,
        borderRadius: 3,
        background: bhColors.surfaceSunken,
      }}
    >
      <rect x="0" y="0" width={scale(succeeded)} height="6" fill={INTEGRATION_TONES.success.dot} />
      <rect x="0" y="8" width={scale(failed)} height="6" fill={INTEGRATION_TONES.danger.dot} />
    </svg>
  );
}

export interface DeliveryChartWithTableProps {
  rows: readonly DeliveryDayPoint[];
  style?: CSSProperties;
}

/**
 * Диаграммаи 7 рӯз + ҶАДВАЛИ ҲАТМӢ.
 *
 * Ҷадвал ва диаграмма аз ЯК массив сохта мешаванд, бинобар ин онҳо ҳеҷ гоҳ аз
 * ҳам ҷудо намешаванд. Худи диаграмма аз дарахти дастрасӣ хориҷ аст: ҳамон
 * маълумот дар ҷадвал бо матн ҳаст ва такрори он барои screen reader танҳо
 * садо мебуд.
 */
export function DeliveryChartWithTable({ rows, style }: DeliveryChartWithTableProps) {
  const { t, locale } = useLocale();
  useIntegrationStyles();

  if (rows.length === 0) return null;

  let max = 0;
  for (const row of rows) {
    const total = Math.max(row.succeeded, row.failed);
    if (total > max) max = total;
  }

  return (
    <div className="stack" style={{ gap: 10, ...style }} data-testid="bhin-delivery-chart">
      <div className="stack" style={{ gap: 2 }}>
        <h3 style={{ margin: 0 }}>{t("integrations.deliveries.chartTitle")}</h3>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("integrations.deliveries.chartHint")}
        </p>
      </div>

      {/* --- диаграмма: такрори ВИЗУАЛИИ ҷадвали поён --- */}
      <div aria-hidden="true" className="stack" style={{ gap: 6 }}>
        {rows.map((row) => (
          <div key={row.day} className="bhin-chart-row">
            <span style={{ fontSize: 12, color: bhColors.textMuted, minWidth: 0 }}>
              {row.label}
            </span>
            <DeliveryBars succeeded={row.succeeded} failed={row.failed} max={max} />
            <span style={{ fontSize: 12, ...numericStyle }}>
              {countText(locale, row.succeeded)} / {countText(locale, row.failed)}
            </span>
          </div>
        ))}
      </div>

      {/* --- ҷадвали ҲАТМӢ: ягона манбаи расмии рақамҳо --- */}
      <div className="bhin-table-wrap">
        <table className="bhin-table">
          <caption style={srOnly}>{t("integrations.deliveries.chartTableCaption")}</caption>
          <thead>
            <tr>
              <th scope="col">
                {t("integrations.deliveries.day")}
              </th>
              <th scope="col" data-numeric="1">
                {t("integrations.deliveries.succeeded")}
              </th>
              <th scope="col" data-numeric="1">
                {t("integrations.deliveries.failed")}
              </th>
              <th scope="col" data-numeric="1">
                {t("integrations.deliveries.total")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.day} data-day={row.day}>
                <td>
                  <span className="bhin-cell-label" aria-hidden="true">
                    {t("integrations.deliveries.day")}
                  </span>
                  <span>{row.label}</span>
                </td>
                <td data-numeric="1">
                  <span className="bhin-cell-label" aria-hidden="true">
                    {t("integrations.deliveries.succeeded")}
                  </span>
                  <span>{countText(locale, row.succeeded)}</span>
                </td>
                <td data-numeric="1">
                  <span className="bhin-cell-label" aria-hidden="true">
                    {t("integrations.deliveries.failed")}
                  </span>
                  <span>{countText(locale, row.failed)}</span>
                </td>
                <td data-numeric="1">
                  <span className="bhin-cell-label" aria-hidden="true">
                    {t("integrations.deliveries.total")}
                  </span>
                  <span>{countText(locale, row.succeeded + row.failed)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
