// Обунаи ширкати ҶОРӢ (Phase 11 W0) — `GET /api/v1/subscriptions/current/`
// ва `GET /api/v1/subscriptions/entitlements/`.
//
// Майдонҳо АЙНАН `SubscriptionSerializer.Meta.fields` ва
// `EntitlementSnapshotSerializer` мебошанд; тести қарордод ҳарду рӯйхатро бо
// Python муқоиса мекунад.
//
// *** ЧАРО ЯК ҶАВОБ ҲАМА ЧИЗРО МЕОРАД ***
// `plan`, `effective_entitlements`, `effective_limits` ва `usage` дар ҳамон
// ҷавоб мебошанд, то саҳифаи «Обуна» се дархост нафиристад ва ҳолати
// ним-боршуда нишон надиҳад (эзоҳи худи serializer).
//
// *** ДУ ҶУФТИ ХАТАРНОК ***
// 1. `entitlements`/`limits` — override-и сатҳи ШИРКАТ (аксаран холӣ);
//    `effective_entitlements`/`effective_limits` — merge-и НИҲОӢ (план +
//    override). Ҳар дарвоза маҳз ҷуфти дуюмро мебинад. Хондани якум ба ҷои
//    дуюм маънои «модул кушода аст, вале UI онро баста нишон медиҳад»-ро
//    дошт, бинобар ин ҳар ду ҷуфт ном ва эзоҳи ҷудо доранд.
// 2. `cancel_at_period_end` ва `status="cancelled"` ДУ чизи гуногунанд:
//    якум «дар охири давра бекор кун» (обуна ҲОЛО кор мекунад), дуюм
//    «бекор шуд». Омехтани онҳо ба ширкати фаъол «обунаи шумо бекор шуд»
//    мегуфт.

import type { ISODateTime, UUID } from "../index";
import type {
  FeatureMap,
  LimitMap,
  PlanCodeLike,
  SubscriptionStatus,
  UsageMap,
} from "./common";
import type { Plan } from "./plan";

// =============================================================================
// 1. Обунаи ҷорӣ
// =============================================================================

export interface Subscription {
  id: UUID;
  /** Плани пурра; `null` вақте ки план архив ва ҳазф шуда бошад (`SET_NULL`). */
  plan: Plan | null;
  plan_code: PlanCodeLike;
  /** Плани ПЕШИНА — сатри холӣ агар ҳеҷ гузариш набуда бошад. */
  previous_plan_code: string;
  status: SubscriptionStatus;
  starts_at: ISODateTime;
  ends_at: ISODateTime | null;
  trial_ends_at: ISODateTime | null;
  /** Давраи ҶОРИИ ҳисоб — аз `starts_at`/`ends_at`-и умри обуна ҶУДОСТ. */
  current_period_start: ISODateTime | null;
  current_period_end: ISODateTime | null;
  /** «Дар охири давра бекор кун» — обуна ҳоло КОР МЕКУНАД (ниг. сарлавҳа). */
  cancel_at_period_end: boolean;
  cancelled_at: ISODateTime | null;
  /** То кай `grace_period` давом мекунад; `null` = давраи имтиёзӣ нест. */
  grace_until: ISODateTime | null;
  changed_at: ISODateTime | null;
  /** Override-и сатҳи ШИРКАТ (ниг. сарлавҳа) — на ҳолати ниҳоӣ. */
  entitlements: FeatureMap;
  limits: LimitMap;
  /** Merge-и НИҲОӢ — маҳз он чи дарвозаҳои backend мебинанд. */
  effective_entitlements: FeatureMap;
  effective_limits: LimitMap;
  usage: UsageMap;
  /**
   * Хулосаи ЯГОНАИ «оё обуна ҳозир дастрасӣ медиҳад».
   *
   * Frontend инро аз `status` ҳисоб НАМЕКУНАД: сервер инчунин `grace_until` ва
   * `ends_at`-ро бо вақти ХУДАШ месанҷад, ва соати нодурусти браузер
   * метавонист обунаи фаъолро «гузашта» нишон диҳад.
   */
  is_active: boolean;
  is_trial: boolean;
  /** Рӯзҳои боқимондаи trial; `null` = trial нест. */
  trial_days_left: number | null;
  created_at: ISODateTime;

  // --- Phase 11.10 -----------------------------------------------------------
  /**
   * Версияи сатр — `POST /subscriptions/change-plan/` онро ҲАТМӢ талаб
   * мекунад (`expected_version`, §32). Бе он ду дархости ҳамзамон ҳарду
   * мегузаштанд ва ширкат ду бор ҳисоб мегирифт.
   */
  row_version: number;
  /**
   * Кай ширкат ба ҳолати «аз ҳадди план болотар» афтод (пасткунии МАҶБУРӢ бо
   * `?force=true`); `null` = наафтодааст.
   *
   * Маълумот ҳеҷ гоҳ нест намешавад — маҳз барои ҳамин ин ду майдон вуҷуд
   * доранд: UI баннери ошкор мекашад ва корбар медонад, ки чиро бояд кам
   * кунад.
   */
  over_limit_since: ISODateTime | null;
  over_limit_resources: string[];
}

// =============================================================================
// 2. Снапшоти дарвозаҳо
// =============================================================================

/**
 * `GET /api/v1/subscriptions/entitlements/` — `EntitlementSnapshotSerializer`.
 *
 * Сохт ҳамеша ПУРРА аст: ҳар коди реестр ҳозир аст, ҳатто агар план онро
 * надошта бошад. Ҷавоби «камбудӣ»-дор frontend-ро маҷбур мекард набудани
 * калидро худаш тафсир кунад — ва ҳар тафсир хатари «ҳамчун иҷозатдодашуда
 * хондан»-ро дошт.
 *
 * Барои ширкати БЕ обуна `plan_code` ва `status` САТРИ ХОЛӢ мебошанд, на
 * `null` (`entitlement_snapshot`) — аз ин рӯ типи онҳо `string` аст.
 */
export interface EntitlementSnapshot {
  plan_code: string;
  status: string;
  is_active: boolean;
  features: FeatureMap;
  limits: LimitMap;
  usage: UsageMap;
}

// =============================================================================
// 3. Журнали давраи ҳаёт
// =============================================================================

/**
 * Як сатри `SubscriptionEventSerializer`.
 *
 * Ҳанӯз ЯГОН endpoint онро намедиҳад (`SubscriptionEventSerializer` дар
 * backend эълон шудааст, вале ба ҳеҷ view васл нашудааст). Тип ин ҷо
 * нигоҳ дошта мешавад, то мавҷи пардохт онро аз нав ихтироъ накунад — ниг.
 * рӯйхати `PENDING_SAAS_ENDPOINTS`-и `api-client/src/saas/billing.ts`.
 */
export interface SubscriptionEvent {
  id: UUID;
  event_type: string;
  from_status: string;
  to_status: string;
  from_plan_code: string;
  to_plan_code: string;
  reason: string;
  metadata: Record<string, unknown>;
  created_at: ISODateTime;
}
