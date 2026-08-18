// Гейти 18 · BUILDHUB FIELD — АМНИЯТИ реҷаи офлайн.
//
// =============================================================================
// ЧАРО РЕҶАИ ОФЛАЙН САРҲАДИ ҶУДОИ АМНИЯТӢ АСТ
// =============================================================================
//
// Ҳар чизе, ки барои офлайн ба ДИСК менависем, аз сессия ЗИНДА мемонад: кэши
// Service Worker, `localStorage` ва `Cache Storage` пас аз `logout()` низ дар
// ҷои худ мемонанд. Телефони бригада аксаран дасти якчанд нафар мегардад,
// бинобар ин саволи «чӣ дар диск монд» дар ин ҷо аз дилхоҳ саҳифаи dashboard
// муҳимтар аст.
//
// Дар ин файл чор сарҳад санҷида мешавад:
//   * ҷавоби `/api/` ва файли хусусӣ ҲЕҶ ГОҲ ба кэши SW намерасад;
//   * объекти анбор бе имзо кушода намешавад;
//   * JWT ҳеҷ гоҳ ба URL намеафтад (лог, history, Referer);
//   * объекти БЕГОНА 404 медиҳад — на маълумот, на 403 бо ишора.

import { randomUUID } from "node:crypto";

import {
  FIELD_ROUTES,
  expect,
  fieldCachedUrls,
  localStorageKeys,
  activateFieldServiceWorker,
  test,
} from "../../support/field";
import { CONSTRUCTION_API, constructionErrorCodeOf, tg } from "../../support/construction";
import { COMPANY_STORAGE_KEY } from "../../support/backend";

/**
 * Роҳҳое, ки ҲЕҶ ГОҲ набояд дар кэши SW бошанд.
 *
 * `/api/` ва `/_next/data/` маълумоти корбар доранд; `/storage/` ва `/media/`
 * файли хусусӣ (акси нуқс, скани сертификат, ҳуҷҷати қарордод); `/admin/` ва
 * `/ws/` умуман ҷои кэш нестанд.
 */
const PRIVATE_PREFIXES = ["/api/", "/ws/", "/media/", "/storage/", "/admin/", "/_next/data/"];

/**
 * Аломати JWT дар сатри суроға.
 *
 * Ҳар JWT бо `eyJ` оғоз мешавад (ин base64url-и `{"` аст) — бинобар ин ҷустуҷӯи
 * худи намуна аз ҷустуҷӯи номи параметр боэътимодтар аст: параметрро
 * номгузорӣ кардан мумкин, шакли токенро не.
 */
const JWT_SHAPE = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/;

/** Номҳои маъмули параметри токен — посбони дуюм. */
const TOKEN_PARAM = /[?&](access|access_token|token|jwt|bearer|authorization)=/i;

test.describe("field offline · кэш ва маълумоти хусусӣ", () => {
  test("Service Worker ҳеҷ ҷавоби хусусиро ба диск наменависад", async ({ authedPage }) => {
    await activateFieldServiceWorker(authedPage);

    // Экранҳое кушода мешаванд, ки ВОҚЕАН маълумоти корбарро мекашанд —
    // вагарна тест кэши холиро месанҷид ва ҳамеша сабз мемонд.
    await expect(authedPage.getByTestId("field-today")).toBeVisible();
    await authedPage.goto(FIELD_ROUTES.tasks);
    await expect(authedPage.getByTestId("field-tasks")).toBeVisible();
    await authedPage.goto(FIELD_ROUTES.more);

    const cached = await fieldCachedUrls(authedPage);
    // Кэш бояд ХОЛӢ НАБОШАД — вагарна ҳамаи assertion-ҳои поён бемаъноанд.
    expect(cached.length, "кэши SW холист — shell умуман кор намекунад").toBeGreaterThan(0);

    const leaked = cached.filter((url) =>
      PRIVATE_PREFIXES.some((prefix) => new URL(url).pathname.startsWith(prefix))
    );
    expect(leaked, `суроғаҳои хусусӣ дар кэш: ${leaked.join(", ")}`).toHaveLength(0);
  });

  test("файли анбор бе имзо кушода намешавад", async ({ request, constructionApi }) => {
    const task = await constructionApi.createTask(await constructionApi.projectId());

    // Боркунии ВОҚЕИИ замима: сервер URL-и presigned медиҳад. Маҳз ҳамин URL
    // барномаи саҳроӣ барои акси нуқс мегирад.
    const started = await constructionApi.post<{
      upload: { method: string; url: string; headers: Record<string, string> };
    }>(`${CONSTRUCTION_API}/tasks/${task.id}/attachments/`, {
      kind: "photo",
      filename: "e2e.jpg",
      content_type: "image/jpeg",
      size: 12,
    });

    const signed = new URL(started.upload.url, "http://localhost:8081");
    // Имзо худи ҳимоя аст: бе он ҳамон калид набояд хонда шавад. Агар анбор
    // объектро оммавӣ медод, ҳар акси нуқс бо донистани роҳ дастрас мешуд.
    expect(signed.search, "URL-и боркунӣ имзо надорад").not.toBe("");

    const unsigned = await request.get(signed.pathname);
    expect(
      unsigned.status(),
      `объекти анбор бе имзо ${unsigned.status()} дод (интизор: 4xx)`
    ).toBeGreaterThanOrEqual(400);
  });
});

