// Обунаҳо дар консоли платформа — `GET /api/v1/platform/subscriptions/`
// (`PlatformSubscriptionRowSerializer`).
//
// *** ЭЗОҲИ КӮҲНАИ «ТАНҲО ХОНИШ» БАРТАРАФ ШУД (Phase 17.2) ***
// То ин мавҷ ин ҷо навишта шуда буд, ки дар сарҳади платформа ҳеҷ
// `change-plan/`, `cancel/` ё `reactivate/` вуҷуд НАДОРАД. Ин дигар рост
// НЕСТ: `apps/platform_admin/urls.py` ҳар серо эълон мекунад ва
// `services_billing_ops` онҳоро ба ҳамон сервисҳои домен (`services_subscription`)
// мефиристад — ҳеҷ мантиқи молиявӣ такрор намешавад, танҳо ҷустуҷӯи
// cross-tenant ва сатри аудити платформа илова мегардад.
//
// Аз ин рӯ дар ин файл ҳоло СЕ типи бадан ҳаст. Ҳар кадоме, ки сервер
// намепазирад, ҳамоно НЕСТ: `mark-paid` дар сарҳади платформа вуҷуд надорад.
//
// *** ЧАРО `PlatformSubscriptionRow`, НА `Subscription` ***
// `packages/types/src/saas/subscription.ts` аллакай `Subscription`-и
// МУШТАРӢ дорад (обунаи ХУДИ ширкат). Ин ҷо сатри ОПЕРАТОР аст ва он
// майдонҳои cross-tenant дорад (`company_name`, `company_slug`, ҳиссаи MRR).
// Як типи муштарак маънои онро медошт, ки рӯзе саҳифаи муштарӣ номи ширкати
// бегонаро мехонад.

import type { DecimalString, ISODateTime, UUID } from "../index";
import type { PlatformSubscriptionStatus } from "./common";
import type { PlatformBillingPeriod } from "./plan";

/**
 * Сатри рӯйхати обунаҳо.
 *
 * *** `mrr` ҲИССАИ ҲАМИН ОБУНА АСТ, НА ҶАМЪИ УМУМӢ ***
 * `services_platform_billing.subscription_rows` барои обунаи ғайрипулакӣ
 * (`trial`, `cancelled`, ё бе план) `"0.00"` мегузорад, то ҷамъи сутун бо
 * рақами `billing/summary/` рост ояд. Он ҳамеша сатри `Decimal(16, 2)` аст.
 *
 * *** ЧАРО ЧАНД МАЙДОН `""` МЕГИРАД ***
 * `plan_name` ва `billing_period` аз `subscription.plan` меоянд ва план
 * метавонад `NULL` бошад (`on_delete=SET_NULL`). Backend дар ин ҳолат маҳз
 * сатри холӣ мегузорад, на `null` — тип ҳамонро АЙНАН такрор мекунад.
 * `plan_code` бошад ҳамеша пур аст: он нусхаи МУНҶАМИД дар худи обуна аст.
 */
export interface PlatformSubscriptionRow {
  id: UUID;
  company_id: UUID;
  company_name: string;
  company_slug: string;
  plan_code: string;
  /** `""` — план ҳазф/архив шуда ва `subscription.plan` `NULL` аст. */
  plan_name: string;
  /** `""` — ҳамон ҳолат: давра аз худи ПЛАН меояд, на аз обуна. */
  billing_period: PlatformBillingPeriod | "";
  status: PlatformSubscriptionStatus;
  is_trial: boolean;
  trial_ends_at: ISODateTime | null;
  current_period_end: ISODateTime | null;
  cancel_at_period_end: boolean;
  /** Мӯҳлати давраи имтиёзӣ — танҳо барои `grace_period` маъно дорад. */
  grace_until: ISODateTime | null;
  mrr: DecimalString;
  /**
   * Версияи сатр — ҳамон рақаме, ки ба `change-plan/` ҳамчун
   * `expected_version` бармегардад (optimistic locking).
   *
   * *** ЧАРО ОН ДАР ҶАВОБ АСТ, НА ДАР ДАРХОСТИ ҶУДО ***
   * Сервер онро ҳамроҳи сатр медиҳад ва ҳар мутатсия сатри НАВРО бо версияи
   * НАВ бармегардонад. Бе ин мизоҷ маҷбур мешуд пеш аз ҳар амал рӯйхатро аз
   * нав хонад — ва маҳз дар ҳамон фосила рақиб сатрро иваз мекард.
   */
  row_version: number;
  created_at: ISODateTime;
}

