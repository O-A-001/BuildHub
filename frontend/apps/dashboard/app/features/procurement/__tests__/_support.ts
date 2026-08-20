// Ёварони тестҳои workspace-и таъминот.
//
// Ҳамон қарордоди Phase 5: дарзи иваз танҳо ШАБАКА (`ProcurementHttp`) аст —
// худи `createProcurementApi` коди МАҲСУЛОТ аст, бинобар ин ҳар даъвати саҳифа
// роҳ ва номи параметрҳои воқеиро сабт мекунад. Роҳи бе коркард хатои ОШКОРО
// мепартояд.
//
// Воридоти нисбӣ ба `packages/api-client/src/procurement` ҳамон сабаби
// `construction/docs/__tests__/_support.ts`-ро дорад: барел content-и домен
// content-ро аллакай содир мекунад, вале роҳи амиқ дар тест aliasing-и камтар
// талаб мекунад ва бо vitest.config мувофиқ аст.

import { createProcurementApi } from "../../../../../../packages/api-client/src/procurement";
import type { ProcurementHttp } from "../../../../../../packages/api-client/src/procurement";
import { createWarehouseApi } from "../../../../../../packages/api-client/src/warehouse";
// Фабрикаҳои феҳристи анбор ТАКРОР НАМЕШАВАНД — як сарчашма дар модули анбор.
import { makeMaterial, makeUnit, makeWarehouse } from "../../warehouse/__tests__/_support";
import type { Paginated } from "@buildhub/types";
import type {
  PurchaseOrder,
  PurchaseOrderAmendment,
  PurchaseOrderLine,
  PurchaseRequest,
  PurchaseRequestLine,
  Rfq,
  RfqComparison,
  RfqComparisonRow,
  RfqLine,
  RfqSupplier,
  Supplier,
  SupplierBankDetail,
  SupplierQuotation,
  SupplierQuotationLine,
} from "@buildhub/types/src/procurement";

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

