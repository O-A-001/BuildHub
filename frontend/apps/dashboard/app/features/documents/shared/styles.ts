"use client";

// Токенҳои услуб ва CSS-и муштараки МАРКАЗИ ҲУҶҶАТ (Phase 13).
//
// *** ЧАРО МАҲЗ `bhd-` ***
// `bhc-` (construction ва customers — ду соҳиб), `bhw-` (workforce ва
// warehouse — низ ду соҳиб), `bhp-`, `bhe-`, `bhf-` (finance), `bhx-`
// (executive), `bhsa-` (saas) ва `bhin-` (integrations) аллакай банданд.
// `bhd-` (BuildHub Documents) бо ҳеҷ яке аз онҳо бархӯрд намекунад ва префикси
// ЯГОНАи ин домен аст — ҳар синфи нави ин модул маҳз бо он сар мешавад.
//
// ҚОИДА (§28): ранг ҳеҷ гоҳ ягона ҳомили маъно нест — ҳар оҳанг ҷуфти худро
// дар МАТН дорад. Коди ношинос ба `"neutral"` меафтад, яъне ҳолати нави
// backend саҳифаро намешиканад.
//
// *** ЧАРО КИТОБХОНАИ ДИАГРАММА НЕСТ ***
// Дар ин модул ҳеҷ диаграммаи китобхонавӣ вуҷуд надорад. Ҳамаи нишондиҳандаҳо
// ё МАТНанд, ё сутунчаи SVG-и худӣ бо ҷадвали ҲАТМИИ ҳамроҳ — ҳамон қоидаи
// Phase 10–12: рақаме, ки танҳо дар расм ҳаст, барои screen reader вуҷуд
// надорад.

import { useEffect } from "react";
import type { CSSProperties } from "react";

