// Баромад: cookie тоза мешавад ва роҳҳои ҳимояшуда дигар кушода намешаванд.

import { test, expect } from "./support/fixtures";
import { TG } from "./support/text";
import { gotoProtected, logoutButton } from "./support/helpers";

test.describe("logout", () => {
  test("logs out, redirects to /login and locks protected routes", async ({
    authedPage,
    context,
  }) => {
    await gotoProtected(authedPage, "/dashboard");

    await logoutButton(authedPage).click();
    await authedPage.waitForURL("**/login");
    await expect(authedPage.getByRole("heading", { name: TG.loginTitle })).toBeVisible();

    // Cookie-и refresh дар ҳақиқат нест шуд.
    const cookies = await context.cookies();
    expect(cookies.find((item) => item.name === "bh_refresh")?.value ?? "").toBe("");

    // Роҳи ҳимояшуда акнун ба саҳифаи воридшавӣ равона мекунад.
    await authedPage.goto("/projects");
    await authedPage.waitForURL("**/login");
    await expect(authedPage.getByRole("heading", { name: TG.loginTitle })).toBeVisible();
  });
});
