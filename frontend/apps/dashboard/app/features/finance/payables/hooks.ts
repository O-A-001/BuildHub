"use client";

// Хониши маълумоти пардохтшаванда — бастани `client.finance.*` ба hook-ҳои
// муштараки модул. Ҳеҷ саҳифа `fetch`-и хом намефиристад; ҳимояи ҷавоби кӯҳна
// ва бекоркунӣ аз `useFinanceQuery` ройгон меояд.
//
// ҚОИДАИ `enabled`: дархост танҳо вақте меравад, ки ID лозимӣ маълум бошад.
// ҚОИДАИ `keepPreviousData`: ҷадвал `true`, тафсилот `false`.
//
// ҶАМЪҲО ИН ҶО ҲИСОБ НАМЕШАВАНД: ҳар `summary/` дархости ҶУДОГОНАИ сервер
// аст, зеро ҳамон рақамро дар клиент аз сатрҳо ҷамъ кардан (`parseFloat`)
// дар молия хатои дақиқӣ медиҳад ва бо ledger-и backend ихтилоф месозад.

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated } from "@buildhub/types";
import type {
  Commitment,
  ContractMilestone,
  ContractRevision,
  ContractSummary,
  InvoiceSummary,
  PaymentAllocation,
  PaymentRecord,
  ProjectContract,
  VendorInvoice,
} from "@buildhub/types/src/finance";
import {
  useFinanceList,
  useFinanceQuery,
  type FinanceListState,
  type FinanceQueryState,
} from "../shared";
import {
  COMMITMENT_FILTER_DEFAULTS,
  CONTRACT_FILTER_DEFAULTS,
  INVOICE_FILTER_DEFAULTS,
  PAYMENT_FILTER_DEFAULTS,
  toQuery,
  type CommitmentFilterValues,
  type ContractFilterValues,
  type InvoiceFilterValues,
  type PaymentFilterValues,
} from "./constants";

/** Рӯйхатҳои дохилии як ҳуҷҷат — саҳифабандии UI надоранд. */
const NESTED_PAGE_SIZE = 100;

// =============================================================================
// 1. Шартномаи лоиҳа (7.4)
// =============================================================================

