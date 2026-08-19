// API-и додан/истеъмол/баргардонӣ/партови мавод (Phase 6.7).
//
// Флоу танҳо амалҳост: GET + POST, бе PATCH/DELETE (ниг. `_IssueDocViewSet`).
// Тасдиқ ҳамеша `warehouse.manage` аст (қарори идораи анбор), партов —
// `warehouse.adjust`.

import type { Paginated, UUID } from "@buildhub/types";
import type {
  MaterialConsumption,
  MaterialConsumptionCreateBody,
  MaterialConsumptionFilters,
  MaterialIssue,
  MaterialIssueCreateBody,
  MaterialIssueFilters,
  MaterialReturn,
  MaterialReturnCreateBody,
  MaterialReturnFilters,
  MaterialWaste,
  MaterialWasteCreateBody,
  MaterialWasteFilters,
} from "@buildhub/types/src/warehouse";
import { WAREHOUSE_ROOT, type WarehouseHttp } from "./http";

const ISSUES = `${WAREHOUSE_ROOT}material-issues/`;
const CONSUMPTIONS = `${WAREHOUSE_ROOT}material-consumptions/`;
const RETURNS = `${WAREHOUSE_ROOT}material-returns/`;
const WASTES = `${WAREHOUSE_ROOT}material-wastes/`;

/** Амали versioned-и бе payload — ҳамаи lifecycle-ҳои ин файл ҳаминанд.
 *
 * `idempotencyKey` аз ҳамин ҷо мегузарад: дар backend танҳо як қисми ин
 * амалҳо `@idempotent` доранд (`issue`, `receive`, `post`), боқимонда калид
 * намегиранд ва `undefined` мемонанд.
 */
function versionedAction<T>(http: WarehouseHttp, path: string) {
  return (id: UUID, action: string, expectedVersion: number, idempotencyKey?: string): Promise<T> =>
    http.post<T>(
      `${path}${id}/${action}/`,
      http.withVersion({}, expectedVersion),
      idempotencyKey
    );
}

export function createMaterialIssuesApi(http: WarehouseHttp) {
  const action = versionedAction<MaterialIssue>(http, ISSUES);
  return {
    list(params?: MaterialIssueFilters): Promise<Paginated<MaterialIssue>> {
      return http.getList<MaterialIssue>(ISSUES, { ...params });
    },
    get(id: UUID): Promise<MaterialIssue> {
      return http.get<MaterialIssue>(`${ISSUES}${id}/`);
    },
    create(body: MaterialIssueCreateBody, idempotencyKey?: string): Promise<MaterialIssue> {
      return http.post<MaterialIssue>(ISSUES, body, idempotencyKey);
    },
    /** draft -> requested. */
    submit(id: UUID, expectedVersion: number): Promise<MaterialIssue> {
      return action(id, "submit", expectedVersion);
    },
    /** Тасдиқ — `warehouse.manage`, на прораб (сӯрохи худтасдиқ мебуд). */
    approve(id: UUID, expectedVersion: number): Promise<MaterialIssue> {
      return action(id, "approve", expectedVersion);
    },
    /** Додани воқеӣ — ҳаракат месозад ва захираро кам мекунад. */
    issue(id: UUID, expectedVersion: number, idempotencyKey?: string): Promise<MaterialIssue> {
      return action(id, "issue", expectedVersion, idempotencyKey);
    },
    close(id: UUID, expectedVersion: number): Promise<MaterialIssue> {
      return action(id, "close", expectedVersion);
    },
  };
}

export function createMaterialConsumptionsApi(http: WarehouseHttp) {
  const action = versionedAction<MaterialConsumption>(http, CONSUMPTIONS);
  return {
    list(params?: MaterialConsumptionFilters): Promise<Paginated<MaterialConsumption>> {
      return http.getList<MaterialConsumption>(CONSUMPTIONS, { ...params });
    },
    get(id: UUID): Promise<MaterialConsumption> {
      return http.get<MaterialConsumption>(`${CONSUMPTIONS}${id}/`);
    },
    /** Истеъмол аз миқдори додашуда зиёд шуда наметавонад (422). */
    create(
      body: MaterialConsumptionCreateBody,
      idempotencyKey?: string
    ): Promise<MaterialConsumption> {
      return http.post<MaterialConsumption>(CONSUMPTIONS, body, idempotencyKey);
    },
    submit(id: UUID, expectedVersion: number): Promise<MaterialConsumption> {
      return action(id, "submit", expectedVersion);
    },
    approve(id: UUID, expectedVersion: number): Promise<MaterialConsumption> {
      return action(id, "approve", expectedVersion);
    },
  };
}

export function createMaterialReturnsApi(http: WarehouseHttp) {
  const action = versionedAction<MaterialReturn>(http, RETURNS);
  return {
    list(params?: MaterialReturnFilters): Promise<Paginated<MaterialReturn>> {
      return http.getList<MaterialReturn>(RETURNS, { ...params });
    },
    get(id: UUID): Promise<MaterialReturn> {
      return http.get<MaterialReturn>(`${RETURNS}${id}/`);
    },
    create(body: MaterialReturnCreateBody, idempotencyKey?: string): Promise<MaterialReturn> {
      return http.post<MaterialReturn>(RETURNS, body, idempotencyKey);
    },
    approve(id: UUID, expectedVersion: number): Promise<MaterialReturn> {
      return action(id, "approve", expectedVersion);
    },
    /** Қабули баргардонӣ — мол ба анбор МЕДАРОЯД (`warehouse.receive`). */
    receive(id: UUID, expectedVersion: number, idempotencyKey?: string): Promise<MaterialReturn> {
      return action(id, "receive", expectedVersion, idempotencyKey);
    },
  };
}

export function createMaterialWastesApi(http: WarehouseHttp) {
  const action = versionedAction<MaterialWaste>(http, WASTES);
  return {
    list(params?: MaterialWasteFilters): Promise<Paginated<MaterialWaste>> {
      return http.getList<MaterialWaste>(WASTES, { ...params });
    },
    get(id: UUID): Promise<MaterialWaste> {
      return http.get<MaterialWaste>(`${WASTES}${id}/`);
    },
    /** Партов — дараҷаи хатари ислоҳи захира (`warehouse.adjust`). */
    create(body: MaterialWasteCreateBody, idempotencyKey?: string): Promise<MaterialWaste> {
      return http.post<MaterialWaste>(WASTES, body, idempotencyKey);
    },
    approve(id: UUID, expectedVersion: number): Promise<MaterialWaste> {
      return action(id, "approve", expectedVersion);
    },
    post(id: UUID, expectedVersion: number, idempotencyKey?: string): Promise<MaterialWaste> {
      return action(id, "post", expectedVersion, idempotencyKey);
    },
  };
}

export type MaterialIssuesApi = ReturnType<typeof createMaterialIssuesApi>;
export type MaterialConsumptionsApi = ReturnType<typeof createMaterialConsumptionsApi>;
export type MaterialReturnsApi = ReturnType<typeof createMaterialReturnsApi>;
export type MaterialWastesApi = ReturnType<typeof createMaterialWastesApi>;
