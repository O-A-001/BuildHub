"use client";

// Токенҳои услуб ва CSS-и муштараки модули АНБОР (Phase 6).
//
// *** ЧАРО ҚАБАТИ ҶУДО, НА ВОРИДОТ АЗ `features/construction/shared` ***
// Ҳамон сабабе, ки сохтмон аз CRM вобаста нест: қабати сохтмон матни худро аз
// калидҳои `construction.*` мегирад ва ба он домен тааллуқ дорад. Вобастагӣ
// маънои онро дошт, ки ҳар тағйири агенти Phase 5 саҳифаҳои анборро мешиканад.
// Ин ҷо ҳамон НАМУНА такрор мешавад, вале сарҳад тоза аст ва префикси синфҳо
// `bhw-` (BuildHub Warehouse) аст.
//
// ҚОИДАИ §28: ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар нишона матн дорад.
// Коди НОШИНОСи backend ба оҳанги `neutral` меафтад ва саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const warehouseColors = {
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
export type WarehouseTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface WarehouseToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const WAREHOUSE_TONES: Readonly<Record<WarehouseTone, WarehouseToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#ede9fe", color: "#5b21b6", border: "#ddd6fe", dot: "#7c3aed" },
  muted: { background: "#f8fafc", color: "#64748b", border: "#e5e7eb", dot: "#94a3b8" },
};

/**
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати модули анбор.
 *
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/warehouse/models_*.py`).
 * Ин рӯйхат enum НЕСТ: он танҳо мегӯяд, ки фалон код бо кадом ранг хондатар
 * мешавад. Кодҳои якхелаи доменҳои гуногун (масалан `draft`) як оҳанг доранд.
 */
export const WAREHOUSE_STATUS_TONES: Readonly<Record<string, WarehouseTone>> = {
  // ҳуҷҷатҳо (movement/receipt/issue/count/waste/return)
  draft: "muted",
  posted: "success",
  reversed: "warning",
  cancelled: "muted",
  in_progress: "warning",
  submitted: "info",
  approved: "success",
  requested: "info",
  issued: "info",
  partially_returned: "warning",
  closed: "muted",
  received: "info",
  inspection_pending: "warning",
  accepted: "success",
  partially_accepted: "warning",
  rejected: "danger",
  dispatched: "info",

  // банд (`StockReservation.Status`) ва воҳидҳо/анборҳо
  active: "info",
  inactive: "muted",
  released: "muted",
  consumed: "success",
  expired: "danger",

  // санҷиши қабул (`ReceivingInspection.Status`)
  pending: "warning",
  passed: "success",
  failed: "danger",
  partial: "warning",

  // феҳрист (`Material.Status`)
  archived: "muted",
};

/** Оҳанги навъи ҳаракат (`StockMovement.MovementType`). */
export const WAREHOUSE_MOVEMENT_TONES: Readonly<Record<string, WarehouseTone>> = {
  receipt: "success",
  issue: "warning",
  transfer_out: "info",
  transfer_in: "info",
  return_to_warehouse: "neutral",
  return_to_supplier: "neutral",
  adjustment_in: "accent",
  adjustment_out: "accent",
  reservation: "muted",
  reservation_release: "muted",
  consumption: "warning",
  reversal: "danger",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, WarehouseTone>>,
  code: string | null | undefined,
  fallback: WarehouseTone = "neutral"
): WarehouseTone {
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

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор мешавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: warehouseColors.accent,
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
  border: `1px solid ${warehouseColors.border}`,
  borderRadius: 12,
  background: warehouseColors.surface,
  padding: 20,
};

export const WAREHOUSE_STYLE_ELEMENT_ID = "warehouse-shared-styles";

/**
 * CSS-и муштарак — танҳо он чи бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`.
 */
export const WAREHOUSE_SHARED_CSS = `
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
.bhw-grid-3 { display: grid; gap: 12px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (max-width: 900px) { .bhw-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .bhw-grid-3 { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .bhw-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhw-table, .bhw-table tbody, .bhw-table tr, .bhw-table td { display: block; width: 100%; }
  .bhw-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhw-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhw-table tr td:last-child { border-bottom: 0; }
  .bhw-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
  .bhw-table td[data-hide-mobile="1"] { display: none; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useWarehouseSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(WAREHOUSE_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = WAREHOUSE_STYLE_ELEMENT_ID;
    element.textContent = WAREHOUSE_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
