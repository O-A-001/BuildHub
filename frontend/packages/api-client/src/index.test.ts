/// <reference types="vite/client" />
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type {
  ChangeUnitPriceInput,
  DecimalString,
  Paginated,
  UnitCreateInput,
  UnitDetail,
  UnitListFilters,
  UnitListItem,
  UnitUpdateInput,
} from "@buildhub/types";
import { ApiClient, ApiClientError, buildQuery } from "./index";

describe("buildQuery", () => {
  it("returns empty string for no params", () => {
    expect(buildQuery()).toBe("");
    expect(buildQuery({})).toBe("");
  });
  it("omits empty/undefined/null and encodes the rest", () => {
    expect(buildQuery({ a: 1, b: "", c: undefined, d: null, e: "x" })).toBe(
      "?a=1&e=x",
    );
  });
  it("forwards pagination params", () => {
    expect(buildQuery({ page: 2, page_size: 50 })).toBe("?page=2&page_size=50");
  });
});

interface Call {
  url: string;
  init?: RequestInit;
}

function stubFetch(calls: Call[], payload: unknown = { results: [] }): void {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(payload), { status: 200 });
  }) as unknown as typeof fetch;
}

const body = (call: Call | undefined): Record<string, unknown> =>
  JSON.parse(String(call?.init?.body ?? "{}")) as Record<string, unknown>;

