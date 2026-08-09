// Smoke-и сайти оммавӣ (Phase 4.1): tenant-и published тавассути зерсоҳа
// кушода мешавад ва маҳз branding-и ВОҚЕИИ tenant-ро нишон медиҳад.
//
// Браузер `*.localhost`-ро худаш ба loopback ҳал мекунад (бе DNS), бинобар ин
// page.goto ба http://demo.localhost:8081 бе тағйири система кор мекунад.

import {
  LANDING_HERO,
  PUBLIC_SITE_VALUES,
  PUBLIC_TENANT_SLUG,
  PUBLISHED_HTML_MARKER,
  expect,
  publicTest as test,
} from "../../support/public";

test.describe("Сайти оммавӣ — tenant-и published", () => {
  test("саҳифаи асосӣ бо branding-и воқеии tenant кушода мешавад", async ({
    page,
    publicSite,
  }) => {
    await page.goto(`${publicSite.origin}/tg`);

    // html lang аз сегменти locale ва theme аз bootstrap (SSR, бе flash)
    const html = page.locator("html");
    await expect(html).toHaveAttribute("lang", "tg");
    const style = (await html.getAttribute("style")) ?? "";
    expect(style.replaceAll(" ", "")).toContain(PUBLISHED_HTML_MARKER);

    // Hero: номи сайт ва tagline-е, ки фикстура тавассути manage API гузошт
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      LANDING_HERO.tg,
    );

    // Logo-и воқеӣ (файли боршуда) — унсури img бо alt-и номи ширкат
    await expect(page.locator(".pub-logo img")).toHaveAttribute(
      "alt",
      publicSite.state.settings.site_name,
    );

    // Менюи пешфарз route-ҳои фаъолро бо тарҷумаи tg нишон медиҳад.
    const nav = page.locator("header .pub-nav");
    await expect(nav.getByRole("link", { name: "Асосӣ" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Дар бораи мо" })).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "Тамос", exact: true }),
    ).toBeVisible();
    await expect(nav.getByRole("link", { name: "Лоиҳаҳо" })).toBeVisible();
    // Phase 4.5: каталоги квартираҳо сохта шуд ва фикстура парчами
    // `feature_apartments`-ро фаъол мекунад, бинобар ин пункти «Хонаҳо» ҳоло
    // ҲАСТ. То 4.5 ин ҷо `toHaveCount(0)` буд — он вақт саҳифа вуҷуд надошт ва
    // меню набояд ба роҳи набуда мебурд.
    const apartments = nav.getByRole("link", { name: "Хонаҳо" });
    await expect(apartments).toBeVisible();
    await expect(apartments).toHaveAttribute("href", "/tg/apartments");
  });

  test("роҳи бе locale ба забони пешфарзи система redirect мешавад", async ({
    page,
    publicSite,
  }) => {
    await page.goto(`${publicSite.origin}/`);
    await expect(page).toHaveURL(`${publicSite.origin}/tg`);
    await expect(page.locator("html")).toHaveAttribute("lang", "tg");
  });

  test("саҳифаҳои about ва contact кушода мешаванд ва тамосҳоро нишон медиҳанд", async ({
    page,
    publicSite,
  }) => {
    await page.goto(`${publicSite.origin}/tg/about`);
    await expect(page.locator("html")).toHaveAttribute("lang", "tg");
    await expect(page.locator("main h1")).toBeVisible();

    await page.goto(`${publicSite.origin}/tg/contact`);
    // Тамосҳое, ки фикстура гузошт, дар саҳифаи contact намоёнанд
    await expect(page.locator("main")).toContainText(
      PUBLIC_SITE_VALUES.contact_email,
    );
    await expect(page.locator("main")).toContainText(
      PUBLIC_SITE_VALUES.contact_phone,
    );
  });

  test("режими роҳ /c/<slug> ҳамон сайтро бо нигоҳдории префикс медиҳад", async ({
    publicSite,
  }) => {
    // Ин режим DNS-и зерсоҳа намехоҳад — тавассути server-и асосии nginx.
    const rootResponse = await publicSite.request.get(
      `${publicSite.baseURL}/c/${PUBLIC_TENANT_SLUG}`,
      { maxRedirects: 0 },
    );
    expect(rootResponse.status()).toBe(307);
    expect(rootResponse.headers()["location"]).toContain(
      `/c/${PUBLIC_TENANT_SLUG}/tg`,
    );

    const pageResponse = await publicSite.request.get(
      `${publicSite.baseURL}/c/${PUBLIC_TENANT_SLUG}/tg`,
    );
    expect(pageResponse.status()).toBe(200);
    const body = await pageResponse.text();
    expect(body).toContain(PUBLISHED_HTML_MARKER);
    // Истинодҳои дохилӣ префикси /c/<slug>-ро нигоҳ медоранд
    expect(body).toContain(`/c/${PUBLIC_TENANT_SLUG}/ru`);
  });
});
