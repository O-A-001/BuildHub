// ТЕСТИ ҚАРОРДОД (дуҷониба): портали муштарӣ ва мизи кории корманд.
//
// *** ЧАРО ДУҶОНИБА ***
// Дар мавҷи W0 backend-и Phase 9 ҳанӯз набуд ва ин файл танҳо ФОРМАТи
// роҳҳоро месанҷид («аз `/portal/` сар мешавад, бо `/` тамом мешавад»).
// Чунин тест ҳамеша сабз мемонад — вай метавонист `/portal/units/`-и
// хаёлиро низ қабул кунад. Ҳоло backend ҳаст, бинобар ин ҳар роҳ, ҳар enum
// ва ҳар рӯйхати майдон бо ФАЙЛИ PYTHON муқоиса мешавад (файл ҳамчун МАТН
// хонда мешавад — ҳеҷ Python дар CI лозим нест).
//
// Дар ин ҷо ду манбаи ҳақиқат мавҷуданд ва ҳарду санҷида мешаванд:
//   `backend/apps/portal/urls.py`        — сарҳади МУШТАРӢ;
//   `backend/apps/portal/urls_staff.py`  — сарҳади КОРМАНД.

import { describe, expect, it } from "vitest";

import { CUSTOMER_PORTAL_DOMAIN_ERROR_CODES } from "@buildhub/types";
import {
  PORTAL_ROOT,
  STAFF_ROOT,
  createCustomerPortalApi,
  type CustomerPortalHttp,
} from "../index";
import {
  actionSegments,
  backendFile,
  commonApiFile,
  declaredPaths,
  interfaceKeys,
  modelSerializerFields,
  pythonEnumValues,
  routerPrefixes,
  serializerFields,
  textChoices,
  tsConstArray,
  typesFile,
} from "./backendSource";

// =============================================================================
// Манбаъҳо
// =============================================================================
const urlsPy = backendFile("urls.py");
const urlsStaffPy = backendFile("urls_staff.py");
const serializersPortalPy = backendFile("serializers_portal.py");
const serializersStaffPy = backendFile("serializers_staff.py");
const modelsCustomerPy = backendFile("models_customer.py");
const modelsPropertyPy = backendFile("models_property.py");
const viewsStaffPy = backendFile("views_staff_customer.py");
const viewsPropertyPy = backendFile("views_portal_property.py");

const commonTs = typesFile("common.ts");
const propertyTs = typesFile("property.ts");
const staffTs = typesFile("staff.ts");
/** Ҳамаи типҳои домен дар як сатр — номҳо дар пакет ягонаанд. */
const typesTs = `${commonTs}\n${propertyTs}\n${staffTs}`;

// =============================================================================
// Сабткунандаи даъватҳо
// =============================================================================
interface Recorded {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  body?: unknown;
  params?: unknown;
}

function createRecorder(): { calls: Recorded[]; http: CustomerPortalHttp } {
  const calls: Recorded[] = [];
  const http: CustomerPortalHttp = {
    getList: async (path: string, params?: unknown) => {
      calls.push({ method: "getList", path, params });
      return { count: 0, next: null, previous: null, results: [] } as never;
    },
    get: async (path: string, params?: unknown) => {
      calls.push({ method: "get", path, params });
      return null as never;
    },
    post: async (path: string, body?: unknown) => {
      calls.push({ method: "post", path, body });
      return null as never;
    },
    patch: async (path: string, body: unknown) => {
      calls.push({ method: "patch", path, body });
      return null as never;
    },
    del: async (path: string, body?: unknown) => {
      calls.push({ method: "del", path, body });
    },
    withVersion: (body, expectedVersion) => ({ ...body, expected_version: expectedVersion }),
  };
  return { calls, http };
}

const CUSTOMER_ID = "11111111-1111-1111-1111-111111111111";
const LINK_ID = "22222222-2222-2222-2222-222222222222";