describe("ApiClient domain registry", () => {
  // *** ЧАРО ИН ГЕЙТ ВУҶУД ДОРАД ***
  //
  // `public-content.ts` (Phase 4.12) пурра навишта шуда буд ва backend-и
  // `/public-site/content/pages/` низ тайёр буд, вале сатри васл дар
  // constructor-и `ApiClient` гум буд. Дар натиҷа `client.publicContent`
  // `undefined` мемонд, `resolveContentApi` ҳамеша `null` бармегардонд ва
  // саҳифаи `/content`-и dashboard ҳатто ЯК дархост намефиристод — вале
  // тестҳои худи модул сабз буданд, зеро онҳо factory-ро мустақим даъват
  // мекарданд. Ҳеҷ гейти дигар модули ятимро намедид.
  //
  // Рӯйхати поён ҚАСДАН дастӣ навишта шудааст: агар он аз худи `ApiClient`
  // сохта мешуд, тест кодро бо ҳамон код муқоиса мекард ва ҳамеша сабз
  // мемонд — маҳз ҳамон хатогие, ки дар Phase 4.5 каталогро то браузер
  // бурда буд.
  const REQUIRED_DOMAINS = [
    "crm",
    "publicSite",
    "unitPublic",
    "publicContent",
    "construction",
    // Phase 6 — сет домени нав; набудани ҳар яке маънои onро дорад, ки
    // constructor-и ApiClient wiring-ро гум кардааст.
    "procurement",
    "warehouse",
    "equipment",
    // Phase 7 — молия. Ҳамон сабаби Phase 6: набудани ин калид маънои
    // онро дорад, ки constructor wiring-и `createFinanceApi`-ро гум
    // кардааст ва ҳар саҳифаи молиявӣ хомӯшона `undefined` мехонад.
    "finance",
    // Phase 8 — қувваи корӣ. Набудани ин калид маънои онро дорад, ки
    // constructor wiring-и `createWorkforceApi`-ро гум кардааст.
    "workforce",
    // Phase 9 — портали муштарӣ. Набудани ин калид маънои онро дорад, ки
    // constructor wiring-и `createCustomerPortalApi`-ро гум кардааст ва
    // `apps/customer-portal` хомӯшона `undefined.login(...)` мехонд.
    "customerPortal",
    // Phase 10 — Маркази назорати роҳбарият. Набудани ин калид маънои онро
    // дорад, ки constructor wiring-и `createExecutiveApi`-ро гум кардааст ва
    // ҳар саҳифаи `/executive/*` хомӯшона `undefined.dashboard` мехонд.
    "executive",
    // Phase 11 — платформаи SaaS. Набудани ин калид маънои онро дорад, ки
    // constructor wiring-и `createSaasApi`-ро гум кардааст ва саҳифаи
    // `/signup` хомӯшона `undefined.plans.list()` мехонд — яъне ҳар
    // бақайдгирии нав дар қадами аввал мешикаст.
    "saas",
    // Phase 11 — КОНСОЛИ ПЛАТФОРМА (`/api/v1/platform/**`). Набудани ин
    // калид маънои онро дорад, ки constructor wiring-и `createPlatformApi`-ро
    // гум кардааст ва ҳар саҳифаи `apps/super-admin` хомӯшона
    // `undefined.dashboard.get()` мехонд — яъне консоли платформа дар
    // қадами аввал мешикаст.
    "platform",
    // Phase 12 — МАРКАЗИ ИНТЕГРАТСИЯ (`/api/v1/integrations/**`). Набудани ин
    // калид маънои онро дорад, ки constructor wiring-и `createIntegrationsApi`-ро
    // гум кардааст ва ҳар саҳифаи `/settings/integrations/*` хомӯшона
    // `undefined.apiKeys.list()` мехонд — яъне маркази интегратсия дар қадами
    // аввал мешикаст.
    "integrations",
    // Phase 13 — МАРКАЗИ ҲУҶҶАТ (`/api/v1/documents/**`). Набудани ин калид
    // маънои онро дорад, ки constructor wiring-и `createDocumentsApi`-ро гум
    // кардааст ва ҳар саҳифаи `/documents/*` хомӯшона
    // `undefined.registry.list()` мехонд — яъне феҳристи федератсияшуда дар
    // қадами аввал мешикаст ва ҳеҷ гейти дигар инро намедид.
    "documents",
    // Phase 14 — МАРКАЗИ ОГОҲИНОМА (`/api/v1/notifications/**`). Набудани ин
    // калид маънои онро дорад, ки constructor wiring-и `createNotificationsApi`
    // -ро гум кардааст ва зангӯлаи `(protected)/layout.tsx` хомӯшона
    // `undefined.unreadCount()` мехонд — яъне ҳар саҳифаи барнома дар қадами
    // аввал мешикаст, зеро зангӯла дар қабати УМУМИСТ.
    "notifications",
    // Phase 17 — МАРКАЗИ РИОЯИ ҚОНУН (`/api/v1/compliance/**`). Набудани ин
    // калид маънои онро дорад, ки constructor wiring-и `createComplianceApi`-ро
    // гум кардааст ва саҳифаи `/settings/company/compliance` хомӯшона
    // `undefined.exports.list()` мехонд.
    //
    // Ин домен маҳз ҳамон камбудиро СОҲИБ буд, ки ин гейт барои он сохта
    // шудааст, вале як зина болотар: backend-и он пурра тайёр буд (2803 сатр,
    // роҳи васлшуда, 39 dataset), ҳол он ки дар `packages/api-client` ҲЕҶ
    // домен вуҷуд надошт. Ҳеҷ тест инро надид, зеро гейти поён танҳо
    // доменҳои НОМБАРШУДАро месанҷад ва номи набуда ҳеҷ гоҳ намерасад.
    "compliance",
    // Phase 15 — BUILDHUB FIELD (`/api/v1/field/**`). Набудани ин калид маънои
    // онро дорад, ки constructor wiring-и `createFieldApi`-ро гум кардааст ва
    // экрани оғозии PWA-и объект хомӯшона `undefined.today()` мехонд — яъне
    // аввалин экране, ки прораб субҳ мекушояд.
    "field",
  ] as const;

  // `createOfficeApi` қасдан домени сатҳи боло НЕСТ: он дар
  // `public-site.ts` ҳамчун `publicSite.offices` васл мешавад.
  const NESTED_FACTORIES = new Set(["createOfficeApi"]);
  // `createFilesApi` ба `ApiClient` вобаста нест — он ҳеҷ вобастагии HTTP
  // намегирад ва компонентҳо онро мустақим даъват мекунанд (боркунии файл
  // тавассути presigned URL меравад, на тавассути қабати JWT-и мизоҷ).
  const STANDALONE_FACTORIES = new Set(["createFilesApi"]);
  const WIRED_FACTORIES = new Set([
    "createCrmApi",
    "createPublicSiteApi",
    "createUnitPublicApi",
    "createPublicContentApi",
    "createFieldApi",
  ]);

  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
    companyId: () => "c1",
  });

  it("exposes every required domain on the instance", () => {
    const missing = REQUIRED_DOMAINS.filter(
      (name) => typeof (client as unknown as Record<string, unknown>)[name] !== "object"
    );
    expect(missing).toEqual([]);
  });

  // *** ЧАРО ЗЕРФАЗОҲО ГЕЙТИ ХУДРО ДОРАНД ***
  //
  // `REQUIRED_DOMAINS` танҳо мепурсад, ки `client.notifications` объект аст.
  // Партияи Phase 16 бошад дар ДАРУНИ ҳамон объект зиндагӣ мекунад
  // (`client.notifications.bulk`) ва сатри васли фаромӯшшуда ҳамон домени
  // сабзро мемонд: саҳифаи «Эълон ба харидорон» хомӯшона
  // `undefined.plan(...)` мехонд ва танҳо дар браузер мешикаст — маҳз ҳамон
  // камбудии `public-content.ts`, вале як зина поёнтар. Рӯйхат ДАСТӢ аст.
  const REQUIRED_SUBSPACES: Array<[string, string, readonly string[]]> = [
    ["notifications", "bulk", ["plan", "execute", "discoverChoices"]],
  ];

  it("exposes every required domain subspace with its methods", () => {
    const missing: string[] = [];
    for (const [domain, subspace, methods] of REQUIRED_SUBSPACES) {
      const root = (client as unknown as Record<string, Record<string, unknown>>)[domain];
      const nested = root?.[subspace] as Record<string, unknown> | undefined;
      if (typeof nested !== "object" || nested === null) {
        missing.push(`${domain}.${subspace}`);
        continue;
      }
      for (const method of methods) {
        if (typeof nested[method] !== "function") missing.push(`${domain}.${subspace}.${method}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("leaves no API module factory unwired", () => {
    // *** ЧАРО `!./*.test.ts` ИН ҶО ҲАЁТӢ АСТ ***
    //
    // `{ eager: true }` даъвати динамикӣ НЕСТ: Vite онро ба import-ҳои
    // СТАТИКӢ табдил медиҳад ва ба САРИ модул мебарорад. Яъне ҳар файле, ки
    // ба намуна мувофиқ ояд, ҳанӯз пеш аз иҷрои бадани `index.test.ts` ВОРИД
    // ва ИҶРО мешавад — на дар дохили ин `it`.
    //
    // Бо намунаи васеи `"./*.ts"` ба ин доира бародарони ТЕСТӢ низ
    // меафтоданд — `account-boundary.test.ts` ва `idempotency-key.test.ts`.
    // Ҳардуи онҳо дар САТҲИ БОЛОИИ файл `beforeEach`-е эълон мекунанд, ки
    // `global.fetch`-ро ба дубли ХУДАШ мебандад. Ҳангоми ворид шудан ин
    // hook-ҳо ба решаи suite-и `index.test.ts` сабт мешуданд ва бо тартиби
    // сабт иҷро мешуданд — аз ин рӯ `idempotency-key` (охирин) ҳамеша ғолиб
    // мешуд ва `fetch` ба массиви ӯ менавишт. Дар натиҷа `calls`-и
    // `account-boundary` ХОЛӢ мемонд ва 8 тест бо
    // «the given combination of arguments (undefined and string)» меафтод —
    // вале ТАНҲО дар иҷрои пурра, зеро дар ҷудогӣ ҳеҷ кас онҳоро ворид
    // намекард. Ҳамин фарқи «ҷудогона сабз, маҷмӯа сурх»-ро ин ҷо сабаб буд.
    //
    // Худи гейт ҳеҷ гоҳ ба файлҳои тестӣ ниёз надошт: он танҳо
    // `create*Api`-и модулҳои МАҲСУЛОТро меҷӯяд. Ҳоло ният ва амал як шуданд.
    const modules = import.meta.glob(["./*.ts", "!./*.test.ts"], {
      eager: true,
    }) as Record<string, Record<string, unknown>>;

    // Худсанҷӣ: намунаи танг набояд рӯйхатро ХОЛӢ кунад — вагарна гейт
    // «сабз» мешавад, зеро чизе намебинад, на зеро ҳама чиз васл шудааст.
    // Ин ҳамон доме буд, ки таваққуфи `!./*.test.ts`-ро хатарнок мекард.
    const scanned = Object.keys(modules).map((path) => path.split("/").pop());
    expect(scanned).toContain("index.ts");
    expect(scanned).toContain("public-content.ts");
    expect(scanned.filter((name) => name?.endsWith(".test.ts"))).toEqual([]);
    expect(scanned.length).toBeGreaterThan(5);

    const orphans: string[] = [];
    for (const [path, module] of Object.entries(modules)) {
      const fileName = path.split("/").pop() ?? path;
      if (fileName === "index.ts" || fileName.endsWith(".test.ts")) continue;
      for (const [exportName, value] of Object.entries(module)) {
        if (typeof value !== "function") continue;
        if (!/^create[A-Za-z]+Api$/.test(exportName)) continue;
        if (
          WIRED_FACTORIES.has(exportName) ||
          NESTED_FACTORIES.has(exportName) ||
          STANDALONE_FACTORIES.has(exportName)
        )
          continue;
        orphans.push(`${fileName}: ${exportName}`);
      }
    }
    expect(orphans).toEqual([]);
  });
});

describe("ApiClient inventory endpoints", () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    stubFetch(calls);
  });

  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
    companyId: () => "c1",
  });

  it("builds the units path with query params", async () => {
    await client.units({ building: "b1", status: "available" });
    expect(calls[0]?.url).toContain("/units/?building=b1&status=available");
  });

  it("forwards pagination on every list endpoint", async () => {
    await client.projects({ page: 3, page_size: 10 });
    await client.buildings({ page: 2 });
    await client.blocks({ page_size: 5 });
    await client.entrances({ page: 1 });
    await client.floors({ page: 1 });
    await client.unitTypes({ page: 1 });
    await client.unitFeatureDefinitions({ page: 1 });
    await client.unitMedia({ page: 1 });
    await client.importJobs({ page: 1 });
    expect(calls[0]?.url).toContain("/projects/?page=3&page_size=10");
    expect(calls[1]?.url).toContain("/buildings/?page=2");
    expect(calls[2]?.url).toContain("/blocks/?page_size=5");
    expect(calls[3]?.url).toContain("/entrances/?page=1");
    expect(calls[4]?.url).toContain("/floors/?page=1");
    expect(calls[5]?.url).toContain("/unit-types/?page=1");
    expect(calls[6]?.url).toContain("/unit-features/?page=1");
    expect(calls[7]?.url).toContain("/unit-media/?page=1");
    expect(calls[8]?.url).toContain("/unit-imports/?page=1");
  });

  it("builds the chessboard path", async () => {
    await client.chessboard("b1");
    expect(calls[0]?.url).toContain("/buildings/b1/chessboard/");
  });

  it("reads allowed actions from the backend instead of guessing", async () => {
    await client.allowedActions("u1");
    expect(calls[0]?.url).toContain("/units/u1/allowed-actions/");
    expect(calls[0]?.init?.method).toBeUndefined();
  });

  it("posts a status change to the correct path", async () => {
    await client.changeUnitStatus("u1", "reserved", 3);
    expect(calls[0]?.url).toContain("/units/u1/change-status/");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(body(calls[0])).toMatchObject({
      to_status: "reserved",
      expected_version: 3,
    });
  });

  it("sends X-Company-ID and Authorization headers", async () => {
    await client.projects();
    const headers = calls[0]?.init?.headers as Headers;
    expect(headers.get("X-Company-ID")).toBe("c1");
    expect(headers.get("Authorization")).toBe("Bearer tok");
  });

  it("sends the status-history and price-history paths with pagination", async () => {
    await client.unitStatusHistory("u1", { page: 2 });
    await client.unitPriceHistory("u1", { page_size: 5 });
    expect(calls[0]?.url).toContain("/units/u1/status-history/?page=2");
    expect(calls[1]?.url).toContain("/units/u1/price-history/?page_size=5");
  });

  it("uses the feature endpoints", async () => {
    await client.unitFeatures("u1");
    await client.setUnitFeature("u1", "f1", true);
    await client.upsertUnitFeatureValue({
      unit: "u1",
      feature: "f1",
      value: "42.50",
    });
    expect(calls[0]?.url).toContain("/units/u1/features/");
    expect(calls[1]?.init?.method).toBe("POST");
    expect(body(calls[1])).toMatchObject({ feature: "f1", value: true });
    expect(calls[2]?.url).toContain("/unit-feature-values/upsert/");
    expect(calls[2]?.init?.method).toBe("PATCH");
  });

  it("hits the media/document download endpoints", async () => {
    await client.projectMediaDownload("m1");
    await client.buildingDocumentDownload("d1");
    await client.unitMediaDownload("m2");
    expect(calls[0]?.url).toContain("/project-media/m1/download/");
    expect(calls[1]?.url).toContain("/building-documents/d1/download/");
    expect(calls[2]?.url).toContain("/unit-media/m2/download/");
  });

  it("deletes structure rows without a version body", async () => {
    await client.deleteBlock("bl1");
    expect(calls[0]?.url).toContain("/blocks/bl1/");
    expect(calls[0]?.init?.method).toBe("DELETE");
    expect(calls[0]?.init?.body).toBeUndefined();
  });

  it("confirms and cancels an import job", async () => {
    await client.confirmImport("j1");
    await client.cancelImport("j1");
    expect(calls[0]?.url).toContain("/unit-imports/j1/confirm/");
    expect(calls[1]?.url).toContain("/unit-imports/j1/cancel/");
  });

  it("posts bulk operations with their mode", async () => {
    await client.bulkCreateUnits({
      mode: "preview",
      building: "b1",
      items: [{ number: "1" }],
    });
    await client.bulkUpdateUnits({
      mode: "commit",
      unit_ids: ["u1"],
      changes: { is_active: false },
    });
    expect(calls[0]?.url).toContain("/units/bulk-create/");
    expect(body(calls[0])).toMatchObject({ mode: "preview" });
    expect(calls[1]?.url).toContain("/units/bulk-update/");
    expect(body(calls[1])).toMatchObject({ mode: "commit" });
  });

  it("uses versioned project publication endpoints", async () => {
    await client.publicSite.projects.get("p1");
    await client.publicSite.projects.update("p1", { public_slug: "navruz" }, 4);
    await client.publicSite.projects.preview("p1");
    await client.publicSite.projects.publish("p1", 5);
    await client.publicSite.projects.unpublish("p1", 6);

    expect(calls.map((call) => call.url)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("/projects/p1/public-profile/"),
        expect.stringContaining("/projects/p1/public-profile/preview/"),
        expect.stringContaining("/projects/p1/public-profile/publish/"),
        expect.stringContaining("/projects/p1/public-profile/unpublish/"),
      ]),
    );
    expect(body(calls[1])).toMatchObject({
      public_slug: "navruz",
      expected_version: 4,
    });
    expect(body(calls[3])).toMatchObject({ expected_version: 5 });
    expect(body(calls[4])).toMatchObject({ expected_version: 6 });
  });

  it("uses versioned building, floor and transactional bulk endpoints", async () => {
    await client.publicSite.buildings.get("b1");
    await client.publicSite.buildings.update("b1", { public_slug: "a" }, 2);
    await client.publicSite.buildings.preview("b1");
    await client.publicSite.buildings.publish("b1", 3);
    await client.publicSite.buildings.unpublish("b1", 4);
    await client.publicSite.buildings.reorderFloors("b1", [
      { floor: "f1", expected_version: 5, display_order: 1 },
    ]);
    await client.publicSite.buildings.bulkFloors("b1", "publish", [
      { floor: "f1", expected_version: 5 },
    ]);
    await client.publicSite.floors.get("f1");
    await client.publicSite.floors.update(
      "f1",
      { public_identifier: "floor-1" },
      5,
    );
    await client.publicSite.floors.preview("f1");
    await client.publicSite.floors.publish("f1", 6);
    await client.publicSite.floors.unpublish("f1", 7);

    expect(calls.map((call) => call.url)).toEqual([
      expect.stringContaining("/buildings/b1/public-profile/"),
      expect.stringContaining("/buildings/b1/public-profile/"),
      expect.stringContaining("/buildings/b1/public-profile/preview/"),
      expect.stringContaining("/buildings/b1/public-profile/publish/"),
      expect.stringContaining("/buildings/b1/public-profile/unpublish/"),
      expect.stringContaining("/buildings/b1/public-floors/reorder/"),
      expect.stringContaining("/buildings/b1/public-floors/bulk/"),
      expect.stringContaining("/floors/f1/public-profile/"),
      expect.stringContaining("/floors/f1/public-profile/"),
      expect.stringContaining("/floors/f1/public-profile/preview/"),
      expect.stringContaining("/floors/f1/public-profile/publish/"),
      expect.stringContaining("/floors/f1/public-profile/unpublish/"),
    ]);
    expect(body(calls[1])).toMatchObject({
      public_slug: "a",
      expected_version: 2,
    });
    expect(body(calls[5])).toEqual({
      items: [{ floor: "f1", expected_version: 5, display_order: 1 }],
    });
    expect(body(calls[6])).toEqual({
      action: "publish",
      items: [{ floor: "f1", expected_version: 5 }],
    });
    expect(body(calls[8])).toMatchObject({
      public_identifier: "floor-1",
      expected_version: 5,
    });
    expect(body(calls[10])).toEqual({ expected_version: 6 });
    expect(body(calls[11])).toEqual({ expected_version: 7 });
  });
});

describe("optimistic locking (expected_version)", () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    stubFetch(calls, {});
  });

  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
  });

  it("sends expected_version on every versioned mutation", async () => {
    await client.updateProject("p1", { name: "x" }, 1);
    await client.archiveProject("p1", 2);
    await client.restoreProject("p1", 3);
    await client.updateBuilding("b1", { name: "y" }, 4);
    await client.archiveBuilding("b1", 5);
    await client.restoreBuilding("b1", 6);
    await client.updateBlock("bl1", { name: "z" }, 7);
    await client.updateEntrance("e1", { code: "e" }, 8);
    await client.updateFloor("f1", { number: 2 }, 9);
    await client.updateUnit("u1", { label: "l" }, 10);
    await client.archiveUnit("u1", 11, "сабаб");
    await client.restoreUnit("u1", 12);
    await client.reverseUnitSale("u1", { reason: "сабаб" }, 13);
    await client.changeUnitStatus("u1", "blocked", 14, "сабаб");

    const versions = calls.map((call) => body(call).expected_version);
    expect(versions).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(
      calls.every((call) =>
        ["POST", "PATCH"].includes(String(call.init?.method)),
      ),
    ).toBe(true);
  });

  it("accepts expected_version in the body or as an argument for change-price", async () => {
    await client.changeUnitPrice("u1", {
      base_price: "1000.00",
      expected_version: 21,
    });
    await client.changeUnitPrice("u1", { base_price: "2000.00" }, 22);
    expect(body(calls[0])).toMatchObject({
      base_price: "1000.00",
      expected_version: 21,
    });
    expect(body(calls[1])).toMatchObject({
      base_price: "2000.00",
      expected_version: 22,
    });
  });

  it("keeps money as strings in the request body", async () => {
    await client.changeUnitPrice(
      "u1",
      { base_price: "1234567.89", discount_type: "percent" },
      1,
    );
    expect(body(calls[0]).base_price).toBe("1234567.89");
  });

  it("sends the Phase-2 change-price fields (pricing_area_type, price_locked_until)", async () => {
    await client.changeUnitPrice("u1", {
      price_per_m2: "6500.00",
      pricing_area_type: "weighted",
      price_locked_until: "2026-12-31T23:59:59Z",
      discount_type: "fixed",
      discount_value: "15000.00",
      reason: "коррексияи бозор",
      expected_version: 9,
    });
    expect(calls[0]?.url).toContain("/units/u1/change-price/");
    expect(body(calls[0])).toEqual({
      price_per_m2: "6500.00",
      pricing_area_type: "weighted",
      price_locked_until: "2026-12-31T23:59:59Z",
      discount_type: "fixed",
      discount_value: "15000.00",
      reason: "коррексияи бозор",
      expected_version: 9,
    });
  });

  it("patches a unit from a price-free UnitUpdateInput and appends the version", async () => {
    const patch: UnitUpdateInput = {
      label: "Нав",
      internal_code: "INT-7",
      bedrooms: 2,
      terrace_area: "6.25",
      finishing_type: "turnkey",
      view_type: "mountain",
      is_public: true,
      pricing_area_type: "weighted",
      reservation_expires_at: "2026-09-01T10:00:00Z",
    };
    await client.updateUnit("u1", patch, 42);
    expect(calls[0]?.init?.method).toBe("PATCH");
    expect(body(calls[0])).toEqual({ ...patch, expected_version: 42 });
  });
});

describe("unit create body (UnitCreateInput)", () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    stubFetch(calls, {});
  });

  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
  });

  /** Бадани воқеӣ бо майдонҳои нави Phase 2 (шиносоӣ, геометрия, фурӯш, нарх). */
  const input: UnitCreateInput = {
    project: "p-1",
    building: "b-1",
    block: null,
    entrance: null,
    floor: null,
    unit_type: null,
    floor_number: 7,
    number: "705",
    code: "A-705",
    label: "Панорама",
    internal_code: "INT-705",
    cadastral_number: "01-02-03",
    external_reference: "CRM-705",
    rooms: 3,
    bedrooms: 2,
    bathrooms: 1,
    balconies_count: 1,
    total_area: "84.30",
    living_area: "45.10",
    kitchen_area: "12.40",
    balcony_area: "5.00",
    terrace_area: "3.20",
    commercial_area: null,
    weighted_area: "81.80",
    land_area: null,
    ceiling_height: "3.05",
    orientation: "south-west",
    view: "дарё",
    finishing_type: "turnkey",
    condition: "new",
    view_type: "river",
    is_furnished: true,
    is_corner: true,
    is_duplex: false,
    is_accessible: false,
    is_featured: true,
    is_public: true,
    availability_date: "2026-10-01",
    reservation_expires_at: "2026-11-01T09:00:00Z",
    sales_note: "барои намоиш",
    price_note: "нархи оғозӣ",
    pricing_area_type: "weighted",
    currency: "TJS",
    price_per_m2: "7200.00",
    base_price: "588960.00",
    discount_type: "percent",
    discount_value: "5.00",
    discount_percent: "5.00",
    position: 5,
    sort_order: 5,
    is_active: true,
  };

  it("posts the full create body to /units/ without a version", async () => {
    await client.createUnit(input);
    expect(calls[0]?.url).toContain("/units/");
    expect(calls[0]?.init?.method).toBe("POST");
    // Объекти нав ҳанӯз вуҷуд надорад — optimistic locking маъно надорад.
    expect(body(calls[0])).toEqual(input);
    expect(body(calls[0])).not.toHaveProperty("expected_version");
  });

  it("never sends server-computed or action-only fields", async () => {
    await client.createUnit(input);
    const sent = body(calls[0]);
    for (const field of [
      "id",
      "status",
      "blocked_reason",
      "discount_amount",
      "final_price",
      "current_price",
      "price_locked_until",
      "archived_at",
      "row_version",
    ]) {
      expect(sent).not.toHaveProperty(field);
    }
  });

  it("keeps every decimal as a string — no float ever reaches the wire", async () => {
    await client.createUnit(input);
    const raw = String(calls[0]?.init?.body);
    // Дар JSON-и хом Decimal бо нохунак меравад; сифрҳои охир нигоҳ дошта мешаванд.
    expect(raw).toContain('"total_area":"84.30"');
    expect(raw).toContain('"base_price":"588960.00"');
    expect(raw).toContain('"discount_value":"5.00"');
    const sent = body(calls[0]);
    for (const field of [
      "total_area",
      "living_area",
      "kitchen_area",
      "balcony_area",
      "terrace_area",
      "weighted_area",
      "ceiling_height",
      "price_per_m2",
      "base_price",
      "discount_value",
      "discount_percent",
    ]) {
      expect(typeof sent[field]).toBe("string");
    }
  });
});

describe("listUnits filters (UnitFilter)", () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    stubFetch(calls);
  });

  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
  });

  it("forwards every UnitFilter option as a query parameter", async () => {
    const filters: UnitListFilters = {
      project: "p-1",
      building: "b-1",
      status: "available",
      rooms: 3,
      bedrooms: 2,
      internal_code: "INT-705",
      cadastral_number: "01-02-03",
      finishing_type: "turnkey",
      condition: "new",
      view_type: "river",
      pricing_area_type: "weighted",
      is_featured: true,
      is_public: true,
      is_active: true,
      min_area: "50.00",
      max_area: "120.00",
      min_price: "100000.00",
      max_price: "900000.00",
      availability_date_after: "2026-01-01",
      availability_date_before: "2026-12-31",
      reservation_expired: false,
      search: "705",
      ordering: "-final_price",
      include_archived: true,
      page: 2,
      page_size: 50,
    };
    await client.listUnits(filters);
    const url = String(calls[0]?.url);
    expect(url).toContain("/units/?");
    for (const [key, value] of Object.entries(filters)) {
      expect(url).toContain(
        `${key}=${encodeURIComponent(String(value)).replace(/%20/g, "+")}`,
      );
    }
  });

  it("omits the query string entirely when no filter is given", async () => {
    await client.listUnits();
    expect(calls[0]?.url).toMatch(/\/units\/$/);
  });

  it("exposes the new explicit unit method names", async () => {
    await client.getUnit("u1");
    await client.getUnitAllowedActions("u1");
    await client.getUnitStatusHistory("u1", { page: 2 });
    await client.getUnitPriceHistory("u1", { page_size: 5 });
    expect(calls[0]?.url).toContain("/units/u1/");
    expect(calls[1]?.url).toContain("/units/u1/allowed-actions/");
    expect(calls[2]?.url).toContain("/units/u1/status-history/?page=2");
    expect(calls[3]?.url).toContain("/units/u1/price-history/?page_size=5");
  });
});

