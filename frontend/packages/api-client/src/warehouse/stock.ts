// API-и ядрои захира (Phase 6.4): анборҳо, ҷойгирҳо, баланс, ҳаракатҳо,
// интиқол, банд, барӯйхатгирӣ.
//
// *** БАЛАНС ТАНҲО ХОНИШ ***
// `stockItems` танҳо list/get дорад — ҳар роҳи навишт маънои «ислоҳи бе
// ҳуҷҷат»-ро медошт (405 дар backend).

import type { Paginated, UUID } from "@buildhub/types";
import type {
  StockCount,
  StockCountCreateBody,
  StockCountFilters,
  StockCountSubmitBody,
  StockItem,
  StockItemFilters,
  StockMovement,
  StockMovementCreateBody,
  StockMovementFilters,
  StockMovementReverseBody,
  StockReservation,
  StockReservationCreateBody,
  StockReservationFilters,
  StockTransferBody,
  Warehouse,
  WarehouseCreateBody,
  WarehouseFilters,
  WarehouseLocation,
  WarehouseLocationCreateBody,
  WarehouseLocationFilters,
  WarehouseLocationUpdateBody,
  WarehouseUpdateBody,
} from "@buildhub/types/src/warehouse";
import { WAREHOUSE_ROOT, type WarehouseHttp } from "./http";

const WAREHOUSES = `${WAREHOUSE_ROOT}warehouses/`;
const LOCATIONS = `${WAREHOUSE_ROOT}locations/`;
const STOCK_ITEMS = `${WAREHOUSE_ROOT}stock-items/`;
const MOVEMENTS = `${WAREHOUSE_ROOT}movements/`;
const TRANSFERS = `${WAREHOUSE_ROOT}transfers/`;
const RESERVATIONS = `${WAREHOUSE_ROOT}reservations/`;
const COUNTS = `${WAREHOUSE_ROOT}stock-counts/`;

