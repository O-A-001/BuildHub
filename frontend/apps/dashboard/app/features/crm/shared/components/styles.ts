"use client";

// Токенҳои услуб ва CSS-и муштараки компонентҳои презентатсионии CRM.
//
// Ранг, оҳанг, радиус ва объектҳои style аз `@buildhub/ui` МЕОЯНД — ин файл
// танҳо номҳои худи модулро нигоҳ медорад (`crmColors`, `BADGE_TONES`,
// `badgeStyle`, …), то садҳо файли воридкунанда бетағйир монанд, ва
// харитаҳои «коди ҳолат → оҳанг»-ро, ки танҳо ба ҳамин домен тааллуқ доранд.
// Префикси синфҳо `crm-` мемонад.
//
// ҚОИДА (§28): ҳеҷ ранг аз коди backend ҳисоб намешавад. Ранг ҳамеша аз
// харитаи токен меояд ва харитаи «код -> оҳанг» танҳо ПЕШФАРЗ аст — ҳар
// компонент метавонад `tone`-и ошкоро гирад. Коди ношинос -> `"neutral"`,
// яъне ҳолати нави backend ҳеҷ гоҳ саҳифаро намешиканад.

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
  type BhToneStyle,
} from "@buildhub/ui";

// --- рангҳои асосӣ (ҳамон палитраи `@buildhub/ui`) ---------------------------
export const crmColors = { ...bhColors } as const;

// --- оҳангҳои нишона (badge) -------------------------------------------------
/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type BadgeTone = BhTone;

export type BadgeToneStyle = BhToneStyle;

export const BADGE_TONES: Readonly<Record<BadgeTone, BadgeToneStyle>> = BH_TONES;

/**
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати backend.
 *
 * Ин рӯйхати enum НЕСТ ва ҳеҷ мантиқи доменӣ надорад: он танҳо мегӯяд, ки
 * фалон код бо кадом ранг хонотар аст. Агар домен ранги дигар хоҳад,
 * `tone`-и ошкороро ба `CrmStatusBadge` медиҳад.
 */
export const STATUS_TONES: Readonly<Record<string, BadgeTone>> = {
  // lead
  new: "info",
  assigned: "info",
  contacted: "info",
  qualified: "success",
  unqualified: "muted",
  converted: "success",
  // deal
  open: "info",
  won: "success",
  lost: "danger",
  // фаъолият ва намоиш
  planned: "info",
  in_progress: "warning",
  completed: "success",
  missed: "danger",
  scheduled: "info",
  rescheduled: "warning",
  no_show: "danger",
  // банди объект
  draft: "muted",
  pending: "warning",
  active: "info",
  confirmed: "success",
  expired: "danger",
  released: "muted",
  converted_to_contract: "success",
  // таваҷҷуҳ ба объект
  viewed: "muted",
  interested: "info",
  shortlisted: "accent",
  preferred: "success",
  rejected: "danger",
  // умумӣ
  cancelled: "muted",
  archived: "muted",
  inactive: "muted",
};

/** Оҳанги ПЕШФАРЗ барои афзалият/ҳарорати lead. */
export const PRIORITY_TONES: Readonly<Record<string, BadgeTone>> = {
  low: "muted",
  cold: "muted",
  normal: "info",
  medium: "info",
  warm: "warning",
  high: "warning",
  hot: "danger",
  urgent: "danger",
  critical: "danger",
};

