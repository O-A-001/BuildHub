// Рӯйдодҳои сатҳи ПЛАТФОРМА — `GET /api/v1/platform/audit/`.

import type {
  AuditActionOption,
  Paginated,
  PlatformAuditEvent,
  PlatformAuditFilters,
} from "@buildhub/types";
import { PLATFORM_AUDIT_ACTIONS, PLATFORM_AUDIT_ROOT, type PlatformHttp } from "./http";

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

    /**
     * Каталоги филтри «Амал» барои сатҳи ПЛАТФОРМА.
     *
     * Он аз `client.auditActions()` ҶУДОСТ ва ин қасдан аст: сарҳади tenant
     * танҳо рӯйдодҳои ЯК ширкатро мебинад, дар ҳоле ки консол сатрҳои
     * `company IS NULL` ва сессияи дастгириро аз ТАМОМИ ширкатҳо ҷамъ мекунад.
     * Оператори платформа ширкати ҷорӣ надорад ва аз он сарҳад 403 мегирифт.
     */
    actions(): Promise<AuditActionOption[]> {
      return http.get<AuditActionOption[]>(PLATFORM_AUDIT_ACTIONS);
    },
  };
}

export type PlatformAuditApi = ReturnType<typeof createPlatformAuditApi>;
