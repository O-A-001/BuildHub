// Гейти 18 · BUILDHUB FIELD — манифест, Service Worker ва SHELL-и ОФЛАЙН.
//
// =============================================================================
// ЧӢ ИСБОТ МЕШАВАД
// =============================================================================
//
// Phase 15 се даъвои санҷидашаванда дорад ва то ҳол ҳеҷ кадоме дар браузери
// ВОҚЕӢ санҷида нашуда буд (тестҳои воҳид `public/sw.js`-ро дар `self`-и сохта
// иҷро мекунанд — ин хуб аст, вале он ҷо на Chrome ҳаст, на кэши воқеӣ, на
// hydration-и Next):
//
//   1. манифест НАСБШАВАНДА аст — `scope`/`start_url` тавре, ки Chrome онҳоро
//      қабул кунад ва доираро худаш аз нав насозад;
//   2. Service Worker ВОҚЕАН сабт мешавад ва доираи он `/field/` аст, на `/`;
//   3. барнома БЕ ШАБАКА кушода мешавад — на экрани хатои браузер.
//
// Банди 3 муҳимтарин аст ва маҳз он assertion-и сахт дорад: интизории мо на
// «HTML омад», балки «компоненти МИЗОҶ кашида шуд» аст. Ин фарқ ҳалкунанда
// аст — HTML-и SSR-и ҳамин саҳифа ҳолати «Санҷиш…»-ро нишон медиҳад ва
// `data-testid="field-offline-blocked"` танҳо ПАС АЗ hydration пайдо мешавад.
// Яъне assertion исбот мекунад, ки на танҳо саҳифа, балки қисмҳои JS низ аз
// кэши SW омаданд.

import {
  FIELD_MANIFEST_URL,
  FIELD_PWA_SCOPE,
  FIELD_ROUTES,
  FIELD_SW_URL,
  activateFieldServiceWorker,
  expect,
  reassertOffline,
  test,
} from "../../support/field";

// *** ЧАРО ҲАР ТЕСТ ОШКОРО «ОНЛАЙН»-РО ЭЪЛОН МЕКУНАД ***
// Эмулятсияи офлайни Chromium (`Network.emulateNetworkConditions`) ҳолатро на
// танҳо дар контексти ҷорӣ, балки дар сатҳи БРАУЗЕР мегузорад, ва контексти
// ТОЗАи тести навбатӣ метавонад ҳамон ҳолатро мерос гирад. Аломати он равшан
// аст: тест ҳанӯз ба `setOffline` нарасида, экрани «Барои кушодани барнома
// пайваст лозим аст»-ро мебинад. Ин камбудии абзор аст, на барнома — вале бе
// ин сатр тести охирини файл дар се иҷро як бор меафтад.
test.beforeEach(async ({ context }) => {
  await context.setOffline(false);
});

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

interface WebManifest {
  id: string;
  name: string;
  scope: string;
  start_url: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: ManifestIcon[];
}

