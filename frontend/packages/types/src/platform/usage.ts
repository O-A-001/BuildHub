// Истифодаи ширкатҳо дар консоли платформа — типи ҲОСИЛШУДА.
//
// *** ⚠ ДАР BACKEND ЭНДПОИНТИ `GET /platform/usage/` ВУҶУД НАДОРАД ⚠ ***
//
// `apps/platform_admin/urls.py` ҳеҷ роҳи `usage/` эълон намекунад. Маълумоти
// ВОҚЕАН дастрас се манбаъ дорад:
//
//   1. `GET /platform/companies/`      — `user_count`, `project_count`,
//                                        `plan_code`, `subscription_status`;
//   2. `GET /platform/plans/`          — `limits` барои ҳар план (шаш калид);
//   3. `GET /platform/companies/{id}/` — бахши `usage` бо ЧОР метрика
//                                        (ҳамроҳи `units` ва `storage_bytes`),
//                                        вале ТАНҲО дар тафсилот.
//
// Аз ин рӯ саҳифаи `/platform/usage` аз рӯйхати ширкатҳо сохта мешавад ва
// ҳудуд бо ПАЙВАСТИ `plan_code → plan.limits` гирифта мешавад. Ин ҶУСТУҶӮ
// аст, на ҳисоби клиентӣ: ҳеҷ рақам дар мизоҷ ҳисоб намешавад, танҳо ду
// ҷавоби сервер бо калид ба ҳам мепайванданд.
//
// `storage_bytes` дар рӯйхати ширкатҳо УМУМАН нест ва аз рӯи план ҳисоб
// кардан мумкин нест — сутуни он дар ҷадвал «—» мемонад ва истиноди
// «Тафсилот» ба `/platform/companies/{id}` мебарад, ки он ҷо бахши `usage`
// рақами ҳақиқиро дорад. Ин қарзи ОШКОР аст: пас аз пайдо шудани
// `GET /platform/usage/` сатр бе тағйири UI пур мешавад.

import type { UUID } from "../index";
import type { PlatformSubscriptionStatus } from "./common";

/**
 * Як метрикаи ҳисобшаванда дар сатри истифода.
 *
 * *** ЧАРО `limit` СЕ ҲОЛАТ ДОРАД ***
 * * `number` — ҳадди муқарраршуда;
 * * `null`   — БЕМАҲДУДИЯТ (`services_entitlements.get_limit` ҳамин тавр
 *   мехонад; `0` маънои комилан дигар — «тамоман манъ» — дорад);
 * * `undefined` — план НОМАЪЛУМ аст (ширкат бе обуна, ё коди план дар
 *   каталог нест). Ин аз «бемаҳдудият» ҶУДОСТ ва UI онро ҳамчун «маълумот
 *   нест» нишон медиҳад, вагарна ширкати бе обуна ҳамчун муштарии
 *   бемаҳдудият дида мешуд.
 */
export interface PlatformUsageMetricCell {
  used: number;
  limit: number | null | undefined;
}

/**
 * Сатри саҳифаи `/platform/usage` — ҲОСИЛШУДА аз ду ҷавоби сервер.
 *
 * Ин тип ҳеҷ serializer-и Python надорад ва тести қарордод онро НАМЕсанҷад:
 * он қасдан ҳамчун «намуди ҳосилшуда» эълон мешавад. Ҳар майдони он аз
 * майдони ВОҚЕИИ `PlatformCompanyRow` ё `PlatformPlan.limits` мустақим
 * гирифта мешавад.
 */
export interface PlatformUsageRow {
  company_id: UUID;
  company_name: string;
  company_slug: string;
  /** `""` — обуна нест (ҳамон қоидаи `PlatformCompanyRow`). */
  plan_code: string;
  /** `""` — обуна нест. */
  subscription_status: PlatformSubscriptionStatus | "";
  users: PlatformUsageMetricCell;
  projects: PlatformUsageMetricCell;
}
