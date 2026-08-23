"use client";

// Токенҳои услуб ва CSS-и муштараки модули ҚУВВАИ КОРӢ (Phase 8).
//
// Ранг, оҳанг, радиус ва объектҳои style аз ЯК манбаъ — `@buildhub/ui` —
// мехонанд; ин файл танҳо номҳои худи модулро нигоҳ медорад
// (`workforceColors`, `WORKFORCE_TONES`, …), то воридкунандагон бетағйир монанд.
//
// Префикси синфҳо `bhwf-` (BuildHub WorkForce): пештар `bhw-` буд ва бо
// варақаи анбор (`bhw-` = warehouse) дар як саҳифа бархӯрд мекард.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  bhColors,
  bhToneFromMap,
  badgeStyle as bhBadgeStyle,
  checkboxStyle as bhCheckboxStyle,
  panelStyle as bhPanelStyle,
  srOnly as bhSrOnly,
  moduleCss,
  useBhUiStyles,
  useInjectedStyles,
  type BhTone,
} from "@buildhub/ui";

// --- рангҳои асосӣ (ҳамон палитраи `@buildhub/ui`) ---------------------------
export const workforceColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type WorkforceTone = BhTone;

export type WorkforceToneStyle = (typeof BH_TONES)[BhTone];

export const WORKFORCE_TONES = BH_TONES;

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
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

/** Плейти ҳолат — росткунҷаи радиуси 4, на pill. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

export const WORKFORCE_STYLE_ELEMENT_ID = "workforce-shared-styles";

/**
 * CSS-и муштарак: қоидаҳои умумӣ (ҷадвал→корт дар ≤720px, скелет, фокус,
 * диалог, шабакаҳо, табҳо) аз `moduleCss` меоянд; ин ҷо танҳо қоидаҳои хоси
 * модул — бо токенҳо.
 *
 * Ҷадвал дар экрани танг ба корт табдил меёбад — ҳозирӣ дар ОБЪЕКТ аз телефон
 * қайд мешавад, бинобар ин мобилӣ талаботи аввалиндараҷаи Phase 8 аст.
 */
export const WORKFORCE_SHARED_CSS = `${moduleCss("bhwf")}
/* Аватари ҳарфҳои аввал — доираи фурӯрафта, ҳеҷ тасвир. */
.bhwf-avatar { display: inline-grid; place-items: center; width: 40px; height: 40px; border-radius: 999px; background: ${bhColors.surfaceSunken}; color: ${bhColors.textStrong}; font-size: 13px; font-weight: 700; letter-spacing: 0.02em; flex: 0 0 auto; text-transform: uppercase; }
.bhwf-avatar[data-size="sm"] { width: 28px; height: 28px; font-size: 11px; }
.bhwf-avatar[data-size="lg"] { width: 56px; height: 56px; font-size: 18px; }
/* Рӯйхати таърифҳо (label/қимат) — ду сутун дар миз, як сутун дар телефон. */
.bhwf-definitions { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px 20px; margin: 0; }
@media (max-width: 600px) { .bhwf-definitions { grid-template-columns: 1fr; } }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useWorkforceSharedStyles(): void {
  useBhUiStyles();
  useInjectedStyles(WORKFORCE_STYLE_ELEMENT_ID, WORKFORCE_SHARED_CSS);
}
