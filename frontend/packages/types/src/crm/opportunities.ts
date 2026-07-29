// Типҳои Opportunity (deal) — қубури фурӯш.
//
// САРЧАШМА: `backend/apps/crm/serializers_leads.py` (`OpportunitySerializer`,
// `OpportunityListSerializer`, `OpportunityWriteSerializer`,
// `OpportunityStageHistorySerializer`), `views_leads.OpportunityViewSet`,
// `services_opportunities.py` ва `openapi.yaml`.
//
// ЧОР ҚОИДАИ ИН ФАЙЛ:
//
// 1. ҲЕҶ ENUM. `status`, `priority`, `discount_type`, `source` ва `stage_code`
//    ҳамагӣ `string` мебошанд. Рӯйхати воқеии қиматҳо аз `/crm/meta/enums/`
//    (`OpportunityStatus`, `LeadPriority`, `DiscountType`, `CRMHistorySource`)
//    ва аз луғати `/crm/deal-stages/` меояд. Union-и hardcode дар ин ҷо маънои
//    он мебуд, ки ҳолати нави backend саҳифаро мешиканад.
//
// 2. ПУЛ ҲАМЕША `DecimalString` аст, на `number`. Backend `Decimal`-ро ҳамчун
//    сатр мефиристад ва табдил ба `number` дақиқиро гум мекунад.
//
// 3. Ҳар типи ФИЛТР/QUERY бо `export type X = {...}` эълон мешавад, на бо
//    `interface` — `ApiClient.buildQuery` танҳо alias-и типи объектро қабул
//    мекунад (index signature-и ноошкоро).
//
// 4. Типи МУШТАРАК аз `./common` гирифта мешавад ва ҳеҷ гоҳ такрор намешавад.

import type {
  CrmAllowedActionsCore,
  CrmListParams,
  DecimalString,
  ISODate,
  ISODateTime,
  UUID,
  WithExpectedVersion,
} from "./common";

// --- Сатри рӯйхат ------------------------------------------------------------
/**
 * Сатри ҷадвали deal — `OpportunityListSerializer`.
 *
 * Ҳар FK ДУ майдон дорад: ID-и хом (барои сохтани истинод) ва матни тайёри
 * намоиш (`*_name`/`*_title`/`*_number`). Матн дар худи serializer ҳисоб
 * мешавад, бинобар ин рӯйхат ҳеҷ дархости иловагӣ талаб намекунад — ҳамин
 * қоидаи «N+1 дар frontend вуҷуд надорад».
 *
 * `stage_code` дар паҳлӯи `stage_name` меистад қасдан: ном матни озоди ширкат
 * аст ва тарҷума мешавад, вале мантиқи UI (ранг, тартиб) бояд ба КОДи устувор
 * такя кунад.
 */
export interface OpportunityListItem {
  id: UUID;
  lead: UUID | null;
  lead_title: string;
  contact: UUID;
  contact_name: string;
  title: string;
  stage: UUID;
  stage_name: string;
  stage_code: string;
  /** Қимат аз enum-и `OpportunityStatus`. */
  status: string;
  /** Қимат аз enum-и `LeadPriority` (модели `CRMPriority` барои ҳарду домен). */
  priority: string;
  assigned_to: UUID | null;
  assigned_to_name: string;
  sales_team: UUID | null;
  sales_team_name: string;
  estimated_value: DecimalString | null;
  /** `estimated_value * probability_percent / 100` — ҳисоби СЕРВЕР. */
  weighted_value: DecimalString | null;
  probability_percent: number;
  currency: string;
  expected_close_date: ISODate | null;
  primary_project: UUID | null;
  primary_project_name: string;
  primary_unit: UUID | null;
  primary_unit_number: string;
  /** Лаҳзаи вуруд ба марҳилаи ҷорӣ; `null` барои сатрҳои кӯҳна. */
  stage_entered_at: ISODateTime | null;
  created_at: ISODateTime;
  row_version: number;
}

