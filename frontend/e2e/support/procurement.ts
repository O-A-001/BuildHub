// Ёридиҳандаҳои E2E-и Phase 6: ТАЪМИНОТ + АНБОР + ТАҶҲИЗОТ.
//
// ЧАРО ЯК ФАЙЛ БАРОИ СЕ APP. Се модули Phase 6 як занҷири воқеии молро
// ташкил медиҳанд (PR -> RFQ -> PO -> GRN -> захира -> додан -> таҷҳизот),
// бинобар ин фикстураи муштарак `Phase6Api` тамоми занҷирро аз як сессия
// пеш мебарад — ҳамон қоидаи `support/construction.ts`-и Phase 5:
// фикстураҳои мавҷуда ТАМДИД мешаванд (`base.extend`), на тағйир.
//
// *** СЕ ҚОИДАИ ЛОКАТОР (ҳамон қоидаи Phase 5) ***
//   1. РОҲ — аз реестрҳои `PROCUREMENT_ROUTES`/`WAREHOUSE_ROUTES`/`EQUIPMENT_ROUTES`;
//   2. МАТНИ НАМОЁН — ҲАМЕША аз `@buildhub/i18n` бо КАЛИД (`tg("…")`);
//   3. МАЪЛУМОТИ ВОҚЕӢ, ки ҳамин тест аз API гирифт (рақами GRN, коди SKU…).
//
// *** МАНБАИ ҲАҚИҚАТ ***
// Ҳамаи роҳҳо ва баданҳо аз serializer-ҳои ВОҚЕИИ backend
// (`backend/apps/{procurement,warehouse,equipment}/serializers_*.py`) ва
// service-ҳои онҳо (`services_*.py`) гирифта шудаанд; occupied ҳар флоу пеш аз
// навиштани ин файл дар стеки зинда бо probe иҷро шуда буд. Ин ҷо ҳеҷ шакли
// нав ихтироъ намешавад.
//
// *** ҶУДОИИ ВАЗИФА (segregation of duties) ***
// `self_approval_allowed=false` дар танзимоти демо: тасдиқи PR/PO/MI/…-ро
// сессияи ДУЮМи `approver@demo.buildhub.local` иҷро мекунад — ҳамон намунаи
// `ConstructionApi.postAsApprover`.

import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { hasTranslation, translate, type Locale } from "@buildhub/i18n";
import { test as base } from "./fixtures";
import { API, apiLogin, type Session } from "./backend";
import type { Paginated, ProjectRow } from "./types";

// --- решаҳои API -------------------------------------------------------------

export const PROCUREMENT_API = `${API}/procurement`;
export const WAREHOUSE_API = `${API}/warehouse`;
export const EQUIPMENT_API = `${API}/equipment`;

/** Корбари ДУЮМ барои ҷудоии вазифа (ниг. docstring-и боло). */
export const APPROVER_USER = {
  identifier: process.env.E2E_APPROVER ?? "approver@demo.buildhub.local",
  password: process.env.E2E_APPROVER_PASSWORD ?? "DemoApprover!2026",
} as const;

// --- роҳҳои саҳифа (аз `features/*/constants.ts`) ----------------------------

export const PROCUREMENT_ROUTES = {
  home: "/procurement",
  suppliers: "/procurement/suppliers",
  supplier: (id: string): string => `/procurement/suppliers/${id}`,
  requests: "/procurement/requests",
  request: (id: string): string => `/procurement/requests/${id}`,
  rfqs: "/procurement/rfqs",
  rfq: (id: string): string => `/procurement/rfqs/${id}`,
  comparison: (rfqId: string): string => `/procurement/comparisons/${rfqId}`,
  orders: "/procurement/purchase-orders",
  order: (id: string): string => `/procurement/purchase-orders/${id}`,
  analytics: "/procurement/analytics",
} as const;

export const WAREHOUSE_ROUTES = {
  overview: "/warehouse",
  materials: "/warehouse/materials",
  material: (id: string): string => `/warehouse/materials/${id}`,
  warehouses: "/warehouse/warehouses",
  stock: "/warehouse/stock",
  movements: "/warehouse/movements",
  receipts: "/warehouse/receipts",
  receipt: (id: string): string => `/warehouse/receipts/${id}`,
  issues: "/warehouse/issues",
  issue: (id: string): string => `/warehouse/issues/${id}`,
  stockCounts: "/warehouse/stock-counts",
  stockCount: (id: string): string => `/warehouse/stock-counts/${id}`,
  analytics: "/warehouse/analytics",
} as const;

export const EQUIPMENT_ROUTES = {
  list: "/equipment",
  item: (id: string): string => `/equipment/${id}`,
  assignments: "/equipment/assignments",
  maintenance: "/equipment/maintenance",
  analytics: "/equipment/analytics",
} as const;

// --- матни намоён (ЯГОНА САРЧАШМА — `@buildhub/i18n`) -------------------------

function message(locale: Locale, key: string): string {
  if (!hasTranslation(locale, key)) {
    throw new Error(
      `Калиди i18n «${key}» дар забони "${locale}" вуҷуд надорад. ` +
        `Калидро дар packages/i18n/src/{procurement,warehouse,equipment}/*.ts тафтиш кунед.`
    );
  }
  return translate(locale, key);
}

/** Матни тоҷикӣ (забони пешфарзи барнома) аз рӯи калид. */
export function tg(key: string): string {
  return message("tg", key);
}

/** Матни русӣ — барои сенарияи ивазкунии забон. */
export function ru(key: string): string {
  return message("ru", key);
}

// --- ёридиҳандаҳои умумӣ ------------------------------------------------------

export type QueryValue = string | number | boolean;

/** Ҷавоби хом — барои сенарияҳое, ки маҳз ХАТОи API-ро интизоранд. */
export interface RawResponse {
  status: number;
  ok: boolean;
  text: string;
  json: Record<string, unknown> | null;
}

const THROTTLE_ATTEMPTS = 6;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function retryAfterMs(response: RawResponse): number {
  const envelope = response.json?.["error"];
  const details =
    envelope !== null && typeof envelope === "object"
      ? (envelope as Record<string, unknown>)["details"]
      : null;
  const hinted =
    details !== null && typeof details === "object"
      ? (details as Record<string, unknown>)["retry_after"]
      : null;
  const seconds = typeof hinted === "number" && hinted > 0 ? hinted : 1;
  return seconds * 1000 + 250;
}

