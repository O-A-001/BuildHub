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

import { createPlatformAuditApi } from "./audit";
import { createPlatformAuthApi } from "./auth";
import { createPlatformCompaniesApi } from "./companies";
import { createPlatformDashboardApi } from "./dashboard";
import { type PlatformHttp } from "./http";
import { createPlatformMembersApi } from "./members";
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
  PLATFORM_AUDIT_ROOT,
  PLATFORM_AUTH_ROOT,
  PLATFORM_COMPANIES_ROOT,
  PLATFORM_DASHBOARD_ROOT,
  PLATFORM_ME_ROOT,
  PLATFORM_MEMBERS_ROOT,
  PLATFORM_ROOT,
  PLATFORM_SUPPORT_SESSIONS_ROOT,
  type PlatformAction,
} from "./http";
export { createPlatformAuthApi, type PlatformAuthApi } from "./auth";
export { createPlatformDashboardApi, type PlatformDashboardApi } from "./dashboard";
export { createPlatformCompaniesApi, type PlatformCompaniesApi } from "./companies";
export { createPlatformMembersApi, type PlatformMembersApi } from "./members";
export { createPlatformAuditApi, type PlatformAuditApi } from "./audit";
export {
  createPlatformSupportSessionsApi,
  SupportSessionTtlRangeError,
  type PlatformSupportSessionsApi,
} from "./supportSessions";