// --- рангҳои асосӣ (ҳамон палитраи `globals.css`) ----------------------------
export const documentColors = {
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
export type DocumentTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface DocumentToneStyle {
  background: string;
  color: string;
  border: string;
  dot: string;
}

export const DOCUMENT_TONES: Readonly<Record<DocumentTone, DocumentToneStyle>> = {
  neutral: { background: "#f1f5f9", color: "#334155", border: "#cbd5e1", dot: "#64748b" },
  info: { background: "#dbeafe", color: "#1e40af", border: "#bfdbfe", dot: "#2563eb" },
  success: { background: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  warning: { background: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  danger: { background: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
};

/**
 * Оҳанги ҳолати ДЕЛЕГАТСИЯ.
 *
 * `scheduled` `info` аст, на `success`: делегатсияи фаъоли моҳи оянда ҳанӯз
 * ҳеҷ супоришро намекӯчонад ва ранги «ҳама чиз кор мекунад» дурӯғ мебуд.
 * `expired` `neutral` аст (ҳодисаи планшуда), `revoked` — `warning`: он қарори
 * фаврии одам аст ва одатан пас аз ҳодиса меояд.
 */
export const DELEGATION_STATE_TONES: Readonly<Record<string, DocumentTone>> = {
  live: "success",
  scheduled: "info",
  expired: "neutral",
  revoked: "warning",
};

/** Оҳангро аз харита мегирад; коди ношинос -> `fallback`. */
export function documentToneFromMap(
  map: Readonly<Record<string, DocumentTone>>,
  code: string | null | undefined,
  fallback: DocumentTone = "neutral"
): DocumentTone {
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
  border: `1px solid ${documentColors.border}`,
  borderRadius: 12,
  background: documentColors.surface,
  padding: 20,
};

/** `globals.css` ба ҳамаи `input` бари 100% медиҳад — checkbox барқарор шавад. */
export const checkboxStyle: CSSProperties = {
  width: 16,
  height: 16,
  minWidth: 16,
  padding: 0,
  margin: 0,
  accentColor: documentColors.accent,
};

/** Матни мошинӣ: рақами ҳуҷҷат, номи файл, `request_id`. */
export const monoStyle: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: 12,
};

export const DOCUMENT_STYLE_ELEMENT_ID = "documents-shared-styles";

/**
 * CSS-и муштарак — танҳо он чизе, ки бо `style`-и inline имконнопазир аст:
 * media query, keyframes ва `::backdrop`. Префикси `bhd-`.
 *
 * Ҷадвал дар экрани танг ба КОРТ табдил меёбад: феҳристи ҳуҷҷат нӯҳ сутун
 * дорад ва дар телефон ба рост мебаромад — маҳз ҳамон ҷадвале, ки корбар аз
 * объект мехонад.
 *
 * *** ЧАРО `.bhd-table-wrap` ҲАМ `position: relative` ДОРАД ***
 * Обёртка ҷадвалро дуруст мегирифт (`overflow-x: auto`), вале дар 768px
 * саҳифа ҳанӯз 142px мелағжид. Ченкунии зинда айбдорро нишон дод: `<th>`-и
 * сутуни охирин («Кушодан») матни ТАНҲО-БАРОИ-ЭКРАНХОН дорад, ки
 * `position: absolute` аст. Ҳеҷ гузаштаи ҷойгиршуда набуд, бинобар ин қуттии
 * дарбаргирандаи он ХУДИ САҲИФА мешуд: он аз обёрткаи ғелонанда БЕРУН
 * мепарид ва дар x=909 меистод, ҳол он ки viewport 768px буд. Барои чунин
 * унсур `overflow-x: auto` умуман амал намекунад — вай дигар «дохили»
 * обёртка нест.
 *
 * `position: relative` обёрткаро ба қуттии дарбаргиранда табдил медиҳад:
 * ҳамон матн акнун дар минтақаи ғелондашаванда мемонад. Ин на як `<th>`,
 * балки ҲАР унсури `absolute`-и дохили ҷадвалро (масалан `<caption>`) як бор
 * мебандад.
 *
 * ЧЕНКУНИИ ЗИНДА (`document.documentElement.scrollWidth` дар 768px):
 *   /documents  910 -> 768
 */
export const DOCUMENT_SHARED_CSS = `
.bhd-table-wrap { overflow-x: auto; position: relative; }
.bhd-table { width: 100%; border-collapse: collapse; }
.bhd-table th, .bhd-table td { vertical-align: top; }
.bhd-table th { white-space: nowrap; text-align: left; }
.bhd-cell-label { display: none; }
.bhd-skeleton { display: block; height: 12px; border-radius: 6px; background: #e2e8f0; animation: bhd-pulse 1.4s ease-in-out infinite; }
@keyframes bhd-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) { .bhd-skeleton { animation: none; } }
.bhd-focusable:focus-visible, .bhd-table button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.bhd-dialog::backdrop { background: rgba(15,23,42,0.45); }
.bhd-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.bhd-groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
.bhd-bar-row { display: grid; grid-template-columns: minmax(110px, 1fr) minmax(0, 3fr) auto; gap: 10px; align-items: center; }
@media (max-width: 720px) {
  .bhd-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .bhd-table, .bhd-table tbody, .bhd-table tr, .bhd-table td { display: block; width: 100%; }
  .bhd-table tr { border: 1px solid #e5e7eb; border-radius: 10px; background: #fff; margin-bottom: 10px; }
  .bhd-table td { border-bottom: 1px solid #f1f5f9; display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; }
  .bhd-table tr td:last-child { border-bottom: 0; }
  .bhd-table td[data-hide-mobile="1"] { display: none; }
  .bhd-cell-label { display: block; color: #64748b; font-size: 12px; font-weight: 600; flex: 0 0 auto; }
  .bhd-bar-row { grid-template-columns: 1fr; }
}
`;

/** Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад. */
export function useDocumentStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(DOCUMENT_STYLE_ELEMENT_ID) !== null) return;
    const element = document.createElement("style");
    element.id = DOCUMENT_STYLE_ELEMENT_ID;
    element.textContent = DOCUMENT_SHARED_CSS;
    document.head.appendChild(element);
  }, []);
}
