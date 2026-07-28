// Типҳои МУШТАРАКи CRM (Phase 3) — асосе, ки ҳамаи домен-ҳо ба он такя мекунанд.
//
// ЧАРО ИН ФАЙЛ ҲАСТ. Ҳар домени CRM (contacts, leads, opportunities, ...) файли
// худро дорад. Агар типи муштарак дар яке аз он файлҳо мебуд, домени дигар
// маҷбур мешуд аз он import кунад ва ду файл ба ҳам вобаста мешуданд. Ҳамаи
// чизе, ки БЕШ АЗ ЯК домен лозим дорад, маҳз ин ҷо мемонад.
//
// ҚОИДАИ ЯКУМ: ҳеҷ enum-и домен дар ин ҷо hardcode намешавад. Рӯйхати ҳолатҳо
// (`LeadStatus`, `ShowingStatus`, ...) аз `/crm/meta/enums/` ва
// `/crm/meta/statuses/` меоянд — ниг. `CrmMetaEnums`. Барои ҳамин ҳамаи
// майдонҳои `status`/`code` дар ин файл `string` мебошанд, на union.
//
// ҚОИДАИ ДУЮМ: ҳар тип аз serializer-и ВОҚЕИИ backend гирифта шудааст; сарчашма
// дар шарҳи болои тип нишон дода мешавад.

import type { ApiError, DecimalString, ISODate, ISODateTime, Paginated, UUID } from "../index";

// --- Кирпичҳои асосӣ ---------------------------------------------------------
// Домен-ҳои CRM инҳоро аз `./common` мегиранд, то ҳеҷ гоҳ ба `../index`
// муроҷиат накунанд — ҳамин як ҷои воридот занҷири вобастагиро кӯтоҳ нигоҳ
// медорад.
export type { ApiError, DecimalString, ISODate, ISODateTime, UUID };

/**
 * Саҳифаи стандартии DRF (`DefaultPageNumberPagination`).
 *
 * Ин ҳамон `Paginated<T>`-и Phase 1-2 аст; номи дуюм танҳо барои он аст, ки
 * коди CRM онро зери номи «расмии» худ бинад ва ҳеҷ шакли дуюми саҳифа сохта
 * нашавад.
 */
export type PaginatedResponse<T> = Paginated<T>;

/** Ҳамаи mutation-и объекти versioned инро талаб мекунад (optimistic locking). */
export interface WithExpectedVersion {
  /**
   * `row_version`-и охирине, ки клиент дидааст.
   *
   * Набудани он -> 400 `expected_version_required`; кӯҳна будан -> 409
   * `stale_version`. Ҳеҷ гоҳ бо даст «афзоиш» надиҳед — қимат ҳамеша аз
   * ҷавоби охирини сервер гирифта мешавад.
   */
  expected_version: number;
}

/**
 * Параметрҳои саҳифабандии ҳамаи рӯйхатҳои CRM.
 *
 * ДИҚҚАТ (қоида барои ҲАМАИ типҳои филтр дар CRM): ин `type` аст, на
 * `interface`. `ApiClient.buildQuery` параметрҳоро ҳамчун
 * `Record<string, string|number|boolean|null|undefined>` қабул мекунад, ва
 * TypeScript index signature-и ноошкорро ТАНҲО ба alias-и типи объект медиҳад —
 * `interface` ҳамеша бо хатои «Index signature for type 'string' is missing»
 * рад мешавад. Ҳамон қарордоди `UnitListFilters`-и Phase 2.
 */
export type CrmPaginationParams = {
  page?: number;
  page_size?: number;
};

/**
 * Параметрҳои муштараки ҳар рӯйхати CRM.
 *
 * `ordering` ва `search` номҳои воқеии `DjangoFilterBackend`/`SearchFilter`-и
 * DRF мебошанд. Рӯйхати майдонҳои иҷозатдодашуда дар ҳар view фарқ мекунад,
 * бинобар ин ин ҷо `string` аст — филтри домен онро танг мекунад.
 */
export type CrmListParams = CrmPaginationParams & {
  ordering?: string;
  search?: string;
};

// --- Хатоҳо ------------------------------------------------------------------
/**
 * Envelope-и хатои API: `{"error": {...}}`.
 *
 * `ApiClientError` онро аллакай parse мекунад — ин тип танҳо он ҷо лозим
 * мешавад, ки ҷавоби хом (масалан дар тест ё handler-и `fetch`-и берунӣ)
 * хонда шавад.
 */
export interface ApiErrorEnvelope {
  error: ApiError;
}

