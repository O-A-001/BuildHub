"use client";

// Токенҳои услуб ва CSS-и муштараки модули ТАЪМИНОТ.
//
// Ранг, оҳанг, радиус ва объектҳои style аз `@buildhub/ui` МЕОЯНД — ин файл
// танҳо номҳои худи модулро нигоҳ медорад (`procurementColors`,
// `PROCUREMENT_TONES`, …), то 27 саҳифаи воридкунанда бетағйир монанд, ва
// харитаи «коди ҳолат → оҳанг»-ро, ки танҳо ба ҳамин домен тааллуқ дорад.
// Префикси синфҳо `bhp-` (BuildHub Procurement) мемонад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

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
export const procurementColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type ProcurementTone = BhTone;

export type ProcurementToneStyle = (typeof BH_TONES)[BhTone];

export const PROCUREMENT_TONES = BH_TONES;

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
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

/** Плейти ҳолат — росткунҷа бо радиуси 4, на pill. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

export const PROCUREMENT_STYLE_ELEMENT_ID = "procurement-shared-styles";

/**
 * CSS-и муштарак: қоидаҳои умумӣ (ҷадвал → корт, скелет, диалог, grid) аз
 * `moduleCss("bhp")` меоянд; ин ҷо танҳо қоидаҳои хоси таъминот — дафтари
 * ҳисоби фишурда (ledger): рақамҳо рост, сутунҳои борик, сарлавҳаи часпак.
 */
export const PROCUREMENT_SHARED_CSS = `${moduleCss("bhp")}
/* --- танҳо қоидаҳои хоси модул — бо токенҳо ---------------------------- */
.bhp-table td > span:last-child { min-width: 0; overflow-wrap: anywhere; }
.bhp-detail-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px 20px; }
.bhp-detail-label { display: block; font-size: 11px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: ${bhColors.textMuted}; }
.bhp-detail-value { display: block; font-size: 14px; color: ${bhColors.text}; overflow-wrap: anywhere; }
.bhp-tile { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; color: ${bhColors.text}; font-weight: 600; font-size: ${bhFont.size.cardTitle}px; text-decoration: none; min-height: 64px; transition: border-color ${bhMotion.fast} ${bhMotion.ease}, background-color ${bhMotion.fast} ${bhMotion.ease}; }
.bhp-tile:hover { border-color: ${bhColors.borderStrong}; background: ${bhColors.surfaceMuted}; text-decoration: none; }
.bhp-tile > svg:last-child { margin-left: auto; color: ${bhColors.textSubtle}; flex: 0 0 auto; }
.bhp-tile-mark { width: 36px; height: 36px; border-radius: ${bhRadius.md}px; display: grid; place-items: center; background: ${bhColors.surfaceSunken}; color: ${bhColors.textStrong}; flex: 0 0 auto; }
.bhp-empty-mark { width: 44px; height: 44px; border-radius: ${bhRadius.lg}px; display: grid; place-items: center; background: ${bhColors.surfaceSunken}; color: ${bhColors.textMuted}; }
.bhp-filters { border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; padding: 8px 12px; }
.bhp-filters > summary { display: flex; align-items: center; gap: 8px; min-height: 28px; cursor: pointer; font-weight: 600; color: ${bhColors.textStrong}; }
.bhp-filters > summary > svg { color: ${bhColors.textMuted}; flex: 0 0 auto; }
.bhp-filters[open] > summary { border-bottom: 1px solid ${bhColors.border}; padding-bottom: 8px; }
.bhp-stages { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.bhp-stage { display: inline-flex; align-items: center; gap: 8px; padding: 6px 10px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.md}px; background: ${bhColors.surface}; font-size: 13px; color: ${bhColors.textMuted}; }
.bhp-stage[data-passed="true"] { background: ${bhColors.surfaceMuted}; color: ${bhColors.textStrong}; }
.bhp-stage[aria-current="step"] { border-color: ${bhColors.accent}; color: ${bhColors.text}; font-weight: 600; box-shadow: inset 0 -2px 0 0 ${bhColors.accent}; }
.bhp-stage-dot { width: 8px; height: 8px; border-radius: 999px; background: ${bhColors.borderStrong}; flex: 0 0 auto; }
.bhp-stage[data-passed="true"] .bhp-stage-dot { background: ${bhColors.accent}; }
@media (max-width: 720px) { .bhp-detail-grid { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .bhp-tile { transition: none; } }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useProcurementSharedStyles(): void {
  // Тугмаҳои `bh-btn` ва панелҳо аз `@buildhub/ui` меоянд — CSS-и онҳо низ
  // бояд дар саҳифа бошад, ҳатто агар shell-и layout онро ҳанӯз ворид накарда
  // бошад (масалан, дар тест).
  useBhUiStyles();
  useInjectedStyles(PROCUREMENT_STYLE_ELEMENT_ID, PROCUREMENT_SHARED_CSS);
}
