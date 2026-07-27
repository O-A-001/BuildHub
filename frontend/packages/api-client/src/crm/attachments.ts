// API-и attachments-и CRM. Ин файлро танҳо agent-и attachments пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createAttachmentsApi(http: CrmHttp) {
  void http;
  return {};
}

export type AttachmentsApi = ReturnType<typeof createAttachmentsApi>;
