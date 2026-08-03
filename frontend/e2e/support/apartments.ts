// Фикстураи E2E-и каталоги оммавии квартираҳо (Phase 4.5).
//
// Вазифа: tenant-и demo-ро тавассути manage API-и ВОҚЕӢ ба як ҳолати
// МАЪЛУМ ва ТАКРОРШАВАНДА меорад:
//
//   сайт published + `feature_apartments` фаъол
//     -> лоиҳа published
//       -> бинои ҷудогонаи `E2E-APT-BUILDING` published (2 ошёнаи published)
//         -> 14 квартираи published бо профили гуногун + 1 квартираи DRAFT
//
// *** ЧАРО БИНОИ ҶУДОГОНА ***
// Занҷири волидайни §5-и қарордод талаб мекунад, ки лоиҳа, бино ва ошёна
// ҳамагӣ published бошанд. Агар фикстура биноҳои мавҷудаи demo-ро мегирифт,
// он бо фикстураи Phase 4.3/4.4 (`e2e/public/projects-catalog.spec.ts`, бинои
// `E2E-PUBLIC-BUILDING`) дар як ҳуҷайра меҷангид: ҳарду ҳамон профилро бо
// матни ГУНОГУН PATCH мекарданд ва тартиби иҷро натиҷаро муайян мекард.
// Бинои алоҳида ин бархӯрдро тамоман нест мекунад ва ба ҳар тест имкон
// медиҳад, ки шумораи ДАҚИҚИ натиҷаро санҷад (`?building=<slug>`).
//
// *** ЧАРО ФИКСТУРА CONVERGE МЕКУНАД, НА DELETE/CREATE ***
// `sold` дар матритсаи гузариши ҳолат ҳолати ТЕРМИНАЛӢ аст
// (`apps/properties/services.py`) — квартираи фурӯхташуда ҳеҷ гоҳ ба
// `available` барнамегардад. Пас «тозакунии пурра» имконнопазир аст ва
// такроршавандагӣ на бо нест кардан, балки бо CONVERGENCE ба ҳолати
// каноникӣ таъмин мешавад: ҳар давр ҳамон 15 квартираро бо ҳамон профил
// пайдо мекунад ё месозад. Ҳар тағйире, ки худи ТЕСТ мекунад (publish/
// unpublish), дар `finally`-и ҳамон тест бармегардонида мешавад, ва
// `restoreApartmentFixture` дар охири worker ҳамон convergence-ро такрор
// мекунад — маҷмӯа ду бор пай дар пай ҳамон натиҷаро медиҳад.

import {
  expect as playwrightExpect,
  test as base,
  type APIRequestContext,
  type Locator,
  type Page,
  type Response,
} from "@playwright/test";

import { API, type Session } from "./backend";
import {
  ensurePublicSitePublished,
  manageHeaders,
  publicOrigin,
  waitForPublicPage,
  type PublicSiteState,
} from "./public";

/** Коди бинои ҷудогонаи каталог — ҳеҷ фикстураи дигар ба он даст намерасонад. */
export const APT_BUILDING_CODE = "E2E-APT-BUILDING";

/** Префикси рақами квартираҳои фикстура. */
export const APT_UNIT_PREFIX = "APT-E2E-";

/** Рақами квартирае, ки ҲАМЕША draft мемонад (санҷиши «дар каталог нест»). */
export const APT_DRAFT_UNIT_NUMBER = `${APT_UNIT_PREFIX}901`;

/** PNG-и 1x1 — cover-и квартира ва hero-и бино (publish бе тасвир манъ аст). */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

/** Забонҳои сайти оммавӣ (ҳамон рӯйхати backend). */
const LOCALES = ["tg", "ru", "en"] as const;
type PublicLocale = (typeof LOCALES)[number];

/**
 * Тавсифи як квартираи фикстура.
 *
 * Қиматҳо ҚАСДАН пароканда интихоб шудаанд: ҳар филтри §66 (ҳуҷра, масоҳат,
 * нарх, ҳолат, самт, ошёна) ақаллан як зермаҷмӯаи ҒАЙРИХОЛӢ ва як
 * зермаҷмӯаи ХОЛӢ дошта бошад, вагарна тест «филтр кор мекунад»-ро аз
 * «филтр умуман нодида гирифта мешавад» фарқ карда наметавонист.
 */
export interface ApartmentSpec {
  number: string;
  /** Рақами ошёна (1 ё 2). */
  floor: 1 | 2;
  rooms: number;
  bedrooms: number;
  /** Масоҳати умумӣ — сатри Decimal (§4: ҳеҷ гоҳ float). */
  area: string;
  /** Нархи базавӣ — сатри Decimal. */
  price: string;
  /** Ҳолати ДОХИЛИИ объект (mapping-и оммавӣ дар §3). */
  status: "available" | "reserved" | "sold" | "not_for_sale";
  /** Ҳолати ОММАВИИ интизорӣ — ҳамон mapping-и §3. */
  publicStatus: "available" | "reserved" | "sold" | "not_available";
  orientation: string;
  /** `false` -> `price: null` + `price_display` (§4). */
  showPrice: boolean;
  featured: boolean;
  /** Ин квартира ҲЕҶ ГОҲ нашр намешавад. */
  draft?: true;
}

