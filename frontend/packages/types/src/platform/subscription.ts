// Обунаҳо дар консоли платформа — `GET /api/v1/platform/subscriptions/`
// (`PlatformSubscriptionRowSerializer`).
//
// *** ЭНДПОИНТ ТАНҲО ХОНИШ АСТ ВА ТИП ҲАМИНРО МЕГӮЯД ***
// Дар `apps/platform_admin/urls.py` барои обуна ҳеҷ `change-plan/`,
// `cancel/` ё `reactivate/` вуҷуд НАДОРАД: онҳо танҳо дар сарҳади TENANT-Ӣ
// (`/api/v1/subscriptions/**`) ҳастанд ва он ҷо `request.company` дарвоза
// мекунад. Аз ин рӯ дар ин файл ҳеҷ типи «бадани мутатсия» нест — ва ин
// набудани қасдан аст, на фаромӯшӣ: типи мавҷуда ба саҳифа ваъдаи тугмае
// медод, ки ҳатман 405 мегирифт.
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
