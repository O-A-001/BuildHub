"use client";

// Токенҳои услуб ва CSS-и муштараки МАРКАЗИ ИДОРАИ РОҲБАРӢ (Phase 10).
//
// Ҳамон нақшаи `features/workforce/shared/styles.ts` (Phase 8) ва
// `features/customers/shared/styles.ts` (Phase 9), вале бо сарҳади тозаи
// домен: луғати `executive.*` ва префикси синфҳои `bhx-` (BuildHub eXecutive),
// то ду варақа дар як саҳифа якдигарро напӯшонанд.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const executiveColors = {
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
export type ExecutiveTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface ExecutiveToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const EXECUTIVE_TONES: Readonly<Record<ExecutiveTone, ExecutiveToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#ede9fe", color: "#5b21b6", border: "#ddd6fe", dot: "#7c3aed" },
  muted: { background: "#f8fafc", color: "#64748b", border: "#e5e7eb", dot: "#94a3b8" },
};

/**
 * Сатҳи ХАВФ (`low`/`medium`/`high`/`critical`).
 *
 * Ҳар гурӯҳи enum харитаи ҶУДО дорад: `critical`-и хавф ва `critical`-и
 * саломатӣ дар матн маънои дигар доранд, ҳарчанд ранг як аст.
 */
export const RISK_TONES: Readonly<Record<string, ExecutiveTone>> = {
  low: "success",
  medium: "warning",
  high: "danger",
  critical: "danger",
};

/** Ҳолати САЛОМАТӢ (`healthy`/`watch`/`at_risk`/`critical`). */
export const HEALTH_TONES: Readonly<Record<string, ExecutiveTone>> = {
  healthy: "success",
  watch: "info",
  at_risk: "warning",
  critical: "danger",
};

/** Ҳолати ХАВФ дар феҳрист (`models_risk.RiskStatus` — ҳамон ҳафт код). */
export const RISK_STATUS_TONES: Readonly<Record<string, ExecutiveTone>> = {
  identified: "warning",
  assessing: "info",
  mitigating: "info",
  monitoring: "accent",
  accepted: "neutral",
  closed: "muted",
  cancelled: "muted",
};

/** Ҳолати ЧОРАИ КОҲИШ (`MitigationStatus`). */
export const MITIGATION_STATUS_TONES: Readonly<Record<string, ExecutiveTone>> = {
  planned: "neutral",
  in_progress: "info",
  completed: "success",
  cancelled: "muted",
};

/** Дараҷаи вазнинии ОГОҲИНОМА (`AlertSeverity` — чор код). */
export const ALERT_SEVERITY_TONES: Readonly<Record<string, ExecutiveTone>> = {
  info: "info",
  warning: "warning",
  high: "danger",
  critical: "danger",
};

/** Ҳолати коркарди ОГОҲИНОМА (`AlertStatus`). */
export const ALERT_STATUS_TONES: Readonly<Record<string, ExecutiveTone>> = {
  open: "warning",
  acknowledged: "info",
  in_progress: "accent",
  resolved: "success",
  dismissed: "muted",
};

/**
 * Бахши Management Inbox (`INBOX_SECTIONS`).
 *
 * Ранг ин ҷо низ ЯГОНА ҳомили маъно нест: номи бахш ҳамеша матни тарҷумашуда
 * дорад ва оҳанг танҳо такрори визуалист (§28).
 */
export const INBOX_SECTION_TONES: Readonly<Record<string, ExecutiveTone>> = {
  critical: "danger",
  due_today: "warning",
  overdue: "danger",
  awaiting_my_decision: "accent",
  acknowledged: "info",
  resolved: "success",
};

/** Ҳолати ҲАДАФ (`TargetStatus`). */
export const TARGET_STATUS_TONES: Readonly<Record<string, ExecutiveTone>> = {
  ahead: "success",
  on_track: "success",
  behind: "warning",
  missed: "danger",
  no_target: "muted",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, ExecutiveTone>>,
  code: string | null | undefined,
  fallback: ExecutiveTone = "neutral"
): ExecutiveTone {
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
  border: `1px solid ${executiveColors.border}`,
  borderRadius: 12,
  background: executiveColors.surface,
  padding: 20,
};

export const EXECUTIVE_STYLE_ELEMENT_ID = "executive-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва grid-и матритса. Префикси `bhx-`.
 *
 * Ҷадвал дар экрани танг ба корт табдил меёбад: роҳбар ин экранҳоро аксаран
 * аз телефон мебинад, бинобар ин мобилӣ талаботи аввалиндараҷаи Phase 10 аст.
 *
 * `.bhx-matrix` дар <720px ба ЯК сутун мегузарад — ҳамон 25 тугма, вале
 * ҳамчун РӮЙХАТ. Матритсаи 5×5 дар экрани 360px хонда намешавад ва
 * `overflow-x` низ ҷавоб набуд: корбар ҳуҷайраи росташро умуман намедид.
 */
export const EXECUTIVE_SHARED_CSS = `
.bhx-table-wrap { overflow-x: auto; }
.bhx-table { width: 100%; border-collapse: collapse; }
.bhx-table th, .bhx-table td { vertical-align: top; }
.bhx-table th { white-space: nowrap; text-align: left; }
.bhx-cell-label { display: none; }
.bhx-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhx-pulse 1.4s ease-in-out infinite; }
@keyframes bhx-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhx-skeleton { animation: none; } }
.bhx-focusable:focus-visible, .bhx-table button:focus-visible, .bhx-matrix button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhx-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
.bhx-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%; }
.bhx-tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid #e5e7eb; }
.bhx-tab { border: 0; background: none; padding: 8px 14px; font-size: 14px; cursor: pointer; border-bottom: 2px solid transparent; color: #64748b; }
.bhx-tab[aria-selected="true"] { color: #0f172a; font-weight: 600; border-bottom-color: #2563eb; }
.bhx-matrix { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.bhx-matrix-cell { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px; border-radius: 8px; border: 1px solid #cbd5e1; background: #f8fafc; cursor: pointer; text-align: left; font: inherit; width: 100%; min-height: 64px; }
.bhx-matrix-cell[aria-pressed="true"] { outline: 2px solid #2563eb; outline-offset: 1px; }
.bhx-chart-legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 14px; }
.bhx-chart-row { display: grid; grid-template-columns: minmax(90px, 1fr) minmax(0, 2fr) auto; gap: 10px; align-items: center; }
@media (max-width: 900px) { .bhx-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .bhx-grid-3 { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .bhx-matrix { grid-template-columns: 1fr; }
  .bhx-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhx-table, .bhx-table tbody, .bhx-table tr, .bhx-table td { display: block; width: 100%; }
  .bhx-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhx-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhx-table tr td:last-child { border-bottom: 0; }
  .bhx-table td[data-hide-mobile="1"] { display: none; }
  .bhx-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useExecutiveSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(EXECUTIVE_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = EXECUTIVE_STYLE_ELEMENT_ID;
    element.textContent = EXECUTIVE_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
