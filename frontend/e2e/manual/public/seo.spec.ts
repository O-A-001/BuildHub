// Smoke-и сайти оммавӣ (Phase 4.1): robots.txt ва sitemap.xml барои tenant-и
// published.
//
// Дархостҳо тавассути Host-header мераванд (на DNS) — ниг. эзоҳ дар
// support/public.ts. Origin-и дохили матнҳо БЕ порт аст: nginx ба Next
// `Host: $host` (бе порт) медиҳад, пас URL-ҳо `http://demo.localhost/...`
// мешаванд — assert-ҳо маҳз ба host такя мекунанд, на ба порт.

import { publicFetch, publicHost, expect, publicTest as test } from "../../support/public";

/** Роҳҳои фаъоли shell (backend sitemap.py SHELL_ROUTES × supported_locales). */
const EXPECTED_PATHS = [
  "/tg",
  "/ru",
  "/en",
  "/tg/about",
  "/ru/about",
  "/en/about",
  "/tg/contact",
  "/ru/contact",
  "/en/contact",
  "/tg/projects",
  "/ru/projects",
  "/en/projects",
  // Phase 4.5 §52: route-и БАЗАВИИ каталоги квартираҳо ба sitemap ворид шуд.
  // То 4.5 ин ҷо `not.toContain("/apartments")` буд — он вақт саҳифа вуҷуд
  // надошт ва sitemap ба роҳи набуда ишора намекард.
  "/tg/apartments",
  "/ru/apartments",
  "/en/apartments",
] as const;

test.describe("Сайти оммавӣ — SEO (robots + sitemap)", () => {
  test("robots.txt-и tenant-и published: allow + суроғаи sitemap", async ({ publicSite }) => {
    const { status, body } = await publicFetch(publicSite.request, publicSite.baseURL, "/robots.txt");
    expect(status).toBe(200);
    expect(body).toContain("Allow: /");
    expect(body).not.toContain("Disallow");
    expect(body).toContain("Sitemap:");
    const bareHost = publicHost(publicSite.baseURL).replace(/:\d+$/, "");
    expect(body).toContain(`${bareHost}/sitemap.xml`);
  });

  test("sitemap.xml: XML-и валид, танҳо route-ҳои фаъол, hreflang alternates", async ({
    publicSite,
  }) => {
    const { status, body } = await publicFetch(publicSite.request, publicSite.baseURL, "/sitemap.xml");
    expect(status).toBe(200);
    expect(body).toContain("<?xml");
    expect(body).toContain("<urlset");

    const bareHost = publicHost(publicSite.baseURL).replace(/:\d+$/, "");

    // Ҳамаи route-ҳои shell ва catalog-и фаъол мавҷуданд.
    for (const path of EXPECTED_PATHS) {
      expect(body).toContain(`${bareHost}${path}</loc>`);
    }
    // Detail-и лоиҳаҳои published метавонад шумораро зиёд кунад.
    const locCount = (body.match(/<loc>/g) ?? []).length;
    expect(locCount).toBeGreaterThanOrEqual(EXPECTED_PATHS.length);

    // §52: аз ХУДИ каталог ТАНҲО роҳи базавӣ меояд — як бор ба ҳар locale.
    // Ҳеҷ URL-и филтрдор ва ҳеҷ саҳифаи 2+: маҳз ҳамон вариантҳоро саҳифа
    // `noindex, follow` эълон мекунад ва canonical-и ҳамаашон ба ҳамин роҳи
    // базавӣ мебарад — sitemap набояд ба crawler сигнали зиддунақиз диҳад.
    // (Роҳҳои ТАФСИЛОТИ квартира ба Phase 4.6 тааллуқ доранд ва ин ҷо
    // санҷида намешаванд.)
    expect(body).not.toContain("/apartments?");
    expect(body).not.toContain("page=");
    const apartmentLocs = (body.match(/\/apartments<\/loc>/g) ?? []).length;
    expect(apartmentLocs).toBe(3);

    // hreflang alternates барои ҳар се locale
    for (const locale of ["tg", "ru", "en"]) {
      expect(body).toContain(`hreflang="${locale}"`);
    }
  });
});
