"use client";

// Хониши маълумоти таҷҳизот — бастани `client.equipment.*` ба hook-ҳои
// муштараки модул. Ин ҷо ҲЕҶ мантиқи UI нест; ҳамин ҷудоӣ кафолат медиҳад,
// ки ҳеҷ саҳифа `fetch`-и хом нанависад.
//
// ҚОИДАИ `enabled`: дархост танҳо он гоҳ меравад, ки ID-и лозимӣ маълум аст.
// ҚОИДАИ `keepPreviousData`: ҷадвал `true`, тафсилот `false`.

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  Equipment,
  EquipmentAssignment,
  EquipmentCategory,
  EquipmentDocument,
  EquipmentDowntime,
  EquipmentMaintenancePlan,
  EquipmentMaintenanceRecord,
  EquipmentUsageLog,
  Paginated,
  Project,
  Warehouse,
} from "@buildhub/types";
import {
  useEquipmentList,
  useEquipmentQuery,
  type EquipmentListState,
  type EquipmentQueryState,
} from "./shared";
import {
  ASSIGNMENT_FILTER_DEFAULTS,
  DOWNTIME_FILTER_DEFAULTS,
  ITEM_FILTER_DEFAULTS,
  MAINTENANCE_FILTER_DEFAULTS,
  toQuery,
  type AssignmentFilterValues,
  type DowntimeFilterValues,
  type ItemFilterValues,
  type MaintenanceFilterValues,
} from "./constants";

// =============================================================================
// 1. Парк (items) — ДИҚҚАТ: ресурс `client.equipment.items` аст.
// =============================================================================

