// Дублҳои `@buildhub/auth` ва `ApiClient` барои тестҳо.
//
// ҚОИДА: ҳеҷ як тест ба шабака намеравад. `useAuth()` mock карда мешавад ва
// `client` танҳо ҳамон методҳоеро дорад, ки худи тест интизор аст — агар
// компонент методи дигарро даъват кунад, тест бо хатои возеҳ меафтад, на бо
// дархости воқеӣ.

import type { ApiClient } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type {
  AllowedActions,
  AllowedStatusTransition,
  Building,
  Paginated,
  Project,
  Unit,
  UnitListItem,
  UnitPriceHistory,
  UnitStatus,
  UnitStatusHistory,
} from "@buildhub/types";

/** Ҷавоби саҳифабандишуда (`Paginated<T>`) аз рӯи рӯйхати сатрҳо. */
export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

/** Танҳо методҳои оммавии `ApiClient` — ҳамааш ихтиёрӣ. */
export type ClientStub = Partial<ApiClient>;

export interface AuthStubOptions {
  client?: ClientStub;
  /** Рамзҳои иҷозат, ки `hasPermission` `true` бармегардонад. */
  permissions?: readonly string[];
  hasPermission?: (code: string) => boolean;
}

/**
 * `AuthState`-и сохта. `client` ба `ApiClient` cast мешавад, зеро `ApiClient`
 * майдонҳои private дорад ва объекти оддӣ ба он мувофиқ шуда наметавонад —
 * ин ягона ҷойест, ки cast лозим аст, ва он дар ҳамин ҷо ҷамъ шудааст.
 */
export function makeAuthState(options: AuthStubOptions = {}): AuthState {
  const { client = {}, permissions = [], hasPermission } = options;
  const granted = new Set(permissions);
  return {
    me: null,
    loading: false,
    // Пешфарз «ҳеҷ хато нест»: тесте, ки маҳз рафтори офлайн/сессияро месанҷад,
    // онро ОШКОРО иваз мекунад. Ҳамин тавр ҳар тести мавҷуда ҳамон ҳолати
    // «ҳама чиз хуб»-ро мебинад, ки пештар дошт.
    sessionError: null,
    companyId: "company-1",
    // Токен дар тест ҳамеша ҳаст: маҳз бе он realtime хомӯш мемонад, ва тесте,
    // ки ба пайвасти WS такя мекунад, бесадо аз кор мемонад.
    accessToken: () => "test-access-token",
    client: client as unknown as ApiClient,
    login: async () => undefined,
    adoptSession: () => {},
    selectCompany: async () => undefined,
    logout: async () => undefined,
    hasPermission: hasPermission ?? ((code: string) => granted.has(code)),
    refreshMe: async () => undefined,
  };
}

/** Ваъдае, ки тест худаш ҳал мекунад — барои санҷиши ҳолати «боркунӣ». */
export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

/**
 * Аргументҳои як даъвати мок.
 *
 * `vi.fn(() => …)` ҳамчун функсияи БЕ аргумент тип мешавад, бинобар ин
 * `mock.calls[0][1]` дар TypeScript хато медиҳад — ҳол он ки компонент
 * аргументҳоро воқеан медиҳад. Ин ёвар маҳз ҳамон ҷойро як маротиба cast
 * мекунад, то дар тестҳо `as unknown as …` пароканда нашавад.
 */
export function callArgs(
  mock: { mock: { calls: readonly unknown[][] } },
  index = 0
): unknown[] {
  return [...(mock.mock.calls[index] ?? [])];
}

