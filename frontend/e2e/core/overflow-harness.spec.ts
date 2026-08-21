// Гейти ХУДИ ХАРНЕСС: `measureViewportOverflow` бояд ҳам БИЁБАД, ҳам ХОМӮШ монад.
//
// *** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***
//
// Ин ёридиҳанда се насл дошт ва ҳар сеаш дар маҳсулот хато кард:
//
//   1. `documentElement.scrollWidth > clientWidth` — ГЕЙТИ КӮР. Саҳифаи
//      оммавӣ ба `html, body` `overflow-x: clip` медиҳад ва `clip` қуттии
//      лағжишро умуман намесозад, пас ин муқоиса ҳамеша баробар мемонад.
//   2. Ченкунии қуттиҳо бо истиснои ТАНҲО `position: fixed`-и худи унсур —
//      МУСБАТИ БАРДУРӮҒ. Дар §20 ду ченкунии зинда: `/units` дар 390px «591px
//      берун» гуфт (лағжиши воқеӣ 0), портал барои фарзандони `.bottom-nav`
//      «725px» гуфт. Ду агенти мустақил маҷбур шуданд ченкунии худро нависанд.
//   3. Ченкунии ҳозира — занҷири аҷдодҳоро тафтиш мекунад.
//
// Гейт ҳарду тарафро мебандад, зеро ҳар як ислоҳ хатои тарафи дигарро овард:
// «дид» бе «хомӯш монд» ба садо меорад, «хомӯш монд» бе «дид» ба гейти кӯр.

import { expect, test } from "@playwright/test";

import { measureViewportOverflow } from "../support/public";

const VIEWPORT = { width: 390, height: 844 };

/** Саҳифаи холии `about:blank` бо HTML-и додашуда — ҳеҷ вобастагӣ ба стек. */
async function withBody(page: import("@playwright/test").Page, body: string): Promise<void> {
  await page.setContent(
    `<!doctype html><html><head><style>
       html, body { overflow-x: clip; margin: 0; }
     </style></head><body>${body}</body></html>`
  );
}

test.describe("харнесси сарриз воқеан чен мекунад", () => {
  test.use({ viewport: VIEWPORT });

  test("унсури воқеан берунрафта ЁФТА мешавад", async ({ page }) => {
    await withBody(page, `<div id="wide" style="width: 900px; height: 20px;"></div>`);

    const { beyond, clientWidth, culprit } = await measureViewportOverflow(page);

    expect(clientWidth).toBe(VIEWPORT.width);
    // 900 - 390 = 510. Маҳз ҳамон рақами контроли манфии §18.
    expect(beyond).toBe(900 - VIEWPORT.width);
    expect(culprit).toContain("div");
  });

  test("`overflow-x: clip`-и `html/body` ин ченкуниро КӮР намекунад", async ({ page }) => {
    // Айнан ҳамон доме, ки насли аввалро бемаъно кард: `scrollWidth` ин ҷо
    // ба `clientWidth` баробар мемонад, вале ченкунӣ бояд ҳамоно бинад.
    await withBody(page, `<div style="width: 700px; height: 20px;"></div>`);

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, "доми `clip` дигар кор намекунад — тест кӯҳна шуд").toBe(VIEWPORT.width);

    const { beyond } = await measureViewportOverflow(page);
    expect(beyond).toBe(700 - VIEWPORT.width);
  });

  test("контенти дохили обёрткаи ЛАҒЖАНДА мусбати бардурӯғ НАМЕДИҲАД", async ({ page }) => {
    // Ҳамон шакли `/units`: ҷадвали васеъ дар дохили `overflow-x: auto`.
    await withBody(
      page,
      `<div style="overflow-x: auto; max-width: 100%;">
         <table style="width: 981px;"><tr><td>сатр</td></tr></table>
       </div>`
    );

    const { beyond, culprit } = await measureViewportOverflow(page);

    expect(beyond, `мусбати бардурӯғ баргашт: ${culprit}`).toBe(0);
  });

  test("фарзанди панели `fixed` низ мусбати бардурӯғ НАМЕДИҲАД", async ({ page }) => {
    // Ҳамон шакли `.bottom-nav`-и портал: панел `fixed`, фарзандон static.
    await withBody(
      page,
      `<nav style="position: fixed; bottom: 0; overflow-x: auto; width: 100%;">
         <div style="width: 1115px; height: 20px;"></div>
       </nav>`
    );

    const { beyond, culprit } = await measureViewportOverflow(page);

    expect(beyond, `мусбати бардурӯғ баргашт: ${culprit}`).toBe(0);
  });

  test("унсури берунрафта дар ЁНИ обёрткаи лағжанда ҳамоно ёфта мешавад", async ({ page }) => {
    // Муҳофиз аз ислоҳи аз ҳад зиёд: истисно набояд ба ҲАМАИ саҳифа паҳн шавад.
    await withBody(
      page,
      `<div style="overflow-x: auto;"><table style="width: 981px;"></table></div>
       <div id="real" style="width: 640px; height: 20px;"></div>`
    );

    const { beyond, culprit } = await measureViewportOverflow(page);

    expect(beyond).toBe(640 - VIEWPORT.width);
    expect(culprit).toContain("div");
  });
});