/**
 * Кодҳои хатои ДОМЕНИИ CRM — аз `apps/common/api/errors.py` (`ErrorCode`).
 *
 * Инҳо қарордоди устувори backend мебошанд ва барои сохтани калиди i18n
 * (`crm.error.<code>`) истифода мешаванд.
 */
export type CrmDomainErrorCode =
  // контактҳо
  | "duplicate_contact"
  | "contact_merge_conflict"
  // lead ва deal
  | "invalid_lead_transition"
  | "lead_already_converted"
  | "invalid_deal_stage_transition"
  | "missing_stage_requirements"
  | "duplicate_unit_interest"
  // фаъолият ва ёддошт
  | "invalid_activity_transition"
  | "activity_schedule_conflict"
  | "note_not_current"
  // банди объект
  | "unit_not_available"
  | "unit_already_reserved"
  | "reservation_expired"
  | "reservation_conflict"
  | "reservation_not_active"
  | "reservation_already_confirmed"
  | "invalid_hold_duration";

/**
 * Кодҳои УМУМӢ, ки ҳар экрани CRM бояд онҳоро коркард кунад.
 *
 * Онҳо аз домен вобаста нестанд: қулфи optimistic, ҳаволаи байни tenant-ҳо ва
 * маҳдудияти суръат дар ҳама ҷо як хел рафтор мекунанд.
 */
export type CrmTransportErrorCode =
  | "expected_version_required"
  | "invalid_expected_version"
  | "stale_version"
  | "cross_tenant_reference"
  | "invalid_state_transition"
  | "business_rule_violation"
  | "validation_error"
  | "permission_denied"
  | "not_found"
  | "conflict"
  | "rate_limited";

/** Ҳамаи кодҳои МАЪЛУМи CRM. */
export type CrmErrorCode = CrmDomainErrorCode | CrmTransportErrorCode;

/**
 * Коди хато чунон ки аз API меояд.
 *
 * Backend кодҳои дигар низ дорад (файлҳо, воридот, экспорт), ва рӯйхати он бо
 * вақт васеъ мешавад. `(string & {})` иттиҳодро КУШОДА мекунад, вале
 * autocomplete-и кодҳои маълумро нигоҳ медорад — маҳз ҳамин ҷуфти рафтор лозим
 * аст, то ҳеҷ гоҳ маҷбур нашавем `as string` нависем.
 */
export type CrmErrorCodeLike = CrmErrorCode | (string & {});

/** Хатои CRM бо коди танг-типшуда. */
export interface CrmApiError extends Omit<ApiError, "code"> {
  code: CrmErrorCodeLike;
}

/**
 * Рӯйхати кодҳои маълум — барои сохтан ва санҷиши луғати i18n.
 *
 * Тартиб ҳамон тартиби эълони union аст, то муқоисаи visual осон бошад.
 */
export const CRM_ERROR_CODES: readonly CrmErrorCode[] = [
  "duplicate_contact",
  "contact_merge_conflict",
  "invalid_lead_transition",
  "lead_already_converted",
  "invalid_deal_stage_transition",
  "missing_stage_requirements",
  "duplicate_unit_interest",
  "invalid_activity_transition",
  "activity_schedule_conflict",
  "note_not_current",
  "unit_not_available",
  "unit_already_reserved",
  "reservation_expired",
  "reservation_conflict",
  "reservation_not_active",
  "reservation_already_confirmed",
  "invalid_hold_duration",
  "expected_version_required",
  "invalid_expected_version",
  "stale_version",
  "cross_tenant_reference",
  "invalid_state_transition",
  "business_rule_violation",
  "validation_error",
  "permission_denied",
  "not_found",
  "conflict",
  "rate_limited",
];

// --- Амалҳои иҷозатдодашуда --------------------------------------------------
/**
 * Як амали иҷозатдодашуда (`AllowedActionItemSerializer`).
 *
 * `action` калиди мошинист (`view`, `update`, `cancel`, ...); `requires_reason`
 * ба UI мегӯяд, ки пеш аз иҷро диалоги сабабро кушояд; `required_permission`
 * коди иҷозатест, ки сервер санҷидааст — он барои огоҳии дуруст лозим аст, на
 * барои такрори санҷиш дар клиент.
 */
export interface AllowedAction {
  action: string;
  requires_reason: boolean;
  required_permission: string;
}

/**
 * Ядрои ҳар ҷавоби `allowed-actions`-и CRM.
 *
 * `actions` рӯйхати ҳамвори `action`-ҳост (барои `includes`-и зуд), ва он
 * ҳамеша бо `allowed_actions` мувофиқ аст.
 */
