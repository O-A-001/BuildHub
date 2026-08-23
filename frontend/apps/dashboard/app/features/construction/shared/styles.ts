"use client";

// Токенҳои услуб ва CSS-и муштараки модули сохтмон.
//
// *** ЧАРО ҚАБАТИ ҶУДО, НА ВОРИДОТ АЗ `features/crm/shared` ***
// Қабати CRM матни худро аз калидҳои `crm.*` мегирад ва ба домени CRM
// тааллуқ дорад. Агар сохтмон ба он вобаста мешуд, ҳар тағйири агенти CRM
// саҳифаҳои сохтмонро мешикаст ва луғати ду домен ба ҳам мепайваст.
//
// *** ЧАРО ҲАМАИ ҚИМАТҲО АЗ `@buildhub/ui` МЕОЯНД ***
// Ранг, оҳанг, радиус ва CSS-и ҷадвал акнун дар ЯК манбаъ — `packages/ui` —
// эълон мешаванд. Ин файл танҳо НОМҲОИ модулро нигоҳ медорад
// (`constructionColors`, `CONSTRUCTION_TONES`, …), то 50 файли воридкунанда
// бетағйир монанд, ва харитаҳои «код -> оҳанг»-ро, ки ба домени сохтмон
// тааллуқ доранд.
//
// ҚОИДАИ АСОСӢ (§28): ранг ҲЕҶ ГОҲ ягона ҳомили маъно нест. Ҳар оҳанг ҷуфти
// худро дар МАТН дорад — `ConstructionStatusBadge` ҳамеша матн render мекунад,
// `ConstructionProgressBar` ҳамеша фоизро ҳамчун матн менависад. Токенҳои
// поён танҳо ЗЕБОӢ мебошанд.
//
// Ҳеҷ ранг аз коди backend ҳисоб намешавад: харитаҳои «код -> оҳанг» ПЕШФАРЗанд
// ва коди НОШИНОС ба `"neutral"` меафтад — яъне ҳолати нави backend ҳеҷ гоҳ
// саҳифаро намешиканад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  type BhTone,
  badgeStyle as bhBadgeStyle,
  bhColors,
  bhMotion,
  bhRadius,
  bhToneFromMap,
  checkboxStyle as bhCheckboxStyle,
  moduleCss,
  panelStyle as bhPanelStyle,
  srOnly as bhSrOnly,
  useBhUiStyles,
  useInjectedStyles,
} from "@buildhub/ui";

// --- рангҳои асосӣ (ҳамон палитраи `@buildhub/ui`) ---------------------------
export const constructionColors = { ...bhColors } as const;

// --- оҳангҳои нишона (badge) -------------------------------------------------
/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type ConstructionTone = BhTone;

export type ConstructionToneStyle = (typeof BH_TONES)[BhTone];

export const CONSTRUCTION_TONES: Readonly<Record<ConstructionTone, ConstructionToneStyle>> =
  BH_TONES;

/**
 * Оҳанги ПЕШФАРЗ барои кодҳои ҳолати модули сохтмон.
 *
 * Манбаи кодҳо — `TextChoices`-и backend (`apps/construction/models*.py`).
 * Ин рӯйхат enum НЕСТ ва ҳеҷ мантиқи доменӣ надорад: он танҳо мегӯяд, ки
 * фалон код бо кадом ранг хондатар мешавад.
 */
