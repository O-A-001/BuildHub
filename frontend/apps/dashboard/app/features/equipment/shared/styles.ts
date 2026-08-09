"use client";

// Токенҳои услуб ва CSS-и муштараки модули таҷҳизот (Phase 6.8).
//
// *** ЧАРО ҚАБАТИ ҶУДО, НА ВОРИДОТ АЗ `features/construction/shared` ***
// Ҳамон қароре, ки сохтмон нисбат ба CRM қабул кард: қабати сохтмон матни
// худро аз калидҳои `construction.*` мегирад ва ба он домен тааллуқ дорад.
// Вобастагӣ маънои онро дошт, ки ҳар тағйири агенти сохтмон саҳифаҳои
// таҷҳизотро мешиканад. Ин ҷо ҳамон НАМУНА такрор мешавад, вале сарҳад тоза
// аст ва луғат `equipment.*` мебошад.
//
// ҚОИДАИ АСОСӢ (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар нишона матни
// худро дорад ва коди НОШИНОС ба оҳанги `neutral` меафтад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const equipmentColors = {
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

// --- оҳангҳои нишона (badge) -------------------------------------------------
export type EquipmentTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface EquipmentToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const EQUIPMENT_TONES: Readonly<Record<EquipmentTone, EquipmentToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  accent: { background: "#ede9fe", color: "#5b21b6", border: "#ddd6fe", dot: "#7c3aed" },
  muted: { background: "#f8fafc", color: "#64748b", border: "#e5e7eb", dot: "#94a3b8" },
};

/**
 * Оҳанги пешфарз барои кодҳои ҲОЛАТИ модул.
 *
 * Манбаъ — `TextChoices`-и `apps/equipment/models_equipment.py`. Ин рӯйхат
 * enum НЕСТ: он танҳо мегӯяд, ки кадом код бо кадом ранг хондатар мешавад.
 * Кодҳои чор гурӯҳ (equipment/assignment/maintenance/downtime) бо ҳам бархӯрд
 * надоранд, бинобар ин як харита кофист.
 */
export const EQUIPMENT_STATUS_TONES: Readonly<Record<string, EquipmentTone>> = {
  // Equipment.Status
  available: "success",
  assigned: "info",
  in_use: "accent",
  maintenance: "warning",
  out_of_service: "danger",
  retired: "muted",

  // EquipmentAssignment.Status
  active: "info",
  returned: "success",
  overdue: "danger",

  // EquipmentMaintenanceRecord.Status
  planned: "muted",
  scheduled: "info",
  in_progress: "warning",
  completed: "success",
  cancelled: "muted",

  // EquipmentDowntime.Status
  open: "danger",
  resolved: "success",
};

/** Оҳанг барои шиддати корношоямӣ (`EquipmentDowntime.Severity`). */
export const EQUIPMENT_SEVERITY_TONES: Readonly<Record<string, EquipmentTone>> = {
  low: "muted",
  medium: "warning",
  high: "danger",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, EquipmentTone>>,
  code: string | null | undefined,
  fallback: EquipmentTone = "neutral"
): EquipmentTone {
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

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: equipmentColors.accent,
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
  border: `1px solid ${equipmentColors.border}`,
  borderRadius: 12,
  background: equipmentColors.surface,
  padding: 20,
};

export const EQUIPMENT_STYLE_ELEMENT_ID = "equipment-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст.
 * Префикси `bhe-` (BuildHub Equipment) аз `bhc-`/`crm-` ҷудо аст.
 */
export const EQUIPMENT_SHARED_CSS = `
.bhe-table-wrap { overflow-x: auto; }
.bhe-table { width: 100%; border-collapse: collapse; }
.bhe-table th, .bhe-table td { vertical-align: top; }
.bhe-table th { white-space: nowrap; text-align: left; }
.bhe-cell-label { display: none; }
.bhe-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhe-pulse 1.4s ease-in-out infinite; }
@keyframes bhe-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhe-skeleton { animation: none; } }
.bhe-focusable:focus-visible, .bhe-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhe-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhe-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
@media (max-width: 720px) {
  .bhe-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhe-table, .bhe-table tbody, .bhe-table tr, .bhe-table td { display: block; width: 100%; }
  .bhe-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhe-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhe-table tr td:last-child { border-bottom: 0; }
  .bhe-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
  .bhe-table td[data-hide-mobile="1"] { display: none; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useEquipmentSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(EQUIPMENT_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = EQUIPMENT_STYLE_ELEMENT_ID;
    element.textContent = EQUIPMENT_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
