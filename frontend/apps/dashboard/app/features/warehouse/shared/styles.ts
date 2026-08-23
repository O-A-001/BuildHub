"use client";

// Токенҳои услуб ва CSS-и муштараки модули АНБОР.
//
// Ранг, оҳанг, радиус ва объектҳои style аз `@buildhub/ui` МЕОЯНД — ин файл
// танҳо номҳои худи модулро нигоҳ медорад (`warehouseColors`,
// `WAREHOUSE_TONES`, …), то саҳифаҳои воридкунанда бетағйир монанд, ва
// харитаҳои «код → оҳанг»-ро, ки танҳо ба ҳамин домен тааллуқ доранд.
// Префикси синфҳо `bhw-` (BuildHub Warehouse) мемонад.
//
// ҚОИДАИ §28: ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар нишона матн дорад.
// Коди НОШИНОСи backend ба оҳанги `neutral` меафтад ва саҳифаро намешиканад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  bhColors,
  bhFont,
  bhMotion,
  bhRadius,
  bhToneFromMap,
  moduleCss,
  useBhUiStyles,
  useInjectedStyles,
  badgeStyle as bhBadgeStyle,
  checkboxStyle as bhCheckboxStyle,
  panelStyle as bhPanelStyle,
  srOnly as bhSrOnly,
  type BhTone,
} from "@buildhub/ui";

// --- рангҳои асосӣ (ҳамон палитраи `@buildhub/ui`) ---------------------------
export const warehouseColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type WarehouseTone = BhTone;

export type WarehouseToneStyle = (typeof BH_TONES)[BhTone];

export const WAREHOUSE_TONES = BH_TONES;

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
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор мешавад. */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

/** Плейти ҳолат — росткунҷа бо радиуси 4, на pill. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

export const WAREHOUSE_STYLE_ELEMENT_ID = "warehouse-shared-styles";

/**
 * CSS-и муштарак: қоидаҳои умумӣ (ҷадвал → корт, скелет, диалог, grid) аз
 * `moduleCss("bhw")` меоянд; ин ҷо танҳо қоидаҳои хоси анбор — рақам аввал,
 * плейтҳои навъи ҳаракат ва нишондиҳандаи сатҳи захира (хати борик дар
 * трекки фурӯрафта).
 */
export const WAREHOUSE_SHARED_CSS = `${moduleCss("bhw")}
/* --- танҳо қоидаҳои хоси модул — бо токенҳо ---------------------------- */
.bhw-table td > span:last-child { min-width: 0; overflow-wrap: anywhere; }
.bhw-qty { font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1; white-space: nowrap; }
.bhw-qty[data-sign="negative"] { color: ${bhColors.danger}; font-weight: 600; }
.bhw-qty[data-sign="positive"] { color: ${bhColors.positive}; font-weight: 600; }
.bhw-level { display: block; height: 4px; border-radius: 2px; background: ${bhColors.surfaceSunken}; overflow: hidden; margin-top: 4px; min-width: 64px; }
.bhw-level > span { display: block; height: 100%; border-radius: 2px; background: ${bhColors.accent}; transition: width ${bhMotion.base} ${bhMotion.ease}; }
.bhw-level[data-tone="danger"] > span { background: ${BH_TONES.danger.dot}; }
.bhw-level[data-tone="warning"] > span { background: ${BH_TONES.warning.dot}; }
.bhw-level[data-tone="success"] > span { background: ${BH_TONES.success.dot}; }
.bhw-kpi { display: grid; gap: 6px; padding: 16px 18px; min-width: 0; border: 1px solid ${bhColors.border}; border-left: 3px solid ${bhColors.accent}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; color: ${bhColors.text}; text-decoration: none; transition: border-color ${bhMotion.fast} ${bhMotion.ease}, background-color ${bhMotion.fast} ${bhMotion.ease}; }
.bhw-kpi:hover { background: ${bhColors.surfaceMuted}; border-color: ${bhColors.borderStrong}; border-left-color: ${bhColors.accent}; text-decoration: none; }
.bhw-kpi-label { font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: ${bhColors.textMuted}; overflow-wrap: anywhere; }
.bhw-kpi-value { font-size: ${bhFont.size.kpi}px; line-height: 1.1; font-weight: 700; letter-spacing: -0.02em; color: ${bhColors.text}; font-variant-numeric: tabular-nums; }
.bhw-detail-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px 20px; }
.bhw-detail-label { display: block; font-size: 11px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: ${bhColors.textMuted}; }
.bhw-detail-value { display: block; font-size: 14px; color: ${bhColors.text}; overflow-wrap: anywhere; }
.bhw-empty-mark { width: 44px; height: 44px; border-radius: ${bhRadius.lg}px; display: grid; place-items: center; background: ${bhColors.surfaceSunken}; color: ${bhColors.textMuted}; }
.bhw-filters { border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; padding: 8px 12px; }
.bhw-filters > summary { display: flex; align-items: center; gap: 8px; min-height: 28px; cursor: pointer; font-weight: 600; color: ${bhColors.textStrong}; }
.bhw-filters > summary > svg { color: ${bhColors.textMuted}; flex: 0 0 auto; }
.bhw-filters[open] > summary { border-bottom: 1px solid ${bhColors.border}; padding-bottom: 8px; }
.bhw-steps { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; counter-reset: bhw-step; }
.bhw-step { display: inline-flex; align-items: center; gap: 8px; padding: 6px 10px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.md}px; background: ${bhColors.surface}; font-size: 13px; color: ${bhColors.textMuted}; }
.bhw-step[aria-current="step"] { border-color: ${bhColors.accent}; color: ${bhColors.text}; font-weight: 600; box-shadow: inset 0 -2px 0 0 ${bhColors.accent}; }
.bhw-step[data-done="true"] { color: ${bhColors.textStrong}; background: ${bhColors.surfaceMuted}; }
@media (max-width: 720px) { .bhw-detail-grid { grid-template-columns: 1fr; } .bhw-level { min-width: 48px; } }
@media (prefers-reduced-motion: reduce) { .bhw-level > span, .bhw-kpi { transition: none; } }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useWarehouseSharedStyles(): void {
  // Тугмаҳои `bh-btn` ва панелҳо аз `@buildhub/ui` меоянд — CSS-и онҳо низ
  // бояд дар саҳифа бошад, ҳатто агар shell-и layout онро ворид накарда бошад.
  useBhUiStyles();
  useInjectedStyles(WAREHOUSE_STYLE_ELEMENT_ID, WAREHOUSE_SHARED_CSS);
}