/** Ҳар функсияи API як бор даъват мешавад — рӯйхат ДАСТӢ навишта шудааст. */
async function callEverything(): Promise<Recorded[]> {
  const { calls, http } = createRecorder();
  const api = createCustomerPortalApi(http);

  await api.login({ identifier: "+992900000000", password: "secret" });
  await api.refresh();
  await api.logout();
  await api.activate({ token: "tok", password: "secret" });
  await api.me.get();
  await api.me.patch({ preferred_language: "ru" });
  await api.properties.list();
  await api.properties.get(LINK_ID);

  await api.staff.customers.list();
  await api.staff.customers.get(CUSTOMER_ID);
  await api.staff.customers.create({ contact: CUSTOMER_ID });
  await api.staff.customers.update(CUSTOMER_ID, { notes: "x" }, 3);
  await api.staff.customers.remove(CUSTOMER_ID, 4);
  await api.staff.invite(CUSTOMER_ID, { channel: "email" });
  await api.staff.status(CUSTOMER_ID, { to_status: "active" }, 5);
  await api.staff.properties.list(CUSTOMER_ID);
  await api.staff.properties.create(CUSTOMER_ID, { unit: LINK_ID });
  await api.staff.properties.transition(CUSTOMER_ID, LINK_ID, { to_status: "contracted" }, 6);
  await api.staff.properties.links();
  await api.staff.properties.getLink(LINK_ID);

  return calls;
}

