// Воридшавии ПУРРА аз рӯи UI + барқарорсозии сессия баъди навсозии саҳифа.
//
// Ин ягона ҷоест, ки формаи воридшавӣ дастӣ пур карда мешавад; тестҳои дигар
// фикстураи `authedPage`-ро истифода мебаранд.

import { test, expect } from "../support/fixtures";
import { DEMO_USER } from "../support/backend";
import { TG } from "../support/text";
import { logoutButton, uiLogin } from "../support/helpers";

test.describe("authentication", () => {
  test("logs in through the UI, selects a company and keeps the session across a reload", async ({
    page,
    context,
  }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: TG.loginTitle })).toBeVisible();

    await uiLogin(page, DEMO_USER);

    // Баъди воридшавӣ барнома ҳатман ширкатро мепурсад.
    await expect(page.getByRole("heading", { name: TG.selectCompany })).toBeVisible();
    await page.getByRole("button", { name: TG.choose }).first().click();

    await page.waitForURL("**/dashboard");
    await expect(logoutButton(page)).toBeVisible();
    await expect(page.getByText(DEMO_USER.identifier)).toBeVisible();

    // Cookie ҳатман HttpOnly аст — JavaScript ба он дастрасӣ надорад.
    const refreshCookie = (await context.cookies()).find((item) => item.name === "bh_refresh");
    expect(refreshCookie, "bh_refresh cookie must exist").toBeTruthy();
    expect(refreshCookie?.httpOnly).toBe(true);

    // Токени дастрасӣ ҳеҷ гоҳ дар анбори доимӣ нест.
    const persisted = await page.evaluate(() => ({
      local: Object.keys(window.localStorage),
      session: Object.keys(window.sessionStorage),
      cookie: document.cookie,
    }));
    expect(persisted.local).not.toContain("bh.access");
    expect(persisted.local).not.toContain("bh.refresh");
    expect(persisted.session).toHaveLength(0);
    expect(persisted.cookie).not.toContain("bh_refresh");

    // Навсозӣ: токени дастрасӣ дар хотира гум мешавад ва бояд аз рӯи cookie
    // барқарор шавад.
    await page.reload();
    await expect(logoutButton(page)).toBeVisible();
    await expect(page.getByText(DEMO_USER.identifier)).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/dashboard");
  });

  test("restores the session from the refresh cookie without any UI login", async ({
    authedPage,
    session,
  }) => {
    // Фикстура танҳо cookie гузошт — ҳеҷ токени дастрасӣ дар хотираи саҳифа нест.
    await authedPage.goto("/dashboard");
    await expect(logoutButton(authedPage)).toBeVisible();
    await expect(authedPage.getByText(session.email)).toBeVisible();
  });

  test("redirects an anonymous visitor from a protected route to /login", async ({ page }) => {
    await page.goto("/units");
    await page.waitForURL("**/login");
    await expect(page.getByRole("heading", { name: TG.loginTitle })).toBeVisible();
  });
});