function withQuery(path: string, params?: Record<string, QueryValue | undefined>): string {
  if (!params) return path;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * Идентификатори кӯтоҳи такрорнашаванда — РУН-МАРКЕРи маълумоти тестӣ.
 *
 * Ҳамаи кодҳо/рақамҳои сохташуда аз ҳамин ҷо мераванд: калидҳои ягона
 * (SKU, коди анбор, рақами нархнома…) ҳеҷ гоҳ бо давидани дигар бархӯрд
 * намекунанд ва боқимондаи эҳтимолиро аз рӯи префикс шинохтан мумкин аст.
 */
export function e2eSuffix(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const noise = Math.floor(Math.random() * 46656)
    .toString(36)
    .toUpperCase()
    .padStart(3, "0");
  return `${prefix}-${stamp}${noise}`;
}

/** Санаи имрӯз ҳамчун `YYYY-MM-DD` (ISO date, бе вақт). */
export function isoDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return date.toISOString().slice(0, 10);
}

/** Унсури аввал — бо хатои фаҳмо (ба ҷои `undefined`-и хомӯши индекс). */
export function firstOf<T>(items: readonly T[], label: string): T {
  const item = items[0];
  if (item === undefined) throw new Error(`${label}: рӯйхат холист`);
  return item;
}

/** Коди хатои лифофаи стандартӣ (`{"error":{code,…}}`). */
export function p6ErrorCodeOf(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed === null || typeof parsed !== "object") return null;
    const envelope = (parsed as Record<string, unknown>)["error"];
    if (envelope === null || typeof envelope !== "object") return null;
    const code = (envelope as Record<string, unknown>)["code"];
    return typeof code === "string" ? code : null;
  } catch {
    return null;
  }
}

// --- шаклҳои ҳадди ақали ҷавобҳо (қуттии сиёҳ) --------------------------------
//
// Танҳо майдонҳои ИСТИФОДАШАВАНДА — маҷмӯа стеки ҶОБАҶОШУДАро месанҷад,
// на monorepo-ро (ҳамон сабаби `support/types.ts`).

export interface Versioned {
  id: string;
  row_version: number;
}

export interface SupplierRow extends Versioned {
  supplier_code: string;
  legal_name: string;
  status: string;
}

export interface UnitRow extends Versioned {
  code: string;
  name: string;
}

export interface UnitConversionRow extends Versioned {
  from_unit: string;
  to_unit: string;
  factor: string;
}

export interface MaterialRow extends Versioned {
  sku: string;
  name: string;
  status: string;
  base_unit: string;
}

export interface BarcodeRow extends Versioned {
  material: string;
  value: string;
  barcode_type: string;
}

export interface WarehouseRow extends Versioned {
  code: string;
  name: string;
  status: string;
}

export interface LocationRow extends Versioned {
  warehouse: string;
  parent: string | null;
  kind: string;
  code: string;
  depth: number;
}

export interface PurchaseRequestRow extends Versioned {
  number: string;
  status: string;
  total_estimated: string;
  lines: (Versioned & { material: string; quantity: string; sourced_quantity: string })[];
}

export interface RfqRow extends Versioned {
  number: string;
  status: string;
  lines: (Versioned & { material: string; quantity: string; awarded_quantity: string })[];
  suppliers: (Versioned & { supplier: string; responded: boolean })[];
}

export interface QuotationRow extends Versioned {
  quotation_number: string;
  status: string;
  total: string;
  lines: (Versioned & { rfq_line: string; unit_price: string; line_total: string })[];
}

export interface ComparisonRow {
  formula: string;
  weights: Record<string, string>;
  auto_award: boolean;
  rows: {
    quotation_id: string;
    supplier_id: string;
    total: string;
    score: string;
    scores: Record<string, string>;
  }[];
}

export interface PurchaseOrderRow extends Versioned {
  number: string;
  supplier: string;
  status: string;
  total_amount: string;
  issued_at: string | null;
  lines: (Versioned & {
    material: string;
    quantity: string;
    unit: string;
    unit_price: string;
    line_total: string;
    received_quantity: string;
  })[];
  amendments: { id: string; sequence: number; reason: string }[];
}

export interface AwardResult {
  rfq: RfqRow;
  orders: { id: string; number: string; supplier: string; status: string; total_amount: string }[];
}

export interface GoodsReceiptRow extends Versioned {
  number: string;
  status: string;
  order: string | null;
  movement: string | null;
  lines: (Versioned & {
    material: string;
    quantity_received: string;
    quantity_accepted: string;
    quantity_rejected: string;
  })[];
}

export interface ReceivingInspectionRow extends Versioned {
  status: string;
  lines: (Versioned & { quantity_passed: string; quantity_failed: string; quarantine: boolean })[];
}

export interface StockItemRow extends Versioned {
  warehouse: string;
  material: string;
  batch: string | null;
  quantity_on_hand: string;
  quantity_reserved: string;
  quantity_available: string;
}

export interface ReservationRow extends Versioned {
  status: string;
  quantity: string;
}

export interface MovementRow extends Versioned {
  number: string;
  movement_type: string;
  status: string;
}

export interface MaterialIssueRow extends Versioned {
  number: string;
  status: string;
  lines: (Versioned & { material: string; quantity: string; issued_quantity: string; returned_quantity: string })[];
}

export interface ConsumptionRow extends Versioned {
  status: string;
}

export interface MaterialReturnRow extends Versioned {
  status: string;
}

export interface StockCountRow extends Versioned {
  number: string;
  status: string;
  lines: (Versioned & {
    material: string;
    snapshot_quantity: string;
    counted_quantity: string | null;
    variance: string | null;
  })[];
}

export interface EquipmentRow extends Versioned {
  code: string;
  name: string;
  status: string;
  meter_value: string;
}

export interface AssignmentRow extends Versioned {
  equipment: string;
  status: string;
}

export interface UsageLogRow extends Versioned {
  meter_reading: string | null;
}

export interface MaintenanceRecordRow extends Versioned {
  status: string;
  kind: string;
}

// --- клиенти Phase 6 ----------------------------------------------------------

/**
 * Клиенти се app-и Phase 6 бо сессияи ҶУДОГОНА.
 *
 * Ҳамаи дархостҳо бо `Authorization: Bearer` ва `X-Company-ID` мераванд,
 * бинобар ин сессияи саҳифаи тестшаванда даст нахӯрда мемонад. Тасдиқҳо аз
 * сессияи дуюми approver мераванд (`self_approval_allowed=false`).
 */
export class Phase6Api {
  private readonly createdSuppliers: string[] = [];
  private readonly createdMaterials: string[] = [];
  private readonly createdEquipment: string[] = [];
  private projectCache: Promise<ProjectRow> | null = null;
  private membersCache: Promise<{ id: string; user: { id: string; email: string } }[]> | null = null;
  private approverCache: Promise<{ access: string; companyId: string }> | null = null;

