// Ҳар калиди харитаи `CNT` бояд дар ҳар се забон тарҷума дошта бошад.
//
// ЧАРО ЛУҒАТ АЗ ФАЙЛ ХОНДА МЕШАВАД, НА АЗ `@buildhub/i18n`
// -------------------------------------------------------
// Namespace-и `public.content.*` дар `packages/i18n/src/public/content.ts`
// зиндагӣ мекунад, вале ҷамъбасти он (`public/index.ts` ва `src/index.ts`)
// файлҳои МУШТАРАКИ чанд фазаанд ва Phase 4.12 онҳоро дахл намекунад — ду
// сатри васлкунӣ ба orchestrator дода шудааст.
//
// Агар ин тест `translate()`-ро истифода мебурд, он то қадами васлкунӣ сурх
// мемонд ва «сурхи доимӣ» одатан хомӯш карда мешавад — яъне муҳофиз нест
// мешуд. Ба ҷои он худи манбаи ҳақиқат хонда мешавад: тест ҳозир ҳам кор
// мекунад ва ҳар калиди фаромӯшшударо мегирад. Ҳамон роҳи
// `lib/__tests__/apartmentQueryContract.test.ts`.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { CNT, sectionMetaKey, sectionSubtitleKey, sectionTitleKey, sortKey } from "../messages";
import { CONTENT_SORTS } from "../types";

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE = readFileSync(
  join(HERE, "..", "..", "..", "..", "..", "..", "packages", "i18n", "src", "public", "content.ts"),
  "utf8",
);

/** Ҳамаи калидҳое, ки дар файли луғат воқеан эълон шудаанд. */
const DECLARED = new Set(
  [...SOURCE.matchAll(/"(public\.content\.[a-zA-Z0-9._]+)"\s*:/g)].map((match) => match[1]!),
);

/** Шумораи такрори як калид — бояд маҳз се бошад (tg, ru, en). */
function occurrences(key: string): number {
  return SOURCE.split(`"${key}":`).length - 1;
}

describe("content message map", () => {
  it.each(Object.entries(CNT))("declares %s -> %s in the dictionary", (_name, key) => {
    expect(DECLARED.has(key), `калиди «${key}» дар луғат нест`).toBe(true);
  });

  it.each(Object.entries(CNT))("translates %s -> %s into all three locales", (_name, key) => {
    expect(occurrences(key), `калиди «${key}» дар се забон нест`).toBe(3);
  });

  it("uses the public.content prefix everywhere", () => {
    for (const key of Object.values(CNT)) {
      expect(key.startsWith("public.content.")).toBe(true);
    }
  });

  it("maps no key twice under two different names", () => {
    const values = Object.values(CNT);
    expect(new Set(values).size).toBe(values.length);
  });

  it.each(["news", "blog", "faq", "promotions"] as const)(
    "has a title, subtitle and meta key for %s",
    (section) => {
      for (const key of [
        sectionTitleKey(section),
        sectionSubtitleKey(section),
        sectionMetaKey(section),
      ]) {
        expect(DECLARED.has(key), key).toBe(true);
        expect(occurrences(key), key).toBe(3);
      }
    },
  );

  it.each(CONTENT_SORTS)("has a label for the %s sort", (sort) => {
    expect(DECLARED.has(sortKey(sort)), sortKey(sort)).toBe(true);
    expect(occurrences(sortKey(sort))).toBe(3);
  });
});
