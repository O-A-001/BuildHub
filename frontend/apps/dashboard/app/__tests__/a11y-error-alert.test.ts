// Муҳофизи СТАТИКӢ: ҳар хатои ДИНАМИКӢ бояд ЭЪЛОН шавад.
//
// *** МУШКИЛИ ВОҚЕӢ ***
// Дар `app/**` намунаи `{error && <div className="error">{error}</div>}` даҳҳо
// маротиба такрор мешавад. Барои корбари бино он кор мекунад — матни сурх пайдо
// мешавад. Барои корбари screen reader ҲЕҶ ЧИЗ рух намедиҳад: гиреҳи нав дар
// DOM пайдо шуд, вале дар ягон минтақаи зинда нест ва фокус ба он намеравад.
// Корбар тугмаи «Сабт»-ро пахш мекунад, ҷавоб намешунавад ва боз пахш мекунад.
//
// Ченкунӣ дар лаҳзаи сохтани ин гейт (`apps/**`, ба ғайри тестҳо):
//   49 ҷои хатои ДИНАМИКӢ, аз онҳо 24 БЕ ЭЪЛОН —
//   аз ҷумла `/login` (хатои воридшавӣ!), `/audit`, `/branches`, `/members`,
//   ҳамаи 12 саҳифаи `units/**` ва ҳар се диалоги `components/unit/ActionsPanel`.
//
// *** ЧАРО ДУ НАМУНА ҚАБУЛ МЕШАВАД, НА ЯК ***
// WCAG ду роҳи дурустро эътироф мекунад ва ҳарду дар ҳамин кодбазе истифода
// мешаванд:
//
//   1. `role="alert"` (ё `aria-live`) — барои хатои сатҳи САҲИФА/ФОРМА, ки
//      баъди амал пайдо мешавад ва фокус ба он намеравад;
//   2. `aria-describedby` — барои хатои сатҳи МАЙДОН: он ба худи майдон баста
//      мешавад ва ҳангоми фокус хонда мешавад (`InquiryForm`, `MortgageForm`,
//      `CrmDictionaryManager`). Барои чунин хато `role="alert"` НОДУРУСТ
//      мебуд: валидатсия дар ҳар зарбаи клавиша кор мекунад ва эълони зинда
//      хониши ҷориро мебурид.
//
// Гейт талаб мекунад, ки ЯКЕ аз ин ду бошад. Танҳо ранги сурх — не.
//
// *** ЧАРО СТАТИКӢ, НА E2E ***
// Хато танҳо дар ҳолати НОКОМӢ намоён мешавад: E2E бояд барои ҳар саҳифа
// нокомии сервериро сохта тавонад. Ин гейт бошад ҳар ҷои НАВ-ро бе ҳеҷ
// маълумот ва бе ҳеҷ рӯйхат фавран мебинад.

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const APP_ROOT = path.resolve(__dirname, "..");

/** Матни тэгро аз `<tag` то `>`-и мувозинашуда бармегардонад. */
function tagAt(source: string, start: number): { text: string; end: number } {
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
    else if (c === ">" && depth === 0) return { text: source.slice(start, i + 1), end: i + 1 };
  }
  return { text: source.slice(start, i), end: i };
}

/** Мазмуни унсур то тэги пӯшандаи ҳамноми он. */
function innerOf(source: string, tagName: string, from: number): string {
  const close = source.indexOf(`</${tagName}>`, from);
  return close === -1 ? "" : source.slice(from, close);
}

/**
 * Мазмуни ДИНАМИКӢ — қимати ҳолат, на матни статикии тарҷумашуда.
 *
 * ЧАРО `t(...)` истисно мешавад: `<p className="error">{t("…irreversible")}</p>`
 * дар диалогҳо ОГОҲИИ доимист, на хато. Он ҳамроҳи худи диалог намоён мешавад
 * ва аллакай тавассути `aria-describedby`-и диалог хонда мешавад; `role="alert"`
 * он ҷо эълони такрорӣ медод. Барои ҳамин шарт ба ИДЕНТИФИКАТОРи ҳолат баста
 * шудааст (`{error}`, `{saveError}`, `{err}`), на ба синфи `error`.
 */
