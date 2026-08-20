// Муҳофиз аз регрессия: ҳадафи ламс дар се паҳноӣ ЧЕНИ ВОҚЕӢ мегирад.
//
// *** ЧАРО ХАРНЕСС, НА САҲИФАИ ЗИНДА ***
// Контейнерҳои frontend тасвири ИСТЕҲСОЛианд ва сарчашмаро зинда намегиранд:
// ислоҳи `globals.css` то rebuild ба стек намерасад ва тест «пеш аз rebuild
// сурх, баъд сабз» мешуд — яъне ба ҳолати муҳит баста мебуд, на ба код. Ин ҷо
// баръакс: ҲАМОН файли `globals.css` аз диск хонда мешавад ва браузер маҳз
// онро render мекунад. Гейт ба код баста аст ва дар ҳар мошин якхела аст.
//
// Ин `e2e/core/responsive-overflow.spec.ts`-ро ИВАЗ НАМЕКУНАД: он лағжиши
// саҳифаҳои ВОҚЕИРО бо маълумоти воқеӣ месанҷад. Ин ҷо чизи дигар санҷида
// мешавад — ҚАРОРДОДИ CSS, ки ба ҲАР саҳифаи app дахл дорад.
//
// *** ЧАРО `isMobile` ГУЗОШТА НАМЕШАВАД ***
// Ҳамон доми `responsive-overflow.spec.ts`: бо `isMobile: true` Chromium
// «shrink-to-fit» мекунад, viewport-и мантиқӣ аз 390 боло меравад ва ҳар
// ченкунӣ маънои худро гум мекунад. Танзими лоиҳа `devices["Desktop Chrome"]`
// аст (`isMobile: false`) ва ин ҷо ҳамон мемонад; ба ҷои он `hasTouch`
// истифода мешавад — маҳз он `pointer: coarse`-ро фаъол мекунад.

import fs from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

/** Ҳадди ламс барои тугма ва майдони форма. */
const FLOOR = 44;

/**
 * Ҳадди `checkbox`/`radio` — WCAG 2.5.8 (AA).
 *
 * 44×44 талаботи 2.5.5 (AAA) аст ва барои ин ду навъ ҚАСДАН ба даст наомадааст:
 * қуттии интихоб ҳам намуди визуалӣ ва ҳам ҳадафи ламс аст, ва 44px мураббаи
 * азимро дар назди матни 14px месохт. Ҳадафи васеътар аз `<label>`-и печонанда
 * меояд. Ин ҷо ҳадди воқеӣ навишта мешавад, на ҳадди дилхоҳ — то ҳисоботи
 * маҷмӯа рост бошад.
 */
const CHECKBOX_FLOOR = 24;

const APPS = ["dashboard", "super-admin", "customer-portal"] as const;

function cssOf(app: string): string {
  return fs.readFileSync(
    path.resolve(__dirname, "..", "..", "apps", app, "app", "globals.css"),
    "utf8"
  );
}

/**
 * Разметкаи намояндагӣ.
 *
 * Унсурҳо ҚАСДАН БЕ синф мебошанд (ба ғайри худи навбарҳо): маҳз ҳамин ҳолат
 * дар `app/**` бартарӣ дорад — қоидаи умумии `globals.css` ба ҳар тугма ва ҳар
 * майдон бе ҳеҷ синф амал мекунад. Агар харнесс синфҳои модулиро истифода
 * мебурд, он қоидаи умумиро умуман намесанҷид.
 */
const CONTROLS = `
<main class="container content">
  <div class="stack">
    <button type="button" id="button">Сабт</button>
    <input id="text" type="text" />
    <input id="date" type="date" />
    <select id="select"><option>як</option></select>
    <textarea id="textarea"></textarea>
    <input id="checkbox" type="checkbox" />
    <input id="radio" type="radio" />
  </div>
</main>`;

/**
 * Навбари ҲАР app АЛОҲИДА — нусхаи разметкаи қабати воқеии он.
 *
 * ЧАРО на як разметкаи умумӣ: синфҳои навбар дар се app ФАРҚ мекунанд
 * (`.nav` дар dashboard, `.side-nav` + `.topbar .tools` дар консол,
 * `.bottom-nav` + `.topbar .bell` дар портал). Разметкаи умумӣ ба ҳар app
 * се навбари БЕГОНА медод, ки ҳеҷ қоидаи CSS надоранд — ва тест ҳамон
 * `<a>`-и бесоҳибро ҳамчун «камбудии ҳадафи ламс» эълон мекард. Ин ҳамон
 * «сурхи бардурӯғ» аст, ки гейтро бемаъно мекунад.
 *
 * Сарчашма: `apps/dashboard/app/(protected)/layout.tsx`,
 * `apps/super-admin/app/(platform)/layout.tsx`,
 * `apps/customer-portal/app/(portal)/layout.tsx`.
 */
