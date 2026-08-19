"use client";

// Hook-ҳои хониши домени анбор: бастани `client.warehouse.*` ба hook-ҳои
// муштараки модул. Ин ҷо ҲЕҶ мантиқи UI нест — ҳамин ҷудоӣ кафолат медиҳад,
// ки ҳеҷ саҳифа `fetch`-и хом нанависад ва ҳимояи ҷавоби кӯҳна ҳамеша кор
// кунад.
//
// ҚОИДАИ `enabled`: дархост танҳо вақте меравад, ки ID-и лозимӣ маълум бошад.
// ҚОИДАИ `keepPreviousData`: ҷадвал `true`, тафсилот `false`.

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type { Supplier } from "@buildhub/types/src/procurement";
import type {
  GoodsReceipt,
  Material,
  MaterialBarcode,
  MaterialCategory,
  MaterialConsumption,
  MaterialIssue,
  MaterialReturn,
  MaterialWaste,
  Paginated,
  ReceivingInspection,
  StockCount,
  StockItem,
  StockMovement,
  SupplierReturn,
  UnitConversion,
  UnitOfMeasure,
  Warehouse,
  WarehouseConsumptionAnalytics,
  WarehouseLocation,
  WarehouseMovementAnalytics,
  WarehouseStockAnalytics,
} from "@buildhub/types";
import {
  useWarehouseList,
  useWarehouseQuery,
  type WarehouseListState,
  type WarehouseQueryState,
} from "./shared";
import {
  CONSUMPTION_FILTER_DEFAULTS,
  ISSUE_FILTER_DEFAULTS,
  MATERIAL_FILTER_DEFAULTS,
  MOVEMENT_FILTER_DEFAULTS,
  RECEIPT_FILTER_DEFAULTS,
  RETURN_FILTER_DEFAULTS,
  STOCK_COUNT_FILTER_DEFAULTS,
  STOCK_ITEM_FILTER_DEFAULTS,
  SUPPLIER_RETURN_FILTER_DEFAULTS,
  WAREHOUSE_FILTER_DEFAULTS,
  WASTE_FILTER_DEFAULTS,
  toQuery,
  type ConsumptionFilterValues,
  type IssueFilterValues,
  type MaterialFilterValues,
  type MovementFilterValues,
  type ReceiptFilterValues,
  type ReturnFilterValues,
  type StockCountFilterValues,
  type StockItemFilterValues,
  type SupplierReturnFilterValues,
  type WarehouseFilterFormValues,
  type WasteFilterValues,
} from "./constants";

type PageParams = { page: number; page_size: number };

// =============================================================================
// 6.3 — феҳристи мавод
// =============================================================================

