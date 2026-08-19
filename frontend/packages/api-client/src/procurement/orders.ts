// API-и фармоишҳои харид ва интиқолҳо (Phase 6.6, қисми PO).
//
// Таҳрири мустақими PO-и issued 422 медиҳад — барои он amali `amend` ҳаст
// (сабаб + snapshot-и пеш/баъд). Ҷамъҳо ҳамеша аз сервер.

import type { Paginated, UUID } from "@buildhub/types";
import type {
  DeliverySchedule,
  DeliveryScheduleCreateBody,
  DeliveryScheduleFilters,
  DeliveryScheduleUpdateBody,
  ProcurementTransitionBody,
  PurchaseOrder,
  PurchaseOrderAmendBody,
  PurchaseOrderAmendResult,
  PurchaseOrderCreateBody,
  PurchaseOrderFilters,
  PurchaseOrderLine,
  PurchaseOrderLineCreateBody,
  PurchaseOrderLineFilters,
  PurchaseOrderLineUpdateBody,
  PurchaseOrderUpdateBody,
  SupplierDelivery,
  SupplierDeliveryCreateBody,
  SupplierDeliveryFilters,
} from "@buildhub/types/src/procurement";
import { PROCUREMENT_ROOT, type ProcurementHttp } from "./http";

const ORDERS = `${PROCUREMENT_ROOT}purchase-orders/`;
const ORDER_LINES = `${PROCUREMENT_ROOT}purchase-order-lines/`;
const SCHEDULES = `${PROCUREMENT_ROOT}delivery-schedules/`;
const DELIVERIES = `${PROCUREMENT_ROOT}supplier-deliveries/`;

export function createPurchaseOrdersApi(http: ProcurementHttp) {
  // `submit`/`approve`/`issue` дар backend `@idempotent` доранд, `cancel` — не.
  const transition = (id: UUID, action: string) => {
    return (
      body: ProcurementTransitionBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<PurchaseOrder> =>
      http.post<PurchaseOrder>(
        `${ORDERS}${id}/${action}/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
      );
  };

  return {
    list(params?: PurchaseOrderFilters): Promise<Paginated<PurchaseOrder>> {
      return http.getList<PurchaseOrder>(ORDERS, { ...params });
    },

    get(id: UUID): Promise<PurchaseOrder> {
      return http.get<PurchaseOrder>(`${ORDERS}${id}/`);
    },

    /** Create бо сатрҳо; ҳеҷ майдони ҷамъ фиристода намешавад. */
    create(body: PurchaseOrderCreateBody, idempotencyKey?: string): Promise<PurchaseOrder> {
      return http.post<PurchaseOrder>(ORDERS, body, idempotencyKey);
    },

    /** Header танҳо дар draft; issued ошкоро ба `amend` меравад. */
    update(
      id: UUID,
      body: PurchaseOrderUpdateBody,
      expectedVersion: number
    ): Promise<PurchaseOrder> {
      return http.patch<PurchaseOrder>(`${ORDERS}${id}/`, http.withVersion(body, expectedVersion));
    },

    /** Танҳо фармоиши draft ҳазф мешавад. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${ORDERS}${id}/`, http.withVersion({}, expectedVersion));
    },

    // --- lifecycle -----------------------------------------------------------
    submit(
      id: UUID,
      body: ProcurementTransitionBody,
      expectedVersion: number,
      idempotencyKey?: string
    ) {
      return transition(id, "submit")(body, expectedVersion, idempotencyKey);
    },
    // Тасдиқ ва содир кардани PO ӯҳдадории лоиҳа месозанд
    // (`sync_purchase_order_commitment`) — такрори бе калид пули ваъдашударо
    // дучанд нишон медод.
    approve(
      id: UUID,
      body: ProcurementTransitionBody,
      expectedVersion: number,
      idempotencyKey?: string
    ) {
      return transition(id, "approve")(body, expectedVersion, idempotencyKey);
    },
    issue(
      id: UUID,
      body: ProcurementTransitionBody,
      expectedVersion: number,
      idempotencyKey?: string
    ) {
      return transition(id, "issue")(body, expectedVersion, idempotencyKey);
    },
    cancel(id: UUID, body: ProcurementTransitionBody, expectedVersion: number) {
      return transition(id, "cancel")(body, expectedVersion);
    },

    /** Тағйири расмии PO-и issued: сабаб ҳатмӣ, snapshot аз сервер (201). */
    amend(
      id: UUID,
      body: PurchaseOrderAmendBody,
      expectedVersion: number
    ): Promise<PurchaseOrderAmendResult> {
      return http.post<PurchaseOrderAmendResult>(
        `${ORDERS}${id}/amend/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createPurchaseOrderLinesApi(http: ProcurementHttp) {
  return {
    list(params?: PurchaseOrderLineFilters): Promise<Paginated<PurchaseOrderLine>> {
      return http.getList<PurchaseOrderLine>(ORDER_LINES, { ...params });
    },
    get(id: UUID): Promise<PurchaseOrderLine> {
      return http.get<PurchaseOrderLine>(`${ORDER_LINES}${id}/`);
    },
    /** Mutation танҳо дар draft; ҳар тағйир ҷамъро аз нав ҳисоб мекунад. */
    create(body: PurchaseOrderLineCreateBody): Promise<PurchaseOrderLine> {
      return http.post<PurchaseOrderLine>(ORDER_LINES, body);
    },
    update(
      id: UUID,
      body: PurchaseOrderLineUpdateBody,
      expectedVersion: number
    ): Promise<PurchaseOrderLine> {
      return http.patch<PurchaseOrderLine>(
        `${ORDER_LINES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${ORDER_LINES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createDeliverySchedulesApi(http: ProcurementHttp) {
  return {
    list(params?: DeliveryScheduleFilters): Promise<Paginated<DeliverySchedule>> {
      return http.getList<DeliverySchedule>(SCHEDULES, { ...params });
    },
    get(id: UUID): Promise<DeliverySchedule> {
      return http.get<DeliverySchedule>(`${SCHEDULES}${id}/`);
    },
    create(body: DeliveryScheduleCreateBody): Promise<DeliverySchedule> {
      return http.post<DeliverySchedule>(SCHEDULES, body);
    },
    update(
      id: UUID,
      body: DeliveryScheduleUpdateBody,
      expectedVersion: number
    ): Promise<DeliverySchedule> {
      return http.patch<DeliverySchedule>(
        `${SCHEDULES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${SCHEDULES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createSupplierDeliveriesApi(http: ProcurementHttp) {
  return {
    list(params?: SupplierDeliveryFilters): Promise<Paginated<SupplierDelivery>> {
      return http.getList<SupplierDelivery>(DELIVERIES, { ...params });
    },
    get(id: UUID): Promise<SupplierDelivery> {
      return http.get<SupplierDelivery>(`${DELIVERIES}${id}/`);
    },
    /**
     * Сабти расиши бор; `received_quantity`-и сатрҳои PO ин ҷо ТАҒЙИР
     * намеёбад — онро танҳо қабули анбории GRN менависад.
     */
    create(body: SupplierDeliveryCreateBody): Promise<SupplierDelivery> {
      return http.post<SupplierDelivery>(DELIVERIES, body);
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${DELIVERIES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export type PurchaseOrdersApi = ReturnType<typeof createPurchaseOrdersApi>;
export type PurchaseOrderLinesApi = ReturnType<typeof createPurchaseOrderLinesApi>;
export type DeliverySchedulesApi = ReturnType<typeof createDeliverySchedulesApi>;
export type SupplierDeliveriesApi = ReturnType<typeof createSupplierDeliveriesApi>;
