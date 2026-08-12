// API-и ПЛАТФОРМАИ SaaS (Phase 11) — план, бақайдгирӣ, онбординг, обуна,
// истифода.
//
// Роҳҳо аз ЧОР решаи ҷудо мераванд (ниг. `./http`), зеро `urls_v1.py` барои
// Phase 11 ҳеҷ префикси ягона надорад. Тести
// `__tests__/contract.test.ts` ҳар решаро бо файли `urls*.py`-и мувофиқ
// муқоиса мекунад.
//
// Гурӯҳбандӣ ҳамон тавре, ки backend сарҳадҳоро тақсим кардааст:
//   plans        — сарҳади ОММАВӢ (бе auth): каталог + реестри имконият/ҳудуд;
//   signup       — сарҳади ОММАВӢ: бақайдгирӣ ва тасдиқи email;
//   onboarding   — сарҳади ДОХИЛӢ: ҳашт қадами оғози кор;
//   subscription — сарҳади ДОХИЛӢ: обунаи ҷорӣ ва снапшоти дарвозаҳо;
//   usage        — намуди ТАРКИБӢ аз ду ҷавоби боло (endpoint-и ҷудо нест).

import { createSaasBillingApi } from "./billing";
import { createSaasCompanyApi, createSaasMembersApi } from "./company";
import { type SaasHttp } from "./http";
import { createSaasOnboardingApi } from "./onboarding";
import { createSaasPlansApi } from "./plans";
import { createSaasSignupApi } from "./signup";
import { createSaasSubscriptionApi } from "./subscription";
import { createSaasUsageApi } from "./usage";

export function createSaasApi(http: SaasHttp) {
  return {
    /** `GET /plans/` ва `/plans/features/` — БЕ auth. */
    plans: createSaasPlansApi(http),

    /** `POST /signup/…` — БЕ auth; `signup` `Idempotency-Key`-и ҲАТМӢ мегирад. */
    signup: createSaasSignupApi(http),

    /** `/onboarding/…` — ҳолат, тасдиқ, гузаштан, анҷом. */
    onboarding: createSaasOnboardingApi(http),

    /** `/subscriptions/current/` ва `/subscriptions/entitlements/`. */
    subscription: createSaasSubscriptionApi(http),

    /**
     * `GET /usage/` — метрикаҳои ЛАҲЗАВӢ бо ҳудуд ва фоизи СЕРВЕР (11.10);
     * `GET /usage/history/` — қатори ТАЪРИХӢ аз `UsageSnapshot` (11.32).
     */
    usage: createSaasUsageApi(http),

    /** `/billing/…` — ҷамъбаст, профил, ҳисобнома, пардохт, provider-ҳо. */
    billing: createSaasBillingApi(http),

    /** `/companies/current/` — профили ширкат (захираи кӯҳна, ниг. `./company.ts`). */
    company: createSaasCompanyApi(http),

    /** `/memberships/…`, `/invitations/`, `/roles/` — идораи аъзоён. */
    members: createSaasMembersApi(http),
  };
}

export type SaasApi = ReturnType<typeof createSaasApi>;

export type { SaasHttp } from "./http";
export {
  IDEMPOTENCY_HEADER,
  SAAS_COMPANY_ROOT,
  SAAS_INVITATIONS_ROOT,
  SAAS_MEMBERSHIPS_ROOT,
  SAAS_BILLING_ROOT,
  SAAS_ONBOARDING_ROOT,
  SAAS_PLANS_ROOT,
  SAAS_ROLES_ROOT,
  SAAS_ROOT,
  SAAS_SIGNUP_ROOT,
  SAAS_SUBSCRIPTIONS_ROOT,
  SAAS_USAGE_HISTORY_ROOT,
  SAAS_USAGE_ROOT,
} from "./http";
export {
  createSaasCompanyApi,
  createSaasMembersApi,
  type SaasCompanyApi,
  type SaasMembersApi,
} from "./company";
export { createSaasPlansApi, type SaasPlansApi } from "./plans";
export { createSaasSignupApi, type SaasSignupApi } from "./signup";
export { createSaasOnboardingApi, type SaasOnboardingApi } from "./onboarding";
export {
  createSaasSubscriptionApi,
  type SaasSubscriptionApi,
} from "./subscription";
export { createSaasUsageApi, type SaasUsageApi } from "./usage";
export {
  createSaasBillingApi,
  PENDING_SAAS_ENDPOINTS,
  type SaasBillingApi,
} from "./billing";
