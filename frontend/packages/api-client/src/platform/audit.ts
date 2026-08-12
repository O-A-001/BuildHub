// Рӯйдодҳои сатҳи ПЛАТФОРМА — `GET /api/v1/platform/audit/`.

import type { Paginated, PlatformAuditEvent, PlatformAuditFilters } from "@buildhub/types";
import { PLATFORM_AUDIT_ROOT, type PlatformHttp } from "./http";

export function createPlatformAuditApi(http: PlatformHttp) {
  return {
    /**
     * Рӯйхати рӯйдодҳо (`-occurred_at`).
     *
     * Танҳо СЕ филтр вуҷуд дорад — `action`, `severity`, `company`. Ҳар
     * калиди дигар (масалан `occurred_from`) аз ҷониби `PlatformAuditView`
     * хомӯшона нодида гирифта мешавад ва корбар фикр мекард, ки филтр кор
     * кард; аз ин рӯ мизоҷ ҳам маҳз ҳамин серо мефиристад.
     */
    list(filters: PlatformAuditFilters = {}): Promise<Paginated<PlatformAuditEvent>> {
      return http.getList<PlatformAuditEvent>(PLATFORM_AUDIT_ROOT, {
        action: filters.action,
        severity: filters.severity,
        company: filters.company,
        page: filters.page,
        page_size: filters.page_size,
      });
    },
  };
}

export type PlatformAuditApi = ReturnType<typeof createPlatformAuditApi>;
