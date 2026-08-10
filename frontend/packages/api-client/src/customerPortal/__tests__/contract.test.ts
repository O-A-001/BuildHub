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
const serializersPortalBillingPy = backendFile("serializers_portal_billing.py");
const serializersStaffBillingPy = backendFile("serializers_staff_billing.py");
const modelsCustomerPy = backendFile("models_customer.py");
const modelsPropertyPy = backendFile("models_property.py");
const modelsContractPy = backendFile("models_contract.py");
const modelsInstallmentPy = backendFile("models_installment.py");
const modelsPaymentPy = backendFile("models_payment.py");
const viewsStaffPy = backendFile("views_staff_customer.py");
const viewsStaffBillingPy = backendFile("views_staff_billing.py");
const viewsPropertyPy = backendFile("views_portal_property.py");
const viewsPortalBillingPy = backendFile("views_portal_billing.py");

const commonTs = typesFile("common.ts");
const propertyTs = typesFile("property.ts");
const staffTs = typesFile("staff.ts");
const contractTs = typesFile("contract.ts");
const installmentTs = typesFile("installment.ts");
const paymentTs = typesFile("payment.ts");
/** Ҳамаи типҳои домен дар як сатр — номҳо дар пакет ягонаанд. */
const typesTs = [commonTs, propertyTs, staffTs, contractTs, installmentTs, paymentTs].join("\n");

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

// =============================================================================
// Марзи ОШКОРИ пӯшиш
// =============================================================================
//
// Backend аллакай роҳҳои 9.6/9.7-ро (пешрафт, дархост, огоҳинома) дорад, вале
// api-client онҳоро ҲАНӮЗ надорад — он мавҷи ҷудогона аст.
//
// *** ЧАРО РӮЙХАТИ ОШКОР, НА ФИЛТРИ НАРМ ***
// Агар тест «ҳар префикси Python бояд роҳ дошта бошад»-ро танҳо сафед мекард,
// он ҳеҷ гоҳ сурх намешуд ва мавҷи оянда роҳро аз хотир менавишт. Ин рӯйхат
// баръакс: ҳар префикси НАВИ дар ин ҷо ЭЪЛОННАШУДА фавран тестро мешиканад.
// Мавҷи 9.6/9.7 бояд онро ХОЛӢ кунад, на дароз.
const PENDING_PORTAL_PREFIXES: readonly string[] = ["progress", "requests", "notifications"];
const PENDING_STAFF_PREFIXES: readonly string[] = ["progress-publications", "requests"];

const CUSTOMER_ID = "11111111-1111-1111-1111-111111111111";
const LINK_ID = "22222222-2222-2222-2222-222222222222";
const CONTRACT_ID = "33333333-3333-3333-3333-333333333333";
const DOCUMENT_ID = "44444444-4444-4444-4444-444444444444";
const PLAN_ID = "55555555-5555-5555-5555-555555555555";
const PAYMENT_ID = "66666666-6666-6666-6666-666666666666";
const PROOF_ID = "77777777-7777-7777-7777-777777777777";
const ITEM_ID = "88888888-8888-8888-8888-888888888888";
const FILE_ID = "99999999-9999-9999-9999-999999999999";

