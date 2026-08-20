// Локаторҳо ва ёридиҳандаҳои такроршаванда.

import { expect, type Locator, type Page } from "@playwright/test";
import { TG } from "./text";

/**
 * Қимати ҷуфти «ном — қимат» дар `DefinitionGrid`.
 * Сохт: `<div><div class="muted">ном</div><div>қимат</div></div>`.
 */
export function definitionValue(page: Page, label: string): Locator {
  return page
    .getByText(label, { exact: true })
    .first()
    .locator("xpath=following-sibling::div[1]");
}

/**
 * Танҳо рақамҳои матн.
 *
 * `formatMoney` аз `Intl` истифода мебарад — ҷудокунандаи ҳазорҳо фосилаи
 * ҒАЙРИШИКАНАНДА (U+00A0) ва касрӣ вергул аст. Муқоисаи рақамҳо ин фарқиятҳоро
 * ба назар намегирад ва тестро мустаҳкам мегардонад.
 */
export function digitsOf(text: string): string {
  return text.replace(/\D/g, "");
}

/**
 * Намунае, ки маблағро сарфи назар аз ҷудокунандаҳо мутобиқат мекунад:
 * `481275` -> `481 275,00`, `481,275.00`, `481275.00` ва ғ.
 */
export function moneyPattern(wholeAmount: string): RegExp {
  const digits = `${wholeAmount}00`.split("");
  return new RegExp(`(?<!\\d)${digits.join("\\D*")}(?!\\d)`);
}

/** Санҷиши маблағ бо назардошти форматкунии маҳаллӣ (`123 456,00 TJS`). */
export async function expectMoney(locator: Locator, wholeAmount: string): Promise<void> {
  await expect(locator).toHaveText(moneyPattern(wholeAmount));
}

/** Тугмаи «Баромад» дар менюи болоӣ — нишони боэътимоди қабати ҳимояшуда. */
export function logoutButton(page: Page): Locator {
  return page.getByRole("button", { name: TG.logout });
}

/** Интизори он, ки саҳифаи ҳимояшуда воқеан кушода шуд (на «Боркунӣ...»). */
export async function waitForShell(page: Page): Promise<void> {
  await expect(logoutButton(page)).toBeVisible();
}

/** Кушодани роҳи дилхоҳ ва интизори омодагии қабати ҳимояшуда. */
export async function gotoProtected(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await waitForShell(page);
  await pageInteractive(page);
}

/**
 * Интизори омодагии саҳифа ба таъсири мутақобила.
 *
 * Markup-и server пеш аз hydration ҳам намоён, пуршаванда ва пахшшаванда аст,
 * вале ҳанӯз ягон event handler надорад: пахш гум мешавад ва воридкарда бе
 * таъсир мемонад. Дар мошини зуд ин ҳеҷ гоҳ дида намешавад, дар runner-и суст
 * тестро бетартибона меафтонад.
 *
 * Саҳифаҳои интерактивӣ дар унсури калидии худ `data-hydrated` мегузоранд
 * (`useEffect` танҳо баъди hydration иҷро мешавад). Агар саҳифа чунин аломат
 * надошта бошад, интизорӣ ГУЗАРОНИДА мешавад — ин ёридиҳанда набояд саҳифаҳои
 * танҳохондашавандаро суст кунад.
 */
export async function pageInteractive(page: Page): Promise<void> {
  const marker = page.locator("[data-hydrated]");
  if ((await marker.count()) === 0) return;
  await expect(marker.first()).toHaveAttribute("data-hydrated", "true");
}

/**
 * Воридшавии ПУРРА аз рӯи форма.
 *
 * Backend барои `/auth/login/` маҳдудияти суръат дорад (`THROTTLE_LOGIN`,
 * пешфарз `10/min`). Агар маҷмӯа ба он расад, форма паёми `rate_limited`
 * нишон медиҳад — ин нуқсони барнома нест, бинобар ин тест каме интизор шуда
 * такрор мекунад. Ҳар хатои ДИГАР фавран тестро меафтонад.
 */
export async function uiLogin(
  page: Page,
  credentials: { identifier: string; password: string },
  attempts = 4
): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(TG.email).fill(credentials.identifier);
  await page.getByLabel(TG.password).fill(credentials.password);

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    await page.getByRole("button", { name: TG.loginTitle }).click();
    try {
      await page.waitForURL("**/select-company", { timeout: 15_000 });
      return;
    } catch (failure) {
      const box = page.locator(".error");
      const message = (await box.count()) > 0 ? (await box.first().innerText()).trim() : "";
      if (!message.includes(TG.rateLimited) || attempt === attempts) {
        throw new Error(`UI login failed: ${message || String(failure)}`);
      }
      await page.waitForTimeout(3_000);
    }
  }
}