export interface CrmAllowedActionsCore {
  row_version: number;
  actions: string[];
}

/**
 * Ҷавоби `allowed-actions` бо рӯйхати МУФАССАЛ.
 *
 * Ҳамин шаклро `activities`, `notes`, `showings`, `unit-interests` ва
 * `reservations` бармегардонанд. `leads` ва `opportunities` танҳо `actions`
 * доранд — онҳо `CrmAllowedActionsCore`-ро васеъ мекунанд.
 */
export interface CrmAllowedActions extends CrmAllowedActionsCore {
  allowed_actions: AllowedAction[];
}

/**
 * Гузариши ҳолати дастрас — шакли ПОЯ.
 *
 * `leads` маҳз ҳаминро бармегардонад. `activities` майдони `requires_outcome`
 * ва `showings` илова бар он `requires_schedule` илова мекунанд — онҳо дар
 * файли домени худ ин интерфейсро васеъ мекунанд.
 */
export interface CrmStatusTransition {
  to_status: string;
  requires_reason: boolean;
}

// --- Иҷрокунандагон ва ҳаволаҳои сабук ---------------------------------------
/**
 * Агент/корбар дар шакли сабук — `AgentRefSerializer` (`serializers_analytics`)
 * ва харитаи `actors`-и timeline.
 *
 * `display_name` дар сервер ҳисоб мешавад: `"first_name last_name"`, ва агар он
 * холӣ бошад — email. Клиент ҳеҷ гоҳ ном намесозад.
 */
export interface AgentRef {
  id: UUID;
  display_name: string;
}

/** Иҷрокунандаи рӯйдоди audit — ҳамон шакли `AgentRef`. */
export type AuditActor = AgentRef;

/** Иҷрокунандаи сатри timeline; `null` барои рӯйдоди системавӣ. */
export type TimelineActor = AgentRef;

/**
 * Контакт дар шакли сабук — зермаҷмӯи `ContactListSerializer`.
 *
 * `display_name` дар модел нигоҳ дошта мешавад (`build_display_name`), бинобар
 * ин ҳамеша пур аст — ҳатто барои контакти навъи `company`.
 */
export interface ContactRef {
  id: UUID;
  display_name: string;
  /** Қимат аз enum-и `ContactType` (`/crm/meta/enums/`). */
  contact_type: string;
}

/** Lead дар шакли сабук — зермаҷмӯи `LeadListSerializer`. */
export interface LeadRef {
  id: UUID;
  title: string;
  /** Қимат аз enum-и `LeadStatus`. */
  status: string;
}

/** Deal дар шакли сабук — зермаҷмӯи `OpportunityListSerializer`. */
export interface OpportunityRef {
  id: UUID;
  title: string;
  /** Қимат аз enum-и `OpportunityStatus`. */
  status: string;
}

/**
 * Марҳилаи қубур дар шакли сабук — `PipelineStageRefSerializer`.
 *
 * `code` калиди мошинист ва байни ширкатҳо муқоисашаванда аст; `name` матни
 * озоди ширкат — маҳз онро ба корбар нишон медиҳем.
 */
export interface DealStageRef {
  id: UUID;
  code: string;
  name: string;
}

/**
 * Объект дар шакли сабук — зермаҷмӯи `UnitListSerializer` (Phase 2).
 *
 * `label` матни тайёри намоиш аст, `number` — рақами хом. Барои маълумоти
 * пурра `UnitListItem`/`UnitDetail`-и `@buildhub/types` гирифта мешавад.
 */
export interface UnitRef {
  id: UUID;
  number: string;
  label: string;
  /** Қимат аз `UnitStatus`-и Phase 2. */
  status: string;
}

/** Лоиҳа дар шакли сабук — зермаҷмӯи `ProjectSerializer` (Phase 2). */
export interface ProjectRef {
  id: UUID;
  name: string;
}

/** Дастаи фурӯш дар шакли сабук — зермаҷмӯи `SalesTeamSerializer`. */
export interface SalesTeamRef {
  id: UUID;
  name: string;
  code: string;
}

/** Банди объект дар шакли сабук — зермаҷмӯи `ReservationListSerializer`. */
export interface ReservationRef {
  id: UUID;
  reservation_number: string;
  /** Қимат аз enum-и `ReservationStatus`. */
  status: string;
}

