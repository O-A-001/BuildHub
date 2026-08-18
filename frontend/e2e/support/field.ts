// Ёридиҳандаҳои E2E-и BUILDHUB FIELD (Phase 15 · PWA-и саҳроӣ).
//
// ЧАРО ФАЙЛИ ҶУДОГОНА. `support/construction.ts` аллакай тамоми қарордоди API-и
// сохтмонро мебарад (сохтани вазифа, гузариш, тозакунӣ) ва тестҳои офлайн маҳз
// ҳамон объектҳоро истифода мебаранд. Ин ҷо ҳеҷ чизи он такрор НАМЕШАВАД:
// фикстура ТАМДИД мешавад (`construction.test.extend`), то `constructionApi`
// бо тозакунии худаш кор кунад ва ҳадди плани ширкати `demo` шикаста нашавад.
//
// *** ЧАРО ЁРИДИҲАНДАИ SERVICE WORKER ЛОЗИМ АСТ ***
// Дар аввалин кушодани саҳифа SW ҳанӯз саҳифаро ИДОРА НАМЕКУНАД: вай баъди
// боркунӣ сабт мешавад ва танҳо дар `activate` тавассути `clients.claim()`
// назоратро мегирад. Яъне қисмҳои JS-и ҳамон боркунии аввал аз паси SW
// намегузаранд ва ба кэш НАМЕАФТАНД. Бе боркунии ДУЮМ ҳар тести офлайн
// «саҳифа кушода мешавад»-ро месанҷид, дар ҳоле ки дар кэш ҳамагӣ як HTML
// мехобид ва React ҳеҷ гоҳ hydration намешуд. `activateFieldServiceWorker`
// маҳз ҳамин занҷирро ба охир мерасонад.

import { expect, type BrowserContext, type Page } from "@playwright/test";

import { test as constructionTest } from "./construction";

// --- роҳҳо (аз `features/field/shared/constants.ts`) --------------------------
//
// Қиматҳо АЙНАН ҳамон қиматҳои `fieldRoutes`/`FIELD_PWA_SCOPE` мебошанд. Онҳо
// ин ҷо такрор мешаванд, зеро `e2e/` ба сарчашмаи `apps/dashboard` ворид
// намешавад (қоидаи «қуттии сиёҳ»-и `support/types.ts`) — вале ҳар тағйири
// роҳ фавран дар тести манифест ошкор мешавад, зеро он ҳамин қиматҳоро бо
// `/manifest.json`-и ВОҚЕӢ муқоиса мекунад.

export const FIELD_ROUTES = {
  root: "/field",
  today: "/field/today",
  tasks: "/field/tasks",
  more: "/field/more",
  login: "/field/login",
  task: (id: string): string => `/field/tasks/${id}`,
} as const;

export const FIELD_PWA_SCOPE = "/field/";
export const FIELD_MANIFEST_URL = "/manifest.json";
export const FIELD_SW_URL = "/sw.js";

/** Калиди навбати офлайн дар `localStorage` (`OUTBOX_STORAGE_KEY`). */
export const OUTBOX_STORAGE_KEY = "bh.field.outbox.v1";

/** Префикси кэши Service Worker (`BHFL_CACHE` дар `public/sw.js`). */
export const FIELD_CACHE_PREFIX = "bhfl-";

/**
 * Таъхири АВВАЛИНи такрор (`OUTBOX_BACKOFF_BASE_MS` = 4_000).
 *
 * Ин ягона ҷоест, ки тест ба ВАҚТ такя мекунад ва он ғайриимкон аст: худи
 * backoff бо соати воқеӣ чен карда мешавад (`nextAttemptAt > Date.now()`), пас
 * тест то гузаштани он ҳеҷ ҳолати нав дида наметавонад. Ҳама интизории ДИГАР
 * ба ҳолат баста аст.
 */
export const OUTBOX_BACKOFF_BASE_MS = 4_000;

