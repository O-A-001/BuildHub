// Шартнома, ҳуҷҷат, қистҳо, пардохт ва тавозун дар портали МУШТАРӢ
// (Phase 9.3–9.5) — `/portal/…`.
//
// *** ТАНҲО ХОНДАН, ба ҷуз ЯК амал ***
// Ҳамаи viewset-ҳои `views_portal_billing.py` `http_method_names`-и худро
// ошкоро ба `["get", "head", "options"]` маҳдуд мекунанд; истиснои ягона
// `PortalPaymentProofViewSet` аст (`get`+`post`). Аз ин рӯ ин ҷо ҳеҷ
// `update`/`remove` НЕСТ ва набудани онҳо қасдан аст — саҳифаи оянда
// тасодуфан тугмаи «таҳрир» насозад.
//
// *** ЧАРО `balance` РӮЙХАТ АСТ, ВАЛЕ ФУНКСИЯ `get` НОМ ДОРАД ***
// Дар backend `PortalBalanceViewSet` бо `router.register("balance", …)` сабт
// шудааст ва ҷавоби `list` як ОБЪЕКТ аст, на саҳифа: тавозун ҳамеша аз они
// ХУДИ дархосткунанда мебошад ва ID дар роҳ маъно надорад. Барои клиент ин
// «як объектро гир» аст, бинобар ин `http.get` (на `getList`) даъват мешавад
// ва ном `get` аст — шакли роҳ (`balance/`) аз serializer, на аз ном меояд.

import type {
  CustomerBalance,
  CustomerContractDetail,
  CustomerContractFilters,
  CustomerContractListItem,
  CustomerDocument,
  CustomerDocumentDownload,
  CustomerDocumentFilters,
  CustomerInstallmentFilters,
  CustomerInstallmentPlan,
  CustomerPayment,
  CustomerPaymentFilters,
  CustomerPaymentProofFilters,
  CustomerReceipt,
  Paginated,
  PaymentProof,
  PaymentProofCreateBody,
  UUID,
} from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const CONTRACTS = `${PORTAL_ROOT}contracts/`;
const DOCUMENTS = `${PORTAL_ROOT}documents/`;
const INSTALLMENTS = `${PORTAL_ROOT}installments/`;
const PAYMENTS = `${PORTAL_ROOT}payments/`;
const PAYMENT_PROOFS = `${PORTAL_ROOT}payment-proofs/`;
const BALANCE = `${PORTAL_ROOT}balance/`;

/** `GET /portal/contracts/` — «шартномаҳои ман». */
export function createPortalContractsApi(http: CustomerPortalHttp) {
  return {
    /**
     * Рӯйхати шартномаҳои НАМОЁН.
     *
     * `draft` умуман намеояд: `customer_visible_contracts` онро аз queryset
     * мебарорад, бинобар ин ҳатто `retrieve` 404 медиҳад (на 403) — ҷавоби
     * 403 худи мавҷудияти ҳуҷҷатро тасдиқ мекард (§98).
     */
    list(params?: CustomerContractFilters): Promise<Paginated<CustomerContractListItem>> {
      return http.getList<CustomerContractListItem>(CONTRACTS, { ...params });
    },

    /** Тафсилот бо тарафҳо ва шумораи ҳуҷҷатҳои намоён. */
    get(contractId: UUID): Promise<CustomerContractDetail> {
      return http.get<CustomerContractDetail>(`${CONTRACTS}${contractId}/`);
    },
  };
}

/** `GET /portal/documents/` + `…/{id}/download/`. */
export function createPortalDocumentsApi(http: CustomerPortalHttp) {
  return {
    list(params?: CustomerDocumentFilters): Promise<Paginated<CustomerDocument>> {
      return http.getList<CustomerDocument>(DOCUMENTS, { ...params });
    },

    get(documentId: UUID): Promise<CustomerDocument> {
      return http.get<CustomerDocument>(`${DOCUMENTS}${documentId}/`);
    },

    /**
     * URL-и имзошудаи КӮТОҲМУДДАТ.
     *
     * Натиҷа дар state нигоҳ дошта НАМЕШАВАД: он баъди `expires_in` сония
     * мемирад ва линки кӯҳна ба хатои анбор мебурд. Ҳар пахши тугма дархости
     * нав мекунад.
     */
    download(documentId: UUID): Promise<CustomerDocumentDownload> {
      return http.get<CustomerDocumentDownload>(`${DOCUMENTS}${documentId}/download/`);
    },
  };
}

