// API-и ҳисобнома ва пардохт (Phase 7.5) — `invoices/`, `invoice-lines/`,
// `payments/`, `payment-allocations/`.

import type {
  FinanceTransitionBody,
  InvoiceAttachment,
  InvoiceAttachmentCreateBody,
  InvoiceAttachmentRemoveBody,
  InvoiceMatchResult,
  InvoiceSummary,
  Paginated,
  PaymentAllocateBody,
  PaymentAllocation,
  PaymentAllocationFilters,
  PaymentRecord,
  PaymentRecordCreateBody,
  PaymentRecordFilters,
  PaymentSummary,
  UUID,
  VendorInvoice,
  VendorInvoiceCreateBody,
  VendorInvoiceFilters,
  VendorInvoiceLine,
  VendorInvoiceLineCreateBody,
  VendorInvoiceLineFilters,
  VendorInvoiceLineUpdateBody,
  VendorInvoiceUpdateBody,
} from "@buildhub/types";
import { FINANCE_ROOT, type FinanceHttp } from "./http";

const INVOICES = `${FINANCE_ROOT}invoices/`;
const INVOICE_LINES = `${FINANCE_ROOT}invoice-lines/`;
const PAYMENTS = `${FINANCE_ROOT}payments/`;
const PAYMENT_ALLOCATIONS = `${FINANCE_ROOT}payment-allocations/`;

