// Муҳофиз аз регрессия: ҳеҷ саҳифаи dashboard набояд дар экрани телефон
// LATERAL SCROLL (лағжиши уфуқӣ) дошта бошад.
//
// *** ЧИ ЧИЗ ИН ҶО ҲИМОЯ МЕШАВАД ***
// `globals.css` ба ҳамаи ҷадвалҳо `width: 100%` медиҳад, вале ин ҳадди БОЛОӢ
// нест: қуттии `table` ҳеҷ гоҳ аз паҳнои `min-content`-и худ танг намешавад.
// Дар `/units` он 954px буд — дар viewport-и 390px тамоми ҳуҷҷат то 966px
// кашида мешуд. Илова бар ин, ҷадвал ҳамчун фарзанди `.stack` (grid-item) бо
// `min-width: auto` роҳчаи grid-ро ҳам васеъ мекард: дар `/audit` ҳатто `<h1>`
// то 543px мекашид. Ҳалли қабулшуда — обёрткаи `.table-wrap { overflow-x: auto }`
// (ҳамон намунаи `features/workforce/shared/styles.ts`).
//
// *** ЧАРО `isMobile` ИН ҶО ГУЗОШТА НАМЕШАВАД — ИН ҶОИ ДОМ АСТ ***
// Бо `isMobile: true` Chromium режими viewport-и мобилиро фаъол мекунад ва
// «shrink-to-fit» саҳифаро худаш zoom-out менамояд: `window.innerWidth` аз 390
// то 568 ё ҳатто 961 меафзояд — маҳз то паҳнои контенти лағжанда. Дар натиҷа
// `scrollWidth > innerWidth` ҲАМЕША false мешавад ва тест «сабз» мемонад, дар
// ҳоле ки корбар саҳифаро воқеан ба тарафҳо мекашад. Аудити пешин маҳз бо
// ҳамин сабаб панҷ overflow-и воқеиро аз даст дода буд.
// Бинобар ин: viewport-и танг + `isMobile` ПЕШФАРЗИ `Desktop Chrome` (false),
// ва илова бар он assertion-и ошкоро, ки `innerWidth` воқеан 390 мондааст.

import { test, expect } from "../support/fixtures";
import { gotoProtected } from "../support/helpers";

/** Паҳнои iPhone 12/13/14 — тангтарин ҳолати воқеии дастгирӣшаванда. */
const PHONE = { width: 390, height: 844 } as const;

/**
 * *** ЧАРО ПАҲНОИИ ПЛАНШЕТ ҲАМ САНҶИДА МЕШАВАД ***
 *
 * Мавҷи пешин ТАНҲО 390px-ро месанҷид ва аз ин рӯ як синфи томи камбудиро
 * намедид: дар 768/1024px ҷадвал ба реҷаи «корт» НАМЕГУЗАРАД (media query-и
 * `max-width: 720px`), балки ҷадвали пурраи бисёрсутуна мемонад. Аудити
 * ҷорӣ маҳз он ҷо се саҳифаро ёфт, ки дар 390px комилан солим буданд:
 *   /finance/costs          768px -> scrollWidth 1187 (зиёдатии 419px)
 *   /finance/change-orders  768px -> scrollWidth 1157 (зиёдатии 389px)
 *   /documents              768px -> scrollWidth 910  (зиёдатии 142px)
 * Яъне «сабз дар телефон» ҳеҷ чизро дар планшет исбот намекунад.
 */
const TABLET = { width: 768, height: 1024 } as const;
const LAPTOP = { width: 1024, height: 768 } as const;

interface Overflow {
  innerWidth: number;
  scrollWidth: number;
  /** Унсури воқеан лағжонанда — барои паёми хатои фаҳмо. */
  culprit: string;
}

/**
 * Ченкунии лағжиши уфуқӣ ва номи унсури айбдор.
 *
 * `documentElement.scrollWidth` гирифта мешавад, на `body`: агар унсур аз
 * `body` берун (масалан `position: fixed`) барояд, танҳо ҳуҷҷат инро нишон
 * медиҳад.
 */
async function measureOverflow(page: import("@playwright/test").Page): Promise<Overflow> {
  return page.evaluate(() => {
    const inner = window.innerWidth;
    let culprit = "(ёфт нашуд)";
    let widest = inner;
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const right = rect.right + window.scrollX;
      if (right > widest + 1) {
        widest = right;
        const cls = el.getAttribute("class");
        const testId = el.getAttribute("data-testid");
        culprit =
          el.tagName.toLowerCase() +
          (testId ? `[data-testid="${testId}"]` : "") +
          (cls ? `.${cls.trim().split(/\s+/).join(".")}` : "") +
          ` (паҳнои ${Math.round(rect.width)}px, канори рост ${Math.round(right)}px)`;
      }
    }
    return {
      innerWidth: inner,
      scrollWidth: document.documentElement.scrollWidth,
      culprit,
    };
  });
}

