// Типҳои ФАЪОЛИЯТ (`CRMActivity`) ва ЁДДОШТ (`CRMNote`) — Phase 3.
//
// Сарчашма: `backend/apps/crm/serializers_activities.py`,
// `backend/apps/crm/filters_activities.py`, `backend/apps/crm/views_activities.py`
// ва схемаҳои `Activity`, `ActivityList`, `ActivityHistory`,
// `ActivityAllowedActions`, `Note`, `NoteList`, `NoteAllowedActions`-и
// `backend/openapi.yaml`.
//
// СЕ ҚОИДАИ ИН ФАЙЛ:
//
// 1. ҲЕҶ ENUM-и hardcode. `status` ва `priority` дар ҳама ҷо `string` мебошанд:
//    рӯйхати воқеӣ аз `/crm/meta/enums/` (`ActivityStatus`) ва
//    `/crm/meta/statuses/` (`activity`) меояд. Агар онҳо union мебуданд, ҳолати
//    нави backend саҳифаро бо хатои компилятсия мешикаст, ва то ислоҳи frontend
//    маълумоти воқеӣ намоён намешуд.
//
// 2. ҲЕҶ ГУЗАРИШИ ҲОЛАТ ҲИСОБ НАМЕШАВАД. Кадом амал ҳоло имконпазир аст, танҳо
//    `GET /crm/activities/{id}/allowed-actions/` мегӯяд
//    (`CrmActivityAllowedActions`). Матритса дар `services_activities` аст.
//
// 3. ҲАР MUTATION `expected_version` дорад — ғайр аз `create`, ки ҳанӯз сатр
//    надорад ва чизе барои муқоиса нест.
//
// НОМГУЗОРӢ: ҳамаи номҳо префикси `Crm` доранд. `Activity`-и хом гирифта
// намешавад, зеро `ActivityType`-и луғат аллакай дар `./dictionaries` ҳаст ва
// barrel-и `./index` ҳар такрорро ба хатои «has already exported a member»
// табдил медиҳад.

import type {
  AllowedAction,
  CrmAllowedActionsCore,
  CrmListParams,
  CrmStatusTransition,
  ISODateTime,
  UUID,
} from "./common";

// --- Фаъолият: намоиш --------------------------------------------------------

/**
 * Фаъолияти пурра — `GET /crm/activities/{id}/` (`ActivitySerializer`).
 *
 * `is_overdue` дар база НЕСТ: он функсияи вақти ҷорӣ аст (ҳолати КУШОДА ВА
 * `scheduled_end < now`) ва дар сервер ҳисоб мешавад. Клиент онро ҲЕҶ ГОҲ худаш
 * ҳисоб намекунад — вагарна соати нодурусти браузер сатрҳои солимро сурх мекард.
 *
 * `overdue_marked_at` маънои ДИГАР дорад: он идемпотентии ОГОҲИНОМА аст (кай
 * охирин бор дар бораи гузаштани мӯҳлат хабар дода шуд), на нишони «мӯҳлат
 * гузашт».
 */
export interface CrmActivity {
  id: UUID;
  /** Пайвандҳо: ҳар кадом метавонад холӣ бошад — фаъолият «озод» низ мешавад. */
  contact: UUID | null;
  lead: UUID | null;
  opportunity: UUID | null;
  /**
   * ID-и банди объект.
   *
   * FK НЕСТ, балки `UUIDField`-и хом: `apps/reservations` барномаи ҷудост ва
   * CRM ба он вобастагии сахти модел надорад.
   */
  reservation_id: UUID | null;
  /** ID-и сатри `/crm/activity-types/`. */
  activity_type: UUID;
  subject: string;
  description: string;
  /** Қимат аз enum-и `ActivityStatus`. */
  status: string;
  /** Қимат аз enum-и афзалият (`low`/`normal`/`high`/`urgent`). */
  priority: string;
  assigned_to: UUID | null;
  created_by: UUID | null;
  scheduled_start: ISODateTime | null;
  scheduled_end: ISODateTime | null;
  completed_at: ISODateTime | null;
  cancelled_at: ISODateTime | null;
  /** Натиҷа — танҳо аз `complete` пур мешавад. */
  outcome: string;
  next_action: string;
  next_action_at: ISODateTime | null;
  location: string;
  meeting_link: string;
  external_reference: string;
  is_private: boolean;
  /** Кай охирин бор огоҳинома фиристода шуд (идемпотентӣ), на «мӯҳлат гузашт». */
  reminder_sent_at: ISODateTime | null;
  overdue_marked_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
  /** Дар СЕРВЕР ҳисоб мешавад; клиент онро такрор намекунад. */
  is_overdue: boolean;
}

