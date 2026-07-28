// API-и ФАЪОЛИЯТ, ЁДДОШТ ва ЛЕНТАИ РӮЙДОДҲО-и CRM.
//
// Конвенсияи ҳатмии ҳар файли домен дар `./http` ҳуҷҷатнок шудааст: роҳҳо
// НИСБӢанд ва бо `/` тамом мешаванд, филтр ҲАМЕША бо spread дода мешавад, ҳеҷ
// тип ин ҷо аз нав эълон намешавад ва ҳар mutation-и объекти versioned аз
// `http.withVersion` мегузарад.
//
// *** ЧАРО СЕ ЗЕРБАХШ ДАР ЯК ФАЙЛ ***
// `activities`, `notes` ва `timeline` дар backend се router-и алоҳида доранд,
// вале дар `apps/crm/views_activities.py` ЯК модул мебошанд ва дар UI низ як
// экранро месозанд: сатри вазифа, ёддошти зери он ва лентаи рӯйдодҳои ҳамон
// объект. Онҳо ин ҷо ҳамчун се калиди ҶУДО зиндагӣ мекунанд, бинобар ин ҳеҷ ном
// бо ҳам намеомезад:
//
//   apiClient.crm.activities.list(...)
//   apiClient.crm.activities.notes.create(...)
//   apiClient.crm.activities.timeline.list(...)
//
// `timeline` калиди сатҳи болоии `createCrmApi` НЕСТ: он файл ба agent-и дигар
// тааллуқ дорад ва тағйир додани он кори ҳамкоронро мешикаст.
//
// *** `mark-no-show` ва `allowed-actions` ***
// Роҳҳо ТИРЕ доранд, вале кодҳои амал дар ҷавоби `allowed-actions` метавонанд
// ЗЕРХАТ дошта бошанд. Ҳеҷ ҷо аз рӯи ном ҳисоб карда намешавад — роҳ ҳамеша
// ошкоро навишта мешавад.

