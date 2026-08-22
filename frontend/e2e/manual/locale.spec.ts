// Ивазкунии забон: матни намоён бояд иваз шавад ва интихоб нигоҳ дошта шавад.

import { test, expect } from "../support/fixtures";
import { RU, TG } from "../support/text";
import { gotoProtected } from "../support/helpers";

test.describe("locale switch", () => {
  /*
    *** ЧАРО БОЗГАРДОНИИ ОШКОР, ГАРЧАНДЕ ТЕСТ ХУДАШ ба «TJ» БАРМЕГАРДАД ***

    Клики «TJ» интерфейсро фавран иваз мекунад, вале нигоҳдорӣ дар ПРОФИЛ
    ғайрисинхронист (`LocaleProfileSync` -> `PATCH /auth/me/preferences/`).
    Тест ба матни тоҷикӣ мунтазир мешавад ва тамом мешавад — навишт метавонад
    ҳанӯз дар роҳ бошад ё умуман нарасад.

    Ҳамаи спекҳо ЯК ҳисоби demo-ро мубодила мекунанд ва профил дар аввалин
    боркунии ҳар корбар ғолиб меояд, бинобар ин ин пойга ба ҳар спеки минбаъда
    мегузарад. Дар иҷрои пурраи маҷмӯа маҳз ҳамин 16 нокомии CRM-ро дод:
    `permissions`, `pipeline`, `showings`, `timeline` — ҳамааш пас аз ин файл,
    ҳамааш «element(s) not found» дар selector-и матни тоҷикӣ, ва яке бо
    матни РУСӢ дар паёми интизорнашуда.

    `restoreLocale()` ин пойгаро тамоман нест мекунад: он ҳолати серверро
    ошкоро ва ДЕТЕРМИНИСТӢ мегузорад.
  */
  test.afterEach(async ({ backend }) => {
    await backend.restoreLocale();
  });

  test("switches the login page from Tajik to Russian", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: TG.loginTitle })).toBeVisible();

    await page.getByRole("button", { name: "RU", exact: true }).click();

    await expect(page.getByRole("heading", { name: RU.loginTitle })).toBeVisible();
    await expect(page.getByRole("heading", { name: TG.loginTitle })).toHaveCount(0);
    // Интихоб дар localStorage мемонад ва навсозиро паси сар мекунад.
    await expect.poll(() => page.evaluate(() => window.localStorage.getItem("bh.locale"))).toBe("ru");
    await page.reload();
    await expect(page.getByRole("heading", { name: RU.loginTitle })).toBeVisible();
  });

  test("switches the navigation of an authenticated page", async ({ authedPage }) => {
    await gotoProtected(authedPage, "/projects");
    await expect(authedPage.getByRole("link", { name: TG.navProjects })).toBeVisible();
    await expect(authedPage.getByRole("heading", { name: TG.navProjects })).toBeVisible();

    await authedPage.getByRole("button", { name: "RU", exact: true }).click();

    await expect(authedPage.getByRole("link", { name: RU.navProjects })).toBeVisible();
    await expect(authedPage.getByRole("heading", { name: RU.navProjects })).toBeVisible();
    await expect(authedPage.getByRole("button", { name: RU.logout })).toBeVisible();

    // Ва бозгашт ба тоҷикӣ.
    await authedPage.getByRole("button", { name: "TJ", exact: true }).click();
    await expect(authedPage.getByRole("link", { name: TG.navProjects })).toBeVisible();
  });
});
