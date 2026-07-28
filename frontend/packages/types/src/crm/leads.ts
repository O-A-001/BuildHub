// Типҳои Lead — `GET/POST /crm/leads/` ва зерамалҳои он.
//
// Сарчашма: `backend/apps/crm/serializers_leads.py`, `filters_leads.py`,
// `views_leads.py`, `services_leads.py`.
//
// *** ҚОИДАИ АСОСИИ ДОМЕН ***
// `status` дар serializer-и НАВИШТ УМУМАН НЕСТ. Ҳолат танҳо аз action-ҳои
// махсус мегузарад: `change-status`, `assign`, `convert`, `reopen`. Агар он дар
// `PATCH` мебуд, як таҳрири оддии сарлавҳа метавонист ҳолатро бе таърих, бе
// аудит ва бе санҷиши матритса иваз кунад. Барои ҳамин `LeadWriteBody` майдони
// `status` НАДОРАД — ва ин камбудӣ нест.
//
// Рӯйхати гузаришҳои имконпазир ҲЕҶ ГОҲ дар frontend ҳисоб намешавад: он аз
// `GET /crm/leads/{id}/allowed-actions/` меояд (`LeadAllowedActions`).
//
// `status`, `priority`, `temperature`, `purchase_timeline`, `financing_type`
// КОД мемонанд (`string`): рӯйхати қиматҳо аз `/crm/meta/enums/` меояд.

import type {
  CrmAllowedActionsCore,
  CrmListParams,
  CrmStatusTransition,
  DecimalString,
  ISODate,
  ISODateTime,
  OpportunityRef,
  UUID,
  WithExpectedVersion,
} from "./common";

// --- Хониш -------------------------------------------------------------------

/**
 * Сатри ҷадвали lead-ҳо — `LeadListSerializer`.
 *
 * Майдонҳои `*_name` аллакай дар ҳамин ҷавоб меоянд (backend онҳоро
 * `select_related` мекунад): барои номи тамос, манбаъ, масъул, даста ва лоиҳа
 * дархости иловагӣ фиристодан лозим НЕСТ. FK-и хом дар паҳлӯяш мемонад, то
 * истинод сохта шавад.
 */
export interface LeadListItem {
  id: UUID;
  contact: UUID;
  /** Номи тайёри тамос. */
  contact_name: string;
  title: string;
  source: UUID | null;
  /** Номи сатри луғати манбаъ; холӣ, агар манбаъ нишон дода нашуда бошад. */
  source_name: string;
  /** Қимат аз enum-и `LeadStatus`. */
  status: string;
  /** Қимат аз enum-и `LeadPriority`. */
  priority: string;
  /** Қимат аз enum-и `LeadTemperature`. */
  temperature: string;
  assigned_to: UUID | null;
  assigned_to_name: string;
  team: UUID | null;
  team_name: string;
  estimated_budget_min: DecimalString | null;
  estimated_budget_max: DecimalString | null;
  currency: string;
  preferred_project: UUID | null;
  preferred_project_name: string;
  next_follow_up_at: ISODateTime | null;
  score: number;
  created_at: ISODateTime;
  row_version: number;
}

/**
 * Lead-и пурра — `LeadSerializer`.
 *
 * `preferred_features` дар backend `JSONField(default=list)` аст ва мазмуни он
 * тафтиш НАМЕШАВАД. Барои ҳамин ин ҷо `unknown` мемонад, на `string[]`: эълони
 * `string[]` ваъдаи бардурӯғ медод ва сатри кӯҳнаи бо шакли дигар сохташуда
 * ҳангоми render хатои иҷроӣ мезод. Барои гирифтани рӯйхати матнӣ ёрдамчии
 * соф истифода шавад.
 */