/**
 * Ҳолати каноникии каталог.
 *
 * 14 квартираи published (аз ҳадди 12-и як саҳифа зиёд -> ду саҳифа) + 1
 * draft. Тақсимот: ҳуҷраҳо 1..5, масоҳат 38..130, нарх 190 000..790 000 TJS,
 * ҳолатҳо available/reserved/sold/not_available, самтҳо north/south/east/west,
 * як квартира бо нархи ПИНҲОН ва ду квартираи «Тавсияшуда».
 */
export const APARTMENT_SPECS: readonly ApartmentSpec[] = [
  {
    number: `${APT_UNIT_PREFIX}101`,
    floor: 1,
    rooms: 1,
    bedrooms: 1,
    area: "38.00",
    price: "190000.00",
    status: "available",
    publicStatus: "available",
    orientation: "north",
    showPrice: true,
    featured: true,
  },
  {
    number: `${APT_UNIT_PREFIX}102`,
    floor: 1,
    rooms: 1,
    bedrooms: 1,
    area: "40.00",
    price: "205000.00",
    status: "available",
    publicStatus: "available",
    orientation: "south",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}103`,
    floor: 1,
    rooms: 2,
    bedrooms: 2,
    area: "52.00",
    price: "275000.00",
    status: "available",
    publicStatus: "available",
    orientation: "east",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}104`,
    floor: 1,
    rooms: 2,
    bedrooms: 2,
    area: "55.00",
    price: "290000.00",
    status: "available",
    publicStatus: "available",
    orientation: "west",
    showPrice: false,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}105`,
    floor: 1,
    rooms: 3,
    bedrooms: 3,
    area: "74.00",
    price: "410000.00",
    status: "available",
    publicStatus: "available",
    orientation: "north",
    showPrice: true,
    featured: true,
  },
  {
    number: `${APT_UNIT_PREFIX}106`,
    floor: 1,
    rooms: 3,
    bedrooms: 3,
    area: "78.00",
    price: "430000.00",
    status: "reserved",
    publicStatus: "reserved",
    orientation: "south",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}107`,
    floor: 1,
    rooms: 4,
    bedrooms: 4,
    area: "96.00",
    price: "560000.00",
    status: "available",
    publicStatus: "available",
    orientation: "east",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}201`,
    floor: 2,
    rooms: 1,
    bedrooms: 1,
    area: "39.00",
    price: "200000.00",
    status: "available",
    publicStatus: "available",
    orientation: "west",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}202`,
    floor: 2,
    rooms: 2,
    bedrooms: 2,
    area: "54.00",
    price: "285000.00",
    status: "available",
    publicStatus: "available",
    orientation: "north",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}203`,
    floor: 2,
    rooms: 2,
    bedrooms: 2,
    area: "57.00",
    price: "300000.00",
    status: "available",
    publicStatus: "available",
    orientation: "south",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}204`,
    floor: 2,
    rooms: 3,
    bedrooms: 3,
    area: "76.00",
    price: "420000.00",
    status: "sold",
    publicStatus: "sold",
    orientation: "east",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}205`,
    floor: 2,
    rooms: 3,
    bedrooms: 3,
    area: "80.00",
    price: "445000.00",
    status: "available",
    publicStatus: "available",
    orientation: "west",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}206`,
    floor: 2,
    rooms: 4,
    bedrooms: 4,
    area: "99.00",
    price: "580000.00",
    status: "available",
    publicStatus: "available",
    orientation: "north",
    showPrice: true,
    featured: false,
  },
  {
    number: `${APT_UNIT_PREFIX}207`,
    floor: 2,
    rooms: 5,
    bedrooms: 5,
    area: "130.00",
    price: "790000.00",
    status: "not_for_sale",
    publicStatus: "not_available",
    orientation: "south",
    showPrice: true,
    featured: false,
  },
  {
    number: APT_DRAFT_UNIT_NUMBER,
    floor: 1,
    rooms: 2,
    bedrooms: 2,
    area: "60.00",
    price: "320000.00",
    status: "available",
    publicStatus: "available",
    orientation: "east",
    showPrice: true,
    featured: false,
    draft: true,
  },
];

/** Квартираҳое, ки ҲАТМАН дар каталоги оммавӣ ҳастанд. */
export const PUBLISHED_SPECS: readonly ApartmentSpec[] = APARTMENT_SPECS.filter(
  (spec) => spec.draft !== true,
);

/** Шумораи интизории натиҷа дар каталоги биноии фикстура. */
export const PUBLISHED_COUNT = PUBLISHED_SPECS.length;

// --- моделҳои сабуки ҷавоб ---------------------------------------------------

interface UnitRow {
  id: string;
  number: string;
  status: string;
  floor: string | null;
  row_version: number;
}

interface FloorRow {
  id: string;
  number: number;
}

interface FloorProfileRow {
  floor: string;
  number: number;
  public_identifier: string;
  is_visible: boolean;
  publication_status: string;
  row_version: number;
}

interface BuildingProfileRow {
  building: string;
  public_slug: string;
  publication_status: string;
  is_public: boolean;
  row_version: number;
  floors: FloorProfileRow[];
}

interface ProjectProfileRow {
  project: string;
  public_slug: string;
  publication_status: string;
  is_public: boolean;
  row_version: number;
}

