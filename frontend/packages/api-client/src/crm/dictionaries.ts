// Луғатҳои CRM ва реестри meta.
//
// Ин манбаи ҳамаи қиматҳои «интихобшаванда»-и CRM аст: манбаи lead, марҳилаи
// қубур, сабаби бохт, навъи фаъолият, дастаи фурӯш. Ҳеҷ enum дар frontend
// hardcode намешавад — рӯйхатҳо аз ҳамин ҷо ва аз `/crm/meta/enums/` меоянд.
//
// ЭЗОҲИ МУҲИМ (аз `openapi.yaml`): ягон луғат `DELETE` НАДОРАД — хомӯш кардан
// маънои `update(id, { is_active: false })` дорад, зеро ба сатр lead ва deal-ҳои
// кӯҳна истинод мекунанд. `PUT` низ вуҷуд надорад: танҳо `PATCH`, то клиенти
// нимкора `sort_order`/`is_active`-ро хомӯшона ба пешфарз барнагардонад.
//
// Луғатҳо versioned НЕСТАНД: ҳеҷ дархости навсозии онҳо `expected_version`
// талаб намекунад (ниг. схемаҳои `Patched*UpdateRequest`).
//
// Ҳамаи типҳо аз `@buildhub/types` меоянд — ин ҷо ягон тип аз нав эълон
// намешавад, вагарна ду сарчашмаи ҳақиқат пайдо мешуд.

