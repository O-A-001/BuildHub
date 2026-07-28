// Типҳои НАМОИШИ ОБЪЕКТ (`PropertyShowing`) — Phase 3.
//
// Сарчашма: `backend/apps/crm/serializers_showings.py`,
// `backend/apps/crm/filters_showings.py`, `backend/apps/crm/views_showings.py`
// ва схемаҳои `Showing`, `ShowingList`, `ShowingWithWarnings`, `ShowingHistory`,
// `ShowingAllowedActions`-и `backend/openapi.yaml`.
//
// ЧОР ҚОИДАИ ИН ФАЙЛ:
//
// 1. ҲЕҶ ENUM-и hardcode: `status` ҳамеша `string` аст ва рӯйхати воқеӣ аз
//    `/crm/meta/enums/` (`ShowingStatus`) ё `/crm/meta/statuses/` (`showing`)
//    меояд.
//
// 2. ҲАР ҶАВОБИ MUTATION `warnings` дорад — ҲАТТО ХОЛӢ. Маҳз аз ҳамин ҷо
//    бархӯрди ҷадвал ва сиёсати ҳолати объект ба клиент мерасанд. Барои ҳамин
//    `CrmShowingWithWarnings.warnings` ИХТИЁРӢ НЕСТ: агар он `?` мебуд, коди UI
//    метавонист санҷиши онро фаромӯш кунад ва огоҳии воқеӣ бесадо мемонд.
//
// 3. БАРХӮРДИ ҶАДВАЛ ОГОҲӢ аст, на манъ (фарқи асосӣ аз `CRMActivity`): агенти
//    саҳроӣ вохӯриҳои пайиҳам таъин мекунад. Ҳар кас манъи сахтро хоҳад,
//    `strict: true` мефиристад ва 409 `activity_schedule_conflict` мегирад.
//
// 4. ҲЕҶ ГУЗАРИШ ҲИСОБ НАМЕШАВАД — танҳо
//    `GET /crm/showings/{id}/allowed-actions/`.
//
// ЭЗОҲ: коди амали «мизоҷ наомад» дар `allowed-actions` бо ЗЕРХАТ аст
// (`mark_no_show`), вале роҳи URL бо ТИРЕ (`mark-no-show/`). Ин фарқи ҳақиқии
// backend аст (`@action(url_path="mark-no-show")`), на хатои чоп.

import type {
  AllowedAction,
  CrmAllowedActionsCore,
  CrmListParams,
  CrmStatusTransition,
  ISODateTime,
  UUID,
} from "./common";

// --- Намоиш: намоиши маълумот ------------------------------------------------

/**
 * Намоиши пурра — `GET /crm/showings/{id}/` (`ShowingSerializer`).
 *
 * `contact` ва `unit` ҲАТМианд (намоиш бе мизоҷ ё бе объект маъно надорад),
 * вале `lead`/`opportunity` метавонанд холӣ бошанд: намоиш метавонад пеш аз
 * сохтани deal рӯй диҳад.
 */
