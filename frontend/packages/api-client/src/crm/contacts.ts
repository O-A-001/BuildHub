// API-и contacts-и CRM. Ин файлро танҳо agent-и contacts пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createContactsApi(http: CrmHttp) {
  void http;
  return {};
}

export type ContactsApi = ReturnType<typeof createContactsApi>;
