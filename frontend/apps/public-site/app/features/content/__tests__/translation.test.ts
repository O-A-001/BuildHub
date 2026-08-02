// Ҳеҷ калиди ХОМ ба саҳифаҳои news/blog/faq/promotions намебарояд.
//
// ФАРҚИ ИН ТЕСТ АЗ `messages.test.ts`
// -----------------------------------
// `messages.test.ts` файли `packages/i18n/src/public/content.ts`-ро МЕХОНАД
// ва танҳо мавҷудияти калидро месанҷад. Он вақте навишта шуд, ки namespace-и
// `public.content.*` ҳанӯз ба ҷамъбасти луғат васл нашуда буд — модул дар
// диск буд, вале ҳеҷ калидаш ба `translate()` намерасид.
//
// Ин тест ҳамон холигиро мебандад: он маҳз `translate()`-ро даъват мекунад,
// яъне ҲАМОН роҳеро, ки `section.tsx`, `article.tsx`, `faq/page.tsx` ва
// `staticPage.tsx` истифода мебаранд. Агар сатри васлкунӣ дар
// `packages/i18n/src/public/index.ts` гум шавад, `translate` калиди хомро
// бармегардонад ва ин ҷо сурх мешавад — на дар саҳифаи меҳмон.

import { describe, expect, it } from "vitest";
import { LOCALES, translate, type Locale } from "@buildhub/i18n";

import { CNT, sectionMetaKey, sectionSubtitleKey, sectionTitleKey, sortKey } from "../messages";
import { CONTENT_SORTS } from "../types";

const SECTIONS = ["news", "blog", "faq", "promotions"] as const;
const locales = LOCALES as readonly Locale[];

describe("public content dictionary is reachable from translate()", () => {
  it.each(locales)("resolves every key of the CNT map in %s", (locale) => {
    for (const key of Object.values(CNT)) {
      expect(translate(locale, key), key).not.toBe(key);
    }
  });

  it.each(locales)("resolves the heading of every section in %s", (locale) => {
    for (const section of SECTIONS) {
      for (const key of [
        sectionTitleKey(section),
        sectionSubtitleKey(section),
        sectionMetaKey(section),
      ]) {
        expect(translate(locale, key), key).not.toBe(key);
      }
    }
  });

  it.each(locales)("resolves every sort label in %s", (locale) => {
    for (const sort of CONTENT_SORTS) {
      const key = sortKey(sort);
      expect(translate(locale, key), key).not.toBe(key);
    }
  });

  it("still returns the raw key for a name that does not exist", () => {
    // Ҳимояи худи тест: агар `translate` ҳамеша чизе ғайри калид медод,
    // санҷишҳои болоӣ ҳеҷ гоҳ сурх намешуданд.
    expect(translate("tg", "public.content.kalidi.nabuda")).toBe("public.content.kalidi.nabuda");
  });
});
