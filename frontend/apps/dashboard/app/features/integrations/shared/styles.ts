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
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const integrationColors = {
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
  code: "#0f172a",
  codeSurface: "#f1f5f9",
} as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type IntegrationTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface IntegrationToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const INTEGRATION_TONES: Readonly<Record<IntegrationTone, IntegrationToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
};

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
  if (!code) return fallback;
  return map[code] ?? fallback;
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
  border: `1px solid ${integrationColors.border}`,
  borderRadius: 12,
  background: integrationColors.surface,
  padding: 20,
};

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: integrationColors.accent,
};

/** Матни мошинӣ: код, префикс, роҳи API. */
export const monoStyle: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: 12,
};

export const INTEGRATION_STYLE_ELEMENT_ID = "integrations-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`. Префикси `bhin-`.
 *
 * Ҷадвал дар экрани танг ба КОРТ табдил меёбад: маъмур журнали таҳвилро
 * аксаран аз телефон мекушояд (ҳодиса шаб рух медиҳад) ва ҷадвали ба рост
 * баромада онро бекор мекард.
 */
export const INTEGRATION_SHARED_CSS = `
.bhin-table-wrap { overflow-x: auto; }
.bhin-table { width: 100%; border-collapse: collapse; }
.bhin-table th, .bhin-table td { vertical-align: top; }
.bhin-table th { white-space: nowrap; text-align: left; }
.bhin-cell-label { display: none; }
.bhin-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhin-pulse 1.4s ease-in-out infinite; }
@keyframes bhin-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhin-skeleton { animation: none; } }
.bhin-focusable:focus-visible, .bhin-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhin-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhin-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.bhin-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
.bhin-code { display: block; overflow-x: auto; white-space: pre; padding: 12px 14px; border-radius: 10px; background: #f1f5f9; color: #0f172a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.6; }
.bhin-scroll { max-height: 320px; overflow-y: auto; border: 1px solid #e5e7eb; border-radius: 10px; padding: 8px 10px; }
.bhin-chart-row { display: grid; grid-template-columns: minmax(90px, 1fr) minmax(0, 3fr) auto; gap: 10px; align-items: center; }
@media (max-width: 720px) {
  .bhin-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhin-table, .bhin-table tbody, .bhin-table tr, .bhin-table td { display: block; width: 100%; }
  .bhin-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhin-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhin-table tr td:last-child { border-bottom: 0; }
  .bhin-table td[data-hide-mobile="1"] { display: none; }
  .bhin-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
  .bhin-chart-row { grid-template-columns: 1fr; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useIntegrationStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(INTEGRATION_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = INTEGRATION_STYLE_ELEMENT_ID;
    element.textContent = INTEGRATION_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
