"use client";

// Токенҳои услуб ва CSS-и муштараки модули МОЛИЯ (Phase 7).
//
// Ҳамон нақшаи `features/procurement/shared/styles.ts` (Phase 6), вале бо
// сарҳади тозаи домен: луғати `finance.*` ва префикси синфҳои `bhf-`, то ду
// варақа дар як саҳифа якдигарро напӯшонанд.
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
  positive: "#15803d",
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
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/finance/models_*.py`), ҳамон
 * рӯйхате, ки `packages/types/src/finance/*` эълон мекунад. Ин ҷо ҳеҷ мантиқи
 * доменӣ нест: танҳо хондании ранг.
 */
export const FINANCE_STATUS_TONES: Readonly<Record<string, FinanceTone>> = {
  // Буҷет / смета / шартнома / CO — занҷири муштараки тасдиқ.
  draft: "muted",
  submitted: "info",
  under_review: "warning",
  approved: "success",
  superseded: "muted",
  rejected: "danger",
  cancelled: "muted",
  implemented: "success",

  // Давраи молиявӣ.
  open: "info",
  closed: "warning",
  locked: "danger",

  // Шартнома ва ӯҳдадорӣ.
  active: "success",
  suspended: "warning",
  completed: "success",
  terminated: "danger",
  partially_released: "warning",
  released: "muted",

  // Ҳисобнома ва пардохт.
  partially_paid: "warning",
  paid: "success",
  disputed: "danger",
  posted: "success",
  reversed: "danger",
  pending: "info",
  applied: "success",

  // Мутобиқати сеҷониба.
  not_required: "muted",
  matched: "success",
  variance: "warning",
  failed: "danger",

  // Муқоисаи ду версия (`EstimateCompareRowStatus`).
  added: "success",
  removed: "danger",
  changed: "warning",
  same: "muted",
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

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: financeColors.accent,
};

/**
 * Услуби рақами пулӣ: ҳамаи рақамҳо ҳамбар (tabular) мешаванд, то сутуни
 * маблағ дар ҷадвал ба чашм рост биёяд.
 */
export const moneyStyle: CSSProperties = {
  fontVariantNumeric: "tabular-nums",
  fontFeatureSettings: '"tnum" 1',
  whiteSpace: "nowrap",
};

export const FINANCE_STYLE_ELEMENT_ID = "finance-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`. Префикси `bhf-` (BuildHub Finance).
 */
export const FINANCE_SHARED_CSS = `
.bhf-table-wrap { overflow-x: auto; }
.bhf-table { width: 100%; border-collapse: collapse; }
.bhf-table th, .bhf-table td { vertical-align: top; }
.bhf-table th { white-space: nowrap; text-align: left; }
.bhf-cell-label { display: none; }
.bhf-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhf-pulse 1.4s ease-in-out infinite; }
@keyframes bhf-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhf-skeleton { animation: none; } }
.bhf-focusable:focus-visible, .bhf-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhf-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhf-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%; }
.bhf-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.bhf-tree { list-style: none; margin: 0; padding: 0; }
.bhf-tree ul { list-style: none; margin: 0; padding-left: 18px; border-left: 1px solid #e5e7eb; }
@media (max-width: 900px) { .bhf-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .bhf-grid-3 { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .bhf-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhf-table, .bhf-table tbody, .bhf-table tr, .bhf-table td { display: block; width: 100%; }
  .bhf-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhf-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhf-table tr td:last-child { border-bottom: 0; }
  .bhf-table td[data-hide-mobile="1"] { display: none; }
  .bhf-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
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
