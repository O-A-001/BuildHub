// Муҳофизи СТАТИКӢ: услуби inline набояд ҳадафи ламсро дубора хурд кунад.
//
// *** ЧАРО ИН ГЕЙТ ДАР ПАҲЛӮИ ИСЛОҲИ CSS ЛОЗИМ АСТ ***
// Ҳадафи ламс дар `globals.css` баста шуд: дар `@media (max-width: 900px),
// (pointer: coarse)` ҳар `button`/`input`/`select`/`textarea` каф 44px мегирад
// ва `checkbox`/`radio` — 24px (ҳадди ҳатмии WCAG 2.5.8 AA).
//
// Вале услуби inline аз ҲАР қоидаи CSS бартарӣ дорад. Дар лаҳзаи сохтани ин
// гейт дар `app/**` 23 ҷои чунин буд:
//
//   style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
//
// (`crm/settings/*`, `crm/imports/*`, `construction/*`, `units/page.tsx`,
// `workforce/shifts/page.tsx` ва ғ.). Онҳо худ як «ислоҳ»-и такрорӣ буданд —
// муаллифон `width: 100%`-и қоидаи умумии `input`-ро мебастанд — вале дар
// натиҷа ҳадафи ламс дар телефон АБАДӢ 16×16 мемонд ва ҳеҷ media query ба он
// намерасид. Ҳоло андоза дар як ҷои CSS эълон мешавад, услубҳои inline
// бардошта шудаанд, ва ин гейт бозгашти онҳоро мебандад.
//
// *** ЧАРО ҲАДДИ 24, НА 44 ***
// Барои `checkbox`/`radio` худи қуттӣ ҳам намуд ва ҳам ҳадаф аст — 44×44
// мураббаи азим месохт. 24×24 талаботи ҲАТМИИ WCAG 2.5.8 (AA); 44×44 сатҳи
// AAA (2.5.5) мебошад ва барои ин ду навъ ба даст НАЁМАДААСТ. Ҳадафи васеътар
// аз `<label>`-и печонанда меояд. Барои ҳамаи навъҳои дигар (`button`,
// `input[type=text]`, `select`, `textarea`) каф маҳз 44px аст ва он бо
// ченкунии ВОҚЕИИ қуттӣ дар `e2e/core/touch-targets.spec.ts` санҷида мешавад.

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const APP_ROOT = path.resolve(__dirname, "..");

/** Ҳадди ҳатмии WCAG 2.5.8 (AA) барои қуттии интихоб. */
const CHECKBOX_FLOOR = 24;

/** Ҳадди ламс барои ҳар унсури дигари идоракунӣ. */
const CONTROL_FLOOR = 44;

function tagAt(source: string, start: number): string {
  let depth = 0;
  let quote: string | null = null;
  let i = start;
  for (; i < source.length; i++) {
    const c = source[i];
    if (quote !== null) {
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === ">" && depth === 0) return source.slice(start, i + 1);
  }
  return source.slice(start, i);
}

function sources(dir: string, found: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["__tests__", "__probe__", "node_modules"].includes(entry.name)) continue;
      sources(full, found);
      continue;
    }
    if (entry.name.endsWith(".tsx")) found.push(full);
  }
  return found;
}

/** `width: 16` / `minHeight: 30` — танҳо қимати РАҚАМИИ px-и inline. */
const SIZE = /\b(width|height|minWidth|minHeight)\s*:\s*(\d+)\s*[,}]/g;

interface Shrunk {
  file: string;
  line: number;
  what: string;
}

/**
 * Гурӯҳи regex-и ҲАТМӢ.
 *
 * `noUncheckedIndexedAccess` ҳар `match[1]`-ро `string | undefined` мешуморад
 * — ва ин дуруст аст. Ин ҷо набудани гурӯҳ маънои онро дорад, ки худи намуна
 * иваз шудааст, яъне САНҶАНДА вайрон аст, на коди санҷидашаванда. Бинобар ин
 * хатои ошкор, на `??` бо қимати холӣ: қимати холӣ гейтро бесадо кӯр мекард.
 */
function group(match: RegExpMatchArray, index: number): string {
  const value = match[index];
  if (value === undefined) {
    throw new Error(`гурӯҳи ${index} дар мутобиқати «${match[0]}» нест`);
  }
  return value;
}

