// Ёварони тестҳои мизи кории МУШТАРИЁН (Phase 9).
//
// Ҳамон қарордоди Phase 5–8: дарзи иваз танҳо ШАБАКА (`CustomerPortalHttp`)
// аст — худи `createCustomerPortalApi` коди МАҲСУЛОТ аст, бинобар ин ҳар
// даъвати саҳифа роҳ ва номи параметрҳои воқеиро сабт мекунад. Роҳи бе
// коркард хатои ОШКОРО мепартояд — камбудии «тест сабз, саҳифа ба роҳи
// дигар меравад» баста мешавад.

import { ApiClientError } from "@buildhub/api-client";
import { createCustomerPortalApi } from "../../../../../../../packages/api-client/src/customerPortal";
import type { CustomerPortalHttp } from "../../../../../../../packages/api-client/src/customerPortal";
import type {
  ApiError,
  Paginated,
  StaffCustomerContract,
  StaffCustomerDocument,
  StaffCustomerListItem,
  StaffCustomerPayment,
  StaffCustomerPropertyLink,
  StaffCustomerRequest,
  StaffCustomerTimelineRow,
  StaffHandoverPolicy,
  StaffHandoverReadiness,
  StaffHandoverTemplate,
  StaffHandoverTemplateItem,
  StaffInstallmentPlan,
  StaffInstallmentScheduleItem,
  StaffPaymentProof,
  StaffProgressPublication,
  StaffPropertyHandover,
  StaffWarrantyPeriod,
  StaffWarrantyRequest,
} from "@buildhub/types";

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

export interface TestCustomerPortalHttp {
  http: CustomerPortalHttp;
  requests: RecordedRequest[];
  last: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

export function createTestPortalHttp(
  handlers: Record<string, RouteHandler>
): TestCustomerPortalHttp {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: CustomerPortalHttp = {
    getList: async (path, params) =>
      dispatch({ method: "getList", path, params: params as Record<string, unknown> }) as never,
    get: async (path, params) =>
      dispatch({ method: "get", path, params: params as Record<string, unknown> }) as never,
    post: async (path, body) => dispatch({ method: "post", path, body }) as never,
    patch: async (path, body) => dispatch({ method: "patch", path, body }) as never,
    del: async (path, body) => {
      dispatch({ method: "del", path, body });
    },
    withVersion: (body, expectedVersion) => ({ ...body, expected_version: expectedVersion }),
  };

  return {
    http,
    requests,
    last: (path) => [...requests].reverse().find((request) => request.path === path),
  };
}

/** `client`-и санҷишӣ бо домени портал (ҳарду сарҳад дар як seam). */
export function makePortalClient(handlers: Record<string, RouteHandler>): {
  client: { customerPortal: ReturnType<typeof createCustomerPortalApi> };
  http: TestCustomerPortalHttp;
} {
  const http = createTestPortalHttp(handlers);
  return { client: { customerPortal: createCustomerPortalApi(http.http) }, http };
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

/** Хатои сервер бо ҳамон шаклест, ки `ApiClient` месозад. */
export function apiError(
  status: number,
  code: string,
  options: { message?: string; requestId?: string; details?: ApiError["details"] } = {}
): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: options.message ?? code,
    details: options.details ?? null,
    request_id: options.requestId ?? "req-test-1",
  });
}

// =============================================================================
// Роҳҳо — АЙНАН ҳамон сатрҳое, ки api-client месозад
// =============================================================================