/** Оҳанги нуқтаи timeline аз рӯи навъи объекти рӯйдод. */
export const SUBJECT_TONES: Readonly<Record<string, BadgeTone>> = {
  contact: "info",
  lead: "accent",
  opportunity: "success",
  unit_interest: "neutral",
  activity: "warning",
  note: "muted",
  showing: "info",
  reservation: "danger",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, BadgeTone>>,
  code: string | null | undefined,
  fallback: BadgeTone = "neutral"
): BadgeTone {
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader (визуалӣ пинҳон, аз a11y tree НЕ). */
export const srOnly: CSSProperties = bhSrOnly;

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

/** Плейти ҳолат — росткунҷа бо радиуси 4, на pill. Матн ҳамеша ҳаст. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

export const CRM_STYLE_ELEMENT_ID = "crm-shared-styles";

/**
 * CSS-и муштарак: қоидаҳои умумӣ (ҷадвал → корт дар ≤720px, скелет, диалог,
 * фокус, grid, меню) аз `moduleCss("crm")` меоянд; ин ҷо танҳо қоидаҳои хоси
 * CRM — лентаи рӯйдодҳо бо хати графитӣ, tab-ҳои истинодӣ, зерменюи бахш,
 * тахтаи қубур ва ҷузъиёти хурде, ки бо `style`-и inline имконнопазиранд
 * (`:hover`, `:last-child`, `::before`).
 */
export const CRM_SHARED_CSS = `${moduleCss("crm")}
/* --- танҳо қоидаҳои хоси CRM — бо токенҳо -------------------------------- */
.crm-table tfoot td, .crm-table tfoot th { background: ${bhColors.surfaceMuted}; border-top: 1px solid ${bhColors.border}; border-bottom: 0; font-weight: 600; }
.crm-table caption { text-align: left; caption-side: top; padding: 8px 12px; font-size: 12px; color: ${bhColors.textMuted}; }
.crm-table tbody th[scope="row"] { font-size: 13px; font-weight: 500; letter-spacing: 0; text-transform: none; white-space: normal; color: ${bhColors.text}; background: transparent; }
.crm-table tbody tr:hover th[scope="row"] { background: ${bhColors.surfaceMuted}; }
.crm-timeline-item:last-child .crm-timeline-line { display: none; }
.crm-timeline-day[data-today="true"] > h3 { color: ${bhColors.accentText}; }
.crm-timeline-day[data-today="true"] > h3::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 8px; background: ${bhColors.accent}; border-radius: 2px; vertical-align: 0; }
a.crm-tab { display: inline-flex; align-items: center; text-decoration: none; }
a.crm-tab:hover { text-decoration: none; }
.crm-menu-item[aria-disabled="true"]:hover { background: transparent; }
.crm-search-icon { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: ${bhColors.textSubtle}; pointer-events: none; display: inline-flex; }
.crm-filters > summary { display: flex; align-items: center; gap: 8px; min-height: 28px; cursor: pointer; font-weight: 600; color: ${bhColors.textStrong}; }
.crm-filters > summary > svg { color: ${bhColors.textMuted}; flex: 0 0 auto; }
.crm-filters[open] > summary { border-bottom: 1px solid ${bhColors.border}; padding-bottom: 8px; }
.crm-subnav-link { display: flex; align-items: center; min-height: 34px; padding: 6px 10px 6px 13px; border-radius: ${bhRadius.md}px; color: ${bhColors.textStrong}; font-size: 13px; font-weight: 500; text-decoration: none; transition: background-color ${bhMotion.fast} ${bhMotion.ease}, color ${bhMotion.fast} ${bhMotion.ease}; }
.crm-subnav-link:hover { background: ${bhColors.surfaceMuted}; color: ${bhColors.text}; text-decoration: none; }
.crm-subnav-link[aria-current="page"] { background: ${bhColors.surfaceMuted}; color: ${bhColors.text}; font-weight: 600; box-shadow: inset 3px 0 0 0 ${bhColors.accent}; }
.crm-kanban-column { display: flex; flex-direction: column; gap: 8px; padding: 10px; border-radius: ${bhRadius.lg}px; border: 1px solid ${bhColors.border}; background: ${bhColors.surfaceSunken}; transition: border-color ${bhMotion.fast} ${bhMotion.ease}, background-color ${bhMotion.fast} ${bhMotion.ease}; }
.crm-kanban-column[data-active="true"] { border-color: ${bhColors.accent}; background: ${bhColors.accentSoft}; }
.crm-kanban-card { display: grid; gap: 6px; padding: 10px 12px; border-radius: ${bhRadius.lg}px; border: 1px solid ${bhColors.border}; background: ${bhColors.surface}; transition: border-color ${bhMotion.fast} ${bhMotion.ease}, box-shadow ${bhMotion.fast} ${bhMotion.ease}; }
.crm-kanban-card:hover { border-color: ${bhColors.borderStrong}; }
.crm-kanban-card[data-grabbed="true"] { border-color: ${bhColors.accent}; box-shadow: 0 0 0 2px ${bhColors.accent}; }
.crm-meter { display: block; height: 6px; border-radius: ${bhRadius.xs}px; background: ${bhColors.surfaceSunken}; overflow: hidden; }
.crm-meter > span { display: block; height: 100%; background: ${bhColors.accent}; }
.crm-mono { font-family: ${bhFont.mono}; font-size: 12px; }
@media (prefers-reduced-motion: reduce) { .crm-subnav-link, .crm-kanban-column, .crm-kanban-card { transition: none; } }
`;

/**
 * Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад (идемпотент).
 *
 * Тугмаҳои `bh-btn` аз `@buildhub/ui` меоянд — CSS-и онҳо низ бояд дар саҳифа
 * бошад, ҳатто агар shell-и layout онро ҳанӯз ворид накарда бошад (масалан,
 * дар тест).
 */
export function useCrmSharedStyles(): void {
  useBhUiStyles();
  useInjectedStyles(CRM_STYLE_ELEMENT_ID, CRM_SHARED_CSS);
}