  private constructor(
    private readonly request: APIRequestContext,
    private currentSession: Session
  ) {}

  get session(): Session {
    return this.currentSession;
  }

  static async connect(request: APIRequestContext): Promise<Phase6Api> {
    return new Phase6Api(request, await apiLogin(request));
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.currentSession.access}`,
      "X-Company-ID": this.currentSession.companyId,
      "Content-Type": "application/json",
    };
  }

  /** Ба бадан `expected_version` илова мекунад (optimistic locking). */
  withVersion<T extends object>(body: T, expectedVersion: number): T & { expected_version: number } {
    return { ...body, expected_version: expectedVersion };
  }

  /**
   * Дархости ХОМ — ҳеҷ гоҳ намеафтад, ҳатто ҳангоми 4xx/5xx.
   * `token_expired` ЯК бор навсозӣ мешавад; 429 бо таъхири тавсияшудаи сервер
   * такрор мешавад — ҳамон қоидаи `ConstructionApi.raw`.
   */
  async raw(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    data?: Record<string, unknown>
  ): Promise<RawResponse> {
    let renewed = false;
    for (let attempt = 1; ; attempt += 1) {
      const response = await this.send(method, path, data);
      if (response.status === 401 && !renewed && Phase6Api.isExpiredToken(response)) {
        renewed = true;
        this.currentSession = await apiLogin(this.request);
        continue;
      }
      if (response.status !== 429 || attempt >= THROTTLE_ATTEMPTS) return response;
      await sleep(retryAfterMs(response));
    }
  }

  private static isExpiredToken(response: RawResponse): boolean {
    const envelope = response.json?.["error"];
    if (envelope === null || typeof envelope !== "object") return false;
    const details = (envelope as Record<string, unknown>)["details"];
    if (details === null || typeof details !== "object") return false;
    return (details as Record<string, unknown>)["reason"] === "token_expired";
  }

  private async send(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    data?: Record<string, unknown>
  ): Promise<RawResponse> {
    const options = { headers: this.headers(), ...(data === undefined ? {} : { data }) };
    const response =
      method === "GET"
        ? await this.request.get(path, options)
        : method === "POST"
          ? await this.request.post(path, options)
          : method === "PATCH"
            ? await this.request.patch(path, options)
            : await this.request.delete(path, options);
    const text = await response.text();
    let json: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed !== null && typeof parsed === "object") {
        json = parsed as Record<string, unknown>;
      }
    } catch {
      /* ҷавоб JSON нест — матни хом мемонад */
    }
    return { status: response.status(), ok: response.ok(), text, json };
  }

  async get<T>(path: string, params?: Record<string, QueryValue | undefined>): Promise<T> {
    const response = await this.raw("GET", withQuery(path, params));
    if (!response.ok) throw new Error(`GET ${path} -> ${response.status} ${response.text}`);
    return JSON.parse(response.text) as T;
  }

  async post<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.raw("POST", path, data);
    if (!response.ok) throw new Error(`POST ${path} -> ${response.status} ${response.text}`);
    return JSON.parse(response.text) as T;
  }

  async patch<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.raw("PATCH", path, data);
    if (!response.ok) throw new Error(`PATCH ${path} -> ${response.status} ${response.text}`);
    return JSON.parse(response.text) as T;
  }

  // --- сессияи ДУЮМ (тасдиқкунанда) ------------------------------------------

  private approverSession(): Promise<{ access: string; companyId: string }> {
    this.approverCache ??= (async () => {
      const response = await this.request.post(`${API}/auth/login/`, { data: APPROVER_USER });
      if (!response.ok()) {
        throw new Error(
          `Воридшавии тасдиқкунанда ноком шуд -> ${response.status()} ${await response.text()}. ` +
            `Корбари ${APPROVER_USER.identifier} бояд узви фаъоли ширкати демо бошад.`
        );
      }
      const body = (await response.json()) as { access: string; companies: { id: string }[] };
      const company = body.companies[0];
      if (!company) throw new Error("тасдиқкунанда узви ягон ширкат нест");
      return { access: body.access, companyId: company.id };
    })();
    return this.approverCache;
  }

  /** POST аз номи корбари ДИГАР — барои ҳамаи тасдиқҳо (ҷудоии вазифа). */
  async postAsApprover<T>(path: string, data: Record<string, unknown>): Promise<T> {
    const session = await this.approverSession();
    const response = await this.request.post(path, {
      headers: {
        Authorization: `Bearer ${session.access}`,
        "X-Company-ID": session.companyId,
        "Content-Type": "application/json",
      },
      data,
    });
    const text = await response.text();
    if (!response.ok()) throw new Error(`POST ${path} (approver) -> ${response.status()} ${text}`);
    return JSON.parse(text) as T;
  }

  // --- контекст ---------------------------------------------------------------

  project(): Promise<ProjectRow> {
    this.projectCache ??= this.get<Paginated<ProjectRow>>(`${API}/projects/`, { page_size: 1 }).then(
      (page) => {
        const project = page.results[0];
        if (!project) throw new Error("маълумоти демо ягон лоиҳа надорад (seed_foundation --demo?)");
        return project;
      }
    );
    return this.projectCache;
  }

  async projectId(): Promise<string> {
    return (await this.project()).id;
  }

  private members(): Promise<{ id: string; user: { id: string; email: string } }[]> {
    this.membersCache ??= this.get<Paginated<{ id: string; user: { id: string; email: string } }>>(
      `${API}/memberships/`,
      { page_size: 50 }
    ).then((page) => page.results);
    return this.membersCache;
  }

  async firstMemberUserId(): Promise<string> {
    const member = (await this.members())[0];
    if (!member) throw new Error("ширкати демо ягон узв надорад");
    return member.user.id;
  }

  // --- W2: таъминкунандагон ---------------------------------------------------

  async createSupplier(overrides: Record<string, unknown> = {}): Promise<SupplierRow> {
    const supplier = await this.post<SupplierRow>(`${PROCUREMENT_API}/suppliers/`, {
      legal_name: `E2E Таъминкунанда ${e2eSuffix("SUP")}`,
      currency: "TJS",
      ...overrides,
    });
    this.createdSuppliers.push(supplier.id);
    return supplier;
  }

  supplier(id: string): Promise<SupplierRow> {
    return this.get<SupplierRow>(`${PROCUREMENT_API}/suppliers/${id}/`);
  }

  submitSupplierForReview(row: SupplierRow): Promise<SupplierRow> {
    return this.post<SupplierRow>(
      `${PROCUREMENT_API}/suppliers/${row.id}/submit-for-review/`,
      this.withVersion({}, row.row_version)
    );
  }

  /** pending_review -> approved ё suspended -> approved — аз номи ТАСДИҚКУНАНДА. */
  approveSupplierAsApprover(row: SupplierRow, reason = "e2e: тасдиқ"): Promise<SupplierRow> {
    return this.postAsApprover<SupplierRow>(
      `${PROCUREMENT_API}/suppliers/${row.id}/approve/`,
      this.withVersion({ reason }, row.row_version)
    );
  }

  suspendSupplier(row: SupplierRow, reason = "e2e: боздошт"): Promise<SupplierRow> {
    return this.post<SupplierRow>(
      `${PROCUREMENT_API}/suppliers/${row.id}/suspend/`,
      this.withVersion({ reason }, row.row_version)
    );
  }

  /** suspended -> approved (реактиватсия) — ҳамон action-и approve. */
  reactivateSupplier(row: SupplierRow, reason = "e2e: реактиватсия"): Promise<SupplierRow> {
    return this.post<SupplierRow>(
      `${PROCUREMENT_API}/suppliers/${row.id}/approve/`,
      this.withVersion({ reason }, row.row_version)
    );
  }

  blockSupplier(row: SupplierRow, reason = "e2e: блок"): Promise<SupplierRow> {
    return this.post<SupplierRow>(
      `${PROCUREMENT_API}/suppliers/${row.id}/block/`,
      this.withVersion({ reason }, row.row_version)
    );
  }

  /** Таъминкунандаи АМАЛКУНАНДА (approved) дар як қадам: create -> review -> approve. */
  async approvedSupplier(overrides: Record<string, unknown> = {}): Promise<SupplierRow> {
    const created = await this.createSupplier(overrides);
    const pending = await this.submitSupplierForReview(created);
    return this.approveSupplierAsApprover(pending);
  }

  // --- W1 (warehouse): феҳристи мавод ------------------------------------------

  createUnit(overrides: Record<string, unknown> = {}): Promise<UnitRow> {
    return this.post<UnitRow>(`${WAREHOUSE_API}/units/`, {
      code: e2eSuffix("PC"),
      name: "E2E дона",
      category: "count",
      ...overrides,
    });
  }

  createUnitConversion(fromUnit: string, toUnit: string, factor: string): Promise<UnitConversionRow> {
    return this.post<UnitConversionRow>(`${WAREHOUSE_API}/unit-conversions/`, {
      from_unit: fromUnit,
      to_unit: toUnit,
      factor,
    });
  }

  async createMaterial(baseUnit: string, overrides: Record<string, unknown> = {}): Promise<MaterialRow> {
    const material = await this.post<MaterialRow>(`${WAREHOUSE_API}/materials/`, {
      sku: e2eSuffix("MAT"),
      name: `E2E мавод ${e2eSuffix("MN")}`,
      base_unit: baseUnit,
      material_type: "other",
      status: "active",
      ...overrides,
    });
    this.createdMaterials.push(material.id);
    return material;
  }

  createBarcode(materialId: string, overrides: Record<string, unknown> = {}): Promise<BarcodeRow> {
    return this.post<BarcodeRow>(`${WAREHOUSE_API}/material-barcodes/`, {
      material: materialId,
      value: e2eSuffix("BC"),
      barcode_type: "manual",
      ...overrides,
    });
  }

  /** Ҷуфти воҳид+мавод — таҳкурсии аксари сенарияҳои анбор. */
  async materialWithUnit(): Promise<{ unit: UnitRow; material: MaterialRow }> {
    const unit = await this.createUnit();
    const material = await this.createMaterial(unit.id);
    return { unit, material };
  }

  // --- W2 (warehouse): анбор ва ҷойгирҳо ---------------------------------------

  createWarehouse(overrides: Record<string, unknown> = {}): Promise<WarehouseRow> {
    return this.post<WarehouseRow>(`${WAREHOUSE_API}/warehouses/`, {
      code: e2eSuffix("WH"),
      name: `E2E анбор ${e2eSuffix("WN")}`,
      warehouse_type: "central",
      ...overrides,
    });
  }

  createLocation(warehouseId: string, overrides: Record<string, unknown> = {}): Promise<LocationRow> {
    return this.post<LocationRow>(`${WAREHOUSE_API}/locations/`, {
      warehouse: warehouseId,
      kind: "zone",
      code: e2eSuffix("LOC"),
      ...overrides,
    });
  }

  // --- W3a: дархости харид -----------------------------------------------------

  async createPurchaseRequest(
    lines: { material: string; quantity: string; unit: string; estimated_price?: string }[],
    overrides: Record<string, unknown> = {}
  ): Promise<PurchaseRequestRow> {
    return this.post<PurchaseRequestRow>(`${PROCUREMENT_API}/purchase-requests/`, {
      required_date: isoDate(30),
      priority: "normal",
      project: await this.projectId(),
      lines,
      ...overrides,
    });
  }

  purchaseRequest(id: string): Promise<PurchaseRequestRow> {
    return this.get<PurchaseRequestRow>(`${PROCUREMENT_API}/purchase-requests/${id}/`);
  }

  submitPurchaseRequest(row: PurchaseRequestRow): Promise<PurchaseRequestRow> {
    return this.post<PurchaseRequestRow>(
      `${PROCUREMENT_API}/purchase-requests/${row.id}/submit/`,
      this.withVersion({}, row.row_version)
    );
  }

  approvePurchaseRequestAsApprover(row: PurchaseRequestRow): Promise<PurchaseRequestRow> {
    return this.postAsApprover<PurchaseRequestRow>(
      `${PROCUREMENT_API}/purchase-requests/${row.id}/approve/`,
      this.withVersion({ reason: "e2e: тасдиқ" }, row.row_version)
    );
  }

  /** PR-и ТАСДИҚШУДА дар як қадам: create -> submit -> approve (approver). */
  async approvedPurchaseRequest(
    lines: { material: string; quantity: string; unit: string; estimated_price?: string }[]
  ): Promise<PurchaseRequestRow> {
    const created = await this.createPurchaseRequest(lines);
    const submitted = await this.submitPurchaseRequest(created);
    return this.approvePurchaseRequestAsApprover(submitted);
  }

  // --- W3a: RFQ ва нархномаҳо --------------------------------------------------

  createRfq(
    lines: { material: string; quantity: string; unit: string; source_request_line?: string }[],
    supplierIds: string[],
    overrides: Record<string, unknown> = {}
  ): Promise<RfqRow> {
    return this.post<RfqRow>(`${PROCUREMENT_API}/rfqs/`, {
      currency: "TJS",
      lines,
      suppliers: supplierIds,
      ...overrides,
    });
  }

  rfq(id: string): Promise<RfqRow> {
    return this.get<RfqRow>(`${PROCUREMENT_API}/rfqs/${id}/`);
  }

  issueRfq(row: RfqRow): Promise<RfqRow> {
    return this.post<RfqRow>(
      `${PROCUREMENT_API}/rfqs/${row.id}/issue/`,
      this.withVersion({}, row.row_version)
    );
  }

  createQuotation(
    rfqId: string,
    supplierId: string,
    lines: { rfq_line: string; unit_price: string; quantity: string; discount_percent?: string }[],
    overrides: Record<string, unknown> = {}
  ): Promise<QuotationRow> {
    return this.post<QuotationRow>(`${PROCUREMENT_API}/supplier-quotations/`, {
      rfq: rfqId,
      supplier: supplierId,
      quotation_number: e2eSuffix("Q"),
      quote_date: isoDate(0),
      currency: "TJS",
      lines,
      ...overrides,
    });
  }

  quotation(id: string): Promise<QuotationRow> {
    return this.get<QuotationRow>(`${PROCUREMENT_API}/supplier-quotations/${id}/`);
  }

  recordRfqResponse(row: RfqRow, supplierId: string, quotationId?: string): Promise<RfqRow> {
    return this.post<RfqRow>(
      `${PROCUREMENT_API}/rfqs/${row.id}/record-response/`,
      this.withVersion(
        { supplier: supplierId, ...(quotationId ? { quotation: quotationId } : {}) },
        row.row_version
      )
    );
  }

  comparison(rfqId: string): Promise<ComparisonRow> {
    return this.get<ComparisonRow>(`${PROCUREMENT_API}/rfqs/${rfqId}/comparison/`);
  }

  awardRfq(
    row: RfqRow,
    warehouseId: string,
    selections: { quotation_line: string; quantity?: string }[]
  ): Promise<AwardResult> {
    return this.post<AwardResult>(
      `${PROCUREMENT_API}/rfqs/${row.id}/award/`,
      this.withVersion({ warehouse: warehouseId, selections }, row.row_version)
    );
  }

  // --- W3a: фармоиши харид -----------------------------------------------------

  createPurchaseOrder(
    supplierId: string,
    warehouseId: string,
    lines: { material: string; quantity: string; unit: string; unit_price: string }[],
    overrides: Record<string, unknown> = {}
  ): Promise<PurchaseOrderRow> {
    return this.post<PurchaseOrderRow>(`${PROCUREMENT_API}/purchase-orders/`, {
      supplier: supplierId,
      warehouse: warehouseId,
      currency: "TJS",
      lines,
      ...overrides,
    });
  }

  purchaseOrder(id: string): Promise<PurchaseOrderRow> {
    return this.get<PurchaseOrderRow>(`${PROCUREMENT_API}/purchase-orders/${id}/`);
  }

  submitPurchaseOrder(row: PurchaseOrderRow): Promise<PurchaseOrderRow> {
    return this.post<PurchaseOrderRow>(
      `${PROCUREMENT_API}/purchase-orders/${row.id}/submit/`,
      this.withVersion({}, row.row_version)
    );
  }

  approvePurchaseOrderAsApprover(row: PurchaseOrderRow): Promise<PurchaseOrderRow> {
    return this.postAsApprover<PurchaseOrderRow>(
      `${PROCUREMENT_API}/purchase-orders/${row.id}/approve/`,
      this.withVersion({ reason: "e2e: тасдиқ" }, row.row_version)
    );
  }

  issuePurchaseOrder(row: PurchaseOrderRow): Promise<PurchaseOrderRow> {
    return this.post<PurchaseOrderRow>(
      `${PROCUREMENT_API}/purchase-orders/${row.id}/issue/`,
      this.withVersion({}, row.row_version)
    );
  }

  /** submit -> approve (approver) -> issue — занҷири пурраи PO. */
  async drivePurchaseOrderToIssued(row: PurchaseOrderRow): Promise<PurchaseOrderRow> {
    const submitted = await this.submitPurchaseOrder(row);
    const approved = await this.approvePurchaseOrderAsApprover(submitted);
    return this.issuePurchaseOrder(approved);
  }

  amendPurchaseOrder(
    row: PurchaseOrderRow,
    changes: { header?: Record<string, unknown>; lines?: Record<string, unknown>[] },
    reason = "e2e: amendment"
  ): Promise<{ amendment: { id: string; sequence: number }; order: PurchaseOrderRow }> {
    return this.post<{ amendment: { id: string; sequence: number }; order: PurchaseOrderRow }>(
      `${PROCUREMENT_API}/purchase-orders/${row.id}/amend/`,
      this.withVersion(
        { reason, header: changes.header ?? {}, lines: changes.lines ?? [] },
        row.row_version
      )
    );
  }

  /** Занҷири пурраи PR -> RFQ -> ду нархнома -> award -> PO-и ISSUED бо як мавод. */
  async issuedOrderChain(): Promise<{
    unit: UnitRow;
    material: MaterialRow;
    warehouse: WarehouseRow;
    order: PurchaseOrderRow;
  }> {
    const { unit, material } = await this.materialWithUnit();
    const warehouse = await this.createWarehouse();
    const supplier = await this.approvedSupplier();
    const rfq = await this.issueRfq(
      await this.createRfq([{ material: material.id, quantity: "100", unit: unit.id }], [supplier.id])
    );
    const quotation = await this.createQuotation(rfq.id, supplier.id, [
      { rfq_line: firstOf(rfq.lines, "rfq.lines").id, unit_price: "4.0000", quantity: "100" },
    ]);
    const responded = await this.recordRfqResponse(rfq, supplier.id, quotation.id);
    const fresh = await this.quotation(quotation.id);
    const award = await this.awardRfq(responded, warehouse.id, [
      { quotation_line: firstOf(fresh.lines, "quotation.lines").id },
    ]);
    const draft = await this.purchaseOrder(firstOf(award.orders, "award.orders").id);
    const order = await this.drivePurchaseOrderToIssued(draft);
    return { unit, material, warehouse, order };
  }

  // --- W3b: қабули мол ----------------------------------------------------------

  createGoodsReceipt(
    warehouseId: string,
    lines: Record<string, unknown>[],
    overrides: Record<string, unknown> = {}
  ): Promise<GoodsReceiptRow> {
    return this.post<GoodsReceiptRow>(`${WAREHOUSE_API}/goods-receipts/`, {
      warehouse: warehouseId,
      lines,
      ...overrides,
    });
  }

  goodsReceipt(id: string): Promise<GoodsReceiptRow> {
    return this.get<GoodsReceiptRow>(`${WAREHOUSE_API}/goods-receipts/${id}/`);
  }

  receiveGoodsReceipt(row: GoodsReceiptRow, requireInspection = false): Promise<GoodsReceiptRow> {
    return this.post<GoodsReceiptRow>(
      `${WAREHOUSE_API}/goods-receipts/${row.id}/receive/`,
      this.withVersion({ require_inspection: requireInspection }, row.row_version)
    );
  }

  inspectGoodsReceipt(
    row: GoodsReceiptRow,
    lines: Record<string, unknown>[],
    notes = "e2e: санҷиш"
  ): Promise<ReceivingInspectionRow> {
    return this.post<ReceivingInspectionRow>(
      `${WAREHOUSE_API}/goods-receipts/${row.id}/inspect/`,
      this.withVersion({ lines, notes }, row.row_version)
    );
  }

  postGoodsReceipt(row: GoodsReceiptRow): Promise<GoodsReceiptRow> {
    return this.post<GoodsReceiptRow>(
      `${WAREHOUSE_API}/goods-receipts/${row.id}/post/`,
      this.withVersion({}, row.row_version)
    );
  }

  /**
   * Захираи БЕПАРТИЯ месозад: GRN-и ад-hoc (бе PO) -> receive -> post.
   *
   * Чаро бе партия: reservation/issue-и бе `batch` танҳо slot-ҳои бепартияро
   * мебинанд (`_locked_slot_items`: `batch__isnull=True`) — маҳз ҳамин дарси
   * probe-и пеш аз навиштани маҷмӯа буд.
   */
  async seedStock(warehouseId: string, materialId: string, quantity: string): Promise<GoodsReceiptRow> {
    const draft = await this.createGoodsReceipt(warehouseId, [
      { material: materialId, quantity_received: quantity },
    ]);
    const received = await this.receiveGoodsReceipt(draft);
    return this.postGoodsReceipt(received);
  }

  // --- W2 (warehouse): захира, банд, интиқол, барӯйхатгирӣ ----------------------

  stockItems(params: Record<string, QueryValue | undefined>): Promise<Paginated<StockItemRow>> {
    return this.get<Paginated<StockItemRow>>(`${WAREHOUSE_API}/stock-items/`, {
      page_size: 50,
      ...params,
    });
  }

  /** Ҷамъи on_hand/reserved/available-и мавод дар анбор (аз рӯи ҳамаи slot-ҳо). */
  async stockTotals(
    warehouseId: string,
    materialId: string
  ): Promise<{ onHand: number; reserved: number; available: number }> {
    const page = await this.stockItems({ warehouse: warehouseId, material: materialId });
    let onHand = 0;
    let reserved = 0;
    let available = 0;
    for (const row of page.results) {
      onHand += Number(row.quantity_on_hand);
      reserved += Number(row.quantity_reserved);
      available += Number(row.quantity_available);
    }
    return { onHand, reserved, available };
  }

  createReservation(
    warehouseId: string,
    materialId: string,
    quantity: string,
    overrides: Record<string, unknown> = {}
  ): Promise<ReservationRow> {
    return this.post<ReservationRow>(`${WAREHOUSE_API}/reservations/`, {
      warehouse: warehouseId,
      material: materialId,
      quantity,
      ...overrides,
    });
  }

  releaseReservation(row: ReservationRow): Promise<ReservationRow> {
    return this.post<ReservationRow>(`${WAREHOUSE_API}/reservations/${row.id}/release/`, {});
  }

  transfer(
    sourceWarehouseId: string,
    destinationWarehouseId: string,
    lines: { material: string; quantity: string; unit: string }[]
  ): Promise<MovementRow[]> {
    return this.post<MovementRow[]>(`${WAREHOUSE_API}/transfers/`, {
      source_warehouse: sourceWarehouseId,
      destination_warehouse: destinationWarehouseId,
      lines,
    });
  }

  createStockCount(warehouseId: string): Promise<StockCountRow> {
    return this.post<StockCountRow>(`${WAREHOUSE_API}/stock-counts/`, { warehouse: warehouseId });
  }

  startStockCount(row: StockCountRow): Promise<StockCountRow> {
    return this.post<StockCountRow>(
      `${WAREHOUSE_API}/stock-counts/${row.id}/start/`,
      this.withVersion({}, row.row_version)
    );
  }

  submitStockCount(
    row: StockCountRow,
    lines: { line_id: string; counted_quantity: string }[]
  ): Promise<StockCountRow> {
    return this.post<StockCountRow>(
      `${WAREHOUSE_API}/stock-counts/${row.id}/submit/`,
      this.withVersion({ lines }, row.row_version)
    );
  }

  approveStockCountAsApprover(row: StockCountRow): Promise<StockCountRow> {
    return this.postAsApprover<StockCountRow>(
      `${WAREHOUSE_API}/stock-counts/${row.id}/approve/`,
      this.withVersion({}, row.row_version)
    );
  }

  postStockCount(row: StockCountRow): Promise<StockCountRow> {
    return this.post<StockCountRow>(
      `${WAREHOUSE_API}/stock-counts/${row.id}/post/`,
      this.withVersion({}, row.row_version)
    );
  }

  // --- W3 (warehouse): додан/истеъмол/баргардонӣ --------------------------------

  async createMaterialIssue(
    warehouseId: string,
    lines: { material: string; quantity: string; unit: string }[],
    overrides: Record<string, unknown> = {}
  ): Promise<MaterialIssueRow> {
    return this.post<MaterialIssueRow>(`${WAREHOUSE_API}/material-issues/`, {
      warehouse: warehouseId,
      project: await this.projectId(),
      lines,
      ...overrides,
    });
  }

  materialIssue(id: string): Promise<MaterialIssueRow> {
    return this.get<MaterialIssueRow>(`${WAREHOUSE_API}/material-issues/${id}/`);
  }

  submitMaterialIssue(row: MaterialIssueRow): Promise<MaterialIssueRow> {
    return this.post<MaterialIssueRow>(
      `${WAREHOUSE_API}/material-issues/${row.id}/submit/`,
      this.withVersion({}, row.row_version)
    );
  }

  /** Тасдиқи додан — `warehouse.manage`-и АНБОРДОР, аз номи корбари дуюм. */
  approveMaterialIssueAsApprover(row: MaterialIssueRow): Promise<MaterialIssueRow> {
    return this.postAsApprover<MaterialIssueRow>(
      `${WAREHOUSE_API}/material-issues/${row.id}/approve/`,
      this.withVersion({}, row.row_version)
    );
  }

  issueMaterials(row: MaterialIssueRow): Promise<MaterialIssueRow> {
    return this.post<MaterialIssueRow>(
      `${WAREHOUSE_API}/material-issues/${row.id}/issue/`,
      this.withVersion({}, row.row_version)
    );
  }

  /** Ҳамон issue, вале намеафтад — барои санҷиши норасоии захира (422). */
  tryIssueMaterials(row: MaterialIssueRow): Promise<RawResponse> {
    return this.raw(
      "POST",
      `${WAREHOUSE_API}/material-issues/${row.id}/issue/`,
      this.withVersion({}, row.row_version)
    );
  }

  /** create -> submit -> approve (approver) -> issue — ҳуҷҷати додаи пурра. */
  async issuedMaterialIssue(
    warehouseId: string,
    lines: { material: string; quantity: string; unit: string }[]
  ): Promise<MaterialIssueRow> {
    const created = await this.createMaterialIssue(warehouseId, lines);
    const submitted = await this.submitMaterialIssue(created);
    const approved = await this.approveMaterialIssueAsApprover(submitted);
    return this.issueMaterials(approved);
  }

  createConsumption(
    issueId: string,
    lines: { issue_line: string; quantity: string }[]
  ): Promise<ConsumptionRow> {
    return this.post<ConsumptionRow>(`${WAREHOUSE_API}/material-consumptions/`, {
      issue: issueId,
      lines,
    });
  }

  submitConsumption(row: ConsumptionRow): Promise<ConsumptionRow> {
    return this.post<ConsumptionRow>(
      `${WAREHOUSE_API}/material-consumptions/${row.id}/submit/`,
      this.withVersion({}, row.row_version)
    );
  }

  approveConsumptionAsApprover(row: ConsumptionRow): Promise<ConsumptionRow> {
    return this.postAsApprover<ConsumptionRow>(
      `${WAREHOUSE_API}/material-consumptions/${row.id}/approve/`,
      this.withVersion({}, row.row_version)
    );
  }

  createMaterialReturn(
    issueId: string,
    warehouseId: string,
    lines: { issue_line: string; quantity: string }[],
    condition = "ok"
  ): Promise<MaterialReturnRow> {
    return this.post<MaterialReturnRow>(`${WAREHOUSE_API}/material-returns/`, {
      issue: issueId,
      warehouse: warehouseId,
      condition,
      lines,
    });
  }

  approveMaterialReturnAsApprover(row: MaterialReturnRow): Promise<MaterialReturnRow> {
    return this.postAsApprover<MaterialReturnRow>(
      `${WAREHOUSE_API}/material-returns/${row.id}/approve/`,
      this.withVersion({}, row.row_version)
    );
  }

  receiveMaterialReturn(row: MaterialReturnRow): Promise<MaterialReturnRow> {
    return this.post<MaterialReturnRow>(
      `${WAREHOUSE_API}/material-returns/${row.id}/receive/`,
      this.withVersion({}, row.row_version)
    );
  }

  // --- W3 (equipment): таҷҳизот -------------------------------------------------

  createEquipmentCategory(): Promise<Versioned & { code: string; name: string }> {
    return this.post<Versioned & { code: string; name: string }>(`${EQUIPMENT_API}/categories/`, {
      code: e2eSuffix("EC"),
      name: `E2E категория ${e2eSuffix("ECN")}`,
    });
  }

  async createEquipment(overrides: Record<string, unknown> = {}): Promise<EquipmentRow> {
    const equipment = await this.post<EquipmentRow>(`${EQUIPMENT_API}/equipment/`, {
      code: e2eSuffix("EQ"),
      name: `E2E таҷҳизот ${e2eSuffix("EQN")}`,
      ownership: "owned",
      meter_type: "hours",
      ...overrides,
    });
    this.createdEquipment.push(equipment.id);
    return equipment;
  }

  equipment(id: string): Promise<EquipmentRow> {
    return this.get<EquipmentRow>(`${EQUIPMENT_API}/equipment/${id}/`);
  }

  /** Таъин — АССАЙНМЕНТ бармегардад, на таҷҳизот (ниг. views.assign). */
  async assignEquipment(row: EquipmentRow, responsibleUserId: string): Promise<AssignmentRow> {
    return this.post<AssignmentRow>(
      `${EQUIPMENT_API}/equipment/${row.id}/assign/`,
      this.withVersion(
        { project: await this.projectId(), responsible: responsibleUserId },
        row.row_version
      )
    );
  }

  async tryAssignEquipment(row: EquipmentRow, responsibleUserId: string): Promise<RawResponse> {
    return this.raw(
      "POST",
      `${EQUIPMENT_API}/equipment/${row.id}/assign/`,
      this.withVersion(
        { project: await this.projectId(), responsible: responsibleUserId },
        row.row_version
      )
    );
  }

  returnEquipment(row: EquipmentRow): Promise<AssignmentRow> {
    return this.post<AssignmentRow>(
      `${EQUIPMENT_API}/equipment/${row.id}/return/`,
      this.withVersion({}, row.row_version)
    );
  }

  logUsage(equipmentId: string, overrides: Record<string, unknown> = {}): Promise<UsageLogRow> {
    return this.post<UsageLogRow>(`${EQUIPMENT_API}/usage-logs/`, {
      equipment: equipmentId,
      date: isoDate(0),
      hours: "8",
      ...overrides,
    });
  }

  tryLogUsage(equipmentId: string, overrides: Record<string, unknown>): Promise<RawResponse> {
    return this.raw("POST", `${EQUIPMENT_API}/usage-logs/`, {
      equipment: equipmentId,
      date: isoDate(0),
      ...overrides,
    });
  }

  createMaintenanceRecord(
    equipmentId: string,
    kind = "preventive"
  ): Promise<MaintenanceRecordRow> {
    return this.post<MaintenanceRecordRow>(`${EQUIPMENT_API}/maintenance-records/`, {
      equipment: equipmentId,
      kind,
    });
  }

  scheduleMaintenance(row: MaintenanceRecordRow, scheduledAt: string): Promise<MaintenanceRecordRow> {
    return this.post<MaintenanceRecordRow>(
      `${EQUIPMENT_API}/maintenance-records/${row.id}/schedule/`,
      this.withVersion({ scheduled_at: scheduledAt }, row.row_version)
    );
  }

  startMaintenance(row: MaintenanceRecordRow): Promise<MaintenanceRecordRow> {
    return this.post<MaintenanceRecordRow>(
      `${EQUIPMENT_API}/maintenance-records/${row.id}/start/`,
      this.withVersion({}, row.row_version)
    );
  }

  completeMaintenance(row: MaintenanceRecordRow): Promise<MaintenanceRecordRow> {
    return this.post<MaintenanceRecordRow>(
      `${EQUIPMENT_API}/maintenance-records/${row.id}/complete/`,
      this.withVersion({ cost: "150.00", notes: "e2e: анҷом" }, row.row_version)
    );
  }

  // --- WebSocket ticket ---------------------------------------------------------

  /** Ticket-и якдафъаинаи WS (роҳи бе-токен — токен ба query/log намеравад). */
  async wsTicket(): Promise<string> {
    const body = await this.post<{ ticket: string }>(`${API}/notifications/ws-ticket/`, {});
    return body.ticket;
  }

  // --- тозакунӣ -----------------------------------------------------------------

  /**
   * Тозакунӣ ба ТАРТИБИ БАРЪАКС: таҷҳизот -> мавод -> таъминкунандагон.
   *
   * Ҳуҷҷатҳо (PR/PO/GRN/ҳаракатҳо) таърихи ledger-анд ва бо мақсад нест
   * карда намешаванд — онҳо бо рақами беназири run-marker аз ҳамдигар ҷудо
   * мемонанд. Хатоҳо фурӯ бурда мешаванд — тозакунӣ ҳеҷ гоҳ набояд тестро
   * аз кор андозад.
   */
  async cleanup(): Promise<void> {
    for (const id of [...this.createdEquipment].reverse()) {
      await this.quiet(async () => {
        await this.raw("DELETE", `${EQUIPMENT_API}/equipment/${id}/`, {
          expected_version: await this.versionOf(`${EQUIPMENT_API}/equipment/${id}/`),
        });
      });
    }
    for (const id of [...this.createdMaterials].reverse()) {
      await this.quiet(async () => {
        const version = await this.versionOf(`${WAREHOUSE_API}/materials/${id}/`);
        await this.raw("POST", `${WAREHOUSE_API}/materials/${id}/archive/`, {
          expected_version: version,
        });
      });
    }
    for (const id of [...this.createdSuppliers].reverse()) {
      await this.quiet(async () => {
        // approved аввал suspended мешавад (archive аз ҳолатҳои фаъол манъ аст).
        const detail = await this.raw("GET", `${PROCUREMENT_API}/suppliers/${id}/`);
        if (!detail.ok || detail.json === null) return;
        let version = detail.json["row_version"] as number;
        if (detail.json["status"] === "approved") {
          const suspended = await this.raw("POST", `${PROCUREMENT_API}/suppliers/${id}/suspend/`, {
            expected_version: version,
            reason: "e2e cleanup",
          });
          if (suspended.ok && suspended.json !== null) {
            version = suspended.json["row_version"] as number;
          }
        }
        await this.raw("POST", `${PROCUREMENT_API}/suppliers/${id}/archive/`, {
          expected_version: version,
          reason: "e2e cleanup",
        });
      });
    }
  }

  private async versionOf(detailPath: string): Promise<number> {
    const detail = await this.raw("GET", detailPath);
    const version = detail.json?.["row_version"];
    if (typeof version !== "number") throw new Error(`row_version ёфт нашуд: ${detailPath}`);
    return version;
  }

  private async quiet(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch {
      /* тозакунӣ ҳеҷ гоҳ набояд тестро аз кор андозад */
    }
  }
}

// --- ёридиҳандаҳои UI ---------------------------------------------------------

/**
 * Сарлавҳаи `<h1>`-и модул — аломати боэътимоди омодагии саҳифа.
 * Ҳар се модули Phase 6 PageHeader-е доранд, ки маҳз як `<h1>` render мекунад
 * (`features/<модул>/shared`). Ҳамон қоидаи `constructionHeading`.
 */
export function p6Heading(page: Page): Locator {
  return page.getByRole("heading", { level: 1 });
}

/** Кушодани саҳифаи Phase 6 ва интизори сарлавҳаи воқеӣ. */
export async function gotoP6(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(p6Heading(page).first()).toBeVisible();
}

/**
 * Кушодани саҳифа ва интизори ҶАВОБИ ВОҚЕИИ GET ба бахши API — исботи он,
 * ки саҳифа маълумоти зинда гирифт, на placeholder.
 */
export async function gotoP6WithData(page: Page, path: string, apiFragment: string): Promise<void> {
  const answered = page.waitForResponse(
    (response) =>
      response.url().includes(apiFragment) &&
      response.request().method() === "GET" &&
      response.ok()
  );
  await page.goto(path);
  await answered;
  await expect(p6Heading(page).first()).toBeVisible();
}

/**
 * Амали mutation-ро дар UI иҷро мекунад ва ҶАВОБИ ВОҚЕИИ онро бармегардонад —
 * аввал худи ҷавоб дида мешавад, то фарқи «дархост нарафт»-ро аз «навигатсия
 * дер кашид» дид (ҳамон қоидаи `constructionMutation`).
 */
export async function p6Mutation(
  page: Page,
  action: () => Promise<void>,
  apiFragment: string
): Promise<{ status: number; body: string }> {
  const answered = page.waitForResponse(
    (response) => response.url().includes(apiFragment) && response.request().method() !== "GET"
  );
  await action();
  const response = await answered;
  return { status: response.status(), body: await response.text() };
}

// --- фикстураҳо ---------------------------------------------------------------

export interface Phase6WorkerFixtures {
  /** Клиенти Phase 6 бо сессияи ҷудогона (маълумоти тестӣ, тасдиқи дуюм). */
  p6: Phase6Api;
}

/**
 * `test`-и тамдидшуда: ҳамаи фикстураҳои мавҷуда (`authedPage`, `session`,
 * `backend`) кор мекунанд; `p6` илова мешавад. `fixtures.ts` ДАСТ НАХӮРДА мемонад.
 */
export const test = base.extend<Record<never, never>, Phase6WorkerFixtures>({
  p6: [
    async ({ playwright }, use, workerInfo) => {
      const request = await playwright.request.newContext({
        baseURL: workerInfo.project.use.baseURL,
      });
      const api = await Phase6Api.connect(request);
      await use(api);
      await api.cleanup();
      await request.dispose();
    },
    { scope: "worker" },
  ],
});

export { expect } from "@playwright/test";
