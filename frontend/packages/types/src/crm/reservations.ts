// Типҳои банди объект (reservation) — Phase 3, `backend/apps/reservations`.
//
// *** ДУ ЧИЗИ ҒАЙРИМУНТАЗИРА, ки бояд донед ***
//
// 1. РОҲҲО БЕ ПРЕФИКСИ `crm/` МЕБОШАНД. Ин домен app-и ҷудогонаи Django аст
//    (`apps/reservations`), бинобар ин `/reservations/...`, на
//    `/crm/reservations/...`. Иҷозатҳо низ бе префикс: `reservation.view`,
//    `reservation.create_hold`, `reservation.confirm`, `reservation.extend`,
//    `reservation.cancel`, `reservation.release`.
//
// 2. `expected_version`-и САХТАНИ БАНД version-и ОБЪЕКТ аст, на банд. Банд
//    ҳанӯз вуҷуд надорад — чизе, ки метавонад дар зери пои клиент тағйир ёбад,
//    маҳз `Unit` аст (нарх ё ҳолат). Ниг. `ReservationHoldBody`.
//
// Ҳамаи майдонҳо аз serializer-ҳои ВОҚЕӢ гирифта шудаанд
// (`apps/reservations/serializers.py`); ҳар тип сарчашмаи худро дар шарҳ дорад.
//
// ҲОЛАТҲО ВА НАВЪҲО union НЕСТАНД. `status`, `reservation_type`,
// `deposit_status` ҳамеша `string` мебошанд: рӯйхати қиматҳо аз
// `/crm/meta/enums/` (`ReservationStatus`, `ReservationType`, `DepositStatus`)
// меояд ва матни намоиш аз `useCrmDictionaries().label(...)`. Union-и
// hardcode ҳангоми илова шудани ҳолати нав дар backend хомӯшона дурӯғ мешуд.

import type {
  CrmAllowedActions,
  CrmListParams,
  CrmPaginationParams,
  DecimalString,
  ISODateTime,
  UUID,
  WithExpectedVersion,
} from "./common";

// --- номҳои enum дар реестри `/crm/meta/enums/` ------------------------------
/**
 * Номи enum-и ҳолати банд — калиди `CrmDictionaryData.enums`.
 *
 * Ҳамчун const содир мешавад, то ҳеҷ саҳифа сатри `"ReservationStatus"`-ро аз
 * даст нанависад: хатои чопӣ дар чунин сатр на хатои компилятсия, балки
 * нишонаи «номаълум» дар экран мешуд.
 */
export const RESERVATION_STATUS_ENUM = "ReservationStatus";
/** Номи enum-и навъи банд (`soft_hold` / `confirmed_reservation`). */
export const RESERVATION_TYPE_ENUM = "ReservationType";
/** Номи enum-и ҳолати пешпардохт — маълумоти ИТТИЛООТӢ, бе хазина. */
export const RESERVATION_DEPOSIT_STATUS_ENUM = "DepositStatus";

// --- snapshot-и нарх ---------------------------------------------------------
/**
 * Нусхаи ҳисоби нархи объект дар лаҳзаи банд (`services.price_snapshot`).
 *
 * Дар backend ин `JSONField(default=dict)` аст, яъне сатри кӯҳна метавонад
 * ХОЛӢ бошад. Барои ҳамин ҳамаи майдонҳо ихтиёрӣанд — UI ҳеҷ гоҳ набояд
 * мавҷудияти калидро кафолат шуморад.
 *
 * ЧАРО ИН УМУМАН ҲАСТ: баъди банд нархи объект метавонад тағйир ёбад (аксия,
 * азнавбаҳодиҳӣ), вале ба муштарӣ маҳз ҳамин рақамҳо гуфта шуда буданд.
 */
