import type { APIRequestContext } from "@playwright/test";
import axe from "axe-core";

import { API } from "../support/backend";
import {
  expect,
  manageHeaders,
  publicFetch,
  publicTest as test,
  type PublicSiteFixture,
} from "../support/public";
import {
  COMPANY_STORAGE_KEY,
  apiLogin,
  type Session,
} from "../support/backend";

interface ProjectRow {
  id: string;
  code: string;
  status: string;
  is_active: boolean;
}

interface UnitRow {
  id: string;
  is_public: boolean;
  row_version: number;
}

interface PublicProfile {
  project: string;
  public_slug: string;
  publication_status: "draft" | "published";
  is_public: boolean;
  row_version: number;
  gallery: Array<{ file: string }>;
  documents: Array<{ file: string }>;
}

const SLUG = "e2e-public-project";
const RELATED_SLUG = "e2e-related-project";
const TITLE = {
  tg: "Лоиҳаи оммавии E2E",
  ru: "Публичный проект E2E",
  en: "E2E public project",
} as const;
const RELATED_TITLE = {
  tg: "Лоиҳаи монанди E2E",
  ru: "Похожий проект E2E",
  en: "Related E2E project",
} as const;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
);
let assetIds: Promise<{ image: string; document: string }> | undefined;

async function uploadPublicFile(
  request: APIRequestContext,
  fixture: PublicSiteFixture,
  {
    filename,
    contentType,
    category,
    data,
  }: {
    filename: string;
    contentType: string;
    category: string;
    data: Buffer;
  },
): Promise<string> {
  const headers = manageHeaders(fixture.state.session);
  const presignResponse = await request.post(`${API}/files/presign-upload/`, {
    headers,
    data: {
      filename,
      content_type: contentType,
      size: data.length,
      category,
      is_private: false,
    },
  });
  expect(presignResponse.ok()).toBeTruthy();
  const presign = (await presignResponse.json()) as {
    file: { id: string };
    upload: { url: string; headers: Record<string, string> };
  };
  const uploadResponse = await request.fetch(presign.upload.url, {
    method: "PUT",
    headers: presign.upload.headers,
    data,
  });
  expect(uploadResponse.ok()).toBeTruthy();
  const completeResponse = await request.post(`${API}/files/complete-upload/`, {
    headers,
    data: { file_id: presign.file.id },
  });
  expect(completeResponse.ok()).toBeTruthy();
  return presign.file.id;
}

function ensureAssets(
  request: APIRequestContext,
  fixture: PublicSiteFixture,
): Promise<{ image: string; document: string }> {
  assetIds ??= Promise.all([
    uploadPublicFile(request, fixture, {
      filename: "e2e-project.png",
      contentType: "image/png",
      category: "public-projects",
      data: PNG,
    }),
    uploadPublicFile(request, fixture, {
      filename: "e2e-brochure.pdf",
      contentType: "application/pdf",
      category: "public-project-documents",
      data: PDF,
    }),
  ]).then(([image, document]) => ({ image, document }));
  return assetIds;
}

async function ensureOnePublicUnit(
  request: APIRequestContext,
  fixture: PublicSiteFixture,
  projectId: string,
): Promise<void> {
  const headers = manageHeaders(fixture.state.session);
  const response = await request.get(
    `${API}/units/?project=${projectId}&status=available&page_size=1`,
    { headers },
  );
  expect(response.ok()).toBeTruthy();
  const unit = ((await response.json()) as { results: UnitRow[] }).results[0];
  if (!unit) throw new Error("Барои E2E хонаи дастраси demo ёфт нашуд");
  if (unit.is_public) return;
  const updated = await request.patch(`${API}/units/${unit.id}/`, {
    headers,
    data: { expected_version: unit.row_version, is_public: true },
  });
  expect(updated.ok()).toBeTruthy();
}