// --- Service Worker ------------------------------------------------------------

/**
 * SW-ро сабт, фаъол ва СОҲИБИ саҳифа мекунад ва то пур шудани кэш интизор
 * мешавад.
 *
 * Занҷир қасдан сеқадама аст ва ҳар қадам сабаби худро дорад:
 *   1. боркунии якум — `useFieldServiceWorker` `register()` мекунад;
 *   2. интизори `registration.active` — то `install`+`activate` тамом шаванд;
 *   3. боркунии ДУЮМ — акнун SW саҳифаро идора мекунад, яъне `/_next/static/*`
 *      аз `bhflCacheFirst` мегузарад ва ба кэш меафтад. Бе ин қадам офлайн
 *      танҳо HTML медошт ва саҳифа ҳеҷ гоҳ hydration намешуд.
 */
export async function activateFieldServiceWorker(page: Page): Promise<string> {
  await page.goto(FIELD_ROUTES.today);

  // *** ЧАРО ИН ҚАДАМ ҲАСТ — САБАБИ ВОҚЕИИ FLAKY ***
  // Ҳар боркунии саҳифа `refreshSession()` меандозад ва токени `refresh`
  // ГАРДИШ мекунад. Агар `reload()` ҳангоми парвози ҳамон дархост ояд, браузер
  // онро қатъ мекунад ва cookie-и НАВРО ҳеҷ гоҳ намегирад — боркунии дуюм бо
  // токени КӮҲНА меравад ва backend онро ҳамчун `token_refresh_reuse` (400)
  // мешуморад ва тамоми оилаи токенҳоро БЕКОР мекунад. Натиҷа: тест дар
  // саҳифаи вуруд меафтад ва сабаб ҳеҷ рабте ба Service Worker надорад.
  //
  // Навори поёнӣ ТАНҲО ҳангоми `me && companyId` кашида мешавад — яъне
  // намоён шудани он исботи анҷоми навсозии сессия аст.
  await expect(page.getByTestId(`field-nav-${FIELD_ROUTES.today}`)).toBeVisible();

  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration("/field/");
    return registration?.active !== undefined && registration?.active !== null;
  });

  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page.getByTestId(`field-nav-${FIELD_ROUTES.today}`)).toBeVisible();

  // Кэш бояд на танҳо вуҷуд дошта бошад, балки қисмҳои JS-ро дошта бошад —
  // вагарна боркунии офлайн саҳифаи мурда медод.
  await page.waitForFunction(async (prefix: string) => {
    const names = (await caches.keys()).filter((name) => name.startsWith(prefix));
    for (const name of names) {
      const entries = await (await caches.open(name)).keys();
      if (entries.some((request) => new URL(request.url).pathname.startsWith("/_next/static/"))) {
        return true;
      }
    }
    return false;
  }, FIELD_CACHE_PREFIX);

  const registration = await page.evaluate(async () => {
    const found = await navigator.serviceWorker.getRegistration("/field/");
    return found?.scope ?? "";
  });
  return registration;
}

/**
 * Ҳолати офлайнро ба ҳуҷҷати НАВ мерасонад.
 *
 * *** МАҲДУДИЯТИ ВОҚЕИИ АБЗОР, НА НУҚСИ БАРНОМА ***
 * `context.setOffline(true)` шабакаро ВОҚЕАН мебандад — ҳар дархост бо
 * `net::ERR_INTERNET_DISCONNECTED` меафтад ва ин дар тестҳо санҷида шудааст.
 * Вале `navigator.onLine` дар ҳуҷҷати НАВ (баъди `reload`/`goto`) ба `true`
 * бармегардад: эмулятсияи CDP ҳолати шабакаро ба ҳуҷҷате мерасонад, ки дар
 * лаҳзаи ТАҒЙИР зинда буд, ва ҳуҷҷати нав онро аз ҳолати ВОҚЕИИ мошин
 * мегирад. Дар телефони ҳақиқӣ чунин нест: он ҷо ҳуҷҷати нав `false`-ро
 * мебинад.
 *
 * Гузариши `false -> true` ҳамон рӯйдоди `offline`-ро месозад ва қимат дуруст
 * мешавад. Ин ФАКТРО пинҳон накардан муҳим аст: бе ин ду сатр тест на рафтори
 * барномаро, балки камбудии эмуляторро месанҷид.
 */
