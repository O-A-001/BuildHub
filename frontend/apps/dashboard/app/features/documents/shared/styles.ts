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
// *** РАНГ АЗ `@buildhub/ui` МЕОЯД ***
// Ин файл дигар палитраи худро надорад: `documentColors`, `DOCUMENT_TONES` ва
// объектҳои style номҳои кӯҳнаи худро нигоҳ медоранд (то 30 файли воридкунанда
// бетағйир монанд), вале қимат аз `tokens.ts`-и умумӣ мехонанд. Ранг як ҷо иваз
// мешавад — ва дар тамоми маҳсулот.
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
export const documentColors = { ...bhColors } as const;

/** Оҳанги визуалӣ; ҳеҷ маънои доменӣ надорад — танҳо ранг. */
export type DocumentTone = BhTone;

export type DocumentToneStyle = (typeof BH_TONES)[BhTone];

export const DOCUMENT_TONES = BH_TONES;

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

/** Матни мошинӣ: рақами ҳуҷҷат, номи файл, `request_id`. */
export const monoStyle: CSSProperties = bhMonoStyle;

export const DOCUMENT_STYLE_ELEMENT_ID = "documents-shared-styles";

/**
 * CSS-и муштарак — қоидаҳои умумӣ (ҷадвал, скелет, фокус, диалог, grid-ҳо ва
 * табдили ҷадвал → корт дар ≤720px) аз `moduleCss("bhd")` меоянд; ин ҷо танҳо
 * қоидаҳои ХОСИ модул мемонанд.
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
 *
 * *** `.bhd-tabs-nav` ***
 * Банди чор зерсаҳифа аз `.bhd-tabs`/`.bhd-tab`-и умумӣ истифода мебарад; ин ҷо
 * танҳо истиноди дохили таб ҳамчун таб сохта мешавад (`<a>` на `<button>`).
 */
export const DOCUMENT_SHARED_CSS = `${moduleCss("bhd")}
/* танҳо қоидаҳои хоси модул — бо токенҳо */
.bhd-table-wrap { position: relative; }
.bhd-tabs a.bhd-tab { display: inline-flex; align-items: center; text-decoration: none; color: ${bhColors.textMuted}; }
.bhd-tabs a.bhd-tab:hover { color: ${bhColors.text}; text-decoration: none; }
.bhd-tabs a.bhd-tab[aria-current="page"] { color: ${bhColors.text}; }
.bhd-type-plate { display: inline-flex; align-items: center; max-width: 100%; padding: 1px 8px; border-radius: 4px; border: 1px solid ${bhColors.border}; background: ${bhColors.surfaceMuted}; color: ${bhColors.textStrong}; font-size: 12px; font-weight: 600; line-height: 18px; letter-spacing: 0.01em; overflow-wrap: anywhere; }
`;

/**
 * Варақаи муштаракро ЯК маротиба ба `document.head` ворид мекунад.
 *
 * Ҳамзамон CSS-и примитивҳои `@buildhub/ui` (`.bh-btn`, `.bh-panel`…) ворид
 * мешавад: ҳар компоненти модул, ки `bh-btn`-ро истифода мебарад, бе
 * вобастагӣ ба тартиби render услуби худро мегирад.
 */
export function useDocumentStyles(): void {
  useBhUiStyles();
  useInjectedStyles(DOCUMENT_STYLE_ELEMENT_ID, DOCUMENT_SHARED_CSS);
}
