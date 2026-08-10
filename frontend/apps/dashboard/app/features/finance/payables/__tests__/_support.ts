// Ёварони тестҳои workspace-и ПАРДОХТШАВАНДАи молия (Phase 7.4/7.5).
//
// Ҳамон қарордоди Phase 5/6: дарзи иваз танҳо ШАБАКА (`FinanceHttp`) аст —
// худи `createFinanceApi` коди МАҲСУЛОТ аст, бинобар ин ҳар даъвати саҳифа
// роҳ ва номи параметрҳои воқеиро сабт мекунад. Роҳи бе коркард хатои ОШКОРО
// мепартояд, ва маҳз ҳамин камбудии «тест сабз, саҳифа ба роҳи дигар меравад»
// -ро мебандад.
//
// Воридоти нисбӣ ба `packages/api-client/src/finance` ҳамон сабаби
// `procurement/__tests__/_support.ts`-ро дорад.

import { createFinanceApi } from "../../../../../../../packages/api-client/src/finance";
import type { FinanceHttp } from "../../../../../../../packages/api-client/src/finance";
import { ApiClientError } from "@buildhub/api-client";
import type { ApiError, Paginated } from "@buildhub/types";
import type {
  Commitment,
  ContractMilestone,
  ContractRetention,
  ContractRevision,
  ContractSummary,
  InvoiceMatchLine,
  InvoiceMatchResult,
  InvoiceSummary,
  PaymentAllocation,
  PaymentRecord,
  PaymentSummary,
  ProjectContract,
  ProjectContractLine,
  VendorInvoice,
  VendorInvoiceLine,
} from "@buildhub/types/src/finance";

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