describe("unit error envelope", () => {
  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
  });

  function stubError(status: number, payload: unknown): void {
    global.fetch = vi.fn(
      async () => new Response(JSON.stringify(payload), { status }),
    ) as unknown as typeof fetch;
  }

  it("raises stale_version (409) with the request id for a versioned update", async () => {
    stubError(409, {
      error: {
        code: "stale_version",
        message: "Объект аз ҷониби корбари дигар тағйир ёфт.",
        details: { current_version: 12 },
        request_id: "req-409",
      },
    });
    const raised = await client
      .updateUnit("u1", { label: "x" }, 11)
      .catch((err: unknown) => err);
    expect(raised).toBeInstanceOf(ApiClientError);
    expect(raised).toMatchObject({
      code: "stale_version",
      status: 409,
      requestId: "req-409",
    });
    expect((raised as ApiClientError).details).toEqual({ current_version: 12 });
  });

  it("raises stale_version (409) for change-price too", async () => {
    stubError(409, {
      error: {
        code: "stale_version",
        message: "stale",
        details: null,
        request_id: "req-price",
      },
    });
    await expect(
      client.changeUnitPrice("u1", { base_price: "1.00", expected_version: 1 }),
    ).rejects.toMatchObject({ code: "stale_version", status: 409 });
  });

  it("keeps the field-level details of a 422 domain error", async () => {
    stubError(422, {
      error: {
        code: "invalid_price",
        message: "Нарх нодуруст аст.",
        details: [
          {
            field: "base_price",
            code: "negative",
            message: "Нарх манфӣ буда наметавонад.",
          },
        ],
        request_id: "req-422",
      },
    });
    const raised = (await client
      .changeUnitPrice("u1", { base_price: "-1.00" }, 3)
      .catch((err: unknown) => err)) as ApiClientError;
    expect(raised.code).toBe("invalid_price");
    expect(raised.status).toBe(422);
    expect(raised.details).toEqual([
      {
        field: "base_price",
        code: "negative",
        message: "Нарх манфӣ буда наметавонад.",
      },
    ]);
  });
});

