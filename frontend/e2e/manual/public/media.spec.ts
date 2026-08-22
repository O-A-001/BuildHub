// Расмҳои сайти оммавӣ ВОҚЕАН бор мешаванд (муҳофиз аз камбудии CSP).
//
// *** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***
// Дар сайти оммавӣ ҲЕҶ расм бор намешуд: ҳамаи суратҳо `naturalWidth = 0`
// доштанд ва console даҳҳо хатои CSP медод. Сабаб: `S3_PUBLIC_ENDPOINT_URL`
// суроғаи МУТЛАҚ бо хости СОБИТ (`localhost:8081`) дорад, дар ҳоле ки сайти
// tenant аз зерсоҳа (`demo-e2e.localhost:8081`) хизмат мешавад — барои
// браузер ин origin-и ДИГАР аст ва `img-src 'self'`-и CSP онро мебандад.
//
// ҲЕҶ ТЕСТ инро намегирифт, зеро тестҳои мавҷуда танҳо атрибути `alt`-ро
// месанҷиданд — атрибут ҳатто дар расми ВАЙРОН ҳам ҳаст. Ин ҷо санҷиши
// ВОҚЕИИ боркунӣ меравад: `naturalWidth > 0` ягона далелест, ки браузер
// пикселҳоро гирифт.
//
// Се қабати муҳофиз (ҳар яке камбудии дигарро мегирад):
//   1. `naturalWidth > 0` — расм воқеан бор шуд;
//   2. ҳеҷ вайронкунии CSP (ҳам event-и DOM, ҳам хатои console);
//   3. манбаи ҳар расм SAME-ORIGIN аст — маҳз ҳамон сабаби решагӣ, то
//      бозгашт ба суроғаи мутлақ ҳатто дар CSP-и сустшуда фавран афтад.

import { expect, publicHost, publicTest as test } from "../../support/public";

/** Саҳифаҳое, ки дар ҳисоботи камбудӣ ҳамагӣ бо расмҳои вайрон буданд. */
const PAGES = ["/tg", "/tg/projects", "/tg/apartments"] as const;

/**
 * Марзи интизории боркунии расмҳо.
 *
 * Интизорӣ ба ҲОЛАТ меравад (ҳама `complete` шуданд), на ба вақт — марз
 * танҳо муҳофиз аст, то тест дар ҳолати шикаста абадӣ наистад.
 */
const IMAGE_LOAD_TIMEOUT = 20_000;

interface ImageState {
  src: string;
  naturalWidth: number;
  complete: boolean;
}

/**
 * Ҳолати ҳамаи расмҳои НАМОЁН-и саҳифа.
 *
 * Расми пинҳон (`display:none`, андозаи сифр) ҳисоб намешавад: он метавонад
 * қасдан бор нашуда бошад (масалан варианти мавзӯи торик), ва афтондани тест
 * барои он сигнали бардурӯғ медод.
 */
async function visibleImages(page: import("@playwright/test").Page) {
  return page.evaluate(() =>
    Array.from(document.images)
      .filter((image) => {
        const rect = image.getBoundingClientRect();
        const style = window.getComputedStyle(image);
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none"
        );
      })
      .map((image) => ({
        src: image.currentSrc || image.src,
        naturalWidth: image.naturalWidth,
        complete: image.complete,
      })),
  );
}

/** Ба поён меғелонад — то расмҳои `loading="lazy"` низ дархост шаванд. */
async function scrollThroughPage(
  page: import("@playwright/test").Page,
): Promise<void> {
  await page.evaluate(async () => {
    const step = window.innerHeight;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    window.scrollTo(0, 0);
  });
}

