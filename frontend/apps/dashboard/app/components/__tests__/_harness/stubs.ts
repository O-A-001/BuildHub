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
  Paginated,
  Project,
  Unit,
  UnitListItem,
  UnitStatus,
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
    companyId: "company-1",
    client: client as unknown as ApiClient,
    login: async () => undefined,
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

export function makeUnit(overrides: Partial<Unit> = {}): Unit {
  return {
    id: "u-1",
    project: "p-1",
    building: "b-1",
    block: null,
    entrance: null,
    floor: null,
    unit_type: null,
    number: "101",
    label: "Corner",
    status: "available",
    rooms: 3,
    floor_number: 1,
    total_area: "72.50",
    currency: "TJS",
    base_price: "480000.00",
    current_price: "460000.00",
    is_active: true,
    archived_at: null,
    position: 1,
    sort_order: 1,
    row_version: 7,
    ...overrides,
  };
}

export function makeUnitListItem(overrides: Partial<UnitListItem> = {}): UnitListItem {
  return { ...makeUnit(), ...overrides };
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