function scan(): { shrunk: Shrunk[]; controls: number; files: number } {
  const shrunk: Shrunk[] = [];
  let controls = 0;
  const all = sources(APP_ROOT);
  for (const file of all) {
    const source = fs.readFileSync(file, "utf8");
    const rel = path.relative(APP_ROOT, file).replace(/\\/g, "/");
    for (const m of source.matchAll(/<(input|button|select|textarea)(?=[\s/>])/g)) {
      const tag = tagAt(source, m.index);
      const type = /type=\{?["']?([a-z]+)/.exec(tag);
      const element = group(m, 1);
      const kind = element === "input" ? (type?.[1] ?? "text") : element;
      // `hidden` қуттӣ надорад ва ҳадафи ламс ҳам.
      if (kind === "hidden") continue;
      controls++;
      const style = /style=\{\{([\s\S]*?)\}\}/.exec(tag);
      if (style === null) continue;
      // *** ИСТИСНОИ ЯГОНА: унсури БАНАФСАРА ноаён ***
      // Намунаи `<label htmlFor>` + `<input type="file">`-и 1×1 бо
      // `opacity: 0` (`features/field/shared/media.tsx`) ҳадафи ламсро
      // ВАЙРОН НАМЕКУНАД: худи input умуман дида намешавад ва ламс ба
      // `<label class="bhfl-btn bhfl-touch">`-и 48px меафтад. Талаби 44px аз
      // input-и ноаён танҳо ба он мебурд, ки касе онро намоён кунад — яъне
      // ислоҳи бадтар аз мушкил. `opacity: 0` шарти дақиқ аст: он маҳз
      // «дида намешавад, вале фокус мегирад»-ро ифода мекунад.
      const declarations = group(style, 1);
      if (/\bopacity\s*:\s*0\b/.test(declarations)) continue;
      const floor = kind === "checkbox" || kind === "radio" ? CHECKBOX_FLOOR : CONTROL_FLOOR;
      for (const size of declarations.matchAll(SIZE)) {
        // `width`/`minWidth` барои унсури дарози форма маъно надорад — майдони
        // матн ҳарчанд танг бошад ҳам, БАЛАНДИИ он ҳадафи ламсро муайян
        // мекунад. Барои қуттии интихоб бошад ҳарду ченак муҳиманд, зеро он
        // мураббаъ аст.
        const property = group(size, 1);
        const widthOnly = property === "width" || property === "minWidth";
        if (widthOnly && floor === CONTROL_FLOOR) continue;
        const pixels = Number(group(size, 2));
        if (pixels >= floor) continue;
        shrunk.push({
          file: rel,
          line: source.slice(0, m.index).split("\n").length,
          what: `<${element}${element === "input" ? ` type=${kind}` : ""}> ${property}: ${pixels}`,
        });
      }
    }
  }
  return { shrunk, controls, files: all.length };
}

describe("услуби inline ҳадафи ламсро намебандад", () => {
  it("ягон унсури идоракунӣ бо андозаи inline-и зери ҳад нест", () => {
    const { shrunk } = scan();
    expect(
      shrunk.map((row) => `${row.file}:${row.line} ${row.what}`),
      `Услуби inline аз ҳар қоидаи CSS бартарӣ дорад, бинобар ин чунин андоза ` +
        `media query-и «ҳадафи ламс»-и \`globals.css\`-ро ПУРРА бекор мекунад ва ` +
        `ҳадаф дар телефон ҳамон қадар хурд мемонад. Андозаро аз JSX бардоред — ` +
        `\`globals.css\` барои \`checkbox\`/\`radio\` аллакай 16px (муш) ва ` +
        `${CHECKBOX_FLOOR}px (ламс) медиҳад, барои дигарон каф ${CONTROL_FLOOR}px.`
    ).toEqual([]);
  });

  it("сканер воқеан унсурҳои идоракуниро мебинад", () => {
    const { controls, files } = scan();
    expect(files).toBeGreaterThan(200);
    // Дар лаҳзаи навиштани гейт ~1600 унсури идоракунӣ буд.
    expect(controls).toBeGreaterThan(800);
  });
});