export interface UnitPublicProfileRow {
  unit: string;
  public_id: string;
  public_slug: string;
  publication_status: "draft" | "published" | "unpublished";
  is_public: boolean;
  is_featured: boolean;
  show_price: boolean;
  row_version: number;
}

/** Як квартираи фикстура пас аз convergence. */
export interface ApartmentUnit {
  spec: ApartmentSpec;
  id: string;
  profile: UnitPublicProfileRow;
}

export interface ApartmentFixtureData {
  site: PublicSiteState;
  session: Session;
  /** Slug-и оммавии лоиҳа — филтри `project`. */
  projectSlug: string;
  projectId: string;
  /** Slug-и оммавии бино — филтри `building` ва ҳудуди ҳисоби натиҷа. */
  buildingSlug: string;
  buildingId: string;
  /** `identifier`-и ошёнаҳои оммавӣ — филтри `floor`. */
  floorIdentifiers: { one: string; two: string };
  units: ApartmentUnit[];
  draft: ApartmentUnit;
  imageId: string;
}

// --- HTTP-и хурди manage API -------------------------------------------------

class Manage {
  constructor(
    private readonly request: APIRequestContext,
    private readonly session: Session,
  ) {}

  private get headers(): Record<string, string> {
    return manageHeaders(this.session);
  }

  async get<T>(path: string): Promise<T> {
    const response = await this.request.get(`${API}${path}`, {
      headers: this.headers,
    });
    if (!response.ok()) {
      throw new Error(
        `GET ${path} -> ${response.status()} ${await response.text()}`,
      );
    }
    return (await response.json()) as T;
  }

  async post<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.request.post(`${API}${path}`, {
      headers: this.headers,
      data,
    });
    if (!response.ok()) {
      throw new Error(
        `POST ${path} -> ${response.status()} ${await response.text()}`,
      );
    }
    return (await response.json()) as T;
  }

  async patch<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.request.patch(`${API}${path}`, {
      headers: this.headers,
      data,
    });
    if (!response.ok()) {
      throw new Error(
        `PATCH ${path} -> ${response.status()} ${await response.text()}`,
      );
    }
    return (await response.json()) as T;
  }
}

/** Файли оммавии тасвир: presign -> PUT -> complete (ҷараёни ВОҚЕИИ корбар). */
async function uploadPublicImage(
  request: APIRequestContext,
  session: Session,
  filename: string,
): Promise<string> {
  const manage = new Manage(request, session);
  const presign = await manage.post<{
    file: { id: string };
    upload: { url: string; headers: Record<string, string> };
  }>("/files/presign-upload/", {
    filename,
    content_type: "image/png",
    size: PNG.length,
    category: "public-apartments",
    is_private: false,
  });
  const put = await request.fetch(presign.upload.url, {
    method: "PUT",
    headers: presign.upload.headers,
    data: PNG,
  });
  if (!put.ok())
    throw new Error(`PUT ${filename} -> ${put.status()} ${await put.text()}`);
  await manage.post("/files/complete-upload/", { file_id: presign.file.id });
  return presign.file.id;
}

/** `feature_apartments` фаъол + сайт published (идемпотент). */
async function ensureApartmentsFeature(
  request: APIRequestContext,
  session: Session,
): Promise<void> {
  const manage = new Manage(request, session);
  let settings = await manage.get<{
    row_version: number;
    status: string;
    feature_apartments: boolean;
  }>("/public-site/settings/");
  if (!settings.feature_apartments) {
    settings = await manage.patch("/public-site/settings/", {
      expected_version: settings.row_version,
      feature_apartments: true,
    });
  }
  if (settings.status !== "published") {
    settings = await manage.post("/public-site/settings/publish/", {
      expected_version: settings.row_version,
    });
  }
  if (!settings.feature_apartments || settings.status !== "published") {
    throw new Error(
      `сайт ба ҳолати лозимӣ наомад: status=${settings.status} apartments=${settings.feature_apartments}`,
    );
  }
}

function localeText(
  locale: PublicLocale,
  tg: string,
  ru: string,
  en: string,
): string {
  return locale === "tg" ? tg : locale === "ru" ? ru : en;
}

/** Лоиҳаи фаъоли demo published (агар аллакай бошад — ҳеҷ навиштан нест). */
async function ensurePublishedProject(
  request: APIRequestContext,
  session: Session,
): Promise<{ id: string; slug: string }> {
  const manage = new Manage(request, session);
  const projects = await manage.get<{
    results: Array<{ id: string; status: string; is_active: boolean }>;
  }>("/projects/?page_size=100");
  const project = projects.results.find(
    (row) => row.status === "active" && row.is_active,
  );
  if (!project) throw new Error("Барои E2E лоиҳаи фаъоли demo ёфт нашуд");

  let profile = await manage.get<ProjectProfileRow>(
    `/projects/${project.id}/public-profile/`,
  );
  if (profile.publication_status === "published" && profile.is_public) {
    return { id: project.id, slug: profile.public_slug };
  }
  profile = await manage.patch<ProjectProfileRow>(
    `/projects/${project.id}/public-profile/`,
    {
      expected_version: profile.row_version,
      public_slug: profile.public_slug || "e2e-apartments-project",
      translations: LOCALES.map((locale) => ({
        locale,
        title: localeText(
          locale,
          "Лоиҳаи квартираҳои E2E",
          "Проект квартир E2E",
          "E2E apartments project",
        ),
        short_description: localeText(
          locale,
          "Тавсифи кӯтоҳ",
          "Краткое описание",
          "Short description",
        ),
        full_description: localeText(
          locale,
          "Тавсифи пурра",
          "Полное описание",
          "Full description",
        ),
        location_label: "Dushanbe",
        status_label: localeText(locale, "Фаъол", "Активен", "Active"),
        seo_title: "",
        seo_description: "",
        image_alt: "",
      })),
    },
  );
  profile = await manage.post<ProjectProfileRow>(
    `/projects/${project.id}/public-profile/publish/`,
    { expected_version: profile.row_version },
  );
  return { id: project.id, slug: profile.public_slug };
}