test.describe("расмҳои сайти оммавӣ", () => {
  for (const path of PAGES) {
    test(`${path} — ҳар расм воқеан бор мешавад ва CSP вайрон намешавад`, async ({
      page,
      publicSite,
    }) => {
      // Вайронкунии CSP-ро ҲАМ аз event-и DOM мегирем (сигнали дақиқ, ҳатто
      // агар console филтр шавад), ҲАМ аз худи console (ҳамон чизе, ки
      // ҳисоботи камбудӣ дид).
      await page.addInitScript(() => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations =
          [];
        document.addEventListener("securitypolicyviolation", (event) => {
          (
            window as unknown as { __cspViolations: string[] }
          ).__cspViolations.push(
            `${event.violatedDirective} <- ${event.blockedURI}`,
          );
        });
      });

      const consoleErrors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      const failedRequests: string[] = [];
      page.on("requestfailed", (request) => {
        if (request.resourceType() === "image") {
          failedRequests.push(
            `${request.url()} — ${request.failure()?.errorText ?? "unknown"}`,
          );
        }
      });

      const response = await page.goto(`${publicSite.origin}${path}`, {
        waitUntil: "domcontentloaded",
      });
      expect(response?.status(), `${path} бояд 200 диҳад`).toBe(200);

      await scrollThroughPage(page);

      /*
        Интизори ҲОЛАТ: ҳар расми намоён `complete` шуд.

        *** ЧАРО СНАПШОТ ДАР ДОХИЛИ POLL ГИРИФТА МЕШАВАД ***

        Пештар poll шартро месанҷид ва баъд `visibleImages()` АЗ НАВ даъват
        мешуд. Дар байни ин ду даъват маҷмӯа тағйир меёфт: `scrollThroughPage`
        расмҳои `loading="lazy"`-ро оғоз мекунад ва баъд ба боло бармегардад,
        пас маҷмӯаи «намоён» дар ҳаракат аст ва расми НАВ метавонад маҳз баъди
        сабз шудани poll пайдо шавад.

        Натиҷа дар иҷрои воқеӣ:
            complete: false · naturalWidth: 0
        барои расме, ки худаш комилан солим аст — ҳамон URL дастӣ 200 ва PNG-и
        дурусти 1×1 медиҳад, ва имзои он ҳанӯз 824 сония умр дошт.

        Ҳоло массиве assert мешавад, ки МАҲЗ ХУДАШ шартро қонеъ кард. Ин
        санҷишро суст НАМЕКУНАД: расми ВОҚЕАН шикаста низ `complete: true`
        мегирад (бо `naturalWidth: 0`), пас интизорӣ онро пинҳон намекунад.
      */
      let snapshot: ImageState[] = [];
      await expect
        .poll(
          async () => {
            snapshot = await visibleImages(page);
            return snapshot.every((image) => image.complete);
          },
          {
            timeout: IMAGE_LOAD_TIMEOUT,
            message: `${path}: расмҳо дар ${IMAGE_LOAD_TIMEOUT}ms бор нашуданд`,
          },
        )
        .toBe(true);

      const images: ImageState[] = snapshot;

      // Муҳофиз аз «санҷиши холӣ»: агар саҳифа умуман расм надошта бошад,
      // ҳамаи assert-ҳои поён бемаъно мешуданд ва тест сабз мемонд.
      expect(
        images.length,
        `${path}: ҳеҷ расми намоён нест — тест бемаъно мешавад`,
      ).toBeGreaterThan(0);

      // 1. Пикселҳо воқеан омаданд.
      const broken = images.filter((image) => image.naturalWidth === 0);
      expect(broken, `${path}: расмҳои бор нашуда (naturalWidth = 0)`).toEqual(
        [],
      );

      // 2. Ҳеҷ вайронкунии CSP.
      const violations = await page.evaluate(
        () =>
          (window as unknown as { __cspViolations: string[] })
            .__cspViolations ?? [],
      );
      expect(violations, `${path}: вайронкунии CSP`).toEqual([]);
      expect(
        consoleErrors.filter((text) => /content security policy/i.test(text)),
        `${path}: хатоҳои CSP дар console`,
      ).toEqual([]);
      expect(failedRequests, `${path}: дархостҳои расми ноком`).toEqual([]);

      // 3. Сабаби решагӣ: манбаи ҳар расм бояд SAME-ORIGIN бошад.
      const pageOrigin = new URL(publicSite.origin).origin;
      const foreign = images.filter((image) => {
        if (image.src.startsWith("data:") || image.src.startsWith("blob:"))
          return false;
        return new URL(image.src, pageOrigin).origin !== pageOrigin;
      });
      expect(
        foreign,
        `${path}: расми origin-и бегона — CSP-и истеҳсолӣ онро мебандад`,
      ).toEqual([]);
    });
  }

  test("медиаи анбор аз зерсоҳа бо 200 ва навъи расм дода мешавад", async ({
    page,
    publicSite,
  }) => {
    // Санҷиши сатҳи шабака: маҳз ҳамон URL-е, ки дар DOM аст, аз ҲАМОН
    // зерсоҳа гирифта мешавад. Ин исбот мекунад, ки роҳи origin-нисбии
    // `/storage/...` тавассути nginx ба MinIO мерасад ва имзои presigned
    // пас аз бурида шудани origin ҳанӯз эътибор дорад.
    await page.goto(`${publicSite.origin}/tg`, {
      waitUntil: "domcontentloaded",
    });
    const sources = await page.evaluate(() =>
      Array.from(document.images)
        .map((image) => image.currentSrc || image.src)
        .filter((src) => src.includes("/storage/")),
    );
    expect(
      sources.length,
      "саҳифаи асосӣ бояд ҳадди ақал як медиаи анбор дошта бошад (логотипи tenant)",
    ).toBeGreaterThan(0);

    for (const src of sources.slice(0, 5)) {
      const url = new URL(src);
      expect(
        url.origin,
        "медиа бояд аз ҳамон зерсоҳа ояд, вагарна CSP онро мебандад",
      ).toBe(new URL(publicSite.origin).origin);

      // Дархост аз БЕРУНИ браузер ба `baseURL` меравад ва танҳо сарлавҳаи
      // `Host` иваз мешавад: Node `*.localhost`-ро ҳал намекунад (ниг. эзоҳи
      // `e2e/support/public.ts`), дар ҳоле ки nginx маҳз аз рӯи `Host`
      // server block-и зерсоҳаро интихоб мекунад.
      const media = await publicSite.request.get(
        `${publicSite.baseURL}${url.pathname}${url.search}`,
        { headers: { Host: publicHost(publicSite.baseURL) } },
      );
      expect(media.status(), `${url.pathname} бояд 200 диҳад`).toBe(200);
      expect(media.headers()["content-type"]).toContain("image/");
    }
  });

  test("og:image суроғаи МУТЛАҚ мемонад (crawler роҳи нисбиро ҳал намекунад)", async ({
    page,
    publicSite,
  }) => {
    // Ҷудошавии қасдӣ: `<img>` роҳи нисбӣ мегирад, вале metadata-и
    // беруназсаҳифавӣ — суроғаи мутлақ. Агар касе рӯзе `absolute=True`-ро
    // аз og:image гирад, ин тест фавран меафтад.
    for (const path of PAGES) {
      await page.goto(`${publicSite.origin}${path}`, {
        waitUntil: "domcontentloaded",
      });
      // Мустақим аз DOM хонда мешавад, на бо locator: саҳифа метавонад
      // умуман og:image надошта бошад (tenant расми og насб накардааст), ва
      // auto-wait-и locator дар он ҳолат то timeout меистод.
      const content = await page.evaluate(
        () =>
          document
            .querySelector('meta[property="og:image"]')
            ?.getAttribute("content") ?? null,
      );
      if (content === null || content === "") continue;
      expect(
        content,
        `${path}: og:image бояд суроғаи мутлақи http(s) бошад`,
      ).toMatch(/^https?:\/\//i);
    }
  });
});
