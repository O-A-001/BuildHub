import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "../../index";
import { createCrmApi, versioned } from "../index";
import type { CrmHttp } from "../http";

interface Call {
  url: string;
  init?: RequestInit;
}

/**
 * Ҳамон услуби `src/index.test.ts`: `fetch`-и глобалӣ иваз мешавад ва ҳар
 * даъват сабт мегардад. Ин ба мо имкон медиҳад, ки РОҲи воқеиро санҷем, на
 * танҳо мавҷудияти метод.
 */
function stubFetch(calls: Call[], payload: unknown = { results: [] }): void {
  globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(payload), { status: 200 });
  }) as unknown as typeof fetch;
}

const body = (call: Call | undefined): Record<string, unknown> =>
  JSON.parse(String(call?.init?.body ?? "{}")) as Record<string, unknown>;

/** Рӯйхати ҳатмии домен-ҳо — агар касе домене илова/гум кунад, тест меафтад. */
const DOMAINS = [
  "activities",
  "analytics",
  "attachments",
  "contacts",
  "dictionaries",
  "exports",
  "imports",
  "leads",
  "matching",
  "opportunities",
  "reservations",
  "showings",
  "unitInterests",
] as const;

/** Дубли соддаи `CrmHttp` — барои санҷиши композитсия ба `fetch` ниёз нест. */
function fakeHttp(): CrmHttp {
  return {
    getList: async () => ({ count: 0, next: null, previous: null, results: [] }),
    get: async () => ({}) as never,
    post: async () => ({}) as never,
    patch: async () => ({}) as never,
    del: async () => {},
    upload: async () => ({}) as never,
    withVersion: (b, v) => ({ ...b, expected_version: v }),
  };
}

describe("createCrmApi", () => {
  it("binds every CRM domain exactly once", () => {
    const api = createCrmApi(fakeHttp());
    expect(Object.keys(api).sort()).toEqual([...DOMAINS]);
    expect(DOMAINS).toHaveLength(13);
  });

  it("gives every domain an object namespace", () => {
    const api = createCrmApi(fakeHttp()) as Record<string, unknown>;
    for (const domain of DOMAINS) {
      expect(typeof api[domain]).toBe("object");
      expect(api[domain]).not.toBeNull();
    }
  });
});

describe("versioned", () => {
  it("appends expected_version without mutating the source body", () => {
    const source = { reason: "тағйири нарх" };
    const out = versioned(source, 7);
    expect(out).toEqual({ reason: "тағйири нарх", expected_version: 7 });
    expect(source).not.toHaveProperty("expected_version");
  });
});

