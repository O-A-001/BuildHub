"use client";

// Токенҳои услуб ва CSS-и муштараки ПЛАТФОРМАИ SaaS (Phase 11).
//
// Ранг, оҳанг, радиус ва объектҳои style-и такроршаванда акнун аз ЯК манбаъ —
// `@buildhub/ui` — хонда мешаванд; ин файл танҳо номҳои худи модулро нигоҳ
// медорад (`saasColors`, `SAAS_TONES`, …), то ҳеҷ воридкунанда тағйир наёбад.
//
// *** ЧАРО МАҲЗ `bhsa-` ***
// `bhw-` (workforce), `bhwi-`, `bhc-` (customers), `bhx-`, `bhf-` (finance),
// `bhp-` ва `bhe-` аллакай банданд. Префикси чорҳарфа онро такрор намекунад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import type { CSSProperties } from "react";
import {
  BH_TONES,
  bhColors,
  bhRadius,
  bhToneFromMap,
  moduleCss,
  useInjectedStyles,
  srOnly as bhSrOnly,
  badgeStyle as bhBadgeStyle,
  panelStyle as bhPanelStyle,
  checkboxStyle as bhCheckboxStyle,
  type BhTone,
  type BhToneStyle,
} from "@buildhub/ui";

// --- рангҳои асосӣ (ҳамон палитраи `@buildhub/ui`) --------------------------
export const saasColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type SaasTone = BhTone;

export type SaasToneStyle = BhToneStyle;

export const SAAS_TONES: Readonly<Record<SaasTone, SaasToneStyle>> = BH_TONES;

/**
 * Оҳанги ПЛАН.
 *
 * План ҳолат нест — он зинаи маҳсулот аст. Ранг тартибро такрор мекунад
 * (санҷишӣ -> корпоративӣ), вале ҳеҷ гоҳ ягона аломат намемонад: номи план
 * ҳамеша дар матн ҳаст.
 */
export const PLAN_TONES: Readonly<Record<string, SaasTone>> = {
  trial: "neutral",
  starter: "info",
  professional: "info",
  business: "success",
  enterprise: "success",
};

/**
 * Оҳанги ҳафт ҳолати обуна (`Subscription.Status`).
 *
 * `grace_period` қасдан `warning` аст, на `danger`: дастрасӣ ҲАНӮЗ кор
 * мекунад ва ранги сурх корбарро бе сабаб ба воҳима меандохт. `past_due`
 * низ `warning` аст — пул нарасид, вале ҳисоб ҳанӯз зинда аст.
 */
export const SUBSCRIPTION_STATUS_TONES: Readonly<Record<string, SaasTone>> = {
  trial: "info",
  active: "success",
  past_due: "warning",
  grace_period: "warning",
  suspended: "danger",
  cancelled: "neutral",
  expired: "danger",
};

/** Оҳанги ҳолати ҳисобнома. */
export const INVOICE_STATUS_TONES: Readonly<Record<string, SaasTone>> = {
  draft: "neutral",
  open: "info",
  paid: "success",
  past_due: "danger",
  void: "neutral",
  refunded: "warning",
};

/** Оҳанги ҳолати қадами оғози кор. */
export const ONBOARDING_STATUS_TONES: Readonly<Record<string, SaasTone>> = {
  pending: "neutral",
  in_progress: "info",
  completed: "success",
  skipped: "neutral",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function saasToneFromMap(
  map: Readonly<Record<string, SaasTone>>,
  code: string | null | undefined,
  fallback: SaasTone = "neutral"
): SaasTone {
  return bhToneFromMap(map, code, fallback);
}

/**
 * Оҳанги ҳисобкунаки истифода аз рӯи ФОИЗ.
 *
 * Ҳудуди 80% тасодуфӣ нест: маҳз аз он ҷо ширкат бояд ба план нигоҳ кунад, то
 * рӯзи пур шудани ҳудуд кораш наистад. ≥100% — `danger`: сабти нав аллакай
 * сохта намешавад.
 */
export function usageTone(percent: number | null): SaasTone {
  if (percent === null || !Number.isFinite(percent)) return "neutral";
  if (percent >= 100) return "danger";
  if (percent >= 80) return "warning";
  return "neutral";
}

// --- объектҳои style-и такроршаванда -----------------------------------------

/** Матн танҳо барои screen reader. */
export const srOnly: CSSProperties = bhSrOnly;

export const badgeStyle: CSSProperties = bhBadgeStyle;

export const panelStyle: CSSProperties = bhPanelStyle;

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = bhCheckboxStyle;

export const SAAS_STYLE_ELEMENT_ID = "saas-shared-styles";

/**
 * CSS-и муштарак: қоидаҳои умумӣ (ҷадвал → корт, скелет, диалог, табҳо, гридҳо)
 * аз `moduleCss("bhsa")` меоянд; дар зер ТАНҲО қоидаҳои хоси модул мемонанд —
 * кортҳои навигатсияи саҳифаи танзимот ва зинапояи онбординг.
 */
export const SAAS_SHARED_CSS = `${moduleCss("bhsa")}
/* саҳифаи танзимот — гурӯҳҳо дар ду сутун */
.bhsa-settings-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
.bhsa-nav-list { display: grid; margin: 0; padding: 0; list-style: none; }
.bhsa-nav-list > li + li { border-top: 1px solid ${bhColors.border}; }
.bhsa-nav-card { display: flex; align-items: center; gap: 12px; padding: 10px 4px; min-height: 44px; color: ${bhColors.text}; text-decoration: none; border-radius: ${bhRadius.md}px; transition: background-color 120ms ease; }
a.bhsa-nav-card:hover { background: ${bhColors.surfaceMuted}; text-decoration: none; }
a.bhsa-nav-card:focus-visible { outline: 2px solid ${bhColors.focus}; outline-offset: 2px; }
.bhsa-nav-card[aria-disabled="true"] { opacity: 0.6; cursor: not-allowed; }
.bhsa-nav-card > svg { color: ${bhColors.textSubtle}; flex: 0 0 auto; }
.bhsa-nav-mark { width: 36px; height: 36px; border-radius: ${bhRadius.md}px; display: grid; place-items: center; background: ${bhColors.surfaceSunken}; color: ${bhColors.textStrong}; flex: 0 0 auto; }
/* онбординг — зинапояи амудӣ бо доираҳои рақамӣ */
.bhsa-stepper { list-style: none; margin: 0; padding: 0; display: grid; }
.bhsa-step { position: relative; display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: 14px; padding: 16px 0; }
.bhsa-step + .bhsa-step { border-top: 1px solid ${bhColors.border}; }
.bhsa-step-index { width: 32px; height: 32px; border-radius: 999px; display: grid; place-items: center; background: ${bhColors.primary}; color: ${bhColors.primaryForeground}; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
.bhsa-step[data-satisfied="true"] .bhsa-step-index { background: ${bhColors.accent}; color: ${bhColors.accentForeground}; }
.bhsa-step[data-status="skipped"] .bhsa-step-index { background: ${bhColors.surfaceSunken}; color: ${bhColors.textMuted}; }
.bhsa-features { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: 13px; }
.bhsa-features > li { display: flex; gap: 8px; align-items: flex-start; }
.bhsa-features > li > svg { flex: 0 0 auto; margin-top: 1px; }
@media (max-width: 900px) { .bhsa-settings-grid { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .bhsa-nav-card { transition: none; } }
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useSaasSharedStyles(): void {
  useInjectedStyles(SAAS_STYLE_ELEMENT_ID, SAAS_SHARED_CSS);
}