const DYNAMIC = /\{\s*(?![tA-Z])[A-Za-z_$][\w$]*[Ee]rror\b|\{\s*error\b|\{\s*err\b/;

/** Синфи `error` ё ҳамтоёни модулии он (`bhf-error`, `crm-error`…). */
const ERROR_CLASS = /className=(?:"[^"]*\berror\b[^"]*"|\{[^}]*\berror\b[^}]*\})/;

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

/**
 * Идентификаторҳое, ки ба `aria-describedby` мерасанд — БО ЯК ЗИНАИ ГУЗАРИШ.
 *
 * `aria-describedby={describedBy}` дар якҷоягӣ бо
 * `const describedBy = [hintId, errorId].filter(…)` маънои онро дорад, ки
 * `errorId` ба майдон баста шудааст. Бе ин зина гейт намунаи ДУРУСТи
 * `InquiryForm`-ро ҳамчун камбудӣ эълон мекард ва моро ба «ислоҳ»-и нодуруст
 * (`role="alert"` дар ҳар зарбаи клавиша) тела медод.
 */
function describedByIds(source: string): Set<string> {
  const names = new Set<string>();
  for (const m of source.matchAll(
    /aria-describedby=\{?\s*(?:[A-Za-z_$][\w$]*\.)?([A-Za-z_$][\w$]*)/g
  )) {
    names.add(group(m, 1));
  }
  for (const name of Array.from(names)) {
    const declaration = new RegExp(
      `\\b(?:const|let|var)\\s+${name}\\s*(?::[^=]*)?=\\s*([\\s\\S]{0,600}?);`
    ).exec(source);
    if (declaration === null) continue;
    for (const id of group(declaration, 1).matchAll(/[A-Za-z_$][\w$]*/g)) names.add(id[0]);
  }
  return names;
}

interface Silent {
  file: string;
  line: number;
  tag: string;
}

function scan(): { silent: Silent[]; dynamic: number; files: number } {
  const silent: Silent[] = [];
  let dynamic = 0;
  const all = sources(APP_ROOT);
  for (const file of all) {
    const source = fs.readFileSync(file, "utf8");
    const described = describedByIds(source);
    for (const m of source.matchAll(/<([a-z][a-z0-9]*)(?=[\s/>])/g)) {
      const tagName = group(m, 1);
      const { text: tag, end } = tagAt(source, m.index);
      if (!ERROR_CLASS.test(tag)) continue;
      // Катаки ҷадвал минтақаи зинда шуда наметавонад — он сохтори ҷадвалро
      // мешиканад. Хатои сатрҳои ҷадвал дар ҷои дигар эълон мешавад.
      if (tagName === "td" || tagName === "th") continue;
      if (!DYNAMIC.test(innerOf(source, tagName, end))) continue;
      dynamic++;
      if (/\brole\s*=\s*["{]?\s*["']?alert/.test(tag)) continue;
      if (/\baria-live\s*=/.test(tag)) continue;
      const idMatch = /\bid=\{?\s*(?:`\$\{)?([A-Za-z_$][\w$]*)/.exec(tag);
      if (idMatch !== null && described.has(group(idMatch, 1))) continue;
      silent.push({
        file: path.relative(APP_ROOT, file).replace(/\\/g, "/"),
        line: source.slice(0, m.index).split("\n").length,
        tag: tagName,
      });
    }
  }
  return { silent, dynamic, files: all.length };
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

describe("хатои динамикӣ ба корбари screen reader мерасад", () => {
  it("ягон хатои динамикии БЕЭЪЛОН дар `app/**` нест", () => {
    const { silent } = scan();
    expect(
      silent.map((row) => `${row.file}:${row.line} <${row.tag}>`),
      "Хатои динамикӣ бе `role=\"alert\"` (ё `aria-live`, ё бастани " +
        "`aria-describedby` барои хатои сатҳи майдон) танҳо РАНГ аст: он дар " +
        "DOM пайдо мешавад, вале ҳеҷ гоҳ хонда намешавад. Ба худи ҳамон унсур " +
        '`role="alert"` илова кунед — ё, агар хато ба як майдони мушаххас ' +
        "тааллуқ дошта бошад, ба он `id` диҳед ва онро ба `aria-describedby`-и " +
        "ҳамон майдон васл намоед."
    ).toEqual([]);
  });

  // Муҳофиз аз «сабзи арзон». Сканер аз чор шарти пайдарпай иборат аст
  // (синфи `error`, мазмуни динамикӣ, тэги ғайри-`td`, набудани эълон) — агар
  // яке аз онҳо вайрон шавад, рӯйхат холӣ мешавад ва тести боло сабз мемонад,
  // дар ҳоле ки ҳеҷ чизро ҳимоя намекунад.
  it("сканер воқеан ҷойҳои хатои динамикиро мебинад", () => {
    const { dynamic, files } = scan();
    expect(files).toBeGreaterThan(200);
    // Дар лаҳзаи навиштани гейт 47 ҷои чунин буд; пас аз редизайн (2026-08)
    // аксари хатоҳо ба компонентҳои `*ErrorState` гузаштанд (ки худашон
    // `role="alert"` доранд) ва 30 ҷой монд. Ҳад 20 аст: гейт бояд ҳанӯз
    // воқеан чизе бинад, вале ҳар як муҳоҷирати дуруст онро сурх накунад.
    expect(dynamic).toBeGreaterThan(20);
  });
});