// =============================================================================
// 1. Роҳҳо
// =============================================================================
describe("customer portal contract: роҳҳо", () => {
  it("реша-ҳо ҳамон префиксҳои `urls_v1.py` мебошанд", () => {
    expect(PORTAL_ROOT).toBe("/portal/");
    expect(STAFF_ROOT).toBe("/customers/");
  });

  it("ҳар роҳ аз як реша сар мешавад ва бо `/` тамом мешавад", async () => {
    for (const call of await callEverything()) {
      expect(call.path.startsWith(PORTAL_ROOT) || call.path.startsWith(STAFF_ROOT)).toBe(true);
      expect(call.path.endsWith("/")).toBe(true);
    }
  });

  it("роҳҳои СОБИТи муштарӣ айнан аз `urls.py` меоянд", async () => {
    // `path("auth/login/", …)` ва ғайра — сарчашмаи Python.
    const python = declaredPaths(urlsPy);
    expect(python).toEqual([
      "auth/login/",
      "auth/activate/",
      "auth/refresh/",
      "auth/logout/",
      "me/",
    ]);

    const calls = await callEverything();
    const portalFixed = calls
      .map((call) => call.path)
      .filter((path) => path.startsWith(PORTAL_ROOT) && !path.startsWith(`${PORTAL_ROOT}properties/`))
      .map((path) => path.slice(PORTAL_ROOT.length));

    // Ҳар роҳи собити мизоҷ дар Python эълон шудааст…
    for (const path of portalFixed) expect(python).toContain(path);
    // …ва ҳар роҳи Python дар мизоҷ пӯшонида шудааст.
    for (const path of python) expect(portalFixed).toContain(path);
  });

  it("рӯйхати «объектҳои ман» ба router-и `urls.py` мувофиқ аст", async () => {
    expect(routerPrefixes(urlsPy)).toEqual(["properties"]);

    const calls = await callEverything();
    expect(calls).toContainEqual({
      method: "getList",
      path: `${PORTAL_ROOT}properties/`,
      params: {},
    });
    expect(calls).toContainEqual({
      method: "get",
      path: `${PORTAL_ROOT}properties/${LINK_ID}/`,
      params: undefined,
    });
  });

  it("портали муштарӣ ТАНҲО хондан аст (ғайр аз auth ва профил)", async () => {
    const writes = (await callEverything()).filter(
      (call) =>
        call.path.startsWith(PORTAL_ROOT) &&
        (call.method === "post" || call.method === "patch" || call.method === "del")
    );
    expect(writes.map((call) => `${call.method} ${call.path}`).sort()).toEqual(
      [
        `patch ${PORTAL_ROOT}me/`,
        `post ${PORTAL_ROOT}auth/activate/`,
        `post ${PORTAL_ROOT}auth/login/`,
        `post ${PORTAL_ROOT}auth/logout/`,
        `post ${PORTAL_ROOT}auth/refresh/`,
      ].sort()
    );

    // Худи backend низ навиштанро мебандад — ҳамон ҳақиқат, ду ҷой.
    expect(viewsPropertyPy).toContain('http_method_names = ["get", "head", "options"]');
  });

  it("роҳҳои корманд ба `urls_staff.py` ва action-ҳои viewset мувофиқанд", async () => {
    // Префикси ХОЛӢ (`router.register("", CustomerViewSet …)`) ба regex
    // намеафтад — ҳамин аст сабабе, ки танҳо `property-links` бармегардад.
    expect(routerPrefixes(urlsStaffPy)).toEqual(["property-links"]);

    expect(actionSegments(viewsStaffPy).sort()).toEqual(
      ["invite", "status", "properties", "properties/link", "properties/*/status"].sort()
    );

    const staffPaths = (await callEverything())
      .map((call) => call.path)
      .filter((path) => path.startsWith(STAFF_ROOT));

    expect([...new Set(staffPaths)].sort()).toEqual(
      [
        `${STAFF_ROOT}`,
        `${STAFF_ROOT}${CUSTOMER_ID}/`,
        `${STAFF_ROOT}${CUSTOMER_ID}/invite/`,
        `${STAFF_ROOT}${CUSTOMER_ID}/status/`,
        `${STAFF_ROOT}${CUSTOMER_ID}/properties/`,
        `${STAFF_ROOT}${CUSTOMER_ID}/properties/link/`,
        `${STAFF_ROOT}${CUSTOMER_ID}/properties/${LINK_ID}/status/`,
        `${STAFF_ROOT}property-links/`,
        `${STAFF_ROOT}property-links/${LINK_ID}/`,
      ].sort()
    );
  });

  it("ҳеҷ роҳи портал ба API-и КОРМАНДӢ намеафтад ва баръакс", async () => {
    const calls = await callEverything();
    const portal = calls.filter((call) => call.path.startsWith(PORTAL_ROOT));
    const staff = calls.filter((call) => call.path.startsWith(STAFF_ROOT));
    expect(portal.length + staff.length).toBe(calls.length);
    for (const call of portal) expect(call.path.includes(STAFF_ROOT)).toBe(false);
  });
});

// =============================================================================
// 2. Optimistic locking
// =============================================================================
describe("customer portal contract: expected_version", () => {
  it("ҳар mutation-и КОРМАНД версияро дар БАДАН мебарад", async () => {
    const calls = await callEverything();
    const needVersion = [
      { method: "patch", path: `${STAFF_ROOT}${CUSTOMER_ID}/` },
      { method: "del", path: `${STAFF_ROOT}${CUSTOMER_ID}/` },
      { method: "post", path: `${STAFF_ROOT}${CUSTOMER_ID}/status/` },
      { method: "post", path: `${STAFF_ROOT}${CUSTOMER_ID}/properties/${LINK_ID}/status/` },
    ];

    for (const target of needVersion) {
      const call = calls.find(
        (item) => item.method === target.method && item.path === target.path
      );
      expect(call, `${target.method} ${target.path}`).toBeDefined();
      expect(call?.body).toHaveProperty("expected_version");
    }
  });

  it("сохтани сатри НАВ версия намебарад (сатр ҳанӯз вуҷуд надорад)", async () => {
    const calls = await callEverything();
    const creates = [
      `${STAFF_ROOT}`,
      `${STAFF_ROOT}${CUSTOMER_ID}/properties/link/`,
      `${STAFF_ROOT}${CUSTOMER_ID}/invite/`,
    ];
    for (const path of creates) {
      const call = calls.find((item) => item.method === "post" && item.path === path);
      expect(call?.body).not.toHaveProperty("expected_version");
    }
  });

  it("`PATCH /portal/me/` версия НАМЕБАРАД — serializer онро эълон накардааст", async () => {
    const calls = await callEverything();
    const call = calls.find((item) => item.method === "patch" && item.path === `${PORTAL_ROOT}me/`);
    expect(call?.body).not.toHaveProperty("expected_version");
    expect(serializerFields(serializersPortalPy, "PortalMeUpdateSerializer")).not.toContain(
      "expected_version"
    );
  });
});