/** Бинои ҷудогонаи каталог бо ду ошёнаи published (идемпотент). */
async function ensurePublishedBuilding(
  request: APIRequestContext,
  session: Session,
  projectId: string,
  imageId: string,
): Promise<{
  id: string;
  slug: string;
  floors: { one: FloorRow; two: FloorRow };
  identifiers: { one: string; two: string };
}> {
  const manage = new Manage(request, session);
  const list = await manage.get<{
    results: Array<{ id: string; code: string }>;
  }>(`/buildings/?project=${projectId}&page_size=100`);
  let buildingId =
    list.results.find((row) => row.code === APT_BUILDING_CODE)?.id ?? null;
  if (buildingId === null) {
    const created = await manage.post<{ id: string }>("/buildings/", {
      project: projectId,
      name: "E2E Apartments Building",
      code: APT_BUILDING_CODE,
      building_number: "APT",
      construction_type: "monolithic",
      floors_above_ground: 2,
      is_active: true,
    });
    buildingId = created.id;
  }

  const floorList = await manage.get<{ results: FloorRow[] }>(
    `/floors/?building=${buildingId}&page_size=100`,
  );
  const floors = [...floorList.results];
  for (const number of [1, 2] as const) {
    if (floors.some((row) => row.number === number)) continue;
    floors.push(
      await manage.post<FloorRow>("/floors/", {
        building: buildingId,
        number,
        label: `E2E floor ${number}`,
        floor_type: "residential",
        sort_order: number,
        is_active: true,
      }),
    );
  }
  const floorOne = floors.find((row) => row.number === 1);
  const floorTwo = floors.find((row) => row.number === 2);
  if (!floorOne || !floorTwo) throw new Error("Ошёнаҳои 1 ва 2 сохта нашуданд");

  const endpoint = `/buildings/${buildingId}/public-profile/`;
  let profile = await manage.get<BuildingProfileRow>(endpoint);
  if (profile.publication_status !== "published" || !profile.is_public) {
    profile = await manage.patch<BuildingProfileRow>(endpoint, {
      expected_version: profile.row_version,
      public_slug: profile.public_slug || "e2e-apt-building",
      cover_image: imageId,
      hero_image: imageId,
      show_floors: true,
      show_available_units: true,
      show_prices: true,
      translations: LOCALES.map((locale) => ({
        locale,
        title: localeText(
          locale,
          "Бинои квартираҳои E2E",
          "Дом квартир E2E",
          "E2E apartments building",
        ),
        short_description: localeText(
          locale,
          "Тавсифи кӯтоҳ",
          "Краткое описание",
          "Short description",
        ),
        full_description: localeText(
          locale,
          "Тавсифи пурра",
          "Полное описание",
          "Full description",
        ),
        public_location: "Dushanbe",
        stage_label: localeText(locale, "Сохтор", "Каркас", "Structure"),
        status_label: localeText(
          locale,
          "Дар сохтмон",
          "Строится",
          "Under construction",
        ),
        cta_label: localeText(locale, "Тамос", "Связаться", "Contact"),
        seo_title: "",
        seo_description: "",
        image_alt: localeText(
          locale,
          "Бинои E2E",
          "Здание E2E",
          "E2E building",
        ),
      })),
      floors: profile.floors.map((floor, index) => ({
        floor: floor.floor,
        expected_version: floor.row_version,
        public_identifier: floor.public_identifier || `floor-${floor.number}`,
        is_visible: true,
        display_order: index,
        show_unit_numbers: true,
        show_prices: true,
        show_statuses: true,
        show_areas: true,
        translations: LOCALES.map((locale) => ({
          locale,
          public_label: localeText(
            locale,
            `Ошёнаи ${floor.number}`,
            `Этаж ${floor.number}`,
            `Floor ${floor.number}`,
          ),
          plan_alt: "",
          seo_title: "",
          seo_description: "",
        })),
      })),
    });
    profile = await manage.post<BuildingProfileRow>(`${endpoint}publish/`, {
      expected_version: profile.row_version,
    });
  }

  profile = await manage.get<BuildingProfileRow>(endpoint);
  for (const floor of profile.floors) {
    if (floor.publication_status === "published" && floor.is_visible) continue;
    await manage.post(`/floors/${floor.floor}/public-profile/publish/`, {
      expected_version: floor.row_version,
    });
  }
  profile = await manage.get<BuildingProfileRow>(endpoint);

  const identifierOf = (floorId: string): string => {
    const row = profile.floors.find((item) => item.floor === floorId);
    if (!row) throw new Error(`Профили оммавии ошёнаи ${floorId} нест`);
    if (row.publication_status !== "published") {
      throw new Error(
        `Ошёнаи ${row.number} нашр нашуд: ${row.publication_status}`,
      );
    }
    return row.public_identifier;
  };

  return {
    id: buildingId,
    slug: profile.public_slug,
    floors: { one: floorOne, two: floorTwo },
    identifiers: {
      one: identifierOf(floorOne.id),
      two: identifierOf(floorTwo.id),
    },
  };
}