// --- Timeline (`GET /crm/timeline/`) -----------------------------------------
/**
 * Навъи объекти рӯйдод — қарордоди УСТУВОРи backend
 * (`serializers_timeline.TimelineSubjectSerializer`).
 *
 * Frontend маҳз аз рӯи он истиноди дурустро месозад, барои ҳамин рӯйхат баста
 * аст: қимати нав бе тағйири ин файл истинод намегирад ва ин бояд хатои
 * компилятсия диҳад, на пайванди шикаста.
 */
export type TimelineSubjectType =
  | "contact"
  | "lead"
  | "opportunity"
  | "unit_interest"
  | "activity"
  | "note"
  | "showing"
  | "reservation";

/** Объекти рӯйдод: навъ + ID. */
export interface TimelineSubject {
  type: TimelineSubjectType;
  id: UUID;
}

/**
 * Як сатри лентаи ягонаи CRM.
 *
 * `event_type` калиди мошинист (масалан `showing.completed`) ва ҳеҷ гоҳ тарҷума
 * намешавад; `summary` матни ТАЙЁРи серверист. UI аввал тарҷумаи худро аз рӯи
 * `event_type` меҷӯяд ва агар набошад, `summary`-ро нишон медиҳад — ҳамин тавр
 * рӯйдоди нави backend ҳеҷ гоҳ ҳамчун сатри холӣ намоён намешавад.
 */
export interface TimelineEvent {
  event_type: string;
  occurred_at: ISODateTime;
  actor: TimelineActor | null;
  subject: TimelineSubject;
  summary: string;
  metadata: Record<string, unknown>;
}

/**
 * Филтрҳои `GET /crm/timeline/` (`TimelineQuerySerializer`).
 *
 * Ҳама ихтиёрӣанд: дархости бе филтр лентаи тамоми ширкатро медиҳад (дар
 * доираи tenant ва қоидаи рӯйдоди хусусӣ). `date_from` набояд аз `date_to`
 * дертар бошад — вагарна сервер 400 медиҳад.
 */
export type TimelineFilters = CrmPaginationParams & {
  contact?: UUID;
  lead?: UUID;
  opportunity?: UUID;
  reservation?: UUID;
  unit?: UUID;
  event_type?: string;
  actor?: UUID;
  date_from?: ISODateTime;
  date_to?: ISODateTime;
};

// --- Мета (`/crm/meta/enums/` ва `/crm/meta/statuses/`) -----------------------
/**
 * Як унсури enum: қимати мошинӣ + матни тайёри намоиш (`EnumItemSerializer`).
 *
 * `label` аз сервер меояд ва ҳамеша пур аст. UI аввал калиди i18n-и худро
 * меҷӯяд ва танҳо баъд ба `label` бармегардад.
 */
export interface CrmEnumItem {
  value: string;
  label: string;
}

/**
 * Номҳои УСТУВОРи enum-ҳои реестри `apps/crm/meta.py`.
 *
 * Ин рӯйхати НОМҲОст, на қиматҳо — қиматҳо ҳамеша аз сервер меоянд. Номҳо
 * қарордоди API мебошанд ва тағйири синфи Python онҳоро намешиканад.
 */
export type CrmEnumName =
  | "LeadStatus"
  | "LeadPriority"
  | "LeadTemperature"
  | "PurchaseTimeline"
  | "FinancingType"
  | "OpportunityStatus"
  | "DiscountType"
  | "InterestLevel"
  | "ActivityStatus"
  | "ShowingStatus"
  | "ReservationStatus"
  | "ReservationType"
  | "DepositStatus"
  | "ContactType"
  | "Gender"
  | "PreferredLanguage"
  | "CRMHistorySource"
  | "LeadSourceType";

/** Доменҳои `/crm/meta/statuses/` (`meta.STATUS_SETS`). */
export type CrmStatusDomain =
  | "lead"
  | "opportunity"
  | "activity"
  | "showing"
  | "reservation"
  | "unit_interest";

/**
 * Ҷавоби `GET /crm/meta/enums/` — ҳамаи enum-ҳо дар ЯК дархост.
 *
 * Калид `Record<string, ...>` аст (на `Record<CrmEnumName, ...>`) қасдан: агар
 * backend enum-и навро илова кунад, ҷавоб калиди ношиносро дорад, ва агар
 * калидро тангтар мекардем, TypeScript мавҷудияти ҳар калидро КАФОЛАТ медод —
 * дурӯғе, ки ҳангоми иҷро ба `undefined` меовард.
 */
export interface CrmMetaEnums {
  enums: Record<string, CrmEnumItem[]>;
}

/** Ҷавоби `GET /crm/meta/statuses/` — ҳолатҳо аз рӯи домен. */
export interface CrmMetaStatuses {
  statuses: Record<string, CrmEnumItem[]>;
}
