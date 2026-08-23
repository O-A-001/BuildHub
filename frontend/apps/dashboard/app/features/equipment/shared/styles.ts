"use client";

// Токенҳои услуб ва CSS-и муштараки модули ТАҶҲИЗОТ.
//
// Ранг, оҳанг, радиус ва объектҳои style аз `@buildhub/ui` МЕОЯНД — ин файл
// танҳо номҳои худи модулро нигоҳ медорад (`equipmentColors`,
// `EQUIPMENT_TONES`, …), то саҳифаҳои воридкунанда бетағйир монанд, ва
// харитаҳои «код → оҳанг»-ро, ки танҳо ба ҳамин домен тааллуқ доранд.
// Префикси синфҳо `bhe-` (BuildHub Equipment) аз `bhc-`/`crm-` ҷудо аст.
//
// ҚОИДАИ АСОСӢ (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар нишона матни
// худро дорад ва коди НОШИНОС ба оҳанги `neutral` меафтад.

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
export const equipmentColors = { ...bhColors } as const;

// --- оҳангҳои нишона (badge) -------------------------------------------------
export type EquipmentTone = BhTone;

export type EquipmentToneStyle = (typeof BH_TONES)[BhTone];

export const EQUIPMENT_TONES = BH_TONES;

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
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

/** Плейти ҳолат — росткунҷа бо радиуси 4, на pill. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

export const EQUIPMENT_STYLE_ELEMENT_ID = "equipment-shared-styles";

/**
 * CSS-и муштарак: қоидаҳои умумӣ (ҷадвал → корт, скелет, диалог, `.bhe-grid`)
 * аз `moduleCss("bhe")` меоянд; ин ҷо танҳо қоидаҳои хоси таҷҳизот — корти
 * парк бо плейти ҳолат ва сатри таъинот, нишондиҳандаҳои хизматрасонӣ.
 */
export const EQUIPMENT_SHARED_CSS = `${moduleCss("bhe")}
/* --- танҳо қоидаҳои хоси модул — бо токенҳо ---------------------------- */
.bhe-table td > span:last-child { min-width: 0; overflow-wrap: anywhere; }
.bhe-card { display: grid; gap: 10px; padding: 16px; min-width: 0; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; box-shadow: inset 3px 0 0 0 var(--bhe-card-stripe, ${bhColors.borderStrong}); transition: border-color ${bhMotion.fast} ${bhMotion.ease}; }
.bhe-card:hover { border-color: ${bhColors.borderStrong}; }
.bhe-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; min-width: 0; }
.bhe-card-title { margin: 0; font-size: ${bhFont.size.cardTitle}px; font-weight: 600; line-height: 1.35; color: ${bhColors.text}; overflow-wrap: anywhere; min-width: 0; }
.bhe-card-title a { color: inherit; text-decoration: none; }
.bhe-card-title a:hover { text-decoration: underline; }
.bhe-card-code { font-family: ${bhFont.mono}; font-size: 12px; color: ${bhColors.textMuted}; }
.bhe-card-line { display: flex; align-items: center; gap: 8px; font-size: 13px; color: ${bhColors.textMuted}; min-width: 0; }
.bhe-card-line > svg { flex: 0 0 auto; color: ${bhColors.textSubtle}; }
.bhe-card-line > span { min-width: 0; overflow-wrap: anywhere; }
.bhe-card-line strong { color: ${bhColors.textStrong}; font-weight: 600; }
.bhe-kpi { display: grid; gap: 6px; padding: 16px 18px; min-width: 0; border: 1px solid ${bhColors.border}; border-left: 3px solid var(--bhe-kpi-stripe, ${bhColors.accent}); border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; color: ${bhColors.text}; text-decoration: none; }
.bhe-kpi-label { font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: ${bhColors.textMuted}; overflow-wrap: anywhere; }
.bhe-kpi-value { font-size: ${bhFont.size.kpi}px; line-height: 1.1; font-weight: 700; letter-spacing: -0.02em; color: ${bhColors.text}; font-variant-numeric: tabular-nums; }
.bhe-detail-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px 20px; }
.bhe-detail-label { display: block; font-size: 11px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: ${bhColors.textMuted}; }
.bhe-detail-value { display: block; font-size: 14px; color: ${bhColors.text}; overflow-wrap: anywhere; }
.bhe-tile { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; color: ${bhColors.text}; font-weight: 600; font-size: ${bhFont.size.cardTitle}px; text-decoration: none; min-height: 64px; transition: border-color ${bhMotion.fast} ${bhMotion.ease}, background-color ${bhMotion.fast} ${bhMotion.ease}; }
.bhe-tile:hover { border-color: ${bhColors.borderStrong}; background: ${bhColors.surfaceMuted}; text-decoration: none; }
.bhe-tile > svg:last-child { margin-left: auto; color: ${bhColors.textSubtle}; flex: 0 0 auto; }
.bhe-tile-mark { width: 36px; height: 36px; border-radius: ${bhRadius.md}px; display: grid; place-items: center; background: ${bhColors.surfaceSunken}; color: ${bhColors.textStrong}; flex: 0 0 auto; }
.bhe-empty-mark { width: 44px; height: 44px; border-radius: ${bhRadius.lg}px; display: grid; place-items: center; background: ${bhColors.surfaceSunken}; color: ${bhColors.textMuted}; }
.bhe-filters { border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; padding: 8px 12px; }
.bhe-filters > summary { display: flex; align-items: center; gap: 8px; min-height: 28px; cursor: pointer; font-weight: 600; color: ${bhColors.textStrong}; }
.bhe-filters > summary > svg { color: ${bhColors.textMuted}; flex: 0 0 auto; }
.bhe-filters[open] > summary { border-bottom: 1px solid ${bhColors.border}; padding-bottom: 8px; }
.bhe-meter { display: block; height: 4px; border-radius: 2px; background: ${bhColors.surfaceSunken}; overflow: hidden; }
.bhe-meter > span { display: block; height: 100%; border-radius: 2px; background: ${bhColors.accent}; }
.bhe-meter[data-tone="danger"] > span { background: ${BH_TONES.danger.dot}; }
.bhe-meter[data-tone="warning"] > span { background: ${BH_TONES.warning.dot}; }
.bhe-meter[data-tone="success"] > span { background: ${BH_TONES.success.dot}; }
@media (max-width: 720px) { .bhe-detail-grid { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .bhe-card, .bhe-tile { transition: none; } }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useEquipmentSharedStyles(): void {
  // Тугмаҳои `bh-btn` ва панелҳо аз `@buildhub/ui` меоянд — CSS-и онҳо низ
  // бояд дар саҳифа бошад, ҳатто агар shell-и layout онро ворид накарда бошад.
  useBhUiStyles();
  useInjectedStyles(EQUIPMENT_STYLE_ELEMENT_ID, EQUIPMENT_SHARED_CSS);
}
