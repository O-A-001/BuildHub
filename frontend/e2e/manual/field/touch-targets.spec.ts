// Муҳофиз аз регрессия: ҳадафи ламси BUILDHUB FIELD дар телефон ҲАДДИ АҚАЛ
// 48px аст — ва он бо ЧЕНКУНИИ ҚУТТИИ ВОҚЕӢ санҷида мешавад, на бо хондани CSS.
//
// *** КАМБУДИИ ВОҚЕӢ, КИ ИН ФАЙЛ ОНРО МЕБАНДАД ***
//
// `features/field/shared/styles.ts` ба `.bhfl-input` `min-height: 48px` медиҳад
// (қарордоди худи модул, `FIELD_TOUCH_TARGET_MIN`). Вале `app/globals.css` —
// қоидаи умумии ҳадафи ламси DASHBOARD — дар дохили
// `@media (max-width: 900px), (pointer: coarse)` эълони
//
//     input:not([type="checkbox"]):not([type="radio"]) { min-height: 44px; }
//
// дорад, ва хосияти он (0,2,1) аз хосияти синфи танҳо `.bhfl-input` (0,1,0)
// БАЛАНДТАР аст. Дар натиҷа 44-и dashboard 48-и майдониро мебурид ва ҳеҷ гейт
// инро намедид: тести статикии `app/__tests__/touch-target.test.ts` танҳо
// услуби INLINE-ро месанҷад, ва `e2e/core/touch-targets.spec.ts` харнесси
// `globals.css`-и худро бо ҳадди 44 дорад — қарордоди 48-и майдонӣ дар ҳеҷ
// кадоме аз онҳо нест.
//
// ЧЕНИ ЗИНДА (Chromium 390×844, `isMobile: false`, стеки корӣ) ПЕШ аз ислоҳ:
//     /field/defects  #bhfl-df-title    324×44
//     /field/defects  #bhfl-df-due      324×47
//     /field/progress #bhfl-pg-percent  324×44
//     /field/daily-report #bhfl-dr-date 324×47
// ҳамагӣ 8 майдон. ПАС аз ислоҳ ҳамаашон ≥48px.
//
// *** ЧАРО `isMobile` ГУЗОШТА НАМЕШАВАД ***
// Ҳамон доми `e2e/core/touch-targets.spec.ts` ва
// `e2e/manual/platform/console-overflow.spec.ts`: бо `isMobile: true` Chromium
// «shrink-to-fit» мекунад, viewport-и мантиқӣ аз 390 боло меравад ва ҳар
// ченкунӣ маънои худро гум мекунад. Барои ҳамин `clientWidth` ошкоро санҷида
// мешавад — агар браузер саҳифаро зум кунад, тест маҳз ҲАМИНРО мегӯяд.
//
// *** ЧАРО ДАР `e2e/manual/**` ***
// Ҳамон сабаби файлҳои дигари `field/`: тест ба стеки ЗИНДА бо сессияи воқеӣ
// ворид мешавад ва саҳифаҳои домениро мекушояд. Барои давондан:
//   npm run test:e2e:manual -- field

import type { Page } from "@playwright/test";

import { FIELD_ROUTES, expect, test } from "../../support/field";

/** Қарордоди худи модул (`features/field/shared/constants.ts`). */
const FIELD_TOUCH_TARGET_MIN = 48;

/**
 * Ҳадди `checkbox`/`radio` — WCAG 2.5.8 (AA), ҳамон қимати
 * `e2e/core/touch-targets.spec.ts::CHECKBOX_FLOOR`.
 *
 * *** ЧАРО ИН ҶО 48 ТАЛАБ КАРДА НАМЕШАВАД ***
 * Барои ин ду навъ худи қуттӣ ҳам НАМУДИ визуалӣ ва ҳам ҳадафи ламс аст:
 * 48×48 як мураббаи азимро дар назди матни 14px месохт. Ҳадафи ВАСЕЪ аз
 * `<label class="bhfl-touch">`-и печонанда меояд — ЧЕНИ ЗИНДА дар
 * `/field/materials` (390px): худи `input[type=checkbox]` 24×48, ва лейбли
 * он ҳамон 48px-и пурраро мегирад. Ин ҷо ҳадди ВОҚЕӢ навишта мешавад, на
 * ҳадди дилхоҳ — то ҳисоботи маҷмӯа рост бошад.
 */
const CHECKBOX_FLOOR = 24;

/** Паҳноии iPhone 12/13/14 — тангтарин ҳолати воқеии дастгиришаванда. */
const PHONE = { width: 390, height: 844 } as const;