/**
 * Сатри рӯйхат — `GET /crm/activities/` (`ActivityListSerializer`).
 *
 * Майдонҳои `*_name`/`*_title` МАТНИ ТАЙЁРи намоишанд ва маҳз барои ҷадвал
 * ҳастанд: бе онҳо ҷадвал ё UUID-и хом нишон медод, ё барои ҳар сатр дархости
 * иловагӣ мефиристод. Ҳамаашон `default=""` доранд, бинобар ин ҳеҷ гоҳ `null`
 * намешаванд — сатри холӣ маънои «пайванд нест»-ро дорад. FK-и хом дар паҳлӯяш
 * мемонад, то саҳифа истиноди дуруст сохта тавонад.
 */
export interface CrmActivityListItem {
  id: UUID;
  activity_type: UUID;
  /** Коди навъ (`call`, `meeting`, ...) — барои нишона ва гурӯҳбандии визуалӣ. */
  activity_type_code: string;
  activity_type_name: string;
  subject: string;
  status: string;
  priority: string;
  assigned_to: UUID | null;
  assigned_to_name: string;
  contact: UUID | null;
  contact_name: string;
  lead: UUID | null;
  lead_title: string;
  opportunity: UUID | null;
  opportunity_title: string;
  scheduled_start: ISODateTime | null;
  scheduled_end: ISODateTime | null;
  is_private: boolean;
  is_overdue: boolean;
  created_at: ISODateTime;
  row_version: number;
}

/**
 * Сатри таърихи append-only — `GET /crm/activities/{id}/history/`.
 *
 * `version_before`/`version_after` метавонанд `null` бошанд: сатрҳои аз job ё
 * migration омада версия надоранд.
 */
export interface CrmActivityHistoryEntry {
  id: UUID;
  activity: UUID;
  from_status: string;
  to_status: string;
  reason: string;
  /** Қимат аз enum-и `CRMHistorySource` (`api`, `system`, `import`, ...). */
  source: string;
  metadata: Record<string, unknown>;
  actor_role: string;
  version_before: number | null;
  version_after: number | null;
  changed_by: UUID | null;
  created_at: ISODateTime;
}

// --- Фаъолият: навиштан ------------------------------------------------------

/**
 * `POST /crm/activities/` (`ActivityCreateSerializer`).
 *
 * `status` ва `outcome` УМУМАН НЕСТАНД: фаъолият ҳамеша аз `planned` сар
 * мешавад ва натиҷа танҳо аз `complete` мегузарад — вагарна касе метавонист
 * фаъолияти «аллакай иҷрошуда»-ро як зарба созад ва таърих дурӯғ мешуд.
 *
 * `expected_version` низ нест — сатр ҳанӯз вуҷуд надорад.
 */
export interface CrmActivityCreateBody {
  activity_type: UUID;
  contact?: UUID | null;
  lead?: UUID | null;
  opportunity?: UUID | null;
  reservation_id?: UUID | null;
  subject?: string;
  description?: string;
  /** Қимат аз enum-и афзалият; пешфарзи сервер — `normal`. */
  priority?: string;
  assigned_to?: UUID | null;
  scheduled_start?: ISODateTime | null;
  scheduled_end?: ISODateTime | null;
  location?: string;
  meeting_link?: string;
  external_reference?: string;
  next_action?: string;
  next_action_at?: ISODateTime | null;
  is_private?: boolean;
  /**
   * Қабули БОШУУРОНАИ бархӯрди ҷадвал.
   *
   * Бе он сервер 409 `activity_schedule_conflict` медиҳад. UI онро танҳо пас аз
   * тасдиқи ОШКОРОи корбар мефиристад — ҳеҷ гоҳ ба таври пешфарз.
   */
  allow_overlap?: boolean;
}

/**
 * `PATCH /crm/activities/{id}/` (`ActivityUpdateSerializer`).
 *
 * `status`/`outcome` НЕСТАНД — ҳолат танҳо аз action-ҳо мегузарад. Майдони
 * нафиристодашуда даст нарасида мемонад: дар serializer ҳеҷ майдон `default`
 * надорад, бинобар ин `PATCH`-и бо танҳо `subject` афзалиятро ба пешфарз
 * барнамегардонад.
 */
export interface CrmActivityUpdateBody {
  activity_type?: UUID;
  subject?: string;
  description?: string;
  priority?: string;
  assigned_to?: UUID | null;
  scheduled_start?: ISODateTime | null;
  scheduled_end?: ISODateTime | null;
  location?: string;
  meeting_link?: string;
  external_reference?: string;
  next_action?: string;
  next_action_at?: ISODateTime | null;
  is_private?: boolean;
  allow_overlap?: boolean;
}

