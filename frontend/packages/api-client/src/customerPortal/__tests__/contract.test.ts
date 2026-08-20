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
  notificationsFile,
  notificationsTypesFile,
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

// --- 9.6/9.7 -----------------------------------------------------------------
const serializersPortalProgressPy = backendFile("serializers_portal_progress.py");
const serializersPortalRequestPy = backendFile("serializers_portal_request.py");
const serializersStaffProgressPy = backendFile("serializers_staff_progress.py");
const serializersStaffRequestPy = backendFile("serializers_staff_request.py");
const modelsProgressPy = backendFile("models_progress.py");
const modelsRequestPy = backendFile("models_request.py");
const viewsPortalProgressPy = backendFile("views_portal_progress.py");
const viewsPortalRequestPy = backendFile("views_portal_request.py");
const viewsStaffProgressPy = backendFile("views_staff_progress.py");
const viewsStaffRequestPy = backendFile("views_staff_request.py");
//: Огоҳинома ҷадвали ХУДИ портал нест — enum-и ҳолат аз app-и умумӣ меояд.
const notificationsModelsPy = notificationsFile("models.py");

// --- 9.8/9.9 -----------------------------------------------------------------
//: Ҳарду сарҳади супоридан/кафолат ва сарлавҳа дар ЯК ҷуфти файл зиндагӣ
//: мекунанд, бинобар ин ин ҷо низ як ном ду доменро мепӯшонад.
const serializersPortalHandoverPy = backendFile("serializers_portal_handover.py");
const serializersStaffHandoverPy = backendFile("serializers_staff_handover.py");
const modelsHandoverPy = backendFile("models_handover.py");
const modelsWarrantyPy = backendFile("models_warranty.py");
const viewsPortalHandoverPy = backendFile("views_portal_handover.py");
const viewsPortalDashboardPy = backendFile("views_portal_dashboard.py");
const viewsStaffHandoverPy = backendFile("views_staff_handover.py");
const servicesHandoverPy = backendFile("services_handover.py");
const servicesDashboardPy = backendFile("services_dashboard.py");

const commonTs = typesFile("common.ts");
const propertyTs = typesFile("property.ts");
const staffTs = typesFile("staff.ts");
const contractTs = typesFile("contract.ts");
const installmentTs = typesFile("installment.ts");
const paymentTs = typesFile("payment.ts");
const progressTs = typesFile("progress.ts");
const requestTs = typesFile("request.ts");
const notificationTs = typesFile("notification.ts");
const handoverTs = typesFile("handover.ts");
const warrantyTs = typesFile("warranty.ts");
const dashboardTs = typesFile("dashboard.ts");
const brandingTs = typesFile("branding.ts");
//: Типи канал берун аз пӯшаи портал мемонад — ЯК тип барои ду сарҳад (16).
const channelTs = notificationsTypesFile("notification.ts");
/** Ҳамаи типҳои домен дар як сатр — номҳо дар пакет ягонаанд. */
const typesTs = [
  commonTs,
  propertyTs,
  staffTs,
  contractTs,
  installmentTs,
  paymentTs,
  progressTs,
  requestTs,
  notificationTs,
  handoverTs,
  warrantyTs,
  dashboardTs,
  brandingTs,
].join("\n");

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
// *** ЧАРО РӮЙХАТИ ОШКОР, НА ФИЛТРИ НАРМ ***
// Агар тест «ҳар префикси Python бояд роҳ дошта бошад»-ро танҳо сафед мекард,
// он ҳеҷ гоҳ сурх намешуд ва мавҷи оянда роҳро аз хотир менавишт. Ин рӯйхат
// баръакс: ҳар префикси НАВИ дар ин ҷо ЭЪЛОННАШУДА фавран тестро мешиканад.
//
// *** ҲОЛАТИ ҶОРӢ: ҚАРЗ ПУРРА ПӮШИДА ШУД ***
// Мавҷи 9.6/9.7 `progress`, `requests`, `notifications` ва `uploads`-ро
// пӯшид. Мавҷи 9.8/9.9 БОҚИМОНДАРО пӯшид: `handover`, `warranty` ва
// `dashboard` (сарҳади муштарӣ), `handovers`, `warranty-periods`,
// `warranty-requests` ва action-и `timeline` (сарҳади корманд).
//
// Ҳар СЕ рӯйхат акнун ХОЛӢ мемонанд ва маҳз ҳамин ҳолати дуруст аст: агар
// backend префикси НАВ илова кунад, тестҳои поён фавран сурх мешаванд ва
// ҳеҷ роҳ бе мизоҷ намемонад. Рӯйхатҳо нест карда НАШУДАНД — вуҷуди онҳо
// ҳамчун холӣ ҳуҷҷати иҷрошавандаи «қарз нест» мебошад.
const PENDING_PORTAL_PREFIXES: readonly string[] = [];
const PENDING_STAFF_PREFIXES: readonly string[] = [];

/**
 * Action-ҳои `CustomerViewSet`, ки мизоҷ ҳанӯз надорад — ХОЛӢ.
 *
 * `timeline` дар ҳамин мавҷ васл шуд (`api.staff.timeline`).
 */
const PENDING_STAFF_ACTIONS: readonly string[] = [];

