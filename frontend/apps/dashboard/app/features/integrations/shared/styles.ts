"use client";

// Токенҳои услуб ва CSS-и муштараки МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12).
//
// *** ЧАРО МАҲЗ `bhin-` ***
// `bhw-` (workforce), `bhwi-`, `bhc-` (customers), `bhx-` (executive),
// `bhf-` (finance), `bhp-`, `bhe-` ва `bhsa-` (saas) аллакай банданд.
// `bhin-` (BuildHub INtegrations) бо ҳеҷ яке аз онҳо бархӯрд намекунад ва
// префикси ЯГОНАи ин домен аст — ҳар синфи нави ин модул маҳз бо он сар
// мешавад.
//
// *** РАНГ АЗ `@buildhub/ui` МЕОЯД ***
// `integrationColors`, `INTEGRATION_TONES` ва объектҳои style номҳои кӯҳнаи
// худро нигоҳ медоранд (то файлҳои воридкунанда бетағйир монанд), вале қимат аз
// `tokens.ts`-и умумӣ мехонанд. Ранг як ҷо иваз мешавад — ва дар тамоми
// маҳсулот.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  badgeStyle as bhBadgeStyle,
  bhColors,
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
export const integrationColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type IntegrationTone = BhTone;

export type IntegrationToneStyle = (typeof BH_TONES)[BhTone];

export const INTEGRATION_TONES = BH_TONES;

/**
 * Оҳанги ҳолати калид.
 *
 * `expired` `warning` аст, на `danger`: мӯҳлат гузаштан ҳодисаи ПЛАНШУДА
 * мебошад ва маъмур худаш санаро гузошта буд. `revoked` бошад `danger` аст —
 * он қарори фаврии одам мебошад ва одатан пас аз ҳодиса меояд.
 */
export const API_KEY_STATUS_TONES: Readonly<Record<string, IntegrationTone>> = {
  active: "success",
  revoked: "danger",
  expired: "warning",
};

/**
 * Оҳанги ҳолати endpoint.
 *
 * `paused` `neutral` аст (қарори одам, ҳеҷ чиз вайрон нашуд), вале
 * `disabled_by_failures` `danger` аст: он маънои «мо фиристоданро қатъ кардем
 * ва маълумот гум мешавад»-ро дорад. Ҳарду бо як ранг маҳз он фарқеро
 * мепӯшонданд, ки барои соҳиб муҳимтарин аст.
 */
export const WEBHOOK_STATUS_TONES: Readonly<Record<string, IntegrationTone>> = {
  active: "success",
  paused: "neutral",
  disabled_by_failures: "danger",
};

/**
 * Оҳанги ҳолати таҳвил.
 *
 * `failed` (танзимот нодуруст — одам бояд дахолат кунад) `danger` аст, вале
 * `exhausted` (сервер ҷавоб надод) низ `danger`: барои корбар ҳарду маънои
 * «нарасид»-ро доранд. Фарқи онҳо дар МАТН мемонад, на дар ранг.
 */
export const DELIVERY_STATUS_TONES: Readonly<Record<string, IntegrationTone>> = {
  pending: "neutral",
  delivering: "info",
  succeeded: "success",
  failed: "danger",
  exhausted: "danger",
  dropped: "warning",
};

/**
 * Оҳанги ҳолати ПАЙВАНД — `models_provider.CompanyIntegrationStatus`.
 *
 * `error` `danger` аст ва `disconnected` `neutral`: якум маънои «шумо
 * пайвастро эълон кардед, вале он кор намекунад»-ро дорад, дуюм — «шумо худ
 * онро хомӯш кардед». Ҳарду бо як ранг маҳз он фарқеро мепӯшонданд, ки барои
 * соҳиб муҳимтарин аст.
 */
export const CONNECTION_STATUS_TONES: Readonly<Record<string, IntegrationTone>> = {
  connected: "success",
  disconnected: "neutral",
  error: "danger",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function integrationToneFromMap(
  map: Readonly<Record<string, IntegrationTone>>,
  code: string | null | undefined,
  fallback: IntegrationTone = "neutral"
): IntegrationTone {
  return bhToneFromMap(map, code, fallback);
}

/**
 * Оҳанги ҳисобкунаки нокомии ПАЙДАРПАЙ.
 *
 * Ҳадди хомӯшкунии система 20 аст (`tasks_webhook.DISABLE_AFTER_FAILURES`).
 * Нисфи роҳ (10) огоҳӣ медиҳад, то соҳиб пеш аз хомӯшшавӣ дахолат кунад — на
 * пас аз он ки маълумот аллакай гум шуд.
 */
export function failureTone(count: number): IntegrationTone {
  if (!Number.isFinite(count) || count <= 0) return "neutral";
  if (count >= 20) return "danger";
  if (count >= 10) return "warning";
  return "neutral";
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

/** Матни мошинӣ: код, префикс, роҳи API. */
export const monoStyle: CSSProperties = bhMonoStyle;

export const INTEGRATION_STYLE_ELEMENT_ID = "integrations-shared-styles";

/**
 * CSS-и муштарак — қоидаҳои умумӣ (ҷадвал, скелет, фокус, диалог, `code`,
 * `scroll`, grid-ҳо ва табдили ҷадвал → корт дар ≤720px) аз `moduleCss("bhin")`
 * меоянд; ин ҷо танҳо қоидаҳои ХОСИ модул мемонанд.
 *
 * Сатҳи таҳиягар: `code` дар мономатн рӯи сатҳи фурӯрафта; `.bhin-scroll`
 * рӯйхати дарозро (136 рӯйдод) дар дохили диалог мебандад ва дар ин ҷо
 * padding-и дохилии худро мегирад.
 */
export const INTEGRATION_SHARED_CSS = `${moduleCss("bhin")}
/* танҳо қоидаҳои хоси модул — бо токенҳо */
.bhin-scroll { padding: 10px 12px; background: ${bhColors.surface}; }
.bhin-code { margin: 0; border: 1px solid ${bhColors.border}; }
`;

/**
 * Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад.
 *
 * Ҳамзамон CSS-и примитивҳои `@buildhub/ui` (`.bh-btn`, `.bh-panel`…) ворид
 * мешавад: ҳар компоненти модул, ки `bh-btn`-ро истифода мебарад, бе
 * вобастагӣ ба тартиби render услуби худро мегирад.
 */
export function useIntegrationStyles(): void {
  useBhUiStyles();
  useInjectedStyles(INTEGRATION_STYLE_ELEMENT_ID, INTEGRATION_SHARED_CSS);
}
