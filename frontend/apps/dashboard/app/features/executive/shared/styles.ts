"use client";

// Токенҳои услуб ва CSS-и муштараки МАРКАЗИ ИДОРАИ РОҲБАРӢ (Phase 10).
//
// Ҳамаи ранг, оҳанг ва объектҳои style аз `@buildhub/ui` МЕОЯНД — ин файл танҳо
// номҳои кӯҳнаи модулро нигоҳ медорад (`executiveColors`, `EXECUTIVE_TONES`,
// …), то воридкунандагон бетағйир монанд. Сарҳади домен ҳамон аст: луғати
// `executive.*` ва префикси синфҳои `bhx-` (BuildHub eXecutive), то ду варақа
// дар як саҳифа якдигарро напӯшонанд.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  type BhTone,
  badgeStyle as bhBadgeStyle,
  bhColors,
  bhFont,
  bhMotion,
  bhRadius,
  bhToneFromMap,
  moduleCss,
  panelStyle as bhPanelStyle,
  srOnly as bhSrOnly,
  useBhUiStyles,
  useInjectedStyles,
} from "@buildhub/ui";

// --- рангҳои асосӣ (ҳамон палитраи `@buildhub/ui`) ----------------------------
export const executiveColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type ExecutiveTone = BhTone;

export type ExecutiveToneStyle = (typeof BH_TONES)[BhTone];

export const EXECUTIVE_TONES = BH_TONES;

/**
 * Сатҳи ХАВФ (`low`/`medium`/`high`/`critical`).
 *
 * Ҳар гурӯҳи enum харитаи ҶУДО дорад: `critical`-и хавф ва `critical`-и
 * саломатӣ дар матн маънои дигар доранд, ҳарчанд ранг як аст.
 */
export const RISK_TONES: Readonly<Record<string, ExecutiveTone>> = {
  low: "success",
  medium: "warning",
  high: "danger",
  critical: "danger",
};

/** Ҳолати САЛОМАТӢ (`healthy`/`watch`/`at_risk`/`critical`). */
export const HEALTH_TONES: Readonly<Record<string, ExecutiveTone>> = {
  healthy: "success",
  watch: "info",
  at_risk: "warning",
  critical: "danger",
};

/** Ҳолати ХАВФ дар феҳрист (`models_risk.RiskStatus` — ҳамон ҳафт код). */
export const RISK_STATUS_TONES: Readonly<Record<string, ExecutiveTone>> = {
  identified: "warning",
  assessing: "info",
  mitigating: "info",
  monitoring: "accent",
  accepted: "neutral",
  closed: "muted",
  cancelled: "muted",
};

/** Ҳолати ЧОРАИ КОҲИШ (`MitigationStatus`). */
export const MITIGATION_STATUS_TONES: Readonly<Record<string, ExecutiveTone>> = {
  planned: "neutral",
  in_progress: "info",
  completed: "success",
  cancelled: "muted",
};

/** Дараҷаи вазнинии ОГОҲИНОМА (`AlertSeverity` — чор код). */
export const ALERT_SEVERITY_TONES: Readonly<Record<string, ExecutiveTone>> = {
  info: "info",
  warning: "warning",
  high: "danger",
  critical: "danger",
};

/** Ҳолати коркарди ОГОҲИНОМА (`AlertStatus`). */
export const ALERT_STATUS_TONES: Readonly<Record<string, ExecutiveTone>> = {
  open: "warning",
  acknowledged: "info",
  in_progress: "accent",
  resolved: "success",
  dismissed: "muted",
};

/**
 * Бахши Management Inbox (`INBOX_SECTIONS`).
 *
 * Ранг ин ҷо низ ЯГОНА ҳомили маъно нест: номи бахш ҳамеша матни тарҷумашуда
 * дорад ва оҳанг танҳо такрори визуалист (§28).
 */
export const INBOX_SECTION_TONES: Readonly<Record<string, ExecutiveTone>> = {
  critical: "danger",
  due_today: "warning",
  overdue: "danger",
  awaiting_my_decision: "accent",
  acknowledged: "info",
  resolved: "success",
};