import type {
  ActivityType,
  ActivityTypeCreateBody,
  ActivityTypeFilters,
  ActivityTypeUpdateBody,
  CrmMetaEnums,
  CrmMetaStatuses,
  DealStage,
  DealStageCreateBody,
  DealStageFilters,
  DealStageUpdateBody,
  LeadSource,
  LeadSourceCreateBody,
  LeadSourceFilters,
  LeadSourceUpdateBody,
  LostReason,
  LostReasonCreateBody,
  LostReasonFilters,
  LostReasonUpdateBody,
  Paginated,
  SalesTeam,
  SalesTeamCreateBody,
  SalesTeamFilters,
  SalesTeamUpdateBody,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const LEAD_SOURCES = "/crm/lead-sources/";
const DEAL_STAGES = "/crm/deal-stages/";
const LOST_REASONS = "/crm/lost-reasons/";
const ACTIVITY_TYPES = "/crm/activity-types/";
const SALES_TEAMS = "/crm/sales-teams/";

export function createDictionariesApi(http: CrmHttp) {
  return {
    /** Манбаи lead — сатрҳои глобалӣ + сатрҳои ширкат. */
    leadSources: {
      list(params?: LeadSourceFilters): Promise<Paginated<LeadSource>> {
        return http.getList<LeadSource>(LEAD_SOURCES, { ...params });
      },
      get(id: UUID): Promise<LeadSource> {
        return http.get<LeadSource>(`${LEAD_SOURCES}${id}/`);
      },
      /** Сатри нав ҳамеша аз они ШИРКАТ аст — `company` аз контексти дархост меояд. */
      create(body: LeadSourceCreateBody): Promise<LeadSource> {
        return http.post<LeadSource>(LEAD_SOURCES, body);
      },
      update(id: UUID, body: LeadSourceUpdateBody): Promise<LeadSource> {
        return http.patch<LeadSource>(`${LEAD_SOURCES}${id}/`, body);
      },
    },

    /**
     * Марҳилаи қубур.
     *
     * Ягона луғатест, ки сатри `is_system` дорад: ба он конверсия ва
     * mark-won/lost аз рӯи `code` мурочиат мекунанд, бинобар ин UI бояд
     * таҳрири `code`-ро дар чунин сатр напурсад.
     */
    dealStages: {
      list(params?: DealStageFilters): Promise<Paginated<DealStage>> {
        return http.getList<DealStage>(DEAL_STAGES, { ...params });
      },
      get(id: UUID): Promise<DealStage> {
        return http.get<DealStage>(`${DEAL_STAGES}${id}/`);
      },
      create(body: DealStageCreateBody): Promise<DealStage> {
        return http.post<DealStage>(DEAL_STAGES, body);
      },
      update(id: UUID, body: DealStageUpdateBody): Promise<DealStage> {
        return http.patch<DealStage>(`${DEAL_STAGES}${id}/`, body);
      },
    },

    /** Сабаби гум шудани lead/deal. */
    lostReasons: {
      list(params?: LostReasonFilters): Promise<Paginated<LostReason>> {
        return http.getList<LostReason>(LOST_REASONS, { ...params });
      },
      get(id: UUID): Promise<LostReason> {
        return http.get<LostReason>(`${LOST_REASONS}${id}/`);
      },
      create(body: LostReasonCreateBody): Promise<LostReason> {
        return http.post<LostReason>(LOST_REASONS, body);
      },
      update(id: UUID, body: LostReasonUpdateBody): Promise<LostReason> {
        return http.patch<LostReason>(`${LOST_REASONS}${id}/`, body);
      },
    },

    /** Навъи фаъолият — `code` дар сервер бо рӯйхати маҳдуд санҷида мешавад. */
    activityTypes: {
      list(params?: ActivityTypeFilters): Promise<Paginated<ActivityType>> {
        return http.getList<ActivityType>(ACTIVITY_TYPES, { ...params });
      },
      get(id: UUID): Promise<ActivityType> {
        return http.get<ActivityType>(`${ACTIVITY_TYPES}${id}/`);
      },
      create(body: ActivityTypeCreateBody): Promise<ActivityType> {
        return http.post<ActivityType>(ACTIVITY_TYPES, body);
      },
      update(id: UUID, body: ActivityTypeUpdateBody): Promise<ActivityType> {
        return http.patch<ActivityType>(`${ACTIVITY_TYPES}${id}/`, body);
      },
    },

    /** Дастаи фурӯш — ҳар узв ва ҳар лоиҳа бояд аз ҳамон ширкат бошад. */
    salesTeams: {
      list(params?: SalesTeamFilters): Promise<Paginated<SalesTeam>> {
        return http.getList<SalesTeam>(SALES_TEAMS, { ...params });
      },
      get(id: UUID): Promise<SalesTeam> {
        return http.get<SalesTeam>(`${SALES_TEAMS}${id}/`);
      },
      create(body: SalesTeamCreateBody): Promise<SalesTeam> {
        return http.post<SalesTeam>(SALES_TEAMS, body);
      },
      update(id: UUID, body: SalesTeamUpdateBody): Promise<SalesTeam> {
        return http.patch<SalesTeam>(`${SALES_TEAMS}${id}/`, body);
      },
    },

    /**
     * Реестри enum-ҳо ва ҳолатҳо.
     *
     * `enums()` ҳамаи enum-ҳои CRM-ро дар як харита медиҳад; `statuses()` бошад
     * мегӯяд, ки КАДОМ enum ба кадом объект тааллуқ дорад. Ин ду саволи ҷудоянд,
     * бинобар ин ду endpoint — ва ҳеҷ кадоми онҳо дар frontend такрор намешавад.
     */
    meta: {
      /**
       * `locale` ИХТИЁРӢ аст, вале дар dashboard ҲАТМАН дода мешавад.
       *
       * ЧАРО ошкоро, на аз `Accept-Language`: забони dashboard дар
       * `localStorage["bh.locale"]` зиндагӣ мекунад ва ба забони БРАУЗЕР
       * ҳеҷ рабте надорад. Бе ин параметр сервер ба забони профили корбар
       * бармегардад — яъне корбаре, ки забони интерфейсро иваз кард, ҳамоно
       * ярлыкҳои кӯҳнаро мегирифт.
       */
      enums(locale?: string): Promise<CrmMetaEnums> {
        return http.get<CrmMetaEnums>("/crm/meta/enums/", locale ? { locale } : undefined);
      },
      statuses(locale?: string): Promise<CrmMetaStatuses> {
        return http.get<CrmMetaStatuses>("/crm/meta/statuses/", locale ? { locale } : undefined);
      },
    },
  };
}

export type DictionariesApi = ReturnType<typeof createDictionariesApi>;
