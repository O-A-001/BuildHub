"use client";

// Токенҳои визуалии таҳлил.
//
// ЧАРО ПАЛИТРАИ ҶУДОГОНА. `BADGE_TONES`-и муштарак барои НИШОНА сохта шудааст:
// заминаи равшан + матни торик. Сутуни диаграмма баръакс — майдони пури ранг, ва
// заминаи равшани нишона дар он ноаён мешуд. Ин ҷо палитраи силсилаи
// `@buildhub/ui` (графит, норинҷӣ, пӯлод, мос, амбар, шифер) — ҳамон шаш ранге,
// ки ҳар диаграммаи маҳсулот истифода мебарад.
//
// ҚОИДАИ ДАСТРАСӢ: ранг ҲЕҶ ГОҲ ягона манбаи маъно нест. Ҳар диаграмма ҷадвали
// матнии худро дорад, ва ҳар сутун дар паҳлӯи худ қимати рақамиро бо матн
// нишон медиҳад — корбари фарқнакунандаи ранг ҳеҷ чиз гум намекунад.

import type { CSSProperties } from "react";
import { SERIES_COLORS, bhColors, bhMotion, bhRadius, useInjectedStyles } from "@buildhub/ui";

/**
 * Рангҳои силсилаи диаграмма — тартиби устувор.
 *
 * Шаш ранг кофист: агар сатрҳо аз шаш зиёд шаванд, ранг давравӣ такрор мешавад
 * — ин мушкил нест, зеро маънои сатр аз матни он меояд, на аз ранг.
 */
export const CHART_COLORS: readonly string[] = SERIES_COLORS;

/** Ранги силсила аз рӯи рақами сатр (такрори давравӣ). */
export function chartColor(index: number): string {
  const safe = Number.isFinite(index) && index >= 0 ? Math.floor(index) : 0;
  return CHART_COLORS[safe % CHART_COLORS.length] ?? bhColors.textStrong;
}

/** Тӯри кортҳои метрика: бе media query — `auto-fit` худаш мутобиқ мешавад. */
export const metricGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
  gap: 16,
};

/** Трек (заминаи) сутуни диаграмма — сатҳи фурӯрафта, радиуси хурд. */
export const chartTrackStyle: CSSProperties = {
  background: bhColors.surfaceSunken,
  borderRadius: bhRadius.sm,
  overflow: "hidden",
  display: "block",
  width: "100%",
  height: 14,
};

export const ANALYTICS_STYLE_ELEMENT_ID = "crm-analytics-styles";

/**
 * CSS-и хоси таҳлил.
 *
 * Танҳо он чизе ин ҷост, ки бо `style`-и inline имконнопазир аст: ҳолати
 * интихобшудаи tab (хати зерини норинҷӣ — ҳамон шакли tab-ҳои тамоми маҳсулот),
 * фокуси намоён ва шабакаи мутобиқшавандаи сатри диаграмма.
 */
export const ANALYTICS_CSS = `
.crm-analytics-tabs { display: flex; gap: 2px; border-bottom: 1px solid ${bhColors.border}; overflow-x: auto; }
.crm-analytics-tab { appearance: none; background: transparent; border: 0; border-bottom: 2px solid transparent; border-radius: 0; margin-bottom: -1px; padding: 10px 14px; min-height: 40px; color: ${bhColors.textMuted}; font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; white-space: nowrap; transition: color ${bhMotion.fast} ${bhMotion.ease}, border-color ${bhMotion.fast} ${bhMotion.ease}; }
.crm-analytics-tab:hover { color: ${bhColors.text}; background: transparent; border-color: transparent; border-bottom-color: ${bhColors.borderStrong}; }
.crm-analytics-tab[aria-selected="true"] { color: ${bhColors.text}; border-bottom-color: ${bhColors.accent}; font-weight: 600; }
.crm-analytics-tab:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: -2px; }
.crm-analytics-row { display: grid; grid-template-columns: minmax(120px, 1fr) minmax(80px, 3fr) auto; gap: 10px; align-items: center; }
@media (max-width: 560px) {
  .crm-analytics-row { grid-template-columns: minmax(0, 1fr) auto; }
  .crm-analytics-row > .crm-analytics-track { grid-column: 1 / -1; }
}
@media (prefers-reduced-motion: reduce) { .crm-analytics-tab { transition: none; } }
`;

/** Варақаро як маротиба ба `document.head` мегузорад (ҳамон усули қабати муштарак). */
export function useAnalyticsStyles(): void {
  useInjectedStyles(ANALYTICS_STYLE_ELEMENT_ID, ANALYTICS_CSS);
}
