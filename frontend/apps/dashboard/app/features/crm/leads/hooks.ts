"use client";

// Хониши маълумоти lead-ҳо + бастани loader-и `allowed-actions`.
//
// *** ЧАРО LOADER ИН ҶО БАСТА МЕШАВАД ***
// `useAllowedActions` реестри loader-ҳо дорад, то қабати муштарак ба ҳеҷ домен
// вобаста нашавад. Домен худаш як бор мегӯяд, ки «lead»-ро чӣ гуна бор кардан
// лозим аст. Даъват дар сатҳи МОДУЛ аст: ҳар саҳифае, ки ин модулро ворид
// мекунад, реестри тайёр мегирад ва тартиби воридот аҳамият надорад.
//
// Барои диалоги гузариши ҳолат бошад, `useLeadAllowedActions`-и худи домен
// истифода мешавад: он `allowed_status_transitions`-ро низ медиҳад, ки қабати
// муштарак онро намедонад (он танҳо `actions`-и ҳамворро мефаҳмад).

import { useAuth } from "@buildhub/auth";
import type {
  LeadAllowedActions,
  LeadDetail,
  LeadListItem,
  LeadStatusHistoryItem,
  Paginated,
  TimelineEvent,
  UUID,
} from "@buildhub/types";
import {
  registerAllowedActionsLoader,
  useCrmList,
  useCrmQuery,
  type CrmListState,
  type CrmQueryState,
} from "../shared/hooks";
import { LEAD_FILTER_DEFAULTS, toLeadFilters, type LeadFilterValues } from "./constants";

registerAllowedActionsLoader("lead", (client, id) => client.crm.leads.allowedActions(id));

/** Рӯйхати lead-ҳо бо филтрҳои дар URL нигоҳдошташуда. */
export function useLeadList(): CrmListState<LeadListItem, LeadFilterValues> {
  const { client } = useAuth();
  return useCrmList<LeadListItem, LeadFilterValues>({
    defaults: LEAD_FILTER_DEFAULTS,
    fetch: (params) => client.crm.leads.list(toLeadFilters(params)),
  });
}

/** Як lead. */
export function useLead(id: UUID | null): CrmQueryState<LeadDetail> {
  const { client } = useAuth();
  return useCrmQuery<LeadDetail>(
    () => {
      if (id === null || id === "") return Promise.reject(new Error("lead id is missing"));
      return client.crm.leads.get(id);
    },
    { enabled: id !== null && id !== "", deps: [id] }
  );
}

/**
 * Амалҳо ва гузаришҳои дастрас.
 *
 * `refreshToken` пас аз ҳар mutation зиёд карда мешавад: `row_version` ва
 * рӯйхати амалҳо кӯҳна мешаванд ва тугмаи «Табдил» метавонист баъди гузариш ба
 * ҳолати дигар нодуруст боқӣ монад.
 */
export function useLeadAllowedActions(
  id: UUID | null,
  refreshToken = 0
): CrmQueryState<LeadAllowedActions> {
  const { client } = useAuth();
  return useCrmQuery<LeadAllowedActions>(
    () => {
      if (id === null || id === "") return Promise.reject(new Error("lead id is missing"));
      return client.crm.leads.allowedActions(id);
    },
    { enabled: id !== null && id !== "", deps: [id, refreshToken], keepPreviousData: true }
  );
}

/** Таърихи ҳолат. */
export function useLeadHistory(
  id: UUID | null,
  page: number,
  pageSize: number,
  refreshToken = 0
): CrmQueryState<Paginated<LeadStatusHistoryItem>> {
  const { client } = useAuth();
  return useCrmQuery<Paginated<LeadStatusHistoryItem>>(
    () => {
      if (id === null || id === "") return Promise.reject(new Error("lead id is missing"));
      return client.crm.leads.history(id, { page, page_size: pageSize });
    },
    {
      enabled: id !== null && id !== "",
      deps: [id, page, pageSize, refreshToken],
      keepPreviousData: true,
    }
  );
}

/** Лентаи рӯйдодҳои lead. */
export function useLeadTimeline(
  id: UUID | null,
  page: number,
  pageSize: number,
  eventType = ""
): CrmQueryState<Paginated<TimelineEvent>> {
  const { client } = useAuth();
  return useCrmQuery<Paginated<TimelineEvent>>(
    () => {
      if (id === null || id === "") return Promise.reject(new Error("lead id is missing"));
      return client.crm.leads.timeline(id, {
        page,
        page_size: pageSize,
        ...(eventType === "" ? {} : { event_type: eventType }),
      });
    },
    {
      enabled: id !== null && id !== "",
      deps: [id, page, pageSize, eventType],
      keepPreviousData: true,
    }
  );
}

/**
 * Lead-ҳои як контакт — барои tab-и «Lead-ҳо»-и саҳифаи контакт.
 *
 * Ҳамон endpoint бо филтри `contact`; ҳеҷ роҳи дуюм лозим нест.
 */
export function useContactLeads(
  contactId: UUID | null,
  page: number,
  pageSize: number
): CrmQueryState<Paginated<LeadListItem>> {
  const { client } = useAuth();
  return useCrmQuery<Paginated<LeadListItem>>(
    () => {
      if (contactId === null || contactId === "") {
        return Promise.reject(new Error("contact id is missing"));
      }
      return client.crm.leads.list({ contact: contactId, page, page_size: pageSize });
    },
    {
      enabled: contactId !== null && contactId !== "",
      deps: [contactId, page, pageSize],
      keepPreviousData: true,
    }
  );
}
