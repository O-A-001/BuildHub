"use client";

// Хониши маълумоти таъминот — бастани `client.procurement.*` ба hook-ҳои
// муштараки модул. Ҳеҷ саҳифа `fetch`-и хом намефиристад; ҳимояи ҷавоби кӯҳна
// ва бекоркунӣ аз `useProcurementQuery` ройгон меояд.
//
// ҚОИДАИ `enabled`: дархост танҳо вақте меравад, ки ID лозимӣ маълум бошад.
// ҚОИДАИ `keepPreviousData`: ҷадвал `true`, тафсилот `false`.

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type { Material, Paginated, UnitOfMeasure, Warehouse } from "@buildhub/types";
import type {
  ProcurementOrderAnalytics,
  ProcurementSummary,
  ProcurementSupplierAnalytics,
  PurchaseOrder,
  PurchaseRequest,
  Rfq,
  RfqComparison,
  Supplier,
  SupplierAddress,
  SupplierBankDetail,
  SupplierCategory,
  SupplierContact,
  SupplierContract,
  SupplierDelivery,
  SupplierDocument,
  SupplierEvaluation,
  SupplierQuotation,
  DeliverySchedule,
} from "@buildhub/types/src/procurement";
import {
  useProcurementList,
  useProcurementQuery,
  type ProcurementListState,
  type ProcurementQueryState,
} from "./shared";
import {
  CONTRACT_FILTER_DEFAULTS,
  DELIVERY_FILTER_DEFAULTS,
  ORDER_FILTER_DEFAULTS,
  REQUEST_FILTER_DEFAULTS,
  RFQ_FILTER_DEFAULTS,
  SUPPLIER_FILTER_DEFAULTS,
  toQuery,
  type ContractFilterValues,
  type DeliveryFilterValues,
  type OrderFilterValues,
  type RequestFilterValues,
  type RfqFilterValues,
  type SupplierFilterValues,
} from "./constants";

// =============================================================================
// 1. Таъминкунандагон (6.2)
// =============================================================================

export function useSupplierList(): ProcurementListState<Supplier, SupplierFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: SupplierFilterValues & { page: number; page_size: number }) =>
      client.procurement.suppliers.list(toQuery(params)),
    [client]
  );
  return useProcurementList<Supplier, SupplierFilterValues>({
    defaults: SUPPLIER_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useSupplier(id: string): ProcurementQueryState<Supplier> {
  const { client } = useAuth();
  return useProcurementQuery<Supplier>(() => client.procurement.suppliers.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/** Категорияҳо барои филтр/форма — рӯйхати кӯтоҳ, бе саҳифабандӣ дар UI. */
export function useSupplierCategories(): ProcurementQueryState<Paginated<SupplierCategory>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<SupplierCategory>>(
    () => client.procurement.supplierCategories.list({ page_size: 200 }),
    { deps: [] }
  );
}

export function useSupplierContacts(
  supplierId: string
): ProcurementQueryState<Paginated<SupplierContact>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<SupplierContact>>(
    () => client.procurement.supplierContacts.list({ supplier: supplierId, page_size: 100 }),
    { deps: [supplierId], enabled: supplierId !== "" }
  );
}

export function useSupplierAddresses(
  supplierId: string
): ProcurementQueryState<Paginated<SupplierAddress>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<SupplierAddress>>(
    () => client.procurement.supplierAddresses.list({ supplier: supplierId, page_size: 100 }),
    { deps: [supplierId], enabled: supplierId !== "" }
  );
}

export function useSupplierDocuments(
  supplierId: string
): ProcurementQueryState<Paginated<SupplierDocument>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<SupplierDocument>>(
    () => client.procurement.supplierDocuments.list({ supplier: supplierId, page_size: 100 }),
    { deps: [supplierId], enabled: supplierId !== "" }
  );
}

export function useSupplierEvaluations(
  supplierId: string
): ProcurementQueryState<Paginated<SupplierEvaluation>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<SupplierEvaluation>>(
    () => client.procurement.supplierEvaluations.list({ supplier: supplierId, page_size: 100 }),
    { deps: [supplierId], enabled: supplierId !== "" }
  );
}

export function useSupplierContractsOf(
  supplierId: string
): ProcurementQueryState<Paginated<SupplierContract>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<SupplierContract>>(
    () => client.procurement.supplierContracts.list({ supplier: supplierId, page_size: 100 }),
    { deps: [supplierId], enabled: supplierId !== "" }
  );
}

/**
 * Реквизити бонкии ПУРРА (PII) — танҳо бо `procurement.manage` ва танҳо пас
 * аз дархости ОШКОРОи корбар (`enabled`), то рақами пурра бе зарурат ба хотира
 * наафтад.
 */
export function useSupplierBankDetails(
  supplierId: string,
  enabled: boolean
): ProcurementQueryState<SupplierBankDetail[]> {
  const { client } = useAuth();
  return useProcurementQuery<SupplierBankDetail[]>(
    () => client.procurement.suppliers.listBankDetails(supplierId),
    { deps: [supplierId], enabled: enabled && supplierId !== "" }
  );
}