/** `GET /portal/installments/` — нақша + ҷадвал + ҷамъбаст дар ЯК ҷавоб. */
export function createPortalInstallmentsApi(http: CustomerPortalHttp) {
  return {
    list(params?: CustomerInstallmentFilters): Promise<Paginated<CustomerInstallmentPlan>> {
      return http.getList<CustomerInstallmentPlan>(INSTALLMENTS, { ...params });
    },

    get(planId: UUID): Promise<CustomerInstallmentPlan> {
      return http.get<CustomerInstallmentPlan>(`${INSTALLMENTS}${planId}/`);
    },
  };
}

/** `GET /portal/payments/` + `…/{id}/receipt/`. */
export function createPortalPaymentsApi(http: CustomerPortalHttp) {
  return {
    list(params?: CustomerPaymentFilters): Promise<Paginated<CustomerPayment>> {
      return http.getList<CustomerPayment>(PAYMENTS, { ...params });
    },

    get(paymentId: UUID): Promise<CustomerPayment> {
      return http.get<CustomerPayment>(`${PAYMENTS}${paymentId}/`);
    },

    /**
     * Расиди ЯХКАРДА. Барои пардохти бе расид backend
     * `customer_document_not_found` медиҳад — UI бояд тугмаро танҳо ҳангоми
     * `has_receipt === true` нишон диҳад.
     */
    receipt(paymentId: UUID): Promise<CustomerReceipt> {
      return http.get<CustomerReceipt>(`${PAYMENTS}${paymentId}/receipt/`);
    },
  };
}

/**
 * `GET/POST /portal/payment-proofs/` — ЯГОНА ҷои навиштани муштарӣ.
 *
 * `update`/`remove` ҚАСДАН нестанд: далели фиристодашуда таърих аст ва
 * таҳрири он маънои иваз кардани ҳуҷҷатеро дошт, ки корманд аллакай дида
 * истодааст (backend низ `PUT`/`PATCH`/`DELETE`-ро надорад).
 */
export function createPortalPaymentProofsApi(http: CustomerPortalHttp) {
  return {
    list(params?: CustomerPaymentProofFilters): Promise<Paginated<PaymentProof>> {
      return http.getList<PaymentProof>(PAYMENT_PROOFS, { ...params });
    },

    get(proofId: UUID): Promise<PaymentProof> {
      return http.get<PaymentProof>(`${PAYMENT_PROOFS}${proofId}/`);
    },

    /**
     * Боркунии далел. `expected_version` НЕСТ — сатр ҳанӯз вуҷуд надорад.
     *
     * Файл бояд аллакай `ready` бошад (presign -> PUT -> complete): backend
     * танҳо `id`-и `FileObject`-и ҳамин tenant-ро қабул мекунад.
     */
    create(body: PaymentProofCreateBody): Promise<PaymentProof> {
      return http.post<PaymentProof>(PAYMENT_PROOFS, body);
    },
  };
}

/** `GET /portal/balance/` — тавозуни ХУДИ дархосткунанда. */
export function createPortalBalanceApi(http: CustomerPortalHttp) {
  return {
    /**
     * Ҳамаи ададҳо аз сервер (§42): `contract_value`, `down_payment`,
     * `paid`, `outstanding`, `overdue`, `next_due_*`. Клиент ҳеҷ якеро аз нав
     * ҳисоб намекунад.
     */
    get(): Promise<CustomerBalance> {
      return http.get<CustomerBalance>(BALANCE);
    },
  };
}

export type PortalContractsApi = ReturnType<typeof createPortalContractsApi>;
export type PortalDocumentsApi = ReturnType<typeof createPortalDocumentsApi>;
export type PortalInstallmentsApi = ReturnType<typeof createPortalInstallmentsApi>;
export type PortalPaymentsApi = ReturnType<typeof createPortalPaymentsApi>;
export type PortalPaymentProofsApi = ReturnType<typeof createPortalPaymentProofsApi>;
export type PortalBalanceApi = ReturnType<typeof createPortalBalanceApi>;