export interface ReservationPriceSnapshot {
  currency?: string;
  base_price?: DecimalString | null;
  price_per_m2?: DecimalString | null;
  /** Қимат аз enum-и `DiscountType`; сатри холӣ = бе тахфиф. */
  discount_type?: string;
  discount_value?: DecimalString | null;
  discount_amount?: DecimalString | null;
  final_price?: DecimalString | null;
  /** Қимат аз `PricingAreaType`-и Phase 2. */
  pricing_area_type?: string;
  /** `row_version`-и объект дар лаҳзаи snapshot — барои муқоиса бо ҳолати ҷорӣ. */
  unit_row_version?: number;
  captured_at?: ISODateTime;
}

// --- сатри рӯйхат ------------------------------------------------------------
/**
 * Сатри `GET /reservations/` — `ReservationListSerializer`.
 *
 * Майдонҳои `*_name`/`*_number` МАТНИ ТАЙЁРИ НАМОИШанд ва аз `select_related`
 * меоянд (сифр дархости иловагӣ). ҲЕҶ ГОҲ барои номи контакт/объект дархости
 * дуюм нафиристед — FK-и хом дар паҳлӯ танҳо барои сохтани ПАЙВАНД аст.
 *
 * Сатри холӣ (`""`) маънои «FK холист» дорад, на «ҳанӯз бор нашуд»: serializer
 * `default=""` мегузорад.
 */
export interface ReservationListItem {
  id: UUID;
  /** Рақами инсонхон, масалан «RES-2026-000123». */
  reservation_number: string;
  /** Қимат аз enum-и `ReservationStatus`. */
  status: string;
  /** Қимат аз enum-и `ReservationType`. */
  reservation_type: string;

  unit: UUID;
  unit_number: string;
  project_name: string;

  contact: UUID;
  contact_name: string;

  lead: UUID | null;
  opportunity: UUID | null;

  assigned_to: UUID | null;
  agent_name: string;

  hold_started_at: ISODateTime | null;
  /** Мӯҳлат; `null` барои банде, ки мӯҳлат надорад. */
  hold_expires_at: ISODateTime | null;
  confirmed_at: ISODateTime | null;

  currency: string;
  final_price_snapshot: DecimalString | null;

  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

// --- намоиши пурра -----------------------------------------------------------
/**
 * `GET /reservations/{id}/` — `ReservationSerializer`.
 *
 * ЭЗОҲИ МУҲИМ: ин serializer майдонҳои НАМОИШӢ (`contact_name`, `unit_number`,
 * `project_name`, `agent_name`) НАДОРАД — танҳо FK-и хом. Барои матни номи
 * контакт ва объект саҳифаи тафсилот дархостҳои алоҳида мефиристад.
 *
 * Ҳамаи майдонҳо read-only мебошанд: ҳолат, рақам ва snapshot-и нархро танҳо
 * қабати service тағйир дода метавонад (бо таърих, audit ва `row_version`).
 */
export interface ReservationDetail {
  id: UUID;
  reservation_number: string;
  status: string;
  reservation_type: string;

  unit: UUID;
  contact: UUID;
  lead: UUID | null;
  opportunity: UUID | null;

  hold_started_at: ISODateTime | null;
  hold_expires_at: ISODateTime | null;
  confirmed_at: ISODateTime | null;
  cancelled_at: ISODateTime | null;
  expired_at: ISODateTime | null;
  released_at: ISODateTime | null;

  currency: string;
  base_price_snapshot: DecimalString | null;
  discount_snapshot: DecimalString | null;
  final_price_snapshot: DecimalString | null;
  price_snapshot: ReservationPriceSnapshot;

  /** Пешпардохт дар Phase 3 ИТТИЛООТӢ аст — ҳеҷ ҷараёни пардохт вуҷуд надорад. */
  deposit_required: boolean;
  deposit_amount: DecimalString | null;
  /** Қимат аз enum-и `DepositStatus`. */
  deposit_status: string;

  /** Эзоҳи МУШТАРӢ — метавонад ба ҳуҷҷат афтад. */
  customer_comment: string;
  /** Ёддошти дохилӣ — танҳо барои даста. */
  internal_note: string;
  /** Сабаби охирин амал (бекоркунӣ, озодкунӣ, тасдиқ). */
  reason: string;