export const CONSTRUCTION_STATUS_TONES: Readonly<Record<string, ConstructionTone>> = {
  // WBS / ҷадвал / шаблон (`WorkBreakdownNode.Status`, `ProjectSchedule.Status`)
  draft: "muted",
  active: "info",
  locked: "warning",
  completed: "success",
  archived: "muted",

  // Вазифа (`ConstructionTask.Status`)
  planned: "info",
  ready: "info",
  in_progress: "warning",
  blocked: "danger",
  on_hold: "warning",
  verified: "success",
  cancelled: "muted",

  // Marra (`ConstructionMilestone.Status`)
  at_risk: "warning",
  achieved: "success",
  missed: "danger",

  // Ҳисоботи рӯзона ва пешрафт (`DailyReportStatus`, `ProgressStatus`)
  submitted: "info",
  approved: "success",
  rejected: "danger",
  reopened: "warning",
  reversed: "muted",

  // Санҷиш (`InspectionStatus`, `ItemResult`)
  scheduled: "info",
  passed: "success",
  failed: "danger",
  conditional: "warning",
  pass: "success",
  fail: "danger",
  not_applicable: "muted",
  not_checked: "neutral",

  // Нуқс (`DefectStatus`)
  open: "danger",
  assigned: "info",
  ready_for_review: "accent",
  resolved: "success",

  // Ҳуҷҷат ва transmittal (`DocumentStatus`, `TransmittalStatus`)
  under_review: "info",
  issued: "success",
  superseded: "muted",
  acknowledged: "success",

  // Сертификат (`CertificateStatus`) ва қарорҳо
  revoked: "danger",
  pending: "warning",
  approved_with_comments: "warning",
};

/**
 * Оҳанги ПЕШФАРЗ барои афзалият ва вазнинӣ.
 *
 * Дар backend ду шкалаи ҷудогона ҳаст ва онҳо ҚАСДАН дар як харита ҷамъ
 * шудаанд: `DefectPriority` (low/normal/high/urgent), `DefectSeverity` ва
 * `SafetyIncident.Severity` (low/medium/high/critical), `ItemSeverity`
 * (minor/major/critical). Ҳеҷ яке аз ин калидҳо бо дигаре бархӯрд намекунад,
 * бинобар ин як харита кофист.
 */
export const CONSTRUCTION_PRIORITY_TONES: Readonly<Record<string, ConstructionTone>> = {
  low: "muted",
  minor: "muted",
  normal: "info",
  medium: "info",
  major: "warning",
  high: "warning",
  urgent: "danger",
  critical: "danger",
};

/**
 * Оҳанги нуқтаи timeline аз рӯи `entity_type`-и `ConstructionStatusHistory`.
 *
 * Қиматҳо аз доимии `ENTITY`-и хидматҳо гирифта шудаанд
 * (масалан `services_task.ENTITY === "construction_task"`).
 */
export const CONSTRUCTION_ENTITY_TONES: Readonly<Record<string, ConstructionTone>> = {
  construction_task: "info",
  construction_wbs_node: "neutral",
  construction_milestone: "accent",
  construction_schedule: "neutral",
  construction_daily_report: "warning",
  construction_progress_update: "success",
  construction_inspection: "info",
  construction_defect: "danger",
  construction_document: "muted",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, ConstructionTone>>,
  code: string | null | undefined,
  fallback: ConstructionTone = "neutral"
): ConstructionTone {
  return bhToneFromMap(map, code, fallback);
}

/**
 * Оҳанги хати пешрафт аз рӯи фоиз.
 *
 * ДИҚҚАТ: ин ҳисоб танҳо ба ЗЕБОӢ таъсир мекунад. Худи фоиз ҳамеша ҳамчун
 * матн ва дар `aria-valuetext` дода мешавад, бинобар ин корбари screen reader
 * ҳеҷ маълумотро аз даст намедиҳад.
 */
export function progressTone(percent: number): ConstructionTone {
  if (!Number.isFinite(percent)) return "muted";
  if (percent >= 100) return "success";
  if (percent >= 60) return "info";
  if (percent > 0) return "warning";
  return "muted";
}

/**
 * Ранги ПУРКУНИИ хати пешрафт аз рӯи оҳанг.
 *
 * Шахсияти сохтмон: кори ДАВОМДОР ҳамеша норинҷии аксент аст (на кабуд/амбар
 * аз рӯи фоиз) — як хати норинҷӣ рӯи трекӣ фурӯрафта. Танҳо ду ҳолати
 * маънодор ранги дигар мегиранд: анҷомёфта (сабз) ва хатар (сурх); 0% хира.
 */
export function progressFillColor(tone: ConstructionTone): string {
  if (tone === "success") return BH_TONES.success.dot;
  if (tone === "danger") return BH_TONES.danger.dot;
  if (tone === "muted" || tone === "neutral") return bhColors.textSubtle;
  return bhColors.accent;
}

