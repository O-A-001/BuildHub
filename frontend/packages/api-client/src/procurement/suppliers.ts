// API-и таъминкунандагон — `/procurement/suppliers/` ва сатрҳои тобеъ.
//
// Гузаришҳои ҳолат ҳар кадом роҳи ҷудогона доранд (submit-for-review,
// approve, suspend, block, archive) — матритса дар `services_suppliers` аст
// ва ин ҷо такрор намешавад.

import type { Paginated, UUID } from "@buildhub/types";
import type {
  ProcurementListParams,
  ProcurementTransitionBody,
  Supplier,
  SupplierAddress,
  SupplierAddressCreateBody,
  SupplierAddressUpdateBody,
  SupplierBankDetail,
  SupplierBankDetailCreateBody,
  SupplierCategory,
  SupplierCategoryCreateBody,
  SupplierCategoryUpdateBody,
  SupplierContact,
  SupplierContactCreateBody,
  SupplierContactUpdateBody,
  SupplierContract,
  SupplierContractCreateBody,
  SupplierContractUpdateBody,
  SupplierCreateBody,
  SupplierDocument,
  SupplierDocumentCreateBody,
  SupplierDocumentUpdateBody,
  SupplierEvaluation,
  SupplierEvaluationCreateBody,
  SupplierEvaluationUpdateBody,
  SupplierFilters,
  SupplierUpdateBody,
} from "@buildhub/types/src/procurement";
import { PROCUREMENT_ROOT, type ProcurementHttp } from "./http";

const SUPPLIERS = `${PROCUREMENT_ROOT}suppliers/`;