const NAV: Record<(typeof APPS)[number], string> = {
  dashboard: `
<nav class="nav"><strong>BuildHub</strong><a href="#" id="nav-link">Дашборд</a>
<button type="button" id="nav-button">Баромад</button></nav>`,
  "super-admin": `
<header class="topbar"><span class="brand">B</span>
<div class="tools"><button type="button" id="tools-button">Баромад</button></div></header>
<nav class="side-nav"><a href="#" id="side-link">Ширкатҳо</a></nav>`,
  "customer-portal": `
<header class="topbar"><span class="brand">B</span>
<div class="tools"><a class="bell" href="#" id="bell-link">Огоҳиномаҳо</a></div></header>
<nav class="bottom-nav"><a href="#" id="bottom-link">Асосӣ</a></nav>`,
};

interface Box {
  width: number;
  height: number;
}

async function measure(
  page: import("@playwright/test").Page,
  app: (typeof APPS)[number],
  /** CSS-и иваз — ТАНҲО барои контроли манфии поёни ин файл. */
  css: string = cssOf(app)
): Promise<Record<string, Box>> {
  await page.setContent(`<style>${css}</style>${NAV[app]}${CONTROLS}`);
  return page.evaluate(() => {
    const out: Record<string, { width: number; height: number }> = {};
    for (const element of Array.from(document.querySelectorAll("[id]"))) {
      const rect = element.getBoundingClientRect();
      // Унсуре, ки дар ин app умуман render намешавад (навбари бегона),
      // қуттӣ надорад — онро санҷидан маъно надорад.
      if (rect.width === 0 && rect.height === 0) continue;
      out[element.id] = { width: Math.round(rect.width), height: Math.round(rect.height) };
    }
    return out;
  });
}

/** Қуттии унсур бо номи он — набудани унсур хатои ХАРНЕСС аст, на камбудӣ. */
function boxOf(boxes: Record<string, Box>, id: string): Box {
  const box = boxes[id];
  if (box === undefined) {
    throw new Error(
      `харнесс унсури «${id}»-ро наёфт: разметка ё интихобкунандаҳо аз ҳам ` +
        `дур шудаанд, ва ҳар assertion-и зер бемаъно мешавад`
    );
  }
  return box;
}

/** Ҳадди ҳар унсур. */
function floorOf(id: string): number {
  return id === "checkbox" || id === "radio" ? CHECKBOX_FLOOR : FLOOR;
}

/**
 * Ченкунии ошкори viewport — муҳофиз аз «сабзи бардурӯғ».
 *
 * Агар браузер emulation-и мобилиро фаъол карда, саҳифаро zoom-out кунад,
 * ҳамаи қуттиҳо дар пиксели CSS «калон» мешаванд ва тест ҳатто дар build-и
 * ноислоҳ мегузарад.
 */
async function assertViewport(
  page: import("@playwright/test").Page,
  expected: number
): Promise<void> {
  const actual = await page.evaluate(() => document.documentElement.clientWidth);
  expect(
    actual,
    `viewport «шино кард» (clientWidth=${actual}, интизор ${expected}): ` +
      `эҳтимол emulation-и мобилӣ фаъол шуд ва ченкунӣ маънои худро гум кард`
  ).toBe(expected);
}

/**
 * ЛАМС — телефон (390) ва планшет (768).
 *
 * ЧЕНКУНИИ ПЕШ дар 390px (қуттии ВОҚЕӢ, `isMobile: false`):
 *   dashboard    button 366×34 · input 366×34 · date 366×37 · select 366×36 ·
 *                textarea 366×36 · checkbox 366×13 · radio 366×13
 *   super-admin  button 62×39 · input 192×39 · date 144×41 · select 55×38 ·
 *                checkbox 13×13 · radio 13×13 · .side-nav a 65×20 · .tools a 113×20
 *   customer-portal — аллакай 48px буд (mobile-first), гейт онро ҚУЛФ мекунад.
 */