async function ensureProjectAt(
  request: APIRequestContext,
  fixture: PublicSiteFixture,
  {
    index,
    slug,
    titles,
    withAssets,
    progress,
  }: {
    index: number;
    slug: string;
    titles: Record<"tg" | "ru" | "en", string>;
    withAssets: boolean;
    progress: number;
  },
): Promise<PublicProfile> {
  const headers = manageHeaders(fixture.state.session);
  const projectsResponse = await request.get(`${API}/projects/?page_size=100`, {
    headers,
  });
  expect(projectsResponse.ok()).toBeTruthy();
  const rows = ((await projectsResponse.json()) as { results: ProjectRow[] })
    .results;
  let project =
    index === 0
      ? rows.find((row) => row.status === "active" && row.is_active)
      : rows.find(
          (row) =>
            row.code === "E2E-PUBLIC-RELATED" &&
            row.is_active &&
            !["archived", "cancelled"].includes(row.status),
        );
  if (!project && index > 0) {
    const createResponse = await request.post(`${API}/projects/`, {
      headers,
      data: {
        name: "E2E Related Project",
        code: "E2E-PUBLIC-RELATED",
        slug: "e2e-public-related",
        description: "Related project for Phase 4.3 browser tests",
        project_type: "residential",
        country: "TJ",
        city: "Dushanbe",
        currency: "TJS",
        is_active: true,
      },
    });
    expect(createResponse.ok()).toBeTruthy();
    project = (await createResponse.json()) as ProjectRow;
  }
  if (!project) throw new Error("Барои E2E лоиҳаи фаъоли demo ёфт нашуд");
  if (withAssets) await ensureOnePublicUnit(request, fixture, project.id);

  const endpoint = `${API}/projects/${project.id}/public-profile/`;
  const currentResponse = await request.get(endpoint, { headers });
  if (!currentResponse.ok()) {
    throw new Error(
      `GET ${endpoint} -> ${currentResponse.status()} ${await currentResponse.text()}`,
    );
  }
  let profile = (await currentResponse.json()) as PublicProfile;
  const assets = withAssets ? await ensureAssets(request, fixture) : null;

  const updateResponse = await request.patch(endpoint, {
    headers,
    data: {
      expected_version: profile.row_version,
      public_slug: profile.public_slug || slug,
      public_progress: progress,
      public_stage: "construction",
      is_featured: true,
      cover_image: assets?.image,
      hero_image: assets?.image,
      show_buildings: true,
      show_documents: true,
      show_amenities: true,
      translations: Object.entries(titles).map(([locale, title]) => ({
        locale,
        title,
        short_description: `${title}: short description`,
        full_description: `${title}: full description`,
        location_label: "Dushanbe",
        status_label: "Active",
        seo_title: title,
        seo_description: `${title}: SEO`,
        image_alt: title,
      })),
      gallery: assets
        ? [
            {
              file: assets.image,
              sort_order: 0,
              caption_tg: "Намуди лоиҳа",
              caption_ru: "Вид проекта",
              caption_en: "Project view",
              alt_tg: TITLE.tg,
              alt_ru: TITLE.ru,
              alt_en: TITLE.en,
            },
          ]
        : undefined,
      amenities: withAssets
        ? [
            {
              key: "parking",
              icon: "parking",
              category: "transport",
              title_tg: "Таваққуфгоҳ",
              title_ru: "Парковка",
              title_en: "Parking",
              description_tg: "Таваққуфгоҳи кушода",
              description_ru: "Открытая парковка",
              description_en: "Open parking",
              sort_order: 0,
              is_visible: true,
            },
          ]
        : undefined,
      documents: assets
        ? [
            {
              file: assets.document,
              document_type: "brochure",
              locale: "",
              title_tg: "Брошюраи лоиҳа",
              title_ru: "Брошюра проекта",
              title_en: "Project brochure",
              sort_order: 0,
              is_public: true,
            },
          ]
        : undefined,
    },
  });
  if (!updateResponse.ok()) {
    throw new Error(
      `PATCH ${endpoint} -> ${updateResponse.status()} ${await updateResponse.text()}`,
    );
  }
  profile = (await updateResponse.json()) as PublicProfile;

  const publishResponse = await request.post(`${endpoint}publish/`, {
    headers,
    data: { expected_version: profile.row_version },
  });
  if (!publishResponse.ok()) {
    throw new Error(
      `POST ${endpoint}publish/ -> ${publishResponse.status()} ${await publishResponse.text()}`,
    );
  }
  profile = (await publishResponse.json()) as PublicProfile;
  return profile;
}