describe("unit typing contract", () => {
  it("types the list response as UnitListItem and the detail response as UnitDetail", () => {
    const client = new ApiClient({
      getTokens: () => ({ access: "tok", refresh: null }),
      setTokens: () => {},
    });
    expectTypeOf(client.listUnits).returns.resolves.toEqualTypeOf<
      Paginated<UnitListItem>
    >();
    expectTypeOf(client.getUnit).returns.resolves.toEqualTypeOf<UnitDetail>();
    expectTypeOf(client.createUnit)
      .parameter(0)
      .toEqualTypeOf<UnitCreateInput>();
    expectTypeOf(client.updateUnit)
      .parameter(1)
      .toEqualTypeOf<UnitUpdateInput>();
  });

  it("never types a Decimal as a number and never hides a returned field behind `?`", () => {
    expectTypeOf<
      UnitDetail["base_price"]
    >().toEqualTypeOf<DecimalString | null>();
    expectTypeOf<
      UnitDetail["final_price"]
    >().toEqualTypeOf<DecimalString | null>();
    expectTypeOf<UnitDetail["discount_value"]>().toEqualTypeOf<DecimalString>();
    expectTypeOf<
      UnitListItem["total_area"]
    >().toEqualTypeOf<DecimalString | null>();
    expectTypeOf<
      UnitListItem["final_price"]
    >().toEqualTypeOf<DecimalString | null>();
    // `undefined` дар ҳеҷ як shape-и ҷавоб набояд пайдо шавад.
    expectTypeOf<undefined>().not.toMatchTypeOf<UnitDetail["status"]>();
    expectTypeOf<undefined>().not.toMatchTypeOf<
      UnitListItem["internal_code"]
    >();
  });

  it("forbids a versioned mutation without expected_version at the type level", () => {
    // @ts-expect-error — `expected_version` дар `ChangeUnitPriceInput` ҳатмист.
    const withoutVersion: ChangeUnitPriceInput = { base_price: "1000.00" };
    expect(withoutVersion.base_price).toBe("1000.00");
    expectTypeOf<
      ChangeUnitPriceInput["expected_version"]
    >().toEqualTypeOf<number>();
  });

  it("keeps price fields out of UnitUpdateInput", () => {
    expectTypeOf<UnitUpdateInput>().not.toHaveProperty("base_price");
    expectTypeOf<UnitUpdateInput>().not.toHaveProperty("price_per_m2");
    expectTypeOf<UnitUpdateInput>().not.toHaveProperty("currency");
    expectTypeOf<UnitUpdateInput>().not.toHaveProperty("discount_type");
    expectTypeOf<UnitCreateInput>().toHaveProperty("base_price");
  });
});