// =============================================================================
// 3. Enum-ҳо: TypeScript <-> models_*.py
// =============================================================================
describe("customer portal contract: enum-ҳо", () => {
  it("PORTAL_STATUSES = PortalStatus.choices", () => {
    expect(tsConstArray(commonTs, "PORTAL_STATUSES")).toEqual(
      textChoices(modelsCustomerPy, "PortalStatus")
    );
  });

  it("PORTAL_LANGUAGES = PortalLanguage.choices", () => {
    expect(tsConstArray(commonTs, "PORTAL_LANGUAGES")).toEqual(
      textChoices(modelsCustomerPy, "PortalLanguage")
    );
  });

  it("PROPERTY_ROLES = PropertyRole.choices", () => {
    expect(tsConstArray(propertyTs, "PROPERTY_ROLES")).toEqual(
      textChoices(modelsPropertyPy, "PropertyRole")
    );
  });

  it("PROPERTY_LINK_STATUSES = PropertyLinkStatus.choices", () => {
    expect(tsConstArray(propertyTs, "PROPERTY_LINK_STATUSES")).toEqual(
      textChoices(modelsPropertyPy, "PropertyLinkStatus")
    );
  });

  it("CUSTOMER_INVITATION_CHANNELS = CustomerInvitation.Channel.choices", () => {
    expect(tsConstArray(staffTs, "CUSTOMER_INVITATION_CHANNELS")).toEqual(
      textChoices(modelsCustomerPy, "CustomerInvitation.Channel")
    );
  });
});

// =============================================================================
// 4. Майдонҳо: TypeScript <-> serializer-ҳо
// =============================================================================
describe("customer portal contract: майдонҳои сарҳади МУШТАРӢ", () => {
  const cases: readonly [string, string][] = [
    ["CustomerProfileSummary", "PortalMeSerializer"],
    ["CustomerNotificationPreference", "PortalPreferenceSerializer"],
    ["CustomerPortalMeUpdateBody", "PortalMeUpdateSerializer"],
    ["CustomerPortalLoginBody", "PortalLoginSerializer"],
    ["CustomerPortalActivateBody", "PortalActivateSerializer"],
    ["CustomerPropertyListItem", "PortalPropertyListSerializer"],
    ["CustomerPropertyDetail", "PortalPropertyDetailSerializer"],
    ["PortalProjectRef", "PortalProjectRefSerializer"],
    ["PortalBuildingRef", "PortalBuildingRefSerializer"],
    ["PortalFloorRef", "PortalFloorRefSerializer"],
    ["PortalUnitRef", "PortalUnitRefSerializer"],
  ];

  for (const [tsName, pyName] of cases) {
    it(`${tsName} = ${pyName}`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersPortalPy, pyName).sort()
      );
    });
  }

  it("`display_name` ягона PII-и иҷозатдодашуда аст — телефон/email нестанд", () => {
    const keys = interfaceKeys(typesTs, "CustomerProfileSummary");
    for (const forbidden of ["phone", "primary_phone", "email", "notes", "contact", "user"]) {
      expect(keys).not.toContain(forbidden);
    }
  });

  it("ҷавоби сессия аз `_issue_portal_session` меояд (access + csrf + профил)", () => {
    expect(interfaceKeys(typesTs, "CustomerPortalSessionResponse").sort()).toEqual(
      ["access", "csrf_token", "customer"].sort()
    );
    expect(serializerFields(serializersPortalPy, "PortalTokenResponseSerializer").sort()).toEqual(
      ["access", "csrf_token"].sort()
    );
    // `customer` -ро худи view илова мекунад, на serializer.
    expect(serializersPortalPy).toContain("PortalMeSerializer");
  });
});