/** `POST /crm/activities/{id}/complete/` — `outcome` ҲАТМист (`allow_blank=False`). */
export interface CrmActivityCompleteBody {
  outcome: string;
  next_action?: string;
  next_action_at?: ISODateTime | null;
  reason?: string;
}

/** `POST /crm/activities/{id}/cancel/` — `reason` ҲАТМист. */
export interface CrmActivityCancelBody {
  reason: string;
}

/**
 * `POST /crm/activities/{id}/reschedule/` — ҳарду вақт ҲАТМианд.
 *
 * Ҳамин амал фаъолияти `missed`-ро ба `planned` бармегардонад.
 */
export interface CrmActivityRescheduleBody {
  scheduled_start: ISODateTime;
  scheduled_end: ISODateTime;
  reason?: string;
  allow_overlap?: boolean;
}

/** `POST /crm/activities/{id}/reopen/` — `reason` ҲАТМист ва иҷозати алоҳида лозим. */
export interface CrmActivityReopenBody {
  reason: string;
}

// --- Фаъолият: филтр ва амалҳо -----------------------------------------------

/**
 * Филтрҳои `GET /crm/activities/` (`ActivityFilter` + `SearchFilter`).
 *
 * `type` аст, на `interface` — ин қарордоди ҳатмии ҳамаи филтрҳои CRM аст:
 * `ApiClient.buildQuery` `Record<string, ...>` мегирад ва TypeScript index
 * signature-и ноошкорро танҳо ба alias-и типи объект медиҳад.
 *
 * `overdue` дар база майдон НЕСТ — сервер онро ҳисоб мекунад (ҳолати КУШОДА ВА
 * `scheduled_end < now`). `scheduled_end IS NULL` ҳеҷ гоҳ overdue нест.
 *
 * `ordering`: `created_at`, `scheduled_start`, `scheduled_end`, `priority`,
 * `status` (бо `-` барои тартиби баръакс).
 * `search`: `subject`, `description`, `outcome`, `location`,
 * `external_reference`.
 */
export type CrmActivityFilters = CrmListParams & {
  activity_type?: UUID;
  status?: string;
  priority?: string;
  assigned_to?: UUID;
  contact?: UUID;
  lead?: UUID;
  opportunity?: UUID;
  is_private?: boolean;
  overdue?: boolean;
  scheduled_after?: ISODateTime;
  scheduled_before?: ISODateTime;
  created_after?: ISODateTime;
  created_before?: ISODateTime;
};

/**
 * Гузариши дастраси фаъолият (`ActivityTransitionSerializer`).
 *
 * Ба поя `requires_outcome` илова мешавад: гузариш ба `completed` бе натиҷа
 * қабул намешавад ва форма бояд майдонро ҳатмӣ нишон диҳад.
 */
export interface CrmActivityTransition extends CrmStatusTransition {
  requires_outcome: boolean;
}

/**
 * `GET /crm/activities/{id}/allowed-actions/`.
 *
 * МАНБАИ ЯГОНАИ тугмаҳо. `status` ва `is_overdue` низ ин ҷо ҳастанд, то панели
 * амалҳо бе дархости иловагӣ сарлавҳаи дурустро нишон диҳад.
 */
export interface CrmActivityAllowedActions extends CrmAllowedActionsCore {
  activity_id: UUID;
  status: string;
  is_overdue: boolean;
  allowed_actions: AllowedAction[];
  allowed_status_transitions: CrmActivityTransition[];
}

// --- Ёддошт: намоиш ----------------------------------------------------------

/**
 * Ёддошти пурра — `GET /crm/notes/{id}/` (`NoteSerializer`).
 *
 * Матни ПУРРА танҳо дар ин ҷо бармегардад. Ёддошт append-only аст: таҳрир сатри
 * НАВ месозад (`revise`), сатри кӯҳна `is_current=false` мегирад ва дар
 * `supersedes`-и сатри нав нишон дода мешавад.
 */
