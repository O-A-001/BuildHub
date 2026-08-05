// API-и талабот, дархостҳои харид, RFQ ва нархномаҳо (Phase 6.5).
//
// RFQ ва нархнома PATCH НАДОРАНД (`http_method_names` танҳо get/post/delete):
// ҳолаташон танҳо аз флоуи issue/record-response/award тағйир меёбад.

import type { Paginated, UUID } from "@buildhub/types";
import type {
  MaterialRequirement,
  MaterialRequirementCreateBody,
  MaterialRequirementFilters,
  MaterialRequirementUpdateBody,
  ProcurementTransitionBody,
  PurchaseRequest,
  PurchaseRequestCreateBody,
  PurchaseRequestFilters,
  PurchaseRequestLine,
  PurchaseRequestLineCreateBody,
  PurchaseRequestLineFilters,
  PurchaseRequestLineUpdateBody,
  PurchaseRequestUpdateBody,
  Rfq,
  RfqAwardBody,
  RfqAwardResult,
  RfqComparison,
  RfqCreateBody,
  RfqFilters,
  RfqRecordResponseBody,
  SupplierQuotation,
  SupplierQuotationCreateBody,
  SupplierQuotationFilters,
} from "@buildhub/types/src/procurement";
import { PROCUREMENT_ROOT, type ProcurementHttp } from "./http";

const REQUIREMENTS = `${PROCUREMENT_ROOT}material-requirements/`;
const REQUESTS = `${PROCUREMENT_ROOT}purchase-requests/`;
const REQUEST_LINES = `${PROCUREMENT_ROOT}purchase-request-lines/`;
const RFQS = `${PROCUREMENT_ROOT}rfqs/`;
const QUOTATIONS = `${PROCUREMENT_ROOT}supplier-quotations/`;

