"use client";

// Токенҳои услуб ва CSS-и муштараки модули ҚУВВАИ КОРӢ (Phase 8).
//
// Ҳамон нақшаи `features/finance/shared/styles.ts` (Phase 7), вале бо сарҳади
// тозаи домен: луғати `workforce.*` ва префикси синфҳои `bhw-` (BuildHub
// Workforce), то ду варақа дар як саҳифа якдигарро напӯшонанд.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const workforceColors = {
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
 * Оҳанги пешфарзи ҳолатҳои КОРМАНД (`WorkerProfile.Status`).
 *
 * Ҳар гурӯҳи enum харитаи ҶУДО дорад, зеро як код дар ду гурӯҳ метавонад
 * маънои дигар дошта бошад (`active`-и корманд ≠ `active`-и даста аз ҷиҳати
 * контекст, ҳарчанд ранг як аст).
 */
export const WORKER_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  draft: "muted",
  active: "success",
  on_leave: "info",
  suspended: "warning",
  inactive: "neutral",
  terminated: "danger",
  archived: "muted",
};

/** `WorkforceContractor.Status`. */
export const CONTRACTOR_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  draft: "muted",
  approved: "info",
  active: "success",
  suspended: "warning",
  blocked: "danger",
  archived: "muted",
};

/** `WorkTeam.Status`. */
export const TEAM_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  active: "success",
  inactive: "neutral",
  archived: "muted",
};

/** Статуси ДЕРИВАТИВИИ сертификат — сервер ҳисоб мекунад, мо ранг медиҳем. */
export const CERTIFICATION_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  valid: "success",
  expiring_soon: "warning",
  expired: "danger",
  revoked: "danger",
  pending_verification: "info",
};

/** Статуси НИҲОИИ ҳуҷҷат (`derived_status`). */
export const DOCUMENT_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  expired: "danger",
  expiring_soon: "warning",
  pending: "info",
  valid: "success",
  rejected: "danger",
  revoked: "danger",
};

/** `AssignmentStatus` — барои таъиноти корманд ва даста. */
export const ASSIGNMENT_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  planned: "info",
  active: "success",
  paused: "warning",
  completed: "muted",
  cancelled: "muted",
};

/** `TimesheetStatus`. */
export const TIMESHEET_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  draft: "muted",
  submitted: "info",
  approved: "success",
  rejected: "danger",
  reopened: "warning",
  locked: "neutral",
};

/** `LeaveStatus` (бо ҳамон рангҳои занҷири тасдиқ). */
export const LEAVE_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  draft: "muted",
  submitted: "info",
  approved: "success",
  rejected: "danger",
  cancelled: "muted",
};

/** `AttendanceStatus`. */
export const ATTENDANCE_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  scheduled: "info",
  present: "success",
  late: "warning",
  absent: "danger",
  partial: "warning",
  on_leave: "info",
  sick: "warning",
  excused: "neutral",
  missing_checkout: "warning",
  cancelled: "muted",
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

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: workforceColors.accent,
};

export const WORKFORCE_STYLE_ELEMENT_ID = "workforce-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`. Префикси `bhw-`.
 *
 * Ҷадвал дар экрани танг ба корт табдил меёбад — ҳозирӣ дар ОБЪЕКТ аз телефон
 * қайд мешавад, бинобар ин мобилӣ талаботи аввалиндараҷаи Phase 8 аст.
 */
export const WORKFORCE_SHARED_CSS = `
.bhw-table-wrap { overflow-x: auto; }
.bhw-table { width: 100%; border-collapse: collapse; }
.bhw-table th, .bhw-table td { vertical-align: top; }
.bhw-table th { white-space: nowrap; text-align: left; }
.bhw-cell-label { display: none; }
.bhw-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhw-pulse 1.4s ease-in-out infinite; }
@keyframes bhw-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhw-skeleton { animation: none; } }
.bhw-focusable:focus-visible, .bhw-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhw-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhw-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%; }
.bhw-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.bhw-tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid #e5e7eb; }
.bhw-tab { border: 0; background: none; padding: 8px 14px; font-size: 14px; cursor: pointer; border-bottom: 2px solid transparent; color: #64748b; }
.bhw-tab[aria-selected="true"] { color: #0f172a; font-weight: 600; border-bottom-color: #2563eb; }
@media (max-width: 900px) { .bhw-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .bhw-grid-3 { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .bhw-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhw-table, .bhw-table tbody, .bhw-table tr, .bhw-table td { display: block; width: 100%; }
  .bhw-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhw-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhw-table tr td:last-child { border-bottom: 0; }
  .bhw-table td[data-hide-mobile="1"] { display: none; }
  .bhw-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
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
