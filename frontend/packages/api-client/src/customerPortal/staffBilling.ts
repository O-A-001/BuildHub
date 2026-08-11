// Мизи кории КОРМАНД барои 9.3–9.5 — `/customers/contracts/`,
// `/customers/documents/`, `/customers/installment-plans/`,
// `/customers/payments/`, `/customers/payment-proofs/`.
//
// *** СЕ ҚОИДАИ ҲАТМИИ ҲАР МУТАТСИЯ ***
// 1. `expected_version` дар БАДАН меравад, на дар query: `get_expected_version`
//    -> `parse_expected_version(request.data)`; `?expected_version=…` дар
//    backend 400 `expected_version_required` медиҳад.
// 2. `DELETE` низ бадан дорад — ҳамон сабаб.
// 3. Гузаришҳои ҳолат ҲЕҶ ГОҲ дар frontend ҳисоб намешаванд: матритса дар
//    `services_contract.transition_contract` ва `services_payment` аст, ва
//    UI танҳо натиҷа ё хатои backend-ро нишон медиҳад.
//
// *** ЧАРО ҲАМАИ ACTION-ҲО ҲАСТАНД, ҲАТТО ОНҲОЕ, КИ ҲОЛО САҲИФА НАДОРАНД ***
// `__tests__/contract.test.ts` рӯйхати `@action`-ҳои `views_staff_billing.py`-ро
// бо рӯйхати даъватҳои ҳамин файл муқоиса мекунад. Action-и «фаромӯшшуда»
// маънои онро дошт, ки саҳифаи оянда роҳро аз хотир менависад — маҳз ҳамин
// хато дар Phase 4.5 ду тарафро сабз ва браузерро сафед монд.

import type {
  AdjustScheduleItemBody,
  CancelPlanBody,
  ContractApprovalBody,
  ContractPartyBody,
  ContractTransitionBody,
  ContractVersionBody,
  CustomerPaymentAllocateBody,
  DocumentVisibilityBody,
  GenerateScheduleBody,
  Paginated,
  PaymentProofReviewBody,
  PaymentReasonBody,
  RestructurePlanBody,
  SetScheduleBody,
  StaffContractCreateBody,
  StaffContractFilters,
  StaffContractUpdateBody,
  StaffCustomerContract,
  StaffCustomerDocument,
  StaffCustomerPayment,
  StaffDocumentCreateBody,
  StaffDocumentFilters,
  StaffInstallmentPlan,
  StaffInstallmentPlanCreateBody,
  StaffInstallmentPlanFilters,
  StaffInstallmentScheduleItem,
  StaffPaymentCreateBody,
  StaffPaymentFilters,
  StaffPaymentProof,
  StaffPaymentProofFilters,
  UUID,
} from "@buildhub/types";
import { STAFF_ROOT, type CustomerPortalHttp } from "./http";

const CONTRACTS = `${STAFF_ROOT}contracts/`;
const DOCUMENTS = `${STAFF_ROOT}documents/`;
const PLANS = `${STAFF_ROOT}installment-plans/`;
const PAYMENTS = `${STAFF_ROOT}payments/`;
const PAYMENT_PROOFS = `${STAFF_ROOT}payment-proofs/`;

// =============================================================================
// 9.3 — шартномаҳо
// =============================================================================
export function createStaffContractsApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffContractFilters): Promise<Paginated<StaffCustomerContract>> {
      return http.getList<StaffCustomerContract>(CONTRACTS, { ...params });
    },

    get(contractId: UUID): Promise<StaffCustomerContract> {
      return http.get<StaffCustomerContract>(`${CONTRACTS}${contractId}/`);
    },

    /** Рақами шартнома ва ҳолат ин ҷо нестанд — онҳоро сервис медиҳад. */
    create(body: StaffContractCreateBody): Promise<StaffCustomerContract> {
      return http.post<StaffCustomerContract>(CONTRACTS, body);
    },

    /** PATCH ТАНҲО дар `draft`/`prepared` (дарвозаи `ensure_contract_editable`). */
    update(
      contractId: UUID,
      body: StaffContractUpdateBody,
      expectedVersion: number
    ): Promise<StaffCustomerContract> {
      return http.patch<StaffCustomerContract>(
        `${CONTRACTS}${contractId}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Soft-delete ТАНҲО барои `draft`. Шартномаи имзошуда бо `DELETE` нест
     * намешавад — барои он `transition` ба `cancelled` ҳаст.
     */
    remove(contractId: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CONTRACTS}${contractId}/`, http.withVersion({}, expectedVersion));
    },

    transition(
      contractId: UUID,
      body: ContractTransitionBody,
      expectedVersion: number
    ): Promise<StaffCustomerContract> {
      return http.post<StaffCustomerContract>(
        `${CONTRACTS}${contractId}/transition/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Версияи НАВ — сатри нав бармегардад (`supersedes` ба кӯҳна ишора мекунад). */
    version(
      contractId: UUID,
      body: ContractVersionBody,
      expectedVersion: number
    ): Promise<StaffCustomerContract> {
      return http.post<StaffCustomerContract>(
        `${CONTRACTS}${contractId}/version/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Тарафи нав (ҳамхаридор, кафил ва ғ.) — сатри нав, версия намебарад. */
    addParty(contractId: UUID, body: ContractPartyBody): Promise<StaffCustomerContract> {
      return http.post<StaffCustomerContract>(`${CONTRACTS}${contractId}/parties/`, body);
    },

    /** Қарори тасдиқи ДОХИЛӢ — таърих, на гузариши ҳолат. */
    approve(contractId: UUID, body: ContractApprovalBody): Promise<StaffCustomerContract> {
      return http.post<StaffCustomerContract>(`${CONTRACTS}${contractId}/approve/`, body);
    },
  };
}