describe("customer portal contract: майдонҳои сарҳади КОРМАНД", () => {
  it("StaffCustomerListItem = CustomerSerializer.Meta.fields", () => {
    expect(interfaceKeys(typesTs, "StaffCustomerListItem").sort()).toEqual(
      modelSerializerFields(serializersStaffPy, "CustomerSerializer").sort()
    );
  });

  it("StaffCustomerPropertyLink = CustomerPropertySerializer.Meta.fields", () => {
    expect(interfaceKeys(typesTs, "StaffCustomerPropertyLink").sort()).toEqual(
      modelSerializerFields(serializersStaffPy, "CustomerPropertySerializer").sort()
    );
  });

  it("StaffCustomerCreateBody = CustomerCreateSerializer", () => {
    expect(interfaceKeys(typesTs, "StaffCustomerCreateBody").sort()).toEqual(
      serializerFields(serializersStaffPy, "CustomerCreateSerializer").sort()
    );
  });

  it("CustomerInviteBody = CustomerInviteSerializer", () => {
    expect(interfaceKeys(typesTs, "CustomerInviteBody").sort()).toEqual(
      serializerFields(serializersStaffPy, "CustomerInviteSerializer").sort()
    );
  });

  it("CustomerInvitationResult = CustomerInviteResponseSerializer", () => {
    expect(interfaceKeys(typesTs, "CustomerInvitationResult").sort()).toEqual(
      serializerFields(serializersStaffPy, "CustomerInviteResponseSerializer").sort()
    );
  });

  it("баданҳои гузариш = serializer БЕ `expected_version` (онро мизоҷ мегузорад)", () => {
    const withoutVersion = (fields: string[]): string[] =>
      fields.filter((name) => name !== "expected_version").sort();

    expect(interfaceKeys(typesTs, "CustomerStatusBody").sort()).toEqual(
      withoutVersion(serializerFields(serializersStaffPy, "CustomerStatusSerializer"))
    );
    expect(interfaceKeys(typesTs, "CustomerPropertyTransitionBody").sort()).toEqual(
      withoutVersion(serializerFields(serializersStaffPy, "CustomerPropertyTransitionSerializer"))
    );
    expect(interfaceKeys(typesTs, "StaffCustomerPropertyCreateBody").sort()).toEqual(
      serializerFields(serializersStaffPy, "CustomerPropertyCreateSerializer").sort()
    );
  });
});

// =============================================================================
// 5. Кодҳои хато
// =============================================================================
describe("customer portal contract: кодҳои хато", () => {
  const errorsPy = commonApiFile("errors.py");
  // Марзи ПОЁН ошкоро аст: агар баъдтар блоки Phase 10 илова шавад, ҳамин
  // ҷо ҳам марз гузошта шавад — вагарна кодҳои домени бегона ба натиҷа
  // медароянд (маҳз ҳамин ҳолат бо Phase 8 рух дод).
  const python = pythonEnumValues(
    errorsPy,
    "# --- Phase 9: customer portal",
    "# Default HTTP status per code"
  );

  it("рӯйхати TypeScript айнан ба блоки Python баробар аст", () => {
    expect([...CUSTOMER_PORTAL_DOMAIN_ERROR_CODES]).toEqual(python);
  });

  it("32 коди ягона", () => {
    expect(python).toHaveLength(32);
    expect(new Set(python).size).toBe(32);
  });
});
