import { API } from "../../support/backend";
import {
  LANDING_HERO,
  PUBLIC_TENANT_SLUG,
  expectNoViewportOverflow,
  manageHeaders,
  publicHost,
  expect,
  publicTest as test,
} from "../../support/public";

test.describe("Phase 4.2 landing page", () => {
  test("renders localized server content without mobile overflow", async ({
    page,
    publicSite,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const locale of ["tg", "ru", "en"] as const) {
      await page.goto(`${publicSite.origin}/${locale}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        LANDING_HERO[locale],
      );
    }
    // *** ЧАРО НА `scrollWidth` ***
    // `public.css` ба `html, body` `overflow-x: clip` медод ва `clip` қуттии
    // лағжишро умуман намесозад: `scrollWidth` ҳамеша ба `clientWidth` баробар
    // мемонд ва ин assertion ҲАМЕША сабз буд — гейти КӮР. Контроли манфии
    // зинда: як `div` бо `width: 900px` ба `body` илова шуд —
    // `scrollWidth` 390 монд (надид), дар ҳоле ки ченкунии қуттиҳо 510px-и
    // зиёдатиро дид. Худи `clip` низ бардошта шуд (ниг. `public.css`).
    await expectNoViewportOverflow(page, "/ (landing)", 390);
  });

  test("serves tenant-aware fallback favicons in subdomain and path modes", async ({
    publicSite,
  }) => {
    const subdomain = await publicSite.request.get(
      `${publicSite.baseURL}/favicon.ico`,
      {
        headers: { Host: publicHost(publicSite.baseURL) },
        maxRedirects: 0,
      },
    );
    expect(subdomain.status()).toBe(200);
    expect(subdomain.headers()["content-type"]).toContain("image/svg+xml");

    const pathMode = await publicSite.request.get(
      `${publicSite.baseURL}/c/${PUBLIC_TENANT_SLUG}/favicon.ico`,
      { maxRedirects: 0 },
    );
    expect(pathMode.status()).toBe(200);
    expect(pathMode.headers()["content-type"]).toContain("image/svg+xml");
  });

  test("keeps draft private, previews with no-store, then invalidates on publish", async ({
    publicSite,
  }) => {
    const headers = manageHeaders(publicSite.state.session);
    const pageResponse = await publicSite.request.get(
      `${API}/public-site/homepage/`,
      { headers },
    );
    const page = (await pageResponse.json()) as {
      row_version: number;
      sections: Array<{
        id: string;
        section_type: string;
        row_version: number;
        translations: Array<Record<string, unknown>>;
      }>;
    };
    const hero = page.sections.find(
      (section) => section.section_type === "hero",
    );
    expect(hero).toBeTruthy();
    const originalTranslations = hero!.translations;
    const marker = `Private draft ${Date.now()}`;
    const draftTranslations = originalTranslations.map((translation) =>
      translation.locale === "en"
        ? { ...translation, title: marker }
        : translation,
    );

    try {
      const draft = await publicSite.request.patch(
        `${API}/public-site/homepage/sections/${hero!.id}/`,
        {
          headers,
          data: {
            expected_version: hero!.row_version,
            translations: draftTranslations,
          },
        },
      );
      expect(draft.ok()).toBe(true);

      const publicBefore = await publicSite.request.get(
        `${publicSite.baseURL}/api/public/v1/homepage/?locale=en`,
        { headers: { Host: publicHost(publicSite.baseURL) } },
      );
      expect(await publicBefore.text()).not.toContain(marker);

      const previewIssue = await publicSite.request.post(
        `${API}/public-site/homepage/preview/`,
        { headers, data: {} },
      );
      expect(previewIssue.ok()).toBe(true);
      const { token } = (await previewIssue.json()) as { token: string };
      const preview = await publicSite.request.get(
        `${publicSite.baseURL}/api/public/v1/homepage/?locale=en&preview_token=${encodeURIComponent(token)}`,
        { headers: { Host: publicHost(publicSite.baseURL) } },
      );
      expect(preview.status()).toBe(200);
      expect(preview.headers()["cache-control"]).toContain("no-store");
      expect(await preview.text()).toContain(marker);

      const current = (await (
        await publicSite.request.get(`${API}/public-site/homepage/`, {
          headers,
        })
      ).json()) as { row_version: number };
      const publish = await publicSite.request.post(
        `${API}/public-site/homepage/publish/`,
        {
          headers,
          data: { expected_version: current.row_version },
        },
      );
      expect(publish.ok()).toBe(true);
      const publicAfter = await publicSite.request.get(
        `${publicSite.baseURL}/api/public/v1/homepage/?locale=en`,
        { headers: { Host: publicHost(publicSite.baseURL) } },
      );
      expect(await publicAfter.text()).toContain(marker);
    } finally {
      const current = (await (
        await publicSite.request.get(`${API}/public-site/homepage/`, {
          headers,
        })
      ).json()) as {
        row_version: number;
        sections: Array<{
          id: string;
          section_type: string;
          row_version: number;
        }>;
      };
      const currentHero = current.sections.find(
        (section) => section.section_type === "hero",
      );
      const restored = await publicSite.request.patch(
        `${API}/public-site/homepage/sections/${currentHero!.id}/`,
        {
          headers,
          data: {
            expected_version: currentHero!.row_version,
            translations: originalTranslations,
          },
        },
      );
      expect(restored.ok()).toBe(true);
      const finalPage = (await (
        await publicSite.request.get(`${API}/public-site/homepage/`, {
          headers,
        })
      ).json()) as { row_version: number };
      const republished = await publicSite.request.post(
        `${API}/public-site/homepage/publish/`,
        {
          headers,
          data: { expected_version: finalPage.row_version },
        },
      );
      expect(republished.ok()).toBe(true);
    }
  });
});