// --- объектҳои style-и такроршаванда -----------------------------------------
/** Матн танҳо барои screen reader (визуалӣ пинҳон, аз a11y tree НЕ). */
export const srOnly: CSSProperties = bhSrOnly;

/**
 * `globals.css` ба ҲАМАИ `input` бари 100% медиҳад — checkbox бе ин
 * барқарорсозӣ тамоми сатрро мегирад.
 */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

/** Плейти ҳолат — росткунҷаи радиуси 4, на pill. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

export const CONSTRUCTION_STYLE_ELEMENT_ID = "construction-shared-styles";

/**
 * CSS-и муштарак: қоидаҳои умумии `moduleCss("bhc")` (ҷадвал, скелет, фокус,
 * диалог, табдили ҷадвал -> корт дар экрани танг) + танҳо қоидаҳои хоси ин
 * модул.
 *
 * Префикси `bhc-` (BuildHub Construction) аз синфҳои `crm-` ҷудо аст, то ду
 * варақа дар як саҳифа якдигарро напӯшонанд.
 */
export const CONSTRUCTION_SHARED_CSS = `${moduleCss("bhc")}
/* --- танҳо қоидаҳои хоси модули сохтмон --------------------------------- */
.bhc-timeline-item:last-child .bhc-timeline-line { display: none; }
.bhc-timeline-dot { position: absolute; left: 0; top: 4px; width: 11px; height: 11px; border-radius: 999px; border: 2px solid ${bhColors.surface}; box-shadow: 0 0 0 1px ${bhColors.border}; }
.bhc-link-btn { appearance: none; display: inline-flex; align-items: center; background: none; border: 0; padding: 0; font: inherit; font-weight: 600; color: ${bhColors.link}; cursor: pointer; text-align: left; }
.bhc-link-btn:hover:not(:disabled) { text-decoration: underline; background: none; border-color: transparent; }
.bhc-link-btn:disabled { color: ${bhColors.textSubtle}; cursor: not-allowed; }
.bhc-segmented { display: inline-flex; border: 1px solid ${bhColors.borderStrong}; border-radius: ${bhRadius.md}px; overflow: hidden; background: ${bhColors.surface}; }
.bhc-segmented > button { border: 0; border-radius: 0; background: transparent; color: ${bhColors.textMuted}; font-weight: 500; padding: 7px 12px; min-height: 34px; transition: background-color ${bhMotion.fast} ${bhMotion.ease}, color ${bhMotion.fast} ${bhMotion.ease}; }
.bhc-segmented > button + button { border-left: 1px solid ${bhColors.border}; }
.bhc-segmented > button:hover:not(:disabled) { background: ${bhColors.surfaceMuted}; color: ${bhColors.text}; border-color: ${bhColors.border}; }
.bhc-segmented > button[aria-pressed="true"] { background: ${bhColors.primary}; color: ${bhColors.primaryForeground}; font-weight: 600; }
.bhc-segmented > button:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: -2px; }
.bhc-card-link { display: block; color: inherit; text-decoration: none; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.md}px; background: ${bhColors.surface}; padding: 10px 12px; transition: border-color ${bhMotion.fast} ${bhMotion.ease}; }
.bhc-card-link:hover { border-color: ${bhColors.borderStrong}; text-decoration: none; }
.bhc-sticky-bar { position: sticky; bottom: 0; z-index: 5; background: ${bhColors.surface}; border-top: 1px solid ${bhColors.border}; }
@media (max-width: 900px), (pointer: coarse) { .bhc-segmented > button { min-height: 44px; } }
@media (prefers-reduced-motion: reduce) { .bhc-segmented > button, .bhc-card-link { transition: none; } }
`;

/**
 * Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад.
 *
 * Ҳамзамон CSS-и примитивҳои `@buildhub/ui` (`.bh-btn`, `.bh-panel`, …) низ
 * ворид мешавад: ҳар саҳифаи сохтмон тугмаҳои `bh-btn`-ро истифода мебарад ва
 * набояд hook-и дуюмро дар ёд дорад.
 */
export function useConstructionSharedStyles(): void {
  useBhUiStyles();
  useInjectedStyles(CONSTRUCTION_STYLE_ELEMENT_ID, CONSTRUCTION_SHARED_CSS);
}