/** Интихобкунандаи таъминкунанда (RFQ, PO) — танҳо тасдиқшудаҳо. */
export function useSupplierOptions(): ProcurementQueryState<Paginated<Supplier>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<Supplier>>(
    () =>
      fetchAllPages((page) =>
        client.procurement.suppliers.list({
          status: "approved",
          page,
          page_size: CATALOG_PAGE_SIZE,
        })
      ),
    { deps: [] }
  );
}

// =============================================================================
// 1bis. Интихобкунандаҳои каталог (мавод / воҳид / анбор)
// =============================================================================
//
// *** ЧАРО ИН ҶО, НА АЗ `features/warehouse` ВОРИД МЕШАВАД ***
// Формаҳои таъминот (дархост, RFQ, фармоиш) ба ID-и объектҳои каталоги анбор
// ниёз доранд, вале модули таъминот аз модули анбор ВОБАСТА НЕСТ — ҳамон
// сарҳади тозаи Phase 5/6. Барои ҳамин ин ҷо худи `client.warehouse.*`-и
// муштарак бастабандӣ мешавад, на barrel-и домени бегона.
//
// Феҳрист ПУРРА бор мешавад (ниг. `fetchAllPages` поён) — ҳалли дуруст
// майдонҳои номи serializer аст, вале он дар backend ҳанӯз нест.

// *** ЧАРО ҲАЛҚАИ САҲИФАҲО ***
// `DefaultPageNumberPagination.max_page_size = 200` (backend) — ҳар қимати
// калонтар ХОМӮШОНА бурида мешавад. Каталоги воқеӣ аз 200 зиёд аст (мавод 313,
// анбор 305, воҳид 327), бинобар ин як дархост тақрибан сеяки рӯйхатро гум
// мекард ва picker вариантро намедод.
//
// `MAX_PAGES` муҳофизат аз ҳалқаи беохир: 10 × 200 = 2000 сабт.
const CATALOG_PAGE_SIZE = 200;
const MAX_PAGES = 10;

async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<Paginated<T>>
): Promise<Paginated<T>> {
  const first = await fetchPage(1);
  const results = [...first.results];
  let next = first.next;
  for (let page = 2; next !== null && page <= MAX_PAGES; page += 1) {
    const chunk = await fetchPage(page);
    results.push(...chunk.results);
    next = chunk.next;
  }
  return { count: first.count, next: null, previous: null, results };
}

/** Мавод барои picker-и сатрҳо — бо `sku` тартиб дода мешавад. */
export function useProcurementMaterialOptions(): ProcurementQueryState<Paginated<Material>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<Material>>(
    () =>
      fetchAllPages((page) =>
        client.warehouse.materials.list({ page, page_size: CATALOG_PAGE_SIZE, ordering: "sku" })
      ),
    { deps: [] }
  );
}

/** Воҳидҳои ченак барои picker-и сатрҳо. */
export function useProcurementUnitOptions(): ProcurementQueryState<Paginated<UnitOfMeasure>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<UnitOfMeasure>>(
    () =>
      fetchAllPages((page) =>
        client.warehouse.units.list({ page, page_size: CATALOG_PAGE_SIZE, ordering: "code" })
      ),
    { deps: [] }
  );
}

/** Анборҳо барои picker-и фармоиш/award. */
export function useProcurementWarehouseOptions(): ProcurementQueryState<Paginated<Warehouse>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<Warehouse>>(
    () =>
      fetchAllPages((page) =>
        client.warehouse.warehouses.list({ page, page_size: CATALOG_PAGE_SIZE, ordering: "code" })
      ),
    { deps: [] }
  );
}

// =============================================================================
// 2. Шартномаҳо
// =============================================================================

