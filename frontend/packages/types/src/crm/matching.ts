// Типҳои MATCHING-и CRM — мутобиқати `Lead` ↔ объект.
//
// САРЧАШМА: `backend/apps/crm/matching.py` (муҳаррик) ва
// `backend/apps/crm/serializers_matching.py` (қарордоди API).
// Endpoint: `POST /crm/leads/{id}/match-units/`.
//
// ҚОИДАИ БУНЁДӢ: ХОЛ ВА САБАБҲО ТАНҲО АЗ СЕРВЕР МЕОЯНД. Муҳаррики backend
// ДЕТЕРМИНИСТӢ аст (ҳамон дархост -> ҳамон натиҷа, тартиби `score DESC, id
// ASC`), ва ҳар такрори ҳисоб дар клиент дер ё зуд аз он фарқ мекард — яъне
// агент дар экран як хол ва дар ҳисобот холи дигарро медид. Барои ҳамин ин ҷо
// ҳеҷ вазн, ҳеҷ ҳадди буриш ва ҳеҷ формула НЕСТ: танҳо шакли ҷавоб.
//
// ЭЗОҲ ДАР БОРАИ ВАЗНҲО: вазн ифодаи НИСБАТи муҳиммӣ аст, на воҳиди ченак.
// Сервер онҳоро худаш нормализатсия мекунад (`matching.normalize_weights`:
// ҷамъ != 100 -> `вазн / ҷамъ · 100`), бинобар ин UI набояд ҳеҷ ҳисобе кунад
// ва набояд қиматҳои пешфарзи серверро такрор созад — набудани `weights` дар
// бадан маънои «вазнҳои пешфарзи сервер»-ро дорад.

import type { UnitListItem } from "../index";
import type { DecimalString, ISODateTime, UUID } from "./common";

// --- омилҳои холгузорӣ -------------------------------------------------------
/**
 * Номи омилҳои холгузорӣ — қарордоди БАДАНИ дархост
 * (`matching.FACTOR_ORDER` ва калидҳои `DEFAULT_WEIGHTS`).
 *
 * Ин рӯйхат ҚОИДАИ БИЗНЕС НЕСТ, балки маҷмӯи калидҳои иҷозатдодашудаи майдони
 * `weights` мебошад: калиди номаълум аз сервер 400 `validation_error` бо
 * `details.reason = "unknown_key"` мегирад. Тартиб ҳамон тартиби сервер аст,
 * то намоиши омилҳо дар UI бо тартиби ҷавоб мувофиқ бошад.
 *
 * Ҳеҷ ҷои дигар қимати вазн эълон НАМЕШАВАД — пешфарзҳо дар сервер мемонанд.
 */
export const CRM_MATCH_FACTORS = [
  "price",
  "area",
  "rooms",
  "project",
  "floor",
  "features",
] as const;

export type CrmMatchFactor = (typeof CRM_MATCH_FACTORS)[number];

/**
 * Вазнҳои корбар — қиматҳои НИСБӢ.
 *
 * Омили нанависташуда вазни `0` мегирад (қарордоди `normalize_weights`:
 * «ман танҳо нарх ва масоҳатро мехоҳам» маҳз ҳамин маъноро дорад, на «нарх ва
 * масоҳат + пешфарзҳо»). Барои ҳамин ҳамаи калидҳо ихтиёрӣанд, вале UI бояд
 * ин рафторро ба корбар фаҳмонад.
 */
export type CrmMatchWeights = Partial<Record<CrmMatchFactor, number>>;

// --- сабабҳо -----------------------------------------------------------------
/**
 * Кодҳои МАЪЛУМи сабаб (`matching._MESSAGES`).
 *
 * Код қарордоди УСТУВОР аст — маҳз аз рӯи он UI тарҷумаи худро месозад.
 */