// --- Тафсилот ----------------------------------------------------------------
/**
 * Deal-и пурра — `OpportunitySerializer`.
 *
 * `stage`, `status`, `won_at`, `lost_at`, `lost_reason`, `lost_comment` ва
 * `external_reference` ТАНҲО ХОНДАШАВАНДА мебошанд: онҳо аз амалҳои
 * `change-stage`/`mark-won`/`mark-lost` меоянд. Дар `PATCH` фиристодани онҳо
 * ҳеҷ таъсире надорад — маҳз барои он ки «бастани» deal ҳеҷ гоҳ ба таҳрири
 * оддии майдон табдил наёбад.
 */
export interface OpportunityDetail {
  id: UUID;
  lead: UUID | null;
  contact: UUID;
  title: string;
  stage: UUID;
  /** Қимат аз enum-и `OpportunityStatus`. */
  status: string;
  /** Қимат аз enum-и `LeadPriority`. */
  priority: string;
  assigned_to: UUID | null;
  sales_team: UUID | null;
  estimated_value: DecimalString | null;
  expected_close_date: ISODate | null;
  probability_percent: number;
  weighted_value: DecimalString | null;
  currency: string;
  primary_project: UUID | null;
  primary_unit: UUID | null;
  offered_price: DecimalString | null;
  /** Қимат аз enum-и `DiscountType`. */
  discount_type: string;
  discount_value: DecimalString;
  final_offered_price: DecimalString | null;
  next_action: string;
  next_action_at: ISODateTime | null;
  won_at: ISODateTime | null;
  lost_at: ISODateTime | null;
  lost_reason: UUID | null;
  lost_comment: string;
  external_reference: string;
  stage_entered_at: ISODateTime | null;
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

// --- Баданҳои навиштан -------------------------------------------------------
/**
 * `POST /crm/opportunities/` — `OpportunityWriteSerializer`.
 *
 * `stage` ва `status` дар бадан НЕСТАНД ва набояд бошанд: марҳилаи ибтидоӣ аз
 * луғати ширкат гирифта мешавад (`resolve_initial_stage`), вагарна клиент
 * метавонист deal-ро фавран дар марҳилаи «омода барои шартнома» созад ва
 * ҳамаи талаботро убур кунад.
 *
 * `expected_version` дар САХТАН лозим НЕСТ — сатр ҳанӯз вуҷуд надорад.
 */
export interface OpportunityCreateBody {
  contact: UUID;
  lead?: UUID | null;
  title?: string;
  /** Қимат аз enum-и `LeadPriority`. */
  priority?: string;
  sales_team?: UUID | null;
  estimated_value?: DecimalString | null;
  expected_close_date?: ISODate | null;
  probability_percent?: number;
  currency?: string;
  primary_project?: UUID | null;
  primary_unit?: UUID | null;
  offered_price?: DecimalString | null;
  /** Қимат аз enum-и `DiscountType`. */
  discount_type?: string;
  discount_value?: DecimalString;
  final_offered_price?: DecimalString | null;
  next_action?: string;
  next_action_at?: ISODateTime | null;
}

/**
 * `PATCH /crm/opportunities/{id}/`.
 *
 * `expected_version` ҲАТМИСТ, ҳарчанд `PatchedOpportunityWriteRequest`-и
 * `openapi.yaml` онро НАМЕНИШОНАД: санҷиш дар `InventoryViewSetMixin.update`
 * ПЕШ аз serializer иҷро мешавад (`get_expected_version()` -> 400
 * `expected_version_required`).
 */
export type OpportunityUpdateBody = Partial<OpportunityCreateBody> & WithExpectedVersion;

/** `POST /crm/opportunities/{id}/change-stage/` — `ChangeStageRequest`. */
export interface OpportunityChangeStageBody extends WithExpectedVersion {
  to_stage: UUID;
  /**
   * Сабаб.
   *
   * Дар марҳилаи `negotiation` маънои ДУЮМ дорад: якҷоя бо иҷозати
   * `crm_opportunity.override_stage_requirements` он талаботи «намоиши
   * анҷомёфта»-ро убур мекунад ва худи ҳамон матн дар сатри таърих мемонад.
   */
  reason?: string;
}

/** `POST /crm/opportunities/{id}/assign/` — `AssignOpportunityRequest`. */
export interface OpportunityAssignBody extends WithExpectedVersion {
  assigned_to: UUID;
  reason?: string;
}

/**
 * `POST /crm/opportunities/{id}/mark-won/` — `MarkWonRequest`.
 *
 * ҲАРДУ майдон ҳатмианд. Дар Phase 3 модули шартнома нест, бинобар ин
 * `external_reference` (рақами шартномаи коғазӣ, ҳуҷҷати 1C) ягона исботи
 * бурд аст.
 */
export interface OpportunityMarkWonBody extends WithExpectedVersion {
  reason: string;
  external_reference: string;
}

/** `POST /crm/opportunities/{id}/mark-lost/` — `MarkLostRequest`. */
export interface OpportunityMarkLostBody extends WithExpectedVersion {
  reason: string;
  /** ID-и сатри луғати `/crm/lost-reasons/`. */
  lost_reason: UUID;
  lost_comment?: string;
}

// --- Таърихи марҳила ---------------------------------------------------------
/**
 * Сатри append-only-и таърихи deal — `OpportunityStageHistorySerializer`.
 *
 * Ҳамон сатр ҳам ҳаракати марҳила, ҳам тағйири ҳолат ва ҳам таъинотро сабт
 * мекунад: барои таъинот `from_stage === to_stage` ва иттилоот дар `metadata`
 * (`previous_assigned_to`/`assigned_to`) мемонад.
 */
export interface OpportunityStageHistoryItem {
  id: UUID;
  opportunity: UUID;
  from_stage: UUID | null;
  to_stage: UUID | null;
  /** Қимат аз enum-и `OpportunityStatus`; сатри холӣ барои сатри аввал. */
  from_status: string;
  to_status: string;
  reason: string;
  /** Қимат аз enum-и `CRMHistorySource` (`manual`, `api`, `import`, ...). */
  source: string;
  metadata: Record<string, unknown>;
  actor_role: string;
  version_before: number | null;
  version_after: number | null;
  changed_by: UUID | null;
  created_at: ISODateTime;
}

// --- Талаботи марҳила --------------------------------------------------------
/**
 * Як талаботи ИҶРОНАШУДАИ марҳила — унсури `details.missing`-и хатои
 * `missing_stage_requirements` ва `allowed_stages[].missing`-и
 * `allowed-actions`.
 *
 * `requirement` калиди УСТУВОРи мошинист (`contact`, `unit_interest`,
 * `showing`, `completed_showing`, `reservation`, `confirmed_reservation`,
 * `customer_name`, `customer_phone`, `price_snapshot`) — маҳз аз рӯи он матни
 * i18n интихоб мешавад. `message` матни тайёри тоҷикии сервер аст ва танҳо
 * ҳамчун fallback истифода мешавад.
 *
 * `overridable` танҳо дар марҳилаи `negotiation` `true` мешавад: он ҷо талабот
 * арзёбии инсонӣ аст ва бо иҷозат + сабаб убур мешавад. Барои марҳилаҳои
 * дигар талабот факти санҷидашаванда аст ва убур вуҷуд надорад.
 */
export interface OpportunityStageRequirement {
  requirement: string;
  message: string;
  overridable?: boolean;
  /** Коди иҷозати убур — `crm_opportunity.override_stage_requirements`. */
  override_permission?: string;
  override_requires_reason?: boolean;
  /** `true` = иҷозат ҳаст, вале сабаб дода нашуд. */
  reason_missing?: boolean;
}

/** `details`-и хатои `missing_stage_requirements`. */
export interface OpportunityMissingRequirementsDetails {
  /** Коди марҳилаи ҳадаф. */
  stage: string;
  opportunity_id: UUID;
  missing: OpportunityStageRequirement[];
}

// --- Амалҳои иҷозатдодашуда --------------------------------------------------
/**
 * Марҳилаи дастрас дар ҷавоби `allowed-actions`.
 *
 * `available === false` маънои «тугмаро ғайрифаъол кун ва сабабро нишон деҳ»
 * дорад, на «пинҳон кун»: корбар бояд бидонад, ки роҳ ҳаст ва барои он чӣ
 * лозим аст.
 */
export interface OpportunityAllowedStage {
  stage_id: UUID;
  code: string;
  name: string;
  /** Номи талабот (`stage_requirement_codes`) — ҳатто вақте ки ҳама иҷро шудаанд. */
  requirements: string[];
  missing: OpportunityStageRequirement[];
  available: boolean;
}

/**
 * `GET /crm/opportunities/{id}/allowed-actions/`.
 *
 * Шакли он аз `CrmAllowedActions`-и умумӣ ФАРҚ мекунад: рӯйхати муфассали
 * `allowed_actions` НЕСТ, ба ҷои он `allowed_stages` ҳаст. Бинобар ин ин ҷо
 * `CrmAllowedActionsCore` (`row_version` + `actions`) васеъ мешавад.
 *
 * `actions` метавонад `view`, `update`, `assign`, `mark_won`, `mark_lost`-ро
 * дар бар гирад. `change_stage` дар он НЕСТ — дастрасии ҳаракат аз холӣ
 * набудани `allowed_stages` маълум мешавад.
 */
export interface OpportunityAllowedActions extends CrmAllowedActionsCore {
  opportunity_id: UUID;
  /** Коди марҳилаи ҶОРӢ (на ID). */
  stage: string;
  /** Қимат аз enum-и `OpportunityStatus`. */
  status: string;
  weighted_value: DecimalString | null;
  allowed_stages: OpportunityAllowedStage[];
}

// --- Филтрҳо -----------------------------------------------------------------
/**
 * Филтрҳои `GET /crm/opportunities/` — `OpportunityFilter`.
 *
 * `stale` ва `stale_days` ҷуфтанд: `stale_days` ба танҳоӣ ҳеҷ чизро филтр
 * намекунад (`filter_noop`), он танҳо остонаи `stale`-ро мегӯяд. Агар
 * `stale_days` дода нашавад, СЕРВЕР пешфарзи худро истифода мебарад — frontend
 * ҳеҷ рақамро hardcode намекунад.
 *
 * `ordering` танҳо аз `ordering_fields`-и view қабул мешавад: `created_at`,
 * `expected_close_date`, `estimated_value`, `weighted_value`,
 * `stage_entered_at` (бо `-` барои тартиби баръакс).
 *
 * `search` аз рӯи `title`, `next_action` ва `external_reference` кор мекунад.
 */
export type OpportunityFilters = CrmListParams & {
  stage?: UUID;
  status?: string;
  priority?: string;
  assigned_to?: UUID;
  sales_team?: UUID;
  primary_project?: UUID;
  primary_unit?: UUID;
  contact?: UUID;
  lead?: UUID;
  value_min?: number;
  value_max?: number;
  expected_close_after?: ISODate;
  expected_close_before?: ISODate;
  created_after?: ISODateTime;
  created_before?: ISODateTime;
  stale?: boolean;
  stale_days?: number;
};

/**
 * Филтрҳои `GET /crm/opportunities/{id}/history/`.
 *
 * View ҳамон `filterset_class`-ро мерос мегирад, вале сатрҳо аллакай ба як
 * deal маҳдуданд, бинобар ин дар амал танҳо саҳифабандӣ маъно дорад.
 */
export type OpportunityHistoryFilters = CrmListParams;
