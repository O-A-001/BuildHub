// Ёварони тестии домени банд.
//
// *** ЧАРО `createCrmApi` БО HTTP-и СОХТА, НА ОБЪЕКТИ ДАСТӢ ***
// Агар тест `client.crm.reservations`-ро ҳамчун объекти оддии mock медод, вай
// қисми муҳимтарини қарордодро НАМЕСАНҶИД: роҳи воқеӣ (`/reservations/holds/`,
// на `/crm/reservations/holds/`), шакли бадан ва мавҷудияти
// `expected_version`. Ин ҷо API-и ҲАҚИҚӢ сохта мешавад ва танҳо сарҳади шабака
// (`CrmHttp`) иваз мегардад — маҳз ҳамон ҷое, ки иваз кардан ҷоиз аст.
//
// Ҳар даъват сабт мешавад, бинобар ин тест метавонад бигӯяд: «маҳз ЯК POST
// рафт ва бадани он ҳамин буд».

import { vi } from "vitest";
import { createCrmApi, type CrmHttp } from "@buildhub/api-client";
import type {
  ContactRef,
  Paginated,
  ReservationAllowedActions,
  ReservationDetail,
  ReservationListItem,
  ReservationStatusHistoryEntry,
  UnitDetail,
  UnitListItem,
} from "@buildhub/types";

/** Параметрҳои query чунон ки `ApiClient` онҳоро медиҳад. */
export type TestQueryParams = Record<string, string | number | boolean | undefined | null>;

export interface RecordedCall {
  path: string;
  params?: TestQueryParams | undefined;
  body?: unknown;
}

export interface HttpRecorder {
  getList: RecordedCall[];
  get: RecordedCall[];
  post: RecordedCall[];
  patch: RecordedCall[];
}

