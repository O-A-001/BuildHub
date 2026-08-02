// Муҳофизати drift: шакли фикстураи саҳифаи тафсилот ва ҷавоби ВОҚЕИИ backend.
//
// ЧАРО ИН ТЕСТ ВУҶУД ДОРАД:
//   `_fixtures.ts` даъво мекунад «шакл АЙНАН ҳамонест, ки backend
//   бармегардонад», вале то ҳол ин танҳо ШАРҲ буд. Дар амал фикстура ду
//   калиди воқеиро надошт — `finishing_label` ва `orientation_label` — маҳз
//   он ду, ки UI бояд ба ҷои рамзи хом нишон диҳад. Дар натиҷа ҳеҷ як аз 26
//   тести саҳифа камбудии «рамзи ХОМи enum дар саҳифа» -ро дида наметавонист:
//   фикстура худаш барчаспро надошт.
//
//   Акнун манбаи ҳақиқат худи BACKEND аст: тест файли Python-ро МЕХОНАД (бе
//   иҷро, бе import) ва рӯйхати калидҳоро мегирад. Илова/ҳазфи майдон дар
//   `DETAIL_FIELDS` бе навсозии фикстура CI-ро сурх мекунад.
//
// ЧАРО ФИКСТУРА КОФИСТ, то ТИП низ санҷида шавад:
//   `makeDetail()` бо `ApartmentDetail` типгузорӣ шудааст ва литерали объект
//   аст. TypeScript майдони ИЛОВАГӢ-ро (excess property) хато мекунад ва
//   майдони НОРАСАРО низ. Пас маҷмӯи калидҳои фикстура ба маҷмӯи майдонҳои
//   ҳатмии тип БАРОБАР аст, ва муқоисаи фикстура бо `DETAIL_FIELDS` ҳамзамон
//   дурустии типро исбот мекунад.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { makeDetail, makeSimilar } from "./_fixtures";

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * Решаи repository.
 *
 * Роҳ: `__tests__` -> `apartment-detail` -> `features` -> `app` ->
 * `public-site` -> `apps` -> `frontend` -> реша (ҳафт зина боло).
 */
const REPO_ROOT = join(HERE, "..", "..", "..", "..", "..", "..", "..");

const PUBLIC_DETAIL_PY = join(REPO_ROOT, "backend", "apps", "properties", "public_detail.py");
const PUBLIC_CATALOG_PY = join(REPO_ROOT, "backend", "apps", "properties", "public_catalog.py");

const detailSource = readFileSync(PUBLIC_DETAIL_PY, "utf8");
const catalogSource = readFileSync(PUBLIC_CATALOG_PY, "utf8");

/**
 * Мазмуни як `tuple`-и доимии Python: `NAME: tuple[str, ...] = ( "a", "b" )`.
 *
 * Танҳо сатрҳои дохили ҳамон қавс гирифта мешаванд — шарҳҳои `#` сарфи назар
 * мешаванд, зеро онҳо берун аз қуотаҳоянд.
 */
function pythonTuple(source: string, name: string): string[] {
  const anchor = source.indexOf(`${name}: tuple[str, ...] = (`);
  if (anchor === -1) throw new Error(`«${name}» дар манбаи Python ёфт нашуд.`);
  const open = source.indexOf("(", anchor);
  const close = source.indexOf(")", open);
  if (open === -1 || close === -1) throw new Error(`Қавси «${name}» хонда нашуд.`);
  const body = source.slice(open + 1, close);
  return Array.from(body.matchAll(/"([a-z_][a-z0-9_]*)"/g)).map((match) => match[1] ?? "");
}

describe("қарордоди саҳифаи тафсилот бо backend", () => {
  it("self-check: ҳарду манбаи Python воқеан хонда шуданд", () => {
    expect(detailSource.length).toBeGreaterThan(1000);
    expect(catalogSource.length).toBeGreaterThan(1000);
  });

  it("self-check: рӯйхати калидҳо аз Python воқеан таҳлил шуд", () => {
    // Агар таҳлил хомӯшона рӯйхати холӣ медод, ҳамаи муқоисаҳои поён «мегузаштанд».
    expect(pythonTuple(detailSource, "DETAIL_FIELDS").length).toBeGreaterThan(40);
    expect(pythonTuple(catalogSource, "CARD_FIELDS").length).toBeGreaterThan(30);
  });

  it("фикстура АЙНАН калидҳои DETAIL_FIELDS-и backend-ро дорад", () => {
    const backend = pythonTuple(detailSource, "DETAIL_FIELDS").sort();
    const fixture = Object.keys(makeDetail()).sort();
    expect(fixture).toEqual(backend);
  });

  it("барчаспҳои enum дар қарордод ҳастанд — на танҳо рамзи хом", () => {
    const backend = pythonTuple(detailSource, "DETAIL_FIELDS");
    for (const field of ["finishing", "finishing_label", "orientation", "orientation_label"]) {
      expect(backend).toContain(field);
    }
    const fixture = makeDetail();
    expect(fixture.finishing_label).not.toBe(fixture.finishing);
    expect(fixture.orientation_label).not.toBe(fixture.orientation);
  });

  it("корти «монанд» зермаҷмӯи CARD_FIELDS аст (backend ҳамон build_card-ро медиҳад)", () => {
    const card = new Set(pythonTuple(catalogSource, "CARD_FIELDS"));
    const unknown = Object.keys(makeSimilar()).filter((key) => !card.has(key));
    expect(unknown).toEqual([]);
  });
});