export function useMaterialList(): WarehouseListState<Material, MaterialFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: MaterialFilterValues & PageParams) => client.warehouse.materials.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<Material, MaterialFilterValues>({
    defaults: MATERIAL_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useMaterial(id: string): WarehouseQueryState<Material> {
  const { client } = useAuth();
  return useWarehouseQuery<Material>(() => client.warehouse.materials.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}


// =============================================================================
// Боркунии ПУРРАИ феҳрист (id→ном ва picker-ҳо)
// =============================================================================
//
// *** ЧАРО ҲАЛҚА, НА ФАҚАТ `page_size`-и КАЛОН ***
// `DefaultPageNumberPagination.max_page_size = 200` (backend,
// `apps/common/pagination.py`) — ҳар қимати аз 200 калон ХОМӮШОНА то 200
// бурида мешавад. Дар маълумоти воқеӣ 313 мавод, 305 анбор ва 327 воҳид ҳаст,
// бинобар ин бо як дархост тақрибан сеяки феҳрист гум мешуд: picker вариантро
// намедод ва ҷадвал ба ҷои ном порчаи hex нишон медод.
//
// `MAX_PAGES` муҳофизат аз ҳалқаи беохир аст: 10 × 200 = 2000 сабт. Агар
// феҳрист аз ин калон шавад, ҳалли дуруст майдони номи serializer аст, на
// боркунии тамоми ҷадвал ба браузер.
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

/** Штрих-кодҳои як мавод — филтри воқеии `?material=` дар backend. */
export function useMaterialBarcodes(
  materialId: string
): WarehouseQueryState<Paginated<MaterialBarcode>> {
  const { client } = useAuth();
  return useWarehouseQuery<Paginated<MaterialBarcode>>(
    () => client.warehouse.materialBarcodes.list({ material: materialId, page_size: 100 }),
    { deps: [materialId], enabled: materialId !== "" }
  );
}

/**
 * Рӯйхати мавод барои `<select>`-ҳо ва луғати id→ном.
 *
 * `page_size` аз 200 ба 500 бардошта шуд: дар маълумоти воқеӣ 313 мавод ҳаст
 * ва бо ҳадди 200 як сеяки каталог ба picker намерасид (ва дар ҷадвал ба ҷои
 * ном порчаи hex мемонд).
 */
export function useMaterialOptions(): WarehouseQueryState<Paginated<Material>> {
  const { client } = useAuth();
  return useWarehouseQuery<Paginated<Material>>(
    () =>
      fetchAllPages((page) =>
        client.warehouse.materials.list({ page, page_size: CATALOG_PAGE_SIZE, ordering: "sku" })
      ),
    { deps: [] }
  );
}

/**
 * Тамоми дарахти категорияҳо.
 *
 * Категорияҳо кам мешаванд (даҳҳо, на ҳазорҳо) — як саҳифаи калон кофист ва
 * сохтани дарахт бе саҳифабандӣ дуруст мемонад.
 */
export function useMaterialCategories(): WarehouseQueryState<Paginated<MaterialCategory>> {
  const { client } = useAuth();
  return useWarehouseQuery<Paginated<MaterialCategory>>(
    () =>
      client.warehouse.materialCategories.list({ page_size: 500, ordering: "sort_order" }),
    { deps: [] }
  );
}

export function useUnits(): WarehouseQueryState<Paginated<UnitOfMeasure>> {
  const { client } = useAuth();
  return useWarehouseQuery<Paginated<UnitOfMeasure>>(
    () =>
      fetchAllPages((page) =>
        client.warehouse.units.list({ page, page_size: CATALOG_PAGE_SIZE, ordering: "code" })
      ),
    { deps: [] }
  );
}

export function useUnitConversions(): WarehouseQueryState<Paginated<UnitConversion>> {
  const { client } = useAuth();
  return useWarehouseQuery<Paginated<UnitConversion>>(
    () => client.warehouse.unitConversions.list({ page_size: 500 }),
    { deps: [] }
  );
}

// =============================================================================
// 6.4 — анборҳо, баланс, ҳаракатҳо
// =============================================================================

export function useWarehousesList(): WarehouseListState<Warehouse, WarehouseFilterFormValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: WarehouseFilterFormValues & PageParams) =>
      client.warehouse.warehouses.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<Warehouse, WarehouseFilterFormValues>({
    defaults: WAREHOUSE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/**
 * Ҳамаи анборҳо барои `<select>`-ҳои филтр ва луғати id→ном.
 * `page_size` = 500 бо ҳамон сабаби `useMaterialOptions` (305 анбор).
 */
export function useWarehouseOptions(): WarehouseQueryState<Paginated<Warehouse>> {
  const { client } = useAuth();
  return useWarehouseQuery<Paginated<Warehouse>>(
    () =>
      fetchAllPages((page) =>
        client.warehouse.warehouses.list({ page, page_size: CATALOG_PAGE_SIZE, ordering: "code" })
      ),
    { deps: [] }
  );
}

/**
 * Таъминкунандагон барои ҳалли ном дар қабул/бозгашт.
 *
 * *** ЧАРО ИН ҶО ИҶОЗАТ АСТ ***
 * Нақши `_WAREHOUSE_ROLE` дар `permissions/constants.py` `procurement.view`-ро
 * дар бар мегирад, аз ин рӯ корбари анбор рӯйхати таъминкунандагонро мебинад
 * ва дархост 403 намегирад. Филтри `status` ГУЗОШТА НАМЕШАВАД: ҳуҷҷати кӯҳна
 * метавонад ба таъминкунандаи ҳоло боздошташуда ишора кунад ва номи он бояд
 * ҳамон тавр хонда шавад.
 */
export function useSupplierNameOptions(): WarehouseQueryState<Paginated<Supplier>> {
  const { client } = useAuth();
  return useWarehouseQuery<Paginated<Supplier>>(
    () =>
      fetchAllPages((page) =>
        client.procurement.suppliers.list({ page, page_size: CATALOG_PAGE_SIZE })
      ),
    { deps: [] }
  );
}

export function useWarehouseDetail(id: string): WarehouseQueryState<Warehouse> {
  const { client } = useAuth();
  return useWarehouseQuery<Warehouse>(() => client.warehouse.warehouses.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/** Ҷойгирҳои як анбор — дарахт бе саҳифабандӣ сохта мешавад. */
export function useWarehouseLocations(
  warehouseId: string
): WarehouseQueryState<Paginated<WarehouseLocation>> {
  const { client } = useAuth();
  return useWarehouseQuery<Paginated<WarehouseLocation>>(
    () => client.warehouse.locations.list({ warehouse: warehouseId, page_size: 500 }),
    { deps: [warehouseId], enabled: warehouseId !== "" }
  );
}

export function useStockItemList(): WarehouseListState<StockItem, StockItemFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: StockItemFilterValues & PageParams) =>
      client.warehouse.stockItems.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<StockItem, StockItemFilterValues>({
    defaults: STOCK_ITEM_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useMovementList(
  overrides?: Partial<MovementFilterValues>
): WarehouseListState<StockMovement, MovementFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: MovementFilterValues & PageParams) =>
      client.warehouse.movements.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<StockMovement, MovementFilterValues>({
    defaults: { ...MOVEMENT_FILTER_DEFAULTS, ...overrides },
    fetch: fetchPage,
  });
}

export function useMovement(id: string): WarehouseQueryState<StockMovement> {
  const { client } = useAuth();
  return useWarehouseQuery<StockMovement>(() => client.warehouse.movements.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

export function useStockCountList(): WarehouseListState<StockCount, StockCountFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: StockCountFilterValues & PageParams) =>
      client.warehouse.stockCounts.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<StockCount, StockCountFilterValues>({
    defaults: STOCK_COUNT_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useStockCount(id: string): WarehouseQueryState<StockCount> {
  const { client } = useAuth();
  return useWarehouseQuery<StockCount>(() => client.warehouse.stockCounts.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

// =============================================================================
// 6.6 — қабули мол
// =============================================================================

export function useReceiptList(): WarehouseListState<GoodsReceipt, ReceiptFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ReceiptFilterValues & PageParams) =>
      client.warehouse.goodsReceipts.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<GoodsReceipt, ReceiptFilterValues>({
    defaults: RECEIPT_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useReceipt(id: string): WarehouseQueryState<GoodsReceipt> {
  const { client } = useAuth();
  return useWarehouseQuery<GoodsReceipt>(() => client.warehouse.goodsReceipts.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/** Санҷишҳои қабул барои як GRN (`?receipt=`). */
export function useReceiptInspections(
  receiptId: string
): WarehouseQueryState<Paginated<ReceivingInspection>> {
  const { client } = useAuth();
  return useWarehouseQuery<Paginated<ReceivingInspection>>(
    () => client.warehouse.receivingInspections.list({ receipt: receiptId, page_size: 50 }),
    { deps: [receiptId], enabled: receiptId !== "" }
  );
}

export function useSupplierReturnList(): WarehouseListState<
  SupplierReturn,
  SupplierReturnFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: SupplierReturnFilterValues & PageParams) =>
      client.warehouse.supplierReturns.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<SupplierReturn, SupplierReturnFilterValues>({
    defaults: SUPPLIER_RETURN_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

// =============================================================================
// 6.7 — додан/истеъмол/баргардонӣ/партов
// =============================================================================

export function useIssueList(): WarehouseListState<MaterialIssue, IssueFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: IssueFilterValues & PageParams) =>
      client.warehouse.materialIssues.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<MaterialIssue, IssueFilterValues>({
    defaults: ISSUE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useIssue(id: string): WarehouseQueryState<MaterialIssue> {
  const { client } = useAuth();
  return useWarehouseQuery<MaterialIssue>(() => client.warehouse.materialIssues.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

export function useConsumptionList(): WarehouseListState<
  MaterialConsumption,
  ConsumptionFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ConsumptionFilterValues & PageParams) =>
      client.warehouse.materialConsumptions.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<MaterialConsumption, ConsumptionFilterValues>({
    defaults: CONSUMPTION_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useReturnList(): WarehouseListState<MaterialReturn, ReturnFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ReturnFilterValues & PageParams) =>
      client.warehouse.materialReturns.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<MaterialReturn, ReturnFilterValues>({
    defaults: RETURN_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useWasteList(): WarehouseListState<MaterialWaste, WasteFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: WasteFilterValues & PageParams) =>
      client.warehouse.materialWastes.list(toQuery(params)),
    [client]
  );
  return useWarehouseList<MaterialWaste, WasteFilterValues>({
    defaults: WASTE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

// =============================================================================
// Analytics — `client.warehouse.analytics.*` (Phase 6.9)
// =============================================================================

/**
 * Сарлавҳаи таҳлили захира — `GET /warehouse/analytics/stock/` (кэшдор).
 *
 * «Кам»/«тамом» дар СЕРВЕР ва дар сатҳи МАВОД ҳисоб мешавад; клиент танҳо
 * render мекунад.
 */
export function useWarehouseStockAnalytics(): WarehouseQueryState<WarehouseStockAnalytics> {
  const { client } = useAuth();
  return useWarehouseQuery<WarehouseStockAnalytics>(
    () => client.warehouse.analytics.stock(),
    { deps: [] }
  );
}

/** Истеъмол аз рӯи лоиҳа/мавод/моҳ — `GET /warehouse/analytics/consumption/`. */
export function useWarehouseConsumptionAnalytics(): WarehouseQueryState<WarehouseConsumptionAnalytics> {
  const { client } = useAuth();
  return useWarehouseQuery<WarehouseConsumptionAnalytics>(
    () => client.warehouse.analytics.consumption(),
    { deps: [] }
  );
}

/** Ҳаракатҳои постшуда аз рӯи навъ/рӯз (30 рӯз) — `GET /warehouse/analytics/movements/`. */
export function useWarehouseMovementAnalytics(): WarehouseQueryState<WarehouseMovementAnalytics> {
  const { client } = useAuth();
  return useWarehouseQuery<WarehouseMovementAnalytics>(
    () => client.warehouse.analytics.movements(),
    { deps: [] }
  );
}

// =============================================================================
// Ҷамъбасти обзор (шумораи объектҳо, на analytics)
// =============================================================================

/**
 * Ҷамъбасти рақамҳо барои саҳифаи ОБЗОР (`/warehouse`).
 *
 * Ин шумораи ОБЪЕКТҲО аст (мавод, анбор, ҳуҷҷат…) — endpoint-ҳои analytics
 * чунин рақамҳоро намедиҳанд ва набояд диҳанд. Саҳифаи ТАҲЛИЛ
 * (`/warehouse/analytics`) акнун аз `useWarehouse*Analytics` мехонад.
 *
 * ҲЕҶ ҶАМЪ дар клиент ҳисоб намешавад: ҳар рақам `count`-и саҳифабандии
 * СЕРВЕР аст (`page_size=1` — танҳо метамаълумот меояд, на маълумот).
 */
export interface WarehouseSummaryCounts {
  materials: number;
  warehouses: number;
  stockItems: number;
  movements: number;
  receipts: number;
  issues: number;
  wastes: number;
  stockCounts: number;
}

export function useWarehouseSummary(): WarehouseQueryState<WarehouseSummaryCounts> {
  const { client } = useAuth();
  return useWarehouseQuery<WarehouseSummaryCounts>(
    async () => {
      const one = { page: 1, page_size: 1 } as const;
      const [
        materials,
        warehouses,
        stockItems,
        movements,
        receipts,
        issues,
        wastes,
        stockCounts,
      ] = await Promise.all([
        client.warehouse.materials.list(one),
        client.warehouse.warehouses.list(one),
        client.warehouse.stockItems.list(one),
        client.warehouse.movements.list(one),
        client.warehouse.goodsReceipts.list(one),
        client.warehouse.materialIssues.list(one),
        client.warehouse.materialWastes.list(one),
        client.warehouse.stockCounts.list(one),
      ]);
      return {
        materials: materials.count,
        warehouses: warehouses.count,
        stockItems: stockItems.count,
        movements: movements.count,
        receipts: receipts.count,
        issues: issues.count,
        wastes: wastes.count,
        stockCounts: stockCounts.count,
      };
    },
    { deps: [] }
  );
}
