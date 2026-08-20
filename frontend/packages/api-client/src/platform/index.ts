// API-и КОНСОЛИ ПЛАТФОРМА (Phase 11) — `/api/v1/platform/**`.
//
// Роҳҳои `apps/platform_admin/urls.py` дар шаш модул гурӯҳбандӣ шудаанд, маҳз
// ҳамон тавре, ки backend дарвозаҳоро тақсим кардааст:
//
//   auth            — САРҲАДИ СЕССИЯ (`IsPlatformStaff`, бе коди мушаххас);
//   dashboard       — `platform.access`         (дарвозаи умумии консол);
//   companies       — `platform.company_view` + `platform.company_suspend`;
//   members         — `platform.company_manage` (танҳо `super_admin`);
//   audit           — `platform.audit_view`;
//   supportSessions — `platform.impersonate`.
//
// `auth` аз ҳамаи дигарон ҶУДО меистад: он ягона гурӯҳест, ки cookie-и
// сессияро мегузорад ва мебардорад (`bh_platform_refresh`), ва маҳз он
// консолро аз сессияи КОРМАНДИИ dashboard ҷудо мекунад (11.W4-A).
//
// Тести `__tests__/contract.test.ts` ҳар решаро бо худи `urls.py` муқоиса
// мекунад ва ҳар коди иҷозатро бо `constants.py`.

import { createPlatformAnalyticsApi } from "./analytics";
import { createPlatformAuditApi } from "./audit";
import { createPlatformAuthApi } from "./auth";
import { createPlatformBillingApi } from "./billing";
import { createPlatformCompaniesApi } from "./companies";
import { createPlatformDashboardApi } from "./dashboard";
import { type PlatformHttp } from "./http";
import { createPlatformMembersApi } from "./members";
import { createPlatformOperationsApi } from "./operations";
import { createPlatformPlansApi } from "./plans";
import { createPlatformSupportSessionsApi } from "./supportSessions";

export function createPlatformApi(http: PlatformHttp) {
  return {
    /**
     * `/platform/auth/…` ва `/platform/me/` — сессияи ХУДИ консол (11.W4-A).
     *
     * Аввал меистад қасдан: ҳар чизи дигари ин объект бе он ба 401 меафтад.
     */
    auth: createPlatformAuthApi(http),

    /** `GET /platform/dashboard/` — §16; дарвозаи умумии консол. */
    dashboard: createPlatformDashboardApi(http),

    /** `/platform/companies/…` — рӯйхат, тафсилот, suspend/reactivate. */
    companies: createPlatformCompaniesApi(http),

    /**
     * `/platform/plans/…` — каталоги планҳо (11.18).
     *
     * ЯГОНА гурӯҳи ин домен бо навиштани ПУРРА (`POST`, `PATCH`, `archive`,
     * `reorder`). `DELETE` дар backend вуҷуд надорад ва мизоҷ низ надорад.
     */
    plans: createPlatformPlansApi(http),

    /**
     * `/platform/{subscriptions,invoices,payments,billing/summary}/` — §21
     * ва мутатсияҳои 17.2.
     *
     * Эзоҳи кӯҳнаи «ҳама чор ТАНҲО ХОНИШ» бартараф шуд: `change-plan`,
     * `cancel`, `reactivate`, `issue`, `void` ва сохтани ҳисобнома/пардохт
     * акнун дар сарҳади платформа ҲАСТАНД. `billing/summary/` танҳо хониш
     * мемонад ва `mark-paid` умуман вуҷуд надорад — ниг. `billing.ts`.
     */
    billing: createPlatformBillingApi(http),

    /**
     * `/platform/operations/…` — саломатии АМАЛИЁТӢ (17.6).
     *
     * ХОНИШ бо `platform.operations_view` — ҳар СЕ нақш. Ягона НАВИШТ
     * (`resolve/`) бо `platform.operations_manage` муҳофизат мешавад ва
     * танҳо `super_admin` ва `support` онро доранд: дидани мушкил ҳақи
     * ҳама аст, эълони «ҳал шуд» не.
     */
    operations: createPlatformOperationsApi(http),

    /**
     * `GET /platform/analytics/` — тамоюли рушд (`platform.usage_view`).
     *
     * ЯТИМИ пӯшидашуда: сарҳад аз Phase 11.32 вуҷуд дошт ва то Phase 17 ҳеҷ
     * мизоҷ надошт.
     */
    analytics: createPlatformAnalyticsApi(http),

    /** `/platform/members/…` — идораи `PlatformMembership`. */
    members: createPlatformMembersApi(http),

    /** `GET /platform/audit/` — рӯйдодҳои сатҳи платформа. */
    audit: createPlatformAuditApi(http),

    /** `/platform/support-sessions/…` — §19. */
    supportSessions: createPlatformSupportSessionsApi(http),
  };
}

export type PlatformApi = ReturnType<typeof createPlatformApi>;

export type { PlatformHttp } from "./http";
export {
  PLATFORM_ACTIONS,
  PLATFORM_ANALYTICS_ROOT,
  PLATFORM_AUDIT_ROOT,
  PLATFORM_AUTH_ROOT,
  PLATFORM_BILLING_SUMMARY_ROOT,
  PLATFORM_COMPANIES_ROOT,
  PLATFORM_DASHBOARD_ROOT,
  PLATFORM_INVOICES_ROOT,
  PLATFORM_ME_ROOT,
  PLATFORM_MEMBERS_ROOT,
  PLATFORM_OPERATIONS_ROOT,
  PLATFORM_PAYMENTS_ROOT,
  PLATFORM_PLANS_ROOT,
  PLATFORM_ROOT,
  PLATFORM_SUBSCRIPTIONS_ROOT,
  PLATFORM_SUPPORT_SESSIONS_ROOT,
  type PlatformAction,
} from "./http";
export { createPlatformAuthApi, type PlatformAuthApi } from "./auth";
export { createPlatformDashboardApi, type PlatformDashboardApi } from "./dashboard";
export { createPlatformCompaniesApi, type PlatformCompaniesApi } from "./companies";
export { createPlatformPlansApi, type PlatformPlansApi } from "./plans";
export { createPlatformBillingApi, type PlatformBillingApi } from "./billing";
export { createPlatformMembersApi, type PlatformMembersApi } from "./members";
export { createPlatformAuditApi, type PlatformAuditApi } from "./audit";
export {
  createPlatformSupportSessionsApi,
  SupportSessionTtlRangeError,
  type PlatformSupportSessionsApi,
} from "./supportSessions";
export { createPlatformOperationsApi, type PlatformOperationsApi } from "./operations";
export { createPlatformAnalyticsApi, type PlatformAnalyticsApi } from "./analytics";