describe("ApiClient resilience (audit fixes)", () => {
  it("single-flights concurrent refreshes after 401", async () => {
    let refreshCalls = 0;
    let unauthorized = true;
    global.fetch = vi.fn(async (url: string) => {
      if (String(url).includes("/auth/refresh/")) {
        refreshCalls += 1;
        unauthorized = false;
        return new Response(JSON.stringify({ access: "new", refresh: "new" }), {
          status: 200,
        });
      }
      if (unauthorized)
        return new Response(JSON.stringify({}), { status: 401 });
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    let tokens = { access: "old", refresh: "r1" };
    const client = new ApiClient({
      getTokens: () => tokens,
      setTokens: (t) => {
        tokens = t as typeof tokens;
      },
    });
    // Three parallel calls all hit 401; only ONE refresh must be issued,
    // otherwise rotation+blacklist would invalidate the others.
    await Promise.all([client.projects(), client.buildings(), client.units()]);
    expect(refreshCalls).toBe(1);
  });

  it("single-flights a page-load refreshSession together with a 401 retry", async () => {
    // *** КАМБУДИЕ, КИ ИН ТЕСТ ОНРО МЕБАНДАД (QA-и зинда, Phase 18) ***
    //
    // Посбони single-flight ТАНҲО дар роҳи 401 буд; `refreshSession()` —
    // ҳамон чизе, ки shell ҳангоми боркунии саҳифа даъват мекунад — дархости
    // ХОМИ худро мефиристод. Дар боркунии аввал ҳарду якбора кор мекунанд ва
    // ду POST бо ҲАМОН cookie мераванд. Сервер дуюмиро дуруст ҳамчун
    // `token_refresh_reuse` мешиносад ва тамоми оилаи токенро бекор мекунад —
    // корбар ТАСОДУФӢ аз система мебарояд (~5–7% боркуниҳо дар Field PWA).
    let refreshCalls = 0;
    let unauthorized = true;
    let releaseRefresh!: () => void;
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });

    global.fetch = vi.fn(async (url: string) => {
      if (String(url).includes("/auth/refresh/")) {
        refreshCalls += 1;
        // Дархостро дар парвоз нигоҳ медорем, то ҳарду даъваткунанда воқеан
        // ҲАМЗАМОН бошанд — вагарна тест мусобиқаро умуман намесозад.
        await refreshGate;
        unauthorized = false;
        return new Response(JSON.stringify({ access: "new", csrf_token: "c1" }), { status: 200 });
      }
      if (unauthorized) return new Response(JSON.stringify({}), { status: 401 });
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    let tokens = { access: "old", refresh: "r1" };
    const client = new ApiClient({
      getTokens: () => tokens,
      setTokens: (t) => {
        tokens = t as typeof tokens;
      },
    });

    const shell = client.refreshSession();
    const data = client.projects();
    await Promise.resolve();
    releaseRefresh();
    const [session] = await Promise.all([shell, data]);

    expect(refreshCalls).toBe(1);
    expect(session.access).toBe("new");
    expect(session.csrf_token).toBe("c1");
  });

  it("wraps a non-JSON error body in ApiClientError instead of SyntaxError", async () => {
    global.fetch = vi.fn(
      async () => new Response("<html>502 Bad Gateway</html>", { status: 502 }),
    ) as unknown as typeof fetch;
    const client = new ApiClient({
      getTokens: () => ({ access: "t", refresh: null }),
      setTokens: () => {},
    });
    await expect(client.projects()).rejects.toBeInstanceOf(ApiClientError);
  });

  it("surfaces the backend error code and request id", async () => {
    global.fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: {
              code: "stale_version",
              message: "changed",
              details: null,
              request_id: "req-1",
            },
          }),
          { status: 409 },
        ),
    ) as unknown as typeof fetch;
    const client = new ApiClient({
      getTokens: () => ({ access: "t", refresh: null }),
      setTokens: () => {},
    });
    await expect(
      client.changeUnitStatus("u1", "sold", 1),
    ).rejects.toMatchObject({
      code: "stale_version",
      status: 409,
      requestId: "req-1",
    });
  });
});