export function createSuppliersApi(http: ProcurementHttp) {
  // Танҳо `submit-for-review` дар backend `@idempotent` дорад; гузаришҳои
  // дигар калид намегиранд ва `undefined` мемонанд.
  const transition = (id: UUID, action: string) => {
    return (
      body: ProcurementTransitionBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<Supplier> =>
      http.post<Supplier>(
        `${SUPPLIERS}${id}/${action}/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
      );
  };

  return {
    list(params?: SupplierFilters): Promise<Paginated<Supplier>> {
      return http.getList<Supplier>(SUPPLIERS, { ...params });
    },

    get(id: UUID): Promise<Supplier> {
      return http.get<Supplier>(`${SUPPLIERS}${id}/`);
    },

    /** Таъминкунандаи нав ҳамеша `draft` аст; `supplier_code` autogen. */
    create(body: SupplierCreateBody, idempotencyKey?: string): Promise<Supplier> {
      return http.post<Supplier>(SUPPLIERS, body, idempotencyKey);
    },

    update(id: UUID, body: SupplierUpdateBody, expectedVersion: number): Promise<Supplier> {
      return http.patch<Supplier>(`${SUPPLIERS}${id}/`, http.withVersion(body, expectedVersion));
    },

    /** Танҳо то пайдо шудани ҳуҷҷат/шартнома — баъд роҳи ягона бойгонист. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${SUPPLIERS}${id}/`, http.withVersion({}, expectedVersion));
    },

    // --- гузаришҳои ҳолат ----------------------------------------------------
    /** draft -> pending_review. */
    submitForReview(
      id: UUID,
      body: ProcurementTransitionBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<Supplier> {
      return transition(id, "submit-for-review")(body, expectedVersion, idempotencyKey);
    },

    /** pending_review -> approved ё suspended -> approved (реактиватсия). */
    approve(id: UUID, body: ProcurementTransitionBody, expectedVersion: number): Promise<Supplier> {
      return transition(id, "approve")(body, expectedVersion);
    },

    suspend(id: UUID, body: ProcurementTransitionBody, expectedVersion: number): Promise<Supplier> {
      return transition(id, "suspend")(body, expectedVersion);
    },

    block(id: UUID, body: ProcurementTransitionBody, expectedVersion: number): Promise<Supplier> {
      return transition(id, "block")(body, expectedVersion);
    },

    archive(id: UUID, body: ProcurementTransitionBody, expectedVersion: number): Promise<Supplier> {
      return transition(id, "archive")(body, expectedVersion);
    },

    // --- PII: реквизити бонкӣ (танҳо бо procurement.manage) ------------------
    /** Рӯйхати ХОМи шакли ПУРРА — на nested-и маскшуда. */
    listBankDetails(id: UUID): Promise<SupplierBankDetail[]> {
      return http.get<SupplierBankDetail[]>(`${SUPPLIERS}${id}/bank-details/`);
    },

    /** Реквизити нав; audit танҳо рақами МАСКшударо сабт мекунад. */
    addBankDetail(id: UUID, body: SupplierBankDetailCreateBody): Promise<SupplierBankDetail> {
      return http.post<SupplierBankDetail>(`${SUPPLIERS}${id}/bank-details/`, body);
    },
  };
}

/**
 * CRUD-и умумии сатрҳои тобеи Supplier — ҳама ҳамон панҷ методро доранд
 * (`_SupplierChildViewSet` дар backend), бинобар ин як фабрикаи generic кофист.
 */
function createSupplierChildApi<
  TRow,
  TCreate,
  TUpdate extends object,
  TFilters extends ProcurementListParams,
>(
  http: ProcurementHttp,
  path: string
) {
  return {
    list(params?: TFilters): Promise<Paginated<TRow>> {
      return http.getList<TRow>(path, { ...params });
    },
    get(id: UUID): Promise<TRow> {
      return http.get<TRow>(`${path}${id}/`);
    },
    create(body: TCreate): Promise<TRow> {
      return http.post<TRow>(path, body);
    },
    update(id: UUID, body: TUpdate, expectedVersion: number): Promise<TRow> {
      return http.patch<TRow>(`${path}${id}/`, http.withVersion(body, expectedVersion));
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${path}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

/** Филтрҳои сатрҳои тобеъ — ҳама `?supplier=` доранд, боқӣ аз `filterset_fields`. */
export type SupplierContactFilters = ProcurementListParams & {
  supplier?: UUID;
  is_primary?: boolean;
};
export type SupplierAddressFilters = ProcurementListParams & { supplier?: UUID; kind?: string };
export type SupplierDocumentFilters = ProcurementListParams & { supplier?: UUID; kind?: string };
export type SupplierEvaluationFilters = ProcurementListParams & {
  supplier?: UUID;
  period?: string;
  manual?: boolean;
};
export type SupplierContractFilters = ProcurementListParams & { supplier?: UUID; status?: string };

export function createSupplierCategoriesApi(http: ProcurementHttp) {
  return createSupplierChildApi<
    SupplierCategory,
    SupplierCategoryCreateBody,
    SupplierCategoryUpdateBody,
    ProcurementListParams
  >(http, `${PROCUREMENT_ROOT}supplier-categories/`);
}

export function createSupplierContactsApi(http: ProcurementHttp) {
  return createSupplierChildApi<
    SupplierContact,
    SupplierContactCreateBody,
    SupplierContactUpdateBody,
    SupplierContactFilters
  >(http, `${PROCUREMENT_ROOT}supplier-contacts/`);
}

export function createSupplierAddressesApi(http: ProcurementHttp) {
  return createSupplierChildApi<
    SupplierAddress,
    SupplierAddressCreateBody,
    SupplierAddressUpdateBody,
    SupplierAddressFilters
  >(http, `${PROCUREMENT_ROOT}supplier-addresses/`);
}

export function createSupplierDocumentsApi(http: ProcurementHttp) {
  return createSupplierChildApi<
    SupplierDocument,
    SupplierDocumentCreateBody,
    SupplierDocumentUpdateBody,
    SupplierDocumentFilters
  >(http, `${PROCUREMENT_ROOT}supplier-documents/`);
}

export function createSupplierEvaluationsApi(http: ProcurementHttp) {
  return createSupplierChildApi<
    SupplierEvaluation,
    SupplierEvaluationCreateBody,
    SupplierEvaluationUpdateBody,
    SupplierEvaluationFilters
  >(http, `${PROCUREMENT_ROOT}supplier-evaluations/`);
}

export function createSupplierContractsApi(http: ProcurementHttp) {
  return createSupplierChildApi<
    SupplierContract,
    SupplierContractCreateBody,
    SupplierContractUpdateBody,
    SupplierContractFilters
  >(http, `${PROCUREMENT_ROOT}supplier-contracts/`);
}

export type SuppliersApi = ReturnType<typeof createSuppliersApi>;
export type SupplierCategoriesApi = ReturnType<typeof createSupplierCategoriesApi>;
export type SupplierContactsApi = ReturnType<typeof createSupplierContactsApi>;
export type SupplierAddressesApi = ReturnType<typeof createSupplierAddressesApi>;
export type SupplierDocumentsApi = ReturnType<typeof createSupplierDocumentsApi>;
export type SupplierEvaluationsApi = ReturnType<typeof createSupplierEvaluationsApi>;
export type SupplierContractsApi = ReturnType<typeof createSupplierContractsApi>;