/**
 * Гузариши ҳолати объект бо роҳи ВОҚЕИИ матритса.
 *
 * `sold` танҳо аз `booked` дастрас аст ва `reserved` танҳо аз `available` —
 * бинобар ин роҳ ҳамчун занҷир дода мешавад, на як қадам.
 */
const STATUS_PATH: Record<ApartmentSpec["status"], readonly string[]> = {
  available: ["available"],
  reserved: ["available", "reserved"],
  sold: ["available", "booked", "sold"],
  not_for_sale: ["not_for_sale"],
};

async function ensureUnit(
  request: APIRequestContext,
  session: Session,
  {
    spec,
    projectId,
    buildingId,
    floorId,
    imageId,
    displayOrder,
    existing,
  }: {
    spec: ApartmentSpec;
    projectId: string;
    buildingId: string;
    floorId: string;
    imageId: string;
    displayOrder: number;
    existing: UnitRow | undefined;
  },
): Promise<ApartmentUnit> {
  const manage = new Manage(request, session);
  let unit =
    existing ??
    (await manage.post<UnitRow>("/units/", {
      project: projectId,
      building: buildingId,
      floor: floorId,
      floor_number: spec.floor,
      number: spec.number,
      rooms: spec.rooms,
      bedrooms: spec.bedrooms,
      bathrooms: 1,
      total_area: spec.area,
      living_area: spec.area,
      orientation: spec.orientation,
      currency: "TJS",
      base_price: spec.price,
      is_active: true,
    }));

  if (unit.status !== spec.status) {
    for (const to of STATUS_PATH[spec.status]) {
      if (unit.status === to) continue;
      unit = await manage.post<UnitRow>(`/units/${unit.id}/change-status/`, {
        to_status: to,
        expected_version: unit.row_version,
        reason: "e2e apartments fixture",
      });
    }
  }

  const endpoint = `/units/${unit.id}/public/`;
  let profile = await manage.get<UnitPublicProfileRow>(endpoint);
  profile = await manage.patch<UnitPublicProfileRow>(endpoint, {
    expected_version: profile.row_version,
    public_title: `Хонаи ${spec.number}`,
    is_featured: spec.featured,
    display_order: displayOrder,
    cover_image: imageId,
    show_unit_number: true,
    show_price: spec.showPrice,
    show_price_per_m2: spec.showPrice,
    show_status: true,
    show_area: true,
    show_floor: true,
    show_project: true,
    show_building: true,
    show_features: true,
    translations: LOCALES.map((locale) => ({
      locale,
      public_title: `Хонаи ${spec.number}`,
      short_description: localeText(
        locale,
        `Квартираи ${spec.number}`,
        `Квартира ${spec.number}`,
        `Apartment ${spec.number}`,
      ),
    })),
  });

  if (spec.draft === true) {
    if (profile.publication_status === "published") {
      profile = await manage.post<UnitPublicProfileRow>(
        `${endpoint}unpublish/`,
        {
          expected_version: profile.row_version,
        },
      );
    }
  } else if (profile.publication_status !== "published" || !profile.is_public) {
    profile = await manage.post<UnitPublicProfileRow>(`${endpoint}publish/`, {
      expected_version: profile.row_version,
    });
  }

  return { spec, id: unit.id, profile };
}

/** Профили оммавии квартира — ҳамеша версияи ТОЗА (барои expected_version). */
export async function readUnitProfile(
  request: APIRequestContext,
  session: Session,
  unitId: string,
): Promise<UnitPublicProfileRow> {
  return new Manage(request, session).get<UnitPublicProfileRow>(
    `/units/${unitId}/public/`,
  );
}

/** Квартираро нашр мекунад (идемпотент). */
export async function publishUnit(
  request: APIRequestContext,
  session: Session,
  unitId: string,
): Promise<UnitPublicProfileRow> {
  const manage = new Manage(request, session);
  const current = await manage.get<UnitPublicProfileRow>(
    `/units/${unitId}/public/`,
  );
  if (current.publication_status === "published" && current.is_public)
    return current;
  return manage.post<UnitPublicProfileRow>(`/units/${unitId}/public/publish/`, {
    expected_version: current.row_version,
  });
}

/** Квартираро аз каталог мебарорад (идемпотент). */
export async function unpublishUnit(
  request: APIRequestContext,
  session: Session,
  unitId: string,
): Promise<UnitPublicProfileRow> {
  const manage = new Manage(request, session);
  const current = await manage.get<UnitPublicProfileRow>(
    `/units/${unitId}/public/`,
  );
  if (current.publication_status !== "published") return current;
  return manage.post<UnitPublicProfileRow>(
    `/units/${unitId}/public/unpublish/`,
    {
      expected_version: current.row_version,
    },
  );
}

