"use client";

// Токенҳои услуб ва CSS-и муштараки бахши OPERATIONS-и қувваи корӣ (Phase 8).
//
// *** ҚАБАТИ МУВАҚҚАТИИ МАҲАЛЛӢ ***
// Мувофиқи вазифа қабати муштарак (`features/workforce/shared/`) аз они
// гурӯҳи A аст; то омадани он нусхаи маҳаллӣ ин ҷо нигоҳ дошта мешавад —
// ҳамон нақшаи `features/finance/shared/styles.ts`, вале бо префикси `bhwo-`,
// то бо варақаи оянда бархӯрд накунад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад.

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
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати workforce.
 *
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/workforce/models_*.py`),
 * ҳамон рӯйхате, ки `packages/types/src/workforce/*` эълон мекунад.
 */
export const WORKFORCE_STATUS_TONES: Readonly<Record<string, WorkforceTone>> = {
  // Занҷири умумии тасдиқ (timesheet/overtime/leave).
  draft: "muted",
  submitted: "info",
  approved: "success",
  rejected: "danger",
  reopened: "warning",
  locked: "danger",
  cancelled: "muted",

  // Таъинот.
  planned: "info",
  active: "success",
  paused: "warning",
  completed: "success",

  // Баст.
  scheduled: "info",
  in_progress: "accent",

  // Ҳозирӣ.
  present: "success",
  late: "warning",
  absent: "danger",
  partial: "warning",
  on_leave: "info",
  sick: "warning",
  excused: "muted",
  missing_checkout: "danger",

  // Дастрасӣ (availability).
  available: "success",
  assigned: "info",
  unavailable: "warning",
  certification_block: "danger",
  suspended: "danger",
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

/**
 * Нишони ҳолат.
 *
 * *** ЧАРО `minWidth: 0` ва `maxWidth: "100%"` ИН ҶО ҲАСТАНД ***
 * Бе онҳо нишон дар зарфи танг ҲЕҶ ГОҲ намефишурд: `white-space: nowrap` ба
 * он паҳнои `min-content` медод ва ҳамчун grid/flex-item бо `min-width: auto`
 * он паҳноӣ ҳатмӣ мешуд. Дар тақвими ҳозирӣ (`.bhwo-calendar`, роҳчаи ~48px)
 * матни «Бе check-out» (~73px) аз ячейка мебаромад ва тамоми ҳуҷҷатро дар
 * viewport-и 390px то 409px мекашид — лағжиши уфуқии воқеӣ.
 *
 * Матн ҳамон як сатр мемонад (`nowrap` нигоҳ дошта шуд), вале ҳоло бо
 * эллипсис бурида мешавад (ниг. `WorkforceStatusBadge`) — маҳз ҳамин ҷои
 * ДУРУСТИ ҳал аст, на `overflow: hidden` дар сатҳи саҳифа, ки лағжишро танҳо
 * пинҳон мекард.
 */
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
  minWidth: 0,
  maxWidth: "100%",
  overflow: "hidden",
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

/** Рақамҳои ҳамбар (tabular) — сутунҳои дақиқа дар ҷадвал рост меоянд. */
export const numericStyle: CSSProperties = {
  fontVariantNumeric: "tabular-nums",
  fontFeatureSettings: '"tnum" 1',
  whiteSpace: "nowrap",
};

export const WORKFORCE_OPS_STYLE_ELEMENT_ID = "workforce-operations-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`. Префикси `bhwo-` (BuildHub
 * Workforce Operations). Ҷадвал дар экрани танг ба корт табдил меёбад —
 * ҳозирӣ маҳз аз телефон сабт мешавад.
 */
export const WORKFORCE_OPS_CSS = `
.bhwo-table-wrap { overflow-x: auto; }
.bhwo-table { width: 100%; border-collapse: collapse; }
.bhwo-table th, .bhwo-table td { vertical-align: top; }
.bhwo-table th { white-space: nowrap; text-align: left; }
.bhwo-cell-label { display: none; }
.bhwo-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhwo-pulse 1.4s ease-in-out infinite; }
@keyframes bhwo-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhwo-skeleton { animation: none; } }
.bhwo-focusable:focus-visible, .bhwo-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhwo-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhwo-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; width: 100%; }
.bhwo-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
.bhwo-calendar { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.bhwo-big-action { min-height: 56px; font-size: 16px; font-weight: 700; border-radius: 12px; }
@media (max-width: 900px) { .bhwo-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .bhwo-grid-3 { grid-template-columns: 1fr; } }
@media (max-width: 720px) {
  .bhwo-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhwo-table, .bhwo-table tbody, .bhwo-table tr, .bhwo-table td { display: block; width: 100%; }
  .bhwo-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhwo-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhwo-table tr td:last-child { border-bottom: 0; }
  .bhwo-table td[data-hide-mobile="1"] { display: none; }
  .bhwo-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useWorkforceOpsStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(WORKFORCE_OPS_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = WORKFORCE_OPS_STYLE_ELEMENT_ID;
    element.textContent = WORKFORCE_OPS_CSS;
    document.head.appendChild(element);
  }, []);
}
