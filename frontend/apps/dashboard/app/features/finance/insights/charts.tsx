"use client";

// Диаграммаи содда — сутунҳои SVG-и худӣ, ҳамон қарордоди
// `features/crm/analytics/AnalyticsChart.tsx`-и Phase 5.
//
// *** ИН БЛОК МАЪЛУМОТИ РАСМӢ НЕСТ ***
// Он комилан `aria-hidden` аст. Маълумоти расмӣ ҲАМЕША ҷадвали ҳамсоя мебошад
// (`FinanceTable`), ва диаграмма ҳеҷ гоҳ ягона манбаи рақам намешавад: барои
// корбари screen reader, барои корбари фарқнакунандаи ранг ва барои экрани
// хеле хурд он ҳеҷ маъное надорад.
//
// *** ЧАРО ИН ҶО `Number` ИҶОЗАТ АСТ, ҲОЛ ОН КИ ПУЛ САТР МЕМОНАД ***
// `ratio` танҳо ДАРОЗИИ пиксели сутунро муайян мекунад ва ҳеҷ гоҳ ба корбар
// нишон дода намешавад — ҳеҷ ҷамъ, ҳеҷ муқоисаи молиявӣ аз он сохта
// намешавад. Ҳар рақами НАМОИШӢ дар паҳлӯи сутун сатри АЙНАН серверист.
// Ҳамин марз дар Phase 5 гузошта шуда буд ва ин ҷо айнан такрор мешавад.
//
// ЯГОН КИТОБХОНАИ ДИАГРАММА илова карда намешавад — талаботи қатъии лоиҳа.

import type { CSSProperties, ReactNode } from "react";
import { SERIES_COLORS as BH_SERIES_COLORS, bhColors } from "@buildhub/ui";
import { financeColors } from "./shared";

/**
 * Рангҳои силсилаҳо — палитраи ягонаи маҳсулот (графит, норинҷӣ, пӯлод, мос,
 * амбар, шифер): се ченаки ҶУДО се ранги ҶУДО доранд.
 */
export const SERIES_COLORS: readonly string[] = BH_SERIES_COLORS;

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length] ?? bhColors.textStrong;
}

/**
 * Сатри Decimal -> адади ҳамвор ТАНҲО барои дарозии сутун.
 *
 * Сатри нодуруст ба `0` меафтад: диаграмма набояд саҳифаро бишканад.
 */
export function chartValue(value: string | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Таносубро ба фоизи бехатари CSS табдил медиҳад (ҳеҷ `NaN`, ҳеҷ манфӣ). */
export function widthPercent(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  return Math.min(100, ratio * 100);
}

/** Як сутуни график — SVG-и худӣ, бе ягон китобхона. */
export function ChartBar({ ratio, color }: { ratio: number; color: string }) {
  const width = widthPercent(ratio);
  return (
    <svg
      viewBox="0 0 100 10"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      style={{
        display: "block",
        width: "100%",
        height: 10,
        borderRadius: 3,
        background: bhColors.surfaceSunken,
      }}
    >
      <rect x="0" y="0" width={width} height="10" fill={color} />
    </svg>
  );
}

export interface FinanceSeries {
  key: string;
  /** Номи АЛЛАКАЙ тарҷумашуда. */
  label: string;
  /** Қиматҳои САТРИИ сервер, ҳамон тартиби `groups`. */
  values: readonly (string | null | undefined)[];
}

export interface FinanceGroupedBarsProps {
  /** Номҳои гурӯҳҳо (масалан моҳҳо) — аллакай форматшуда. */
  groups: readonly string[];
  series: readonly FinanceSeries[];
  /** Матни намоиши як қимат (ҳамеша сатри сервер + асъор). */
  formatValue: (raw: string | null | undefined) => ReactNode;
  style?: CSSProperties;
}

/**
 * Диаграммаи сутунии гурӯҳбандишуда: як гурӯҳ = як моҳ, як сутун = як силсила.
 *
 * Миқёс ЯГОНА аст (бузургтарин қимати мутлақи ҳамаи силсилаҳо), вагарна се
 * ченак дар се миқёси гуногун чашмро фиреб медоданд ва «пешбинии хурд» назар
 * ба «нақшаи калон» баландтар менамуд.
 */
export function FinanceGroupedBars({
  groups,
  series,
  formatValue,
  style,
}: FinanceGroupedBarsProps) {
  if (groups.length === 0 || series.length === 0) return null;

  let max = 0;
  for (const item of series) {
    for (const raw of item.values) {
      const magnitude = Math.abs(chartValue(raw));
      if (magnitude > max) max = magnitude;
    }
  }

  return (
    <div className="stack" style={{ gap: 14, ...style }}>
      {/* Афсона матнӣ аст — ранг танҳо такрори визуалӣ. */}
      <ul
        aria-hidden="true"
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "flex",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        {series.map((item, index) => (
          <li key={item.key} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: seriesColor(index),
                flex: "0 0 auto",
              }}
            />
            <span style={{ color: financeColors.textMuted }}>{item.label}</span>
          </li>
        ))}
      </ul>

      <div aria-hidden="true" className="stack" style={{ gap: 10 }}>
        {groups.map((group, groupIndex) => (
          <div key={group} className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: financeColors.text }}>
              {group}
            </span>
            {series.map((item, seriesIndex) => {
              const raw = item.values[groupIndex];
              const magnitude = Math.abs(chartValue(raw));
              return (
                <div
                  key={item.key}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    gap: 8,
                    alignItems: "center",
                  }}
                >
                  <ChartBar
                    ratio={max === 0 ? 0 : magnitude / max}
                    color={seriesColor(seriesIndex)}
                  />
                  <span
                    style={{
                      fontSize: 12,
                      fontVariantNumeric: "tabular-nums",
                      color: financeColors.textMuted,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {formatValue(raw)}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
