// Баромад: cookie тоза мешавад ва роҳҳои ҳимояшуда дигар кушода намешаванд.

import { test, expect } from "../support/fixtures";
import { TG } from "../support/text";
import { gotoProtected, logoutButton } from "../support/helpers";

test.describe("logout", () => {
  test("logs out, redirects to /login and locks protected routes", async ({
    authedPage,
    context,
  }) => {
    await gotoProtected(authedPage, "/dashboard");

    // *** ЧАРО ИНТИЗОРӢ БА ҶАВОБИ `logout`, НА ТАНҲО БА REDIRECT ***
    // Cookie-и `bh_refresh` маҳз бо сарлавҳаи `Set-Cookie`-и ҲАМИН ҷавоб нест
    // карда мешавад. Барнома бошад ба `/login` фавран мегузарад — бидуни
    // интизории ҷавоб. Яъне `waitForURL("**/login")` метавонад ПЕШ аз расидани
    // ҷавоб қатъ шавад, ва тест cookie-и ҳанӯз нестнашударо мехонд: дар мошини
    // зуд ин қариб ҳеҷ гоҳ рух намедод, вале дар маҷмӯаи пурра ва дар CI тест
    // тасодуфан меафтод. Интизорӣ ба ҲОДИСАИ воқеӣ баста мешавад.
    // Ҳамзамон ин кафолатро қавитар мекунад: акнун худи муваффақияти
    // `POST /auth/logout/` низ санҷида мешавад, на танҳо гузариши сафҳа.
    const loggedOut = authedPage.waitForResponse(
      (response) =>
        response.url().includes("/api/v1/auth/logout/") &&
        response.request().method() === "POST"
    );
    await logoutButton(authedPage).click();
    expect((await loggedOut).status()).toBe(204);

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