/** Тамоми ҳолати каноникиро месозад/барқарор мекунад (идемпотент). */
export async function ensureApartmentFixture(
  request: APIRequestContext,
  baseURL: string,
): Promise<ApartmentFixtureData> {
  const site = await ensurePublicSitePublished(request);
  const session = site.session;
  await ensureApartmentsFeature(request, session);

  const imageId = await uploadPublicImage(
    request,
    session,
    "e2e-apartment.png",
  );
  const project = await ensurePublishedProject(request, session);
  const building = await ensurePublishedBuilding(
    request,
    session,
    project.id,
    imageId,
  );

  const manage = new Manage(request, session);
  const existing = await manage.get<{ results: UnitRow[] }>(
    `/units/?building=${building.id}&page_size=100`,
  );
  const byNumber = new Map(existing.results.map((row) => [row.number, row]));

  const units: ApartmentUnit[] = [];
  for (const [index, spec] of APARTMENT_SPECS.entries()) {
    units.push(
      await ensureUnit(request, session, {
        spec,
        projectId: project.id,
        buildingId: building.id,
        floorId:
          spec.floor === 1 ? building.floors.one.id : building.floors.two.id,
        imageId,
        displayOrder: index,
        existing: byNumber.get(spec.number),
      }),
    );
  }

  const draft = units.find((unit) => unit.spec.draft === true);
  if (!draft) throw new Error("Квартираи draft дар фикстура нест");

  // Интизорӣ ба ҲОЛАТ, на ба вақт: `feature_apartments` аз bootstrap-и SSR
  // меояд, ки `next.revalidate = 60` дорад — то он навсозӣ нашавад, роҳи
  // `/tg/apartments` 404 медиҳад (`notFound()` дар `page.tsx`).
  await waitForPublicPage(request, baseURL, APARTMENTS_PAGE_MARKER, {
    path: "/tg/apartments",
  });

  return {
    site,
    session,
    projectSlug: project.slug,
    projectId: project.id,
    buildingSlug: building.slug,
    buildingId: building.id,
    floorIdentifiers: building.identifiers,
    units: units.filter((unit) => unit.spec.draft !== true),
    draft,
    imageId,
  };
}

/**
 * Маркери HTML-и саҳифаи каталог.
 *
 * Сарлавҳаи `<h1>` аз луғати `public.apartments.title` меояд ва танҳо вақте
 * пайдо мешавад, ки `feature_apartments` фаъол бошад — вагарна `notFound()`
 * саҳифаи 404-и локализатсияшударо медиҳад.
 */
export const APARTMENTS_PAGE_MARKER = "<h1>Квартираҳо";

/** Ҳолати каноникиро дубора барқарор мекунад (баъди тестҳои publish/unpublish). */
export async function restoreApartmentFixture(
  request: APIRequestContext,
  baseURL: string,
): Promise<void> {
  await ensureApartmentFixture(request, baseURL);
}

export interface ApartmentFixture {
  data: ApartmentFixtureData;
  baseURL: string;
  /** Origin-и зерсоҳаи tenant барои `page.goto`. */
  origin: string;
  /** Роҳи каталог бо забони пешфарз. */
  catalogPath: string;
  request: APIRequestContext;
}

export interface ApartmentWorkerFixtures {
  apartments: ApartmentFixture;
}

/**
 * Тести каталоги квартираҳо.
 *
 * Фикстура ба WORKER баста аст: convergence як маротиба иҷро мешавад ва
 * ҳамаи тестҳо ҳамон ҳолати маълумро мебинанд. Timeout-и ҷудогона дорад,
 * зеро дар доираи он интизории то ду сикли `revalidate`-и SSR (120s) ҷой
 * дорад ва ин набояд буҷети тести аввалро бихӯрад.
 */
export const apartmentTest = base.extend<
  Record<never, never>,
  ApartmentWorkerFixtures
>({
  apartments: [
    async ({ playwright }, use, workerInfo) => {
      const baseURL = workerInfo.project.use.baseURL;
      if (!baseURL)
        throw new Error("baseURL дар танзимоти лоиҳаи Playwright нест");
      const request = await playwright.request.newContext({ baseURL });
      const data = await ensureApartmentFixture(request, baseURL);
      await use({
        data,
        baseURL,
        origin: publicOrigin(baseURL),
        catalogPath: "/tg/apartments",
        request,
      });
      // Ҳолати каноникӣ барқарор мешавад: ҳар тесте, ки publish/unpublish
      // кардааст, дар `finally`-и худ низ бармегардонад — ин қабати дуюми
      // муҳофизат аст, то давраи навбатии маҷмӯа ҳамон ҳолатро бинад.
      await restoreApartmentFixture(request, baseURL);
      await request.dispose();
    },
    { scope: "worker", timeout: 300_000 },
  ],
});

export { expect } from "@playwright/test";

// --- селекторҳо ва ёрдамчиёни саҳифа ----------------------------------------
//
// Каталог `data-testid` надорад (B1 ба ҷои он семантикаи ROLE/ARIA ва
// синфҳои устувори CSS истифода бурдааст). Ҳамаи селекторҳо ЯГОНА ҷо ҷамъ
// шудаанд, то ҳангоми тағйири разметка танҳо ҳамин блок иваз шавад.
//
// Фарқи муҳим: скелет `<div class="apt-card apt-card-skeleton">` аст, вале
// корти ВОҚЕӢ `<article class="apt-card">` — бинобар ин `article.apt-card`
// ҳеҷ гоҳ скелетро намегирад ва «12 корт ёфт шуд»-и бардурӯғ имконнопазир аст.