/**
 * Филтрҳои `GET /platform/subscriptions/` — `subscription_queryset`.
 *
 * *** `past_due` ДУ ҲОЛАТРО МЕГИРАД ***
 * Backend `past_due=true`-ро ҳамчун `status ∈ {past_due, grace_period}`
 * мехонад: ҳарду «пул наомад»-ро мегӯянд ва оператори биллинг ҳардуро дар як
 * рӯйхат мехоҳад. UI матни филтрро маҳз ҳамин тавр менависад — вагарна
 * оператор фикр мекард, ки рӯйхат нодуруст аст.
 *
 * `plan` низ қабул мешавад (`params.get("plan_code") or params.get("plan")`),
 * вале мизоҷ ҳамеша `plan_code`-и ошкорро мефиристад.
 */
export interface PlatformSubscriptionFilters {
  status?: PlatformSubscriptionStatus | "";
  plan_code?: string;
  trial?: boolean;
  past_due?: boolean;
  company?: UUID | "";
  search?: string;
  q?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// Баданҳои мутатсия (Phase 17.2)
// =============================================================================

/**
 * `POST /platform/subscriptions/{id}/change-plan/`.
 *
 * *** `expected_version` ҲАТМИСТ ВА ПЕШФАРЗ НАДОРАД ***
 * `PlatformChangePlanSerializer` онро бе `required=False` эълон мекунад.
 * Майдони ихтиёрӣ дар ин ҷо optimistic locking-ро хомӯш мекард: ду оператор
 * ҳамзамон ду плани гуногун таъин мекарданд ва дуюмӣ якумиро хомӯшона
 * мепӯшонд. Қимат аз `row_version`-и ҲАМОН сатр меояд ва номувофиқӣ 409
 * `saas_stale_version` медиҳад.
 *
 * `force` танҳо downgrade-и аз ҳад зиёдро мекушояд ва он қарори ОШКОРи
 * оператор пас аз дидани `details.over_limits`-и 409 мебошад — ҳеҷ гоҳ
 * пешакӣ фиристода намешавад.
 */
export interface PlatformChangePlanBody {
  plan_code: string;
  expected_version: number;
  force?: boolean;
  reason?: string;
}

/**
 * `POST /platform/subscriptions/{id}/cancel/`.
 *
 * `at_period_end` дар сервер пешфарз `true` аст ва хидмат то охири давра кор
 * мекунад. `false` муштариро ФАВРАН хомӯш мекунад, бинобар ин UI онро
 * ҳамеша ОШКОРО мефиристад — майдони фаромӯшшуда набояд ҳеҷ гоҳ маънои
 * «фавран» гирад.
 */
export interface PlatformCancelSubscriptionBody {
  at_period_end?: boolean;
  reason?: string;
}

/** `POST /platform/subscriptions/{id}/reactivate/` — сабаб ихтиёрист. */
export interface PlatformReactivateSubscriptionBody {
  reason?: string;
}

/**
 * `details`-и 409 `downgrade_usage_exceeded` —
 * `services_subscription.over_limit_report`.
 *
 * Ҳар сатр як ҳудуди вайроншударо ном мебарад ва маҳз ҳамин рӯйхат ба
 * оператор нишон дода мешавад: бе он ӯ намедонист, кадом ҳудуд монеъ шуд ва
 * оё `force` кори дуруст аст.
 */
export interface PlatformOverLimitRow {
  resource: string;
  current: number;
  limit: number;
}