export type CrmMatchReasonCode =
  // нарх
  | "price_in_range"
  | "price_above"
  | "price_below"
  | "price_unknown"
  // масоҳат
  | "area_in_range"
  | "area_above"
  | "area_below"
  | "area_unknown"
  // ҳуҷраҳо
  | "rooms_match"
  | "rooms_more"
  | "rooms_fewer"
  | "rooms_unknown"
  // лоиҳа ва навъи объект
  | "project_match"
  | "project_mismatch"
  | "unit_type_match"
  | "unit_type_mismatch"
  | "project_and_type_match"
  // ошёна
  | "floor_in_range"
  | "floor_above"
  | "floor_below"
  | "floor_unknown"
  // хусусиятҳо
  | "features_all_match"
  | "features_partial"
  | "features_none";

/**
 * Ҳамон, вале КУШОДА барои кодҳои нави backend.
 *
 * `(string & {})` иттиҳодро кушода мекунад ва дар айни замон autocomplete-и
 * кодҳои маълумро нигоҳ медорад — маҳз ҳамин ҷуфти рафтор лозим аст, то ҳеҷ
 * гоҳ `as string` навишта нашавад.
 */
export type CrmMatchReasonCodeLike = CrmMatchReasonCode | (string & {});

/**
 * Як сабаб — `MatchReasonSerializer`.
 *
 * `message` матни ТАЙЁРи серверист (тоҷикӣ). UI аввал калиди худро аз рӯи
 * `code` меҷӯяд ва танҳо агар тарҷума набошад, `message`-ро нишон медиҳад —
 * ҳамин тавр сабаби нави backend ҳеҷ гоҳ сатри холӣ намешавад.
 *
 * `params` шакли собит надорад (ҳар омил параметрҳои худро дорад), бинобар ин
 * қимат `unknown` аст — ҳар хониш дар UI бояд навъро ошкоро санҷад.
 */
export interface CrmMatchReason {
  code: CrmMatchReasonCodeLike;
  params: Record<string, unknown>;
  message: string;
}

// --- натиҷа ------------------------------------------------------------------
/**
 * Як сатри натиҷа — `MatchedUnitSerializer`.
 *
 * `unit` бо намуди сабуки рӯйхати Phase 2 (`UnitListSerializer`) меояд, яъне
 * ҳамаи маълумоти лозимаи корт (масоҳат, ҳуҷраҳо, ошёна, ороиш, манзара, нарх,
 * ҳолат) АЛЛАКАЙ дар ҷавоб ҳаст — дархости иловагӣ ба `/units/{id}/` МАМНӮЪ.
 *
 * `can_create_interest`/`can_create_hold` аз сервер меоянд ва ҳам иҷозат ва
 * ҳам ҳолати воқеиро (таваҷҷуҳи фаъоли ҳамин lead, банди фаъоли объект) ба
 * ҳисоб мегиранд. Клиент ҳеҷ гоҳ ин шартҳоро аз нав ҳисоб намекунад.
 */
export interface CrmMatchedUnit {
  unit: UnitListItem;
  /** 0..100, бутун. */
  score: number;
  matched_reasons: CrmMatchReason[];
  mismatched_reasons: CrmMatchReason[];
  can_create_interest: boolean;
  can_create_hold: boolean;
}

/**
 * Саҳифаи натиҷа — `MatchUnitsResponseSerializer`.
 *
 * ДИҚҚАТ: ин `PaginatedResponse<T>`-и DRF НЕСТ. Саҳифабандӣ дар Python баъди
 * холгузорӣ иҷро мешавад, бинобар ин ҷавоб `next`/`previous` надорад, вале
 * `num_pages`-и тайёр дорад.
 */
export interface CrmMatchUnitsResponse {
  /** Шумораи ПУРРАи мувофиқатҳо, на саҳифа. */
  count: number;
  page: number;
  page_size: number;
  num_pages: number;
  results: CrmMatchedUnit[];
}

/**
 * Ҳудуди майдонҳои рақамии дархост — аз `MatchUnitsRequestSerializer`.
 *
 * Инҳо маҳдудияти ВАЛИДАТСИЯи схема мебошанд (`openapi.yaml`: `limit`
 * maximum 500, `page_size` maximum 200), на қоидаи бизнес. UI онҳоро танҳо
 * барои `min`/`max`-и майдони рақамӣ истифода мебарад; ҳимояи ҳақиқӣ ба ҳар
 * ҳол дар сервер аст ва хатои он ба худи майдон гузошта мешавад.
 */