  assigned_to: UUID | null;
  approved_by: UUID | null;
  /** `row_version`-и объект, ки ҳангоми банд санҷида шуд. */
  expected_unit_version: number | null;

  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

// --- таърихи ҳолат -----------------------------------------------------------
/**
 * Сатри `GET /reservations/{id}/history/` — `ReservationStatusHistorySerializer`.
 *
 * Таърих append-only аст: сатр ҳеҷ гоҳ таҳрир ё нест намешавад, бинобар ин он
 * далели аудит аст, на кэши намоиш.
 */
export interface ReservationStatusHistoryEntry {
  id: UUID;
  reservation: UUID;
  /** Сатри холӣ барои сабти аввал (банд навакак сохта шуд). */
  from_status: string;
  to_status: string;
  reason: string;
  /** Қимат аз enum-и `CRMHistorySource` (`manual`, `system`, `automation`, ...). */
  source: string;
  /** Контексти озоди рӯйдод (масалан `{"final_price": "..."}`). */
  metadata: Record<string, unknown>;
  /** Кодҳои нақши иҷрокунанда, бо вергул ҷудошуда; метавонад холӣ бошад. */
  actor_role: string;
  version_before: number | null;
  version_after: number | null;
  changed_by: UUID | null;
  created_at: ISODateTime;
}

// --- amalҳои иҷозатдодашуда --------------------------------------------------
/**
 * `GET /reservations/{id}/allowed-actions/` — `services.allowed_actions`.
 *
 * *** ИН ЯГОНА МАНБАИ ҲАҚИҚАТ БАРОИ ТУГМАҲО ВА БАРОИ МӮҲЛАТ АСТ ***
 *
 * `is_expired` дар СЕРВЕР ҳисоб мешавад (`hold_expires_at <= timezone.now()`).
 * Соати браузери корбар метавонад нодуруст бошад — бинобар ин ҳеҷ экран набояд
 * аз рӯи `Date.now()` қарор диҳад, ки банд мӯҳлаташ гузашт ё не. Countdown-и
 * саҳифа танҳо НАМОИШӢ аст; ҳақиқат ҳамин майдон аст.
 */
export interface ReservationAllowedActions extends CrmAllowedActions {
  reservation_id: UUID;
  /** Ҳолати банд дар лаҳзаи ҷавоб — метавонад аз кэши саҳифа тозатар бошад. */
  status: string;
  hold_expires_at: ISODateTime | null;
  /** Ҳисоби СЕРВЕР — на ҳисоби браузер. */
  is_expired: boolean;
  /** Оё банд объектро ҳоло ҳам нигоҳ медорад? */
  is_active_hold: boolean;
}

// --- филтрҳо -----------------------------------------------------------------
/**
 * Филтрҳои `GET /reservations/` — `ReservationFilter` + `DjangoFilterBackend`.
 *
 * `type` аст, на `interface`: `buildQuery` параметрҳоро ҳамчун
 * `Record<string, ...>` мегирад ва TypeScript index signature-и ноошкорро
 * танҳо ба alias-и типи объект медиҳад (ҳамон қарордоди `CrmPaginationParams`).
 *
 * `project` ва `building` дар худи `Reservation` НЕСТАНД — филтр онҳоро
 * тавассути объект мегирад (`unit__project_id`, `unit__building_id`).
 *
 * `active=true` бандҳои объектнигоҳдоранда (`pending`/`active`/`confirmed`)
 * медиҳад, `active=false` — хотимаёфтаҳоро. Рӯйхати ҳолатҳо дар МОДЕЛ аст
 * (`ACTIVE_RESERVATION_STATUSES`) ва дар frontend такрор НАМЕШАВАД.
 *
 * `ordering` дар view маҳдуд аст: `created_at`, `hold_expires_at`,
 * `confirmed_at`, `reservation_number` (бо `-` барои тартиби баръакс).
 * `search` аз рӯи `reservation_number`, `customer_comment`, `internal_note`.
 */
export type ReservationFilters = CrmListParams & {
  status?: string;
  reservation_type?: string;
  unit?: UUID;
  contact?: UUID;
  lead?: UUID;
  opportunity?: UUID;
  assigned_to?: UUID;
  deposit_status?: string;
  project?: UUID;
  building?: UUID;
  /** `hold_expires_at <= ...` */
  expires_before?: ISODateTime;
  /** `hold_expires_at >= ...` */
  expires_after?: ISODateTime;
  created_before?: ISODateTime;
  created_after?: ISODateTime;
  active?: boolean;
};

/**
 * Параметрҳои `GET /reservations/{id}/history/`.
 *
 * ТАНҲО саҳифабандӣ. Дар `openapi.yaml` ин endpoint филтрҳои рӯйхатро низ
 * эълон мекунад, вале view-и `history` `filter_queryset` даъват НАМЕКУНАД —
 * ҷадвал аллакай ба як банд маҳдуд аст. Фиристодани филтри рӯйхат ба он ҳеҷ
 * таъсир намекунад, бинобар ин ин ҷо танҳо он чизе ҳаст, ки воқеан кор мекунад.
 */
export type ReservationHistoryFilters = CrmPaginationParams;

/**
 * Параметрҳои интихоби тамос дар шакли банди нав.
 *
 * `search` аз рӯи ном/телефон/email кор мекунад (`SearchFilter`-и контактҳо).
 */
export type ReservationContactLookupParams = CrmPaginationParams & {
  search?: string;
};

// --- баданҳои дархост --------------------------------------------------------
/**
 * `POST /reservations/holds/` (ва ҳамон `POST /reservations/`) —
 * `HoldCreateSerializer`.
 *
 * *** `expected_version` ИН ҶО ВЕРСИЯИ ОБЪЕКТ АСТ ***
 * Банд ҳанӯз вуҷуд надорад, пас версияи он маъно надорад. Сервер бо ин рақам
 * `Unit`-ро қулф карда месанҷад: агар дар ин фосила нарх ё ҳолати объект
 * тағйир ёфта бошад, 409 `stale_version` бо `entity_type: "unit"` меояд —
 * яъне «объекте, ки шумо дидед, дигар ҳамон нест», на «банди шумо кӯҳна шуд».
 *
 * `assigned_to` ҚАСДАН нест: масъул ҳамон касест, ки бандро гузошт. Қабули
 * ID-и корбар аз клиент роҳи осони таъини корбари ширкати дигар мешуд.
 *
 * `duration_hours` набошад — сервер `RESERVATION_DEFAULT_HOLD_HOURS`-ро
 * мегирад. Ҳадди боло (`RESERVATION_MAX_HOLD_HOURS`) низ дар СЕРВЕР аст ва дар
 * frontend hardcode намешавад: қимати нодуруст 400 `invalid_hold_duration` бо
 * `details.max_hours` медиҳад ва маҳз ҳамон рақам ба корбар нишон дода мешавад.
 */
export type ReservationHoldBody = WithExpectedVersion & {
  unit: UUID;
  contact: UUID;
  lead?: UUID | null;
  opportunity?: UUID | null;
  duration_hours?: number | null;
  /** Эзоҳи муштарӣ, то 512 аломат. */
  comment?: string;
  /** Ёддошти дохилӣ, то 512 аломат. */
  internal_note?: string;
  deposit_required?: boolean;
  deposit_amount?: DecimalString | null;
};

/**
 * `POST /reservations/{id}/confirm/` — `ConfirmSerializer`.
 *
 * `expected_version` версияи БАНД аст. `expected_unit_version` ихтиёрист ва
 * қулфи ДУЮМ мегузорад: тасдиқ кафолат медиҳад, ки нархи объект баъди дидани
 * клиент тағйир наёфтааст — маҳз ҳамон рақамҳо ба шартнома мераванд.
 *
 * Такрори дархост идемпотент аст: банди аллакай тасдиқшуда ҳамон сатрро
 * бармегардонад, на хато.
 */
export type ReservationConfirmBody = WithExpectedVersion & {
  reason?: string;
  expected_unit_version?: number | null;
};

/**
 * `POST /reservations/{id}/extend/` — `ExtendSerializer`.
 *
 * `hours` соатҳои ИЛОВАГӢ мебошанд, на мӯҳлати нав. Ҳадди умумӣ аз ОҒОЗИ банд
 * ҳисоб мешавад, бинобар ин дарозкуниҳои пай дар пайи хурд объектро абадӣ аз
 * бозор берун нигоҳ дошта наметавонанд (409 `reservation_conflict` бо
 * `details.reason === "max_hold_exceeded"`).
 */
export type ReservationExtendBody = WithExpectedVersion & {
  hours: number;
  reason?: string;
};

/**
 * `POST /reservations/{id}/cancel/` ва `.../release/` — `TerminateSerializer`.
 *
 * САБАБ ҲАТМИСТ ва холӣ буда наметавонад: ҳарду амал объектро ба бозор
 * бармегардонанд ва баъдан савол ҳатман пайдо мешавад — «чаро банди муштарӣ
 * бекор шуд?». Ҷавоб бояд дар таърих бошад.
 */
export type ReservationTerminateBody = WithExpectedVersion & {
  reason: string;
};

/**
 * `POST /reservations/{id}/convert-to-contract/` — `ConvertToContractSerializer`.
 *
 * *** ЧАРО ҲАМАИ МАЙДОНҲО ИХТИЁРӢ (ҒАЙР АЗ ВЕРСИЯ) ***
 * Нарх, асъор ва муштарӣ аллакай дар банди ТАСДИҚШУДА ҳастанд
 * (`final_price_snapshot`, ки маҳз дар лаҳзаи тасдиқ қайд шудааст). Сервер
 * онҳоро худаш мегирад — ин ҳамон такрори дастии вуруд аст, ки ин амал онро
 * бартараф мекунад. `contract_value` танҳо барои қарори ОШКОРИ корманд аст
 * (тахфифи иловагӣ, яклухт кардан).
 */
export type ReservationConvertBody = WithExpectedVersion & {
  contract_type?: string;
  contract_value?: string | null;
  external_number?: string;
  effective_date?: string | null;
  internal_note?: string;
};

/**
 * Ҷавоби `convert-to-contract/`.
 *
 * Банди НАВШУДА ва ҳувияти шартномаи сохташуда якҷоя бармегарданд: интерфейс
 * пас аз амал ҳам тугмаҳоро нав мекунад, ҳам метавонад корбарро рост ба корти
 * шартнома барад — бе дархости дуюм.
 */
export interface ReservationConvertResult {
  reservation: ReservationDetail;
  contract_id: UUID;
  contract_number: string;
  contract_status: string;
  customer_id: UUID;
  customer_property_id: UUID;
}

// --- шаклҳои `details`-и хатоҳои домен ---------------------------------------
/**
 * `details`-и 409 `unit_already_reserved` (`services.create_hold`).
 *
 * Маҳз ин майдонҳо ба корбар имкон медиҳанд бифаҳмад, КАДОМ объект ва бо
 * КАДОМ банд ихтилоф дорад — бе онҳо паём «объект банд аст» мемонд ва ҳеҷ
 * қадами навбатӣ пешниҳод намекард.
 *
 * ЭЗОҲ: ҳангоми ихтилофи ҲАМЗАМОН (constraint-и база) шакли дигар меояд:
 * `{reason: "concurrent_hold", constraint: "uq_reservation_active_unit"}` —
 * он ҷо рақами банди рақиб маълум нест.
 */
export interface ReservationUnitConflictDetails {
  unit_id?: string;
  reservation_id?: string;
  reservation_number?: string;
  reservation_status?: string;
  reason?: string;
  constraint?: string;
}

/** `details`-и 409 `unit_not_available` — ҳолати объект барои банд мувофиқ нест. */
export interface ReservationUnitNotAvailableDetails {
  unit_id?: string;
  status?: string;
  allowed_statuses?: string[];
}

/** `details`-и 400 `invalid_hold_duration` — ҳадди мӯҳлат аз СЕРВЕР меояд. */
export interface ReservationDurationDetails {
  received?: string;
  requested_hours?: number;
  min_hours?: number;
  max_hours?: number;
}