export function createWarehousesApi(http: WarehouseHttp) {
  return {
    list(params?: WarehouseFilters): Promise<Paginated<Warehouse>> {
      return http.getList<Warehouse>(WAREHOUSES, { ...params });
    },
    get(id: UUID): Promise<Warehouse> {
      return http.get<Warehouse>(`${WAREHOUSES}${id}/`);
    },
    create(body: WarehouseCreateBody): Promise<Warehouse> {
      return http.post<Warehouse>(WAREHOUSES, body);
    },
    update(id: UUID, body: WarehouseUpdateBody, expectedVersion: number): Promise<Warehouse> {
      return http.patch<Warehouse>(`${WAREHOUSES}${id}/`, http.withVersion(body, expectedVersion));
    },
    /** Анбори дорои захира ҳазф намешавад — 409. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${WAREHOUSES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createWarehouseLocationsApi(http: WarehouseHttp) {
  return {
    list(params?: WarehouseLocationFilters): Promise<Paginated<WarehouseLocation>> {
      return http.getList<WarehouseLocation>(LOCATIONS, { ...params });
    },
    get(id: UUID): Promise<WarehouseLocation> {
      return http.get<WarehouseLocation>(`${LOCATIONS}${id}/`);
    },
    create(body: WarehouseLocationCreateBody): Promise<WarehouseLocation> {
      return http.post<WarehouseLocation>(LOCATIONS, body);
    },
    update(
      id: UUID,
      body: WarehouseLocationUpdateBody,
      expectedVersion: number
    ): Promise<WarehouseLocation> {
      return http.patch<WarehouseLocation>(
        `${LOCATIONS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${LOCATIONS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createStockItemsApi(http: WarehouseHttp) {
  return {
    list(params?: StockItemFilters): Promise<Paginated<StockItem>> {
      return http.getList<StockItem>(STOCK_ITEMS, { ...params });
    },
    get(id: UUID): Promise<StockItem> {
      return http.get<StockItem>(`${STOCK_ITEMS}${id}/`);
    },
  };
}

export function createStockMovementsApi(http: WarehouseHttp) {
  return {
    list(params?: StockMovementFilters): Promise<Paginated<StockMovement>> {
      return http.getList<StockMovement>(MOVEMENTS, { ...params });
    },

    get(id: UUID): Promise<StockMovement> {
      return http.get<StockMovement>(`${MOVEMENTS}${id}/`);
    },

    /** Draft месозад; иҷозат аз НАВЪи ҳаракат вобаста аст. */
    create(body: StockMovementCreateBody, idempotencyKey?: string): Promise<StockMovement> {
      return http.post<StockMovement>(MOVEMENTS, body, idempotencyKey);
    },

    /** Пост — балансро татбиқ мекунад (идемпотент дар backend). */
    post(id: UUID, expectedVersion: number, idempotencyKey?: string): Promise<StockMovement> {
      return http.post<StockMovement>(
        `${MOVEMENTS}${id}/post/`,
        http.withVersion({}, expectedVersion),
        idempotencyKey
      );
    },

    /** Reversal — сабаб ҳатмист; ҷавоб ҲУҶҶАТИ НАВи reversal аст. */
    reverse(
      id: UUID,
      body: StockMovementReverseBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<StockMovement> {
      return http.post<StockMovement>(
        `${MOVEMENTS}${id}/reverse/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
      );
    },

    cancel(id: UUID, expectedVersion: number): Promise<StockMovement> {
      return http.post<StockMovement>(
        `${MOVEMENTS}${id}/cancel/`,
        http.withVersion({}, expectedVersion)
      );
    },
  };
}

export function createStockTransfersApi(http: WarehouseHttp) {
  return {
    /**
     * `POST /warehouse/transfers/` — transfer_out + transfer_in дар ЯК
     * transaction; ҷавоб ҲАРДУ ҳаракатро бармегардонад (201).
     */
    create(body: StockTransferBody, idempotencyKey?: string): Promise<StockMovement[]> {
      // Интиқол ДУ ҳаракат месозад — такрори бе калид молро ду бор мекӯчонд.
      return http.post<StockMovement[]>(TRANSFERS, body, idempotencyKey);
    },
  };
}

export function createStockReservationsApi(http: WarehouseHttp) {
  return {
    list(params?: StockReservationFilters): Promise<Paginated<StockReservation>> {
      return http.getList<StockReservation>(RESERVATIONS, { ...params });
    },
    get(id: UUID): Promise<StockReservation> {
      return http.get<StockReservation>(`${RESERVATIONS}${id}/`);
    },
    create(
      body: StockReservationCreateBody,
      idempotencyKey?: string
    ): Promise<StockReservation> {
      return http.post<StockReservation>(RESERVATIONS, body, idempotencyKey);
    },
    /** Озод кардани банд — бе бадан (view payload намехонад). */
    release(id: UUID): Promise<StockReservation> {
      return http.post<StockReservation>(`${RESERVATIONS}${id}/release/`, {});
    },
    /** Истеъмоли банд — ҷавоб ҲАРАКАТи сохташуда аст, на банд. */
    consume(id: UUID): Promise<StockMovement> {
      return http.post<StockMovement>(`${RESERVATIONS}${id}/consume/`, {});
    },
  };
}

export function createStockCountsApi(http: WarehouseHttp) {
  // Танҳо `post` дар backend `@idempotent` дорад; `start`/`approve`/`cancel`
  // калид намегиранд ва `undefined` мемонанд.
  const versionedAction = (id: UUID, action: string) => {
    return (expectedVersion: number, idempotencyKey?: string): Promise<StockCount> =>
      http.post<StockCount>(
        `${COUNTS}${id}/${action}/`,
        http.withVersion({}, expectedVersion),
        idempotencyKey
      );
  };

  return {
    list(params?: StockCountFilters): Promise<Paginated<StockCount>> {
      return http.getList<StockCount>(COUNTS, { ...params });
    },
    get(id: UUID): Promise<StockCount> {
      return http.get<StockCount>(`${COUNTS}${id}/`);
    },
    /** Танҳо анбор — snapshot-ро сервер мегирад. */
    create(body: StockCountCreateBody, idempotencyKey?: string): Promise<StockCount> {
      return http.post<StockCount>(COUNTS, body, idempotencyKey);
    },
    start(id: UUID, expectedVersion: number): Promise<StockCount> {
      return versionedAction(id, "start")(expectedVersion);
    },
    /** Пешниҳоди шумориш — сифр ИҶОЗАТ аст («воқеан 0»). */
    submit(id: UUID, body: StockCountSubmitBody, expectedVersion: number): Promise<StockCount> {
      return http.post<StockCount>(
        `${COUNTS}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },
    approve(id: UUID, expectedVersion: number): Promise<StockCount> {
      return versionedAction(id, "approve")(expectedVersion);
    },
    /** Пост — фарқиятҳо ҳамчун adjustment-ҳо ба ledger мераванд. */
    post(id: UUID, expectedVersion: number, idempotencyKey?: string): Promise<StockCount> {
      return versionedAction(id, "post")(expectedVersion, idempotencyKey);
    },
    cancel(id: UUID, expectedVersion: number): Promise<StockCount> {
      return versionedAction(id, "cancel")(expectedVersion);
    },
  };
}

export type WarehousesApi = ReturnType<typeof createWarehousesApi>;
export type WarehouseLocationsApi = ReturnType<typeof createWarehouseLocationsApi>;
export type StockItemsApi = ReturnType<typeof createStockItemsApi>;
export type StockMovementsApi = ReturnType<typeof createStockMovementsApi>;
export type StockTransfersApi = ReturnType<typeof createStockTransfersApi>;
export type StockReservationsApi = ReturnType<typeof createStockReservationsApi>;
export type StockCountsApi = ReturnType<typeof createStockCountsApi>;