test.describe("field offline · токен ва сессия", () => {
  test("JWT ҳеҷ гоҳ ба URL намеафтад", async ({ authedPage }) => {
    // ЧАРО ин муҳим аст: суроға ба access log-и nginx, ба history-и браузер ва
    // ба сарлавҳаи `Referer`-и дархости баъдӣ меафтад. Токене, ки ба ин се ҷо
    // расид, дигар сирр нест. Модели сессия ин ҷо ошкор аст: `access` танҳо дар
    // ХОТИРАи модул мемонад ва бо сарлавҳаи `Authorization` меравад.
    const urls: string[] = [];
    authedPage.on("request", (request) => urls.push(request.url()));

    await authedPage.goto(FIELD_ROUTES.today);
    await expect(authedPage.getByTestId("field-today")).toBeVisible();
    await authedPage.goto(FIELD_ROUTES.tasks);
    await expect(authedPage.getByTestId("field-tasks")).toBeVisible();

    expect(urls.length, "ягон дархост сабт нашуд — тест чизе насанҷид").toBeGreaterThan(0);

    const withToken = urls.filter((url) => JWT_SHAPE.test(url) || TOKEN_PARAM.test(url));
    expect(withToken, `токен дар суроға: ${withToken.join(", ")}`).toHaveLength(0);
    expect(JWT_SHAPE.test(authedPage.url())).toBe(false);
  });

  test("баромад сессияро мебандад ва кэши SW маълумоти корбар надорад", async ({
    authedPage,
    context,
  }) => {
    await activateFieldServiceWorker(authedPage);
    await authedPage.goto(FIELD_ROUTES.more);

    // Матни намоён ҳамеша аз `@buildhub/i18n` бо КАЛИД гирифта мешавад — сатри
    // сахткодшуда ҳангоми тағйири тарҷума хомӯшона мешикаст.
    const logout = authedPage.getByRole("button", { name: tg("field.more.logout"), exact: true });
    await expect(logout).toBeVisible();
    await logout.click();

    // Интихоби ширкат аз `localStorage` бардошта мешавад — вагарна корбари
    // НАВи ҳамон телефон дар ширкати бегона мекушод.
    await expect
      .poll(async () => (await localStorageKeys(authedPage)).includes(COMPANY_STORAGE_KEY))
      .toBe(false);

    // Кэши SW пас аз баромад зинда мемонад — маҳз аз ин сабаб дар он набояд
    // ҳеҷ ҷавоби корбар бошад.
    const cached = await fieldCachedUrls(authedPage);
    const leaked = cached.filter((url) =>
      PRIVATE_PREFIXES.some((prefix) => new URL(url).pathname.startsWith(prefix))
    );
    expect(leaked, `баъди баромад дар кэш: ${leaked.join(", ")}`).toHaveLength(0);

    // Ва сессия ВОҚЕАН баста аст: cookie-и `bh_refresh` дигар нест, бинобар ин
    // боркунии нав ба саҳифаи вуруди САҲРОӢ мебарад (на ба `/login`-и dashboard:
    // он берун аз доираи PWA аст).
    await authedPage.goto(FIELD_ROUTES.today);
    await authedPage.waitForURL(`**${FIELD_ROUTES.login}`);

    const cookies = await context.cookies();
    const refresh = cookies.find((cookie) => cookie.name === "bh_refresh");
    expect(refresh?.value ?? "").toBe("");
  });
});

test.describe("field offline · сарҳади tenant", () => {
  test("вазифаи БЕГОНА дар экрани саҳроӣ 404 медиҳад", async ({
    authedPage,
    constructionApi,
  }) => {
    const foreign = randomUUID();

    // Сатҳи API: сервер маълумот намедиҳад ва ошкоро НАМЕГӮЯД, ки объект вуҷуд
    // дорад, вале аз они ширкати дигар аст (403 маҳз ҳаминро мегуфт).
    const raw = await constructionApi.raw("GET", `${CONSTRUCTION_API}/tasks/${foreign}/`);
    expect(raw.status).toBe(404);
    expect(["not_found", "construction_task_not_found"]).toContain(
      constructionErrorCodeOf(raw.text) ?? "not_found"
    );

    // Сатҳи экран: барнома ҳамонро ҳамчун «ёфт нашуд» мекашад, на ҳамчун хатои
    // номафҳум ё саҳифаи холӣ.
    await authedPage.goto(FIELD_ROUTES.task(foreign));
    await expect(authedPage.locator('[role="alert"][data-variant="notFound"]')).toBeVisible();
  });
});
