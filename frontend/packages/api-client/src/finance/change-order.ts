// API-и фармоиши тағйирот (Phase 7.8) — `change-orders/`,
// `change-order-lines/`, `change-order-impacts/`.

import type {
  ChangeOrder,
  ChangeOrderCreateBody,
  ChangeOrderFilters,
  ChangeOrderImpact,
  ChangeOrderImpactFilters,
  ChangeOrderLine,
  ChangeOrderLineCreateBody,
  ChangeOrderLineFilters,
  ChangeOrderLineUpdateBody,
  ChangeOrderSummary,
  ChangeOrderUpdateBody,
  FinanceReasonRequiredBody,
  FinanceTransitionBody,
  Paginated,
  UUID,
} from "@buildhub/types";
import { FINANCE_ROOT, type FinanceHttp } from "./http";

const CHANGE_ORDERS = `${FINANCE_ROOT}change-orders/`;
const CHANGE_ORDER_LINES = `${FINANCE_ROOT}change-order-lines/`;
const CHANGE_ORDER_IMPACTS = `${FINANCE_ROOT}change-order-impacts/`;

export function createChangeOrdersApi(http: FinanceHttp) {
  return {
    list(params?: ChangeOrderFilters): Promise<Paginated<ChangeOrder>> {
      return http.getList<ChangeOrder>(CHANGE_ORDERS, { ...params });
    },

    get(id: UUID): Promise<ChangeOrder> {
      return http.get<ChangeOrder>(`${CHANGE_ORDERS}${id}/`);
    },

    /** `reason` ҲАТМӢ дар ҳар се қабат: шакл, service ва БАЗА. */
    create(body: ChangeOrderCreateBody): Promise<ChangeOrder> {
      return http.post<ChangeOrder>(CHANGE_ORDERS, body);
    },

    /** ТАНҲО дар `draft`; `cost_impact` ҳеҷ гоҳ аз клиент қабул намешавад. */
    update(
      id: UUID,
      body: ChangeOrderUpdateBody,
      expectedVersion: number
    ): Promise<ChangeOrder> {
      return http.patch<ChangeOrder>(
        `${CHANGE_ORDERS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    submit(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ChangeOrder> {
      return http.post<ChangeOrder>(
        `${CHANGE_ORDERS}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Тасдиқ ≠ татбиқ: пул пас аз `approve` ҳанӯз ҳисоб НАШУДААСТ. */
    approve(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ChangeOrder> {
      return http.post<ChangeOrder>(
        `${CHANGE_ORDERS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reject(
      id: UUID,
      body: FinanceReasonRequiredBody,
      expectedVersion: number
    ): Promise<ChangeOrder> {
      return http.post<ChangeOrder>(
        `${CHANGE_ORDERS}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      id: UUID,
      body: FinanceReasonRequiredBody,
      expectedVersion: number
    ): Promise<ChangeOrder> {
      return http.post<ChangeOrder>(
        `${CHANGE_ORDERS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reopen(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ChangeOrder> {
      return http.post<ChangeOrder>(
        `${CHANGE_ORDERS}${id}/reopen/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * ТАТБИҚ: буҷет + шартнома + ӯҳдадорӣ дар ЯК транзаксия ва ЯК бор.
     *
     * Идемпотентӣ дар сатҳи БАЗА баста аст
     * (`uq_change_order_impact_target`): дархости дуюм 409 мегирад, на
     * таъсири дукарата. Ҷавоб худи CO бо `impacts`-и пуршуда аст.
     */
    apply(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<ChangeOrder> {
      return http.post<ChangeOrder>(
        `${CHANGE_ORDERS}${id}/apply/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Таъсир + буҷети аслӣ/ҷорӣ — се рақами буҷет ошкоро ҷудо. */
    summary(id: UUID): Promise<ChangeOrderSummary> {
      return http.get<ChangeOrderSummary>(`${CHANGE_ORDERS}${id}/summary/`);
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CHANGE_ORDERS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createChangeOrderLinesApi(http: FinanceHttp) {
  return {
    list(params?: ChangeOrderLineFilters): Promise<Paginated<ChangeOrderLine>> {
      return http.getList<ChangeOrderLine>(CHANGE_ORDER_LINES, { ...params });
    },

    get(id: UUID): Promise<ChangeOrderLine> {
      return http.get<ChangeOrderLine>(`${CHANGE_ORDER_LINES}${id}/`);
    },

    /** `unit_rate` метавонад МАНФӢ бошад — камкунии ҳаҷм. */
    create(body: ChangeOrderLineCreateBody): Promise<ChangeOrderLine> {
      return http.post<ChangeOrderLine>(CHANGE_ORDER_LINES, body);
    },

    update(
      id: UUID,
      body: ChangeOrderLineUpdateBody,
      expectedVersion: number
    ): Promise<ChangeOrderLine> {
      return http.patch<ChangeOrderLine>(
        `${CHANGE_ORDER_LINES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CHANGE_ORDER_LINES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createChangeOrderImpactsApi(http: FinanceHttp) {
  return {
    /**
     * Реестри ПУРРА хонданӣ: impact далели ТАҒЙИРНОПАЗИРи «чӣ ба чӣ иваз
     * шуд» аст. Он танҳо аз `change-orders/{id}/apply/` таваллуд мешавад.
     */
    list(params?: ChangeOrderImpactFilters): Promise<Paginated<ChangeOrderImpact>> {
      return http.getList<ChangeOrderImpact>(CHANGE_ORDER_IMPACTS, { ...params });
    },

    get(id: UUID): Promise<ChangeOrderImpact> {
      return http.get<ChangeOrderImpact>(`${CHANGE_ORDER_IMPACTS}${id}/`);
    },
  };
}

export type ChangeOrdersApi = ReturnType<typeof createChangeOrdersApi>;
export type ChangeOrderLinesApi = ReturnType<typeof createChangeOrderLinesApi>;
export type ChangeOrderImpactsApi = ReturnType<typeof createChangeOrderImpactsApi>;