export const CRM_MATCH_LIMIT_MIN = 1;
export const CRM_MATCH_LIMIT_MAX = 500;
export const CRM_MATCH_PAGE_SIZE_MAX = 200;

/**
 * Бадани `POST /crm/leads/{id}/match-units/` — ҲАМАИ майдонҳо ихтиёрӣ.
 *
 * `type` аст, на `interface`: ҳамон қарордоди `CrmPaginationParams` — танҳо
 * alias-и типи объект index signature-и ноошкоро мегирад ва бе он додани он
 * ба ёридиҳандаҳои умумӣ бо TS2345 меафтад.
 *
 * `statuses`-и додашуда рӯйхати пешфарзро ПУРРА иваз мекунад; ҳолатҳое, ки
 * сервер онҳоро барои пешниҳод манъ мекунад, ХОМӮШона нест мешаванд (рӯйхати
 * он қоидаи домен аст ва дар клиент такрор НАМЕШАВАД).
 */
export type CrmMatchUnitsBody = {
  project?: UUID | null;
  building?: UUID | null;
  statuses?: string[] | null;
  /** Чанд объект барои холгузорӣ гирифта шавад (пули номзадҳо). */
  limit?: number | null;
  page?: number | null;
  page_size?: number | null;
  weights?: CrmMatchWeights | null;
};

// --- хоҳишҳои lead -----------------------------------------------------------
/**
 * ПРОЕКТСИЯи танги `GET /crm/leads/{id}/` — танҳо он майдонҳое, ки matching
 * истифода мебарад.
 *
 * ЧАРО ПРОЕКТСИЯ. Саҳифаи matching бояд ба саволи «чаро маҳз ин объектҳо?»
 * ҷавоб диҳад, ва барои ин хоҳишҳои худи муштарӣ дар назди натиҷа лозиманд.
 * Типи ПУРРАи `Lead` ба домени дигар тааллуқ дорад; такрор кардани он ду
 * сарчашмаи ҳақиқат месохт ва barrel-и `@buildhub/types` бо хатои «has already
 * exported a member» меафтод. Проектсия сохторан зермаҷмӯъ аст — ҷавоби воқеӣ
 * майдонҳои бештар дорад ва ин комилан бехатар аст.
 *
 * Ҳар майдон маҳз ҳамон номеро дорад, ки `matching._score_*` мехонад.
 */
export interface CrmMatchLeadPreferences {
  id: UUID;
  title: string;
  /** Қимат аз enum-и `LeadStatus` (`/crm/meta/enums/`). */
  status: string;
  currency: string;
  estimated_budget_min: DecimalString | null;
  estimated_budget_max: DecimalString | null;
  /** Агар пур бошад, аз `estimated_budget_*` АВЛОТАР аст (ниг. `_price_range`). */
  preferred_price_min: DecimalString | null;
  preferred_price_max: DecimalString | null;
  preferred_area_min: DecimalString | null;
  preferred_area_max: DecimalString | null;
  preferred_rooms_min: number | null;
  preferred_rooms_max: number | null;
  preferred_floor_min: number | null;
  preferred_floor_max: number | null;
  preferred_project: UUID | null;
  preferred_unit_type: UUID | null;
  preferred_location: string;
  /**
   * Кодҳои хусусиятҳои дархостшуда.
   *
   * Дар модел `JSONField` аст, бинобар ин мазмуни он аз ҷиҳати тип кафолат
   * НАДОРАД (сатр, рӯйхат, ё объект — ҳама имконпазир). `unknown` маҷбур
   * мекунад, ки хонанда шаклро ошкоро санҷад, ба ҷои он ки ба массив бовар
   * кунад ва ҳангоми иҷро биафтад.
   */
  preferred_features: unknown;
  contact: UUID;
  updated_at: ISODateTime;
  row_version: number;
}