export interface TestFinanceHttp {
  http: FinanceHttp;
  requests: RecordedRequest[];
  last: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

export function createTestFinanceHttp(handlers: Record<string, RouteHandler>): TestFinanceHttp {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: FinanceHttp = {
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

/** `client`-и санҷишӣ бо домени молия. */
export function makeFinanceClient(handlers: Record<string, RouteHandler>): {
  client: { finance: ReturnType<typeof createFinanceApi> };
  http: TestFinanceHttp;
} {
  const http = createTestFinanceHttp(handlers);
  return { client: { finance: createFinanceApi(http.http) }, http };
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

/**
 * Хатои сервер бо ҳамон шаклест, ки `ApiClient` месозад.
 *
 * Тест бояд маҳз `ApiClientError`-ро партояд, на `Error`-и оддӣ: тамоми
 * коркарди хатои модул (409 `stale_version`, 403, 422) ба `status`/`code`-и
 * ҳамин класс такя мекунад.
 */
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
// Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо (типҳои `@buildhub/types`)
// =============================================================================

const AUDIT = {
  created_at: "2026-08-01T10:00:00Z",
  updated_at: "2026-08-02T10:00:00Z",
  row_version: 3,
} as const;

const AUDIT_HEADER = {
  ...AUDIT,
  archived_at: null,
  created_by: null,
  updated_by: null,
} as const;

// --- шартнома ----------------------------------------------------------------

export function makeContractLine(
  overrides: Partial<ProjectContractLine> = {}
): ProjectContractLine {
  return {
    ...AUDIT,
    id: "cl-1",
    contract: "con-1",
    cost_code: "cc-1",
    description: "Кори бетонӣ",
    quantity: "100.000",
    unit: "m3",
    unit_rate: "1200.0000",
    amount: "120000.00",
    wbs_node: null,
    ...overrides,
  };
}

export function makeContractRetention(
  overrides: Partial<ContractRetention> = {}
): ContractRetention {
  return {
    ...AUDIT,
    id: "ret-1",
    contract: "con-1",
    retention_amount: "6000.00",
    released_amount: "0.00",
    notes: "",
    ...overrides,
  };
}

export function makeContract(overrides: Partial<ProjectContract> = {}): ProjectContract {
  return {
    ...AUDIT_HEADER,
    id: "con-1",
    project: "prj-1",
    contract_type: "subcontractor",
    counterparty_supplier: "sup-1",
    counterparty_name: "",
    counterparty_label: "ҶДММ Бетонстрой",
    contract_number: "Д-2026/14",
    number: "CON-2026-000001",
    title: "Корҳои бетонӣ",
    currency: "TJS",
    start_date: "2026-03-01",
    end_date: "2026-12-31",
    original_value: "120000.00",
    current_value: "132000.00",
    retention_percent: "5.00",
    payment_terms: "30 рӯз",
    status: "active",
    file: null,
    source_supplier_contract: null,
    lines: [makeContractLine()],
    retention: makeContractRetention(),
    ...overrides,
  };
}

export function makeContractSummary(overrides: Partial<ContractSummary> = {}): ContractSummary {
  return {
    generated_at: "2026-08-09T08:00:00Z",
    lines_total: "120000.00",
    milestones_total: "132000.00",
    commitment_id: "com-1",
    commitment_open: "98000.00",
    ...overrides,
  };
}

export function makeContractRevision(overrides: Partial<ContractRevision> = {}): ContractRevision {
  return {
    ...AUDIT,
    id: "rev-1",
    contract: "con-1",
    sequence: 1,
    reason: "Илова кардани ошёнаи техникӣ",
    value_delta: "12000.00",
    snapshot: {},
    approved_by: null,
    applied: true,
    created_by: null,
    ...overrides,
  };
}

export function makeContractMilestone(
  overrides: Partial<ContractMilestone> = {}
): ContractMilestone {
  return {
    ...AUDIT,
    id: "ms-1",
    contract: "con-1",
    name: "Анҷоми таҳкурсӣ",
    due_date: "2026-06-30",
    amount: "40000.00",
    status: "achieved",
    ...overrides,
  };
}

export function makeCommitment(overrides: Partial<Commitment> = {}): Commitment {
  return {
    ...AUDIT,
    id: "com-1",
    project: "prj-1",
    cost_code: "cc-1",
    source_type: "contract",
    source_id: "con-1",
    original_amount: "120000.00",
    current_amount: "132000.00",
    released_amount: "34000.00",
    open_amount: "98000.00",
    committed_at: "2026-03-02T09:00:00Z",
    status: "partially_released",
    currency: "TJS",
    ...overrides,
  };
}

// --- ҳисобнома ---------------------------------------------------------------

export function makeInvoiceLine(overrides: Partial<VendorInvoiceLine> = {}): VendorInvoiceLine {
  return {
    ...AUDIT,
    id: "il-1",
    invoice: "inv-1",
    cost_code: "cc-1",
    description: "Семент М400",
    quantity: "120.000",
    unit_rate: "250.0000",
    amount: "30000.00",
    tax_percent: "15.00",
    po_line: "pol-1",
    contract_line: null,
    goods_receipt_line: "grl-1",
    wbs_node: null,
    ...overrides,
  };
}

export function makeInvoice(overrides: Partial<VendorInvoice> = {}): VendorInvoice {
  return {
    ...AUDIT_HEADER,
    id: "inv-1",
    project: "prj-1",
    supplier: "sup-1",
    counterparty_name: "",
    counterparty_label: "ҶДММ Сементторг",
    contract: "con-1",
    purchase_order: "po-1",
    number: "INV-2026-000001",
    invoice_number: "СФ-771",
    invoice_date: "2026-07-20",
    due_date: "2026-08-20",
    currency: "TJS",
    subtotal: "30000.00",
    tax_amount: "4500.00",
    discount_amount: "0.00",
    total_amount: "34500.00",
    paid_amount: "10000.00",
    outstanding_amount: "24500.00",
    status: "partially_paid",
    match_status: "matched",
    match_flags: [],
    notes: "",
    lines: [makeInvoiceLine()],
    attachments: [],
    ...overrides,
  };
}

export function makeInvoiceSummary(overrides: Partial<InvoiceSummary> = {}): InvoiceSummary {
  return {
    generated_at: "2026-08-09T08:00:00Z",
    lines_total: "30000.00",
    subtotal: "30000.00",
    tax_amount: "4500.00",
    discount_amount: "0.00",
    total_amount: "34500.00",
    paid_amount: "10000.00",
    outstanding_amount: "24500.00",
    match_status: "matched",
    match_flags: [],
    ...overrides,
  };
}

export function makeMatchLine(overrides: Partial<InvoiceMatchLine> = {}): InvoiceMatchLine {
  return {
    line_id: "il-1",
    po_line_id: "pol-1",
    ordered: "100.000",
    received: "90.000",
    invoiced: "120.000",
    po_price: "240.0000",
    invoice_price: "250.0000",
    flags: ["quantity_variance", "price_variance"],
    ...overrides,
  };
}

export function makeMatchResult(overrides: Partial<InvoiceMatchResult> = {}): InvoiceMatchResult {
  return {
    match_status: "variance",
    match_flags: ["quantity_variance", "price_variance"],
    tolerance_percent: "2.00",
    lines: [makeMatchLine()],
    checked_at: "2026-08-09T08:05:00Z",
    ...overrides,
  };
}

// --- пардохт -----------------------------------------------------------------

export function makePaymentAllocation(
  overrides: Partial<PaymentAllocation> = {}
): PaymentAllocation {
  return {
    ...AUDIT,
    id: "pa-1",
    payment: "pay-1",
    invoice: "inv-1",
    amount: "10000.00",
    ...overrides,
  };
}

export function makePayment(overrides: Partial<PaymentRecord> = {}): PaymentRecord {
  return {
    ...AUDIT_HEADER,
    id: "pay-1",
    project: "prj-1",
    supplier: "sup-1",
    counterparty_name: "",
    counterparty_label: "ҶДММ Сементторг",
    invoice: "inv-1",
    number: "PAY-2026-000001",
    // Бе `finance.view_sensitive` сервер маҳз ҳамин шаклро мефиристад.
    payment_reference: "****4321",
    payment_date: "2026-08-01",
    currency: "TJS",
    amount: "10000.00",
    method: "bank_transfer",
    status: "posted",
    reversed_by: null,
    notes: "",
    allocations: [makePaymentAllocation()],
    ...overrides,
  };
}

export function makePaymentSummary(overrides: Partial<PaymentSummary> = {}): PaymentSummary {
  return {
    generated_at: "2026-08-09T08:00:00Z",
    amount: "10000.00",
    allocated_amount: "10000.00",
    unallocated_amount: "0.00",
    invoice_count: 1,
    status: "posted",
    ...overrides,
  };
}
