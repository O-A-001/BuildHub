"use client";

// Токенҳои услуб ва CSS-и муштараки МАРКАЗИ ОГОҲИНОМА (Phase 14).
//
// *** ЧАРО МАҲЗ `bhm-` ***
// `bhc-` (construction ва customers), `bhw-` (workforce ва warehouse), `bhq-`,
// `bhp-`, `bhf-`/`bhfi-` (finance), `bhe-`, `bhwo-`/`bhwi-`, `bhx-` (executive),
// `bhsa-` (saas), `bhin-` (integrations) ва `bhd-` (documents) аллакай банданд.
// `bhm-` (BuildHub Messaging) бо ҳеҷ яке аз онҳо бархӯрд намекунад ва префикси
// ЯГОНАи ин домен аст — ҳар синфи нави ин модул маҳз бо он сар мешавад.
//
// *** РАНГ АЗ `@buildhub/ui` МЕОЯД ***
// `notificationColors`, `NOTIFICATION_TONES` ва объектҳои style номҳои кӯҳнаи
// худро нигоҳ медоранд, вале қимат аз `tokens.ts`-и умумӣ мехонанд.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  badgeStyle as bhBadgeStyle,
  bhColors,
  bhMotion,
  bhRadius,
  bhToneFromMap,
  checkboxStyle as bhCheckboxStyle,
  moduleCss,
  monoStyle as bhMonoStyle,
  panelStyle as bhPanelStyle,
  srOnly as bhSrOnly,
  useBhUiStyles,
  useInjectedStyles,
  type BhTone,
} from "@buildhub/ui";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css` ва `@buildhub/ui`) ----------
export const notificationColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type NotificationTone = BhTone;

export type NotificationToneStyle = (typeof BH_TONES)[BhTone];

export const NOTIFICATION_TONES = BH_TONES;

/**
 * Оҳанги ҳолати огоҳинома.
 *
 * `unread` `info` аст, на `warning`: хабари нахондашуда ҳодисаи МУҚАРРАРӢ аст
 * ва ранги «диққат» саҳифаро ба девори огоҳӣ табдил медод. `read` `neutral`
 * аст — вай аллакай коркард шудааст.
 */
export const NOTIFICATION_STATUS_TONES: Readonly<Record<string, NotificationTone>> = {
  unread: "info",
  read: "neutral",
};

/**
 * Оҳанги ҲОЛАТИ канал.
 *
 * Се ҳолати «кор намекунад» се ранги ҶУДО доранд, зеро роҳи ҳалли онҳо фарқ
 * мекунад: `demo` `warning` (маъмур провайдер васл кунад), `unavailable`
 * `neutral` (қарори муҳит, ҳеҷ кас хато накард), `unknown` `warning` (мо
 * намедонем — ва ин худаш огоҳист).
 */
export const CHANNEL_STATE_TONES: Readonly<Record<string, NotificationTone>> = {
  available: "success",
  demo: "warning",
  unavailable: "neutral",
  unknown: "warning",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function notificationToneFromMap(
  map: Readonly<Record<string, NotificationTone>>,
  code: string | null | undefined,
  fallback: NotificationTone = "neutral"
): NotificationTone {
  return bhToneFromMap(map, code, fallback);
}

// --- объектҳои style-и такроршаванда -----------------------------------------

/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

/** Плейти ҳолат — росткунҷаи радиуси 4, на pill. */
export const badgeStyle: CSSProperties = bhBadgeStyle;

/** Панел — ҳошияи 1px, радиуси 8, бе соя. */
export const panelStyle: CSSProperties = bhPanelStyle;

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

/** Матни мошинӣ: навъи рӯйдод, `request_id`, номи provider. */
export const monoStyle: CSSProperties = bhMonoStyle;

export const NOTIFICATION_STYLE_ELEMENT_ID = "notifications-shared-styles";

/**
 * CSS-и муштарак — қоидаҳои умумӣ аз `moduleCss("bhm")` меоянд; ин ҷо танҳо
 * қоидаҳои ХОСИ модул мемонанд.
 *
 * *** ЗАНГӮЛА ***
 * `.bhm-bell` дар топбари нав дар паҳлӯи тугмаҳои `.bh-icon-btn`-и 34px
 * меистад ва ҳамон андозаро мегирад; дар ламс ва ≤900px — 44px, айнан ҳамон
 * media query-и `globals.css`. Баландӣ ҳеҷ гоҳ inline гузошта намешавад, то ин
 * қоида кор кунад. Шумора ҳисобкунаки норинҷӣ дар кунҷи болои рост аст.
 */
export const NOTIFICATION_SHARED_CSS = `${moduleCss("bhm")}
/* танҳо қоидаҳои хоси модул — бо токенҳо */
.bhm-bell { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 34px; min-height: 34px; padding: 0; border: 1px solid transparent; border-radius: ${bhRadius.md}px; background: transparent; color: ${bhColors.textMuted}; text-decoration: none; transition: background-color ${bhMotion.fast} ${bhMotion.ease}, color ${bhMotion.fast} ${bhMotion.ease}; }
.bhm-bell:hover { background: ${bhColors.surfaceSunken}; color: ${bhColors.text}; text-decoration: none; }
.bhm-bell-label { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
.bhm-bell-count { position: absolute; top: 2px; right: 2px; display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: ${bhRadius.pill}px; background: ${bhColors.accent}; color: ${bhColors.accentForeground}; font-size: 11px; font-weight: 700; line-height: 18px; font-variant-numeric: tabular-nums; }
.bhm-channel { display: grid; gap: 6px; padding: 14px 16px; border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; min-width: 0; }
.bhm-channel[data-selectable="false"] { background: ${bhColors.surfaceMuted}; }
@media (max-width: 900px), (pointer: coarse) {
  .bhm-bell { width: 44px; min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) { .bhm-bell { transition: none; } }
`;

/**
 * Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад.
 *
 * Ҳамзамон CSS-и примитивҳои `@buildhub/ui` (`.bh-btn`, `.bh-panel`…) ворид
 * мешавад, то ҳар компоненти модул бе вобастагӣ ба тартиби render услуби худро
 * гирад.
 */
export function useNotificationStyles(): void {
  useBhUiStyles();
  useInjectedStyles(NOTIFICATION_STYLE_ELEMENT_ID, NOTIFICATION_SHARED_CSS);
}