export const SEL = {
  root: ".apt-catalog",
  ready: '.apt-catalog[data-status="ready"]',
  results: "section.apt-catalog-results",
  count: ".apt-count",
  card: "article.apt-card",
  cardTitle: "article.apt-card .apt-card-title",
  cardNumber: "article.apt-card .apt-card-number",
  cardPrice: "article.apt-card .apt-card-price",
  hiddenPrice: 'article.apt-card .apt-card-price[data-hidden-price="true"]',
  skeleton: ".apt-skeleton",
  empty: ".apt-empty",
  error: ".apt-error",
  panel: "form.apt-filter-panel",
  panelClear: ".apt-filter-clear",
  chips: ".apt-chips",
  chip: ".apt-chips button.apt-chip",
  chipsClear: ".apt-chips-clear",
  sort: "#apt-sort",
  pageSize: "#apt-page-size",
  viewToggle: ".apt-view-toggle",
  pagination: "nav.apt-pagination",
  currentPage: 'nav.apt-pagination a[aria-current="page"]',
  nextPage: 'nav.apt-pagination a[rel="next"]',
  previousPage: 'nav.apt-pagination a[rel="prev"]',
  list: "table.apt-list",
  grid: "section.apt-catalog-results ul.apt-grid",
  drawerTrigger: ".apt-filter-trigger",
  drawer: '.apt-drawer[role="dialog"]',
  drawerClose: ".apt-drawer-close",
  drawerApply: ".apt-drawer-footer .pub-cta",
  drawerBackdrop: ".apt-drawer-backdrop",
} as const;

/** Майдонҳои филтр бо префикси панели desktop ё drawer-и мобилӣ. */
export function field(
  prefix: "apt-panel" | "apt-drawer",
  name: string,
): string {
  return `#${prefix}-${name}`;
}

/** Checkbox-и як қимати филтри бисёрқимата. */
export function optionBox(
  prefix: "apt-panel" | "apt-drawer",
  name: string,
  value: string,
): string {
  return `#${prefix}-${name}-${value}`;
}

/** Оё ин ҷавоби API-и каталог аст? (пешнамоиш ва filter-options низ). */
export function isCatalogResponse(response: Response): boolean {
  return (
    response.request().method() === "GET" &&
    response.url().includes("/api/public/v1/apartments/") &&
    !response.url().includes("/filter-options/")
  );
}

/**
 * Амалро иҷро мекунад ва ба ҲОДИСАИ воқеӣ интизор мешавад.
 *
 * Тартиб қасдан ҳамин аст: обуна ПЕШ аз амал сабт мешавад (вагарна ҷавоби
 * зуд гум мешуд), баъд амал, баъд ҷавоби API, ва танҳо дар охир ҳолати
 * `data-status="ready"`. ҲЕҶ `waitForTimeout` — ҳар қадам ба ҳолат баста аст.
 */
export async function applyCatalogChange(
  page: Page,
  action: () => Promise<void>,
): Promise<void> {
  const response = page.waitForResponse(isCatalogResponse);
  await action();
  await response;
  // Ҳамон сабаби `openCatalog`: агар амал навигатсияи RSC-ро ба вуҷуд оварад,
  // каталог метавонад лаҳзае дар анбори пинҳони streaming бошад.
  await playwrightExpect(page.locator(SEL.root)).toBeVisible();
  await playwrightExpect(page.locator(SEL.root)).toHaveAttribute(
    "data-status",
    "ready",
  );
}

/**
 * Саҳифаи каталогро мекушояд ва то ҳолати `ready`-и ВОҚЕАН НАМОЁН интизор
 * мешавад.
 *
 * *** ЧАРО `toBeVisible` ПЕШ АЗ `data-status` ЛОЗИМ АСТ ***
 * Саҳифа `<Suspense>`-и streaming-и SSR дорад. То пурра шудани boundary React
 * қисми тайёри HTML-ро дар анбори ПИНҲОНИ худ (`<div hidden>` дар оғози
 * `<body>`) мегузорад ва танҳо баъд онро ба ҷои худ мекӯчонад. Он нусхаи
 * анборӣ аллакай `data-status="ready"` дорад, бинобар ин санҷиши танҳо
 * атрибут ҳанӯз пеш аз намоён шудани каталог сабз мешуд.
 *
 * Барои амалҳои маъмулӣ (click/check/fill) ин ноаён буд — Playwright худаш
 * намоёниро интизор мешавад. Вале `locator.focus()` ТАНҲО «attached»-ро
 * талаб мекунад: он ба нусхаи `display:none` фокус мегузошт, фокус хомӯшона
 * гум мешуд ва тести клавиатурӣ бо «Received: inactive» меафтод.
 *
 * Ин интизориро САХТтар мекунад, на сустар: акнун ҳолат = «каталог дар
 * ҳуҷҷат ҳаст, НАМОЁН аст ва `ready` аст». Ҳеҷ `waitForTimeout` илова
 * намешавад.
 */
