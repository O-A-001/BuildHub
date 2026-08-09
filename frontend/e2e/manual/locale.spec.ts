// Ивазкунии забон: матни намоён бояд иваз шавад ва интихоб нигоҳ дошта шавад.

import { test, expect } from "../support/fixtures";
import { RU, TG } from "../support/text";
import { gotoProtected } from "../support/helpers";

test.describe("locale switch", () => {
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