test.describe("field PWA · манифест", () => {
  test("манифест дастрас аст ва доираи он ба барномаи саҳроӣ баста аст", async ({ request }) => {
    const response = await request.get(FIELD_MANIFEST_URL);
    expect(response.status()).toBe(200);

    const manifest = (await response.json()) as WebManifest;

    // Доира АЙНАН `/field/` аст — бо slash-и охирин. Бе он муқоисаи ПРЕФИКСИИ
    // браузер `/fieldwork`-ро низ дохил мекард ва, муҳимтараш, SW тамоми
    // dashboard-ро идора мекард.
    expect(manifest.scope).toBe(FIELD_PWA_SCOPE);
    expect(manifest.start_url).toBe(FIELD_ROUTES.today);
    expect(manifest.display).toBe("standalone");

    // *** ҲАМИН БАНД ХУДИ НАСБШАВАНДАГИСТ ***
    // Chrome месанҷад, ки `start_url` дар дохили `scope` бошад. Агар не, вай
    // `scope`-и эълоншударо ПАРТОФТА, доираро аз директорияи `start_url`
    // месозад — яъне `/`. Он гоҳ ҳар саҳифаи dashboard ба доираи PWA меафтод.
    expect(manifest.start_url.startsWith(manifest.scope)).toBe(true);
  });

  test("`start_url` саҳифаи ВОҚЕӢ аст ва redirect намедиҳад", async ({ request }) => {
    // Ин камбудии классикии манифест аст: `start_url: "/field/"` низ дар доира
    // мебуд, вале Next (бо `trailingSlash: false`) онро бо 308 ба `/field`
    // мебарад — ва барнома БЕРУН аз доира мекушояд. Бинобар ин ҷавоби бе
    // redirect талаб мешавад.
    const response = await request.get(FIELD_ROUTES.today, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
  });

  test("иконаҳои манифест воқеан мавҷуданд", async ({ request }) => {
    const manifest = (await (await request.get(FIELD_MANIFEST_URL)).json()) as WebManifest;

    // Chrome барои «Насб кардан» иконаи ҳадди ақал 192px-ро талаб мекунад ва
    // барои экрани оғоз — 512px. Ҳарду бояд ВОҚЕАН боркунӣ шаванд: манифести
    // дорои истиноди шикаста насбшаванда ҳисоб намешавад.
    for (const size of ["192x192", "512x512"]) {
      const icon = manifest.icons.find((row) => row.sizes === size);
      expect(icon, `манифест иконаи ${size} надорад`).toBeDefined();
      if (icon === undefined) continue;
      const response = await request.get(icon.src);
      expect(response.status(), `икона ${icon.src} дастрас нест`).toBe(200);
    }

    // Иконаи `maskable` барои Android лозим аст — вагарна система иконаро дар
    // доираи сафед мегузорад ва он бегона менамояд.
    expect(manifest.icons.some((row) => row.purpose === "maskable")).toBe(true);
  });

  test("истиноди манифест ТАНҲО дар барномаи саҳроӣ аст", async ({ authedPage }) => {
    // Қарори `app/(field)/layout.tsx`: манифест дар қабати решагӣ набояд бошад,
    // вагарна браузер таклифи «барномаро насб кунед»-ро дар `/projects` низ
    // медод — ва корбари dashboard барномаеро насб мекард, ки ба `/field/today`
    // мекушояд.
    await authedPage.goto(FIELD_ROUTES.today);
    await expect(authedPage.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      FIELD_MANIFEST_URL
    );

    await authedPage.goto("/projects");
    await expect(authedPage.locator('link[rel="manifest"]')).toHaveCount(0);
  });
});

test.describe("field PWA · Service Worker", () => {
  test("SW сабт мешавад ва доираи он `/field/` аст", async ({ authedPage }) => {
    const scope = await activateFieldServiceWorker(authedPage);

    // Файл дар `/sw.js` мехобад, яъне доираи ПЕШФАРЗи он `/` мебуд. Сабт бо
    // `{ scope: "/field/" }` меравад — ва маҳз ин чиз bundle-и вазнини
    // dashboard-ро аз кэши телефони коргар берун мемонад.
    expect(new URL(scope).pathname).toBe(FIELD_PWA_SCOPE);

    const state = await authedPage.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration("/field/");
      return {
        script: registration?.active?.scriptURL ?? "",
        controlled: navigator.serviceWorker.controller !== null,
      };
    });
    expect(new URL(state.script).pathname).toBe(FIELD_SW_URL);
    // `clients.claim()` дар `activate` — бе он SW саҳифаи ҷориро идора
    // намекард ва кэш то боркунии навбатӣ холӣ мемонд.
    expect(state.controlled).toBe(true);
  });

  test("саҳифаи dashboard таҳти назорати SW НАМЕАФТАД", async ({ authedPage }) => {
    await activateFieldServiceWorker(authedPage);

    // Доира САҲИФАҲОРО интихоб мекунад. Агар рӯзе доира ба `/` васеъ шавад,
    // ҳамин ҷо фавран маълум мешавад: `/projects` берун аз `/field/` аст ва
    // набояд контроллер дошта бошад.
    await authedPage.goto("/projects");
    const controlled = await authedPage.evaluate(
      () => navigator.serviceWorker.controller !== null
    );
    expect(controlled).toBe(false);
  });
});