export const ROUTES = {
  customers: "/customers/",
  customer: (id: string) => `/customers/${id}/`,
  invite: (id: string) => `/customers/${id}/invite/`,
  status: (id: string) => `/customers/${id}/status/`,
  properties: (id: string) => `/customers/${id}/properties/`,
  linkProperty: (id: string) => `/customers/${id}/properties/link/`,
  propertyStatus: (id: string, linkId: string) =>
    `/customers/${id}/properties/${linkId}/status/`,
  contracts: "/customers/contracts/",
  contractTransition: (id: string) => `/customers/contracts/${id}/transition/`,
  contractVersion: (id: string) => `/customers/contracts/${id}/version/`,
  documents: "/customers/documents/",
  documentVisibility: (id: string) => `/customers/documents/${id}/visibility/`,
  plans: "/customers/installment-plans/",
  planItems: (id: string) => `/customers/installment-plans/${id}/items/`,
  planGenerate: (id: string) => `/customers/installment-plans/${id}/generate-schedule/`,
  planActivate: (id: string) => `/customers/installment-plans/${id}/activate/`,
  planRestructure: (id: string) => `/customers/installment-plans/${id}/restructure/`,
  payments: "/customers/payments/",
  paymentConfirm: (id: string) => `/customers/payments/${id}/confirm/`,
  paymentReject: (id: string) => `/customers/payments/${id}/reject/`,
  paymentReverse: (id: string) => `/customers/payments/${id}/reverse/`,
  paymentAllocate: (id: string) => `/customers/payments/${id}/allocate/`,
  proofs: "/customers/payment-proofs/",
  proofReview: (id: string) => `/customers/payment-proofs/${id}/review/`,
  requests: "/customers/requests/",
  requestMessages: (id: string) => `/customers/requests/${id}/messages/`,
  requestAssign: (id: string) => `/customers/requests/${id}/assign/`,
  requestTransition: (id: string) => `/customers/requests/${id}/transition/`,
  handovers: "/customers/handovers/",
  handoverReadiness: (id: string) => `/customers/handovers/${id}/readiness/`,
  handoverAppointments: (id: string) => `/customers/handovers/${id}/appointments/`,
  handoverChecklist: (id: string) => `/customers/handovers/${id}/checklist/`,
  handoverAcceptance: (id: string) => `/customers/handovers/${id}/acceptance/`,
  handoverAccept: (id: string) => `/customers/handovers/${id}/accept/`,
  // Сиёсат ва ШАБЛОН — ҳарду танзими сатҳи ШИРКАТ (`/settings/handover`).
  handoverPolicy: "/customers/handover-policy/",
  handoverPolicyRow: (id: string) => `/customers/handover-policy/${id}/`,
  handoverTemplates: "/customers/handover-templates/",
  handoverTemplate: (id: string) => `/customers/handover-templates/${id}/`,
  handoverTemplateArchive: (id: string) => `/customers/handover-templates/${id}/archive/`,
  handoverTemplateRestore: (id: string) => `/customers/handover-templates/${id}/restore/`,
  handoverTemplateReorder: (id: string) => `/customers/handover-templates/${id}/reorder-items/`,
  handoverTemplateItems: "/customers/handover-template-items/",
  handoverTemplateItem: (id: string) => `/customers/handover-template-items/${id}/`,
  warrantyPeriods: "/customers/warranty-periods/",
  warrantyRequests: "/customers/warranty-requests/",
  timeline: (id: string) => `/customers/${id}/timeline/`,
  publications: "/customers/progress-publications/",
  publicationBlockers: (id: string) => `/customers/progress-publications/${id}/blockers/`,
  publicationPublish: (id: string) => `/customers/progress-publications/${id}/publish/`,
} as const;

// =============================================================================
// Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо (типҳои `@buildhub/types`)
// =============================================================================

const AUDIT = {
  archived_at: null,
  created_at: "2026-08-01T10:00:00Z",
  updated_at: "2026-08-02T10:00:00Z",
  row_version: 3,
} as const;

const ACTORS = { created_by: null, updated_by: null } as const;

/**
 * Муштарӣ — БЕ `view_sensitive`: телефон ва почта маскшуда.
 * Шакли маск ҳамон шаклест, ки `mask_phone`/`mask_email` месозанд.
 */
export function makeCustomer(
  overrides: Partial<StaffCustomerListItem> = {}
): StaffCustomerListItem {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "cus-1",
    customer_number: "CUS-000001",
    contact: "contact-1",
    user: null,
    membership: null,
    display_name: "Фирӯза Раҳимова",
    primary_phone: "+992•••••6161",
    email: "f•••@example.com",
    portal_status: "active",
    preferred_language: "tg",
    phone_verified: true,
    email_verified: false,
    last_login_at: "2026-08-05T08:30:00Z",
    notes: "",
    properties_count: 2,
    ...overrides,
  };
}

/** Ҳамон муштарӣ бо PII-и КУШОДА (бо `customers.view_sensitive`). */
export function makeCustomerSensitive(
  overrides: Partial<StaffCustomerListItem> = {}
): StaffCustomerListItem {
  return makeCustomer({
    primary_phone: "+992446006161",
    email: "firuza@example.com",
    ...overrides,
  });
}

export function makePropertyLink(
  overrides: Partial<StaffCustomerPropertyLink> = {}
): StaffCustomerPropertyLink {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "lnk-1",
    customer: "cus-1",
    unit: "unit-1",
    unit_number: "101",
    project: "prj-1",
    project_name: "Tower A",
    reservation: null,
    opportunity: null,
    role: "buyer",
    status: "contracted",
    share_percent: null,
    started_at: null,
    ended_at: null,
    cancel_reason: "",
    ...overrides,
  };
}

