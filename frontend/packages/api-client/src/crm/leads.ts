// API-и lead-ҳои CRM — `/crm/leads/`.
//
// Конвенсия дар `./http` ҳуҷҷатнок шудааст.
//
// ДУ ҚОИДАИ ДОМЕН, ки дар имзои метод-ҳо намоён аст:
//   1. `update` майдони `status` қабул НАМЕКУНАД — типи `LeadPatchBody` онро
//      надорад. Ҳолат танҳо аз `changeStatus`/`assign`/`convert`/`reopen`
//      мегузарад.
//   2. `matchUnits` ин ҷо НЕСТ: он ба модули `./matching` тааллуқ дорад.
//
// `allowedActions` барои реестри `useAllowedActions` низ истифода мешавад —
// маҳз ин метод ягона манбаи ҳақиқат барои тугмаҳо ва диалоги гузариш аст.

import type {
  LeadAllowedActions,
  LeadAssignBody,
  LeadChangeStatusBody,
  LeadConvertBody,
  LeadConvertResult,
  LeadDetail,
  LeadFilters,
  LeadHistoryFilters,
  LeadListItem,
  LeadPatchBody,
  LeadReopenBody,
  LeadStatusHistoryItem,
  LeadWriteBody,
  Paginated,
  TimelineEvent,
  TimelineFilters,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const LEADS = "/crm/leads/";
const TIMELINE = "/crm/timeline/";

export function createLeadsApi(http: CrmHttp) {
  return {
    list(params?: LeadFilters): Promise<Paginated<LeadListItem>> {
      return http.getList<LeadListItem>(LEADS, { ...params });
    },

    get(id: UUID): Promise<LeadDetail> {
      return http.get<LeadDetail>(`${LEADS}${id}/`);
    },

    /** Lead-и нав; сервер сатри аввали таърихро худаш месозад. */
    create(body: LeadWriteBody): Promise<LeadDetail> {
      return http.post<LeadDetail>(LEADS, body);
    },

    /** Навсозии қисман; `status` дар бадан вуҷуд надорад (ниг. шарҳи модул). */
    update(id: UUID, body: LeadPatchBody, expectedVersion: number): Promise<LeadDetail> {
      return http.patch<LeadDetail>(`${LEADS}${id}/`, http.withVersion(body, expectedVersion));
    },

    /**
     * Амалҳои иҷозатдодашуда ва гузаришҳои дастрас.
     *
     * ЯГОНА манбаи ҳақиқат барои тугмаҳо: матритсаи гузариш дар сервер аст ва
     * ба иҷозат, ҳолати ҷорӣ ва қоидаҳои бизнес вобаста мебошад.
     */
    allowedActions(id: UUID): Promise<LeadAllowedActions> {
      return http.get<LeadAllowedActions>(`${LEADS}${id}/allowed-actions/`);
    },

    /** Гузариши ҳолат — `to_status` танҳо аз `allowedActions` гирифта шавад. */
    changeStatus(id: UUID, body: LeadChangeStatusBody): Promise<LeadDetail> {
      return http.post<LeadDetail>(`${LEADS}${id}/change-status/`, body);
    },

    /** Таъини масъул; узвияти фаъоли ҳамон ширкат дар сервер тафтиш мешавад. */
    assign(id: UUID, body: LeadAssignBody): Promise<LeadDetail> {
      return http.post<LeadDetail>(`${LEADS}${id}/assign/`, body);
    },

    /**
     * Конверсия ба deal — ИДЕМПОТЕНТ.
     *
     * Дархости такрорӣ ҳамон deal-ро бо `created: false` бармегардонад ва
     * deal-и дуюм намесозад.
     */
    convert(id: UUID, body: LeadConvertBody): Promise<LeadConvertResult> {
      return http.post<LeadConvertResult>(`${LEADS}${id}/convert/`, body);
    },

    /** Аз нав кушодани lead-и гумшуда — иҷозати алоҳида ва сабаби ҳатмӣ. */
    reopen(id: UUID, body: LeadReopenBody): Promise<LeadDetail> {
      return http.post<LeadDetail>(`${LEADS}${id}/reopen/`, body);
    },

    /** Таърихи ҳолат — сатрҳо аз нав ба кӯҳна. */
    history(id: UUID, params?: LeadHistoryFilters): Promise<Paginated<LeadStatusHistoryItem>> {
      return http.getList<LeadStatusHistoryItem>(`${LEADS}${id}/history/`, { ...params });
    },

    /** Лентаи рӯйдодҳои ҳамин lead (`GET /crm/timeline/?lead=<id>`). */
    timeline(id: UUID, params?: TimelineFilters): Promise<Paginated<TimelineEvent>> {
      return http.getList<TimelineEvent>(TIMELINE, { ...params, lead: id });
    },
  };
}

export type LeadsApi = ReturnType<typeof createLeadsApi>;
