import type { APIRequestContext } from "@playwright/test";
import axe from "axe-core";

import { API } from "../../support/backend";
import {
  expect,
  expectNoViewportOverflow,
  manageHeaders,
  publicFetch,
  publicTest as test,
  type PublicSiteFixture,
} from "../../support/public";
import {
  COMPANY_STORAGE_KEY,
  apiLogin,
  type Session,
} from "../../support/backend";

interface ProjectRow {
  id: string;
  code: string;
  status: string;
  is_active: boolean;
}

interface UnitRow {
  id: string;
  building: string;
  floor: string | null;
  status: string;
  is_public: boolean;
  row_version: number;
}

interface BuildingRow {
  id: string;
  code: string;
}

interface FloorRow {
  id: string;
  number: number;
}

interface FloorPublicProfile {
  floor: string;
  public_id: string;
  public_identifier: string;
  number: number;
  floor_type: string;
  is_visible: boolean;
  display_order: number;
  plan_image: string | null;
  show_unit_numbers: boolean;
  show_prices: boolean;
  show_statuses: boolean;
  show_areas: boolean;
  publication_status: "draft" | "published";
  row_version: number;
  translations: Array<{
    locale: "tg" | "ru" | "en";
    public_label: string;
    plan_alt: string;
    seo_title: string;
    seo_description: string;
  }>;
}

interface BuildingPublicProfile {
  building: string;
  public_id: string;
  public_slug: string;
  publication_status: "draft" | "published";
  row_version: number;
  floors: FloorPublicProfile[];
}

