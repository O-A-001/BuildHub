// Каталоги планҳо ва реестри имконият/ҳудуд (Phase 11 W0).
//
// Ҳарду сарҳад ОММАВӢ мебошанд (`authentication_classes = []` +
// `AllowAny`): саҳифаи `/signup` онҳоро пеш аз ҳар логин мехонад. Бинобар ин
// ҳеҷ майдони ин файл ба `request.company` вобаста нест.
//
// Майдонҳо АЙНАН `PlanSerializer.Meta.fields`-и
// `backend/apps/subscriptions/serializers.py` мебошанд — тести қарордод
// рӯйхатро сатр ба сатр муқоиса мекунад. Майдонҳои ДОХИЛӢ (`is_active`,
// `archived_at`, `is_public`) дар ҷавоби оммавӣ НЕСТАНД ва ин ҷо низ набояд
// пайдо шаванд: онҳо ҳолати амалиётии платформаро ошкор мекарданд.

import type { DecimalString, UUID } from "../index";
import type { BillingPeriod, FeatureMap, LimitMap, LimitUnit, PlanCodeLike } from "./common";

// =============================================================================
// 1. План
// =============================================================================

/**
 * Як плани каталог — `GET /api/v1/plans/`.
 *
 * `entitlements`/`limits` луғати ХОМ-и план мебошанд (бе override-и обуна):
 * саҳифаи нархнома маҳз ҳаминро нишон медиҳад, вале ҳолати ВОҚЕИИ ширкат аз
 * `Subscription.effective_entitlements` меояд — ду манбаъ ҳеҷ гоҳ омехта
 * намешаванд.
 */
export interface Plan {
  id: UUID;
  code: PlanCodeLike;
  /** Номи АСЛИИ сервер (тарҷумаи маҳаллӣ `saas.plan.<code>`-ро аввал месанҷад). */
  name: string;
  description: string;
  billing_period: BillingPeriod;
  /** Пул — сатр. Ҳеҷ `parseFloat` (ниг. `./common`). */
  monthly_price: DecimalString;
  annual_price: DecimalString;
  currency: string;
  trial_days: number;
  sort_order: number;
  entitlements: FeatureMap;
  limits: LimitMap;
}

/**
 * Каталоги оммавӣ — `GET /api/v1/plans/`.
 *
 * ҶАВОБ САҲИФАБАНДӢ НАМЕШАВАД: `PlanCatalogView.get` рӯйхати оддии
 * `PlanSerializer(plans, many=True).data`-ро бармегардонад. Аз ин рӯ
 * api-client ин ҷо `get`-и оддиро истифода мебарад, на `getList` — вагарна
 * `data.results` ҳамеша `undefined` мешуд ва каталог холӣ менамуд.
 */
export type PlanCatalog = Plan[];

// =============================================================================
// 2. Реестри имконият ва ҳудуд
// =============================================================================

/**
 * Таърифи як имконият — `FeatureDefinitionSerializer`.
 *
 * `name_key`/`description_key` калиди ТАРҶУМАанд, на матн: backend ҳеҷ гоҳ
 * забони корбарро тахмин намезанад. Шакли онҳо
 * `saas.features.<code>.name|.description` аст ва
 * `features/saas/shared/constants.ts` ҳамон қоидаро дорад.
 */
export interface PlanFeatureDefinition {
  code: string;
  name_key: string;
  /** Ба кадом app-и Django ин имконият мебандад (ҳуҷҷат + харитаи васл). */
  module: string;
  description_key: string;
}

/**
 * Таърифи як ҳудуд — `LimitDefinitionSerializer`.
 *
 * `counter_backed` ошкоро эълон мешавад: ҳақиқати чунин метрика дар
 * `CompanyUsage` аст, на дар ҷадвали домен (`api_requests_month`). UI онро
 * барои эзоҳи «маълумот бо ҳодиса ҷамъ мешавад» истифода бурда метавонад.
 */
export interface PlanLimitDefinition {
  code: string;
  name_key: string;
  unit: LimitUnit;
  counter_backed: boolean;
}

/**
 * `GET /api/v1/plans/features/` — ДУ реестр дар як ҷавоб.
 *
 * `FeatureCatalogView.get` ҷавоби `{"features": [...], "limits": [...]}`
 * месозад (объект, на рӯйхат) — ҷадвали муқоиса ҳарду рӯйхатро якбора лозим
 * дорад ва дархости дуюм танҳо ҳолати ним-боршуда медод.
 */
export interface PlanFeatureCatalog {
  features: PlanFeatureDefinition[];
  limits: PlanLimitDefinition[];
}
