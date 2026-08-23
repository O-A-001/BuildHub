"use client";

// Токенҳои услуб ва CSS-и муштараки модули МУШТАРИЁН (Phase 9, мизи кории
// КОРМАНД).
//
// Ранг, оҳанг, радиус ва объектҳои style аз ЯК манбаъ — `@buildhub/ui` —
// мехонанд; ин файл танҳо номҳои худи модулро нигоҳ медорад
// (`customersColors`, `CUSTOMERS_TONES`, …), то воридкунандагон бетағйир монанд.
//
// Префикси синфҳо `bhcu-` (BuildHub CUstomers): пештар `bhc-` буд ва бо
// варақаи сохтмон (`bhc-` = construction) дар як саҳифа бархӯрд мекард.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  bhColors,
  bhRadius,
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
export const customersColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type CustomersTone = BhTone;

export type CustomersToneStyle = (typeof BH_TONES)[BhTone];

export const CUSTOMERS_TONES = BH_TONES;

// --- харитаҳои оҳанг барои enum-ҳои домен ------------------------------------
//
// Ҳар гурӯҳи enum харитаи ҶУДО дорад: як код (`active`, `cancelled`) дар ду
// гурӯҳ маънои гуногун дорад ва як харитаи «умумӣ» рӯзе хато медод.

/** `PortalStatus` — дастрасии муштарӣ ба портал. */
export const PORTAL_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  invited: "info",
  active: "success",
  suspended: "warning",
  disabled: "danger",
  archived: "muted",
};

/** `PropertyLinkStatus` — алоқаи муштарӣ ↔ объект. */
export const PROPERTY_LINK_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  reserved: "info",
  contract_pending: "warning",
  contracted: "accent",
  active: "success",
  handover_pending: "warning",
  handed_over: "success",
  cancelled: "muted",
};

/** `ContractStatus`. */
export const CONTRACT_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  draft: "muted",
  prepared: "neutral",
  sent_to_customer: "info",
  awaiting_signature: "warning",
  signed: "accent",
  active: "success",
  completed: "success",
  cancelled: "danger",
  superseded: "muted",
};

/** `PlanStatus` — нақшаи қистҳо. */
export const PLAN_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  draft: "muted",
  active: "success",
  completed: "info",
  cancelled: "danger",
  restructured: "warning",
};

/** `ScheduleItemStatus` — сатри ҷадвал. */
export const SCHEDULE_ITEM_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  upcoming: "neutral",
  due: "info",
  partially_paid: "warning",
  paid: "success",
  overdue: "danger",
  cancelled: "muted",
};

/** `CustomerPaymentStatus`. */
export const PAYMENT_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  pending: "warning",
  confirmed: "success",
  rejected: "danger",
  reversed: "muted",
};

/** `ProofStatus` — далели пардохти муштарӣ. */
export const PROOF_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  submitted: "info",
  under_review: "warning",
  accepted: "success",
  rejected: "danger",
};

/** `DocumentVisibility` — намоёнии ҳуҷҷат ба муштарӣ. */
export const DOCUMENT_VISIBILITY_TONES: Readonly<Record<string, CustomersTone>> = {
  internal: "muted",
  customer_visible: "success",
  customer_required: "warning",
};

/** `RequestStatus`. */
export const REQUEST_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  open: "info",
  in_progress: "accent",
  waiting_customer: "warning",
  resolved: "success",
  closed: "muted",
  cancelled: "neutral",
};

/** `RequestPriority`. */
export const REQUEST_PRIORITY_TONES: Readonly<Record<string, CustomersTone>> = {
  low: "muted",
  normal: "neutral",
  high: "warning",
  urgent: "danger",
};

/** `HandoverStatus` — раванди супоридани квартира. */
export const HANDOVER_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  not_ready: "muted",
  preparing: "neutral",
  ready: "info",
  scheduled: "accent",
  inspection_in_progress: "info",
  issues_found: "warning",
  awaiting_resolution: "warning",
  ready_for_acceptance: "info",
  accepted: "success",
  completed: "success",
  cancelled: "danger",
};

/** `HandoverChecklistResult` — натиҷаи як сатри рӯйхати санҷиш. */
export const CHECKLIST_RESULT_TONES: Readonly<Record<string, CustomersTone>> = {
  pending: "neutral",
  ok: "success",
  issue: "danger",
  not_applicable: "muted",
};

/** `PublicationStatus` — нашри пешрафт. */
export const PUBLICATION_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  draft: "muted",
  published: "success",
  unpublished: "warning",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, CustomersTone>>,
  code: string | null | undefined,
  fallback: CustomersTone = "neutral"
): CustomersTone {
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

export const CUSTOMERS_STYLE_ELEMENT_ID = "customers-shared-styles";

/**
 * CSS-и муштарак: қоидаҳои умумӣ (ҷадвал→корт, скелет, фокус, диалог,
 * шабакаҳо, табҳо) аз `moduleCss` меоянд; ин ҷо танҳо қоидаҳои хоси модул —
 * зинанизоми ҳолати супоридан/кафолат ва рӯйхати санҷиш.
 */
export const CUSTOMERS_SHARED_CSS = `${moduleCss("bhcu")}
/* Зинанизоми уфуқии ҳолатҳо (супоридан, кафолат) — танҳо намоиш. */
.bhcu-stepper { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.bhcu-step { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 3px 10px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.sm}px; background: ${bhColors.surfaceMuted}; color: ${bhColors.textMuted}; font-size: 12px; font-weight: 600; white-space: nowrap; }
.bhcu-step[data-state="done"] { background: ${bhColors.surface}; color: ${bhColors.textStrong}; }
.bhcu-step[data-state="current"] { background: ${bhColors.accentSoft}; border-color: ${bhColors.accent}; color: ${bhColors.accentText}; }
.bhcu-step-index { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 999px; background: ${bhColors.surfaceSunken}; color: ${bhColors.textMuted}; font-size: 11px; font-variant-numeric: tabular-nums; }
.bhcu-step[data-state="done"] .bhcu-step-index { background: ${bhColors.positiveSoft}; color: ${bhColors.positive}; }
.bhcu-step[data-state="current"] .bhcu-step-index { background: ${bhColors.accent}; color: ${bhColors.accentForeground}; }
/* Рӯйхати монеаҳо/санҷишҳо — аломат + матн, ранг танҳо тақвият. */
.bhcu-checklist { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.bhcu-checklist li { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; min-width: 0; }
.bhcu-checklist li > svg { flex: 0 0 auto; margin-top: 1px; }
.bhcu-checklist li[data-tone="danger"] > svg { color: ${bhColors.danger}; }
.bhcu-checklist li[data-tone="warning"] > svg { color: ${bhColors.warning}; }
.bhcu-checklist li[data-tone="success"] > svg { color: ${bhColors.positive}; }
.bhcu-checklist li[data-tone="neutral"] > svg { color: ${bhColors.textSubtle}; }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useCustomersSharedStyles(): void {
  useBhUiStyles();
  useInjectedStyles(CUSTOMERS_STYLE_ELEMENT_ID, CUSTOMERS_SHARED_CSS);
}