const CUSTOMER_ID = "11111111-1111-1111-1111-111111111111";
const LINK_ID = "22222222-2222-2222-2222-222222222222";
const CONTRACT_ID = "33333333-3333-3333-3333-333333333333";
const DOCUMENT_ID = "44444444-4444-4444-4444-444444444444";
const PLAN_ID = "55555555-5555-5555-5555-555555555555";
const PAYMENT_ID = "66666666-6666-6666-6666-666666666666";
const PROOF_ID = "77777777-7777-7777-7777-777777777777";
const ITEM_ID = "88888888-8888-8888-8888-888888888888";
const FILE_ID = "99999999-9999-9999-9999-999999999999";
// --- 9.6/9.7 -----------------------------------------------------------------
const PUBLICATION_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const MEDIA_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const REQUEST_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const NOTIFICATION_ID = "dddddddd-dddd-dddd-dddd-dddddddddddd";
// --- 9.8/9.9 -----------------------------------------------------------------
const HANDOVER_ID = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
const WARRANTY_ID = "ffffffff-ffff-ffff-ffff-ffffffffffff";
const PERIOD_ID = "abababab-abab-abab-abab-abababababab";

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

  // --- 9.6: пешрафт (сарҳади МУШТАРӢ, ТАНҲО хондан) -------------------------
  await api.progress.list();
  await api.progress.get(PUBLICATION_ID);

  // --- 9.7: дархостҳо ва огоҳиномаҳо (сарҳади МУШТАРӢ) ----------------------
  await api.requests.list();
  await api.requests.get(REQUEST_ID);
  await api.requests.create({ subject: "Савол оид ба ҷадвал" });
  await api.requests.messages(REQUEST_ID);
  await api.requests.sendMessage(REQUEST_ID, { body: "Салом" });
  await api.requests.read(REQUEST_ID);
  await api.requests.cancel(REQUEST_ID, { reason: "дигар лозим нест" }, 1);

  await api.notifications.list();
  await api.notifications.unreadCount();
  await api.notifications.read(NOTIFICATION_ID);
  await api.notifications.readAll();

  // --- 9.8: боркунии файл (лозими замимаи 9.7) ------------------------------
  await api.uploads.presign({
    filename: "act.pdf",
    content_type: "application/pdf",
    size: 1024,
    category: "request_attachment",
  });
  await api.uploads.complete({ file_id: FILE_ID });

  // --- 9.8: супоридан ва кафолат (сарҳади МУШТАРӢ) --------------------------
  await api.handover.list();
  await api.handover.get(HANDOVER_ID);
  await api.handover.accept(HANDOVER_ID, { note: "ҳама чиз дуруст" }, 2);

  await api.warranty.list();
  await api.warranty.get(WARRANTY_ID);
  await api.warranty.create({
    property: LINK_ID,
    category: "plumbing",
    description: "Дар ошхона об мечакад.",
  });
  await api.warranty.evidence(WARRANTY_ID, { file_ids: [FILE_ID], caption: "акс" });
  await api.warranty.periods();

  // --- 9.9: сарлавҳаи кабинет (ЯК дархост барои ҳафт блок) ------------------
  await api.dashboard.get();

  // --- 16: брендинг ва реестри канал ----------------------------------------
  // Ҳарду даъват хатоҳои худро ФУРӮ МЕБАРАНД (ниг. `./branding.ts`), бинобар
  // ин recorder-и бе ҷавоб онҳоро намепартояд — ва маҳз ҳамин рафтори
  // ИНТИЗОРӢ аст: нокомии брендинг кабинетро намебандад.
  await api.branding.get();
  await api.channels.list();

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

  // --- 9.6: нашри пешрафт (сарҳади КОРМАНД) ---------------------------------
  await api.staff.progressPublications.list();
  await api.staff.progressPublications.get(PUBLICATION_ID);
  await api.staff.progressPublications.create({
    project: CUSTOMER_ID,
    title: "Августи 2026",
    as_of_date: "2026-08-31",
  });
  await api.staff.progressPublications.update(PUBLICATION_ID, { title: "Сентябр" }, 1);
  await api.staff.progressPublications.remove(PUBLICATION_ID, 2);
  await api.staff.progressPublications.translations(PUBLICATION_ID);
  await api.staff.progressPublications.setTranslation(PUBLICATION_ID, { locale: "tg" });
  await api.staff.progressPublications.media(PUBLICATION_ID);
  await api.staff.progressPublications.addMedia(PUBLICATION_ID, { file: FILE_ID });
  await api.staff.progressPublications.removeMedia(PUBLICATION_ID, MEDIA_ID);
  await api.staff.progressPublications.blockers(PUBLICATION_ID);
  await api.staff.progressPublications.publish(PUBLICATION_ID, 3);
  await api.staff.progressPublications.unpublish(PUBLICATION_ID, { reason: "хато" }, 4);

  // --- 9.7: дархостҳо (сарҳади КОРМАНД) -------------------------------------
  await api.staff.requests.list();
  await api.staff.requests.get(REQUEST_ID);
  await api.staff.requests.create({ customer: CUSTOMER_ID, subject: "Занги муштарӣ" });
  await api.staff.requests.update(REQUEST_ID, { priority: "high" }, 1);
  await api.staff.requests.remove(REQUEST_ID, 2);
  await api.staff.requests.messages(REQUEST_ID);
  await api.staff.requests.sendMessage(REQUEST_ID, { body: "Ҷавоб" });
  await api.staff.requests.read(REQUEST_ID);
  await api.staff.requests.assign(REQUEST_ID, { assigned_to: CUSTOMER_ID }, 3);
  await api.staff.requests.transition(REQUEST_ID, { to_status: "resolved" }, 4);
  await api.staff.requests.history(REQUEST_ID);

  // --- 9.8: супоридан (сарҳади КОРМАНД) -------------------------------------
  await api.staff.handovers.list();
  await api.staff.handovers.get(HANDOVER_ID);
  await api.staff.handovers.create({ property: LINK_ID });
  await api.staff.handovers.update(HANDOVER_ID, { note: "ёддошт" }, 1);
  await api.staff.handovers.remove(HANDOVER_ID, 2);
  await api.staff.handovers.readiness(HANDOVER_ID);
  await api.staff.handovers.transition(HANDOVER_ID, { to_status: "ready" }, 3);
  await api.staff.handovers.schedule(HANDOVER_ID, { scheduled_at: "2026-09-01T09:00:00Z" }, 4);
  await api.staff.handovers.accept(HANDOVER_ID, { note: "қабул" }, 5);
  await api.staff.handovers.checklist(HANDOVER_ID);
  await api.staff.handovers.createChecklist(HANDOVER_ID, { template: null });
  await api.staff.handovers.setChecklistResult(HANDOVER_ID, { item: ITEM_ID, result: "ok" });
  await api.staff.handovers.defects(HANDOVER_ID);
  await api.staff.handovers.addDefect(HANDOVER_ID, { title: "Кафидаи девор" });
  await api.staff.handovers.documents(HANDOVER_ID);
  await api.staff.handovers.addDocument(HANDOVER_ID, { file: FILE_ID });
  await api.staff.handovers.appointments(HANDOVER_ID);
  await api.staff.handovers.acceptance(HANDOVER_ID);

  // --- 9.8: кафолат (сарҳади КОРМАНД) ---------------------------------------
  await api.staff.warrantyPeriods.list();
  await api.staff.warrantyPeriods.get(PERIOD_ID);
  await api.staff.warrantyPeriods.create({ starts_at: "2026-09-01", ends_at: "2031-09-01" });
  await api.staff.warrantyPeriods.update(PERIOD_ID, { terms: "5 сол" }, 1);
  await api.staff.warrantyPeriods.remove(PERIOD_ID, 2);

  await api.staff.warrantyRequests.list();
  await api.staff.warrantyRequests.get(WARRANTY_ID);
  await api.staff.warrantyRequests.create({
    customer: CUSTOMER_ID,
    property: LINK_ID,
    description: "Об мечакад.",
  });
  await api.staff.warrantyRequests.remove(WARRANTY_ID, 1);
  await api.staff.warrantyRequests.transition(WARRANTY_ID, { to_status: "under_review" }, 2);
  await api.staff.warrantyRequests.history(WARRANTY_ID);

  // --- 9.9: timeline-и корманд ----------------------------------------------
  await api.staff.timeline(CUSTOMER_ID);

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
      // --- 16 ---
      // Ҳарду ``pk`` надоранд ва ба ҳеҷ модели портал вобаста нестанд.
      // `channels/` ҚАСДАН зери `notifications/` нест: он ҷо роҳи собит зери
      // префикси router меафтод ва танҳо аз ҳисоби тартиби `urlpatterns` кор
      // мекард — доми `pk`-и `DefaultRouter`.
      "branding/",
      "channels/",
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
      "progress",
      "requests",
      "notifications",
      "uploads",
      // --- 9.8/9.9 ---
      "handover",
      "warranty",
      "dashboard",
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
        // --- 9.7: мукотиба ва огоҳинома ---
        // Ҳамаи инҳо `POST`-анд ва ҳеҷ як `PATCH`/`DELETE` нест: паём таърих
        // аст ва таҳрир намешавад (`http_method_names` дар backend).
        `post ${PORTAL_ROOT}requests/`,
        `post ${PORTAL_ROOT}requests/${REQUEST_ID}/messages/`,
        `post ${PORTAL_ROOT}requests/${REQUEST_ID}/read/`,
        `post ${PORTAL_ROOT}requests/${REQUEST_ID}/cancel/`,
        `post ${PORTAL_ROOT}notifications/${NOTIFICATION_ID}/read/`,
        `post ${PORTAL_ROOT}notifications/read-all/`,
        // --- 9.8: боркунӣ (ягона роҳи файли муштарӣ) ---
        `post ${PORTAL_ROOT}uploads/presign/`,
        `post ${PORTAL_ROOT}uploads/complete/`,
        // --- 9.8: супоридан ва кафолат ---
        // `accept` ЯГОНА амали харидор дар раванди супоридан аст: ҳамаи
        // гузаришҳои дигар қарори ширкатанд ва аз `/customers/…` меоянд.
        // Даъвои кафолатӣ сохта мешавад ва далел васл мегардад, вале ҳеҷ
        // `PATCH`/`DELETE` нест — даъвои фиристодашуда таърих аст.
        `post ${PORTAL_ROOT}handover/${HANDOVER_ID}/accept/`,
        `post ${PORTAL_ROOT}warranty/`,
        `post ${PORTAL_ROOT}warranty/${WARRANTY_ID}/evidence/`,
      ].sort()
    );

    // Ҳамон ҳақиқат дар худи backend: супоридан ва кафолат `patch`/`delete`
    // НАДОРАНД.
    expect(viewsPortalHandoverPy).toContain(
      'http_method_names = ["get", "post", "head", "options"]'
    );
    expect(viewsPortalHandoverPy).not.toContain('"patch"');
    expect(viewsPortalHandoverPy).not.toContain('"delete"');
    // Сарлавҳа умуман ТАНҲО хондан аст.
    expect(viewsPortalDashboardPy).toContain('http_method_names = ["get", "head", "options"]');

    // Худи backend низ навиштанро мебандад — ҳамон ҳақиқат, ду ҷой.
    expect(viewsPropertyPy).toContain('http_method_names = ["get", "head", "options"]');
    // Далели пардохт — ЯГОНА viewset-и портал бо `post`.
    expect(viewsPortalBillingPy).toContain('http_method_names = ["get", "post", "head", "options"]');
    // …ва ҳеҷ як аз онҳо `patch`/`delete` надорад.
    expect(viewsPortalBillingPy).not.toContain('"patch"');
    expect(viewsPortalBillingPy).not.toContain('"delete"');

    // Пешрафт ТАНҲО хондан аст — ҳеҷ `post` дар viewset нест.
    expect(viewsPortalProgressPy).toContain('http_method_names = ["get", "head", "options"]');
    // Дархост ва огоҳинома `post` доранд, вале `patch`/`delete` НЕ.
    expect(viewsPortalRequestPy).toContain('http_method_names = ["get", "post", "head", "options"]');
    expect(viewsPortalRequestPy).not.toContain('"patch"');
    expect(viewsPortalRequestPy).not.toContain('"delete"');
  });

  it("роҳҳои 9.6/9.7-и муштарӣ айнан ба action-ҳои backend мувофиқанд", async () => {
    // `views_portal_progress.py` ҳеҷ `@action` надорад — ленаи пешрафт танҳо
    // `list`/`retrieve` аст.
    expect(actionSegments(viewsPortalProgressPy)).toEqual([]);
    // Дархост ва огоҳинома дар ЯК файл зиндагӣ мекунанд, бинобар ин action-ҳо
    // ҳам якҷоя меоянд.
    expect(actionSegments(viewsPortalRequestPy).sort()).toEqual(
      ["messages", "read", "cancel", "unread-count", "read-all"].sort()
    );

    const portalPaths = [
      ...new Set(
        (await callEverything())
          .map((call) => call.path)
          .filter((path) => path.startsWith(PORTAL_ROOT))
      ),
    ];

    for (const path of [
      `${PORTAL_ROOT}progress/`,
      `${PORTAL_ROOT}progress/${PUBLICATION_ID}/`,
      `${PORTAL_ROOT}requests/`,
      `${PORTAL_ROOT}requests/${REQUEST_ID}/`,
      `${PORTAL_ROOT}requests/${REQUEST_ID}/messages/`,
      `${PORTAL_ROOT}requests/${REQUEST_ID}/read/`,
      `${PORTAL_ROOT}requests/${REQUEST_ID}/cancel/`,
      `${PORTAL_ROOT}notifications/`,
      `${PORTAL_ROOT}notifications/unread-count/`,
      `${PORTAL_ROOT}notifications/${NOTIFICATION_ID}/read/`,
      `${PORTAL_ROOT}notifications/read-all/`,
    ]) {
      expect(portalPaths).toContain(path);
    }

    // `unread-count` ва `read-all` роҳҳои СОБИТанд (`detail=False`): агар
    // мизоҷ онҳоро ҳамчун `{id}` менавишт, DRF «unread-count»-ро ҳамчун pk
    // мехонд ва 404 медод.
    expect(viewsPortalRequestPy).toContain('url_path="unread-count"');
    expect(viewsPortalRequestPy).toContain('url_path="read-all"');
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
      "progress-publications",
      "requests",
      // --- 9.8 ---
      // Реестри шаблони рӯйхати санҷиш (`urls_staff.py:66,78,83`) — ҳар се
      // префикси СОБИТ ва ҳар се ПЕШ аз `handovers` сабт мешаванд.
      "handover-policy",
      "handover-templates",
      "handover-template-items",
      "handovers",
      "warranty-periods",
      "warranty-requests",
      ...PENDING_STAFF_PREFIXES,
    ]);

    expect(actionSegments(viewsStaffPy).sort()).toEqual(
      [
        "invite",
        "status",
        // §77 — ҳикояи корӣ аз ҷадвалҳои домен, на аз audit.
        "timeline",
        "properties",
        "properties/link",
        "properties/*/status",
        ...PENDING_STAFF_ACTIONS,
      ].sort()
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

        `${STAFF_ROOT}progress-publications/`,
        `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/`,
        `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/translations/`,
        `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/media/`,
        `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/media/${MEDIA_ID}/`,
        `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/blockers/`,
        `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/publish/`,
        `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/unpublish/`,

        `${STAFF_ROOT}requests/`,
        `${STAFF_ROOT}requests/${REQUEST_ID}/`,
        `${STAFF_ROOT}requests/${REQUEST_ID}/messages/`,
        `${STAFF_ROOT}requests/${REQUEST_ID}/read/`,
        `${STAFF_ROOT}requests/${REQUEST_ID}/assign/`,
        `${STAFF_ROOT}requests/${REQUEST_ID}/transition/`,
        `${STAFF_ROOT}requests/${REQUEST_ID}/history/`,

        // --- 9.8: супоридан ---
        `${STAFF_ROOT}handovers/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/readiness/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/transition/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/schedule/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/accept/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/checklist/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/defects/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/documents/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/appointments/`,
        `${STAFF_ROOT}handovers/${HANDOVER_ID}/acceptance/`,

        // --- 9.8: кафолат ---
        `${STAFF_ROOT}warranty-periods/`,
        `${STAFF_ROOT}warranty-periods/${PERIOD_ID}/`,
        `${STAFF_ROOT}warranty-requests/`,
        `${STAFF_ROOT}warranty-requests/${WARRANTY_ID}/`,
        `${STAFF_ROOT}warranty-requests/${WARRANTY_ID}/transition/`,
        `${STAFF_ROOT}warranty-requests/${WARRANTY_ID}/history/`,

        // --- 9.9: timeline ---
        `${STAFF_ROOT}${CUSTOMER_ID}/timeline/`,
      ].sort()
    );
  });

  it("action-ҳои 9.8/9.9 айнан аз viewset-ҳо меоянд", async () => {
    // Сарҳади МУШТАРӢ: се action ва ҳеҷ як зиёдтар. `periods` `detail=False`
    // аст — агар он ҳамчун `{id}` навишта мешуд, DRF «periods»-ро ҳамчун UUID
    // мехонд ва 404 медод.
    expect(actionSegments(viewsPortalHandoverPy).sort()).toEqual(
      ["accept", "evidence", "periods"].sort()
    );
    expect(viewsPortalHandoverPy).toContain('url_path="periods"');
    // Сарлавҳа ҳеҷ `@action` надорад — танҳо `list`.
    expect(actionSegments(viewsPortalDashboardPy)).toEqual([]);

    // Сарҳади КОРМАНД: ҳамаи 13 action-и супоридан/кафолат.
    // Се action-и охирин аз `HandoverChecklistTemplateViewSet` меоянд
    // (`views_staff_handover.py:649` archive, `:666` restore,
    // `:682` reorder-items) — реестри шаблони рӯйхати санҷиш.
    expect(actionSegments(viewsStaffHandoverPy).sort()).toEqual(
      [
        "readiness",
        "transition",
        "schedule",
        "accept",
        "checklist",
        "defects",
        "documents",
        "appointments",
        "acceptance",
        "history",
        "archive",
        "restore",
        "reorder-items",
      ].sort()
    );

    const staffPaths = new Set(
      (await callEverything()).map((call) => call.path).filter((path) => path.startsWith(STAFF_ROOT))
    );
    // `timeline` роҳи detail-и `CustomerViewSet`-и префикси ХОЛӢ аст.
    expect(staffPaths.has(`${STAFF_ROOT}${CUSTOMER_ID}/timeline/`)).toBe(true);
  });

  it("action-ҳои 9.6/9.7-и КОРМАНД айнан аз viewset-ҳо меоянд", () => {
    // `media/*` шакли `url_path="media/(?P<media_id>[^/.]+)"` аст — параметр
    // ба `*` нормализатсия мешавад, то тест ба НОМИ он вобаста набошад.
    expect(actionSegments(viewsStaffProgressPy).sort()).toEqual(
      ["translations", "media", "media/*", "blockers", "publish", "unpublish"].sort()
    );
    expect(actionSegments(viewsStaffRequestPy).sort()).toEqual(
      ["messages", "read", "assign", "transition", "history"].sort()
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

      { method: "patch", path: `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/` },
      { method: "del", path: `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/` },
      { method: "post", path: `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/publish/` },
      { method: "post", path: `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/unpublish/` },

      { method: "patch", path: `${STAFF_ROOT}requests/${REQUEST_ID}/` },
      { method: "del", path: `${STAFF_ROOT}requests/${REQUEST_ID}/` },
      { method: "post", path: `${STAFF_ROOT}requests/${REQUEST_ID}/assign/` },
      { method: "post", path: `${STAFF_ROOT}requests/${REQUEST_ID}/transition/` },

      // --- 9.8: супоридан ва кафолат ---
      { method: "patch", path: `${STAFF_ROOT}handovers/${HANDOVER_ID}/` },
      { method: "del", path: `${STAFF_ROOT}handovers/${HANDOVER_ID}/` },
      { method: "post", path: `${STAFF_ROOT}handovers/${HANDOVER_ID}/transition/` },
      { method: "post", path: `${STAFF_ROOT}handovers/${HANDOVER_ID}/schedule/` },
      { method: "post", path: `${STAFF_ROOT}handovers/${HANDOVER_ID}/accept/` },

      { method: "patch", path: `${STAFF_ROOT}warranty-periods/${PERIOD_ID}/` },
      { method: "del", path: `${STAFF_ROOT}warranty-periods/${PERIOD_ID}/` },
      { method: "del", path: `${STAFF_ROOT}warranty-requests/${WARRANTY_ID}/` },
      { method: "post", path: `${STAFF_ROOT}warranty-requests/${WARRANTY_ID}/transition/` },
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

      // --- 9.6/9.7 ---
      `${PORTAL_ROOT}requests/`,
      `${PORTAL_ROOT}requests/${REQUEST_ID}/messages/`,
      `${STAFF_ROOT}progress-publications/`,
      `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/translations/`,
      `${STAFF_ROOT}progress-publications/${PUBLICATION_ID}/media/`,
      `${STAFF_ROOT}requests/`,
      `${STAFF_ROOT}requests/${REQUEST_ID}/messages/`,

      // --- 9.8 ---
      // `checklist/` сатри рӯйхатро месозад ё натиҷаро мегузорад; сатри
      // рӯйхат объекти мустақили versioned нест ва backend барои он
      // `expected_version` эълон накардааст.
      `${STAFF_ROOT}handovers/`,
      `${STAFF_ROOT}handovers/${HANDOVER_ID}/checklist/`,
      `${STAFF_ROOT}handovers/${HANDOVER_ID}/defects/`,
      `${STAFF_ROOT}handovers/${HANDOVER_ID}/documents/`,
      `${STAFF_ROOT}warranty-periods/`,
      `${STAFF_ROOT}warranty-requests/`,
      `${PORTAL_ROOT}warranty/`,
      `${PORTAL_ROOT}warranty/${WARRANTY_ID}/evidence/`,
    ];
    for (const path of creates) {
      const call = calls.find((item) => item.method === "post" && item.path === path);
      expect(call, path).toBeDefined();
      expect(call?.body, path).not.toHaveProperty("expected_version");
    }
  });

  it("`cancel` ва `accept` ягона mutation-ҳои МУШТАРӢ бо версия мебошанд", async () => {
    const calls = await callEverything();
    const cancel = calls.find(
      (item) => item.path === `${PORTAL_ROOT}requests/${REQUEST_ID}/cancel/`
    );
    expect(cancel?.body).toHaveProperty("expected_version");

    // *** ЧАРО `accept` ВЕРСИЯ МЕГИРАД ***
    // Ду клики паиҳам набояд ду қабул созанд. Дархости дуюм ё
    // `stale_version`, ё `customer_handover_already_accepted` мегирад —
    // ҳарду 409 ва барои харидор як маъно доранд.
    const accept = calls.find(
      (item) => item.path === `${PORTAL_ROOT}handover/${HANDOVER_ID}/accept/`
    );
    expect(accept?.body).toHaveProperty("expected_version");
    expect(serializerFields(serializersPortalHandoverPy, "PortalHandoverAcceptSerializer")).toContain(
      "expected_version"
    );

    // `read` ҳолати сатрро тағйир намедиҳад ва версия НАМЕГИРАД — serializer
    // -и он умуман вуҷуд надорад (`request=None` дар `extend_schema`).
    for (const path of [
      `${PORTAL_ROOT}requests/${REQUEST_ID}/read/`,
      `${PORTAL_ROOT}notifications/${NOTIFICATION_ID}/read/`,
      `${PORTAL_ROOT}notifications/read-all/`,
    ]) {
      const call = calls.find((item) => item.path === path);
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

  // --- 9.6: пешрафт ---------------------------------------------------------
  it("PROGRESS_PUBLICATION_STATUSES = ProgressPublicationStatus.choices", () => {
    expect(tsConstArray(progressTs, "PROGRESS_PUBLICATION_STATUSES")).toEqual(
      textChoices(modelsProgressPy, "ProgressPublicationStatus")
    );
  });

  it("танҳо `published` ба портал мебарояд — қоида дар ҳарду тараф", () => {
    // Backend рӯйхати намоёниро ҚАСДАН як элемент кардааст («пешфарз рад
    // кун»). Агар он рӯзе дароз шавад, ин тест сурх мешавад ва матни i18n низ
    // бояд илова гардад.
    expect(modelsProgressPy).toContain("CUSTOMER_VISIBLE_PUBLICATION_STATUSES");
    expect(modelsProgressPy).toContain("{ProgressPublicationStatus.PUBLISHED}");
  });

  // --- 9.7: дархостҳо -------------------------------------------------------
  const requestEnums: readonly [string, string][] = [
    ["REQUEST_TYPES", "CustomerRequestType"],
    ["REQUEST_PRIORITIES", "CustomerRequestPriority"],
    ["REQUEST_STATUSES", "CustomerRequestStatus"],
    ["REQUEST_AUTHOR_KINDS", "RequestAuthorKind"],
  ];
  for (const [tsName, pyName] of requestEnums) {
    it(`${tsName} = ${pyName}.choices`, () => {
      expect(tsConstArray(requestTs, tsName)).toEqual(textChoices(modelsRequestPy, pyName));
    });
  }

  it("PORTAL_NOTIFICATION_STATUSES = Notification.Status.choices", () => {
    expect(tsConstArray(notificationTs, "PORTAL_NOTIFICATION_STATUSES")).toEqual(
      textChoices(notificationsModelsPy, "Notification.Status")
    );
  });

  it("ҳолати нақшаи НАМОЁН барои муштарӣ зерсети `PLAN_STATUSES` аст", () => {
    // Backend `draft`/`cancelled`-ро аз портал мебарорад; тип ҳамаи ҳолатҳоро
    // нигоҳ медорад, зеро корманд ҳамон enum-ро мебинад.
    const all = tsConstArray(installmentTs, "PLAN_STATUSES");
    for (const visible of ["active", "completed", "restructured"]) {
      expect(all).toContain(visible);
    }
    expect(viewsPortalBillingPy).toContain("CUSTOMER_VISIBLE_PLAN_STATUSES");
  });

  // --- 9.8: супоридан -------------------------------------------------------
  const handoverEnums: readonly [string, string][] = [
    ["HANDOVER_STATUSES", "HandoverStatus"],
    ["HANDOVER_APPOINTMENT_STATUSES", "HandoverAppointmentStatus"],
    ["HANDOVER_CHECKLIST_RESULTS", "HandoverChecklistItemResult"],
    ["HANDOVER_DOCUMENT_TYPES", "HandoverDocumentType"],
    ["HANDOVER_DEFECT_REPORTERS", "HandoverDefectReporter"],
    ["HANDOVER_PAYMENT_POLICIES", "HandoverPaymentPolicy"],
  ];
  for (const [tsName, pyName] of handoverEnums) {
    it(`${tsName} = ${pyName}.choices`, () => {
      expect(tsConstArray(handoverTs, tsName)).toEqual(textChoices(modelsHandoverPy, pyName));
    });
  }

  it("11 ҳолати супоридан — на камтар ва на зиёдтар", () => {
    // Рақам ошкоро сабт мешавад: ҳар ҳолати нави backend ҳамин ҷо сурх
    // мешавад ва маҷбур мекунад, ки матни i18n низ илова гардад (§96).
    expect(tsConstArray(handoverTs, "HANDOVER_STATUSES")).toHaveLength(11);
  });

  // --- 9.8: кафолат ---------------------------------------------------------
  const warrantyEnums: readonly [string, string][] = [
    ["WARRANTY_TYPES", "WarrantyType"],
    ["WARRANTY_REQUEST_CATEGORIES", "WarrantyRequestCategory"],
    ["WARRANTY_REQUEST_STATUSES", "WarrantyRequestStatus"],
  ];
  for (const [tsName, pyName] of warrantyEnums) {
    it(`${tsName} = ${pyName}.choices`, () => {
      expect(tsConstArray(warrantyTs, tsName)).toEqual(textChoices(modelsWarrantyPy, pyName));
    });
  }

  it("8 ҳолати кафолат — на камтар ва на зиёдтар", () => {
    expect(tsConstArray(warrantyTs, "WARRANTY_REQUEST_STATUSES")).toHaveLength(8);
  });

  it("ҳар коди blocker дар `services_handover` воқеан партофта мешавад", () => {
    // Рӯйхат ДАСТӢ навишта шудааст (дарси Phase 4.5). Агар он аз худи Python
    // сохта мешуд, коди нав ба тест худ ба худ медаромад ва матни i18n-и
    // фаромӯшшуда ҳеҷ гоҳ ошкор намешуд.
    // Даъвати `_blocker(...)` метавонад чандсатра бошад (`black` онро
    // мешиканад), бинобар ин худи САТРи код ҷустуҷӯ мешавад, на шакли даъват.
    expect(servicesHandoverPy).toContain("def _blocker(");
    for (const code of tsConstArray(handoverTs, "HANDOVER_BLOCKER_CODES")) {
      expect(servicesHandoverPy, code).toContain(`"${code}"`);
    }
    expect(tsConstArray(handoverTs, "HANDOVER_BLOCKER_CODES")).toHaveLength(6);
  });

  it("матни blocker ба сарҳади МУШТАРӢ намебарояд — танҳо шумора", () => {
    // Ин ҷудоӣ қасдан аст: `message`-и blocker барои КОРМАНД навишта
    // шудааст ва метавонад ҷузъиёти дохилӣ («нуқси кушода: 3») дошта бошад.
    expect(servicesHandoverPy).toContain('"blockers_count": len(blockers)');
    const keys = interfaceKeys(typesTs, "CustomerHandoverListItem");
    expect(keys).toContain("blockers_count");
    for (const forbidden of ["blockers", "blockers_snapshot", "note"]) {
      expect(keys, forbidden).not.toContain(forbidden);
    }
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
    // --- 16 ---
    // Реестри канал ин ҷо ҶУФТ надорад ва ин қасдан аст: типи мизоҷ
    // `NotificationChannel`-и Phase 14 аст ва вай `provider_hint`-ро низ
    // дорад, ҳол он ки `PortalChannelSerializer` онро ҚАСДАН намебарорад.
    // Ин фарқ дар тести ҷудо (поён) сабт мешавад, на бо баробарии кӯр-кӯрона.
    ["PortalBranding", "PortalBrandingSerializer"],
  ];

  for (const [tsName, pyName] of cases) {
    it(`${tsName} = ${pyName}`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersPortalPy, pyName).sort()
      );
    });
  }

  // ---------------------------------------------------------------------------
  // 16: реестри канал — сарҳади муштарӣ ЗЕРМАҶМӮЪи сарҳади корманд аст
  // ---------------------------------------------------------------------------
  it("PortalChannelSerializer `provider_hint`-ро ҳеҷ гоҳ намебарорад", () => {
    const fields = serializerFields(serializersPortalPy, "PortalChannelSerializer");
    expect(fields.sort()).toEqual(["code", "is_available", "is_demo", "name_key"]);
    // Номи ТЕХНИКИИ backend-и почта/шлюзи SMS ба харидор дахл надорад — вай
    // танҳо сохти дохилии насбро ошкор мекард.
    expect(fields).not.toContain("provider_hint");
  });

  it("`NotificationChannel`-и мизоҷ ҳамаи майдонҳои порталро мепӯшонад", () => {
    // Мизоҷ ЯК тип дорад (`NotificationChannel`-и Phase 14) ва ҳарду сарҳад —
    // кормандӣ ва портал — ҳамон реестри Python-ро медиҳанд. Портал майдони
    // КАМТАР мефиристад ва `readChannelRegistry` `provider_hint`-ро ба `""`
    // мегузорад; типи дуюм танҳо ду шакли мустақил месохт.
    const client = interfaceKeys(channelTs, "NotificationChannel");
    for (const field of serializerFields(serializersPortalPy, "PortalChannelSerializer")) {
      expect(client).toContain(field);
    }
  });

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

  // --- 9.6: пешрафт ---------------------------------------------------------
  const progressCases: readonly [string, string][] = [
    ["CustomerProgressPublicationListItem", "PortalProgressSerializer"],
    ["ProgressMilestone", "PortalProgressMilestoneSerializer"],
    ["ProgressMedia", "PortalProgressPhotoSerializer"],
  ];
  for (const [tsName, pyName] of progressCases) {
    it(`${tsName} = ${pyName}`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersPortalProgressPy, pyName).sort()
      );
    });
  }

  it("`Detail`-и пешрафт ҲАМОН сатри рӯйхат аст (як serializer дар backend)", () => {
    // `PortalProgressViewSet.list` ва `.retrieve` ҳарду ҲАМОН
    // `PortalProgressSerializer`-ро истифода мебаранд. Ду interface-и ҷудо
    // рӯзе аз ҳам ҷудо мешуданд, бинобар ин `Detail` alias аст — ва маҳз
    // ҳамин сатр санҷида мешавад (`interfaceKeys` alias-и оддиро намехонад).
    expect(progressTs).toContain(
      "export type CustomerProgressPublicationDetail = CustomerProgressPublicationListItem;"
    );
    expect(viewsPortalProgressPy).toContain("serializer_class = PortalProgressSerializer");
    expect(viewsPortalProgressPy).toContain("PortalProgressSerializer(self._row(self.get_object()))");
  });

  it("сарҳади пешрафт ҳеҷ майдони ДОХИЛИИ сохтмонро надорад", () => {
    // Рӯйхат аз `serializers_portal_progress.py` («ЧИ ҲЕҶ ГОҲ НАМЕБАРОЯД»).
    // Набудани ТИП роҳи тасодуфан render карданро мебандад (§81).
    const keys = interfaceKeys(typesTs, "CustomerProgressPublicationListItem");
    for (const forbidden of [
      "variance",
      "at_risk",
      "is_stale",
      "schedule_delay_days",
      "forecast_completion",
      "own_percent",
      "contractor",
      "contractor_name",
      "cost",
      "wbs",
      "wbs_node",
      "source_snapshot_id",
      "defects",
    ]) {
      expect(keys, forbidden).not.toContain(forbidden);
    }
    // …ва худи allowlist-и backend низ ҳамин рӯйхатро эълон мекунад.
    expect(serializersPortalProgressPy).toContain("SNAPSHOT_ALLOWED_KEYS");
    // Санаи ДАҚИҚи анҷом нест — танҳо моҳ.
    expect(keys).toContain("forecast_month");
    expect(keys).not.toContain("forecast_date");
  });

  it("марра БЕ санаи НАҚШАВӢ меояд", () => {
    // `planned_date` дар `MILESTONE_KEYS`-и backend қасдан нест: он
    // ӯҳдадории дохилист, на ваъда ба харидор.
    expect(serializersPortalProgressPy).toContain(
      'MILESTONE_KEYS: tuple[str, ...] = ("name", "actual_date")'
    );
    expect(interfaceKeys(typesTs, "ProgressMilestone")).not.toContain("planned_date");
  });

  // --- 9.7: дархостҳо ва огоҳиномаҳо ---------------------------------------
  const requestCases: readonly [string, string][] = [
    ["CustomerRequestListItem", "PortalRequestListSerializer"],
    ["CustomerRequestDetail", "PortalRequestDetailSerializer"],
    ["CustomerRequestMessage", "PortalRequestMessageSerializer"],
    ["RequestAttachment", "PortalRequestAttachmentSerializer"],
    ["CreateRequestBody", "PortalRequestCreateSerializer"],
    ["CreateMessageBody", "PortalRequestMessageCreateSerializer"],
    ["PortalNotification", "PortalNotificationSerializer"],
    ["UnreadCount", "PortalNotificationCountSerializer"],
    ["NotificationReadAllResult", "PortalNotificationReadAllSerializer"],
  ];
  for (const [tsName, pyName] of requestCases) {
    it(`${tsName} = ${pyName}`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersPortalRequestPy, pyName).sort()
      );
    });
  }

  it("бадани `cancel` = serializer БЕ `expected_version`", () => {
    expect(interfaceKeys(typesTs, "CustomerRequestCancelBody").sort()).toEqual(
      serializerFields(serializersPortalRequestPy, "PortalRequestCancelSerializer")
        .filter((name) => name !== "expected_version")
        .sort()
    );
  });

  it("огоҳинома калиди `payload` дорад, на `data` (номи захирашудаи DRF)", () => {
    const keys = interfaceKeys(typesTs, "PortalNotification");
    expect(keys).toContain("payload");
    expect(keys).not.toContain("data");
    // Ҳамон қарор дар худи backend.
    expect(serializersPortalRequestPy).toContain("payload = serializers.DictField()");
    // `body` низ нест: он метавонист матни дохилиро дошта бошад.
    expect(keys).not.toContain("body");
  });

  it("сарҳади дархост ташкили ДОХИЛИИ корро ошкор намекунад", () => {
    for (const tsName of ["CustomerRequestListItem", "CustomerRequestDetail"]) {
      const keys = interfaceKeys(typesTs, tsName);
      for (const forbidden of [
        "assigned_to",
        "crm_activity_id",
        "unread_for_staff",
        "created_by",
        "updated_by",
        "status_history",
        "closed_at",
      ]) {
        expect(keys, `${tsName}.${forbidden}`).not.toContain(forbidden);
      }
    }
    // Паём номи муаллифро надорад — танҳо `author_kind`.
    const message = interfaceKeys(typesTs, "CustomerRequestMessage");
    expect(message).toContain("author_kind");
    for (const forbidden of ["author", "author_name", "read_by_staff_at"]) {
      expect(message, forbidden).not.toContain(forbidden);
    }
  });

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

  // --- 9.8: супоридан ва кафолат --------------------------------------------
  const handoverCases: readonly [string, string][] = [
    ["CustomerHandoverAppointment", "PortalHandoverAppointmentSerializer"],
    ["CustomerHandoverDefect", "PortalHandoverDefectSerializer"],
    ["CustomerHandoverChecklistItem", "PortalHandoverChecklistItemSerializer"],
    ["CustomerHandoverDocument", "PortalHandoverDocumentSerializer"],
    ["CustomerHandoverListItem", "PortalHandoverListSerializer"],
    ["CustomerHandoverDetail", "PortalHandoverDetailSerializer"],
    ["CustomerWarrantyPeriod", "PortalWarrantyPeriodSerializer"],
    ["CustomerWarrantyRequest", "PortalWarrantyRequestSerializer"],
    ["CreateWarrantyRequestBody", "PortalWarrantyRequestCreateSerializer"],
    ["WarrantyEvidenceBody", "PortalWarrantyEvidenceCreateSerializer"],
  ];
  for (const [tsName, pyName] of handoverCases) {
    it(`${tsName} = ${pyName}`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersPortalHandoverPy, pyName).sort()
      );
    });
  }

  it("бадани `accept` = serializer БЕ `expected_version`", () => {
    expect(interfaceKeys(typesTs, "CustomerHandoverAcceptBody").sort()).toEqual(
      serializerFields(serializersPortalHandoverPy, "PortalHandoverAcceptSerializer")
        .filter((name) => name !== "expected_version")
        .sort()
    );
  });

  it("`Detail`-и кафолат ҲАМОН сатри рӯйхат аст (як serializer дар backend)", () => {
    // `list` ва `retrieve` ҳарду `services_warranty.request_summary`-ро
    // истифода мебаранд, бинобар ин `Detail` alias аст — ва маҳз ҳамин сатр
    // санҷида мешавад (`interfaceKeys` alias-и оддиро намехонад).
    expect(warrantyTs).toContain(
      "export type CustomerWarrantyRequestDetail = CustomerWarrantyRequest;"
    );
    expect(viewsPortalHandoverPy).toContain("services_warranty.request_summary(row)");
  });

  it("сарҳади супоридан ташкили ДОХИЛИИ корро ошкор намекунад", () => {
    // Рӯйхат аз `serializers_portal_handover.py` («ЧИ ҲЕҶ ГОҲ НАМЕБАРОЯД»).
    // Набудани ТИП роҳи тасодуфан render карданро мебандад (§81).
    for (const tsName of [
      "CustomerHandoverListItem",
      "CustomerHandoverDetail",
      "CustomerHandoverDefect",
      "CustomerHandoverChecklistItem",
      "CustomerHandoverDocument",
      "CustomerHandoverAppointment",
    ]) {
      const keys = interfaceKeys(typesTs, tsName);
      for (const forbidden of [
        "note",
        "blockers_snapshot",
        "construction_defect",
        "checklist_item",
        "checked_by",
        "checked_at",
        "requires_reading",
        "visibility",
        "staff",
        "file",
        "status_cache",
        "cancel_reason",
      ]) {
        expect(keys, `${tsName}.${forbidden}`).not.toContain(forbidden);
      }
    }
    // Нуқс калиди `status` дорад, на `status_cache`: муштарӣ набояд донад,
    // ки ин кэши сатри домени дигар аст.
    expect(interfaceKeys(typesTs, "CustomerHandoverDefect")).toContain("status");
    expect(serializersPortalHandoverPy).toContain('"status": item.status_cache');
  });

  it("сарҳади кафолат сатри дохилӣ ва қарори имтиёзиро ошкор намекунад", () => {
    const keys = interfaceKeys(typesTs, "CustomerWarrantyRequest");
    for (const forbidden of [
      "construction_defect",
      "warranty_period",
      "accepted_after_expiry",
      "preferred_contact",
      "customer",
      "customer_number",
    ]) {
      expect(keys, forbidden).not.toContain(forbidden);
    }
    // …вале `reject_reason` МЕРАВАД: маҳз он мегӯяд, чаро рад шуд.
    expect(keys).toContain("reject_reason");

    // `allow_expired` қарори ОШКОРИ ширкат аст ва ТАНҲО дар сарҳади корманд
    // вуҷуд дорад — портал онро сахт `False` мегузорад.
    expect(interfaceKeys(typesTs, "CreateWarrantyRequestBody")).not.toContain("allow_expired");
    expect(viewsPortalHandoverPy).toContain("allow_expired=False");
    expect(interfaceKeys(typesTs, "StaffWarrantyRequestCreateBody")).toContain("allow_expired");
  });

  // --- 9.9: сарлавҳаи кабинет ------------------------------------------------
  const dashboardCases: readonly [string, string][] = [
    ["CustomerDashboard", "PortalDashboardSerializer"],
    ["CustomerDashboardProperty", "PortalDashboardPropertySerializer"],
    ["CustomerDashboardPropertyRow", "PortalDashboardPropertyRowSerializer"],
    ["CustomerDashboardFinance", "PortalDashboardFinanceSerializer"],
    ["CustomerDashboardProgress", "PortalDashboardProgressSerializer"],
    ["CustomerDashboardProgressUpdate", "PortalDashboardProgressUpdateSerializer"],
    ["CustomerDashboardDocuments", "PortalDashboardDocumentsSerializer"],
    ["CustomerDashboardDocumentRow", "PortalDashboardDocumentRowSerializer"],
    ["CustomerDashboardRequests", "PortalDashboardRequestsSerializer"],
    ["CustomerDashboardHandover", "PortalDashboardHandoverSerializer"],
    ["CustomerDashboardNotifications", "PortalDashboardNotificationsSerializer"],
  ];
  for (const [tsName, pyName] of dashboardCases) {
    it(`${tsName} = ${pyName}`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersPortalHandoverPy, pyName).sort()
      );
    });
  }

  it("ҳафт блоки §74 — на камтар ва на зиёдтар", () => {
    expect(interfaceKeys(typesTs, "CustomerDashboard")).toEqual([
      "property",
      "finance",
      "progress",
      "documents",
      "requests",
      "handover",
      "notifications",
    ]);
  });

  it("ҳеҷ калиди МАНЪШУДАИ §75 дар типҳои сарлавҳа нест", () => {
    // Рӯйхат аз `FORBIDDEN_DASHBOARD_KEYS`-и backend. Он ҷо тести Python
    // ҷавоби ВОҚЕиро мегардонад; ин ҷо ҳамон қоида дар сатҳи ТИП аст, то
    // ҳеҷ саҳифа чунин калидро умуман навишта натавонад (§81).
    expect(servicesDashboardPy).toContain("FORBIDDEN_DASHBOARD_KEYS");
    const names = dashboardCases.map(([tsName]) => tsName);
    for (const tsName of names) {
      const keys = interfaceKeys(typesTs, tsName);
      for (const forbidden of [
        "margin",
        "budget",
        "cost",
        "supplier",
        "contractor",
        "worker",
        "internal_note",
        "lead_score",
      ]) {
        expect(keys, `${tsName}.${forbidden}`).not.toContain(forbidden);
      }
    }
  });

  it("сарлавҳа ҳеҷ рақамро дар браузер намешуморад (§42)", () => {
    // Ҳар рақами экран майдони ХУДРО дар ҷавоб дорад. Агар яке аз онҳо
    // намебуд, саҳифа маҷбур мешуд аз рӯи рӯйхат ҳисоб кунад — ва рӯйхат
    // саҳифабандӣ шудааст, яъне рақам нодуруст мешуд.
    expect(interfaceKeys(typesTs, "CustomerDashboardProperty")).toContain("count");
    expect(interfaceKeys(typesTs, "CustomerDashboardRequests")).toContain("open_count");
    expect(interfaceKeys(typesTs, "CustomerDashboardRequests")).toContain("unread_count");
    expect(interfaceKeys(typesTs, "CustomerDashboardDocuments")).toContain(
      "requires_action_count"
    );
    expect(interfaceKeys(typesTs, "CustomerDashboardNotifications")).toContain("unread_count");
    expect(interfaceKeys(typesTs, "CustomerDashboardHandover")).toContain("blockers_count");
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

  // --- 9.6: нашри пешрафт (`ModelSerializer`-ҳо) ----------------------------
  const staffProgressReadCases: readonly [string, string][] = [
    ["StaffProgressPublication", "ProgressPublicationSerializer"],
    ["StaffProgressTranslation", "ProgressTranslationSerializer"],
    ["StaffProgressMedia", "ProgressMediaSerializer"],
    ["StaffProgressPublicationUpdateBody", "ProgressPublicationUpdateSerializer"],
  ];
  for (const [tsName, pyName] of staffProgressReadCases) {
    it(`${tsName} = ${pyName}.Meta.fields`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        modelSerializerFields(serializersStaffProgressPy, pyName).sort()
      );
    });
  }

  const staffProgressWriteCases: readonly [string, string][] = [
    ["StaffProgressPublicationCreateBody", "ProgressPublicationCreateSerializer"],
    ["StaffProgressTranslationBody", "ProgressTranslationWriteSerializer"],
    ["StaffProgressMediaCreateBody", "ProgressMediaCreateSerializer"],
    ["StaffProgressUnpublishBody", "ProgressUnpublishSerializer"],
    ["StaffProgressBlockers", "ProgressBlockersSerializer"],
  ];
  for (const [tsName, pyName] of staffProgressWriteCases) {
    it(`${tsName} = ${pyName} БЕ expected_version`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersStaffProgressPy, pyName)
          .filter((name) => name !== "expected_version")
          .sort()
      );
    });
  }

  it("`publish` бадани худ надорад (танҳо версия)", () => {
    expect(serializerFields(serializersStaffProgressPy, "ProgressPublishSerializer")).toEqual([
      "expected_version",
    ]);
  });

  it("ҳолати нашр дар бадани навиштан НЕСТ — он аз `publish/` меояд", () => {
    // Агар `publication_status` навишташаванда мебуд, як `PATCH`-и оддӣ
    // метавонист нашрро бе ягон blocker кушояд.
    for (const tsName of [
      "StaffProgressPublicationCreateBody",
      "StaffProgressPublicationUpdateBody",
    ]) {
      const keys = interfaceKeys(typesTs, tsName);
      for (const forbidden of [
        "publication_status",
        "published_at",
        "published_by",
        "published_snapshot",
      ]) {
        expect(keys, `${tsName}.${forbidden}`).not.toContain(forbidden);
      }
    }
  });

  // --- 9.7: дархостҳо -------------------------------------------------------
  const staffRequestReadCases: readonly [string, string][] = [
    ["StaffCustomerRequest", "CustomerRequestSerializer"],
    ["StaffRequestMessage", "CustomerRequestMessageSerializer"],
    ["StaffRequestAttachment", "CustomerRequestAttachmentSerializer"],
    ["StaffRequestStatusHistory", "CustomerRequestStatusHistorySerializer"],
    ["StaffRequestUpdateBody", "CustomerRequestUpdateSerializer"],
  ];
  for (const [tsName, pyName] of staffRequestReadCases) {
    it(`${tsName} = ${pyName}.Meta.fields`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        modelSerializerFields(serializersStaffRequestPy, pyName).sort()
      );
    });
  }

  const staffRequestWriteCases: readonly [string, string][] = [
    ["StaffRequestCreateBody", "CustomerRequestCreateSerializer"],
    ["StaffRequestMessageCreateBody", "CustomerRequestMessageCreateSerializer"],
    ["StaffRequestTransitionBody", "CustomerRequestTransitionSerializer"],
    ["StaffRequestAssignBody", "CustomerRequestAssignSerializer"],
  ];
  for (const [tsName, pyName] of staffRequestWriteCases) {
    it(`${tsName} = ${pyName} БЕ expected_version`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersStaffRequestPy, pyName)
          .filter((name) => name !== "expected_version")
          .sort()
      );
    });
  }

  // --- 9.8: супоридан ва кафолат (`ModelSerializer`-ҳо) ---------------------
  const staffHandoverReadCases: readonly [string, string][] = [
    ["StaffPropertyHandover", "PropertyHandoverSerializer"],
    ["StaffHandoverAppointment", "HandoverAppointmentSerializer"],
    ["StaffHandoverChecklist", "HandoverChecklistSerializer"],
    ["StaffHandoverChecklistItem", "HandoverChecklistItemSerializer"],
    ["StaffHandoverDefect", "HandoverDefectSerializer"],
    ["StaffHandoverDocument", "HandoverDocumentSerializer"],
    ["StaffHandoverAcceptance", "HandoverAcceptanceSerializer"],
    ["StaffHandoverPolicy", "PortalHandoverPolicySerializer"],
    ["StaffHandoverUpdateBody", "PropertyHandoverUpdateSerializer"],
    ["StaffWarrantyPeriod", "WarrantyPeriodSerializer"],
    ["StaffWarrantyRequest", "WarrantyRequestSerializer"],
    ["StaffWarrantyStatusHistory", "WarrantyStatusHistorySerializer"],
  ];
  for (const [tsName, pyName] of staffHandoverReadCases) {
    it(`${tsName} = ${pyName}.Meta.fields`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        modelSerializerFields(serializersStaffHandoverPy, pyName).sort()
      );
    });
  }

  const staffHandoverWriteCases: readonly [string, string][] = [
    ["StaffHandoverCreateBody", "PropertyHandoverCreateSerializer"],
    ["StaffHandoverTransitionBody", "HandoverTransitionSerializer"],
    ["StaffHandoverScheduleBody", "HandoverScheduleSerializer"],
    ["StaffHandoverAcceptBody", "HandoverAcceptStaffSerializer"],
    ["StaffHandoverChecklistCreateBody", "HandoverChecklistCreateSerializer"],
    ["StaffHandoverChecklistItemUpdateBody", "HandoverChecklistItemUpdateSerializer"],
    ["StaffHandoverDefectCreateBody", "HandoverDefectCreateSerializer"],
    ["StaffHandoverDocumentCreateBody", "HandoverDocumentCreateSerializer"],
    ["StaffHandoverBlocker", "HandoverReadinessBlockerSerializer"],
    ["StaffHandoverReadiness", "HandoverReadinessSerializer"],
    ["StaffWarrantyPeriodCreateBody", "WarrantyPeriodCreateSerializer"],
    ["StaffWarrantyRequestCreateBody", "WarrantyRequestCreateSerializer"],
    ["StaffWarrantyTransitionBody", "WarrantyTransitionSerializer"],
    ["StaffCustomerTimelineRow", "CustomerTimelineRowSerializer"],
  ];
  for (const [tsName, pyName] of staffHandoverWriteCases) {
    it(`${tsName} = ${pyName} БЕ expected_version`, () => {
      expect(interfaceKeys(typesTs, tsName).sort()).toEqual(
        serializerFields(serializersStaffHandoverPy, pyName)
          .filter((name) => name !== "expected_version")
          .sort()
      );
    });
  }

  it("ҳолати супоридан дар бадани навиштан НЕСТ — он аз `transition/` меояд", () => {
    // Агар `status` навишташаванда мебуд, як `PATCH`-и оддӣ метавонист
    // матритсаи гузариш ва дарвозаи омодагии §63-ро давр занад.
    for (const tsName of ["StaffHandoverCreateBody", "StaffHandoverUpdateBody"]) {
      const keys = interfaceKeys(typesTs, tsName);
      for (const forbidden of [
        "status",
        "handover_number",
        "accepted_at",
        "completed_at",
        "blockers_snapshot",
      ]) {
        expect(keys, `${tsName}.${forbidden}`).not.toContain(forbidden);
      }
    }
  });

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
  // Марзи ПОЁН ошкоро аст: блоки Phase 10 (Маркази назорати роҳбарият) дар
  // `errors.py` маҳз пас аз блоки Phase 9 меистад, бинобар ин марз ба анкери
  // ХУДИ он гузошта шудааст — вагарна кодҳои домени бегона ба натиҷа
  // медароянд (маҳз ҳамин ҳолат бо Phase 8 рух дод ва бо Phase 10 такрор
  // мешуд, зеро анкери пештараи `# Default HTTP status per code` ПАС аз
  // блоки нав меистад).
  const python = pythonEnumValues(
    errorsPy,
    "# --- Phase 9: customer portal",
    "# --- Phase 10: executive control center"
  );

  it("рӯйхати TypeScript айнан ба блоки Python баробар аст", () => {
    expect([...CUSTOMER_PORTAL_DOMAIN_ERROR_CODES]).toEqual(python);
  });

  it("32 коди ягона", () => {
    expect(python).toHaveLength(32);
    expect(new Set(python).size).toBe(32);
  });
});