export function createStaffDocumentsApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffDocumentFilters): Promise<Paginated<StaffCustomerDocument>> {
      return http.getList<StaffCustomerDocument>(DOCUMENTS, { ...params });
    },

    get(documentId: UUID): Promise<StaffCustomerDocument> {
      return http.get<StaffCustomerDocument>(`${DOCUMENTS}${documentId}/`);
    },

    /** Пешфарзи backend `internal` аст — намоён кардан амали ОШКОР бошад. */
    create(body: StaffDocumentCreateBody): Promise<StaffCustomerDocument> {
      return http.post<StaffCustomerDocument>(DOCUMENTS, body);
    },

    remove(documentId: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${DOCUMENTS}${documentId}/`, http.withVersion({}, expectedVersion));
    },

    /** ЯГОНА роҳи кушодани ҳуҷҷат ба муштарӣ (`PATCH` дар backend нест). */
    visibility(
      documentId: UUID,
      body: DocumentVisibilityBody,
      expectedVersion: number
    ): Promise<StaffCustomerDocument> {
      return http.post<StaffCustomerDocument>(
        `${DOCUMENTS}${documentId}/visibility/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

// =============================================================================
// 9.4 — нақшаҳои қистҳо
// =============================================================================
export function createStaffInstallmentPlansApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffInstallmentPlanFilters): Promise<Paginated<StaffInstallmentPlan>> {
      return http.getList<StaffInstallmentPlan>(PLANS, { ...params });
    },

    get(planId: UUID): Promise<StaffInstallmentPlan> {
      return http.get<StaffInstallmentPlan>(`${PLANS}${planId}/`);
    },

    create(body: StaffInstallmentPlanCreateBody): Promise<StaffInstallmentPlan> {
      return http.post<StaffInstallmentPlan>(PLANS, body);
    },

    /** ТАНҲО нақшаи `draft` нест мешавад — вагарна `cancel`. */
    remove(planId: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${PLANS}${planId}/`, http.withVersion({}, expectedVersion));
    },

    /** Сатрҳои ҷадвал ҲАМАИ ҳолатҳо (аз ҷумла `cancelled`) — намуди корманд. */
    items(planId: UUID): Promise<Paginated<StaffInstallmentScheduleItem>> {
      return http.getList<StaffInstallmentScheduleItem>(`${PLANS}${planId}/items/`);
    },

    generateSchedule(
      planId: UUID,
      body: GenerateScheduleBody,
      expectedVersion: number
    ): Promise<StaffInstallmentPlan> {
      return http.post<StaffInstallmentPlan>(
        `${PLANS}${planId}/generate-schedule/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Ҷадвали ДАСТӢ (§35) — ҷамъи сатрҳоро худи сервис месанҷад. */
    setSchedule(
      planId: UUID,
      body: SetScheduleBody,
      expectedVersion: number
    ): Promise<StaffInstallmentPlan> {
      return http.post<StaffInstallmentPlan>(
        `${PLANS}${planId}/set-schedule/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Фаъолсозӣ — бадани дигар надорад, танҳо версия. */
    activate(planId: UUID, expectedVersion: number): Promise<StaffInstallmentPlan> {
      return http.post<StaffInstallmentPlan>(
        `${PLANS}${planId}/activate/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /** Реструктуризатсия — нақшаи НАВ (v2) бармегардад, на ҳамин сатр. */
    restructure(
      planId: UUID,
      body: RestructurePlanBody,
      expectedVersion: number
    ): Promise<StaffInstallmentPlan> {
      return http.post<StaffInstallmentPlan>(
        `${PLANS}${planId}/restructure/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      planId: UUID,
      body: CancelPlanBody,
      expectedVersion: number
    ): Promise<StaffInstallmentPlan> {
      return http.post<StaffInstallmentPlan>(
        `${PLANS}${planId}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Ислоҳи НУҚТАВИИ як сатр — ҷавоб худи сатр аст, на нақша. */
    adjust(
      planId: UUID,
      body: AdjustScheduleItemBody,
      expectedVersion: number
    ): Promise<StaffInstallmentScheduleItem> {
      return http.post<StaffInstallmentScheduleItem>(
        `${PLANS}${planId}/adjust/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

// =============================================================================
// 9.5 — пардохтҳо ва далелҳо
// =============================================================================
export function createStaffPaymentsApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffPaymentFilters): Promise<Paginated<StaffCustomerPayment>> {
      return http.getList<StaffCustomerPayment>(PAYMENTS, { ...params });
    },

    get(paymentId: UUID): Promise<StaffCustomerPayment> {
      return http.get<StaffCustomerPayment>(`${PAYMENTS}${paymentId}/`);
    },

    /** Ҳолати нав ҳамеша `pending` — тасдиқ амали ҷудогонаи молиявист. */
    create(body: StaffPaymentCreateBody): Promise<StaffCustomerPayment> {
      return http.post<StaffCustomerPayment>(PAYMENTS, body);
    },

    /** ТАНҲО пардохти `pending` нест мешавад — вагарна `reverse`. */
    remove(paymentId: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${PAYMENTS}${paymentId}/`, http.withVersion({}, expectedVersion));
    },

    allocate(
      paymentId: UUID,
      body: CustomerPaymentAllocateBody,
      expectedVersion: number
    ): Promise<StaffCustomerPayment> {
      return http.post<StaffCustomerPayment>(
        `${PAYMENTS}${paymentId}/allocate/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Тасдиқ — иҷозати ҶУДОГОНАи `customers.confirm_payments`.
     * Маҳз ин амал тавозунро тағйир медиҳад ва расидро ХУДКОР медиҳад.
     */
    confirm(paymentId: UUID, expectedVersion: number): Promise<StaffCustomerPayment> {
      return http.post<StaffCustomerPayment>(
        `${PAYMENTS}${paymentId}/confirm/`,
        http.withVersion({}, expectedVersion)
      );
    },

    reject(
      paymentId: UUID,
      body: PaymentReasonBody,
      expectedVersion: number
    ): Promise<StaffCustomerPayment> {
      return http.post<StaffCustomerPayment>(
        `${PAYMENTS}${paymentId}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Сторно — низ `customers.confirm_payments`, зеро тавозунро бармегардонад. */
    reverse(
      paymentId: UUID,
      body: PaymentReasonBody,
      expectedVersion: number
    ): Promise<StaffCustomerPayment> {
      return http.post<StaffCustomerPayment>(
        `${PAYMENTS}${paymentId}/reverse/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createStaffPaymentProofsApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffPaymentProofFilters): Promise<Paginated<StaffPaymentProof>> {
      return http.getList<StaffPaymentProof>(PAYMENT_PROOFS, { ...params });
    },

    get(proofId: UUID): Promise<StaffPaymentProof> {
      return http.get<StaffPaymentProof>(`${PAYMENT_PROOFS}${proofId}/`);
    },

    /**
     * Баррасӣ. `create_payment: true` пардохти `pending` месозад — ТАСДИҚИ
     * молиявӣ ин ҷо рух НАМЕДИҲАД (ниг. `review_proof` дар backend).
     */
    review(
      proofId: UUID,
      body: PaymentProofReviewBody,
      expectedVersion: number
    ): Promise<StaffPaymentProof> {
      return http.post<StaffPaymentProof>(
        `${PAYMENT_PROOFS}${proofId}/review/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export type StaffContractsApi = ReturnType<typeof createStaffContractsApi>;
export type StaffDocumentsApi = ReturnType<typeof createStaffDocumentsApi>;
export type StaffInstallmentPlansApi = ReturnType<typeof createStaffInstallmentPlansApi>;
export type StaffPaymentsApi = ReturnType<typeof createStaffPaymentsApi>;
export type StaffPaymentProofsApi = ReturnType<typeof createStaffPaymentProofsApi>;
