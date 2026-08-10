"use client";

// Токенҳои услуб ва CSS-и қабати INSIGHTS-и модули қувваи корӣ (Phase 8).
//
// *** ИН ФАЙЛ МУВАҚҚАТӢ АСТ ***
// Қабати муштараки умумии workforce (`features/workforce/shared/`) аз они
// гурӯҳи A аст ва ҳангоми навиштани ин workspace ҳанӯз вуҷуд надошт — ҳамон
// вазъияте, ки Phase 7 бо `features/finance/insights/shared` дошт. Префикси
// синфҳо `bhwi-` (BuildHub Workforce Insights) ва ID-и варақа ҷудо аст, то
// бо қабати ояндаи гурӯҳи A бархӯрд накунад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

export const workforceColors = {
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  border: "#e5e7eb",
  borderStrong: "#cbd5e1",
  text: "#0f172a",
  textMuted: "#64748b",
  accent: "#2563eb",
  danger: "#b91c1c",
  positive: "#166534",
} as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type WorkforceTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface WorkforceToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const WORKFORCE_TONES: Readonly<Record<WorkforceTone, WorkforceToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#ede9fe", color: "#5b21b6", border: "#ddd6fe", dot: "#7c3aed" },
  muted: { background: "#f8fafc", color: "#64748b", border: "#e5e7eb", dot: "#94a3b8" },
};

/**
 * Оҳанги пешфарзи кодҳои ҳолати workforce (TextChoices-и backend +
 * статусҳои деривативӣ). Танҳо хонданӣ будани ранг — ҳеҷ мантиқи доменӣ.
 */
export const WORKFORCE_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  // ҳолатҳои умумӣ
  draft: "muted",
  active: "success",
  inactive: "muted",
  archived: "muted",
  suspended: "warning",
  terminated: "danger",
  approved: "success",
  blocked: "danger",
  cancelled: "muted",

  // ҳозирӣ
  scheduled: "info",
  present: "success",
  late: "warning",
  absent: "danger",
  partial: "warning",
  on_leave: "info",
  sick: "info",
  excused: "muted",
  missing_checkout: "warning",

  // сертификат/ҳуҷҷат/инструктаж (статуси деривативӣ)
  valid: "success",
  expiring_soon: "warning",
  expired: "danger",
  revoked: "danger",
  rejected: "danger",
  pending: "warning",
  pending_verification: "warning",

  // корвақт/рухсатӣ
  submitted: "info",
  reopened: "warning",
  locked: "neutral",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, WorkforceTone>>,
  code: string | null | undefined,
  fallback: WorkforceTone = "neutral"
): WorkforceTone {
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
  border: `1px solid ${workforceColors.border}`,
  borderRadius: 12,
  background: workforceColors.surface,
  padding: 20,
};

/** Рақамҳо ҳамеша бо рақами якхелабар — сутун рост меистад. */
export const numericStyle: CSSProperties = {
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
};

export const WORKFORCE_STYLE_ELEMENT_ID = "workforce-insights-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва focus-visible. Ҳозирӣ аз ТЕЛЕФОН қайд мешавад,
 * бинобар ин ҷадвал дар экрани танг ба корт табдил меёбад.
 */
export const WORKFORCE_SHARED_CSS = `
.bhwi-table-wrap { overflow-x: auto; }
.bhwi-table { width: 100%; border-collapse: collapse; }
.bhwi-table th, .bhwi-table td { vertical-align: top; }
.bhwi-table th { white-space: nowrap; text-align: left; }
.bhwi-cell-label { display: none; }
.bhwi-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhwi-pulse 1.4s ease-in-out infinite; }
@keyframes bhwi-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhwi-skeleton { animation: none; } }
.bhwi-focusable:focus-visible, .bhwi-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhwi-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%; }
.bhwi-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; width: 100%; }
@media (max-width: 1100px) { .bhwi-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 900px) { .bhwi-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .bhwi-grid-3, .bhwi-grid-4 { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .bhwi-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhwi-table, .bhwi-table tbody, .bhwi-table tr, .bhwi-table td { display: block; width: 100%; }
  .bhwi-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhwi-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhwi-table tr td:last-child { border-bottom: 0; }
  .bhwi-table td[data-hide-mobile="1"] { display: none; }
  .bhwi-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useWorkforceSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(WORKFORCE_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = WORKFORCE_STYLE_ELEMENT_ID;
    element.textContent = WORKFORCE_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