export function makeContract(
  overrides: Partial<StaffCustomerContract> = {}
): StaffCustomerContract {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "ctr-1",
    customer: "cus-1",
    property: "lnk-1",
    unit_number: "101",
    project_name: "Tower A",
    contract_number: "CTR-000001",
    external_number: "",
    contract_type: "sale_contract",
    status: "signed",
    currency: "TJS",
    contract_value: "480000.00",
    signed_date: "2026-05-01",
    effective_date: "2026-05-02",
    version: 1,
    supersedes: null,
    internal_note: "",
    documents_count: 2,
    ...overrides,
  };
}

export function makeDocument(
  overrides: Partial<StaffCustomerDocument> = {}
): StaffCustomerDocument {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "doc-1",
    customer: "cus-1",
    contract: "ctr-1",
    property: null,
    file: "file-1",
    filename: "contract.pdf",
    content_type: "application/pdf",
    size: 10240,
    document_type: "contract",
    visibility: "internal",
    title: "Шартномаи фурӯш",
    issued_at: "2026-05-01",
    uploaded_by: null,
    ...overrides,
  };
}

export function makePlan(overrides: Partial<StaffInstallmentPlan> = {}): StaffInstallmentPlan {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "pln-1",
    customer: "cus-1",
    property: "lnk-1",
    unit_number: "101",
    contract: "ctr-1",
    plan_number: "PLN-000001",
    currency: "TJS",
    total_amount: "480000.00",
    down_payment: "80000.00",
    financed_amount: "400000.00",
    start_date: "2026-06-01",
    end_date: "2027-05-01",
    frequency: "monthly",
    status: "active",
    version: 1,
    supersedes: null,
    note: "",
    items_count: 12,
    ...overrides,
  };
}

export function makeScheduleItem(
  overrides: Partial<StaffInstallmentScheduleItem> = {}
): StaffInstallmentScheduleItem {
  return {
    ...AUDIT,
    id: "itm-1",
    plan: "pln-1",
    sequence: 1,
    due_date: "2026-06-01",
    amount: "33333.33",
    principal: null,
    fee: null,
    status: "due",
    paid_amount: "0.00",
    outstanding_amount: "33333.33",
    ...overrides,
  };
}

export function makePayment(
  overrides: Partial<StaffCustomerPayment> = {}
): StaffCustomerPayment {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "pay-1",
    customer: "cus-1",
    property: "lnk-1",
    contract: "ctr-1",
    plan: "pln-1",
    payment_number: "PAY-000001",
    payment_date: "2026-08-01",
    amount: "33333.33",
    currency: "TJS",
    method: "bank_transfer",
    reference: "****4321",
    status: "pending",
    reversed_by: null,
    reject_reason: "",
    notes: "",
    confirmed_by: null,
    confirmed_at: null,
    allocation_total: "0.00",
    ...overrides,
  };
}

export function makeProof(overrides: Partial<StaffPaymentProof> = {}): StaffPaymentProof {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "prf-1",
    customer: "cus-1",
    payment: null,
    property: "lnk-1",
    file: "file-2",
    filename: "receipt.jpg",
    amount_claimed: "33333.33",
    paid_at_claimed: "2026-08-01",
    status: "submitted",
    review_note: "",
    reviewed_by: null,
    reviewed_at: null,
    created_payment: null,
    ...overrides,
  };
}

export function makeRequest(
  overrides: Partial<StaffCustomerRequest> = {}
): StaffCustomerRequest {
  return {
    ...AUDIT,
    id: "req-1",
    customer: "cus-1",
    customer_number: "CUS-000001",
    property: "lnk-1",
    unit_number: "101",
    request_number: "REQ-000001",
    request_type: "general",
    subject: "Саволи шартнома",
    description: "Матни дархост",
    priority: "normal",
    status: "open",
    assigned_to: null,
    resolved_at: null,
    closed_at: null,
    last_message_at: "2026-08-03T09:00:00Z",
    unread_for_customer: 0,
    unread_for_staff: 1,
    crm_activity_id: null,
    messages_count: 1,
    ...overrides,
  };
}

export function makeHandover(
  overrides: Partial<StaffPropertyHandover> = {}
): StaffPropertyHandover {
  return {
    ...AUDIT,
    id: "hnd-1",
    customer: "cus-1",
    customer_number: "CUS-000001",
    property: "lnk-1",
    unit_number: "101",
    handover_number: "HND-000001",
    status: "preparing",
    readiness_checked_at: null,
    blockers_snapshot: [{ code: "open_defects", message: "нуқси кушода: 3" }],
    accepted_at: null,
    completed_at: null,
    cancel_reason: "",
    note: "",
    ...overrides,
  };
}