export interface TestProcurementHttp {
  http: ProcurementHttp;
  requests: RecordedRequest[];
  last: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

export function createTestProcurementHttp(
  handlers: Record<string, RouteHandler>
): TestProcurementHttp {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: ProcurementHttp = {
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

/**
 * `client`-и санҷишӣ бо домени таъминот ВА феҳристи анбор.
 *
 * *** ЧАРО `warehouse` ҲАМ ***
 * Формаҳои таъминот (дархост, RFQ, фармоиш) picker-и мавод/воҳид/анбор доранд
 * ва онҳо `client.warehouse.*`-и муштаракро мехонанд — ниг.
 * `useProcurementMaterialOptions` дар `features/procurement/hooks.ts`. Ҳарду
 * домен ҲАМОН ҷадвали `handlers`-ро мебинанд, бинобар ин тест метавонад роҳи
 * `/warehouse/materials/`-ро ҳамон тавр коркард кунад.
 *
 * `WarehouseHttp` ва `ProcurementHttp` қарордоди АЙНАН якхела доранд, аз ин рӯ
 * як объекти http барои ҳарду кофист.
 */
export function makeProcurementClient(handlers: Record<string, RouteHandler>): {
  client: {
    procurement: ReturnType<typeof createProcurementApi>;
    warehouse: ReturnType<typeof createWarehouseApi>;
  };
  http: TestProcurementHttp;
} {
  // Феҳрист ПЕШФАРЗ коркард мешавад: ҳар саҳифаи таъминот метавонад picker
  // дошта бошад ва набояд ҳар тест рӯйхати роҳҳоро такрор кунад. Тести
  // мушаххас метавонад ҳамон роҳро бо `handlers` ИВАЗ кунад.
  const withCatalog: Record<string, RouteHandler> = {
    [CATALOG_ROUTES.materials]: () => paginated([makeMaterial()]),
    [CATALOG_ROUTES.units]: () => paginated([makeUnit()]),
    [CATALOG_ROUTES.warehouses]: () => paginated([makeWarehouse()]),
    [CATALOG_ROUTES.suppliers]: () => paginated([makeSupplier()]),
    ...handlers,
  };
  const http = createTestProcurementHttp(withCatalog);
  return {
    client: {
      procurement: createProcurementApi(http.http),
      warehouse: createWarehouseApi(http.http),
    },
    http,
  };
}

/** Роҳҳое, ки picker-ҳо ва ҳалли ном мезананд. */
export const CATALOG_ROUTES = {
  materials: "/warehouse/materials/",
  units: "/warehouse/units/",
  warehouses: "/warehouse/warehouses/",
  suppliers: "/procurement/suppliers/",
} as const;

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

// =============================================================================
// Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо (типҳои `@buildhub/types`)
// =============================================================================

const AUDIT = {
  archived_at: null,
  created_at: "2026-08-01T10:00:00Z",
  updated_at: "2026-08-02T10:00:00Z",
  row_version: 3,
} as const;

export function makeBankDetail(overrides: Partial<SupplierBankDetail> = {}): SupplierBankDetail {
  return {
    ...AUDIT,
    id: "bank-1",
    supplier: "sup-1",
    bank_name: "Амонатбонк",
    account_number: "**** 4321",
    bik: "",
    swift: "",
    comment: "",
    ...overrides,
  };
}

export function makeSupplier(overrides: Partial<Supplier> = {}): Supplier {
  return {
    ...AUDIT,
    id: "sup-1",
    supplier_code: "SUP-001",
    legal_name: "ҶДММ Сохтмонтаъмин",
    display_name: "Сохтмонтаъмин",
    tax_id: "123456789",
    registration_number: "",
    status: "approved",
    categories: [],
    payment_terms: "",
    currency: "TJS",
    lead_time_days: 7,
    minimum_order_amount: null,
    rating: "8.50",
    risk_status: "normal",
    notes: "",
    bank_details: [makeBankDetail()],
    created_by: null,
    updated_by: null,
    ...overrides,
  };
}

export function makeRequestLine(
  overrides: Partial<PurchaseRequestLine> = {}
): PurchaseRequestLine {
  return {
    ...AUDIT,
    id: "prl-1",
    request: "pr-1",
    material: "mat-1",
    quantity: "100.000",
    unit: "unit-1",
    estimated_price: "25.00",
    requirement: null,
    sourced_quantity: "0.000",
    note: "",
    ...overrides,
  };
}

export function makePurchaseRequest(overrides: Partial<PurchaseRequest> = {}): PurchaseRequest {
  return {
    ...AUDIT,
    id: "pr-1",
    number: "PR-0001",
    project: null,
    required_date: "2026-09-01",
    priority: "normal",
    status: "submitted",
    cancel_reason: "",
    total_estimated: "2500.00",
    lines: [makeRequestLine()],
    created_by: null,
    updated_by: null,
    ...overrides,
  };
}

export function makeRfqLine(overrides: Partial<RfqLine> = {}): RfqLine {
  return {
    ...AUDIT,
    id: "rfql-1",
    rfq: "rfq-1",
    material: "mat-1",
    quantity: "100.000",
    unit: "unit-1",
    source_request_line: null,
    awarded_quantity: "0.000",
    ...overrides,
  };
}

export function makeRfqSupplier(overrides: Partial<RfqSupplier> = {}): RfqSupplier {
  return {
    ...AUDIT,
    id: "rfqs-1",
    rfq: "rfq-1",
    supplier: "sup-1",
    invited_at: "2026-08-01T10:00:00Z",
    responded: false,
    ...overrides,
  };
}

export function makeRfq(overrides: Partial<Rfq> = {}): Rfq {
  return {
    ...AUDIT,
    id: "rfq-1",
    number: "RFQ-0001",
    status: "responses_received",
    issue_date: "2026-08-01",
    response_deadline: "2026-08-15",
    currency: "TJS",
    terms: "",
    lines: [makeRfqLine()],
    suppliers: [makeRfqSupplier()],
    created_by: null,
    updated_by: null,
    ...overrides,
  };
}

export function makeQuotationLine(
  overrides: Partial<SupplierQuotationLine> = {}
): SupplierQuotationLine {
  return {
    ...AUDIT,
    id: "sql-1",
    quotation: "quo-1",
    rfq_line: "rfql-1",
    unit_price: "24.00",
    discount_percent: "0.00",
    quantity: "100.000",
    line_total: "2400.00",
    awarded_quantity: "0.000",
    ...overrides,
  };
}

export function makeQuotation(overrides: Partial<SupplierQuotation> = {}): SupplierQuotation {
  return {
    ...AUDIT,
    id: "quo-1",
    rfq: "rfq-1",
    supplier: "sup-1",
    quotation_number: "Q-0001",
    quote_date: "2026-08-05",
    valid_until: null,
    currency: "TJS",
    tax_percent: "0.00",
    delivery_days: 5,
    payment_terms: "",
    status: "submitted",
    total: "2400.00",
    lines: [makeQuotationLine()],
    created_by: null,
    updated_by: null,
    ...overrides,
  };
}

export function makeComparisonRow(overrides: Partial<RfqComparisonRow> = {}): RfqComparisonRow {
  return {
    quotation_id: "quo-1",
    supplier_id: "sup-1",
    supplier_name: "Сохтмонтаъмин",
    status: "submitted",
    currency: "TJS",
    total: "2400.00",
    delivery_days: 5,
    payment_terms: "",
    supplier_rating: "8.50",
    scores: { price: "40.00", delivery: "18.00", rating: "17.00" },
    score: "75.00",
    lines: [
      {
        rfq_line: "rfql-1",
        quantity: "100.000",
        unit_price: "24.00",
        discount_percent: "0.00",
        line_total: "2400.00",
      },
    ],
    ...overrides,
  };
}

export function makeComparison(overrides: Partial<RfqComparison> = {}): RfqComparison {
  return {
    rfq_id: "rfq-1",
    rfq_number: "RFQ-0001",
    status: "responses_received",
    formula: "score = 0.5*price + 0.25*delivery + 0.25*rating",
    weights: { price: "0.50", delivery: "0.25", rating: "0.25" },
    auto_award: false,
    rows: [makeComparisonRow()],
    ...overrides,
  };
}

export function makeOrderLine(overrides: Partial<PurchaseOrderLine> = {}): PurchaseOrderLine {
  return {
    ...AUDIT,
    id: "pol-1",
    order: "po-1",
    // Фармоиши кӯҳна коди хароҷот надорад — `models_orders.py:151`
    // (`null=True`). Пешфарзи фикстура ҳамон ҳолати воқеиро мегирад.
    cost_code: null,
    material: "mat-1",
    quantity: "100.000",
    unit: "unit-1",
    unit_price: "24.00",
    discount_percent: "0.00",
    line_total: "2400.00",
    received_quantity: "0.000",
    source_quotation_line: null,
    ...overrides,
  };
}

export function makeAmendment(
  overrides: Partial<PurchaseOrderAmendment> = {}
): PurchaseOrderAmendment {
  return {
    ...AUDIT,
    id: "amend-1",
    order: "po-1",
    sequence: 1,
    reason: "Тағйири шартҳои пардохт",
    changes: {},
    approved_by: null,
    ...overrides,
  };
}

export function makePurchaseOrder(overrides: Partial<PurchaseOrder> = {}): PurchaseOrder {
  return {
    ...AUDIT,
    id: "po-1",
    number: "PO-0001",
    supplier: "sup-1",
    project: null,
    warehouse: "wh-1",
    currency: "TJS",
    tax_percent: "15.00",
    subtotal: "2400.00",
    discount_amount: "0.00",
    tax_amount: "360.00",
    total_amount: "2760.00",
    delivery_terms: "",
    payment_terms: "",
    status: "issued",
    source_rfq: "rfq-1",
    source_request: "pr-1",
    issued_at: "2026-08-03T09:00:00Z",
    cancel_reason: "",
    lines: [makeOrderLine()],
    amendments: [makeAmendment()],
    created_by: null,
    updated_by: null,
    ...overrides,
  };
}

export { makeMaterial, makeUnit, makeWarehouse };
