// API-и қабули мол (Phase 6.6 — GRN): қабул, санҷиш, баргардонӣ ба
// таъминкунанда.
//
// Ҳуҷҷатҳо пас аз сохтан танҳо бо АМАЛҲО тағйир меёбанд — PATCH нест.

import type { Paginated, UUID } from "@buildhub/types";
import type {
  GoodsReceipt,
  GoodsReceiptCreateBody,
  GoodsReceiptFilters,
  GoodsReceiptInspectBody,
  GoodsReceiptReceiveBody,
  GoodsReceiptReverseBody,
  ReceivingInspection,
  ReceivingInspectionFilters,
  SupplierReturn,
  SupplierReturnCreateBody,
  SupplierReturnFilters,
} from "@buildhub/types/src/warehouse";
import { WAREHOUSE_ROOT, type WarehouseHttp } from "./http";

const RECEIPTS = `${WAREHOUSE_ROOT}goods-receipts/`;
const INSPECTIONS = `${WAREHOUSE_ROOT}receiving-inspections/`;
const RETURNS = `${WAREHOUSE_ROOT}supplier-returns/`;

export function createGoodsReceiptsApi(http: WarehouseHttp) {
  return {
    list(params?: GoodsReceiptFilters): Promise<Paginated<GoodsReceipt>> {
      return http.getList<GoodsReceipt>(RECEIPTS, { ...params });
    },

    get(id: UUID): Promise<GoodsReceipt> {
      return http.get<GoodsReceipt>(`${RECEIPTS}${id}/`);
    },

    /** GRN-и draft бо сатрҳо; over-receipt дар service 422 мешавад. */
    create(body: GoodsReceiptCreateBody): Promise<GoodsReceipt> {
      return http.post<GoodsReceipt>(RECEIPTS, body);
    },

    /** Қабули воқеӣ; `require_inspection` постро то санҷиш мебандад. */
    receive(id: UUID, body: GoodsReceiptReceiveBody, expectedVersion: number): Promise<GoodsReceipt> {
      return http.post<GoodsReceipt>(
        `${RECEIPTS}${id}/receive/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Санҷиши қабул — ҷавоб ҲУҶҶАТИ САНҶИШ аст, на GRN. */
    inspect(
      id: UUID,
      body: GoodsReceiptInspectBody,
      expectedVersion: number
    ): Promise<ReceivingInspection> {
      return http.post<ReceivingInspection>(
        `${RECEIPTS}${id}/inspect/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Пост — мавод ба захираи дастрас медарояд (идемпотент). */
    post(id: UUID, expectedVersion: number): Promise<GoodsReceipt> {
      return http.post<GoodsReceipt>(
        `${RECEIPTS}${id}/post/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /** Reversal — сабаб ҳатмист (иҷозати `warehouse.adjust`). */
    reverse(
      id: UUID,
      body: GoodsReceiptReverseBody,
      expectedVersion: number
    ): Promise<GoodsReceipt> {
      return http.post<GoodsReceipt>(
        `${RECEIPTS}${id}/reverse/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createReceivingInspectionsApi(http: WarehouseHttp) {
  return {
    /** Танҳо хониш: санҷишро амали `inspect`-и GRN месозад. */
    list(params?: ReceivingInspectionFilters): Promise<Paginated<ReceivingInspection>> {
      return http.getList<ReceivingInspection>(INSPECTIONS, { ...params });
    },
    get(id: UUID): Promise<ReceivingInspection> {
      return http.get<ReceivingInspection>(`${INSPECTIONS}${id}/`);
    },
  };
}

export function createSupplierReturnsApi(http: WarehouseHttp) {
  return {
    list(params?: SupplierReturnFilters): Promise<Paginated<SupplierReturn>> {
      return http.getList<SupplierReturn>(RETURNS, { ...params });
    },
    get(id: UUID): Promise<SupplierReturn> {
      return http.get<SupplierReturn>(`${RETURNS}${id}/`);
    },
    create(body: SupplierReturnCreateBody): Promise<SupplierReturn> {
      return http.post<SupplierReturn>(RETURNS, body);
    },
    /** Тасдиқ — қарори роҳбар (`warehouse.manage`). */
    approve(id: UUID, expectedVersion: number): Promise<SupplierReturn> {
      return http.post<SupplierReturn>(
        `${RETURNS}${id}/approve/`,
        http.withVersion({}, expectedVersion)
      );
    },
    /** Фиристодан — мол аз анбор МЕБАРОЯД (`warehouse.issue`). */
    dispatch(id: UUID, expectedVersion: number): Promise<SupplierReturn> {
      return http.post<SupplierReturn>(
        `${RETURNS}${id}/dispatch/`,
        http.withVersion({}, expectedVersion)
      );
    },
  };
}

export type GoodsReceiptsApi = ReturnType<typeof createGoodsReceiptsApi>;
export type ReceivingInspectionsApi = ReturnType<typeof createReceivingInspectionsApi>;
export type SupplierReturnsApi = ReturnType<typeof createSupplierReturnsApi>;
