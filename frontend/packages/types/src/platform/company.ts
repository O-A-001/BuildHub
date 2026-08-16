// Ширкатҳо дар консоли платформа — рӯйхат, тафсилоти шашбахша ва
// боздоштан/барқарор кардан (§17, §18).

import type { ISODateTime, UUID } from "../index";
import type {
  PlatformCompanyStatus,
  PlatformSubscriptionStatus,
  PlatformSuspensionAction,
  PlatformUsageMetric,
} from "./common";

// =============================================================================
// 1. Рӯйхат
// =============================================================================

/**
 * Сатри рӯйхат — `PlatformCompanyRowSerializer`.
 *
 * *** ЧАРО ЧАНД МАЙДОН `""` МЕГИРАД, НА `null` ***
 * `services_companies.company_rows` барои ширкати БЕ обуна маҳз сатри холӣ
 * мегузорад (`getattr(subscription, "plan_code", "")`), вале барои
 * `trial_ends_at` ва `owner_id` — `null`. Ин нобаробарӣ дар backend аст ва
 * тип онро АЙНАН такрор мекунад: «мулоим кардани» он дар мизоҷ маънои онро
 * медошт, ки саҳифа ду ҳолати гуногунро (обуна нест / сана нест) як хел
 * мехонад.
 */
export interface PlatformCompanyRow {
  id: UUID;
  name: string;
  slug: string;
  status: PlatformCompanyStatus;
  owner_id: UUID | null;
  /** `""` — ширкат соҳиби фаъол надорад. */
  owner_email: string;
  /** `""` — обуна нест. */
  plan_code: string;
  /** `""` — обуна нест. */
  subscription_status: PlatformSubscriptionStatus | "";
  trial_ends_at: ISODateTime | null;
  user_count: number;
  project_count: number;
  /**
   * Ҳаҷми файлҳои ширкат (байт) — `IntegerField`, на пул.
   *
   * *** ЧАРО ИН МАЙДОН ДЕРТАР ПАЙДО ШУД (Phase 17) ***
   * То ин мавҷ он ТАНҲО дар `GET /platform/companies/{id}/` буд ва саҳифаи
   * «Истифода» дар сутуни ҳаҷм «—» мегузошт. Ҳоло `company_rows` онро дар
   * ҳамон як дархости ҷамъбастӣ мефиристад (`_storage_bytes`), бинобар ин
   * ҷадвал рақами ВОҚЕИРО нишон медиҳад, на нишонаи «маълумот нест».
   */
  storage_bytes: number;
  created_at: ISODateTime;
  last_activity_at: ISODateTime | null;
}

/**
 * Филтрҳои `GET /platform/companies/` — маҳз ҳамон калидҳое, ки
 * `services_companies.company_queryset` мехонад.
 *
 * *** `q` ВА `search` ҲАРДУ ҚАБУЛ МЕШАВАНД ***
 * Python `params.get("q") or params.get("search")` менависад. Мизоҷ ҳамеша
 * `search`-ро мефиристад (ҳамон номи қарордоди тамоми лоиҳа), вале `q` низ
 * дар тип мемонад, то истинод ба ҳуҷҷати backend дақиқ бошад.
 */
export interface PlatformCompanyFilters {
  status?: PlatformCompanyStatus | "";
  plan?: string;
  country?: string;
  created_from?: string;
  created_to?: string;
  trial?: boolean;
  suspended?: boolean;
  search?: string;
  q?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// 2. Тафсилот — шаш бахши §17
// =============================================================================

export interface PlatformCompanyOverview {
  id: UUID;
  name: string;
  legal_name: string;
  slug: string;
  status: PlatformCompanyStatus;
  email: string;
  phone: string;
  /** Аз `Company.settings["country"]` — майдони модел нест. */
  country: string;
  base_currency: string;
  timezone: string;
  created_at: ISODateTime;
}

export interface PlatformCompanySubscription {
  plan_code: string;
  plan_name: string;
  status: PlatformSubscriptionStatus | "";
  starts_at: ISODateTime | null;
  ends_at: ISODateTime | null;
  trial_ends_at: ISODateTime | null;
  cancel_at_period_end: boolean;
}

/**
 * `usage` — калидҳои СОБИТ аз `USAGE_METRICS`-и Python.
 *
 * Ҳар чор калид ҳамеша ҳаст: сервер `{metric: int(usage.get(metric, 0))}`
 * менависад, яъне метрикаи набуда сифр мешавад, на нопадид. Аз ин рӯ `?` дар
 * ин тип нест — саҳифа метавонад бе санҷиши мавҷудият чоп кунад.
 */
export type PlatformCompanyUsage = Record<PlatformUsageMetric, number>;

export interface PlatformCompanyUser {
  id: UUID;
  email: string;
  status: string;
  member_type: string;
  job_title: string;
  joined_at: ISODateTime | null;
}

/** Як сатри таърихи боздоштан дар дохили бахши «Амният». */
export interface PlatformCompanySuspensionHistoryRow {
  action: PlatformSuspensionAction;
  reason: string;
  actor_id: UUID | null;
  created_at: ISODateTime;
}

export interface PlatformCompanySecurity {
  members_total: number;
  mfa_enabled_users: number;
  active_sessions: number;
  suspension_history: PlatformCompanySuspensionHistoryRow[];
}

/**
 * Сатри аудити ДОХИЛИИ ширкат (бахши шашуми тафсилот).
 *
 * Он аз `PlatformAuditEvent`-и `/platform/audit/` ФАРҚ мекунад ва қасдан
 * танг аст: `company_detail` танҳо панҷ майдон мефиристад. Истифодаи як тип
 * барои ҳарду маънои онро медошт, ки саҳифа майдони набударо мехонад.
 */
export interface PlatformCompanyAuditRow {
  action: string;
  severity: string;
  actor_id: UUID | null;
  entity_type: string;
  occurred_at: ISODateTime;
}

/** `PlatformCompanyDetailSerializer` — шаш калиди ҶУДО. */
export interface PlatformCompanyDetail {
  overview: PlatformCompanyOverview;
  subscription: PlatformCompanySubscription;
  usage: PlatformCompanyUsage;
  users: PlatformCompanyUser[];
  security: PlatformCompanySecurity;
  audit: PlatformCompanyAuditRow[];
}

// =============================================================================
// 3. Боздоштан ва барқарор кардан
// =============================================================================

/**
 * Бадани `suspend/` ва `reactivate/` — `PlatformReasonSerializer`.
 *
 * *** ЧАРО `reason` ДАР ТИП ҲАТМИСТ, ГАРЧАНДЕ SERIALIZER `required=False` ***
 * Serializer сатри холиро қабул мекунад, вале қабати сервис фавран
 * `company_suspension_reason_required` (422) мепартояд
 * (`services_platform._require_reason`). Яъне «ихтиёрӣ»-и serializer доми
 * тоза аст: дархости бе сабаб ҳамеша меафтад. Тип онро ҲАТМӢ мекунад, то
 * ягон роҳи typed-и фиристодани дархости пешакӣ маҳкум вуҷуд надошта бошад.
 */
export interface PlatformSuspendBody {
  reason: string;
  metadata?: Record<string, unknown>;
}

/** `CompanySuspensionSerializer` — сатри append-only-и таърих. */
export interface PlatformCompanySuspension {
  id: UUID;
  company_id: UUID;
  action: PlatformSuspensionAction;
  reason: string;
  actor_id: UUID | null;
  metadata: Record<string, unknown>;
  created_at: ISODateTime;
}