for (const width of [390, 768]) {
  test.describe(`ҳадафи ламс дар ${width}px`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: true });

    for (const app of APPS) {
      test(`${app}: ҳар унсури идоракунӣ ба ҳадди ламс мерасад`, async ({ page }) => {
        const boxes = await measure(page, app);
        await assertViewport(page, width);

        const small = Object.entries(boxes)
          .filter(([id, box]) => box.height < floorOf(id) || box.width < floorOf(id))
          .map(([id, box]) => `${id} ${box.width}×${box.height}`);

        expect(
          small,
          `${app} @${width}px: ҳадафи ламс аз ҳад хурд аст ` +
            `(тугма/майдон ${FLOOR}px, checkbox/radio ${CHECKBOX_FLOOR}px). ` +
            `Қоидаи «@media (max-width: 900px), (pointer: coarse)»-и ` +
            `«apps/${app}/app/globals.css»-ро санҷед: барои унсури INLINE ` +
            `(«a») «min-height» бе «display: inline-flex» умуман кор намекунад.`
        ).toEqual([]);
      });
    }
  });
}

/**
 * МИЗИ КОРӢ бо МУШ — зичӣ ҚАСДАН нигоҳ дошта мешавад.
 *
 * Ин тест «камбудӣ» намесанҷад, балки ҚАРОРи бошууронаро қулф мекунад: дар
 * `pointer: fine` аз 900px боло ҳеҷ чиз тағйир намеёбад. Бе он касе метавонист
 * қоидаро аз media query бароварда, ба ҳамаи ҷадвалҳои корӣ 44px диҳад ва
 * рӯйхати 50-сатрӣ ду баробар дароз мешуд — ва ҳеҷ тест инро намедид.
 */
test.describe("мизи корӣ бо муш зичии худро нигоҳ медорад", () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });

  test("dashboard дар 1440px бо муш ҳамон зичии пешинро дорад", async ({ page }) => {
    const boxes = await measure(page, "dashboard");
    await assertViewport(page, 1440);
    expect(
      boxOf(boxes, "button").height,
      "тугма дар мизи корӣ бо муш бояд ҳамон 34px монад — ин қарори бошуурона " +
        "аст, на камбудӣ; агар қоида аз media query бароварда шавад, ҳар " +
        "рӯйхати корӣ ду баробар дароз мешавад"
    ).toBe(34);
  });

  /**
   * *** КОНТРОЛИ МАНФИИ ДОХИЛӢ ***
   *
   * Худи ҳамон viewport-и 1440px, вале бо ЛАМС: арми `(pointer: coarse)`-и
   * media query бояд кор кунад. Бе ин тест шарти дуюми қоида метавонист
   * бесадо аз кор монад (масалан ҳангоми ислоҳи «фақат телефон») ва планшети
   * уфуқии 1024–1440px ҳадафи 34px мегирифт — маҳз ҳамон ҳолате, ки бо
   * паҳноӣ фарқ карда НАМЕШАВАД.
   */
  test("ҳамон 1440px бо ЛАМС ҳадафи пурра мегирад", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      hasTouch: true,
    });
    const page = await context.newPage();
    const boxes = await measure(page, "dashboard");
    expect(boxOf(boxes, "button").height).toBeGreaterThanOrEqual(FLOOR);
    expect(boxOf(boxes, "select").height).toBeGreaterThanOrEqual(FLOOR);
    await context.close();
  });
});

/**
 * *** КОНТРОЛИ МАНФИИ ХАРНЕСС ***
 *
 * Агар харнесс худаш вайрон шавад (CSS нарасад, разметка иваз шавад, ченкунӣ
 * ҳамеша қуттии калон диҳад), ҳамаи тестҳои боло сабз мемонанд ва ҳеҷ чизро
 * ҳимоя намекунанд. Ин ҷо ҲАМОН CSS бо як фарқ дода мешавад: ҳамаи
 * `min-height: 44px`-ҳо бардошта мешаванд. Агар ченкунӣ воқеӣ бошад, қуттӣ
 * бояд ФАВРАН зери ҳад афтад.
 */
test.describe("харнесс воқеан CSS-ро мечен мекунад", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("бе қоидаи 44px ҳамон тугма зери ҳад меафтад", async ({ page }) => {
    const stripped = cssOf("dashboard").replace(/min-height:\s*44px;/g, "");
    const boxes = await measure(page, "dashboard", stripped);
    expect(
      boxOf(boxes, "button").height,
      "харнесс CSS-ро намебинад: бе қоидаи `min-height: 44px` тугма бояд ба " +
        "андозаи пешинаи худ баргардад. Агар ин ҷо ҳамоно 44px бошад, рақам аз " +
        "CSS намеояд ва ҳамаи тестҳои боло бемаъноанд."
    ).toBeLessThan(FLOOR);
  });
});
