"use client";

// Токенҳои услуб ва CSS-и муштараки модули МУШТАРИЁН (Phase 9, мизи кории
// КОРМАНД).
//
// Ҳамон нақшаи `features/workforce/shared/styles.ts` (Phase 8), вале бо
// сарҳади тозаи домен: префикси синфҳои `bhc-` (BuildHub Customers), то
// варақаи workforce ва варақаи ин модул дар як саҳифа якдигарро напӯшонанд.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const customersColors = {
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
export type CustomersTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface CustomersToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const CUSTOMERS_TONES: Readonly<Record<CustomersTone, CustomersToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#ede9fe", color: "#5b21b6", border: "#ddd6fe", dot: "#7c3aed" },
  muted: { background: "#f8fafc", color: "#64748b", border: "#e5e7eb", dot: "#94a3b8" },
};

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
  border: `1px solid ${customersColors.border}`,
  borderRadius: 12,
  background: customersColors.surface,
  padding: 20,
};

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: customersColors.accent,
};

export const CUSTOMERS_STYLE_ELEMENT_ID = "customers-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`. Префикси `bhc-`.
 */
export const CUSTOMERS_SHARED_CSS = `
.bhc-table-wrap { overflow-x: auto; }
.bhc-table { width: 100%; border-collapse: collapse; }
.bhc-table th, .bhc-table td { vertical-align: top; }
.bhc-table th { white-space: nowrap; text-align: left; }
.bhc-cell-label { display: none; }
.bhc-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhc-pulse 1.4s ease-in-out infinite; }
@keyframes bhc-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhc-skeleton { animation: none; } }
.bhc-focusable:focus-visible, .bhc-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhc-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhc-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%; }
.bhc-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.bhc-tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid #e5e7eb; }
.bhc-tab { border: 0; background: none; padding: 8px 14px; font-size: 14px; cursor: pointer; border-bottom: 2px solid transparent; color: #64748b; }
.bhc-tab[aria-selected="true"] { color: #0f172a; font-weight: 600; border-bottom-color: #2563eb; }
@media (max-width: 900px) { .bhc-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .bhc-grid-3 { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .bhc-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhc-table, .bhc-table tbody, .bhc-table tr, .bhc-table td { display: block; width: 100%; }
  .bhc-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhc-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhc-table tr td:last-child { border-bottom: 0; }
  .bhc-table td[data-hide-mobile="1"] { display: none; }
  .bhc-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useCustomersSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(CUSTOMERS_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = CUSTOMERS_STYLE_ELEMENT_ID;
    element.textContent = CUSTOMERS_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