describe("ApiClient.crm seam", () => {
  let calls: Call[];

  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
    companyId: () => "c1",
  });

  beforeEach(() => {
    calls = [];
    stubFetch(calls);
  });

  it("exposes the CRM namespace on the client", () => {
    expect(client.crm).toBeDefined();
    expect(Object.keys(client.crm).sort()).toEqual([...DOMAINS]);
  });

  it("routes list calls through the shared helpers, headers included", async () => {
    await client.crm.dictionaries.leadSources.list({ page: 2, page_size: 50 });
    expect(calls[0]?.url).toContain("/crm/lead-sources/?page=2&page_size=50");
    const headers = calls[0]?.init?.headers as Headers;
    expect(headers.get("X-Company-ID")).toBe("c1");
    expect(headers.get("Authorization")).toBe("Bearer tok");
  });

  it("hits the documented dictionary paths", async () => {
    await client.crm.dictionaries.leadSources.list({ source_type: "website" });
    await client.crm.dictionaries.dealStages.list({ is_closed: false });
    await client.crm.dictionaries.lostReasons.list({ scope: "global" });
    await client.crm.dictionaries.activityTypes.list({ code: "call" });
    await client.crm.dictionaries.salesTeams.list({ member: "u1" });
    expect(calls[0]?.url).toContain("/crm/lead-sources/?source_type=website");
    expect(calls[1]?.url).toContain("/crm/deal-stages/?is_closed=false");
    expect(calls[2]?.url).toContain("/crm/lost-reasons/?scope=global");
    expect(calls[3]?.url).toContain("/crm/activity-types/?code=call");
    expect(calls[4]?.url).toContain("/crm/sales-teams/?member=u1");
  });

  it("reads a single dictionary row by id", async () => {
    await client.crm.dictionaries.dealStages.get("s1");
    expect(calls[0]?.url).toContain("/crm/deal-stages/s1/");
    expect(calls[0]?.init?.method).toBeUndefined();
  });

  it("creates with POST and updates with PATCH", async () => {
    await client.crm.dictionaries.leadSources.create({
      code: "instagram",
      name: "Instagram",
      source_type: "social_media",
    });
    await client.crm.dictionaries.leadSources.update("l1", { is_active: false });
    expect(calls[0]?.url).toContain("/crm/lead-sources/");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(body(calls[0])).toMatchObject({ code: "instagram", source_type: "social_media" });
    expect(calls[1]?.url).toContain("/crm/lead-sources/l1/");
    expect(calls[1]?.init?.method).toBe("PATCH");
    expect(body(calls[1])).toEqual({ is_active: false });
  });

  it("patches every dictionary at its own detail path", async () => {
    await client.crm.dictionaries.dealStages.update("s1", { color: "#0a0" });
    await client.crm.dictionaries.lostReasons.update("r1", { name: "Нарх" });
    await client.crm.dictionaries.activityTypes.update("a1", { code: "meeting" });
    await client.crm.dictionaries.salesTeams.update("t1", { members: ["u1", "u2"] });
    expect(calls[0]?.url).toContain("/crm/deal-stages/s1/");
    expect(calls[1]?.url).toContain("/crm/lost-reasons/r1/");
    expect(calls[2]?.url).toContain("/crm/activity-types/a1/");
    expect(calls[3]?.url).toContain("/crm/sales-teams/t1/");
    for (const call of calls) expect(call.init?.method).toBe("PATCH");
    expect(body(calls[3])).toEqual({ members: ["u1", "u2"] });
  });

  it("creates a sales team with its own payload shape", async () => {
    await client.crm.dictionaries.salesTeams.create({
      code: "north",
      name: "Дастаи шимол",
      manager: "u1",
      projects: ["p1"],
    });
    expect(calls[0]?.url).toContain("/crm/sales-teams/");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(body(calls[0])).toMatchObject({ code: "north", manager: "u1", projects: ["p1"] });
  });

  it("reads the enum and status registries instead of hardcoding them", async () => {
    await client.crm.dictionaries.meta.enums();
    await client.crm.dictionaries.meta.statuses();
    expect(calls[0]?.url).toContain("/crm/meta/enums/");
    expect(calls[1]?.url).toContain("/crm/meta/statuses/");
    expect(calls[0]?.init?.method).toBeUndefined();
    expect(calls[1]?.init?.method).toBeUndefined();
  });

  it("returns the parsed enum catalogue payload", async () => {
    stubFetch(calls, { enums: { LeadStatus: [{ value: "new", label: "Нав" }] } });
    const catalogue = await client.crm.dictionaries.meta.enums();
    expect(catalogue.enums["LeadStatus"]).toEqual([{ value: "new", label: "Нав" }]);
  });

  // Роҳҳои домен НИСБӢ мемонанд: префикси базавӣ (`/api/v1`) аз они клиент аст.
  // Базаро аз худи як даъвати ғайри-CRM мегирем, то тест ба `NEXT_PUBLIC_API_BASE_URL`
  // вобаста набошад.
  it("keeps the base prefix owned by the client, not by the domains", async () => {
    await client.projects();
    await client.crm.dictionaries.dealStages.list();
    const base = String(calls[0]?.url).replace(/\/projects\/$/, "");
    expect(base).not.toBe(String(calls[0]?.url));
    expect(calls[1]?.url).toBe(`${base}/crm/deal-stages/`);
  });
});
