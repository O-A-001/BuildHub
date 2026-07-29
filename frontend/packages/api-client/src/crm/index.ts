// Композитсияи API-и CRM.
//
// Ин ягона ҷоест, ки ҳамаи домен-ҳо ба ҳам меоянд. `ApiClient` танҳо як
// adapter-и `CrmHttp` месозад ва ҳамин функсияро даъват мекунад — бинобар ин
// ҳеҷ домен ба класси калон даст намерасонад.
//
// ЭЗОҲ: `meta` калиди алоҳида НЕСТ — `/crm/meta/enums/` ва `/crm/meta/statuses/`
// дар `dictionaries.meta` ҳастанд, зеро онҳо ҳамон вазифаро иҷро мекунанд:
// қиматҳои интихобшавандаро медиҳанд, то frontend ягон enum-ро hardcode накунад.

import { createActivitiesApi } from "./activities";
import { createAnalyticsApi } from "./analytics";
import { createAttachmentsApi } from "./attachments";
import { createContactsApi } from "./contacts";
import { createDictionariesApi } from "./dictionaries";
import { createExportsApi } from "./exports";
import { createImportsApi } from "./imports";
import { createLeadsApi } from "./leads";
import { createMatchingApi } from "./matching";
import { createOpportunitiesApi } from "./opportunities";
import { createReservationsApi } from "./reservations";
import { createShowingsApi } from "./showings";
import { createUnitInterestsApi } from "./unit-interests";
import type { CrmHttp } from "./http";

export function createCrmApi(http: CrmHttp) {
  return {
    contacts: createContactsApi(http),
    leads: createLeadsApi(http),
    opportunities: createOpportunitiesApi(http),
    matching: createMatchingApi(http),
    unitInterests: createUnitInterestsApi(http),
    activities: createActivitiesApi(http),
    showings: createShowingsApi(http),
    reservations: createReservationsApi(http),
    analytics: createAnalyticsApi(http),
    attachments: createAttachmentsApi(http),
    imports: createImportsApi(http),
    exports: createExportsApi(http),
    dictionaries: createDictionariesApi(http),
  };
}

export type CrmApi = ReturnType<typeof createCrmApi>;

export type { CrmHttp } from "./http";
export { versioned } from "./http";

export * from "./activities";
export * from "./analytics";
export * from "./attachments";
export * from "./contacts";
export * from "./dictionaries";
export * from "./exports";
export * from "./imports";
export * from "./leads";
export * from "./matching";
export * from "./opportunities";
export * from "./reservations";
export * from "./showings";
export * from "./unit-interests";