export function useEquipmentItemList(): EquipmentListState<Equipment, ItemFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ItemFilterValues & { page: number; page_size: number }) =>
      client.equipment.items.list(toQuery(params)),
    [client]
  );
  return useEquipmentList<Equipment, ItemFilterValues>({
    defaults: ITEM_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useEquipmentItem(id: string): EquipmentQueryState<Equipment> {
  const { client } = useAuth();
  return useEquipmentQuery<Equipment>(() => client.equipment.items.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/**
 * Рӯйхати кӯтоҳи таҷҳизот барои интихобкунандаҳо (бе URL-state).
 *
 * ЧАРО на `useEquipmentItemList`: он филтрҳояшро дар query string нигоҳ
 * медорад ва дар саҳифае, ки аллакай рӯйхати ДИГАР дорад (масалан
 * `/equipment/downtime`), ду hook бар як калиди `page`/`ordering` меҷангиданд.
 */
// *** ЧАРО ҲАЛҚАИ САҲИФАҲО, НА `page_size`-и КАЛОН ***
// `DefaultPageNumberPagination.max_page_size = 200` (backend,
// `apps/common/pagination.py`) — ҳар қимати калонтар ХОМӮШОНА бурида мешавад.
// Агар феҳрист аз 200 гузарад, интихобкунанда вариантро намедиҳад ва ҳалли
// ном ба ҷои ном порчаи hex мемонад. `MAX_PAGES` муҳофизат аз ҳалқаи беохир.
const OPTION_PAGE_SIZE = 200;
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

export function useEquipmentOptions(): EquipmentQueryState<Paginated<Equipment>> {
  const { client } = useAuth();
  return useEquipmentQuery<Paginated<Equipment>>(
    () =>
      fetchAllPages((page) =>
        client.equipment.items.list({ page, page_size: OPTION_PAGE_SIZE, ordering: "code" })
      ),
    { deps: [] }
  );
}

/** Категорияҳо барои интихобкунанда — саҳифабандӣ дар интихоб маъно надорад. */
export function useCategoryOptions(): EquipmentQueryState<Paginated<EquipmentCategory>> {
  const { client } = useAuth();
  return useEquipmentQuery<Paginated<EquipmentCategory>>(
    () =>
      fetchAllPages((page) =>
        client.equipment.categories.list({ page, page_size: OPTION_PAGE_SIZE, ordering: "code" })
      ),
    { deps: [] }
  );
}

// =============================================================================
// 2. Таъинҳо
// =============================================================================

export function useAssignmentList(): EquipmentListState<
  EquipmentAssignment,
  AssignmentFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: AssignmentFilterValues & { page: number; page_size: number }) =>
      client.equipment.assignments.list(toQuery(params)),
    [client]
  );
  return useEquipmentList<EquipmentAssignment, AssignmentFilterValues>({
    defaults: ASSIGNMENT_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/**
 * Таърихи таъинҳои ЯК таҷҳизот — филтр дар СЕРВЕР (`equipment` филтри воқеии
 * ViewSet аст), на дар клиент.
 */
export function useItemAssignments(
  equipmentId: string
): EquipmentQueryState<Paginated<EquipmentAssignment>> {
  const { client } = useAuth();
  return useEquipmentQuery<Paginated<EquipmentAssignment>>(
    () =>
      client.equipment.assignments.list({
        equipment: equipmentId,
        page_size: 50,
        ordering: "-started_at",
      }),
    { deps: [equipmentId], enabled: equipmentId !== "" }
  );
}

// =============================================================================
// 3. Сабти истифода (usage logs)
// =============================================================================

export function useItemUsageLogs(
  equipmentId: string
): EquipmentQueryState<Paginated<EquipmentUsageLog>> {
  const { client } = useAuth();
  return useEquipmentQuery<Paginated<EquipmentUsageLog>>(
    () =>
      client.equipment.usageLogs.list({
        equipment: equipmentId,
        page_size: 50,
        ordering: "-date",
      }),
    { deps: [equipmentId], enabled: equipmentId !== "" }
  );
}

// =============================================================================
// 4. Хизматрасонӣ
// =============================================================================

export function useMaintenanceRecordList(): EquipmentListState<
  EquipmentMaintenanceRecord,
  MaintenanceFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: MaintenanceFilterValues & { page: number; page_size: number }) =>
      client.equipment.maintenanceRecords.list(toQuery(params)),
    [client]
  );
  return useEquipmentList<EquipmentMaintenanceRecord, MaintenanceFilterValues>({
    defaults: MAINTENANCE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useMaintenanceRecord(
  id: string
): EquipmentQueryState<EquipmentMaintenanceRecord> {
  const { client } = useAuth();
  return useEquipmentQuery<EquipmentMaintenanceRecord>(
    () => client.equipment.maintenanceRecords.get(id),
    { deps: [id], enabled: id !== "" }
  );
}

export function useItemMaintenancePlans(
  equipmentId: string
): EquipmentQueryState<Paginated<EquipmentMaintenancePlan>> {
  const { client } = useAuth();
  return useEquipmentQuery<Paginated<EquipmentMaintenancePlan>>(
    () => client.equipment.maintenancePlans.list({ equipment: equipmentId, page_size: 50 }),
    { deps: [equipmentId], enabled: equipmentId !== "" }
  );
}

// =============================================================================
// 5. Корношоямӣ ва ҳуҷҷатҳо
// =============================================================================

export function useDowntimeList(): EquipmentListState<EquipmentDowntime, DowntimeFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: DowntimeFilterValues & { page: number; page_size: number }) =>
      client.equipment.downtimes.list(toQuery(params)),
    [client]
  );
  return useEquipmentList<EquipmentDowntime, DowntimeFilterValues>({
    defaults: DOWNTIME_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useItemDowntimes(
  equipmentId: string
): EquipmentQueryState<Paginated<EquipmentDowntime>> {
  const { client } = useAuth();
  return useEquipmentQuery<Paginated<EquipmentDowntime>>(
    () =>
      client.equipment.downtimes.list({
        equipment: equipmentId,
        page_size: 50,
        ordering: "-started_at",
      }),
    { deps: [equipmentId], enabled: equipmentId !== "" }
  );
}

export function useItemDocuments(
  equipmentId: string
): EquipmentQueryState<Paginated<EquipmentDocument>> {
  const { client } = useAuth();
  return useEquipmentQuery<Paginated<EquipmentDocument>>(
    () => client.equipment.documents.list({ equipment: equipmentId, page_size: 50 }),
    { deps: [equipmentId], enabled: equipmentId !== "" }
  );
}

// =============================================================================
// 6. Луғатҳои беруна (Phase 1/6.5)
// =============================================================================

/** Рӯйхати лоиҳаҳо барои интихобкунанда — объекти Phase 1. */
export function useProjectOptions(): EquipmentQueryState<Paginated<Project>> {
  const { client } = useAuth();
  return useEquipmentQuery<Paginated<Project>>(
    () =>
      fetchAllPages((page) =>
        client.projects({ page, page_size: OPTION_PAGE_SIZE, ordering: "name" })
      ),
    { deps: [] }
  );
}

/** Анборҳо барои майдони `warehouse`-и таҷҳизот (домени warehouse). */
export function useWarehouseOptions(): EquipmentQueryState<Paginated<Warehouse>> {
  const { client } = useAuth();
  return useEquipmentQuery<Paginated<Warehouse>>(
    () =>
      fetchAllPages((page) =>
        client.warehouse.warehouses.list({ page, page_size: OPTION_PAGE_SIZE, ordering: "code" })
      ),
    { deps: [] }
  );
}

/**
 * Аъзоёни ширкат барои майдони «масъул»-и таъин.
 *
 * ID-и КОРБАР лозим аст (`membership.user.id`), на ID-и узвият — ҳамон
 * камбудии маъмул, ки дар Phase 5 ошкоро ҳуҷҷат шуда буд.
 */
export function useMemberOptions() {
  const { client } = useAuth();
  return useEquipmentQuery(() => client.memberships({ page_size: 200 }), { deps: [] });
}
