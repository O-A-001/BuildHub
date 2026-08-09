// Сенария 2 — боркунии саҳифаи асосии CRM.
//
// Саҳифа бояд МАЪЛУМОТИ ЗИНДА гирад ва ҳар се ҳолати худро ошкоро нишон
// диҳад: боркунӣ -> маълумот, ва хато -> ҳолати фаҳмо бо роҳи такрор.
//
// ЧАРО ИН ҶО `page.route` ИСТИФОДА МЕШАВАД. Ҳолати «боркунӣ» ва ҳолати «хато»
// дар стеки солим худ аз худ рух намедиҳанд, вале маҳз онҳо бештар мешикананд.
// `page.route` сарҳади ШАБАКА аст — на mock-и компонент: худи саҳифа, hook-ҳо
// ва render-и воқеӣ кор мекунанд, танҳо ҷавоби HTTP идорашаванда мешавад.

import {
  CRM_ROUTES,
  TG_CRM,
  crmShellReady,
  expectNoErrorState,
  expect,
  gotoCrm,
  test,
} from "../../support/crm";

/** Ҳар дархости хониши CRM — ҳамон намунае, ки саҳифа истифода мебарад. */
const CRM_READ_GLOB = "**/api/v1/crm/**";

test.describe("crm dashboard", () => {
  test("loads live CRM data and shows no error state", async ({ authedPage }) => {
    const answered: string[] = [];
    authedPage.on("response", (response) => {
      if (
        response.url().includes("/api/v1/crm/") &&
        response.request().method() === "GET" &&
        response.ok()
      ) {
        answered.push(new URL(response.url()).pathname);
      }
    });

    await gotoCrm(authedPage, CRM_ROUTES.dashboard);

    // Сарлавҳаи ягонаи дараҷаи як — қарордоди `CrmPageHeader`.
    await expect(authedPage.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expectNoErrorState(authedPage);

    // Маҳз ҳамин ҷо «саҳифаи воқеӣ» аз «placeholder» фарқ мекунад: ҳадди аққал
    // як дархости МУВАФФАҚИ хониш ба API-и CRM рафтааст.
    await expect
      .poll(() => answered.length, {
        message: "саҳифаи асосӣ бояд ҳадди аққал як дархости CRM фиристад",
      })
      .toBeGreaterThan(0);
  });

  test("announces the loading state before the data arrives", async ({ authedPage }) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    // Аломати «дархости нигоҳдошташуда ВОҚЕАН идома дода шуд» — ниг. шарҳи
    // поёнтар дар назди `await resumed`.
    let markResumed: () => void = () => undefined;
    const resumed = new Promise<void>((resolve) => {
      markResumed = resolve;
    });

    // Аввалин дархости CRM то фармони тест нигоҳ дошта мешавад.
    let held = false;
    await authedPage.route(CRM_READ_GLOB, async (route) => {
      if (held) {
        await route.continue();
        return;
      }
      held = true;
      await gate;
      await route.continue();
      markResumed();
    });

    await authedPage.goto(CRM_ROUTES.dashboard);
    await crmShellReady(authedPage);

    // `CrmLoadingState`/`CrmDataTable` эълони зиндаи боркуниро медиҳанд.
    await expect(
      authedPage.getByRole("status").filter({ hasText: TG_CRM.loading }).first()
    ).toBeVisible();

    release();
    // *** ЧАРО ИН ҶО ИНТИЗОРИИ АЛОҲИДА ҲАТМӢ АСТ ***
    // `release()` танҳо ваъдаро мебандад; идомаи handler дар microtask-и
    // навбатӣ иҷро мешавад. Агар маҳз дар ҳамон лаҳза `unroute` даъват шавад,
    // Playwright худаш route-и парвозкунандаро мебандад
    // (`notifyRoutesInFlightAboutRemovedHandler` -> `continue({isFallback:true})`),
    // ва `continue`-и худи handler «Route is already handled!» мегирад.
    // Дар мошини зуд handler пеш мерасид ва тест сабз менамуд; дар runner-и
    // суст (`E2E_CPU_THROTTLE=20`) ва дар CI ҳамеша `unroute` пеш мерасад —
    // ин маҳз ҳамон race-и «дар мошини ман кор мекунад» аст.
    // Интизорӣ ба ҲОДИСАИ воқеӣ баста мешавад, на ба вақт: то он даме, ки
    // дархости нигоҳдошташуда идома дода нашавад, interception хомӯш намешавад.
    // Ҳамзамон ин худи кафолатро қавитар мекунад — акнун тест тасдиқ мекунад,
    // ки дархости нигоҳдошташуда воқеан ба сервер расид.
    await resumed;
    await authedPage.unroute(CRM_READ_GLOB);
    await expectNoErrorState(authedPage);
  });

  test("shows an explicit error state with a retry when the API fails", async ({ authedPage }) => {
    let failNext = true;
    await authedPage.route(CRM_READ_GLOB, async (route) => {
      if (!failNext) {
        await route.continue();
        return;
      }
      failNext = false;
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "internal_error",
            message: "e2e injected failure",
            details: null,
            request_id: "e2e-dashboard-failure",
          },
        }),
      });
    });

    await authedPage.goto(CRM_ROUTES.dashboard);
    await crmShellReady(authedPage);

    // Ҳолати хато ҳамчун `role="alert"` эълон мешавад, на ҳамчун матни хомӯш.
    const alert = authedPage.getByRole("alert").filter({ hasText: TG_CRM.errorTitle }).first();
    await expect(alert).toBeVisible();

    // Ва роҳи барқарорсозӣ бояд бошад — на «саҳифаро худатон нав кунед».
    const retry = alert.getByRole("button", { name: TG_CRM.retry });
    await expect(retry).toBeVisible();
    await retry.click();

    // Аввал БАРҚАРОРШАВИИ воқеӣ, баъд хомӯш кардани interception. Тартиби
    // баръакс ҳамон race-и болоро медод: `unroute` route-и ҳанӯз дар handler
    // бударо худаш мебаст ва `continue`-и handler хато мепартофт.
    await expect(alert).toHaveCount(0);
    await authedPage.unroute(CRM_READ_GLOB);
  });

  test("opens the realtime channel from inside the CRM shell", async ({ authedPage }) => {
    // Қабати CRM `configureCrmRealtime` мекунад ва socket маҳз он ҷо кушода
    // мешавад. Handshake бо ticket-и якдафъаина меравад (на бо access JWT) —
    // JWT-и дарозумр набояд ҳеҷ гоҳ ба query ва access log-и nginx расад.
    const socketOpened = authedPage.waitForEvent("websocket", {
      predicate: (socket) => socket.url().includes("/ws/notifications/"),
      timeout: 20_000,
    });

    await gotoCrm(authedPage, CRM_ROUTES.dashboard);

    const socket = await socketOpened;
    expect(socket.url()).toContain("/ws/notifications/");
    // Муҳофизи регрессияи амниятӣ: handshake бояд бо ticket равад, на бо JWT.
    expect(socket.url()).toContain("?ticket=");
    expect(socket.url()).not.toContain("token=");
    // Барнома бе socket низ бояд кор кунад — саҳифа ҳамон тавр солим аст.
    await expectNoErrorState(authedPage);
  });
});
