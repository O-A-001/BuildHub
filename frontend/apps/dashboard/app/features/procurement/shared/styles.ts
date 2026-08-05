"use client";

// Токенҳои услуб ва CSS-и муштараки модули ТАЪМИНОТ (Phase 6).
//
// Ҳамон намунаи `features/construction/shared/styles.ts`, вале бо сарҳади
// тозаи домен: луғати `procurement.*` ва префикси синфҳои `bhp-`, то ду
// варақа дар як саҳифа якдигарро напӯшонанд.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const procurementColors = {
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  border: "#e5e7eb",
  borderStrong: "#cbd5e1",
  text: "#0f172a",
  textMuted: "#64748b",
  accent: "#2563eb",
  danger: "#b91c1c",
  overlay: "rgba(15,23,42,0.45)",
} as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type ProcurementTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface ProcurementToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const PROCUREMENT_TONES: Readonly<Record<ProcurementTone, ProcurementToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#ede9fe", color: "#5b21b6", border: "#ddd6fe", dot: "#7c3aed" },
  muted: { background: "#f8fafc", color: "#64748b", border: "#e5e7eb", dot: "#94a3b8" },
};

/**
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати таъминот.
 *
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/procurement/models_*.py`).
 * Ҳеҷ мантиқи доменӣ надорад: танҳо хонданӣ будани ранг.
 */
export const PROCUREMENT_STATUS_TONES: Readonly<Record<string, ProcurementTone>> = {
  // Supplier.Status / PR / RFQ / Quotation / PO — кодҳои муштарак якхелаанд.
  draft: "muted",
  pending_review: "info",
  approved: "success",
  suspended: "warning",
  blocked: "danger",
  archived: "muted",

  // PurchaseRequest.Status
  submitted: "info",
  in_review: "warning",
  partially_sourced: "warning",
  fully_sourced: "success",
  rejected: "danger",
  cancelled: "muted",
  closed: "muted",

  // RFQ.Status
  issued: "info",
  responses_pending: "warning",
  responses_received: "info",
  evaluating: "accent",
  awarded: "success",

  // SupplierQuotation.Status
  selected: "success",
  expired: "muted",

  // PurchaseOrder.Status
  partially_delivered: "warning",
  delivered: "success",

  // MaterialRequirement.Status / SupplierContract.Status
  open: "info",
  in_request: "warning",
  sourced: "success",
  active: "success",
  terminated: "danger",

  // Supplier.RiskStatus
  normal: "muted",
  watch: "warning",
  high: "danger",
};

/** Оҳанги афзалият (`RequirementPriority`). */
export const PROCUREMENT_PRIORITY_TONES: Readonly<Record<string, ProcurementTone>> = {
  low: "muted",
  normal: "info",
  high: "warning",
  urgent: "danger",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, ProcurementTone>>,
  code: string | null | undefined,
  fallback: ProcurementTone = "neutral"
): ProcurementTone {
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
  border: `1px solid ${procurementColors.border}`,
  borderRadius: 12,
  background: procurementColors.surface,
  padding: 20,
};

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: procurementColors.accent,
};

export const PROCUREMENT_STYLE_ELEMENT_ID = "procurement-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`. Префикси `bhp-` (BuildHub
 * Procurement).
 */
export const PROCUREMENT_SHARED_CSS = `
.bhp-table-wrap { overflow-x: auto; }
.bhp-table { width: 100%; border-collapse: collapse; }
.bhp-table th, .bhp-table td { vertical-align: top; }
.bhp-table th { white-space: nowrap; text-align: left; }
.bhp-cell-label { display: none; }
.bhp-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhp-pulse 1.4s ease-in-out infinite; }
@keyframes bhp-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhp-skeleton { animation: none; } }
.bhp-focusable:focus-visible, .bhp-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhp-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhp-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%; }
@media (max-width: 900px) { .bhp-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .bhp-grid-3 { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .bhp-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhp-table, .bhp-table tbody, .bhp-table tr, .bhp-table td { display: block; width: 100%; }
  .bhp-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhp-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhp-table tr td:last-child { border-bottom: 0; }
  .bhp-table td[data-hide-mobile="1"] { display: none; }
  .bhp-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useProcurementSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(PROCUREMENT_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = PROCUREMENT_STYLE_ELEMENT_ID;
    element.textContent = PROCUREMENT_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