interface PublicBuildingFixture {
  project: PublicProfile;
  profile: BuildingPublicProfile;
  plannedFloor: FloorPublicProfile;
  fallbackFloor: FloorPublicProfile;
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

async function ensurePublicBuilding(
  request: APIRequestContext,
  fixture: PublicSiteFixture,
): Promise<PublicBuildingFixture> {
  const project = await ensureProject(request, fixture);
  const headers = manageHeaders(fixture.state.session);
  const buildingsResponse = await request.get(
    `${API}/buildings/?project=${project.project}&page_size=100`,
    { headers },
  );
  expect(buildingsResponse.ok()).toBeTruthy();
  const buildings = (
    (await buildingsResponse.json()) as { results: BuildingRow[] }
  ).results;
  let building = buildings.find((row) => row.code === "E2E-PUBLIC-BUILDING");
  if (!building) {
    const created = await request.post(`${API}/buildings/`, {
      headers,
      data: {
        project: project.project,
        name: "E2E Public Building",
        code: "E2E-PUBLIC-BUILDING",
        building_number: "E2E",
        construction_type: "monolithic",
        floors_above_ground: 2,
        is_active: true,
      },
    });
    if (!created.ok()) {
      throw new Error(
        `create building -> ${created.status()} ${await created.text()}`,
      );
    }
    building = (await created.json()) as BuildingRow;
  }

  const floorsResponse = await request.get(
    `${API}/floors/?building=${building.id}&page_size=100`,
    { headers },
  );
  expect(floorsResponse.ok()).toBeTruthy();
  const floors = ((await floorsResponse.json()) as { results: FloorRow[] })
    .results;
  for (const number of [1, 2]) {
    if (floors.some((row) => row.number === number)) continue;
    const created = await request.post(`${API}/floors/`, {
      headers,
      data: {
        building: building.id,
        number,
        label: `E2E floor ${number}`,
        floor_type: "residential",
        sort_order: number,
        is_active: true,
      },
    });
    if (!created.ok()) {
      throw new Error(
        `create floor -> ${created.status()} ${await created.text()}`,
      );
    }
    floors.push((await created.json()) as FloorRow);
  }

  for (const floor of floors.filter((row) => [1, 2].includes(row.number))) {
    const unitsResponse = await request.get(
      `${API}/units/?building=${building.id}&floor=${floor.id}&page_size=1`,
      { headers },
    );
    expect(unitsResponse.ok()).toBeTruthy();
    let unit = ((await unitsResponse.json()) as { results: UnitRow[] })
      .results[0];
    if (!unit) {
      const created = await request.post(`${API}/units/`, {
        headers,
        data: {
          project: project.project,
          building: building.id,
          floor: floor.id,
          floor_number: floor.number,
          number: `E2E-${floor.number}`,
          rooms: 2,
          total_area: "64.50",
          base_price: "650000.00",
          currency: "TJS",
          is_public: true,
          is_active: true,
        },
      });
      if (!created.ok()) {
        throw new Error(
          `create unit -> ${created.status()} ${await created.text()}`,
        );
      }
      unit = (await created.json()) as UnitRow;
    }
    if (!unit.is_public) {
      const publicUnit = await request.patch(`${API}/units/${unit.id}/`, {
        headers,
        data: { expected_version: unit.row_version, is_public: true },
      });
      expect(publicUnit.ok()).toBeTruthy();
      unit = (await publicUnit.json()) as UnitRow;
    }
    if (unit.status !== "available") {
      const status = await request.post(
        `${API}/units/${unit.id}/change-status/`,
        {
          headers,
          data: {
            to_status: "available",
            expected_version: unit.row_version,
          },
        },
      );
      if (!status.ok()) {
        throw new Error(
          `publish unit -> ${status.status()} ${await status.text()}`,
        );
      }
    }
  }

  const chosenFloor = floors.find((row) => row.number === 1)!;
  const fallbackFloor = floors.find((row) => row.number === 2) ?? chosenFloor;
  const endpoint = `${API}/buildings/${building.id}/public-profile/`;
  let response = await request.get(endpoint, { headers });
  expect(response.ok()).toBeTruthy();
  let profile = (await response.json()) as BuildingPublicProfile;

  for (const floor of profile.floors.filter(
    (row) => row.publication_status === "published",
  )) {
    const unpublished = await request.post(
      `${API}/floors/${floor.floor}/public-profile/unpublish/`,
      {
        headers,
        data: { expected_version: floor.row_version },
      },
    );
    expect(unpublished.ok()).toBeTruthy();
  }
  response = await request.get(endpoint, { headers });
  profile = (await response.json()) as BuildingPublicProfile;
  if (profile.publication_status === "published") {
    const unpublished = await request.post(`${endpoint}unpublish/`, {
      headers,
      data: { expected_version: profile.row_version },
    });
    expect(unpublished.ok()).toBeTruthy();
    profile = (await unpublished.json()) as BuildingPublicProfile;
  }

  const assets = await ensureAssets(request, fixture);
  const chosen = profile.floors.find((row) => row.floor === chosenFloor.id);
  if (!chosen) throw new Error("Floor-и unit дар public profile нест");
  const fallback =
    profile.floors.find((row) => row.floor === fallbackFloor.id) ?? chosen;
  const configuredFloors = profile.floors.map((floor, index) => ({
    floor: floor.floor,
    expected_version: floor.row_version,
    public_identifier: floor.public_identifier,
    is_visible: floor.floor === chosen.floor || floor.floor === fallback.floor,
    display_order: index,
    plan_image: floor.floor === chosen.floor ? assets.image : null,
    show_unit_numbers: true,
    show_prices: true,
    show_statuses: true,
    show_areas: true,
    translations: (["tg", "ru", "en"] as const).map((locale) => ({
      locale,
      public_label:
        locale === "tg"
          ? `Ошёнаи ${floor.number}`
          : locale === "ru"
            ? `Этаж ${floor.number}`
            : `Floor ${floor.number}`,
      plan_alt:
        locale === "tg"
          ? `Нақшаи ошёнаи ${floor.number}`
          : locale === "ru"
            ? `План этажа ${floor.number}`
            : `Plan of floor ${floor.number}`,
      seo_title: "",
      seo_description: "",
    })),
  }));
  const updated = await request.patch(endpoint, {
    headers,
    data: {
      expected_version: profile.row_version,
      public_slug: profile.public_slug || "e2e-public-building",
      public_progress: 64,
      public_stage: "structure",
      cover_image: assets.image,
      hero_image: assets.image,
      show_floors: true,
      show_available_units: true,
      show_prices: true,
      show_documents: true,
      show_amenities: true,
      translations: (["tg", "ru", "en"] as const).map((locale) => ({
        locale,
        title:
          locale === "tg"
            ? "Бинои оммавии E2E"
            : locale === "ru"
              ? "Публичное здание E2E"
              : "E2E public building",
        short_description: `E2E building ${locale}`,
        full_description: `E2E building full description ${locale}`,
        public_location: "Dushanbe",
        stage_label:
          locale === "tg" ? "Сохтор" : locale === "ru" ? "Каркас" : "Structure",
        status_label:
          locale === "tg"
            ? "Дар сохтмон"
            : locale === "ru"
              ? "Строится"
              : "Under construction",
        cta_label:
          locale === "tg" ? "Тамос" : locale === "ru" ? "Связаться" : "Contact",
        seo_title: "",
        seo_description: "",
        image_alt: locale === "tg" ? "Бинои E2E" : "E2E building",
      })),
      gallery: [
        {
          file: assets.image,
          sort_order: 0,
          caption_tg: "Намуди бино",
          caption_ru: "Вид здания",
          caption_en: "Building view",
          alt_tg: "Бинои E2E",
          alt_ru: "Здание E2E",
          alt_en: "E2E building",
        },
      ],
      amenities: [
        {
          key: "elevator",
          icon: "elevator",
          category: "building",
          title_tg: "Лифт",
          title_ru: "Лифт",
          title_en: "Elevator",
          description_tg: "Лифти дастрас",
          description_ru: "Доступный лифт",
          description_en: "Accessible elevator",
          sort_order: 0,
          is_visible: true,
        },
      ],
      documents: [
        {
          file: assets.document,
          document_type: "brochure",
          locale: "",
          title_tg: "Брошюраи бино",
          title_ru: "Брошюра здания",
          title_en: "Building brochure",
          sort_order: 0,
          is_public: true,
        },
      ],
      floors: configuredFloors,
    },
  });
  if (!updated.ok()) {
    throw new Error(
      `PATCH ${endpoint} -> ${updated.status()} ${await updated.text()}`,
    );
  }
  profile = (await updated.json()) as BuildingPublicProfile;
  const published = await request.post(`${endpoint}publish/`, {
    headers,
    data: { expected_version: profile.row_version },
  });
  if (!published.ok()) {
    throw new Error(
      `publish building -> ${published.status()} ${await published.text()}`,
    );
  }
  profile = (await published.json()) as BuildingPublicProfile;

  const publishIds = new Set([chosen.floor, fallback.floor]);
  for (const floor of profile.floors.filter((row) =>
    publishIds.has(row.floor),
  )) {
    const floorPublished = await request.post(
      `${API}/floors/${floor.floor}/public-profile/publish/`,
      {
        headers,
        data: { expected_version: floor.row_version },
      },
    );
    if (!floorPublished.ok()) {
      throw new Error(
        `publish floor -> ${floorPublished.status()} ${await floorPublished.text()}`,
      );
    }
  }
  profile = (await (
    await request.get(endpoint, { headers })
  ).json()) as BuildingPublicProfile;
  return {
    project,
    profile,
    plannedFloor:
      profile.floors.find((row) => row.floor === chosen.floor) ??
      profile.floors[0]!,
    fallbackFloor:
      profile.floors.find((row) => row.floor === fallback.floor) ??
      profile.floors[0]!,
  };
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
    // Ҳамон сабаб, ки дар `landing-page.spec.ts`: `scrollWidth` зери
    // `overflow-x: clip` ҳеҷ гоҳ аз `clientWidth` калон намешуд ва ин
    // assertion ҳеҷ гоҳ сурх шуда наметавонист.
    await expectNoViewportOverflow(page, "/tg/projects", 390);
  });
});