/** Роҳкунандаҳо: роҳ -> ҷавоб. Роҳи номаълум хатои возеҳ медиҳад. */
export interface CrmHttpRoutes {
  getList?: (path: string, params?: TestQueryParams) => Promise<unknown> | undefined;
  get?: (path: string, params?: TestQueryParams) => Promise<unknown> | undefined;
  post?: (path: string, body: unknown) => Promise<unknown> | undefined;
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

/** Луғатҳои CRM — ҳамон enum-ҳое, ки домени банд лозим дорад. */
export const META_ENUMS = {
  enums: {
    ReservationStatus: [
      { value: "draft", label: "Лоиҳа" },
      { value: "pending", label: "Интизори тасдиқ" },
      { value: "active", label: "Фаъол" },
      { value: "confirmed", label: "Тасдиқшуда" },
      { value: "expired", label: "Мӯҳлаташ гузашт" },
      { value: "cancelled", label: "Бекоршуда" },
      { value: "released", label: "Озодшуда" },
    ],
    ReservationType: [
      { value: "soft_hold", label: "Банди муваққатӣ" },
      { value: "confirmed_reservation", label: "Банди тасдиқшуда" },
    ],
    DepositStatus: [
      { value: "not_required", label: "Лозим нест" },
      { value: "pending", label: "Интизор" },
      { value: "externally_confirmed", label: "Дар система тасдиқ шуд" },
      { value: "waived", label: "Бахшида шуд" },
    ],
    CRMHistorySource: [
      { value: "manual", label: "Дастӣ" },
      { value: "system", label: "Системавӣ" },
    ],
  },
};

const DICTIONARY_PATHS = [
  "/crm/lead-sources/",
  "/crm/deal-stages/",
  "/crm/lost-reasons/",
  "/crm/activity-types/",
  "/crm/sales-teams/",
];

/**
 * `CrmHttp`-и сохта.
 *
 * Ду cast дар ин ҷо ҳастанд ва танҳо ин ҷо будани онҳо қасдан аст: `CrmHttp`
 * generic (`getList<T>`) мебошад, ва дубли шабака навъи `T`-ро дониста
 * наметавонад — маҳз ҳамин сарҳади байни маълумоти хоми шабака ва типҳо аст.
 */
export function makeCrmHttp(routes: CrmHttpRoutes = {}): {
  http: CrmHttp;
  crm: ReturnType<typeof createCrmApi>;
  calls: HttpRecorder;
} {
  const calls: HttpRecorder = { getList: [], get: [], post: [], patch: [] };

  const unknownPath = (method: string, path: string): Promise<never> =>
    Promise.reject(new Error(`Роҳи ғайричашмдошт дар тест: ${method} ${path}`));

  const http: CrmHttp = {
    getList: <T,>(path: string, params?: TestQueryParams): Promise<Paginated<T>> => {
      calls.getList.push({ path, params });
      if (DICTIONARY_PATHS.includes(path)) {
        return Promise.resolve(paginated<T>([]));
      }
      const answer = routes.getList?.(path, params);
      if (answer === undefined) return unknownPath("GET(list)", path);
      return answer as Promise<Paginated<T>>;
    },
    get: <T,>(path: string, params?: TestQueryParams): Promise<T> => {
      calls.get.push({ path, params });
      if (path === "/crm/meta/enums/") return Promise.resolve(META_ENUMS as unknown as T);
      if (path === "/crm/meta/statuses/") {
        return Promise.resolve({ statuses: {} } as unknown as T);
      }
      const answer = routes.get?.(path, params);
      if (answer === undefined) return unknownPath("GET", path);
      return answer as Promise<T>;
    },
    post: <T,>(path: string, body?: unknown): Promise<T> => {
      calls.post.push({ path, body });
      const answer = routes.post?.(path, body);
      if (answer === undefined) return unknownPath("POST", path);
      return answer as Promise<T>;
    },
    patch: <T,>(path: string, body: unknown): Promise<T> => {
      calls.patch.push({ path, body });
      return unknownPath("PATCH", path);
    },
    del: (path: string): Promise<void> => unknownPath("DELETE", path),
    upload: <T,>(path: string): Promise<T> => unknownPath("UPLOAD", path),
    withVersion: <T extends object>(body: T, expectedVersion: number) => ({
      ...body,
      expected_version: expectedVersion,
    }),
  };

  return { http, crm: createCrmApi(http), calls };
}

// --- сохторҳои домен ---------------------------------------------------------

// Мӯҳлати default-и hold бояд ҲАМЕША дар оянда бошад: агар сана статикӣ монад,
// пас аз гузаштани он countdown фавран "гузашт" мешавад, `onLocalExpiry`
// refetch-и доимӣ месозад ва тугмаҳо дар ҳолати loading хомӯш мемонанд —
// тестҳо ба соати воқеӣ вобаста мешуданд. Барои ҳамин 12 соат аз ҳозир.
const FUTURE_HOLD_EXPIRES_AT = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

export function makeReservationListItem(
  overrides: Partial<ReservationListItem> = {}
): ReservationListItem {
  return {
    id: "r-1",
    reservation_number: "RES-2026-000001",
    status: "active",
    reservation_type: "soft_hold",
    unit: "u-1",
    unit_number: "101",
    project_name: "Tower A",
    contact: "c-1",
    contact_name: "Карим Раҳимов",
    lead: null,
    opportunity: null,
    assigned_to: "user-1",
    agent_name: "Собир Ализода",
    hold_started_at: "2026-07-28T08:00:00Z",
    hold_expires_at: FUTURE_HOLD_EXPIRES_AT,
    confirmed_at: null,
    currency: "TJS",
    final_price_snapshot: "450000.00",
    created_at: "2026-07-28T08:00:00Z",
    updated_at: "2026-07-28T08:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

export function makeReservationDetail(
  overrides: Partial<ReservationDetail> = {}
): ReservationDetail {
  return {
    id: "r-1",
    reservation_number: "RES-2026-000001",
    status: "active",
    reservation_type: "soft_hold",
    unit: "u-1",
    contact: "c-1",
    lead: null,
    opportunity: null,
    hold_started_at: "2026-07-28T08:00:00Z",
    hold_expires_at: FUTURE_HOLD_EXPIRES_AT,
    confirmed_at: null,
    cancelled_at: null,
    expired_at: null,
    released_at: null,
    currency: "TJS",
    base_price_snapshot: "500000.00",
    discount_snapshot: "50000.00",
    final_price_snapshot: "450000.00",
    price_snapshot: {
      currency: "TJS",
      base_price: "500000.00",
      final_price: "450000.00",
      unit_row_version: 7,
      captured_at: "2026-07-28T08:00:00Z",
    },
    deposit_required: false,
    deposit_amount: null,
    deposit_status: "not_required",
    customer_comment: "",
    internal_note: "",
    reason: "",
    assigned_to: "user-1",
    approved_by: null,
    expected_unit_version: 7,
    created_by: "user-1",
    updated_by: "user-1",
    created_at: "2026-07-28T08:00:00Z",
    updated_at: "2026-07-28T08:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

export function makeAllowedActions(
  overrides: Partial<ReservationAllowedActions> = {}
): ReservationAllowedActions {
  return {
    reservation_id: "r-1",
    status: "active",
    row_version: 3,
    hold_expires_at: FUTURE_HOLD_EXPIRES_AT,
    is_expired: false,
    is_active_hold: true,
    actions: ["view", "confirm", "extend", "cancel", "release"],
    allowed_actions: [
      { action: "view", requires_reason: false, required_permission: "reservation.view" },
      { action: "confirm", requires_reason: false, required_permission: "reservation.confirm" },
      { action: "extend", requires_reason: false, required_permission: "reservation.extend" },
      { action: "cancel", requires_reason: true, required_permission: "reservation.cancel" },
      { action: "release", requires_reason: true, required_permission: "reservation.release" },
    ],
    ...overrides,
  };
}

export function makeHistoryEntry(
  overrides: Partial<ReservationStatusHistoryEntry> = {}
): ReservationStatusHistoryEntry {
  return {
    id: "h-1",
    reservation: "r-1",
    from_status: "",
    to_status: "active",
    reason: "",
    source: "manual",
    metadata: {},
    actor_role: "sales_agent",
    version_before: null,
    version_after: 1,
    changed_by: "user-1",
    created_at: "2026-07-28T08:00:00Z",
    ...overrides,
  };
}

export function makeContactRef(overrides: Partial<ContactRef> = {}): ContactRef {
  return { id: "c-1", display_name: "Карим Раҳимов", contact_type: "individual", ...overrides };
}

export function makeUnitListItem(overrides: Partial<UnitListItem> = {}): UnitListItem {
  return {
    id: "u-1",
    project: "p-1",
    building: "b-1",
    block: null,
    entrance: null,
    floor: null,
    unit_type: null,
    number: "101",
    label: "Хонаи 101",
    internal_code: "",
    status: "available",
    rooms: 3,
    bedrooms: 2,
    floor_number: 4,
    total_area: "72.50",
    finishing_type: "",
    view_type: "",
    currency: "TJS",
    price_per_m2: null,
    base_price: "500000.00",
    discount_amount: "50000.00",
    final_price: "450000.00",
    current_price: "450000.00",
    is_featured: false,
    is_public: true,
    availability_date: null,
    reservation_expires_at: null,
    is_active: true,
    archived_at: null,
    position: 1,
    sort_order: 1,
    row_version: 7,
    ...overrides,
  };
}

export function makeUnitDetail(overrides: Partial<UnitDetail> = {}): UnitDetail {
  return {
    id: "u-1",
    number: "101",
    code: "TWR-A-101",
    label: "Хонаи 101",
    internal_code: "",
    cadastral_number: "",
    external_reference: "",
    project: "p-1",
    building: "b-1",
    block: null,
    entrance: null,
    floor: null,
    unit_type: null,
    floor_number: 4,
    status: "available",
    blocked_reason: "",
    rooms: 3,
    bedrooms: 2,
    bathrooms: 1,
    balconies_count: 1,
    total_area: "72.50",
    living_area: null,
    kitchen_area: null,
    balcony_area: null,
    terrace_area: null,
    commercial_area: null,
    weighted_area: null,
    land_area: null,
    ceiling_height: null,
    orientation: "",
    view: "",
    finishing_type: "",
    condition: "",
    view_type: "",
    is_furnished: false,
    is_corner: false,
    is_duplex: false,
    is_accessible: false,
    is_featured: false,
    is_public: true,
    availability_date: null,
    reservation_expires_at: null,
    sales_note: "",
    currency: "TJS",
    pricing_area_type: "total",
    price_per_m2: null,
    base_price: "500000.00",
    discount_type: "fixed",
    discount_value: "50000.00",
    discount_percent: "0.00",
    discount_amount: "50000.00",
    final_price: "450000.00",
    current_price: "450000.00",
    price_locked_until: null,
    price_note: "",
    cover_image: null,
    position: 1,
    sort_order: 1,
    is_active: true,
    archived_at: null,
    created_by: null,
    updated_by: null,
    created_at: "2026-07-01T08:00:00Z",
    updated_at: "2026-07-01T08:00:00Z",
    row_version: 7,
    ...overrides,
  };
}

/** Ваъдаи идорашаванда — барои санҷиши ҳолати «боркунӣ». */
export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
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

/** Дублҳои методҳои Phase 1-2, ки саҳифаҳои банд лозим доранд. */
export function legacyStubs(overrides: {
  listUnits?: () => Promise<Paginated<UnitListItem>>;
  getUnit?: () => Promise<UnitDetail>;
} = {}) {
  return {
    listUnits: vi.fn(overrides.listUnits ?? (() => Promise.resolve(paginated([makeUnitListItem()])))),
    getUnit: vi.fn(overrides.getUnit ?? (() => Promise.resolve(makeUnitDetail()))),
    projects: vi.fn(() => Promise.resolve(paginated([]))),
    memberships: vi.fn(() => Promise.resolve(paginated([]))),
  };
}