export function createVendorInvoicesApi(http: FinanceHttp) {
  return {
    list(params?: VendorInvoiceFilters): Promise<Paginated<VendorInvoice>> {
      return http.getList<VendorInvoice>(INVOICES, { ...params });
    },

    get(id: UUID): Promise<VendorInvoice> {
      return http.get<VendorInvoice>(`${INVOICES}${id}/`);
    },

    /**
     * `claimed_total` ДАЪВОи муҳосиб аст (рақами коғаз), на таъиноти ҷамъ:
     * сервер ҳисоби худро бо он муқоиса мекунад ва фарқро 422
     * `invoice_total_invalid` медиҳад. Такрори `(supplier, invoice_number)`
     * дар сатҳи БАЗА 409 `invoice_duplicate` мегирад — ҳимоя аз пардохти
     * дукарата.
     */
    create(body: VendorInvoiceCreateBody): Promise<VendorInvoice> {
      return http.post<VendorInvoice>(INVOICES, body);
    },

    /** ТАНҲО дар `draft` (гейт дар service). */
    update(
      id: UUID,
      body: VendorInvoiceUpdateBody,
      expectedVersion: number
    ): Promise<VendorInvoice> {
      return http.patch<VendorInvoice>(
        `${INVOICES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    submit(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<VendorInvoice> {
      return http.post<VendorInvoice>(
        `${INVOICES}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Тасдиқ хароҷоти `actual` месозад ва accrual-и GRN-ро сторно мекунад. */
    approve(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<VendorInvoice> {
      return http.post<VendorInvoice>(
        `${INVOICES}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reject(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<VendorInvoice> {
      return http.post<VendorInvoice>(
        `${INVOICES}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Ҳисобномаи баҳсӣ то ҳалли баҳс ПАРДОХТ НАМЕШАВАД. */
    dispute(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<VendorInvoice> {
      return http.post<VendorInvoice>(
        `${INVOICES}${id}/dispute/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<VendorInvoice> {
      return http.post<VendorInvoice>(
        `${INVOICES}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reopen(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<VendorInvoice> {
      return http.post<VendorInvoice>(
        `${INVOICES}${id}/reopen/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Мутобиқати сеҷониба (PO/GRN/Invoice) — `POST`, на `GET`.
     *
     * 【ЧАРО POST】 он `match_status`/`match_flags`-и ҳуҷҷатро МЕНАВИСАД.
     * `GET`-и навишткунанда қоидаи idempotency-и HTTP-ро мешикаст ва ҳар
     * кэши миёнаравӣ метавонист онро такрор кунад.
     */
    match(id: UUID): Promise<InvoiceMatchResult> {
      return http.post<InvoiceMatchResult>(`${INVOICES}${id}/match/`);
    },

    summary(id: UUID): Promise<InvoiceSummary> {
      return http.get<InvoiceSummary>(`${INVOICES}${id}/summary/`);
    },

    /** Рӯйхати сканҳои ҳуҷҷат (`GET` -и ҳамон роҳи `attachments/`). */
    attachments(id: UUID): Promise<InvoiceAttachment[]> {
      return http.get<InvoiceAttachment[]>(`${INVOICES}${id}/attachments/`);
    },

    /** Файл бояд аллакай дар `files` бо presigned PUT бор шуда бошад. */
    addAttachment(id: UUID, body: InvoiceAttachmentCreateBody): Promise<InvoiceAttachment> {
      return http.post<InvoiceAttachment>(`${INVOICES}${id}/attachments/`, body);
    },

    /**
     * `DELETE` бо БАДАН аз навъи ДИГАР: ин ҷо `{ attachment }` меравад, на
     * `expected_version` — роҳ ба худи замима ишора намекунад, бинобар ин
     * ID-и он дар бадан меояд (`InvoiceAttachmentRemoveSerializer`).
     */
    removeAttachment(id: UUID, body: InvoiceAttachmentRemoveBody): Promise<void> {
      return http.del(`${INVOICES}${id}/attachments/`, body);
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${INVOICES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createVendorInvoiceLinesApi(http: FinanceHttp) {
  return {
    list(params?: VendorInvoiceLineFilters): Promise<Paginated<VendorInvoiceLine>> {
      return http.getList<VendorInvoiceLine>(INVOICE_LINES, { ...params });
    },

    get(id: UUID): Promise<VendorInvoiceLine> {
      return http.get<VendorInvoiceLine>(`${INVOICE_LINES}${id}/`);
    },

    /** `amount` НЕСТ — сервер онро аз `quantity × unit_rate` мебарорад. */
    create(body: VendorInvoiceLineCreateBody): Promise<VendorInvoiceLine> {
      return http.post<VendorInvoiceLine>(INVOICE_LINES, body);
    },

    update(
      id: UUID,
      body: VendorInvoiceLineUpdateBody,
      expectedVersion: number
    ): Promise<VendorInvoiceLine> {
      return http.patch<VendorInvoiceLine>(
        `${INVOICE_LINES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${INVOICE_LINES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createPaymentRecordsApi(http: FinanceHttp) {
  return {
    list(params?: PaymentRecordFilters): Promise<Paginated<PaymentRecord>> {
      return http.getList<PaymentRecord>(PAYMENTS, { ...params });
    },

    get(id: UUID): Promise<PaymentRecord> {
      return http.get<PaymentRecord>(`${PAYMENTS}${id}/`);
    },

    /**
     * `auto_post` пешфарз `true` — роҳи асосии муҳосиб «пул рафт — сабт кун».
     *
     * Идемпотентӣ дар сатҳи БАЗА аз рӯи `payment_reference` таъмин мешавад:
     * retry-и шабака ба ҷои пардохти дуюм ҳамон сатрро бармегардонад.
     */
    create(body: PaymentRecordCreateBody): Promise<PaymentRecord> {
      return http.post<PaymentRecord>(PAYMENTS, body);
    },

    /**
     * `draft` -> `posted`. Роҳи `post/` аст (`url_path="post"`), гарчанде
     * методи Python `post_payment` ном дорад — `post` дар `APIView` номи
     * банди HTTP аст ва бархӯрд мекард.
     */
    post(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<PaymentRecord> {
      return http.post<PaymentRecord>(
        `${PAYMENTS}${id}/post/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Сторно — ҳуҷҷати НАВ месозад, сатри кӯҳнаро тоза НАМЕКУНАД.
     *
     * Ҷавоб пардохти АСЛӢ бо `reversed_by`-и пуршуда аст; ҳуҷҷати сторно
     * тавассути ҳамон ID хонда мешавад.
     */
    reverse(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<PaymentRecord> {
      return http.post<PaymentRecord>(
        `${PAYMENTS}${id}/reverse/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      id: UUID,
      body: FinanceTransitionBody,
      expectedVersion: number
    ): Promise<PaymentRecord> {
      return http.post<PaymentRecord>(
        `${PAYMENTS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Тақсими ҶОРӢ (`GET` -и ҳамон роҳ) — БЕ саҳифабандӣ. */
    allocations(id: UUID): Promise<PaymentAllocation[]> {
      return http.get<PaymentAllocation[]>(`${PAYMENTS}${id}/allocations/`);
    },

    /**
     * Тақсимро ПУРРА аз нав менависад — танҳо дар `draft`.
     *
     * ҚОИДАИ ОҲАНИН: `Σ allocation.amount == payment.amount`; фарқ маънои
     * «пул ба ҷое рафт, ки мо намедонем» медод.
     */
    allocate(
      id: UUID,
      body: PaymentAllocateBody,
      expectedVersion: number
    ): Promise<PaymentAllocation[]> {
      return http.post<PaymentAllocation[]>(
        `${PAYMENTS}${id}/allocations/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Ҷамъбаст — БЕ ҳеҷ маълумоти махфӣ (`payment_reference` нест). */
    summary(id: UUID): Promise<PaymentSummary> {
      return http.get<PaymentSummary>(`${PAYMENTS}${id}/summary/`);
    },
  };
}

export function createPaymentAllocationsApi(http: FinanceHttp) {
  return {
    /**
     * Реестри ПУРРА хонданӣ. Навишт танҳо аз худи пардохт меравад
     * (`payments/{id}/allocations/`) — вагарна `paid_amount`-и ҳисобнома бе
     * ҳеҷ пардохти воқеӣ тағйир меёфт.
     */
    list(params?: PaymentAllocationFilters): Promise<Paginated<PaymentAllocation>> {
      return http.getList<PaymentAllocation>(PAYMENT_ALLOCATIONS, { ...params });
    },

    get(id: UUID): Promise<PaymentAllocation> {
      return http.get<PaymentAllocation>(`${PAYMENT_ALLOCATIONS}${id}/`);
    },
  };
}

export type VendorInvoicesApi = ReturnType<typeof createVendorInvoicesApi>;
export type VendorInvoiceLinesApi = ReturnType<typeof createVendorInvoiceLinesApi>;
export type PaymentRecordsApi = ReturnType<typeof createPaymentRecordsApi>;
export type PaymentAllocationsApi = ReturnType<typeof createPaymentAllocationsApi>;