test.describe("Phase 4.4 — биноҳои оммавӣ ва ошёнаҳо", () => {
  test("project → building, TJ/RU/EN, hero, progress, statistics ва document кор мекунанд", async ({
    page,
    publicSite,
  }) => {
    const state = await ensurePublicBuilding(publicSite.request, publicSite);
    const titles = {
      tg: "Бинои оммавии E2E",
      ru: "Публичное здание E2E",
      en: "E2E public building",
    } as const;

    await page.goto(
      `${publicSite.origin}/tg/projects/${state.project.public_slug}`,
    );
    const buildingLink = page.getByRole("link", { name: titles.tg }).first();
    await expect(buildingLink).toBeVisible();
    await buildingLink.click();
    await expect(page).toHaveURL(
      new RegExp(
        `/tg/projects/${state.project.public_slug}/buildings/${state.profile.public_slug}$`,
      ),
    );
    await expect(
      page.getByRole("heading", { level: 1, name: titles.tg }),
    ).toBeVisible();
    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "64",
    );
    await expect(page.getByText("Лифт", { exact: true })).toBeVisible();
    const document = page.getByRole("link", { name: /Брошюраи бино/ });
    await expect(document).toHaveAttribute(
      "data-analytics-event",
      "building_document_download",
    );
    await expect(
      page.locator('main[data-analytics-event="building_view"]'),
    ).toHaveAttribute("data-public-building-id", state.profile.public_id);

    for (const locale of ["ru", "en"] as const) {
      await page.goto(
        `${publicSite.origin}/${locale}/projects/${state.project.public_slug}/buildings/${state.profile.public_slug}`,
      );
      await expect(
        page.getByRole("heading", { level: 1, name: titles[locale] }),
      ).toBeVisible();
    }
  });

  test("gallery ва floor selector бо keyboard, plan, unit preview, legend ва Axe кор мекунанд", async ({
    page,
    publicSite,
  }) => {
    const state = await ensurePublicBuilding(publicSite.request, publicSite);
    await page.goto(
      `${publicSite.origin}/tg/projects/${state.project.public_slug}/buildings/${state.profile.public_slug}`,
    );
    const opener = page.getByRole("button", { name: "Намуди бино" });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Галереяи бино" });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();

    const floorLinks = page.locator(".floor-selector a[data-floor-identifier]");
    await floorLinks.first().focus();
    await page.keyboard.press("End");
    await expect(floorLinks.last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(floorLinks.first()).toBeFocused();
    await page.goto(
      `${publicSite.origin}/tg/projects/${state.project.public_slug}/buildings/` +
        `${state.profile.public_slug}/floors/${state.plannedFloor.public_identifier}`,
    );
    await expect(page.locator(".floor-plan img")).toBeVisible();
    await expect(page.locator(".status-legend")).toBeVisible();
    await expect(page.locator(".unit-preview").first()).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );

    await page.addScriptTag({ content: axe.source });
    const critical = await page.evaluate(async () => {
      const result = await (
        window as unknown as {
          axe: {
            run: () => Promise<{
              violations: Array<{ impact: string | null; id: string }>;
            }>;
          };
        }
      ).axe.run();
      return result.violations.filter((row) => row.impact === "critical");
    });
    expect(critical).toEqual([]);
  });

  test("ошёнаи бе plan empty state дорад, вале рӯйхати хонаҳо боқӣ мемонад", async ({
    page,
    publicSite,
  }) => {
    const state = await ensurePublicBuilding(publicSite.request, publicSite);
    // Фикстураи `ensurePublicBuilding` ошёнаҳои 1 ва 2-ро ХУДАШ месозад,
    // бинобар ин шарти пештараи `test.skip` коди МУРДА буд: он ҳеҷ гоҳ оташ
    // намегирифт, вале агар фикстура вайрон мешуд, сенария хомӯшона
    // мегузашт ва ҳеҷ гейт инро намедид. Ҳоло вайроншавии кафолат FAIL
    // медиҳад, на skip.
    expect(
      state.fallbackFloor.floor,
      "фикстура бояд ду ошёнаи ҷудогона диҳад",
    ).not.toBe(state.plannedFloor.floor);
    await page.goto(
      `${publicSite.origin}/tg/projects/${state.project.public_slug}/buildings/` +
        `${state.profile.public_slug}/floors/${state.fallbackFloor.public_identifier}`,
    );
    await expect(
      page.getByText("Барои ин ошёна нақшаи оммавӣ ҳоло илова нашудааст."),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Хонаҳо дар ин ошёна" }),
    ).toBeVisible();
  });

  test("signed preview, building unpublish/publish, cache ва sitemap ҳамоҳанганд", async ({
    page,
    publicSite,
  }) => {
    const state = await ensurePublicBuilding(publicSite.request, publicSite);
    const headers = manageHeaders(publicSite.state.session);
    const endpoint = `${API}/buildings/${state.profile.building}/public-profile/`;
    try {
      const previewResponse = await publicSite.request.post(
        `${endpoint}preview/`,
        { headers },
      );
      expect(previewResponse.ok()).toBeTruthy();
      const preview = (await previewResponse.json()) as {
        token: string;
        url: string;
      };
      await page.goto(`${publicSite.baseURL}${preview.url}`);
      await expect(
        page.getByText("Ин preview-и draft-и бино аст"),
      ).toBeVisible();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        /noindex/,
      );

      const unpublish = await publicSite.request.post(`${endpoint}unpublish/`, {
        headers,
        data: { expected_version: state.profile.row_version },
      });
      expect(unpublish.ok()).toBeTruthy();
      const draft = (await unpublish.json()) as BuildingPublicProfile;
      const detailPath =
        `/api/public/v1/projects/${state.project.public_slug}/buildings/` +
        `${state.profile.public_slug}/?locale=tg`;
      expect(
        (await publicFetch(publicSite.request, publicSite.baseURL, detailPath))
          .status,
      ).toBe(404);
      const projectDetail = await publicFetch(
        publicSite.request,
        publicSite.baseURL,
        `/api/public/v1/projects/${state.project.public_slug}/?locale=tg`,
      );
      expect(projectDetail.body).not.toContain(state.profile.public_slug);
      const sitemap = await publicFetch(
        publicSite.request,
        publicSite.baseURL,
        "/sitemap.xml",
      );
      expect(sitemap.body).not.toContain(state.profile.public_slug);

      const published = await publicSite.request.post(`${endpoint}publish/`, {
        headers,
        data: { expected_version: draft.row_version },
      });
      expect(published.ok()).toBeTruthy();
    } finally {
      await ensurePublicBuilding(publicSite.request, publicSite);
    }
  });

  test("floor unpublish route ва selector-ро фавран хориҷ мекунад", async ({
    publicSite,
  }) => {
    const state = await ensurePublicBuilding(publicSite.request, publicSite);
    const headers = manageHeaders(publicSite.state.session);
    const floor = state.plannedFloor;
    const floorEndpoint = `${API}/floors/${floor.floor}/public-profile/`;
    try {
      const unpublish = await publicSite.request.post(
        `${floorEndpoint}unpublish/`,
        {
          headers,
          data: { expected_version: floor.row_version },
        },
      );
      expect(unpublish.ok()).toBeTruthy();
      const floorPath =
        `/api/public/v1/projects/${state.project.public_slug}/buildings/` +
        `${state.profile.public_slug}/floors/${floor.public_identifier}/?locale=tg`;
      expect(
        (await publicFetch(publicSite.request, publicSite.baseURL, floorPath))
          .status,
      ).toBe(404);
      const building = await publicFetch(
        publicSite.request,
        publicSite.baseURL,
        `/api/public/v1/projects/${state.project.public_slug}/buildings/` +
          `${state.profile.public_slug}/?locale=tg`,
      );
      expect(building.body).not.toContain(
        `"identifier":"${floor.public_identifier}"`,
      );
    } finally {
      await ensurePublicBuilding(publicSite.request, publicSite);
    }
  });

  test("dashboard editor, mobile overflow ва unknown tenant safe мебошанд", async ({
    page,
    publicSite,
  }) => {
    const state = await ensurePublicBuilding(publicSite.request, publicSite);
    await authenticateDashboard(page);
    await page.goto(
      `${publicSite.baseURL}/buildings/${state.profile.building}/public`,
    );
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Саҳифаи оммавии бино",
      }),
    ).toBeVisible();
    await page
      .getByRole("spinbutton", { name: "Progress", exact: true })
      .fill("65");
    await page.getByRole("button", { name: "Нигоҳ доштан" }).click();
    await expect(
      page.getByRole("status").filter({
        hasText: "Тағйирот нигоҳ дошта шуд",
      }),
    ).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(
      `${publicSite.origin}/tg/projects/${state.project.public_slug}/buildings/${state.profile.public_slug}`,
    );
    // Ҳамон сабаб: зери `overflow-x: clip` муқоисаи `scrollWidth` ҳеҷ гоҳ
    // сурх шуда наметавонист (гейти кӯр).
    await expectNoViewportOverflow(page, "/tg/projects/…/buildings/…", 390);

    const unknown = await publicFetch(
      publicSite.request,
      publicSite.baseURL,
      `/api/public/v1/projects/${state.project.public_slug}/buildings/` +
        `${state.profile.public_slug}/?locale=tg`,
      "e2e-no-tenant",
    );
    expect(unknown.status).toBe(404);
  });
});