function ensureProject(
  request: APIRequestContext,
  fixture: PublicSiteFixture,
): Promise<PublicProfile> {
  return ensureProjectAt(request, fixture, {
    index: 0,
    slug: SLUG,
    titles: TITLE,
    withAssets: true,
    progress: 55,
  });
}

function ensureRelatedProject(
  request: APIRequestContext,
  fixture: PublicSiteFixture,
): Promise<PublicProfile> {
  return ensureProjectAt(request, fixture, {
    index: 1,
    slug: RELATED_SLUG,
    titles: RELATED_TITLE,
    withAssets: false,
    progress: 15,
  });
}

async function authenticateDashboard(
  page: import("@playwright/test").Page,
): Promise<Session> {
  const session = await apiLogin(page.context().request);
  await page.context().addInitScript(
    ([key, value]: [string, string]) => {
      window.localStorage.setItem(key, value);
    },
    [COMPANY_STORAGE_KEY, session.companyId] as [string, string],
  );
  return session;
}

test.describe("Phase 4.3 — каталоги оммавӣ ва тафсилоти лоиҳа", () => {
  test("catalog, search, filter, sort ва detail дар TJ кор мекунанд", async ({
    page,
    publicSite,
  }) => {
    const profile = await ensureProject(publicSite.request, publicSite);
    await ensureRelatedProject(publicSite.request, publicSite);
    await page.goto(`${publicSite.origin}/tg/projects`);

    await expect(
      page.getByRole("heading", { level: 1, name: "Лоиҳаҳо" }),
    ).toBeVisible();
    await expect(page.getByText(TITLE.tg, { exact: true })).toBeVisible();

    await page.getByRole("textbox", { name: "Ҷустуҷӯ" }).fill("E2E");
    await page.getByLabel("Анҷомёбӣ").selectOption("upcoming");
    await page.getByLabel("Танҳо барҷастаҳо").check();
    await page.getByLabel("Тартиб").selectOption("progress");
    await page.getByRole("button", { name: "Нишон додан" }).click();
    await expect(page).toHaveURL(/search=E2E/);
    await expect(page).toHaveURL(/completion=upcoming/);
    await expect(page).toHaveURL(/featured=true/);
    await expect(page.getByText(TITLE.tg, { exact: true })).toBeVisible();

    await page.getByRole("link", { name: TITLE.tg }).first().click();
    await expect(page).toHaveURL(
      new RegExp(`/tg/projects/${profile.public_slug}$`),
    );
    await expect(
      page.getByRole("heading", { level: 1, name: TITLE.tg }),
    ).toBeVisible();
    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "55",
    );
    await expect(page.getByRole("button", { name: /Мубодила/ })).toBeVisible();
    await expect(
      page.locator('main[data-analytics-event="project_view"]'),
    ).toHaveAttribute("data-analytics-event", "project_view");
    await expect(
      page.getByRole("button", { name: /Мубодила/ }),
    ).toHaveAttribute("data-analytics-event", "project_social_click");
    await expect(
      page.getByRole("heading", { level: 2, name: "Биноҳо" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Хулосаи хонаҳо" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Имкониятҳо" }),
    ).toBeVisible();
    await expect(page.getByText("Таваққуфгоҳ", { exact: true })).toBeVisible();
    const documentLink = page.getByRole("link", {
      name: /Брошюраи лоиҳа/,
    });
    await expect(documentLink).toBeVisible();
    await expect(documentLink).toHaveAttribute(
      "data-analytics-event",
      "project_document_download",
    );
    const documentUrl = await documentLink.getAttribute("href");
    expect(documentUrl).toBeTruthy();
    const documentResponse = await publicSite.request.get(documentUrl!);
    expect(documentResponse.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 2, name: "Лоиҳаҳои монанд" }),
    ).toBeVisible();
    await expect(
      page.getByText(RELATED_TITLE.tg, { exact: true }),
    ).toBeVisible();

    const galleryOpener = page.getByRole("button", {
      name: "Намуди лоиҳа",
    });
    await expect(galleryOpener).toHaveAttribute(
      "data-analytics-event",
      "project_gallery_open",
    );
    await galleryOpener.click();
    const dialog = page.getByRole("dialog", { name: "Gallery" });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(galleryOpener).toBeFocused();

    const structuredData = JSON.parse(
      (await page
        .locator('script[type="application/ld+json"]')
        .textContent()) ?? "{}",
    ) as { "@graph"?: Array<{ "@type"?: string }> };
    expect(structuredData["@graph"]?.map((node) => node["@type"])).toEqual(
      expect.arrayContaining(["Organization", "BreadcrumbList", "WebPage"]),
    );

    await page.addScriptTag({ content: axe.source });
    const criticalViolations = await page.evaluate(async () => {
      const result = await (
        window as unknown as {
          axe: {
            run: () => Promise<{
              violations: Array<{ impact: string | null; id: string }>;
            }>;
          };
        }
      ).axe.run();
      return result.violations.filter(
        (violation) => violation.impact === "critical",
      );
    });
    expect(criticalViolations).toEqual([]);
  });

  test("як slug бо тарҷумаҳои RU ва EN кушода мешавад", async ({
    page,
    publicSite,
  }) => {
    const profile = await ensureProject(publicSite.request, publicSite);
    for (const locale of ["ru", "en"] as const) {
      await page.goto(
        `${publicSite.origin}/${locale}/projects/${profile.public_slug}`,
      );
      await expect(
        page.getByRole("heading", { level: 1, name: TITLE[locale] }),
      ).toBeVisible();
    }
  });

  test("pagination, deterministic sorting ва landing link кор мекунанд", async ({
    page,
    publicSite,
  }) => {
    const profile = await ensureProject(publicSite.request, publicSite);
    await ensureRelatedProject(publicSite.request, publicSite);

    const firstPage = await publicFetch(
      publicSite.request,
      publicSite.baseURL,
      "/api/public/v1/projects/?locale=tg&sort=progress&page=1&page_size=1",
    );
    expect(firstPage.status).toBe(200);
    const firstPayload = JSON.parse(firstPage.body) as {
      count: number;
      page: number;
      total_pages: number;
      next: string | null;
      results: Array<{ slug: string; progress: number }>;
    };
    expect(firstPayload.count).toBeGreaterThanOrEqual(2);
    expect(firstPayload.page).toBe(1);
    expect(firstPayload.total_pages).toBeGreaterThanOrEqual(2);
    expect(firstPayload.next).toContain("page=2");
    expect(firstPayload.results[0]?.slug).toBe(profile.public_slug);

    const secondPage = await publicFetch(
      publicSite.request,
      publicSite.baseURL,
      "/api/public/v1/projects/?locale=tg&sort=progress&page=2&page_size=1",
    );
    expect(secondPage.status).toBe(200);
    const secondPayload = JSON.parse(secondPage.body) as {
      page: number;
      previous: string | null;
      results: Array<{ slug: string }>;
    };
    expect(secondPayload.page).toBe(2);
    expect(secondPayload.previous).toContain("page=1");
    expect(secondPayload.results[0]?.slug).not.toBe(profile.public_slug);

    await page.goto(`${publicSite.origin}/tg`);
    const featuredLink = page.getByRole("link", { name: TITLE.tg }).first();
    await expect(featuredLink).toBeVisible();
    await featuredLink.click();
    await expect(page).toHaveURL(
      new RegExp(`/tg/projects/${profile.public_slug}$`),
    );
  });

  test("draft preview, publish/unpublish ва cache invalidation кор мекунанд", async ({
    page,
    publicSite,
  }) => {
    const original = await ensureProject(publicSite.request, publicSite);
    const headers = manageHeaders(publicSite.state.session);
    const endpoint = `${API}/projects/${original.project}/public-profile/`;
    try {
      const warm = await publicFetch(
        publicSite.request,
        publicSite.baseURL,
        `/api/public/v1/projects/${original.public_slug}/?locale=tg`,
      );
      expect(warm.status).toBe(200);

      const unpublish = await publicSite.request.post(`${endpoint}unpublish/`, {
        headers,
        data: { expected_version: original.row_version },
      });
      expect(unpublish.ok()).toBeTruthy();
      let draft = (await unpublish.json()) as PublicProfile;

      const hiddenDetail = await publicFetch(
        publicSite.request,
        publicSite.baseURL,
        `/api/public/v1/projects/${original.public_slug}/?locale=tg`,
      );
      expect(hiddenDetail.status).toBe(404);
      const hiddenCatalog = await publicFetch(
        publicSite.request,
        publicSite.baseURL,
        "/api/public/v1/projects/?locale=tg",
      );
      expect(hiddenCatalog.body).not.toContain(TITLE.tg);
      const hiddenSitemap = await publicFetch(
        publicSite.request,
        publicSite.baseURL,
        "/sitemap.xml",
      );
      expect(hiddenSitemap.body).not.toContain(original.public_slug);

      const previewResponse = await publicSite.request.post(
        `${endpoint}preview/`,
        { headers },
      );
      expect(previewResponse.ok()).toBeTruthy();
      const preview = (await previewResponse.json()) as {
        token: string;
        url: string;
      };
      expect(preview.url).toContain(
        `/c/demo/tg/projects/${original.public_slug}?preview_token=`,
      );
      await page.goto(`${publicSite.baseURL}${preview.url}`);
      await expect(page.getByText("Ин preview-и draft аст")).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 1, name: TITLE.tg }),
      ).toBeVisible();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        /noindex/,
      );

      const edit = await publicSite.request.patch(endpoint, {
        headers,
        data: {
          expected_version: draft.row_version,
          public_progress: 56,
        },
      });
      expect(edit.ok()).toBeTruthy();
      draft = (await edit.json()) as PublicProfile;
      const stalePreview = await publicFetch(
        publicSite.request,
        publicSite.baseURL,
        `/api/public/v1/projects/${original.public_slug}/?locale=tg&preview_token=${encodeURIComponent(preview.token)}`,
      );
      expect(stalePreview.status).toBe(401);

      const publish = await publicSite.request.post(`${endpoint}publish/`, {
        headers,
        data: { expected_version: draft.row_version },
      });
      expect(publish.ok()).toBeTruthy();
      const publishedDetail = await publicFetch(
        publicSite.request,
        publicSite.baseURL,
        `/api/public/v1/projects/${original.public_slug}/?locale=tg`,
      );
      expect(publishedDetail.status).toBe(200);
      expect(publishedDetail.body).toContain('"value":56');
    } finally {
      await ensureProject(publicSite.request, publicSite);
    }
  });

  test("dashboard public editor content-ро нигоҳ медорад ва preview мекушояд", async ({
    page,
    publicSite,
  }) => {
    const profile = await ensureProject(publicSite.request, publicSite);
    await authenticateDashboard(page);
    await page.goto(`${publicSite.baseURL}/projects/${profile.project}/public`);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Саҳифаи оммавии лоиҳа",
      }),
    ).toBeVisible();
    const progress = page.getByLabel("Пешрафт");
    await progress.fill("57");
    await page.getByRole("button", { name: "Нигоҳ доштан" }).click();
    await expect(
      page.getByRole("status").filter({
        hasText: "Тағйирот нигоҳ дошта шуд",
      }),
    ).toBeVisible();

    const popupPromise = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Preview" }).click();
    const popup = await popupPromise;
    await expect(popup).toHaveURL(
      new RegExp(`/c/demo/tg/projects/${profile.public_slug}\\?preview_token=`),
    );
    await expect(popup.getByText("Ин preview-и draft аст")).toBeVisible();
    await popup.close();
    await ensureProject(publicSite.request, publicSite);
  });

  test("public API ва sitemap танҳо лоиҳаи published-ро медиҳанд", async ({
    publicSite,
  }) => {
    const profile = await ensureProject(publicSite.request, publicSite);
    const catalog = await publicFetch(
      publicSite.request,
      publicSite.baseURL,
      "/api/public/v1/projects/?locale=en&sort=featured",
    );
    expect(catalog.status).toBe(200);
    expect(catalog.body).toContain(TITLE.en);
    expect(catalog.body).not.toContain('"project"');

    const sitemap = await publicFetch(
      publicSite.request,
      publicSite.baseURL,
      "/sitemap.xml",
    );
    expect(sitemap.status).toBe(200);
    expect(sitemap.body).toContain(`/tg/projects/${profile.public_slug}`);
    expect(sitemap.body).toContain(`/ru/projects/${profile.public_slug}`);
    expect(sitemap.body).toContain(`/en/projects/${profile.public_slug}`);
  });

  test("дар mobile overflow-и уфуқӣ нест", async ({ page, publicSite }) => {
    await ensureProject(publicSite.request, publicSite);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${publicSite.origin}/tg/projects`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });
});