export function createMaterialRequirementsApi(http: ProcurementHttp) {
  return {
    list(params?: MaterialRequirementFilters): Promise<Paginated<MaterialRequirement>> {
      return http.getList<MaterialRequirement>(REQUIREMENTS, { ...params });
    },
    get(id: UUID): Promise<MaterialRequirement> {
      return http.get<MaterialRequirement>(`${REQUIREMENTS}${id}/`);
    },
    create(body: MaterialRequirementCreateBody): Promise<MaterialRequirement> {
      return http.post<MaterialRequirement>(REQUIREMENTS, body);
    },
    update(
      id: UUID,
      body: MaterialRequirementUpdateBody,
      expectedVersion: number
    ): Promise<MaterialRequirement> {
      return http.patch<MaterialRequirement>(
        `${REQUIREMENTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${REQUIREMENTS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createPurchaseRequestsApi(http: ProcurementHttp) {
  const transition = (id: UUID, action: string) => {
    return (
      body: ProcurementTransitionBody,
      expectedVersion: number
    ): Promise<PurchaseRequest> =>
      http.post<PurchaseRequest>(
        `${REQUESTS}${id}/${action}/`,
        http.withVersion(body, expectedVersion)
      );
  };

  return {
    list(params?: PurchaseRequestFilters): Promise<Paginated<PurchaseRequest>> {
      return http.getList<PurchaseRequest>(REQUESTS, { ...params });
    },

    get(id: UUID): Promise<PurchaseRequest> {
      return http.get<PurchaseRequest>(`${REQUESTS}${id}/`);
    },

    /** Create бо сатрҳои nested; number/status/total аз сервер. */
    create(body: PurchaseRequestCreateBody): Promise<PurchaseRequest> {
      return http.post<PurchaseRequest>(REQUESTS, body);
    },

    /** Header танҳо дар draft/rejected — вагарна 422. */
    update(
      id: UUID,
      body: PurchaseRequestUpdateBody,
      expectedVersion: number
    ): Promise<PurchaseRequest> {
      return http.patch<PurchaseRequest>(
        `${REQUESTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Танҳо дархости draft ҳазф мешавад — боқимондаро бекор кунед. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${REQUESTS}${id}/`, http.withVersion({}, expectedVersion));
    },

    // --- lifecycle -----------------------------------------------------------
    submit(id: UUID, body: ProcurementTransitionBody, expectedVersion: number) {
      return transition(id, "submit")(body, expectedVersion);
    },
    approve(id: UUID, body: ProcurementTransitionBody, expectedVersion: number) {
      return transition(id, "approve")(body, expectedVersion);
    },
    reject(id: UUID, body: ProcurementTransitionBody, expectedVersion: number) {
      return transition(id, "reject")(body, expectedVersion);
    },
    cancel(id: UUID, body: ProcurementTransitionBody, expectedVersion: number) {
      return transition(id, "cancel")(body, expectedVersion);
    },
    close(id: UUID, body: ProcurementTransitionBody, expectedVersion: number) {
      return transition(id, "close")(body, expectedVersion);
    },
  };
}

export function createPurchaseRequestLinesApi(http: ProcurementHttp) {
  return {
    list(params?: PurchaseRequestLineFilters): Promise<Paginated<PurchaseRequestLine>> {
      return http.getList<PurchaseRequestLine>(REQUEST_LINES, { ...params });
    },
    get(id: UUID): Promise<PurchaseRequestLine> {
      return http.get<PurchaseRequestLine>(`${REQUEST_LINES}${id}/`);
    },
    /** Ҳар mutation-и сатр PR-ро ба draft бармегардонад (approval invalidated). */
    create(body: PurchaseRequestLineCreateBody): Promise<PurchaseRequestLine> {
      return http.post<PurchaseRequestLine>(REQUEST_LINES, body);
    },
    update(
      id: UUID,
      body: PurchaseRequestLineUpdateBody,
      expectedVersion: number
    ): Promise<PurchaseRequestLine> {
      return http.patch<PurchaseRequestLine>(
        `${REQUEST_LINES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${REQUEST_LINES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createRfqsApi(http: ProcurementHttp) {
  return {
    list(params?: RfqFilters): Promise<Paginated<Rfq>> {
      return http.getList<Rfq>(RFQS, { ...params });
    },

    get(id: UUID): Promise<Rfq> {
      return http.get<Rfq>(`${RFQS}${id}/`);
    },

    /** Create бо сатрҳо ва даъватҳо якҷоя. */
    create(body: RfqCreateBody): Promise<Rfq> {
      return http.post<Rfq>(RFQS, body);
    },

    /** Танҳо RFQ-и draft ҳазф мешавад. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${RFQS}${id}/`, http.withVersion({}, expectedVersion));
    },

    /** draft -> issued — даъватҳо ба таъминкунандагон мераванд. */
    issue(id: UUID, expectedVersion: number): Promise<Rfq> {
      return http.post<Rfq>(`${RFQS}${id}/issue/`, http.withVersion({}, expectedVersion));
    },

    /** Сабти ҷавоби таъминкунанда (бо нархномаи ихтиёрӣ). */
    recordResponse(id: UUID, body: RfqRecordResponseBody, expectedVersion: number): Promise<Rfq> {
      return http.post<Rfq>(
        `${RFQS}${id}/record-response/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Award — интихоби ОДАМ: сатрҳои нархнома + анбори PO.
     * Ҷавоб RFQ ва ҷамъбасти фармоишҳои навро дорад.
     */
    award(id: UUID, body: RfqAwardBody, expectedVersion: number): Promise<RfqAwardResult> {
      return http.post<RfqAwardResult>(`${RFQS}${id}/award/`, http.withVersion(body, expectedVersion));
    },

    /** Ҷадвали муқоиса — read-only, score-и шаффоф, ҳеҷ auto-award. */
    comparison(id: UUID): Promise<RfqComparison> {
      return http.get<RfqComparison>(`${RFQS}${id}/comparison/`);
    },
  };
}

export function createSupplierQuotationsApi(http: ProcurementHttp) {
  return {
    list(params?: SupplierQuotationFilters): Promise<Paginated<SupplierQuotation>> {
      return http.getList<SupplierQuotation>(QUOTATIONS, { ...params });
    },
    get(id: UUID): Promise<SupplierQuotation> {
      return http.get<SupplierQuotation>(`${QUOTATIONS}${id}/`);
    },
    /** Create бо сатрҳо; `line_total`/`total` танҳо аз сервер. */
    create(body: SupplierQuotationCreateBody): Promise<SupplierQuotation> {
      return http.post<SupplierQuotation>(QUOTATIONS, body);
    },
    /** Танҳо нархномаи draft ҳазф мешавад. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${QUOTATIONS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export type MaterialRequirementsApi = ReturnType<typeof createMaterialRequirementsApi>;
export type PurchaseRequestsApi = ReturnType<typeof createPurchaseRequestsApi>;
export type PurchaseRequestLinesApi = ReturnType<typeof createPurchaseRequestLinesApi>;
export type RfqsApi = ReturnType<typeof createRfqsApi>;
export type SupplierQuotationsApi = ReturnType<typeof createSupplierQuotationsApi>;