/**
 * Ҳар функсияи API як бор даъват мешавад — рӯйхат ДАСТӢ навишта шудааст.
 *
 * Рӯйхати дастӣ қасдан аст (дарси Phase 4.5): агар он аз худи объекти API
 * сохта мешуд, функсияи наве, ки роҳи ХАТО дорад, худ ба худ ба тест
 * медаромад ва ҳеҷ гоҳ сурх намешуд.
 */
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

  // --- 9.3–9.5: сарҳади МУШТАРӢ ---------------------------------------------
  await api.contracts.list();
  await api.contracts.get(CONTRACT_ID);
  await api.documents.list();
  await api.documents.get(DOCUMENT_ID);
  await api.documents.download(DOCUMENT_ID);
  await api.installments.list();
  await api.installments.get(PLAN_ID);
  await api.payments.list();
  await api.payments.get(PAYMENT_ID);
  await api.payments.receipt(PAYMENT_ID);
  await api.paymentProofs.list();
  await api.paymentProofs.get(PROOF_ID);
  await api.paymentProofs.create({
    file: FILE_ID,
    amount_claimed: "1000.00",
    paid_at_claimed: "2026-08-01",
  });
  await api.balance.get();

  // --- 9.1–9.2: сарҳади КОРМАНД ---------------------------------------------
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

  // --- 9.3–9.5: сарҳади КОРМАНД ---------------------------------------------
  await api.staff.contracts.list();
  await api.staff.contracts.get(CONTRACT_ID);
  await api.staff.contracts.create({ customer: CUSTOMER_ID, property: LINK_ID });
  await api.staff.contracts.update(CONTRACT_ID, { external_number: "A-1" }, 1);
  await api.staff.contracts.remove(CONTRACT_ID, 2);
  await api.staff.contracts.transition(CONTRACT_ID, { to_status: "signed" }, 3);
  await api.staff.contracts.version(CONTRACT_ID, { reason: "annex" }, 4);
  await api.staff.contracts.addParty(CONTRACT_ID, { party_role: "co_buyer" });
  await api.staff.contracts.approve(CONTRACT_ID, { decision: "approved" });

  await api.staff.documents.list();
  await api.staff.documents.get(DOCUMENT_ID);
  await api.staff.documents.create({ customer: CUSTOMER_ID, file: FILE_ID, title: "Шартнома" });
  await api.staff.documents.remove(DOCUMENT_ID, 1);
  await api.staff.documents.visibility(DOCUMENT_ID, { visibility: "customer_visible" }, 2);

  await api.staff.installmentPlans.list();
  await api.staff.installmentPlans.get(PLAN_ID);
  await api.staff.installmentPlans.create({
    customer: CUSTOMER_ID,
    property: LINK_ID,
    total_amount: "100000.00",
  });
  await api.staff.installmentPlans.remove(PLAN_ID, 1);
  await api.staff.installmentPlans.items(PLAN_ID);
  await api.staff.installmentPlans.generateSchedule(
    PLAN_ID,
    { count: 12, first_due_date: "2026-09-01" },
    2
  );
  await api.staff.installmentPlans.setSchedule(
    PLAN_ID,
    { items: [{ due_date: "2026-09-01", amount: "1000.00" }] },
    3
  );
  await api.staff.installmentPlans.activate(PLAN_ID, 4);
  await api.staff.installmentPlans.restructure(
    PLAN_ID,
    { reason: "перерасчёт", items: [{ due_date: "2026-10-01", amount: "900.00" }] },
    5
  );
  await api.staff.installmentPlans.cancel(PLAN_ID, { reason: "бекор" }, 6);
  await api.staff.installmentPlans.adjust(
    PLAN_ID,
    { item: ITEM_ID, kind: "discount", reason: "тахфиф" },
    7
  );

  await api.staff.payments.list();
  await api.staff.payments.get(PAYMENT_ID);
  await api.staff.payments.create({ customer: CUSTOMER_ID, amount: "1000.00" });
  await api.staff.payments.remove(PAYMENT_ID, 1);
  await api.staff.payments.allocate(PAYMENT_ID, { auto_allocate: true }, 2);
  await api.staff.payments.confirm(PAYMENT_ID, 3);
  await api.staff.payments.reject(PAYMENT_ID, { reason: "нодуруст" }, 4);
  await api.staff.payments.reverse(PAYMENT_ID, { reason: "сторно" }, 5);

  await api.staff.paymentProofs.list();
  await api.staff.paymentProofs.get(PROOF_ID);
  await api.staff.paymentProofs.review(PROOF_ID, { decision: "accepted" }, 1);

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

    const routerRoots = routerPrefixes(urlsPy);
    const calls = await callEverything();
    const portalFixed = calls
      .map((call) => call.path)
      .filter((path) => path.startsWith(PORTAL_ROOT))
      .map((path) => path.slice(PORTAL_ROOT.length))
      .filter((tail) => !routerRoots.some((prefix) => tail.startsWith(`${prefix}/`)));

    // Ҳар роҳи собити мизоҷ дар Python эълон шудааст…
    for (const path of portalFixed) expect(python).toContain(path);
    // …ва ҳар роҳи Python дар мизоҷ пӯшонида шудааст.
    for (const path of python) expect(portalFixed).toContain(path);
  });

  it("рӯйхати «объектҳои ман» ба router-и `urls.py` мувофиқ аст", async () => {
    expect(routerPrefixes(urlsPy)).toEqual([
      "properties",
      "contracts",
      "documents",
      "installments",
      "balance",
      "payments",
      "payment-proofs",
      ...PENDING_PORTAL_PREFIXES,
    ]);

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

  it("ҳар префикси router-и `urls.py` дар мизоҷ роҳи ХУДРО дорад", async () => {
    const calls = await callEverything();
    const portalPaths = calls
      .map((call) => call.path)
      .filter((path) => path.startsWith(PORTAL_ROOT));

    for (const prefix of routerPrefixes(urlsPy)) {
      // Префикси 9.6/9.7 ОШКОРО эълон шудааст — ниг. `PENDING_PORTAL_PREFIXES`.
      if (PENDING_PORTAL_PREFIXES.includes(prefix)) continue;
      expect(
        portalPaths.some((path) => path.startsWith(`${PORTAL_ROOT}${prefix}/`)),
        `префикси «${prefix}» дар api-client роҳ надорад`
      ).toBe(true);
    }
  });

  it("роҳҳои 9.3–9.5-и муштарӣ айнан ҳамонанд, ки backend эълон кардааст", async () => {
    const portalPaths = [
      ...new Set(
        (await callEverything())
          .map((call) => call.path)
          .filter((path) => path.startsWith(PORTAL_ROOT))
      ),
    ];

    for (const path of [
      `${PORTAL_ROOT}contracts/`,
      `${PORTAL_ROOT}contracts/${CONTRACT_ID}/`,
      `${PORTAL_ROOT}documents/`,
      `${PORTAL_ROOT}documents/${DOCUMENT_ID}/`,
      `${PORTAL_ROOT}documents/${DOCUMENT_ID}/download/`,
      `${PORTAL_ROOT}installments/`,
      `${PORTAL_ROOT}installments/${PLAN_ID}/`,
      `${PORTAL_ROOT}payments/`,
      `${PORTAL_ROOT}payments/${PAYMENT_ID}/`,
      `${PORTAL_ROOT}payments/${PAYMENT_ID}/receipt/`,
      `${PORTAL_ROOT}payment-proofs/`,
      `${PORTAL_ROOT}payment-proofs/${PROOF_ID}/`,
      `${PORTAL_ROOT}balance/`,
    ]) {
      expect(portalPaths).toContain(path);
    }

    // `download` ва `receipt` — ягона action-ҳои detail-и сарҳади муштарӣ.
    expect(actionSegments(viewsPortalBillingPy).sort()).toEqual(["download", "receipt"].sort());
  });

  it("портали муштарӣ ТАНҲО хондан аст (ғайр аз auth, профил ва далели пардохт)", async () => {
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
        `post ${PORTAL_ROOT}payment-proofs/`,
      ].sort()
    );

    // Худи backend низ навиштанро мебандад — ҳамон ҳақиқат, ду ҷой.
    expect(viewsPropertyPy).toContain('http_method_names = ["get", "head", "options"]');
    // Далели пардохт — ЯГОНА viewset-и портал бо `post`.
    expect(viewsPortalBillingPy).toContain('http_method_names = ["get", "post", "head", "options"]');
    // …ва ҳеҷ як аз онҳо `patch`/`delete` надорад.
    expect(viewsPortalBillingPy).not.toContain('"patch"');
    expect(viewsPortalBillingPy).not.toContain('"delete"');
  });

  it("роҳҳои корманд ба `urls_staff.py` ва action-ҳои viewset мувофиқанд", async () => {
    // Префикси ХОЛӢ (`router.register("", CustomerViewSet …)`) ба regex
    // намеафтад — ҳамин аст сабабе, ки он дар рӯйхат нест.
    expect(routerPrefixes(urlsStaffPy)).toEqual([
      "property-links",
      "contracts",
      "documents",
      "installment-plans",
      "payments",
      "payment-proofs",
      ...PENDING_STAFF_PREFIXES,
    ]);

    expect(actionSegments(viewsStaffPy).sort()).toEqual(
      ["invite", "status", "properties", "properties/link", "properties/*/status"].sort()
    );

    expect(actionSegments(viewsStaffBillingPy).sort()).toEqual(
      [
        "transition",
        "version",
        "parties",
        "approve",
        "visibility",
        "items",
        "generate-schedule",
        "set-schedule",
        "activate",
        "restructure",
        "cancel",
        "adjust",
        "allocate",
        "confirm",
        "reject",
        "reverse",
        "review",
      ].sort()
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

        `${STAFF_ROOT}contracts/`,
        `${STAFF_ROOT}contracts/${CONTRACT_ID}/`,
        `${STAFF_ROOT}contracts/${CONTRACT_ID}/transition/`,
        `${STAFF_ROOT}contracts/${CONTRACT_ID}/version/`,
        `${STAFF_ROOT}contracts/${CONTRACT_ID}/parties/`,
        `${STAFF_ROOT}contracts/${CONTRACT_ID}/approve/`,

        `${STAFF_ROOT}documents/`,
        `${STAFF_ROOT}documents/${DOCUMENT_ID}/`,
        `${STAFF_ROOT}documents/${DOCUMENT_ID}/visibility/`,

        `${STAFF_ROOT}installment-plans/`,
        `${STAFF_ROOT}installment-plans/${PLAN_ID}/`,
        `${STAFF_ROOT}installment-plans/${PLAN_ID}/items/`,
        `${STAFF_ROOT}installment-plans/${PLAN_ID}/generate-schedule/`,
        `${STAFF_ROOT}installment-plans/${PLAN_ID}/set-schedule/`,
        `${STAFF_ROOT}installment-plans/${PLAN_ID}/activate/`,
        `${STAFF_ROOT}installment-plans/${PLAN_ID}/restructure/`,
        `${STAFF_ROOT}installment-plans/${PLAN_ID}/cancel/`,
        `${STAFF_ROOT}installment-plans/${PLAN_ID}/adjust/`,

        `${STAFF_ROOT}payments/`,
        `${STAFF_ROOT}payments/${PAYMENT_ID}/`,
        `${STAFF_ROOT}payments/${PAYMENT_ID}/allocate/`,
        `${STAFF_ROOT}payments/${PAYMENT_ID}/confirm/`,
        `${STAFF_ROOT}payments/${PAYMENT_ID}/reject/`,
        `${STAFF_ROOT}payments/${PAYMENT_ID}/reverse/`,

        `${STAFF_ROOT}payment-proofs/`,
        `${STAFF_ROOT}payment-proofs/${PROOF_ID}/`,
        `${STAFF_ROOT}payment-proofs/${PROOF_ID}/review/`,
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

      { method: "patch", path: `${STAFF_ROOT}contracts/${CONTRACT_ID}/` },
      { method: "del", path: `${STAFF_ROOT}contracts/${CONTRACT_ID}/` },
      { method: "post", path: `${STAFF_ROOT}contracts/${CONTRACT_ID}/transition/` },
      { method: "post", path: `${STAFF_ROOT}contracts/${CONTRACT_ID}/version/` },

      { method: "del", path: `${STAFF_ROOT}documents/${DOCUMENT_ID}/` },
      { method: "post", path: `${STAFF_ROOT}documents/${DOCUMENT_ID}/visibility/` },

      { method: "del", path: `${STAFF_ROOT}installment-plans/${PLAN_ID}/` },
      { method: "post", path: `${STAFF_ROOT}installment-plans/${PLAN_ID}/generate-schedule/` },
      { method: "post", path: `${STAFF_ROOT}installment-plans/${PLAN_ID}/set-schedule/` },
      { method: "post", path: `${STAFF_ROOT}installment-plans/${PLAN_ID}/activate/` },
      { method: "post", path: `${STAFF_ROOT}installment-plans/${PLAN_ID}/restructure/` },
      { method: "post", path: `${STAFF_ROOT}installment-plans/${PLAN_ID}/cancel/` },
      { method: "post", path: `${STAFF_ROOT}installment-plans/${PLAN_ID}/adjust/` },

      { method: "del", path: `${STAFF_ROOT}payments/${PAYMENT_ID}/` },
      { method: "post", path: `${STAFF_ROOT}payments/${PAYMENT_ID}/allocate/` },
      { method: "post", path: `${STAFF_ROOT}payments/${PAYMENT_ID}/confirm/` },
      { method: "post", path: `${STAFF_ROOT}payments/${PAYMENT_ID}/reject/` },
      { method: "post", path: `${STAFF_ROOT}payments/${PAYMENT_ID}/reverse/` },

      { method: "post", path: `${STAFF_ROOT}payment-proofs/${PROOF_ID}/review/` },
    ];

    for (const target of needVersion) {
      const call = calls.find(
        (item) => item.method === target.method && item.path === target.path
      );
      expect(call, `${target.method} ${target.path}`).toBeDefined();
      expect(call?.body, `${target.method} ${target.path}`).toHaveProperty("expected_version");
    }
  });

  it("сохтани сатри НАВ версия намебарад (сатр ҳанӯз вуҷуд надорад)", async () => {
    const calls = await callEverything();
    const creates = [
      `${STAFF_ROOT}`,
      `${STAFF_ROOT}${CUSTOMER_ID}/properties/link/`,
      `${STAFF_ROOT}${CUSTOMER_ID}/invite/`,
      `${STAFF_ROOT}contracts/`,
      `${STAFF_ROOT}contracts/${CONTRACT_ID}/parties/`,
      `${STAFF_ROOT}contracts/${CONTRACT_ID}/approve/`,
      `${STAFF_ROOT}documents/`,
      `${STAFF_ROOT}installment-plans/`,
      `${STAFF_ROOT}payments/`,
      `${PORTAL_ROOT}payment-proofs/`,
    ];
    for (const path of creates) {
      const call = calls.find((item) => item.method === "post" && item.path === path);
      expect(call, path).toBeDefined();
      expect(call?.body, path).not.toHaveProperty("expected_version");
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

  // --- 9.3: шартнома ва ҳуҷҷат ---------------------------------------------
  const contractEnums: readonly [string, string][] = [
    ["CUSTOMER_CONTRACT_TYPES", "CustomerContractType"],
    ["CONTRACT_STATUSES", "CustomerContractStatus"],
    ["CONTRACT_PARTY_ROLES", "ContractPartyRole"],
    ["CONTRACT_APPROVAL_DECISIONS", "ContractApprovalDecision"],
    ["DOCUMENT_TYPES", "CustomerDocumentType"],
    ["DOCUMENT_VISIBILITIES", "DocumentVisibility"],
  ];
  for (const [tsName, pyName] of contractEnums) {
    it(`${tsName} = ${pyName}.choices`, () => {
      expect(tsConstArray(contractTs, tsName)).toEqual(textChoices(modelsContractPy, pyName));
    });
  }

  // --- 9.4: қистҳо ----------------------------------------------------------
  const installmentEnums: readonly [string, string][] = [
    ["PLAN_FREQUENCIES", "InstallmentFrequency"],
    ["PLAN_STATUSES", "InstallmentPlanStatus"],
    ["SCHEDULE_ITEM_STATUSES", "InstallmentItemStatus"],
    ["INSTALLMENT_ADJUSTMENT_KINDS", "InstallmentAdjustmentKind"],
  ];
  for (const [tsName, pyName] of installmentEnums) {
    it(`${tsName} = ${pyName}.choices`, () => {
      expect(tsConstArray(installmentTs, tsName)).toEqual(
        textChoices(modelsInstallmentPy, pyName)
      );
    });
  }

  // --- 9.5: пардохт ---------------------------------------------------------
  const paymentEnums: readonly [string, string][] = [
    ["CUSTOMER_PAYMENT_METHODS", "CustomerPaymentMethod"],
    ["CUSTOMER_PAYMENT_STATUSES", "CustomerPaymentStatus"],
    ["PROOF_STATUSES", "PaymentProofStatus"],
  ];
  for (const [tsName, pyName] of paymentEnums) {
    it(`${tsName} = ${pyName}.choices`, () => {
      expect(tsConstArray(paymentTs, tsName)).toEqual(textChoices(modelsPaymentPy, pyName));
    });
  }

  it("ҳолати нақшаи НАМОЁН барои муштарӣ зерсети `PLAN_STATUSES` аст", () => {
    // Backend `draft`/`cancelled`-ро аз портал мебарорад; тип ҳамаи ҳолатҳоро
    // нигоҳ медорад, зеро корманд ҳамон enum-ро мебинад.
    const all = tsConstArray(installmentTs, "PLAN_STATUSES");
    for (const visible of ["active", "completed", "restructured"]) {
      expect(all).toContain(visible);
    }
    expect(viewsPortalBillingPy).toContain("CUSTOMER_VISIBLE_PLAN_STATUSES");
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

  const billingCases: readonly [string, string][] = [
    ["CustomerContractListItem", "PortalContractListSerializer"],
    ["CustomerContractDetail", "PortalContractDetailSerializer"],
    ["CustomerContractParty", "PortalContractPartySerializer"],
    ["CustomerDocument", "PortalDocumentSerializer"],
    ["CustomerDocumentDownload", "PortalDocumentDownloadSerializer"],
    ["InstallmentScheduleItem", "PortalScheduleItemSerializer"],
    ["InstallmentPlanSummary", "PortalPlanSummarySerializer"],
    ["CustomerInstallmentPlan", "PortalInstallmentPlanSerializer"],
    ["CustomerPayment", "PortalPaymentSerializer"],
    ["CustomerReceipt", "PortalReceiptSerializer"],
    ["CustomerBalance", "PortalBalanceSerializer"],
    ["PaymentProof", "PortalPaymentProofSerializer"],
    ["PaymentProofCreateBody", "PortalPaymentProofCreateSerializer"],
  ];

  for (const [tsName, pyName] of billingCases) {
    it(`${tsName} = ${pyName}`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersPortalBillingPy, pyName).sort()
      );
    });
  }

  it("`display_name` ягона PII-и иҷозатдодашуда аст — телефон/email нестанд", () => {
    const keys = interfaceKeys(typesTs, "CustomerProfileSummary");
    for (const forbidden of ["phone", "primary_phone", "email", "notes", "contact", "user"]) {
      expect(keys).not.toContain(forbidden);
    }
  });

  it("сарҳади муштарӣ `reference`, `notes` ва `internal_note`-ро НАМЕБИНАД", () => {
    // Рақами супоришномаи бонкӣ ва матни дохилӣ ҳатто дар типи мизоҷ ҷой
    // надоранд — набудани тип роҳи тасодуфан render карданро мебандад (§81).
    for (const tsName of ["CustomerPayment", "CustomerContractDetail", "CustomerDocument"]) {
      const keys = interfaceKeys(typesTs, tsName);
      for (const forbidden of ["reference", "notes", "internal_note", "object_key", "file_id"]) {
        expect(keys, `${tsName}.${forbidden}`).not.toContain(forbidden);
      }
    }
  });

  it("`outstanding_amount` дар сатри ҷадвал аз СЕРВЕР меояд", () => {
    // Агар ин майдон дар serializer намебуд, саҳифа маҷбур мешуд
    // `amount - paid_amount`-ро дар браузер ҳисоб кунад — маҳз ҳамон ду
    // манбаи ҳақиқате, ки §42 манъ мекунад.
    expect(serializerFields(serializersPortalBillingPy, "PortalScheduleItemSerializer")).toContain(
      "outstanding_amount"
    );
    expect(interfaceKeys(typesTs, "InstallmentScheduleItem")).toContain("outstanding_amount");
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

  // --- 9.3–9.5: сатрҳои ХОНДАН ---------------------------------------------
  const readCases: readonly [string, string][] = [
    ["StaffCustomerContract", "CustomerContractSerializer"],
    ["StaffCustomerDocument", "CustomerDocumentSerializer"],
    ["StaffInstallmentPlan", "InstallmentPlanSerializer"],
    ["StaffInstallmentScheduleItem", "InstallmentScheduleItemSerializer"],
    ["StaffCustomerPayment", "CustomerPaymentSerializer"],
    ["StaffPaymentProof", "PaymentProofSerializer"],
    ["StaffContractUpdateBody", "CustomerContractUpdateSerializer"],
  ];
  for (const [tsName, pyName] of readCases) {
    it(`${tsName} = ${pyName}.Meta.fields`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        modelSerializerFields(serializersStaffBillingPy, pyName).sort()
      );
    });
  }

  // --- 9.3–9.5: баданҳои НАВИШТАН ------------------------------------------
  const writeCases: readonly [string, string][] = [
    ["StaffContractCreateBody", "CustomerContractCreateSerializer"],
    ["ContractTransitionBody", "CustomerContractTransitionSerializer"],
    ["ContractVersionBody", "ContractVersionRequestSerializer"],
    ["ContractPartyBody", "ContractPartySerializer"],
    ["ContractApprovalBody", "ContractApprovalSerializer"],
    ["StaffDocumentCreateBody", "CustomerDocumentCreateSerializer"],
    ["DocumentVisibilityBody", "DocumentVisibilitySerializer"],
    ["StaffInstallmentPlanCreateBody", "InstallmentPlanCreateSerializer"],
    ["ScheduleRowBody", "ScheduleRowSerializer"],
    ["GenerateScheduleBody", "GenerateScheduleSerializer"],
    ["SetScheduleBody", "SetScheduleSerializer"],
    ["RestructurePlanBody", "RestructureSerializer"],
    ["CancelPlanBody", "CancelPlanSerializer"],
    ["AdjustScheduleItemBody", "AdjustItemSerializer"],
    ["PaymentAllocationRow", "AllocationRowSerializer"],
    ["StaffPaymentCreateBody", "CustomerPaymentCreateSerializer"],
    ["CustomerPaymentAllocateBody", "CustomerPaymentAllocateSerializer"],
    ["PaymentReasonBody", "PaymentReasonActionSerializer"],
    ["PaymentProofReviewBody", "PaymentProofReviewSerializer"],
  ];
  for (const [tsName, pyName] of writeCases) {
    it(`${tsName} = ${pyName} БЕ expected_version`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersStaffBillingPy, pyName)
          .filter((name) => name !== "expected_version")
          .sort()
      );
    });
  }

  it("амалҳои «танҳо версия» бадани худро надоранд", () => {
    // `PlanVersionActionSerializer` ва `PaymentVersionActionSerializer` ғайр
    // аз `expected_version` чизе надоранд, бинобар ин `activate`/`confirm`
    // дар мизоҷ ҳам параметри бадан намегиранд — типи холӣ сохта намешавад.
    for (const pyName of ["PlanVersionActionSerializer", "PaymentVersionActionSerializer"]) {
      expect(serializerFields(serializersStaffBillingPy, pyName)).toEqual(["expected_version"]);
    }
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