import type {
  ContactRef,
  CrmActivity,
  CrmActivityAllowedActions,
  CrmActivityCancelBody,
  CrmActivityCompleteBody,
  CrmActivityCreateBody,
  CrmActivityFilters,
  CrmActivityHistoryEntry,
  CrmActivityListItem,
  CrmActivityReopenBody,
  CrmActivityRescheduleBody,
  CrmActivityUpdateBody,
  CrmCompanyCalendarSettings,
  CrmNote,
  CrmNoteAllowedActions,
  CrmNoteArchiveBody,
  CrmNoteCreateBody,
  CrmNoteFilters,
  CrmNoteListItem,
  CrmNoteReviseBody,
  CrmPaginationParams,
  LeadRef,
  OpportunityRef,
  Paginated,
  TimelineEvent,
  TimelineFilters,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const ACTIVITIES = "/crm/activities/";
const NOTES = "/crm/notes/";
const TIMELINE = "/crm/timeline/";
const CONTACTS = "/crm/contacts/";
const LEADS = "/crm/leads/";
const OPPORTUNITIES = "/crm/opportunities/";

/** Ҳадди рӯйхати интихоб — ҷустуҷӯ ҳамеша сервер аст, на дар браузер. */
const LOOKUP_PAGE_SIZE = 20;

/** Параметрҳои ҷустуҷӯи рӯйхати интихоб. */
export type CrmLookupParams = {
  search?: string;
  page_size?: number;
};

/**
 * Рӯйхатҳои ИНТИХОБ барои формаҳои фаъолият, ёддошт ва намоиш.
 *
 * *** ЧАРО ИН ҶО ***
 * Форма бе интихобкунандаи тамос/lead/deal кор намекунад: `contact` дар намоиш
 * ҲАТМист, ва навиштани UUID бо даст интерфейс нест. Модулҳои
 * `crm.contacts`/`crm.leads`/`crm.opportunities` ба agent-ҳои дигар тааллуқ
 * доранд ва ҳанӯз холианд, вале худи ENDPOINT-ҳо дар backend ТАЙЁРанд.
 *
 * Барои он ки ду сарчашмаи ҳақиқат пайдо нашавад, ин ҷо ҳеҷ типи нав эълон
 * намешавад: `ContactRef`/`LeadRef`/`OpportunityRef`-и `./common` айнан
 * зермаҷмӯи ҷавоби ҳамон рӯйхатҳо мебошанд. Вақте ки модулҳои домен пур
 * шаванд, ин объект ба даъвати онҳо иваз мешавад ва ягон саҳифа тағйир
 * намеёбад.
 */
export function createCrmLookupsApi(http: CrmHttp) {
  const size = (params?: CrmLookupParams): number => params?.page_size ?? LOOKUP_PAGE_SIZE;
  return {
    /** `GET /crm/contacts/?search=` — ном, телефон ва почта дар як ибора. */
    contacts(params?: CrmLookupParams): Promise<Paginated<ContactRef>> {
      return http.getList<ContactRef>(CONTACTS, {
        search: params?.search,
        page_size: size(params),
      });
    },
    /** `GET /crm/leads/?search=` — аз рӯи сарлавҳа ва майдонҳои манбаъ. */
    leads(params?: CrmLookupParams): Promise<Paginated<LeadRef>> {
      return http.getList<LeadRef>(LEADS, {
        search: params?.search,
        page_size: size(params),
      });
    },
    /** `GET /crm/opportunities/?search=` — аз рӯи сарлавҳа ва қадами навбатӣ. */
    opportunities(params?: CrmLookupParams): Promise<Paginated<OpportunityRef>> {
      return http.getList<OpportunityRef>(OPPORTUNITIES, {
        search: params?.search,
        page_size: size(params),
      });
    },
  };
}

export type CrmLookupsApi = ReturnType<typeof createCrmLookupsApi>;

/**
 * Роҳи ширкати ҷорӣ.
 *
 * Ин ягона роҳи ғайри-`/crm/` дар файл аст ва он қасдан аст: минтақаи вақти
 * ширкат ТАНҲО дар ин ҷавоб мавҷуд аст (`Company.timezone`), ва тақвим бе он
 * рӯзҳоро дар минтақаи браузер мекашид. `ApiClient` метод-и тайёр надорад ва
 * файли он ба agent-и дигар тааллуқ дорад, бинобар ин дархост аз ҳамин ҷо
 * меравад — на бо `fetch`-и мустақим дар саҳифа.
 */
const CURRENT_COMPANY = "/companies/current/";

export function createActivitiesApi(http: CrmHttp) {
  return {
    // --- фаъолият ------------------------------------------------------------
    list(params?: CrmActivityFilters): Promise<Paginated<CrmActivityListItem>> {
      return http.getList<CrmActivityListItem>(ACTIVITIES, { ...params });
    },

    get(id: UUID): Promise<CrmActivity> {
      return http.get<CrmActivity>(`${ACTIVITIES}${id}/`);
    },

    /** Фаъолияти нав — ҳамеша дар ҳолати `planned`; `expected_version` лозим нест. */
    create(body: CrmActivityCreateBody): Promise<CrmActivity> {
      return http.post<CrmActivity>(ACTIVITIES, body);
    },

    /** Навсозии оддӣ — `status`/`outcome` дар бадан УМУМАН нестанд. */
    update(
      id: UUID,
      body: CrmActivityUpdateBody,
      expectedVersion: number
    ): Promise<CrmActivity> {
      return http.patch<CrmActivity>(
        `${ACTIVITIES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Хотима — `outcome` ҲАТМист; бе он сервер 400 медиҳад. */
    complete(
      id: UUID,
      body: CrmActivityCompleteBody,
      expectedVersion: number
    ): Promise<CrmActivity> {
      return http.post<CrmActivity>(
        `${ACTIVITIES}${id}/complete/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Бекоркунӣ — `reason` ҲАТМист. */
    cancel(
      id: UUID,
      body: CrmActivityCancelBody,
      expectedVersion: number
    ): Promise<CrmActivity> {
      return http.post<CrmActivity>(
        `${ACTIVITIES}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Азнавтаъинкунии вақт; `missed` дар ҳамин амал ба `planned` бармегардад. */
    reschedule(
      id: UUID,
      body: CrmActivityRescheduleBody,
      expectedVersion: number
    ): Promise<CrmActivity> {
      return http.post<CrmActivity>(
        `${ACTIVITIES}${id}/reschedule/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Аз нав кушодан — иҷозати алоҳида (`crm_activity.reopen`) ва сабаби ҳатмӣ. */
    reopen(
      id: UUID,
      body: CrmActivityReopenBody,
      expectedVersion: number
    ): Promise<CrmActivity> {
      return http.post<CrmActivity>(
        `${ACTIVITIES}${id}/reopen/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** МАНБАИ ЯГОНАИ тугмаҳо — ҳеҷ гузариш дар frontend ҳисоб намешавад. */
    allowedActions(id: UUID): Promise<CrmActivityAllowedActions> {
      return http.get<CrmActivityAllowedActions>(`${ACTIVITIES}${id}/allowed-actions/`);
    },

    /** Таърихи append-only-и гузаришҳо (саҳифабандишуда). */
    history(
      id: UUID,
      params?: CrmPaginationParams
    ): Promise<Paginated<CrmActivityHistoryEntry>> {
      return http.getList<CrmActivityHistoryEntry>(`${ACTIVITIES}${id}/history/`, {
        ...params,
      });
    },

    // --- ёддошт --------------------------------------------------------------
    /**
     * Ёддошт append-only аст: `PATCH` ва `DELETE` вуҷуд НАДОРАНД.
     * Таҳрир -> `revise` (сатри НАВ), хомӯшкунӣ -> `archive` (soft).
     */
    notes: {
      list(params?: CrmNoteFilters): Promise<Paginated<CrmNoteListItem>> {
        return http.getList<CrmNoteListItem>(NOTES, { ...params });
      },

      /** Матни ПУРРА танҳо дар ин ҷо бармегардад (дар рӯйхат — пешнамоиш). */
      get(id: UUID): Promise<CrmNote> {
        return http.get<CrmNote>(`${NOTES}${id}/`);
      },

      create(body: CrmNoteCreateBody): Promise<CrmNote> {
        return http.post<CrmNote>(NOTES, body);
      },

      /** Ҷавоб сатри НАВ аст — клиент бояд фавран ба ревизияи ҷорӣ гузарад. */
      revise(id: UUID, body: CrmNoteReviseBody, expectedVersion: number): Promise<CrmNote> {
        return http.post<CrmNote>(
          `${NOTES}${id}/revise/`,
          http.withVersion(body, expectedVersion)
        );
      },

      archive(
        id: UUID,
        body: CrmNoteArchiveBody,
        expectedVersion: number
      ): Promise<CrmNote> {
        return http.post<CrmNote>(
          `${NOTES}${id}/archive/`,
          http.withVersion(body, expectedVersion)
        );
      },

      allowedActions(id: UUID): Promise<CrmNoteAllowedActions> {
        return http.get<CrmNoteAllowedActions>(`${NOTES}${id}/allowed-actions/`);
      },
    },

    // --- лентаи ягонаи рӯйдодҳо ----------------------------------------------
    /**
     * `GET /crm/timeline/` — лентаи ягонаи ҳамаи объектҳои CRM.
     *
     * Танҳо ХОНИШ дорад: рӯйдод ҳеҷ гоҳ аз клиент сохта намешавад, ӯ натиҷаи
     * амали домен аст.
     */
    timeline: {
      list(params?: TimelineFilters): Promise<Paginated<TimelineEvent>> {
        return http.getList<TimelineEvent>(TIMELINE, { ...params });
      },
    },

    // --- танзимоти тақвим ----------------------------------------------------
    /**
     * Минтақаи вақти ШИРКАТ барои тақвим.
     *
     * Иҷозати `company.view`-ро талаб мекунад. Агар корбар онро надошта бошад,
     * дархост 403 медиҳад — тақвим бояд онро ҳамчун ҳолати муқаррарии
     * деградатсия қабул кунад ва ба минтақаи браузер баргардад, на хато нишон
     * диҳад.
     */
    calendarSettings(): Promise<CrmCompanyCalendarSettings> {
      return http.get<CrmCompanyCalendarSettings>(CURRENT_COMPANY);
    },

    /** Рӯйхатҳои интихоб барои формаҳо (ниг. `createCrmLookupsApi`). */
    lookups: createCrmLookupsApi(http),
  };
}

export type ActivitiesApi = ReturnType<typeof createActivitiesApi>;