export function useContractList(): FinanceListState<ProjectContract, ContractFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ContractFilterValues & { page: number; page_size: number }) =>
      client.finance.contracts.list(toQuery(params)),
    [client]
  );
  return useFinanceList<ProjectContract, ContractFilterValues>({
    defaults: CONTRACT_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useProjectContract(id: string): FinanceQueryState<ProjectContract> {
  const { client } = useAuth();
  return useFinanceQuery<ProjectContract>(() => client.finance.contracts.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/** Ҷамъи сатрҳо/марҳилаҳо ва ӯҳдадории КУШОДА — ҳамааш аз СЕРВЕР. */
export function useContractSummary(id: string): FinanceQueryState<ContractSummary> {
  const { client } = useAuth();
  return useFinanceQuery<ContractSummary>(() => client.finance.contracts.summary(id), {
    deps: [id],
    enabled: id !== "",
  });
}

export function useContractRevisions(
  contractId: string
): FinanceQueryState<Paginated<ContractRevision>> {
  const { client } = useAuth();
  return useFinanceQuery<Paginated<ContractRevision>>(
    () =>
      client.finance.contractRevisions.list({
        contract: contractId,
        page_size: NESTED_PAGE_SIZE,
      }),
    { deps: [contractId], enabled: contractId !== "" }
  );
}

export function useContractMilestones(
  contractId: string
): FinanceQueryState<Paginated<ContractMilestone>> {
  const { client } = useAuth();
  return useFinanceQuery<Paginated<ContractMilestone>>(
    () =>
      client.finance.contractMilestones.list({
        contract: contractId,
        page_size: NESTED_PAGE_SIZE,
      }),
    { deps: [contractId], enabled: contractId !== "" }
  );
}

/** Ҳисобномаҳои ҲАМИН шартнома (`?contract=`). */
export function useContractInvoices(
  contractId: string
): FinanceQueryState<Paginated<VendorInvoice>> {
  const { client } = useAuth();
  return useFinanceQuery<Paginated<VendorInvoice>>(
    () => client.finance.invoices.list({ contract: contractId, page_size: NESTED_PAGE_SIZE }),
    { deps: [contractId], enabled: contractId !== "" }
  );
}

/**
 * Ӯҳдадории шартнома аз рӯи `commitment_id`-и ҷамъбаст.
 *
 * Реестри `commitments/` филтри `source_id` НАДОРАД, бинобар ин роҳи ягонаи
 * дуруст ҳамин аст: `summary/` -> ID -> `commitments/{id}/`. То тасдиқ
 * `commitment_id` `null` аст ва дархост умуман намеравад.
 */
export function useCommitment(commitmentId: string): FinanceQueryState<Commitment> {
  const { client } = useAuth();
  return useFinanceQuery<Commitment>(() => client.finance.commitments.get(commitmentId), {
    deps: [commitmentId],
    enabled: commitmentId !== "",
  });
}

// =============================================================================
// 2. Ledger-и ӯҳдадорӣ (7.4)
// =============================================================================

export function useCommitmentList(): FinanceListState<Commitment, CommitmentFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: CommitmentFilterValues & { page: number; page_size: number }) =>
      client.finance.commitments.list(toQuery(params)),
    [client]
  );
  return useFinanceList<Commitment, CommitmentFilterValues>({
    defaults: COMMITMENT_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

// =============================================================================
// 3. Ҳисобномаи таъминкунанда (7.5)
// =============================================================================

export function useInvoiceList(): FinanceListState<VendorInvoice, InvoiceFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: InvoiceFilterValues & { page: number; page_size: number }) =>
      client.finance.invoices.list(toQuery(params)),
    [client]
  );
  return useFinanceList<VendorInvoice, InvoiceFilterValues>({
    defaults: INVOICE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useVendorInvoice(id: string): FinanceQueryState<VendorInvoice> {
  const { client } = useAuth();
  return useFinanceQuery<VendorInvoice>(() => client.finance.invoices.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

export function useInvoiceSummary(id: string): FinanceQueryState<InvoiceSummary> {
  const { client } = useAuth();
  return useFinanceQuery<InvoiceSummary>(() => client.finance.invoices.summary(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/**
 * Пардохтҳои ҳамин ҳисобнома аз РЕЕСТРИ ТАҚСИМ, на аз `payments?invoice=`.
 *
 * `PaymentRecord.invoice` танҳо ҳисобномаи АСОСИИ як пардохт аст; пардохти
 * якҷоя байни се ҳисобнома дар он ҷо як маротиба меафтад ва ду ҳисобномаи
 * дигар «бе пардохт» менамуданд. Тақсим маҳз ҳамон чизест, ки `paid_amount`-ро
 * ташкил медиҳад.
 */
export function useInvoiceAllocations(
  invoiceId: string
): FinanceQueryState<Paginated<PaymentAllocation>> {
  const { client } = useAuth();
  return useFinanceQuery<Paginated<PaymentAllocation>>(
    () =>
      client.finance.paymentAllocations.list({
        invoice: invoiceId,
        page_size: NESTED_PAGE_SIZE,
      }),
    { deps: [invoiceId], enabled: invoiceId !== "" }
  );
}

// =============================================================================
// 4. Пардохт (7.5)
// =============================================================================

export function usePaymentList(): FinanceListState<PaymentRecord, PaymentFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: PaymentFilterValues & { page: number; page_size: number }) =>
      client.finance.payments.list(toQuery(params)),
    [client]
  );
  return useFinanceList<PaymentRecord, PaymentFilterValues>({
    defaults: PAYMENT_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/**
 * Ҳисобномаҳои ПАРДОХТШАВАНДА барои интихобкунандаи тақсим.
 *
 * `PAYABLE_INVOICE_STATUSES` = {approved, partially_paid}; `disputed` ҚАСДАН
 * нест. Филтри `status` танҳо ЯК қимат мегирад, бинобар ин ду дархост.
 */
export function usePayableInvoices(
  projectId: string,
  enabled: boolean
): FinanceQueryState<VendorInvoice[]> {
  const { client } = useAuth();
  return useFinanceQuery<VendorInvoice[]>(
    async () => {
      const base = projectId === "" ? {} : { project: projectId };
      const [approved, partial] = await Promise.all([
        client.finance.invoices.list({ ...base, status: "approved", page_size: NESTED_PAGE_SIZE }),
        client.finance.invoices.list({
          ...base,
          status: "partially_paid",
          page_size: NESTED_PAGE_SIZE,
        }),
      ]);
      return [...approved.results, ...partial.results];
    },
    { deps: [projectId], enabled }
  );
}