export interface CrmNote {
  id: UUID;
  contact: UUID | null;
  lead: UUID | null;
  opportunity: UUID | null;
  reservation_id: UUID | null;
  body: string;
  is_private: boolean;
  /** ID-и ревизияи ПЕШИНА; `null` барои сатри аввали занҷир. */
  supersedes: UUID | null;
  is_current: boolean;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Сатри рӯйхати ёддоштҳо — `GET /crm/notes/` (`NoteListSerializer`).
 *
 * Матни пурра дар рӯйхат НЕСТ, танҳо `body_preview` (120 аломати аввал): як
 * дархости рӯйхат даҳҳо ёддошти дорои маълумоти шахсии муштариро якбора берун
 * мебаровард. Барои матни пурра дархости `detail` лозим аст ва он дар журнал
 * ҳамчун муроҷиат ба ҳамон як сатр мемонад.
 */
export interface CrmNoteListItem {
  id: UUID;
  contact: UUID | null;
  lead: UUID | null;
  opportunity: UUID | null;
  reservation_id: UUID | null;
  /** Танҳо 120 аломати аввали матн. */
  body_preview: string;
  is_private: boolean;
  is_current: boolean;
  supersedes: UUID | null;
  created_by: UUID | null;
  created_at: ISODateTime;
  row_version: number;
}

// --- Ёддошт: навиштан --------------------------------------------------------

/**
 * `POST /crm/notes/`.
 *
 * `is_current`/`supersedes` дар payload НЕСТАНД: занҷири ревизия танҳо аз
 * `revise` сохта мешавад, вагарна клиент метавонист сатри «ҷорӣ»-и худсохтаро
 * дар мобайни занҷир ҷойгир кунад ва таърихи ёддоштро дурӯғ кунад.
 */
export interface CrmNoteCreateBody {
  body: string;
  contact?: UUID | null;
  lead?: UUID | null;
  opportunity?: UUID | null;
  reservation_id?: UUID | null;
  is_private?: boolean;
}

/**
 * `POST /crm/notes/{id}/revise/` — матни НАВ ҳатмист.
 *
 * Ҷавоб сатри НАВ аст (бо `id`-и нав ва `supersedes`-и пур), бинобар ин UI бояд
 * фавран ба ревизияи ҷорӣ гузарад — вагарна дархости навбатии он
 * `note_not_current` мегирад. Пайвандҳо ин ҷо нестанд: ревизия онҳоро мерос
 * мегирад.
 */
export interface CrmNoteReviseBody {
  body: string;
  is_private?: boolean;
  reason?: string;
}

/** `POST /crm/notes/{id}/archive/` — бойгонии SOFT; сабаб ихтиёрӣ. */
export interface CrmNoteArchiveBody {
  reason?: string;
}

/**
 * Филтрҳои `GET /crm/notes/` (`NoteFilter`).
 *
 * `is_current` дар амал муҳимтарин аст: рӯйхати пешфарзи UI бояд танҳо
 * ревизияҳои ҷориро нишон диҳад, вагарна ҳар таҳрир сатри такрориро дар экран
 * мемонд.
 */
export type CrmNoteFilters = CrmListParams & {
  contact?: UUID;
  lead?: UUID;
  opportunity?: UUID;
  is_private?: boolean;
  is_current?: boolean;
  supersedes?: UUID;
  created_by?: UUID;
  created_after?: ISODateTime;
  created_before?: ISODateTime;
};

/** `GET /crm/notes/{id}/allowed-actions/`. */
export interface CrmNoteAllowedActions extends CrmAllowedActionsCore {
  note_id: UUID;
  is_current: boolean;
  is_private: boolean;
  allowed_actions: AllowedAction[];
}

// --- Минтақаи вақти ширкат (барои тақвим) ------------------------------------

/**
 * Зермаҷмӯи `GET /companies/current/`, ки ба тақвим лозим аст.
 *
 * *** ЧАРО ИН ҶО ВА ЧАРО УМУМАН ***
 * Тақвими CRM бояд рӯзҳоро дар минтақаи вақти ШИРКАТ кашад, на дар минтақаи
 * браузер. Агенти дар сафар буда (ё браузери бо соати нодуруст) вагарна
 * вохӯрии соати 09:00-и Душанберо дар «рӯзи дигар» медид ва тамоми ҷадвал як
 * рӯз меҷаҳид.
 *
 * Манбаи ЯГОНА дар backend `Company.timezone` аст
 * (`apps/companies/models.py:32`, пешфарз `"Asia/Dushanbe"`) ва он ТАНҲО аз
 * `GET /api/v1/companies/current/` бармегардад. `/auth/me/` онро НАДОРАД:
 * `AuthCompanyBrief` танҳо `id`/`name`/`slug`/`membership_id`/`job_title`
 * дорад.
 *
 * Тип қасдан ТАНГ аст (як майдон): схемаи пурраи `Company` ба домени ширкат
 * тааллуқ дорад ва такрори он дар CRM ду сарчашмаи ҳақиқат месохт. Барои
 * хондани як майдон типи сохторӣ кофист.
 */
export interface CrmCompanyCalendarSettings {
  /** Номи IANA, масалан `"Asia/Dushanbe"`. */
  timezone: string;
}