export function useContractList(): ProcurementListState<SupplierContract, ContractFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ContractFilterValues & { page: number; page_size: number }) =>
      client.procurement.supplierContracts.list(toQuery(params)),
    [client]
  );
  return useProcurementList<SupplierContract, ContractFilterValues>({
    defaults: CONTRACT_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useContract(id: string): ProcurementQueryState<SupplierContract> {
  const { client } = useAuth();
  return useProcurementQuery<SupplierContract>(
    () => client.procurement.supplierContracts.get(id),
    { deps: [id], enabled: id !== "" }
  );
}

// =============================================================================
// 3. Дархостҳои харид (6.5)
// =============================================================================

export function useRequestList(): ProcurementListState<PurchaseRequest, RequestFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: RequestFilterValues & { page: number; page_size: number }) =>
      client.procurement.purchaseRequests.list(toQuery(params)),
    [client]
  );
  return useProcurementList<PurchaseRequest, RequestFilterValues>({
    defaults: REQUEST_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function usePurchaseRequest(id: string): ProcurementQueryState<PurchaseRequest> {
  const { client } = useAuth();
  return useProcurementQuery<PurchaseRequest>(
    () => client.procurement.purchaseRequests.get(id),
    { deps: [id], enabled: id !== "" }
  );
}

// =============================================================================
// 4. RFQ ва нархномаҳо
// =============================================================================

export function useRfqList(): ProcurementListState<Rfq, RfqFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: RfqFilterValues & { page: number; page_size: number }) =>
      client.procurement.rfqs.list(toQuery(params)),
    [client]
  );
  return useProcurementList<Rfq, RfqFilterValues>({
    defaults: RFQ_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useRfq(id: string): ProcurementQueryState<Rfq> {
  const { client } = useAuth();
  return useProcurementQuery<Rfq>(() => client.procurement.rfqs.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/** Ҷадвали муқоиса — read-only, формула ва ballҳо аз сервер. */
export function useRfqComparison(id: string): ProcurementQueryState<RfqComparison> {
  const { client } = useAuth();
  return useProcurementQuery<RfqComparison>(() => client.procurement.rfqs.comparison(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/** Нархномаҳои ҲАМИН RFQ — филтр дар сервер (`?rfq=`). */
export function useRfqQuotations(
  rfqId: string
): ProcurementQueryState<Paginated<SupplierQuotation>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<SupplierQuotation>>(
    () => client.procurement.supplierQuotations.list({ rfq: rfqId, page_size: 100 }),
    { deps: [rfqId], enabled: rfqId !== "" }
  );
}

export function useQuotation(id: string): ProcurementQueryState<SupplierQuotation> {
  const { client } = useAuth();
  return useProcurementQuery<SupplierQuotation>(
    () => client.procurement.supplierQuotations.get(id),
    { deps: [id], enabled: id !== "" }
  );
}

// =============================================================================
// 5. Фармоишҳо ва интиқолҳо (6.6)
// =============================================================================

export function useOrderList(): ProcurementListState<PurchaseOrder, OrderFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: OrderFilterValues & { page: number; page_size: number }) =>
      client.procurement.purchaseOrders.list(toQuery(params)),
    [client]
  );
  return useProcurementList<PurchaseOrder, OrderFilterValues>({
    defaults: ORDER_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function usePurchaseOrder(id: string): ProcurementQueryState<PurchaseOrder> {
  const { client } = useAuth();
  return useProcurementQuery<PurchaseOrder>(() => client.procurement.purchaseOrders.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

export function useDeliveryList(): ProcurementListState<SupplierDelivery, DeliveryFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: DeliveryFilterValues & { page: number; page_size: number }) =>
      client.procurement.supplierDeliveries.list(toQuery(params)),
    [client]
  );
  return useProcurementList<SupplierDelivery, DeliveryFilterValues>({
    defaults: DELIVERY_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/** Интиқолҳои ҲАМИН фармоиш. */
export function useOrderDeliveries(
  orderId: string
): ProcurementQueryState<Paginated<SupplierDelivery>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<SupplierDelivery>>(
    () => client.procurement.supplierDeliveries.list({ order: orderId, page_size: 100 }),
    { deps: [orderId], enabled: orderId !== "" }
  );
}

/** Ҷадвали расонидани ҲАМИН фармоиш. */
export function useOrderSchedules(
  orderId: string
): ProcurementQueryState<Paginated<DeliverySchedule>> {
  const { client } = useAuth();
  return useProcurementQuery<Paginated<DeliverySchedule>>(
    () => client.procurement.deliverySchedules.list({ order: orderId, page_size: 100 }),
    { deps: [orderId], enabled: orderId !== "" }
  );
}

// =============================================================================
// 6. Analytics — `client.procurement.analytics.*` (Phase 6.9)
// =============================================================================
// Workaround-и пешинаи `useStatusCounts` (count-и рӯйхатҳо бо `page_size=1`)
// хориҷ шуд: aggregate-ҳо акнун дар СЕРВЕР дар се endpoint-и analytics ҳисоб
// мешаванд ва клиент танҳо render мекунад.

/** Сарлавҳаи dashboard — `GET /procurement/analytics/summary/` (кэшдор). */
export function useProcurementSummary(): ProcurementQueryState<ProcurementSummary> {
  const { client } = useAuth();
  return useProcurementQuery<ProcurementSummary>(
    () => client.procurement.analytics.summary(),
    { deps: [] }
  );
}

/** Сифати таъминкунандагон — `GET /procurement/analytics/suppliers/`. */
export function useProcurementSupplierAnalytics(): ProcurementQueryState<ProcurementSupplierAnalytics> {
  const { client } = useAuth();
  return useProcurementQuery<ProcurementSupplierAnalytics>(
    () => client.procurement.analytics.suppliers(),
    { deps: [] }
  );
}

/** PO аз рӯи ҳолат/моҳ — `GET /procurement/analytics/purchase-orders/`. */
export function useProcurementOrderAnalytics(): ProcurementQueryState<ProcurementOrderAnalytics> {
  const { client } = useAuth();
  return useProcurementQuery<ProcurementOrderAnalytics>(
    () => client.procurement.analytics.purchaseOrders(),
    { deps: [] }
  );
}
