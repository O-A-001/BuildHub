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
// *** ЧИ ТАҒЙИР ЁФТ ДАР Phase 17 ***
// `storage_bytes` акнун ДАР сатри рӯйхат ҳаст (`company_rows`) — эзоҳи
// кӯҳнаи «он умуман нест ва сутун "—" мемонад» бартараф шуд. Вале он
// `PlatformUsageMetricCell` НАШУД ва ин қасдан: муқоисаи ҷамъи КЭШШУДА бо
// `limits.storage_bytes` рақами «истифода/ҳад»-и қариб дурустро месохт, дар
// ҳоле ки санҷиши ҳақиқии ҳад аз resolver мегузарад. Рақами оддӣ ҳақиқат
// мегӯяд; ҷуфти «истифода/ҳад» ваъдаи нодуруст медод.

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
  /**
   * Ҷамъи файлҳои ширкат (байт) — рақами ОДДӢ, БЕ ҳудуд.
   *
   * `PlatformUsageMetricCell` НЕСТ: ниг. сарлавҳаи файл. Сифр маънои «ҳеҷ
   * файл нест» ё «ширкат аз филтри ҷамъбаст берун монд»-ро дорад, на
   * «номаълум» — ва маҳз аз ин рӯ он `number` аст, на `number | undefined`.
   */
  storage_bytes: number;
}
