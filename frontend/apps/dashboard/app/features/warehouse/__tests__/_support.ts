// Ёварони тестҳои workspace-и анбор.
//
// *** ЧАРО `createWarehouseApi`-и ВОҚЕӢ, НА STUB-и ДАСТӢ ***
// Ҳамон дарси Phase 4.5: stub-и шакли худсохт роҳи нодурустро пинҳон мекард.
// Ин ҷо танҳо ШАБАКА иваз мешавад (`WarehouseHttp`); худи api-client коди
// маҳсулот аст, бинобар ин ҳар даъвати саҳифа роҳ ва параметрҳои ВОҚЕИРО
// сабт мекунад.

import { createWarehouseApi, type WarehouseHttp } from "@buildhub/api-client";
import { createProcurementApi } from "../../../../../../packages/api-client/src/procurement";
import type { Supplier } from "@buildhub/types/src/procurement";
import type {
  GoodsReceipt,
  GoodsReceiptLine,
  Material,
  MaterialIssue,
  MaterialIssueLine,
  Paginated,
  StockCount,
  StockCountLine,
  StockItem,
  StockMovement,
  StockMovementLine,
  UnitOfMeasure,
  Warehouse,
} from "@buildhub/types";

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

export interface TestWarehouseHttp {
  http: WarehouseHttp;
  requests: RecordedRequest[];
  /** Охирин дархост ба роҳи додашуда (ё `undefined`). */
  last: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

/**
 * `WarehouseHttp`-и санҷишӣ. Калиди handler роҳи ПУРРА аст
 * (`/warehouse/stock-items/`); роҳи бе коркард хатои ОШКОРО мепартояд.
 */
export function createTestWarehouseHttp(
  handlers: Record<string, RouteHandler>
): TestWarehouseHttp {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: WarehouseHttp = {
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

/** Роҳҳое, ки ҳалли ном мезанад (ғайр аз ҳуҷҷати худи тест). */
export const LOOKUP_ROUTES = {
  materials: "/warehouse/materials/",
  units: "/warehouse/units/",
  warehouses: "/warehouse/warehouses/",
  suppliers: "/procurement/suppliers/",
} as const;

/**
 * `client`-и санҷишӣ бо домени анбор ВА таъминот.
 *
 * *** ЧАРО `procurement` ҲАМ ***
 * Саҳифаҳои қабул/бозгашт номи ТАЪМИНКУНАНДАро нишон медиҳанд ва он аз
 * `client.procurement.suppliers` меояд (`useSupplierNameOptions`). Нақши
 * `_WAREHOUSE_ROLE` `procurement.view`-ро дар бар мегирад, аз ин рӯ ин
 * дархост дар маҳсулот низ иҷозат аст.
 *
 * Роҳҳои ҳалли ном ПЕШФАРЗ коркард мешаванд, то ҳар тест онҳоро такрор
 * накунад; тест метавонад ҳамон роҳро бо `handlers` ИВАЗ кунад.
 */
export function makeWarehouseClient(handlers: Record<string, RouteHandler>): {
  client: {
    warehouse: ReturnType<typeof createWarehouseApi>;
    procurement: ReturnType<typeof createProcurementApi>;
  };
  http: TestWarehouseHttp;
} {
  const withLookups: Record<string, RouteHandler> = {
    [LOOKUP_ROUTES.materials]: () => paginated([makeMaterial()]),
    [LOOKUP_ROUTES.units]: () => paginated([makeUnit()]),
    [LOOKUP_ROUTES.warehouses]: () => paginated([makeWarehouse()]),
    [LOOKUP_ROUTES.suppliers]: () => paginated([makeTestSupplier()]),
    ...handlers,
  };
  const http = createTestWarehouseHttp(withLookups);
  return {
    client: {
      warehouse: createWarehouseApi(http.http),
      procurement: createProcurementApi(http.http),
    },
    http,
  };
}

/**
 * Таъминкунандаи ҳадди ақал барои ҳалли ном — танҳо майдонҳое, ки UI мехонад.
 * Фабрикаи пурраи `Supplier` дар модули таъминот аст; ин ҷо такрор кардани он
 * вобастагии баръаксро месохт.
 */
export function makeTestSupplier(overrides: Partial<Supplier> = {}): Supplier {
  return {
    id: "sup-1",
    display_name: "Ширкати «Сохтмон»",
    legal_name: "ҶДММ «Сохтмон»",
    ...overrides,
  } as Supplier;
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

// =============================================================================
// Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо
// =============================================================================

const TS = "2026-08-01T10:00:00Z";

export function makeWarehouse(overrides: Partial<Warehouse> = {}): Warehouse {
  return {
    id: "wh-1",
    branch: null,
    project: null,
    code: "WH-01",
    name: "Анбори марказӣ",
    warehouse_type: "central",
    address: "",
    manager: null,
    status: "active",
    default_receiving_location: null,
    default_issue_location: null,
    archived_at: null,
    created_at: TS,
    updated_at: TS,
    row_version: 1,
    ...overrides,
  };
}

export function makeUnit(overrides: Partial<UnitOfMeasure> = {}): UnitOfMeasure {
  return {
    id: "unit-1",
    code: "kg",
    name: "Килограмм",
    category: "mass",
    is_active: true,
    archived_at: null,
    created_at: TS,
    updated_at: TS,
    row_version: 1,
    ...overrides,
  };
}

export function makeMaterial(overrides: Partial<Material> = {}): Material {
  return {
    id: "mat-1",
    sku: "CEM-001",
    code: "CEM-001",
    name: "Семент М400",
    category: null,
    base_unit: "unit-1",
    material_type: "cement",
    description: "",
    brand: "",
    manufacturer: "",
    specifications: {},
    dimensions: "",
    weight_kg: null,
    volume_m3: null,
    reorder_level: null,
    safety_stock: null,
    lead_time_days: null,
    shelf_life_days: null,
    batch_tracked: false,
    serial_tracked: false,
    expiry_tracked: false,
    status: "active",
    archived_at: null,
    created_at: TS,
    updated_at: TS,
    row_version: 1,
    ...overrides,
  };
}

export function makeStockItem(overrides: Partial<StockItem> = {}): StockItem {
  return {
    id: "si-1",
    warehouse: "wh-1",
    location: null,
    material: "mat-1",
    batch: null,
    serial: null,
    quantity_on_hand: "120.0000",
    quantity_reserved: "20.0000",
    quantity_in_transit: "0.0000",
    quantity_available: "100.0000",
    average_cost: "55.5000",
    created_at: TS,
    updated_at: TS,
    row_version: 3,
    ...overrides,
  };
}

export function makeMovementLine(overrides: Partial<StockMovementLine> = {}): StockMovementLine {
  return {
    id: "ml-1",
    material: "mat-1",
    batch: null,
    serial: null,
    from_location: null,
    to_location: null,
    quantity: "10.0000",
    unit: "unit-1",
    ...overrides,
  };
}

export function makeMovement(overrides: Partial<StockMovement> = {}): StockMovement {
  return {
    id: "mov-1",
    number: "MV-0001",
    movement_type: "receipt",
    status: "draft",
    warehouse: "wh-1",
    destination_warehouse: null,
    reference_type: "",
    reference_id: "",
    reason: "",
    posted_at: null,
    posted_by: null,
    reversed_movement: null,
    transfer_pair: null,
    lines: [makeMovementLine()],
    created_at: TS,
    updated_at: TS,
    row_version: 2,
    ...overrides,
  };
}

export function makeReceiptLine(overrides: Partial<GoodsReceiptLine> = {}): GoodsReceiptLine {
  return {
    id: "grl-1",
    order_line: null,
    material: "mat-1",
    quantity_received: "50.0000",
    quantity_accepted: "0.0000",
    quantity_rejected: "0.0000",
    quantity_damaged: "0.0000",
    batch: null,
    expiry_date: null,
    location: null,
    note: "",
    row_version: 1,
    ...overrides,
  };
}

export function makeReceipt(overrides: Partial<GoodsReceipt> = {}): GoodsReceipt {
  return {
    id: "gr-1",
    number: "GRN-0001",
    order: null,
    supplier: null,
    warehouse: "wh-1",
    delivery: null,
    status: "draft",
    received_at: null,
    posted_at: null,
    movement: null,
    lines: [makeReceiptLine()],
    // Сервер ин рӯйхатро ҲАМЕША медиҳад (холӣ, агар замима набошад) — навъ
    // онро ҳатмӣ мешуморад ва фикстура бояд ҳамон қарордодро такрор кунад.
    attachments: [],
    created_at: TS,
    updated_at: TS,
    row_version: 4,
    ...overrides,
  };
}

export function makeIssueLine(overrides: Partial<MaterialIssueLine> = {}): MaterialIssueLine {
  return {
    id: "mil-1",
    material: "mat-1",
    quantity: "30.0000",
    unit: "unit-1",
    batch: null,
    issued_quantity: "0.0000",
    returned_quantity: "0.0000",
    row_version: 1,
    ...overrides,
  };
}

export function makeIssue(overrides: Partial<MaterialIssue> = {}): MaterialIssue {
  return {
    id: "iss-1",
    number: "MI-0001",
    warehouse: "wh-1",
    project: "p-1",
    task: null,
    wbs_node: null,
    requested_by: null,
    status: "approved",
    movement: null,
    reservation: null,
    lines: [makeIssueLine()],
    created_at: TS,
    updated_at: TS,
    row_version: 5,
    ...overrides,
  };
}

export function makeCountLine(overrides: Partial<StockCountLine> = {}): StockCountLine {
  return {
    id: "scl-1",
    material: "mat-1",
    batch: null,
    serial: null,
    location: null,
    snapshot_quantity: "100.0000",
    counted_quantity: "90.0000",
    variance: "-10.0000",
    row_version: 1,
    ...overrides,
  };
}

export function makeStockCount(overrides: Partial<StockCount> = {}): StockCount {
  return {
    id: "sc-1",
    number: "SC-0001",
    warehouse: "wh-1",
    status: "submitted",
    snapshot_taken_at: TS,
    lines: [makeCountLine()],
    created_at: TS,
    updated_at: TS,
    row_version: 6,
    ...overrides,
  };
}