async function expectNoLateralScroll(
  page: import("@playwright/test").Page,
  path: string
): Promise<void> {
  await gotoProtected(page, path);

  // Интизори контенти пурраи саҳифа: ё ҷадвал бо маълумот, ё ҳолати холӣ.
  // `networkidle` кафолат медиҳад, ки ҷавоби API расидааст ва React render кардааст.
  // Пештар танҳо `table` интизор мешудем, вале вақте маълумоти намоишӣ барои
  // finance/compliance нест, `FinanceEmptyState`/`EmptyState` нишон дода мешавад —
  // `table` дар DOM нест ва тест бо timeout меафтод. Ҳолати холӣ overflow надорад.
  await page.waitForLoadState("networkidle");
  await page
    .locator("table, [data-testid$='-empty'], [data-variant]")
    .first()
    .waitFor({ state: "visible", timeout: 10_000 })
    .catch(() => { /* ҳолати махсус — overflow-ро бе ин ҳам месанҷем */ });

  const { innerWidth, scrollWidth, culprit } = await measureOverflow(page);

  // Паҳноии интизорӣ аз ХУДИ viewport гирифта мешавад, на аз константаи собит:
  // ҳамин ёридиҳанда акнун дар се паҳноӣ (390/768/1024) кор мекунад ва рақами
  // сахтнавишта паёми хаторо дурӯғ мекард.
  const expected = page.viewportSize()?.width ?? PHONE.width;

  // Муҳофиз аз «сабзи бардурӯғ»: агар браузер shrink-to-fit карда бошад,
  // ҳамаи муқоисаҳои поён бемаъно мешаванд.
  expect(
    innerWidth,
    `viewport «шино кард» (innerWidth=${innerWidth}, интизор ${expected}): ` +
      `эҳтимол emulation-и мобилӣ фаъол шуд ва санҷиш маънои худро гум кард`
  ).toBe(expected);

  expect(
    scrollWidth,
    `${path}: саҳифа дар ${expected}px уфуқӣ мелағжад ` +
      `(scrollWidth=${scrollWidth}, зиёдатӣ ${scrollWidth - innerWidth}px). ` +
      `Унсури айбдор: ${culprit}. ` +
      `Ҷадвалро ба обёрткаи «.table-wrap» (overflow-x: auto) печонед ва ` +
      `боварӣ ҳосил кунед, ки гузаштаи он «min-width: 0» дорад — ` +
      `grid-item бо «min-width: auto» обёрткаро аз нав васеъ мекунад.`
  ).toBeLessThanOrEqual(innerWidth);
}

test.describe("responsive: лағжиши уфуқӣ дар 390px", () => {
  test.use({ viewport: PHONE });

  // Роҳҳои СТАТИКӢ, ки ҷадвали васеъ доранд.
  for (const path of [
    "/units",
    "/projects",
    "/audit",
    "/settings/company/compliance",
  ]) {
    test(`${path} бе лағжиши уфуқӣ кушода мешавад`, async ({ authedPage }) => {
      await expectNoLateralScroll(authedPage, path);
    });
  }

  // Роҳҳои ДИНАМИКӢ — аудити пешин онҳоро умуман намесанҷид, вале маҳз ин ҷо
  // се overflow-и иловагӣ ёфт шуд.
  test("роҳҳои динамикии воҳид ва лоиҳа бе лағжиши уфуқӣ кушода мешаванд", async ({
    authedPage,
    backend,
  }) => {
    const unit = (await backend.units({ page_size: 1 })).results[0];
    const project = (await backend.projects({ page_size: 1 })).results[0];
    // `expect(...).toBeTruthy()` навъро дар TypeScript ТАНГ НАМЕКУНАД, бинобар
    // ин санҷиш ошкоро партофта мешавад — вагарна `tsc` `possibly undefined`
    // медиҳад ва хатои маълумоти демо дертар ҳамчун `TypeError`-и норавшан
    // мебарояд.
    if (!unit) throw new Error("маълумоти демо воҳид надорад");
    if (!project) throw new Error("маълумоти демо лоиҳа надорад");

    for (const path of [
      `/units/${unit.id}/history`,
      `/projects/${project.id}`,
      `/projects/${project.id}/buildings`,
    ]) {
      await expectNoLateralScroll(authedPage, path);
    }
  });

  // Иерархияи бино (блок/даромадгоҳ/ошёна) СЕ ҷадвали ХОМ дошт — ягона
  // саҳифае, ки дар мавҷи пешин обёртка нагирифт. Дар 390px он
  // `scrollWidth` 554-ро медод.
  test("иерархияи бино бе лағжиши уфуқӣ кушода мешавад", async ({
    authedPage,
    backend,
  }) => {
    const { building } = await backend.sampleScope();
    await expectNoLateralScroll(authedPage, `/buildings/${building}/hierarchy`);
  });
});

/**
 * ПЛАНШЕТ. Ҳамин саҳифаҳо дар 390px солиманд — ҳар ислоҳ маҳз ин ҷо лозим буд.
 *
 * Сабаби решагӣ дар ҳар се як буд: обёрткаи `overflow-x: auto` вуҷуд дошт,
 * вале гузаштаи он grid-item бо `min-width: auto` буд ва роҳчаи grid-ро то
 * `min-content`-и ҷадвал васеъ мекард — обёртка ҳамон роҳчаро пур мекард ва
 * ҳеҷ чиз барои ғелондан намемонд (`globals.css`, `.stack > * { min-width: 0 }`).
 */
for (const viewport of [TABLET, LAPTOP]) {
  test.describe(`responsive: лағжиши уфуқӣ дар ${viewport.width}px`, () => {
    test.use({ viewport });

    for (const path of ["/finance/costs", "/finance/change-orders", "/documents"]) {
      test(`${path} бе лағжиши уфуқӣ кушода мешавад`, async ({ authedPage }) => {
        await expectNoLateralScroll(authedPage, path);
      });
    }
  });
}