export function makeReadiness(
  overrides: Partial<StaffHandoverReadiness> = {}
): StaffHandoverReadiness {
  return {
    ready: false,
    blockers: [{ code: "open_defects", message: "нуқси кушода: 3" }],
    warnings: [],
    ...overrides,
  };
}

/**
 * Давраи кафолат. `is_active` ҚАСДАН НЕСТ — `WarrantyPeriodSerializer`-и
 * КОРМАНД онро намефиристад (он танҳо дар сарҳади харидор ҳисоб мешавад).
 */
export function makeWarrantyPeriod(
  overrides: Partial<StaffWarrantyPeriod> = {}
): StaffWarrantyPeriod {
  return {
    ...AUDIT,
    id: "wpr-1",
    property: "lnk-1",
    unit: null,
    project: null,
    warranty_type: "structure",
    starts_at: "2026-08-01",
    ends_at: "2031-08-01",
    terms: "Сохтор — 5 сол",
    ...overrides,
  };
}

export function makeWarrantyRequest(
  overrides: Partial<StaffWarrantyRequest> = {}
): StaffWarrantyRequest {
  return {
    ...AUDIT,
    id: "wrq-1",
    customer: "cus-1",
    customer_number: "CUS-000001",
    property: "lnk-1",
    unit_number: "101",
    request_number: "WRQ-000001",
    category: "plumbing",
    description: "Об аз шифт мечакад",
    location_note: "Ошхона",
    preferred_contact: "",
    status: "submitted",
    reject_reason: "",
    scheduled_at: null,
    resolved_at: null,
    construction_defect: null,
    warranty_period: "wpr-1",
    accepted_after_expiry: false,
    ...overrides,
  };
}

export function makeTimelineRow(
  overrides: Partial<StaffCustomerTimelineRow> = {}
): StaffCustomerTimelineRow {
  return {
    kind: "payment",
    at: "2026-08-01T12:00:00Z",
    title: "Пардохти қабулшуда",
    reference: "PAY-000001",
    status: "confirmed",
    entity_id: "pay-1",
    ...overrides,
  };
}

export function makePublication(
  overrides: Partial<StaffProgressPublication> = {}
): StaffProgressPublication {
  return {
    ...AUDIT,
    id: "pub-1",
    project: "prj-1",
    project_name: "Tower A",
    building: null,
    building_name: "",
    title: "Августи 2026",
    period_label: "2026-08",
    as_of_date: "2026-08-01",
    publication_status: "draft",
    published_at: null,
    published_by: null,
    published_snapshot: {},
    source_snapshot: null,
    show_percent: true,
    show_milestones: true,
    show_photos: true,
    show_forecast_month: false,
    translations: [],
    media: [],
    ...overrides,
  };
}

/** Сиёсати супоридани ШИРКАТ — singleton-и `/customers/handover-policy/`. */
export function makeHandoverPolicy(
  overrides: Partial<StaffHandoverPolicy> = {}
): StaffHandoverPolicy {
  return {
    ...AUDIT,
    id: "pol-1",
    payment_policy: "no_overdue",
    progress_threshold_percent: 100,
    require_contract_documents: true,
    block_on_open_defects: true,
    auto_start_warranty: true,
    warranty_months: 24,
    warranty_type: "structure",
    warranty_terms: "",
    ...overrides,
  };
}

/**
 * Банди ШАБЛОН — `HandoverChecklistTemplateItemSerializer.Meta.fields`.
 *
 * `result`/`reading_value` ҚАСДАН НЕСТАНД: онҳо ба сатри рӯйхати ВОҚЕӢ
 * тааллуқ доранд, на ба шаблон. Маҳз ҳамин ҷудоӣ snapshot-ро имконпазир
 * мекунад.
 */
export function makeHandoverTemplateItem(
  overrides: Partial<StaffHandoverTemplateItem> = {}
): StaffHandoverTemplateItem {
  return {
    ...AUDIT,
    id: "tpi-1",
    template: "tpl-1",
    key: "walls",
    title: "Ҳолати деворҳо",
    sort_order: 1,
    requires_reading: false,
    ...overrides,
  };
}

/** Шаблони рӯйхати санҷиш — `HandoverChecklistTemplateSerializer.Meta.fields`. */
export function makeHandoverTemplate(
  overrides: Partial<StaffHandoverTemplate> = {}
): StaffHandoverTemplate {
  const items = overrides.items ?? [makeHandoverTemplateItem()];
  return {
    ...AUDIT,
    id: "tpl-1",
    name: "Рӯйхати стандартӣ",
    code: "STD",
    description: "",
    project: null,
    project_name: "",
    is_default: true,
    is_active: true,
    ...overrides,
    items,
    items_count: overrides.items_count ?? items.length,
  };
}
