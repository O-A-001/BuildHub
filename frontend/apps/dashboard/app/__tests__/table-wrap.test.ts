// Муҳофизи СТАТИКӢ: ҳеҷ `<table>` бе обёрткаи лағжанда набошад.
//
// *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
// `globals.css` ба ҳар ҷадвал `width: 100%` медиҳад, вале ин ҳадди БОЛОӢ нест:
// қуттии `table` ҳеҷ гоҳ аз паҳнои `min-content`-и худ танг намешавад. Дар
// viewport-и 390px ин маънои онро дорад, ки ТАМОМИ ҳуҷҷат ба тарафҳо мелағжад
// — на худи ҷадвал. Ҳалли қабулшуда ва ҳуҷҷатшудаи лоиҳа — обёрткаи
// `.table-wrap { overflow-x: auto }` (`globals.css:91`) ва ҳамтоёни модулии он
// (`.bhc-`, `.bhf-`, `.bhw-`… `-table-wrap`).
//
// ЧЕНКУНИИ ЗИНДА (Chromium, 390px, `isMobile: false`, ҳамон `globals.css`),
// ки ин мавҷро ба вуҷуд овард — `documentElement.scrollWidth`:
//   units/[unitId]/documents      534 -> 390  (зиёдатии 144px)
//   units/[unitId]/media          492 -> 390  (зиёдатии 102px)
//   projects/_shared/attachments  455 -> 390  (зиёдатии  65px)
//   website-settings/Domains      481 -> 390  (зиёдатии  91px)
//   public-content/ContentCms     403 -> 390  (зиёдатии  13px)
//
// *** ЧАРО ТЕСТИ СТАТИКӢ, НА E2E ***
// E2E танҳо роҳҳоеро мебинад, ки касе ба рӯйхат даровардааст, ва ҳамаи онҳо
// маълумоти зинда талаб мекунанд (ҷадвали ХОЛӢ ҳеҷ гоҳ намелағжад — маҳз ҳамин
// «сабзи бардурӯғ» аудити пешинро гумроҳ карда буд). Ин ҷо баръакс: ҳар
// ҷадвали НАВ, дар ҳар саҳифа, бе ҳеҷ маълумот ва бе ҳеҷ рӯйхат фавран дида
// мешавад.

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const APP_ROOT = path.resolve(__dirname, "..");

/**
 * `(protected)/settings/billing/**` дар ин мавҷ ба ихтиёри дигар аст ва
 * навиштан ба он манъ буд. Он ҷо ЯК ҷадвали беобёртка мондааст
 * (`invoices/page.tsx` — `.stack > table`); ин дар ҳисоботи мавҷ ҳамчун кори
 * ИҶРОНАШУДА сабт шудааст. Ҳадди тест барои ҳамаи файлҳои дигар ПАСТ
 * КАРДА НАШУДААСТ.
 */
const OUT_OF_SCOPE = path.join("(protected)", "settings", "billing");

/** Обёртка метавонад синф дошта бошад ё `overflow-x` дар услуби дохилӣ. */
const WRAPPER = /(table-wrap|overflowX\s*:\s*"auto"|overflow\s*:\s*"auto")/;

/**
 * Обёртка бо константаи номдор: `<div style={TABLE_WRAP}>`.
 *
 * Танҳо номро қабул кардан хатарнок мебуд — касе метавонист константаи
 * `WRAPPER`-и бе `overflow` созад ва тест бесадо сабз мешуд. Бинобар ин номи
 * константа дар ҲАМОН файл кушода мешавад ва `overflowX: "auto"`-и воқеӣ
 * талаб карда мешавад (намунаи зинда: `features/compliance/view.tsx`).
 */
function resolvesToScrollWrapper(source: string, context: string): boolean {
  for (const match of context.matchAll(/style=\{\s*([A-Za-z_$][\w$]*)\s*\}/g)) {
    const declaration = new RegExp(
      `\\b(?:const|let|var)\\s+${match[1]}\\b[^=]*=\\s*\\{[^}]*\\}`,
      "s"
    ).exec(source);
    if (declaration !== null && WRAPPER.test(declaration[0])) return true;
  }
  return false;
}

/** Чанд сатр боло аз `<table` барои ёфтани обёртка кофист. */
const LOOKBEHIND = 8;

function sources(dir: string, found: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "__probe__" || entry.name === "node_modules") {
        continue;
      }
      sources(full, found);
      continue;
    }
    if (entry.name.endsWith(".tsx")) found.push(full);
  }
  return found;
}

interface Bare {
  file: string;
  line: number;
}

function bareTables(): Bare[] {
  const bare: Bare[] = [];
  for (const file of sources(APP_ROOT)) {
    if (file.includes(OUT_OF_SCOPE)) continue;
    const source = fs.readFileSync(file, "utf8");
    const lines = source.split(/\r?\n/);
    lines.forEach((line, index) => {
      // Танҳо тэги ВОҚЕӢ, на ёдоварӣ дар шарҳ.
      if (!/^\s*<table(\s|>|$)/.test(line)) return;
      const context = lines.slice(Math.max(0, index - LOOKBEHIND), index).join("\n");
      if (WRAPPER.test(context)) return;
      if (resolvesToScrollWrapper(source, context)) return;
      bare.push({ file: path.relative(APP_ROOT, file).replace(/\\/g, "/"), line: index + 1 });
    });
  }
  return bare;
}

describe("ҳар ҷадвал обёрткаи лағжанда дорад", () => {
  it("ягон `<table>`-и беобёртка дар `app/**` нест", () => {
    const bare = bareTables();
    expect(
      bare.map((row) => `${row.file}:${row.line}`),
      "Ҷадвали беобёртка дар viewport-и 390px тамоми ҳуҷҷатро ба тарафҳо " +
        "мелағжонад, зеро қуттии `table` аз `min-content`-и худ танг намешавад. " +
        "Онро ба `<div className=\"table-wrap\">` (ё обёрткаи модулии худи " +
        "модул — `.bhc-table-wrap`, `.bhf-table-wrap`…) печонед."
    ).toEqual([]);
  });

  // Муҳофиз аз «сабзи арзон»: агар сканер худаш вайрон шавад ва ҳеҷ ҷадвал
  // наёбад, тести боло ҳам сабз мемонад ва ҳеҷ чизро ҳимоя намекунад.
  it("сканер воқеан ҷадвалҳоро мебинад", () => {
    const files = sources(APP_ROOT);
    const tables = files.reduce((total, file) => {
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      return total + lines.filter((line) => /^\s*<table(\s|>|$)/.test(line)).length;
    }, 0);
    expect(files.length).toBeGreaterThan(200);
    expect(tables).toBeGreaterThan(50);
  });
});
