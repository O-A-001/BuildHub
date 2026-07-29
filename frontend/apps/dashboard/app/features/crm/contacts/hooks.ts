"use client";

// Хониши маълумоти контактҳо.
//
// Ин ҷо ҳеҷ мантиқи UI нест — танҳо бастани `apiClient.crm.*` ба hook-ҳои
// муштараки Foundation. Ҳамин ҷудоӣ имкон медиҳад, ки саҳифа ҳеҷ гоҳ `fetch`-и
// мустақим нанависад ва ҳамаи ҳимояҳои `useCrmQuery` (бекоркунӣ, муҳофизат аз
// ҷавоби кӯҳна) ба таври худкор кор кунанд.
//
// *** ЧАРО РӮЙХАТИ DEAL/ФАЪОЛИЯТ/БАНД ДАР ҲАМИН ФАЙЛ ***
// Ин се hook `client.crm.contacts`-ро НАМЕХОНАНД, вале онҳо танҳо як савол
// доранд: «ин КОНТАКТ чӣ дорад?». Онҳо ҳамон endpoint-и домени худро бо ЯГОНА
// филтри `contact` мезананд (филтр дар `openapi.yaml` барои ҳар се рӯйхат
// воқеан вуҷуд дорад) ва берун аз tab-ҳои саҳифаи контакт даъваткунанда
// надоранд. Ҷои онҳо дар ҳамин ҷост, дар паҳлӯи `useContactTimeline`, ки айнан
// ҳамон шакл дорад — вагарна се домени бегона hook-и «барои контакт»-и худро
// мегирифтанд ва соҳиби воқеии он норавшан мемонд.
//
// Ҳар се `contactId: null`-ро ҳамчун «ҳоло дархост лозим нест» мефаҳманд:
// саҳифа маҳз ҳамин тавр tab-и ғайрифаъол ва tab-и бе иҷозатро хомӯш мекунад.

import { useAuth } from "@buildhub/auth";
import type {
  ContactDetail,
  ContactListItem,
  CrmActivityListItem,
  OpportunityListItem,
  Paginated,
  ReservationListItem,
  TimelineEvent,
  UUID,
} from "@buildhub/types";
import { useCrmList, useCrmQuery, type CrmListState, type CrmQueryState } from "../shared/hooks";
import {
  CONTACT_FILTER_DEFAULTS,
  toContactFilters,
  type ContactFilterValues,
} from "./constants";

/** Рӯйхати контактҳо бо филтрҳои дар URL нигоҳдошташуда. */
export function useContactList(): CrmListState<ContactListItem, ContactFilterValues> {
  const { client } = useAuth();
  return useCrmList<ContactListItem, ContactFilterValues>({
    defaults: CONTACT_FILTER_DEFAULTS,
    fetch: (params) => client.crm.contacts.list(toContactFilters(params)),
  });
}

/**
 * Як контакт.
 *
 * `keepPreviousData: false` қасдан: ҳангоми гузариш ба контакти ДИГАР маълумоти
 * пешина набояд лаҳзае намоён монад — корбар метавонист онро аз они контакти
 * нав шуморад.
 */
export function useContact(id: UUID | null): CrmQueryState<ContactDetail> {
  const { client } = useAuth();
  return useCrmQuery<ContactDetail>(
    () => {
      if (id === null || id === "") return Promise.reject(new Error("contact id is missing"));
      return client.crm.contacts.get(id);
    },
    { enabled: id !== null && id !== "", deps: [id] }
  );
}

/** Дубликатҳои эҳтимолии контакт (`.../duplicates/`). */
export function useContactDuplicates(
  id: UUID | null,
  enabled = true
): CrmQueryState<Paginated<ContactListItem>> {
  const { client } = useAuth();
  const active = enabled && id !== null && id !== "";
  return useCrmQuery<Paginated<ContactListItem>>(
    () => {
      if (id === null || id === "") return Promise.reject(new Error("contact id is missing"));
      return client.crm.contacts.duplicates(id, { page: 1, page_size: 10 });
    },
    { enabled: active, deps: [id, enabled] }
  );
}

/**
 * Лентаи рӯйдодҳои контакт (`GET /crm/timeline/?contact=<id>`).
 *
 * `eventType` ихтиёрист: сатри холӣ маънои «ҳама навъҳо»-ро дорад ва ба сервер
 * умуман фиристода намешавад (`?event_type=` барои backend қимати нодуруст аст).
 */
export function useContactTimeline(
  id: UUID | null,
  page: number,
  pageSize: number,
  eventType = ""
): CrmQueryState<Paginated<TimelineEvent>> {
  const { client } = useAuth();
  return useCrmQuery<Paginated<TimelineEvent>>(
    () => {
      if (id === null || id === "") return Promise.reject(new Error("contact id is missing"));
      return client.crm.contacts.timeline(id, {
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
 * Deal-ҳои як контакт — `GET /crm/opportunities/?contact=<id>`.
 *
 * `keepPreviousData: true` барои ҷадвал: ҳангоми гузариш ба саҳифаи навбатӣ
 * сатрҳо намепаранд ва баландии блок наларзад.
 */
export function useContactOpportunities(
  contactId: UUID | null,
  page: number,
  pageSize: number
): CrmQueryState<Paginated<OpportunityListItem>> {
  const { client } = useAuth();
  return useCrmQuery<Paginated<OpportunityListItem>>(
    () => {
      if (contactId === null || contactId === "") {
        return Promise.reject(new Error("contact id is missing"));
      }
      return client.crm.opportunities.list({ contact: contactId, page, page_size: pageSize });
    },
    {
      enabled: contactId !== null && contactId !== "",
      deps: [contactId, page, pageSize],
      keepPreviousData: true,
    }
  );
}

/** Фаъолиятҳои як контакт — `GET /crm/activities/?contact=<id>`. */
export function useContactActivities(
  contactId: UUID | null,
  page: number,
  pageSize: number
): CrmQueryState<Paginated<CrmActivityListItem>> {
  const { client } = useAuth();
  return useCrmQuery<Paginated<CrmActivityListItem>>(
    () => {
      if (contactId === null || contactId === "") {
        return Promise.reject(new Error("contact id is missing"));
      }
      return client.crm.activities.list({ contact: contactId, page, page_size: pageSize });
    },
    {
      enabled: contactId !== null && contactId !== "",
      deps: [contactId, page, pageSize],
      keepPreviousData: true,
    }
  );
}

/**
 * Бандҳои як контакт — `GET /reservations/?contact=<id>`.
 *
 * Роҳ БЕ префикси `crm/` аст (`apps/reservations` app-и ҷудогона), вале филтри
 * `contact` ҳамон маъноро дорад ва дар схема эълон шудааст.
 */
export function useContactReservations(
  contactId: UUID | null,
  page: number,
  pageSize: number
): CrmQueryState<Paginated<ReservationListItem>> {
  const { client } = useAuth();
  return useCrmQuery<Paginated<ReservationListItem>>(
    () => {
      if (contactId === null || contactId === "") {
        return Promise.reject(new Error("contact id is missing"));
      }
      return client.crm.reservations.list({ contact: contactId, page, page_size: pageSize });
    },
    {
      enabled: contactId !== null && contactId !== "",
      deps: [contactId, page, pageSize],
      keepPreviousData: true,
    }
  );
}