export function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// --- сохторҳои домен ---------------------------------------------------------

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "p-1",
    name: "Tower A",
    code: "TWR-A",
    status: "active",
    project_type: "residential",
    city: "Dushanbe",
    currency: "TJS",
    is_active: true,
    archived_at: null,
    buildings_count: 3,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeBuilding(overrides: Partial<Building> = {}): Building {
  return {
    id: "b-1",
    project: "p-1",
    name: "Block A",
    code: "BLK-A",
    building_number: "1",
    status: "under_construction",
    construction_type: "monolithic",
    floors_above_ground: 12,
    is_active: true,
    archived_at: null,
    sort_order: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeStatusHistory(
  overrides: Partial<UnitStatusHistory> = {}
): UnitStatusHistory {
  return {
    id: "sh-1",
    unit: "u-1",
    from_status: "draft",
    to_status: "available",
    reason: "",
    source: "manual",
    metadata: {},
    actor_role: "owner",
    version_before: 1,
    version_after: 2,
    changed_by: null,
    created_at: "2026-02-01T10:00:00Z",
    ...overrides,
  };
}

export function makePriceHistory(overrides: Partial<UnitPriceHistory> = {}): UnitPriceHistory {
  return {
    id: "ph-1",
    unit: "u-1",
    currency: "TJS",
    old_price_per_m2: "6000.00",
    new_price_per_m2: "6620.69",
    old_base_price: "430000.00",
    new_base_price: "480000.00",
    old_discount_type: "none",
    new_discount_type: "none",
    old_discount_value: "0.00",
    new_discount_value: "0.00",
    old_discount_amount: "0.00",
    new_discount_amount: "20000.00",
    old_final_price: "430000.00",
    new_final_price: "460000.00",
    old_current_price: "430000.00",
    new_current_price: "460000.00",
    price_per_m2: "6620.69",
    discount_percent: "0.00",
    reason: "",
    source: "manual",
    metadata: {},
    actor_role: "owner",
    version_before: 6,
    version_after: 7,
    changed_by: null,
    created_at: "2026-02-02T10:00:00Z",
    ...overrides,
  };
}

/**
 * `UnitDetail`-и пурра. Ҳамаи майдонҳо ошкоро дода мешаванд, зеро API онҳоро
 * ҳамеша бармегардонад — дубли нопурра метавонад хатои воқеии UI-ро пинҳон
 * кунад (масалан `undefined` ба ҷои `""`).
 */
export function makeUnit(overrides: Partial<Unit> = {}): Unit {
  return {
    id: "u-1",
    number: "101",
    code: "A-101",
    label: "Corner",
    internal_code: "INT-101",
    cadastral_number: "",
    external_reference: "",
    project: "p-1",
    building: "b-1",
    block: null,
    entrance: null,
    floor: null,
    unit_type: null,
    floor_number: 1,
    status: "available",
    blocked_reason: "",
    rooms: 3,
    bedrooms: 2,
    bathrooms: 1,
    balconies_count: 1,
    total_area: "72.50",
    living_area: "40.00",
    kitchen_area: "12.00",
    balcony_area: "4.50",
    terrace_area: null,
    commercial_area: null,
    weighted_area: "70.00",
    land_area: null,
    ceiling_height: "2.80",
    orientation: "south",
    view: "park",
    finishing_type: "finished",
    condition: "new",
    view_type: "park",
    is_furnished: false,
    is_corner: true,
    is_duplex: false,
    is_accessible: false,
    is_featured: false,
    is_public: true,
    availability_date: null,
    reservation_expires_at: null,
    sales_note: "",
    currency: "TJS",
    pricing_area_type: "total",
    price_per_m2: "6620.69",
    base_price: "480000.00",
    discount_type: "none",
    discount_value: "0.00",
    discount_percent: "0.00",
    discount_amount: "20000.00",
    final_price: "460000.00",
    current_price: "460000.00",
    price_locked_until: null,
    price_note: "",
    cover_image: null,
    position: 1,
    sort_order: 1,
    is_active: true,
    archived_at: null,
    created_by: null,
    updated_by: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    row_version: 7,
    ...overrides,
  };
}

export function makeUnitListItem(overrides: Partial<UnitListItem> = {}): UnitListItem {
  // `UnitDetail` ҳамаи майдонҳои рӯйхатро дар бар мегирад — тавассути тағйирёбанда
  // мегузаронем, то TypeScript майдонҳои иловагиро хато нашуморад.
  const detail: UnitListItem = makeUnit();
  return { ...detail, ...overrides };
}

export function makeTransition(
  to_status: UnitStatus,
  requires_reason = false,
  required_permission: string | null = null
): AllowedStatusTransition {
  return { to_status, requires_reason, required_permission };
}

export function makeAllowedActions(overrides: Partial<AllowedActions> = {}): AllowedActions {
  return {
    unit_id: "u-1",
    status: "available",
    row_version: 7,
    price_locked: false,
    actions: ["view"],
    allowed_status_transitions: [],
    ...overrides,
  };
}