/** Ҳолати ҲАДАФ (`TargetStatus`). */
export const TARGET_STATUS_TONES: Readonly<Record<string, ExecutiveTone>> = {
  ahead: "success",
  on_track: "success",
  behind: "warning",
  missed: "danger",
  no_target: "muted",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function toneFromMap(
  map: Readonly<Record<string, ExecutiveTone>>,
  code: string | null | undefined,
  fallback: ExecutiveTone = "neutral"
): ExecutiveTone {
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------

/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

/** Плейти ҳолат — росткунҷаи радиуси 4, на pill. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

export const EXECUTIVE_STYLE_ELEMENT_ID = "executive-shared-styles";

/**
 * CSS-и муштарак. Қоидаҳои умумӣ (ҷадвал, скелет, фокус, grid-ҳо, табҳо,
 * матритса ва намуди кортии ≤720px) аз `moduleCss("bhx")` меоянд; ин ҷо танҳо
 * қоидаҳои ХОСИ роҳбарӣ — бо токенҳо.
 *
 * `.bhx-tabs` 20 банди subnav дорад — онҳо МЕПЕЧАНД, на мелағжанд: банди
 * пинҳон дар лағжиш барои роҳбар банди мавҷуднабуда аст.
 *
 * `.bhx-matrix` дар <720px ба ЯК сутун мегузарад — ҳамон 25 тугма, вале
 * ҳамчун РӮЙХАТ. Матритсаи 5×5 дар экрани 360px хонда намешавад ва
 * `overflow-x` низ ҷавоб набуд: корбар ҳуҷайраи росташро умуман намедид.
 */
export const EXECUTIVE_SHARED_CSS = `${moduleCss("bhx")}
/* танҳо қоидаҳои хоси модул — бо токенҳо */
.bhx-tabs { flex-wrap: wrap; overflow-x: visible; }
.bhx-tab { display: inline-flex; align-items: center; text-decoration: none; padding: 9px 12px; font-size: 13px; }
.bhx-tab:hover { text-decoration: none; }
.bhx-matrix-cell { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px; cursor: pointer; text-align: left; font: inherit; width: 100%; transition: border-color ${bhMotion.fast} ${bhMotion.ease}; }
.bhx-matrix-cell:hover:not(:disabled) { border-color: ${bhColors.textMuted}; }
.bhx-chart-legend { list-style: none; margin: 0; padding: 0; }
.bhx-chart-row { grid-template-columns: minmax(90px, 1fr) minmax(0, 2fr) auto; gap: 10px; }
.bhx-kpi { display: grid; gap: 6px; padding: 14px 16px; min-width: 0; height: 100%; border: 1px solid ${bhColors.border}; border-left-width: 3px; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; color: ${bhColors.text}; }
.bhx-kpi-label { font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: ${bhColors.textMuted}; overflow-wrap: anywhere; }
.bhx-kpi-value { font-size: ${bhFont.size.kpi}px; line-height: 1.1; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
a.bhx-kpi-link { display: block; height: 100%; color: inherit; text-decoration: none; }
a.bhx-kpi-link:hover { text-decoration: none; }
a.bhx-kpi-link:hover .bhx-kpi { border-color: ${bhColors.textMuted}; }
.bhx-section-title { margin: 0; font-size: ${bhFont.size.sectionTitle}px; font-weight: 600; line-height: 1.25; }
.bhx-card-title { margin: 0; font-size: ${bhFont.size.cardTitle}px; font-weight: 600; line-height: 1.35; }
.bhx-stack-bar { display: flex; width: 100%; height: 14px; border-radius: ${bhRadius.sm}px; overflow: hidden; background: ${bhColors.surfaceSunken}; }
.bhx-stack-bar > span { display: block; height: 100%; }
.bhx-stack-bar > span + span { border-left: 1px solid ${bhColors.surface}; }
.bhx-list { list-style: none; margin: 0; padding: 0; display: grid; }
.bhx-list > li { padding: 10px 12px; border-top: 1px solid ${bhColors.border}; }
.bhx-list > li:first-child { border-top: 0; }
@media (max-width: 720px) { .bhx-tab { padding: 9px 10px; } }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useExecutiveSharedStyles(): void {
  // Тугмаҳои `bh-btn`, сарлавҳа ва панелҳо аз `@buildhub/ui` меоянд — CSS-и
  // онҳо низ бояд дар саҳифа бошад (дар тест shell-и layout нест).
  useBhUiStyles();
  useInjectedStyles(EXECUTIVE_STYLE_ELEMENT_ID, EXECUTIVE_SHARED_CSS);
}