export interface CrmShowing {
  id: UUID;
  contact: UUID;
  lead: UUID | null;
  opportunity: UUID | null;
  unit: UUID;
  scheduled_start: ISODateTime;
  scheduled_end: ISODateTime;
  assigned_agent: UUID | null;
  /** Қимат аз enum-и `ShowingStatus`. */
  status: string;
  meeting_location: string;
  customer_comment: string;
  agent_comment: string;
  /** Натиҷа — танҳо аз `complete` пур мешавад. */
  outcome: string;
  next_step: string;
  /** Идемпотентии огоҳинома, на нишони «мӯҳлат гузашт». */
  reminder_sent_at: ISODateTime | null;
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Огоҳии амал — амал ИҶРО ШУД, вале бо шарт (`ShowingWarningSerializer`).
 *
 * Кодҳои воқеии backend (`services_showings`):
 *   * `unit_closed` — объект `sold`/`cancelled` аст ва намоиш танҳо бо
 *     `force: true` гузашт;
 *   * `agent_schedule_overlap` — ҷадвали агент бо намоиши дигар мепӯшад;
 *   * `unit_interest_not_created` — сатри худкори `UnitInterest` сохта нашуд
 *     (худи намоиш ба ҳар ҳол сохта шуд).
 *
 * `message` матни ТАЙЁРи сервер аст. UI аввал калиди i18n-и худро аз рӯи `code`
 * меҷӯяд ва танҳо баъд ба `message` бармегардад — вагарна корбари ru/en матни
 * тоҷикии серверро медид.
 */
export interface CrmShowingWarning {
  code: string;
  message: string;
}

/**
 * Ҷавоби ҲАР mutation-и намоиш — худи сатр + огоҳиҳо.
 *
 * `warnings` ҳамеша ҳаст (ҳатто холӣ), то клиент маҷбур нашавад мавҷудияти
 * майдонро тафтиш кунад ва «огоҳии беэътибор»-ро аз даст надиҳад.
 */
export interface CrmShowingWithWarnings extends CrmShowing {
  warnings: CrmShowingWarning[];
}

/**
 * Сатри рӯйхат — `GET /crm/showings/` (`ShowingListSerializer`).
 *
 * `project` UUID-и лоиҳа аст (аз `unit.project_id`) — маҳз он ба филтр ва
 * пайванд меравад; `project_name` матни намоиш аст. Ҳамаи майдонҳои матнӣ
 * `default=""` доранд, бинобар ин ҳеҷ гоҳ `null` намешаванд.
 */
export interface CrmShowingListItem {
  id: UUID;
  contact: UUID;
  contact_name: string;
  lead: UUID | null;
  opportunity: UUID | null;
  opportunity_title: string;
  unit: UUID;
  unit_number: string;
  project: UUID;
  project_name: string;
  status: string;
  scheduled_start: ISODateTime;
  scheduled_end: ISODateTime;
  assigned_agent: UUID | null;
  agent_name: string;
  meeting_location: string;
  created_at: ISODateTime;
  row_version: number;
}

/** Сатри таърихи append-only — `GET /crm/showings/{id}/history/`. */
export interface CrmShowingHistoryEntry {
  id: UUID;
  showing: UUID;
  from_status: string;
  to_status: string;
  reason: string;
  /** Қимат аз enum-и `CRMHistorySource`. */
  source: string;
  metadata: Record<string, unknown>;
  actor_role: string;
  version_before: number | null;
  version_after: number | null;
  changed_by: UUID | null;
  created_at: ISODateTime;
}

// --- Намоиш: навиштан --------------------------------------------------------

/**
 * `POST /crm/showings/` (`ShowingCreateSerializer`).
 *
 * `status`/`outcome` НЕСТАНД: намоиш ҳамеша аз `scheduled` сар мешавад.
 *
 * `strict` ва `force` ду қарори ГУНОГУНанд ва набояд омехта шаванд:
 *   * `strict: true` бархӯрди ҷадвалро аз ОГОҲӢ ба хатои сахт (409) табдил
 *     медиҳад — барои диспетчерӣ ва интеграция;
 *   * `force: true` сиёсати ҳолати объектро убур мекунад (`sold`/`cancelled`
 *     ҳамчун НАМУНА нишон дода мешавад) ва огоҳии `unit_closed` бармегардонад.
 *     Объекти `archived` ҳатто бо `force` намегузарад.
 */
export interface CrmShowingCreateBody {
  contact: UUID;
  unit: UUID;
  lead?: UUID | null;
  opportunity?: UUID | null;
  scheduled_start: ISODateTime;
  scheduled_end: ISODateTime;
  assigned_agent?: UUID | null;
  meeting_location?: string;
  customer_comment?: string;
  agent_comment?: string;
  next_step?: string;
  strict?: boolean;
  force?: boolean;
}

/**
 * `PATCH /crm/showings/{id}/` (`ShowingUpdateSerializer`).
 *
 * Пайвандҳо (`contact`/`lead`/`opportunity`/`unit`) НЕСТАНД: иваз кардани онҳо
 * намоишро аз як занҷири фурӯш ба дигараш мекӯчонд ва ҳам таърихи ҳарду занҷир,
 * ҳам сатри худкори `UnitInterest` дурӯғ мешуданд.
 */
export interface CrmShowingUpdateBody {
  assigned_agent?: UUID | null;
  scheduled_start?: ISODateTime;
  scheduled_end?: ISODateTime;
  meeting_location?: string;
  customer_comment?: string;
  agent_comment?: string;
  next_step?: string;
  strict?: boolean;
}

/** `POST /crm/showings/{id}/confirm/` — сабаб ихтиёрӣ. */
export interface CrmShowingConfirmBody {
  reason?: string;
}

/** `POST /crm/showings/{id}/complete/` — `outcome` ҲАТМист (`allow_blank=False`). */
export interface CrmShowingCompleteBody {
  outcome: string;
  next_step?: string;
  reason?: string;
}

/** `POST /crm/showings/{id}/cancel/` — `reason` ҲАТМист. */
export interface CrmShowingCancelBody {
  reason: string;
}

/** `POST /crm/showings/{id}/mark-no-show/` — `reason` ҲАТМист. */
export interface CrmShowingNoShowBody {
  reason: string;
}

/** `POST /crm/showings/{id}/reschedule/` — ҳарду вақт ҲАТМианд. */
export interface CrmShowingRescheduleBody {
  scheduled_start: ISODateTime;
  scheduled_end: ISODateTime;
  reason?: string;
  strict?: boolean;
}

// --- Намоиш: филтр ва амалҳо -------------------------------------------------

/**
 * Филтрҳои `GET /crm/showings/` (`ShowingFilter` + `SearchFilter`).
 *
 * `type` аст, на `interface` — қарордоди ҳатмии филтрҳои CRM (ниг. шарҳи
 * `CrmActivityFilters`).
 *
 * `project` дар худи `PropertyShowing` майдон НЕСТ — он аз `unit__project_id`
 * гирифта мешавад. `upcoming` низ майдон нест: сервер онро ҳисоб мекунад
 * (ҳолати ЗИНДА ВА `scheduled_start >= now`).
 *
 * `ordering`: `scheduled_start`, `scheduled_end`, `created_at`, `status`.
 * `search`: `meeting_location`, `outcome`, `next_step`, `agent_comment`.
 */
export type CrmShowingFilters = CrmListParams & {
  status?: string;
  assigned_agent?: UUID;
  contact?: UUID;
  lead?: UUID;
  opportunity?: UUID;
  unit?: UUID;
  project?: UUID;
  upcoming?: boolean;
  scheduled_after?: ISODateTime;
  scheduled_before?: ISODateTime;
  created_after?: ISODateTime;
  created_before?: ISODateTime;
};

/**
 * Гузариши дастраси намоиш (`ShowingTransitionSerializer`).
 *
 * Ба поя ДУ майдон илова мешавад: `requires_outcome` (гузариш ба `completed`)
 * ва `requires_schedule` (гузариш ба `rescheduled` бе вақти нав маъно надорад).
 */
export interface CrmShowingTransition extends CrmStatusTransition {
  requires_outcome: boolean;
  requires_schedule: boolean;
}

/**
 * `GET /crm/showings/{id}/allowed-actions/`.
 *
 * МАНБАИ ЯГОНАИ тугмаҳо. Кодҳои амал: `view`, `update`, `confirm`, `complete`,
 * `cancel`, `reschedule`, `mark_no_show`.
 */
export interface CrmShowingAllowedActions extends CrmAllowedActionsCore {
  showing_id: UUID;
  status: string;
  allowed_actions: AllowedAction[];
  allowed_status_transitions: CrmShowingTransition[];
}
