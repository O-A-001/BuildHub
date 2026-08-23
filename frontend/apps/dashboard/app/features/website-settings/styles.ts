"use client";

// Варақаи муштараки оилаи САЙТИ ОММАВӢ дар dashboard: танзимоти сомона,
// саҳифаи асосӣ (CMS), мазмун, профилҳои оммавии лоиҳа/бино/объект, офисҳо.
//
// *** ЧАРО ЯК ФАЙЛ БАРОИ ШАШ МОДУЛ ***
// Ҳамаи ин модулҳо як домен (`public_site`) ва як намуди экран доранд —
// формаи дароз бо бахшҳо, рӯйхати тартибшаванда, ҷадвали хурд. То ин мавҷ ҳар
// яке `panel`/`field`/`input`-и худро бо рангҳои сахткодшуда дошт. Акнун
// қоидаҳои умумӣ аз `moduleCss("bhcms")` (ҷадвал → корт, скелет, табҳо) ва
// чанд қоидаи хоси форма ин ҷо як бор навишта мешаванд.
//
// Префикс `bhcms-`; `useInjectedStyles` идемпотент аст, бинобар ин ҳар модул
// ҳамин hook-ро худаш даъват мекунад ва варақа як маротиба ворид мешавад.

import type { CSSProperties } from "react";
import { bhColors, bhRadius, moduleCss, panelStyle, useInjectedStyles } from "@buildhub/ui";

export const PUBLIC_SITE_STYLE_ELEMENT_ID = "cms-shared-styles";

export const PUBLIC_SITE_CSS = `${moduleCss("bhcms")}
/* майдони форма: тамғаи 13px/600 графит; худи назорат вазни муқаррарӣ мегирад */
.bhcms-field { display: grid; gap: 6px; min-width: 0; font-size: 13px; font-weight: 600; line-height: 18px; color: ${bhColors.textStrong}; }
.bhcms-field input, .bhcms-field select, .bhcms-field textarea { font-weight: 400; font-size: 14px; color: ${bhColors.text}; }
.bhcms-field small, .bhcms-field .bhcms-hint { font-weight: 400; font-size: 12px; line-height: 16px; color: ${bhColors.textMuted}; }
.bhcms-field code { font-weight: 400; }
.bhcms-check { display: flex; gap: 8px; align-items: center; min-height: 36px; font-size: 14px; font-weight: 400; color: ${bhColors.text}; }
.bhcms-check input[type="checkbox"] { flex: 0 0 auto; }
.bhcms-fieldset { border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surfaceMuted}; padding: 12px 14px 14px; margin: 0; display: grid; gap: 12px; min-width: 0; }
.bhcms-fieldset > legend { padding: 0 6px; font-size: 13px; font-weight: 600; color: ${bhColors.textStrong}; }
/* рӯйхати тартибшаванда (бахшҳо, галерея, имкониятҳо, ҳуҷҷатҳо, офисҳо) */
.bhcms-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.bhcms-item { border: 1px solid ${bhColors.border}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; padding: 12px 14px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; min-width: 0; }
.bhcms-item-index { width: 28px; height: 28px; border-radius: ${bhRadius.md}px; background: ${bhColors.surfaceSunken}; color: ${bhColors.textStrong}; display: grid; place-items: center; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; flex: 0 0 auto; }
/* ёддошти ҳолат — тасмаи 3px дар чап; маъно аз матн ва data-kind */
.bhcms-note { margin: 0; border: 1px solid ${bhColors.border}; border-left: 3px solid ${bhColors.warning}; border-radius: ${bhRadius.lg}px; background: ${bhColors.surface}; padding: 10px 14px; font-size: 13px; color: ${bhColors.text}; }
.bhcms-note[data-kind="danger"] { border-left-color: ${bhColors.danger}; }
.bhcms-note[data-kind="success"] { border-left-color: ${bhColors.positive}; }
.bhcms-note[data-kind="info"] { border-left-color: ${bhColors.info}; }
.bhcms-note code { word-break: break-all; }
.bhcms-toolbar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.bhcms-section-title { margin: 0; font-size: 15px; font-weight: 600; color: ${bhColors.text}; }
.bhcms-subtitle { margin: 0; font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: ${bhColors.textMuted}; }
.bhcms-section-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.bhcms-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; }
.bhcms-form-grid > .bhcms-span { grid-column: 1 / -1; }
.bhcms-mono { font-family: ui-monospace, "Cascadia Mono", "SFMono-Regular", Menlo, Consolas, monospace; font-size: 12px; background: ${bhColors.codeSurface}; color: ${bhColors.code}; border-radius: ${bhRadius.sm}px; padding: 1px 5px; word-break: break-all; }
`;

/** Варақаи оилаи сайти оммавиро ЯК маротиба ворид мекунад. */
export function usePublicSiteStyles(): void {
  useInjectedStyles(PUBLIC_SITE_STYLE_ELEMENT_ID, PUBLIC_SITE_CSS);
}

/** Панели бахш — ҳамон `panelStyle`-и системаи дизайн. */
export const cmsPanel: CSSProperties = panelStyle;

/** Чаҳорчӯбаи майдон — танҳо чидан; типография аз `.bhcms-field` меояд. */
export const cmsField: CSSProperties = { display: "grid", gap: 6, minWidth: 0 };