test.use({ viewport: PHONE });

/** Саҳифаҳои майдонӣ, ки формаи воридкунӣ доранд. */
const FORM_PAGES = [
  FIELD_ROUTES.today,
  FIELD_ROUTES.tasks,
  "/field/attendance",
  "/field/daily-report",
  "/field/defects",
  "/field/equipment",
  "/field/inspections",
  "/field/materials",
  "/field/progress",
  "/field/notifications",
  FIELD_ROUTES.more,
];

interface SmallTarget {
  tag: string;
  label: string;
  width: number;
  height: number;
}

/**
 * Ҳадафҳои ламси КАМТАР аз ҳад дар саҳифаи ҷорӣ.
 *
 * СЕ ҚОИДАИ ОШКОР — ҳар яке сабаби мушаххас дорад:
 *
 *  1. **Унсури `opacity: 0`.** Намунаи `<label class="bhfl-btn bhfl-touch">` +
 *     `<input type="file">`-и 1×1 (`features/field/shared/media.tsx`): ламс ба
 *     ЛЕЙБЛИ 48px меафтад, худи input умуман дида намешавад. Талаби андоза аз
 *     он танҳо ба намоён кардани он мебурд — ислоҳи бадтар аз мушкил. Ҳамон
 *     истиснои `app/__tests__/touch-target.test.ts`.
 *  2. **Истиноди дохили ҷумла.** `<a>` дар дохили `<p>`/`<span>`/`<li>`, ки
 *     танҳо ҚИСМИ матн аст, ҳадафи мустақил нест ва қоидаи 48px ба он дахл
 *     надорад (WCAG 2.5.8, истиснои «inline»).
 *  3. **`checkbox`/`radio` ҳадди ҶУДО доранд** — ниг. `CHECKBOX_FLOOR`.
 */
async function smallTargets(page: Page, floors: { control: number; checkbox: number }): Promise<SmallTarget[]> {
  return page.evaluate((min) => {
    const rows: SmallTarget[] = [];
    const selector =
      'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"]';
    for (const element of Array.from(document.querySelectorAll(selector))) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = getComputedStyle(element);
      if (style.visibility === "hidden" || style.display === "none") continue;
      if (Number(style.opacity) === 0) continue;
      const parent = element.parentElement;
      if (
        element.tagName === "A" &&
        parent !== null &&
        ["P", "SPAN", "LI", "SMALL"].includes(parent.tagName) &&
        (parent.textContent ?? "").trim() !== (element.textContent ?? "").trim()
      ) {
        continue;
      }
      const isBox =
        element.tagName === "INPUT" &&
        ["checkbox", "radio"].includes((element as HTMLInputElement).type);
      const floor = isBox ? min.checkbox : min.control;
      if (rect.height >= floor && rect.width >= floor) continue;
      rows.push({
        tag: element.tagName.toLowerCase(),
        label:
          element.getAttribute("aria-label") ||
          element.getAttribute("id") ||
          (element.textContent ?? "").trim().slice(0, 40) ||
          String(element.className).slice(0, 40),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      });
    }
    return rows;
  }, floors);
}

test.describe("field PWA · ҳадафи ламс", () => {
  test(`ҳар ҳадафи майдонӣ дар ${PHONE.width}px ҳадди аққал ${FIELD_TOUCH_TARGET_MIN}px аст`, async ({
    authedPage: page,
  }) => {
    // Ёздаҳ саҳифаи зинда бо маълумоти воқеӣ — буҷети пешфарз кам аст.
    test.setTimeout(240_000);

    const failures: string[] = [];
    for (const path of FORM_PAGES) {
      await page.goto(path, { waitUntil: "networkidle" });

      // Посбон: агар браузер режими мобилиро фаъол карда, саҳифаро
      // shrink-to-fit кунад, ҳамаи ченкуниҳои поён бемаъно мешаванд.
      expect(
        await page.evaluate(() => document.documentElement.clientWidth),
        `viewport «шино кард» дар ${path}: эҳтимол emulation-и мобилӣ фаъол шуд`
      ).toBe(PHONE.width);

      for (const target of await smallTargets(page, {
        control: FIELD_TOUCH_TARGET_MIN,
        checkbox: CHECKBOX_FLOOR,
      })) {
        failures.push(
          `${path}: <${target.tag}> «${target.label}» ${target.width}×${target.height}`
        );
      }
    }

    expect(
      failures,
      `ҳадафи ламси камтар аз ${FIELD_TOUCH_TARGET_MIN}px:\n${failures.join("\n")}`
    ).toEqual([]);
  });
});
