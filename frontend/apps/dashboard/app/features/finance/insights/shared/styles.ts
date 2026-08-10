"use client";

// Токенҳои услуб ва CSS-и қабати INSIGHTS-и модули молия (Phase 7).
//
// *** ИН ФАЙЛ МУВАҚҚАТӢ АСТ ***
// Қабати муштараки молия (`features/finance/shared/`) аз они Agent A аст ва
// ҳангоми навиштани ин workspace ҳанӯз вуҷуд надошт. То пайдо шудани он ҳамин
// нусхаи МАҲАЛЛӢ кор мекунад; баъд аз он ҳамаи воридотҳои `./shared` ба
// қабати умумӣ гузаронида мешаванд ва ин папка нест мешавад. Ҳамон нақшаи
// `features/procurement/shared/styles.ts`-и Phase 6, вале бо префикси синфи
// `bhfi-` (BuildHub Finance Insights).
//
// *** ЧАРО `bhfi-`, НА `bhf-` ***
// Қабати муштараки Agent A ҳамон синфҳои `bhf-*`-ро бо ҳамон селекторҳо
// (`.bhf-table`, `.bhf-skeleton`, `.bhf-dialog`…) эълон мекунад ва варақаи
// он ID-и ДИГАР дорад (`finance-shared-styles`). Дар як сессияи SPA ҳарду
// варақа дар `<head>` ҷамъ мешаванд ва ҳеҷ кадом дигареро намебардорад —
// эъломияҳои такрорӣ бо тартиби ворид ҳал мешуданд. Префикси ҷудо ин
// бархӯрдро БУТУН нест мекунад; пас аз гузариш ба қабати умумӣ ҳамаи ин
// синфҳо аз он ҷо меоянд ва ин файл нест мешавад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const financeColors = {
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  border: "#e5e7eb",
  borderStrong: "#cbd5e1",
  text: "#0f172a",
  textMuted: "#64748b",
  accent: "#2563eb",
  danger: "#b91c1c",
  positive: "#166534",
  overlay: "rgba(15,23,42,0.45)",
} as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type FinanceTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface FinanceToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const FINANCE_TONES: Readonly<Record<FinanceTone, FinanceToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#ede9fe", color: "#5b21b6", border: "#ddd6fe", dot: "#7c3aed" },
  muted: { background: "#f8fafc", color: "#64748b", border: "#e5e7eb", dot: "#94a3b8" },
};

/**
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати молия.
 *
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/finance/models_*.py`). Ҳеҷ
 * мантиқи доменӣ надорад: танҳо хонданӣ будани ранг.
 */
export const FINANCE_STATUS_TONES: Readonly<Record<string, FinanceTone>> = {
  // ҳолатҳои муштараки ҳуҷҷат
  draft: "muted",
  submitted: "info",
  under_review: "warning",
  approved: "success",
  rejected: "danger",
  cancelled: "muted",
  superseded: "muted",

  // ProjectCostTransaction.Status
  pending: "warning",
  posted: "success",
  reversed: "danger",

  // CostTransfer.Status
  applied: "success",

  // ChangeOrder.Status
  implemented: "success",
};

/** Оҳанги дараҷаи огоҳӣ (`FinanceAlertSeverity`). */
export const FINANCE_SEVERITY_TONES: Readonly<Record<string, FinanceTone>> = {
  critical: "danger",
  warning: "warning",
  info: "info",
};

/**
 * Оҳанги ЧЕНАК (`CostBasis`).
 *
 * Се ранги ҶУДО қасдан гирифта шудааст: се ченак ҳеҷ гоҳ ҷамъ намешаванд ва
 * фарқи визуалӣ маҳз ҳамин паёмро такрор мекунад. Матн ҳамеша дар паҳлӯ ҳаст.
 */
export const FINANCE_BASIS_TONES: Readonly<Record<string, FinanceTone>> = {
  accrual: "warning",
  actual: "info",
  cash: "success",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, FinanceTone>>,
  code: string | null | undefined,
  fallback: FinanceTone = "neutral"
): FinanceTone {
  if (!code) return fallback;
  return map[code] ?? fallback;
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  border: 0,
};

export const badgeStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "2px 10px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 600,
  lineHeight: "18px",
  border: "1px solid transparent",
  whiteSpace: "nowrap",
};

export const panelStyle: CSSProperties = {
  border: `1px solid ${financeColors.border}`,
  borderRadius: 12,
  background: financeColors.surface,
  padding: 20,
};

/** Рақамҳои молиявӣ ҳамеша бо рақами якхелабар — сутун рост меистад. */
export const moneyStyle: CSSProperties = {
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
};

export const FINANCE_STYLE_ELEMENT_ID = "finance-insights-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`. Префикси `bhfi-` (BuildHub Finance).
 */
export const FINANCE_SHARED_CSS = `
.bhfi-table-wrap { overflow-x: auto; }
.bhfi-table { width: 100%; border-collapse: collapse; }
.bhfi-table th, .bhfi-table td { vertical-align: top; }
.bhfi-table th { white-space: nowrap; text-align: left; }
.bhfi-cell-label { display: none; }
.bhfi-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhfi-pulse 1.4s ease-in-out infinite; }
@keyframes bhfi-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhfi-skeleton { animation: none; } }
.bhfi-focusable:focus-visible, .bhfi-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhfi-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhfi-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%; }
.bhfi-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; width: 100%; }
@media (max-width: 1100px) { .bhfi-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 900px) { .bhfi-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .bhfi-grid-3, .bhfi-grid-4 { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .bhfi-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhfi-table, .bhfi-table tbody, .bhfi-table tr, .bhfi-table td { display: block; width: 100%; }
  .bhfi-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhfi-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhfi-table tr td:last-child { border-bottom: 0; }
  .bhfi-table td[data-hide-mobile="1"] { display: none; }
  .bhfi-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useFinanceSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(FINANCE_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = FINANCE_STYLE_ELEMENT_ID;
    element.textContent = FINANCE_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