export async function reassertOffline(context: BrowserContext): Promise<void> {
  await context.setOffline(false);
  await context.setOffline(true);
  await context.pages()[0]?.waitForFunction(() => navigator.onLine === false);
}

/**
 * Детали вазифаро мекушояд ва то ОМОДАГИИ ПУРРА интизор мешавад.
 *
 * *** ЧАРО ДУ ИНТИЗОРӢ, НА ЯК ***
 * `field-task-detail` танҳо мегӯяд, ки shell фарзандонро кашид. Вале қатъи
 * шабака дар лаҳзае, ки `AuthProvider` ҳанӯз занҷири `refresh -> me`-ро тамом
 * накардааст, сессияро мекушад: `me` `null` мешавад ва экран ба ҳолати
 * «Барои кушодани барнома пайваст лозим аст» мегузарад. Ин ҳолати ДУРУСТИ
 * барнома аст, вале тест чизи дигарро месанҷад — бинобар ин пеш аз офлайн
 * майдони воридот низ интизор мешавад: он ҳолати ҲАҚИҚАТАН интерактивиро
 * нишон медиҳад.
 */
export async function openFieldTask(page: Page, taskId: string): Promise<void> {
  await page.goto(FIELD_ROUTES.task(taskId));
  await expect(page.getByTestId("field-task-detail")).toBeVisible();
  await expect(page.getByTestId("field-task-comment")).toBeVisible();
  await expect(page.getByTestId(`field-nav-${FIELD_ROUTES.today}`)).toBeVisible();
}

/** Ҳамаи суроғаҳое, ки Service Worker ВОҚЕАН ба диск навишт. */
export async function fieldCachedUrls(page: Page): Promise<string[]> {
  return page.evaluate(async (prefix: string) => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      if (!name.startsWith(prefix)) continue;
      const entries = await (await caches.open(name)).keys();
      for (const request of entries) urls.push(request.url);
    }
    return urls;
  }, FIELD_CACHE_PREFIX);
}

// --- навбати офлайн ------------------------------------------------------------

/** Мазмуни ХОМи навбат дар `localStorage` (ё `null`, агар калид набошад). */
export async function readOutboxRaw(page: Page): Promise<string | null> {
  return page.evaluate((key: string) => window.localStorage.getItem(key), OUTBOX_STORAGE_KEY);
}

/** Ҳамаи калидҳои `localStorage`-и origin — барои санҷиши тозакунии баромад. */
export async function localStorageKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => Object.keys(window.localStorage));
}

// --- шарҳҳои вазифа ------------------------------------------------------------
//
// Шакли ҲАДДИ АҚАЛ: ҳамон қоидаи `support/types.ts` — тест стеки ҷобаҷошударо
// месанҷад, на типҳои monorepo-ро.

export interface TaskCommentRow {
  id: string;
  body: string;
}

// --- фикстура ------------------------------------------------------------------

/**
 * `test`-и тамдидшуда: ҳамаи фикстураҳои мавҷуда (`authedPage`, `session`,
 * `backend`, `constructionApi`) кор мекунанд.
 *
 * Фикстураи нав илова НАМЕШАВАД — тестҳои саҳроӣ маҳз ҳамон `constructionApi`-ро
 * истифода мебаранд, ки объектҳои худро месозад ва баъди worker онҳоро бойгонӣ
 * мекунад.
 */
export const test = constructionTest;

export { expect };
