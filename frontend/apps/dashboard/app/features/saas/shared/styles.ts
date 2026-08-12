"use client";

// Токенҳои услуб ва CSS-и муштараки ПЛАТФОРМАИ SaaS (Phase 11).
//
// Ҳамон нақшаи `features/workforce/shared/styles.ts`, вале бо сарҳади тозаи
// домен: луғати `saas.*` ва префикси синфҳои `bhsa-` (BuildHub SaaS).
//
// *** ЧАРО МАҲЗ `bhsa-` ***
// `bhw-` (workforce), `bhwi-`, `bhc-` (customers), `bhx-`, `bhf-` (finance),
// `bhp-` ва `bhe-` аллакай банданд, ва `bhw-`/`bhc-` дар лоиҳа аллакай як
// бархӯрди мавҷуда доранд. Префикси чорҳарфа онро такрор намекунад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const saasColors = {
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
export type SaasTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface SaasToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const SAAS_TONES: Readonly<Record<SaasTone, SaasToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
};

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
  if (!code) return fallback;
  return map[code] ?? fallback;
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
};

export const panelStyle: CSSProperties = {
  border: `1px solid ${saasColors.border}`,
  borderRadius: 12,
  background: saasColors.surface,
  padding: 20,
};

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: saasColors.accent,
};

export const SAAS_STYLE_ELEMENT_ID = "saas-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`. Префикси `bhsa-`.
 *
 * Ҷадвал дар экрани танг ба КОРТ табдил меёбад: саҳифаи ҳисобномаҳо аз
 * телефон низ кушода мешавад ва ҷадвали ба рост баромада онро бекор мекард.
 */
export const SAAS_SHARED_CSS = `
.bhsa-table-wrap { overflow-x: auto; }
.bhsa-table { width: 100%; border-collapse: collapse; }
.bhsa-table th, .bhsa-table td { vertical-align: top; }
.bhsa-table th { white-space: nowrap; text-align: left; }
.bhsa-cell-label { display: none; }
.bhsa-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhsa-pulse 1.4s ease-in-out infinite; }
@keyframes bhsa-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhsa-skeleton { animation: none; } }
.bhsa-focusable:focus-visible, .bhsa-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhsa-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhsa-plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
.bhsa-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.bhsa-tabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid #e5e7eb; }
.bhsa-tab { border: 0; background: none; padding: 8px 14px; font-size: 14px; cursor: pointer; border-bottom: 2px solid transparent; color: #64748b; }
.bhsa-tab[aria-selected="true"] { color: #0f172a; font-weight: 600; border-bottom-color: #2563eb; }
@media (max-width: 720px) {
  .bhsa-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhsa-table, .bhsa-table tbody, .bhsa-table tr, .bhsa-table td { display: block; width: 100%; }
  .bhsa-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhsa-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhsa-table tr td:last-child { border-bottom: 0; }
  .bhsa-table td[data-hide-mobile="1"] { display: none; }
  .bhsa-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useSaasSharedStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(SAAS_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = SAAS_STYLE_ELEMENT_ID;
    element.textContent = SAAS_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