export interface LeadDetail {
  id: UUID;
  contact: UUID;
  title: string;
  source: UUID | null;
  source_detail: string;
  campaign_reference: string;
  /** Танҳо аз action-ҳои махсус тағйир меёбад. */
  status: string;
  priority: string;
  temperature: string;
  assigned_to: UUID | null;
  team: UUID | null;
  estimated_budget_min: DecimalString | null;
  estimated_budget_max: DecimalString | null;
  currency: string;
  preferred_project: UUID | null;
  preferred_unit_type: UUID | null;
  preferred_rooms_min: number | null;
  preferred_rooms_max: number | null;
  preferred_area_min: DecimalString | null;
  preferred_area_max: DecimalString | null;
  preferred_price_min: DecimalString | null;
  preferred_price_max: DecimalString | null;
  preferred_floor_min: number | null;
  preferred_floor_max: number | null;
  preferred_location: string;
  /** JSON-и озод; ниг. шарҳи тип. */
  preferred_features: unknown;
  purchase_timeline: string;
  financing_type: string;
  first_contact_at: ISODateTime | null;
  last_contact_at: ISODateTime | null;
  next_follow_up_at: ISODateTime | null;
  qualified_at: ISODateTime | null;
  converted_at: ISODateTime | null;
  lost_at: ISODateTime | null;
  lost_reason: UUID | null;
  lost_comment: string;
  score: number;
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Сатри таърихи ҳолат — `GET /crm/leads/{id}/history/`.
 *
 * `from_status` барои сатри АВВАЛ холӣ аст (lead маҳз ҳамон лаҳза сохта шуд).
 * `metadata` JSON-и озоди хидматист — UI онро ҳамчун матн намоиш намедиҳад.
 */
export interface LeadStatusHistoryItem {
  id: UUID;
  lead: UUID;
  from_status: string;
  to_status: string;
  reason: string;
  /** Қимат аз enum-и `CRMHistorySource` (`api`, `import`, ...). */
  source: string;
  metadata: Record<string, unknown>;
  actor_role: string;
  version_before: number | null;
  version_after: number | null;
  changed_by: UUID | null;
  created_at: ISODateTime;
}

// --- Навиштан ----------------------------------------------------------------

/**
 * Бадани `POST` — `LeadWriteSerializer`.
 *
 * `contact` ягона майдони ҲАТМИСТ (`required=True` дар serializer).
 *
 * `status` ин ҷо ҚАСДАН НЕСТ — ниг. шарҳи модул.
 *
 * Доираҳо дар сервер санҷида мешаванд (`min <= max` барои буҷа, масоҳат, нарх,
 * ҳуҷра ва ошёна) ва хато бо номи майдони БОЛОӢ бармегардад.
 */
export interface LeadWriteBody {
  contact: UUID;
  title?: string;
  source?: UUID | null;
  source_detail?: string;
  campaign_reference?: string;
  priority?: string;
  temperature?: string;
  team?: UUID | null;
  estimated_budget_min?: DecimalString | null;
  estimated_budget_max?: DecimalString | null;
  currency?: string;
  preferred_project?: UUID | null;
  preferred_unit_type?: UUID | null;
  preferred_rooms_min?: number | null;
  preferred_rooms_max?: number | null;
  preferred_area_min?: DecimalString | null;
  preferred_area_max?: DecimalString | null;
  preferred_price_min?: DecimalString | null;
  preferred_price_max?: DecimalString | null;
  preferred_floor_min?: number | null;
  preferred_floor_max?: number | null;
  preferred_location?: string;
  preferred_features?: string[];
  purchase_timeline?: string;
  financing_type?: string;
  next_follow_up_at?: ISODateTime | null;
  /** 0..100; сервер қимати берунро бо 400 рад мекунад. */
  score?: number;
}

/** Бадани `PATCH` — ҳамон майдонҳо, вале `contact` низ ихтиёрӣ. */
export type LeadPatchBody = Partial<LeadWriteBody>;

// --- Action-ҳо ----------------------------------------------------------------

/**
 * Бадани `POST .../change-status/`.
 *
 * `to_status` бояд аз `allowed_status_transitions`-и `allowed-actions` гирифта
 * шавад; сабаб танҳо барои он гузаришҳо ҳатмист, ки `requires_reason` доранд.
 */
export interface LeadChangeStatusBody extends WithExpectedVersion {
  to_status: string;
  reason?: string;
}

/** Бадани `POST .../assign/` — узвияти фаъол дар сервер тафтиш мешавад. */
export interface LeadAssignBody extends WithExpectedVersion {
  assigned_to: UUID;
  reason?: string;
}

/** Бадани `POST .../reopen/` — сабаб ҲАТМист. */
export interface LeadReopenBody extends WithExpectedVersion {
  reason: string;
}

/**
 * Бадани `POST .../convert/` — ҳамаи майдонҳо ихтиёрӣ (пешфарзҳо аз худи lead).
 *
 * Амал ИДЕМПОТЕНТ аст: дархости такрорӣ ҳамон deal-ро бо `200` бармегардонад
 * ва deal-и дуюм намесозад.
 */
export interface LeadConvertBody extends WithExpectedVersion {
  title?: string;
  estimated_value?: DecimalString | null;
  expected_close_date?: ISODate | null;
  /** 0..100. */
  probability_percent?: number;
  sales_team?: UUID | null;
  primary_project?: UUID | null;
  primary_unit?: UUID | null;
  reason?: string;
}

/**
 * Ҷавоби `convert`.
 *
 * `created === false` маънои «deal аллакай буд» дорад (статуси HTTP 200 ба ҷои
 * 201) — UI бояд ба ҷои «сохта шуд» паёми «аллакай мавҷуд буд» диҳад.
 *
 * `opportunity` ин ҷо ҳамчун `OpportunityRef` эълон мешавад, гарчанде сервер
 * объекти ПУРРАи deal мефиристад. Сабаб: типи пурраи deal ба домени
 * `opportunities` тааллуқ дорад ва такрори он ду сарчашмаи ҳақиқат месохт.
 * Ҳамаи се майдони `OpportunityRef` дар ҷавоб ҳастанд, ва ба lead танҳо
 * ҳамонҳо лозиманд — ID барои истинод, сарлавҳа ва ҳолат барои паём.
 */
export interface LeadConvertResult {
  created: boolean;
  lead: LeadDetail;
  opportunity: OpportunityRef;
}

/**
 * Ҷавоби `GET .../allowed-actions/` — `services_leads.allowed_actions`.
 *
 * Ин ЯГОНА манбаи ҳақиқат барои тугмаҳо ва диалоги гузариш аст. `actions`
 * рӯйхати ҳамвор (`view`, `update`, `assign`, `convert`, `reopen`), ва
 * `allowed_status_transitions` — маҳз он чизе, ки диалоги «Тағйири ҳолат» бояд
 * нишон диҳад.
 *
 * ЭЗОҲ: lead майдони муфассали `allowed_actions` (бо `requires_reason` барои
 * ҲАР амал) НАДОРАД — талаботи сабаб танҳо барои ГУЗАРИШҲО маълум аст.
 */
export interface LeadAllowedActions extends CrmAllowedActionsCore {
  lead_id: UUID;
  status: string;
  allowed_status_transitions: CrmStatusTransition[];
}

// --- Филтрҳо -----------------------------------------------------------------

/**
 * Параметрҳои `GET /crm/leads/` — `LeadFilter` + `SearchFilter`.
 *
 * ДИҚҚАТ: `type`, на `interface` (талаботи `buildQuery`).
 *
 * `budget_min`/`budget_max` ПАЙВАСТШАВИИ доираҳоро месанҷанд, на дохилшавиро:
 * lead-и мувофиқ он аст, ки доираи буҷааш бо доираи дархостшуда мепайвандад
 * (`estimated_budget_max >= budget_min` ВА `estimated_budget_min <= budget_max`).
 *
 * `search` дар `title`, `source_detail`, `campaign_reference` ва
 * `preferred_location` кор мекунад.
 */
export type LeadFilters = CrmListParams & {
  status?: string;
  source?: UUID;
  assigned_to?: UUID;
  team?: UUID;
  priority?: string;
  temperature?: string;
  preferred_project?: UUID;
  preferred_unit_type?: UUID;
  purchase_timeline?: string;
  financing_type?: string;
  contact?: UUID;
  budget_min?: number;
  budget_max?: number;
  next_follow_up_after?: ISODateTime;
  next_follow_up_before?: ISODateTime;
  created_after?: ISODateTime;
  created_before?: ISODateTime;
};

/** Параметрҳои `GET /crm/leads/{id}/history/` — танҳо саҳифабандӣ. */
export type LeadHistoryFilters = CrmListParams;

/**
 * Майдонҳои `ordering`-и иҷозатдодашуда (`LeadViewSet.ordering_fields`).
 *
 * Майдони берун аз рӯйхат хомӯшона нодида гирифта мешавад, бинобар ин ҷадвал
 * танҳо ҳаминҳоро сортировкашаванда мекунад.
 */
export const LEAD_ORDERING_FIELDS = [
  "created_at",
  "next_follow_up_at",
  "score",
  "estimated_budget_max",
] as const;

/** Як майдони сортировкаи lead. */
export type LeadOrderingField = (typeof LEAD_ORDERING_FIELDS)[number];

/** Иҷозате, ки аз нав кушодани lead-и гумшударо мекушояд. */
export const LEAD_REOPEN_PERMISSION = "crm_lead.reopen";
