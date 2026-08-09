// Smoke-и сайти оммавӣ (Phase 4.1): изолятсия ва ҳолатҳои бехатар.
//
// ЭЗОҲ (қарори ҳуҷҷатшуда): seed-и foundation ТАНҲО як company месозад ва
// company-и дуюмро бе super-admin тавассути API сохтан имконнопазир аст.
// Бинобар ин изолятсия ин ҷо бо ду ҳолати воқеӣ санҷида мешавад:
//   1. зерсоҳаи ВУҶУДНАДОШТА — ҳеҷ маълумоти tenant-и мавҷуда намебарояд;
//   2. tenant-и UNPUBLISHED — сарҳади оммавӣ пурра баста мешавад (404-и
//      якхела, бе ягон майдони танзимот).
// Санҷиши сатри-ба-сатри cross-tenant (ду company) дар backend бо 220 тести
// pytest-и public_site пӯшонида шудааст.

import {
  PUBLIC_SITE_VALUES,
  UNKNOWN_TENANT_SLUG,
  publicFetch,
  publicHost,
  publicOrigin,
  republishPublicSite,
  unpublishPublicSite,
  expect,
  publicTest as test,
} from "../../support/public";

test.describe("Сайти оммавӣ — изолятсия ва ҳолатҳои бехатар", () => {
  test("host-и номаълум экрани бехатари «дастнорас» мегирад (бе ягон маълумот)", async ({
    page,
    publicSite,
  }) => {
    await page.goto(`${publicOrigin(publicSite.baseURL, UNKNOWN_TENANT_SLUG)}/tg`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Сайт ҳоло дастнорас аст");

    const content = await page.content();
    // Ҳеҷ нишонае аз tenant-и воқеӣ: на ном, на branding, на контактҳо
    expect(content).not.toContain(publicSite.state.settings.site_name);
    expect(content).not.toContain(PUBLIC_SITE_VALUES.primary_color.toLowerCase());
    expect(content).not.toContain(PUBLIC_SITE_VALUES.contact_email);
    // Театри пешфарзи бетараф, на театри tenant
    expect(content).toContain("--pub-color-primary:#1d4ed8");
  });

  test("robots.txt-и host-и номаълум: пурра disallow, бе sitemap", async ({ publicSite }) => {
    const { status, body } = await publicFetch(
      publicSite.request,
      publicSite.baseURL,
      "/robots.txt",
      UNKNOWN_TENANT_SLUG
    );
    expect(status).toBe(200);
    expect(body).toContain("Disallow: /");
    expect(body).not.toContain("Allow: /");
    expect(body).not.toContain("Sitemap:");
  });

  test("sitemap.xml-и host-и номаълум холист", async ({ publicSite }) => {
    const { status, body } = await publicFetch(
      publicSite.request,
      publicSite.baseURL,
      "/sitemap.xml",
      UNKNOWN_TENANT_SLUG
    );
    expect(status).toBe(200);
    expect(body).not.toContain("<loc>");
  });

  test("bootstrap-и API барои host-и номаълум 404-и бе маълумот медиҳад", async ({
    publicSite,
  }) => {
    const response = await publicSite.request.get(
      `${publicSite.baseURL}/api/public/v1/site/bootstrap/`,
      { headers: { Host: publicHost(publicSite.baseURL, UNKNOWN_TENANT_SLUG) } }
    );
    expect(response.status()).toBe(404);
    const body = await response.text();
    const parsed = JSON.parse(body) as { error?: { code?: string } };
    expect(parsed.error?.code).toBe("tenant_not_found");
    expect(body).not.toContain("site_name");
    expect(body).not.toContain(publicSite.state.settings.site_name);
  });

  test("tenant-и unpublished ба омма ҲЕҶ контент намедиҳад (404-и якхела)", async ({
    publicSite,
  }) => {
    // Тавзеҳ: санҷиш дар сатҳи API меравад, на саҳифа — SSR bootstrap-ро 60s
    // кэш мекунад (қарордод §7) ва интизории ду сикли revalidate тестро суст
    // ва флакй мекард. Роҳи render-и «дастнорас» барои bootstrap=null бошад
    // маҳз бо тести host-и номаълуми боло исбот шудааст — ҳамон код аст.
    const { request, baseURL, state } = publicSite;
    await unpublishPublicSite(request, state.session);
    try {
      const response = await request.get(`${baseURL}/api/public/v1/site/bootstrap/`, {
        headers: { Host: publicHost(baseURL) },
      });
      expect(response.status()).toBe(404);
      const body = await response.text();
      const parsed = JSON.parse(body) as { error?: { code?: string } };
      // 404-и якхела: сарҳади оммавӣ сабабро ошкор намекунад (қарордод §5)
      expect(["tenant_not_found", "site_not_published", "company_suspended"]).toContain(
        parsed.error?.code
      );
      // Ҳеҷ майдони танзимот ба ҷавоб намеравад
      expect(body).not.toContain("site_name");
      expect(body).not.toContain("primary_color");
      expect(body).not.toContain(state.settings.site_name);
    } finally {
      // Ҳолати муштаракро ҲАТМАН бармегардонем — тестҳои дигар published мехоҳанд
      await republishPublicSite(request, state.session);
    }
    // Пас аз republish сарҳади оммавӣ фавран боз кушода аст
    const restored = await request.get(`${baseURL}/api/public/v1/site/bootstrap/`, {
      headers: { Host: publicHost(baseURL) },
    });
    expect(restored.status()).toBe(200);
    const bootstrap = (await restored.json()) as {
      site: { status: string };
      theme: { colors: { primary: string } };
    };
    expect(bootstrap.site.status).toBe("published");
    expect(bootstrap.theme.colors.primary.toLowerCase()).toBe(
      PUBLIC_SITE_VALUES.primary_color.toLowerCase()
    );
  });
});
