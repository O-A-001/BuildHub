// Smoke-и сайти оммавӣ (Phase 4.1): гузариши забон tg -> ru -> en.
//
// Интихобкунанда cookie-и `bh.public.locale`-ро мегузорад ва middleware онро
// ҳангоми навигатсияи оянда (роҳи бе сегменти locale) риоя мекунад.

import { PUBLIC_LOCALE_COOKIE, expect, publicTest as test } from "../../support/public";

test.describe("Сайти оммавӣ — гузариши забон", () => {
  test("tg -> ru -> en; cookie мемонад ва redirect онро риоя мекунад", async ({
    page,
    publicSite,
  }) => {
    await page.goto(`${publicSite.origin}/tg`);
    await expect(page.locator("html")).toHaveAttribute("lang", "tg");

    const desktopSwitcher = page.locator("header .pub-nav .pub-lang");

    // tg -> ru
    await desktopSwitcher.getByRole("link", { name: "Русский" }).click();
    await expect(page).toHaveURL(`${publicSite.origin}/ru`);
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await expect(desktopSwitcher.getByRole("link", { name: "Русский" })).toHaveAttribute(
      "aria-current",
      "true"
    );

    // Cookie гузошта шуд
    let cookies = await page.context().cookies(publicSite.origin);
    expect(cookies.find((cookie) => cookie.name === PUBLIC_LOCALE_COOKIE)?.value).toBe("ru");

    // ru -> en
    await desktopSwitcher.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(`${publicSite.origin}/en`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    cookies = await page.context().cookies(publicSite.origin);
    expect(cookies.find((cookie) => cookie.name === PUBLIC_LOCALE_COOKIE)?.value).toBe("en");

    // Навигатсияи нав ба роҳи бе locale: middleware cookie-ро риоя мекунад
    await page.goto(`${publicSite.origin}/`);
    await expect(page).toHaveURL(`${publicSite.origin}/en`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("гузариши забон дар саҳифаи дохилӣ роҳро нигоҳ медорад", async ({
    page,
    publicSite,
  }) => {
    await page.goto(`${publicSite.origin}/tg/about`);
    const desktopSwitcher = page.locator("header .pub-nav .pub-lang");
    await desktopSwitcher.getByRole("link", { name: "Русский" }).click();
    // Ҳамон саҳифа, танҳо сегменти locale иваз шуд
    await expect(page).toHaveURL(`${publicSite.origin}/ru/about`);
    await expect(page.locator("main h1")).toHaveText("О компании");
  });
});
