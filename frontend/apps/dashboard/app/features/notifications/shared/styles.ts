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
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const notificationColors = {
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  border: "#e5e7eb",
  borderStrong: "#cbd5e1",
  text: "#0f172a",
  textMuted: "#64748b",
  accent: "#2563eb",
  danger: "#b91c1c",
  positive: "#15803d",
} as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type NotificationTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface NotificationToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const NOTIFICATION_TONES: Readonly<Record<NotificationTone, NotificationToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
};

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
  if (!code) return fallback;
  return map[code] ?? fallback;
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
  border: `1px solid ${notificationColors.border}`,
  borderRadius: 12,
  background: notificationColors.surface,
  padding: 20,
};

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: notificationColors.accent,
};

/** Матни мошинӣ: навъи рӯйдод, `request_id`, номи provider. */
export const monoStyle: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: 12,
};

export const NOTIFICATION_STYLE_ELEMENT_ID = "notifications-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query ва keyframes. Префикси `bhm-`.
 *
 * Ҷадвал дар экрани танг ба КОРТ табдил меёбад: рӯйхати огоҳинома панҷ сутун
 * дорад ва дар телефон ба рост мебаромад.
 */
export const NOTIFICATION_SHARED_CSS = `
.bhm-table-wrap { overflow-x: auto; }
.bhm-table { width: 100%; border-collapse: collapse; }
.bhm-table th, .bhm-table td { vertical-align: top; }
.bhm-table th { white-space: nowrap; text-align: left; }
.bhm-cell-label { display: none; }
.bhm-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhm-pulse 1.4s ease-in-out infinite; }
@keyframes bhm-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhm-skeleton { animation: none; } }
.bhm-focusable:focus-visible, .bhm-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhm-channels { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.bhm-bell { display: inline-flex; align-items: center; gap: 6px; }
.bhm-bell-count { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; background: #2563eb; color: #fff; font-size: 12px; font-weight: 700; }
@media (max-width: 720px) {
  .bhm-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhm-table, .bhm-table tbody, .bhm-table tr, .bhm-table td { display: block; width: 100%; }
  .bhm-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhm-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhm-table tr td:last-child { border-bottom: 0; }
  .bhm-table td[data-hide-mobile="1"] { display: none; }
  .bhm-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useNotificationStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(NOTIFICATION_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = NOTIFICATION_STYLE_ELEMENT_ID;
    element.textContent = NOTIFICATION_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