/**
 * Интизори hydration-и формаи воҳид.
 *
 * Markup-и server пеш аз пайвастшавии React ҳам намоён ва «пахшшаванда» аст,
 * бинобар ин `click` метавонад ба тугмаи ҳанӯз бе handler афтад ва хомӯшона
 * гум шавад. Дар мошини зуд ин ҳеҷ гоҳ дида намешавад; дар runner-и сусти CI
 * маҳз ҳамин race тестро бо timeout-и `waitForURL` меафтонд.
 *
 * `UnitForm` баъди hydration `data-hydrated="true"` мегузорад — ин ҷо ҳамон
 * аломат интизор мешавад.
 */
export async function formReady(page: Page): Promise<void> {
  await expect(page.locator('form[data-hydrated="true"]')).toBeVisible();
}

/**
 * Интизори hydration-и панели филтрҳои саҳифаи рӯйхат.
 *
 * Панел дар `<details>` аст ва бе JS кушода мешавад, бинобар ин майдонҳои он
 * пеш аз пайвастшавии React ҳам намоён ва пуршавандаанд — вале `onChange`
 * ҳанӯз нест ва воридкарда бе таъсир мемонад: рӯйхат филтрнашуда мемонад.
 */
export async function filtersReady(page: Page): Promise<void> {
  await expect(page.locator('details[data-hydrated="true"]')).toBeVisible();
}

/**
 * Филтрро мегузорад ва то ҶАВОБИ ВОҚЕИИ API интизор мешавад.
 *
 * Чаро на танҳо `toHaveCount`: гузоштани филтр `router.replace` меорад, ки дар
 * App Router навигатсияи RSC аст. Сатри суроға фавран нав мешавад, вале
 * `useSearchParams` — ва бо он дархости рӯйхат — танҳо баъди анҷоми ҳамон
 * навигатсия. Дар runner-и сербор ин фосила калон мешавад ва санҷиш рӯйхати
 * КӮҲНАРО мебинад.
 *
 * Ин ҷо ба ҷои тахмини вақт худи дархости филтршуда интизор мешавад — санҷиш
 * дақиқ мегардад ва ҳангоми нокомӣ маълум аст, ки дархост умуман нарафтааст.
 */
export async function applyFilter(
  page: Page,
  // `Promise<unknown>`, на `Promise<void>`: амали воқеӣ аксар вақт қимат
  // бармегардонад — `selectOption()` `Promise<string[]>` медиҳад. Имзои танг
  // даъватгарро маҷбур мекард, ки натиҷаро бо `void`-и сунъӣ пинҳон кунад, ва
  // `tsc` дар `units-filters.spec.ts` рост дар ҳамин ҷо мешикаст.
  action: () => Promise<unknown>,
  paramFragment: string
): Promise<void> {
  const answered = page.waitForResponse(
    (r) => r.url().includes("/api/v1/units/") && r.url().includes(paramFragment) && r.ok()
  );
  await action();
  await answered;
}

/**
 * Формаро нигоҳ медорад ва то ҶАВОБИ mutation, баъд то навигатсия интизор мешавад.
 *
 * Чаро на танҳо `waitForURL`: агар танҳо суроға интизор шавад, ҳар нокомӣ як
 * хатои якхела медиҳад — «timeout» — ва фарқ кардан номумкин мешавад, ки
 * дархост нарафт, дархост афтод, ё навигатсияи RSC дар runner-и сербор дер
 * кашид. Ин ҷо аввал ҷавоби воқеии API тасдиқ мешавад.
 */
export async function saveAndOpen(
  page: Page,
  save: () => Promise<unknown>,
  apiPathFragment: string,
  // Playwright-и `waitForURL` ҳам сатр, ҳам `RegExp`, ҳам предикат қабул
  // мекунад. Имзои танҳо-сатрӣ воқеиятро инъикос намекард: сафҳаи детали
  // воҳид бо ID-и тасодуфӣ кушода мешавад, пас даъватгар ҳатман `RegExp`
  // медиҳад — ва `tsc` дар `unit-create.spec.ts` рост дар ҳамин ҷо мешикаст.
  targetUrl: string | RegExp | ((url: URL) => boolean)
): Promise<void> {
  const answered = page.waitForResponse(
    (r) => r.url().includes(apiPathFragment) && r.request().method() !== "GET"
  );
  await save();
  const response = await answered;
  // Хатои API бояд ҳамчун хатои API дида шавад, на ҳамчун timeout-и навигатсия.
  if (!response.ok()) {
    throw new Error(
      `Нигоҳдорӣ бо ${response.status()} афтод: ${await response.text()}`
    );
  }
  await page.waitForURL(targetUrl);
}