export async function openCatalog(
  page: Page,
  fixture: ApartmentFixture,
  search = "",
): Promise<void> {
  await page.goto(`${fixture.origin}${fixture.catalogPath}${search}`);
  await playwrightExpect(page.locator(SEL.root)).toBeVisible();
  await playwrightExpect(page.locator(SEL.root)).toHaveAttribute(
    "data-status",
    "ready",
  );
}

/**
 * Query-и «танҳо бинои фикстура».
 *
 * ДИҚҚАТ: `building` БЕ `project` маъно надорад — қоидаи вобастагии §9
 * (`fromSparse` дар `features/apartments/query.ts`) онро партофта мегузарад
 * ва натиҷа боз тамоми tenant мешавад. Бинобар ин ҳамеша ҷуфт дода мешавад,
 * ва ҳамин ҷуфт ба тестҳо имкон медиҳад шумораи ДАҚИҚИ 14-ро санҷанд.
 */
export function buildingScope(
  fixture: ApartmentFixture,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  params.set("project", fixture.data.projectSlug);
  params.set("building", fixture.data.buildingSlug);
  for (const [key, value] of Object.entries(extra)) params.set(key, value);
  return `?${params.toString()}`;
}

/** Сарлавҳаи ҳамаи кортҳои намоён (тартиб маҳфуз аст). */
export async function cardTitles(page: Page): Promise<string[]> {
  return page.locator(SEL.cardTitle).allInnerTexts();
}

/**
 * Рақами квартира аз сарлавҳаи корт:
 * «Хонаи APT-E2E-101 (tg)» -> «APT-E2E-101».
 *
 * *** ЧАРО ИН ҶО ВА НА ДАР ҲАР SPEC ***
 * Пештар ҳар се spec нусхаи ХУДРО дошт ва ҳар се як хел НОДУРУСТ буданд:
 * `title.replace(/^\D+/, "")`. Он фарз мекард, ки сарлавҳа то худи рақам
 * танҳо ҳарф дорад, вале аввалин РАҚАМИ сарлавҳа дар дохили худи префикси
 * `APT-E2E-` ҷойгир аст (`E2E`) — бинобар ин натиҷа «2E-101 (tg)» мешуд ва
 * 14 сенария МЕАФТОД, дар ҳоле ки филтрҳо маҳз квартираҳои ДУРУСТРО
 * бармегардонданд. Акнун манбаъ ЯГОНА аст ва аз ҳамон `APT_UNIT_PREFIX`-и
 * фикстура сохта мешавад.
 *
 * Ҳангоми номувофиқатӣ худи сарлавҳа бармегардад (на сатри холӣ), то
 * assertion бо матни фаҳмо СУРХ шавад, на хомӯшона сабз.
 */
export function numbersOf(titles: string[]): string[] {
  const pattern = new RegExp(`${APT_UNIT_PREFIX}\\d+`);
  return titles.map((title) => title.match(pattern)?.[0] ?? title.trim());
}

/** Локатори корти квартираи мушаххас аз рӯи рақами он. */
export function cardOf(page: Page, unitNumber: string): Locator {
  return page.locator(SEL.card).filter({ hasText: unitNumber });
}

/** Сатри query-и каноникии каталог аз URL-и ҷорӣ. */
export function catalogQuery(page: Page): URLSearchParams {
  return new URL(page.url()).searchParams;
}

/**
 * Режими «runner-и суст».
 *
 * `E2E_CPU_THROTTLE=20` CPU-и браузерро 20 карат суст мекунад ва race-ҳои
 * hydration/пайдарпайиро ошкор мегардонад — маҳз ҳамон чизе, ки дар runner-и
 * дуядрагии CI табиатан рух медиҳад. Фикстураи `authedPage` ин корро барои
 * dashboard мекунад; каталоги оммавӣ фикстураи худро дорад, бинобар ин ин ҷо
 * ҲАМОН механизм такрор мешавад (CDP `Emulation.setCPUThrottlingRate`).
 */
export async function throttleCpu(page: Page): Promise<void> {
  const rate = Number(process.env.E2E_CPU_THROTTLE ?? "0");
  if (rate <= 1) return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate });
}

/** Матни ҳолати оммавӣ дар забони tg (луғати `public.apartments.status.*`). */
export const STATUS_TEXT_TG = {
  available: "Дастрас",
  reserved: "Банд шудааст",
  sold: "Фурӯхта шуд",
  not_available: "Дастнорас",
} as const;

/** Матнҳои луғати tg, ки дар assert-ҳо истифода мешаванд. */
export const TEXT_TG = {
  pageTitle: "Квартираҳо",
  filtersTitle: "Филтрҳо",
  filtersOpen: "Кушодани филтрҳо",
  clearAll: "Ҳамаи филтрҳоро тоза кардан",
  emptyTitle: "Ҳеҷ квартира ёфт нашуд",
  errorTitle: "Каталог бор нашуд",
  priceHidden: "Нарх бо дархост",
  drawerClose: "Пӯшидан",
  drawerApply: "Натиҷаҳоро нишон додан",
  invalidSort: "Чунин тартиб дастгирӣ намешавад.",
  pageOutOfRange: "Чунин саҳифа вуҷуд надорад. Ба саҳифаи аввал баргардед.",
} as const;