test.describe("field PWA · shell-и офлайн", () => {
  test("барнома БЕ ШАБАКА кушода мешавад ва экрани ростқавлона медиҳад", async ({
    authedPage,
    context,
  }) => {
    await activateFieldServiceWorker(authedPage);
    await expect(authedPage.getByTestId("field-today")).toBeVisible();

    await context.setOffline(true);
    const response = await authedPage.reload();

    // *** МУҲИМТАРИН ASSERTION-и ин файл ***
    // `fromServiceWorker()` фарқи ҳалкунандаро мебандад: ҷавоб на аз шабака,
    // балки аз КЭШИ SW омад. Бе он «саҳифа кушода шуд» ҳеҷ чизро исбот
    // намекард — шояд браузер онро аз кэши HTTP-и худаш гирифта бошад.
    expect(response?.status()).toBe(200);
    expect(response?.fromServiceWorker(), "shell аз кэши SW наомад").toBe(true);

    // Ҳолати шабакаро ба ҳуҷҷати НАВ мерасонем (сабаб дар `reassertOffline`).
    await reassertOffline(context);

    // Ва акнун assertion-и ДУЮМ, ки на камтар муҳим аст: `field-offline-blocked`
    // компоненти МИЗОҶ мебошад — HTML-и SSR онро надорад ва вай танҳо баъди
    // hydration пайдо мешавад. Яъне намоён шудани он исбот мекунад, ки на
    // танҳо HTML, балки қисмҳои `/_next/static/*` низ аз кэш омаданд ва React
    // БЕ ШАБАКА ба кор даромад.
    //
    // *** ЧАРО МАҲЗ `blocked`, НА `banner` — ИН ҶО ASSERTION ХАТО БУД ***
    // Ду ҳолати офлайн ду маркери ГУНОГУН доранд ва фарқи онҳо дар
    // `features/field/__tests__/shell.test.tsx` баста шудааст:
    //   * `field-offline-banner`  — офлайн ВА сессия дар хотира ЗИНДА аст;
    //   * `field-offline-blocked` — офлайн ВА `me === null`.
    // Ин ҷо саҳифа маҳз RELOAD шудааст: токени дастрасӣ танҳо дар ХОТИРА буд,
    // reload онро мепартояд, ва `refreshSession()` ба `/api/v1/auth/refresh/`
    // мезанад — роҳе, ки SW ҚАСДАН ҳеҷ гоҳ кэш намекунад (`bhflIsPrivatePath`).
    // Бе шабака он ҳатман меафтад, яъне `me === null` ва экрани ДУРУСТ маҳз
    // `blocked` аст. Худи ҳамин ҳолат дар ҳисоботи §20 бо стеки зинда чен шуд:
    //     STATUS: 200  fromSW: true  TESTIDS: ["field-offline-blocked"]
    // Қуввати assertion бетағйир мемонад: `blocked` низ компоненти МИЗОҶ аст ва
    // танҳо пас аз hydration пайдо мешавад (ниг. сарлавҳаи ҳамин файл, ки
    // аллакай маҳз ҳамин маркерро номбар мекунад).
    await expect(authedPage.getByTestId("field-offline-blocked")).toBeVisible();
    await expect(authedPage.locator(".bhfl-app")).toBeVisible();
    // Матни РОСТҚАВЛОНА: барнома ҳеҷ гоҳ намегӯяд, ки корбар аз система
    // баромадааст — сабаб шабака аст, на сессия (§28).
    await expect(authedPage.locator("body")).toContainText("набаромадаед");

    await context.setOffline(false);
  });

  test("ҳангоми кор дар офлайн навори огоҳӣ намоён мешавад", async ({ authedPage, context }) => {
    // Ин ҳолати ДИГАР аст: саҳифа аллакай кушода аст ва сессия дар хотира зинда
    // мондааст. Барнома набояд мазмунро пинҳон кунад — вай танҳо огоҳ мекунад,
    // ки маълумот кӯҳна шуда метавонад.
    await authedPage.goto(FIELD_ROUTES.today);
    await expect(authedPage.getByTestId("field-today")).toBeVisible();

    await context.setOffline(true);
    await expect(authedPage.getByTestId("field-offline-banner")).toBeVisible();
    // Мазмун ҷои худро нигоҳ медорад — навор онро иваз намекунад.
    await expect(authedPage.getByTestId("field-today")).toBeVisible();

    await context.setOffline(false);
    await expect(authedPage.getByTestId("field-offline-banner")).toHaveCount(0);
  });
});
