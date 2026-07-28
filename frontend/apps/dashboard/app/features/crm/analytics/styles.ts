"use client";

// Токенҳои визуалии таҳлил.
//
// ЧАРО ПАЛИТРАИ ҶУДОГОНА. `BADGE_TONES`-и муштарак барои НИШОНА сохта шудааст:
// заминаи равшан + матни торик. Сутуни диаграмма баръакс — майдони пури ранг, ва
// заминаи равшани нишона дар он ноаён мешуд. Ин ҷо ҳамон оилаи рангҳо, вале дар
// дараҷаи сершиддат.
//
// ҚОИДАИ ДАСТРАСӢ: ранг ҲЕҶ ГОҲ ягона манбаи маъно нест. Ҳар диаграмма ҷадвали
// матнии худро дорад, ва ҳар сутун дар паҳлӯи худ қимати рақамиро бо матн
// нишон медиҳад — корбари фарқнакунандаи ранг ҳеҷ чиз гум намекунад.

import { useEffect } from "react";
import type { CSSProperties } from "react";
import { crmColors } from "../shared/components";

/**
 * Рангҳои силсилаи диаграмма — тартиби устувор.
 *
 * Даҳ ранг кофист: дарозтарин силсилаи мо марҳилаҳои қубур ва манбаъҳост, ва
 * агар сатрҳо аз даҳ зиёд шаванд, ранг такрор мешавад — ин мушкил нест, зеро
 * маънои сатр аз матни он меояд, на аз ранг.
 */
export const CHART_COLORS: readonly string[] = [
  "#2563eb",
  "#16a34a",
  "#f59e0b",
  "#7c3aed",
  "#0891b2",
  "#dc2626",
  "#65a30d",
  "#db2777",
  "#0f766e",
  "#9333ea",
];

/** Ранги силсила аз рӯи рақами сатр (такрори давравӣ). */
export function chartColor(index: number): string {
  const safe = Number.isFinite(index) && index >= 0 ? Math.floor(index) : 0;
  return CHART_COLORS[safe % CHART_COLORS.length] ?? crmColors.accent;
}

/** Тӯри кортҳои метрика: бе media query — `auto-fit` худаш мутобиқ мешавад. */
export const metricGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
  gap: 12,
};

export const chartTrackStyle: CSSProperties = {
  background: "#f1f5f9",
  borderRadius: 6,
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
 * интихобшудаи tab, фокуси намоён ва рафтори чопи ҷадвал. Ҳама чизи дигар
 * inline мемонад — ҳамон қоидаи лоиҳа.
 */
export const ANALYTICS_CSS = `
.crm-analytics-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.crm-analytics-tab { border: 1px solid ${crmColors.border}; background: ${crmColors.surface}; color: ${crmColors.text}; border-radius: 999px; padding: 6px 14px; font-size: 13px; cursor: pointer; }
.crm-analytics-tab:hover { background: ${crmColors.surfaceMuted}; }
.crm-analytics-tab[aria-selected="true"] { background: #dbeafe; border-color: #bfdbfe; color: #1e40af; font-weight: 600; }
.crm-analytics-tab:focus-visible { outline: 2px solid ${crmColors.accent}; outline-offset: 2px; }
.crm-analytics-row { display: grid; grid-template-columns: minmax(120px, 1fr) minmax(80px, 3fr) auto; gap: 10px; align-items: center; }
@media (max-width: 560px) {
  .crm-analytics-row { grid-template-columns: minmax(0, 1fr) auto; }
  .crm-analytics-row > .crm-analytics-track { grid-column: 1 / -1; }
}
`;

/** Варақаро як маротиба ба `document.head` мегузорад (ҳамон усули қабати муштарак). */
export function useAnalyticsStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(ANALYTICS_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = ANALYTICS_STYLE_ELEMENT_ID;
    element.textContent = ANALYTICS_CSS;
    document.head.appendChild(element);
  }, []);
}
