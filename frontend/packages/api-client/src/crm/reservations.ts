// API-и reservations-и CRM. Ин файлро танҳо agent-и reservations пур мекунад.
// Конвенсияи ҳатмӣ дар `./http` ҳуҷҷатнок шудааст.
import type { CrmHttp } from "./http";

export function createReservationsApi(http: CrmHttp) {
  void http;
  return {};
}

export type ReservationsApi = ReturnType<typeof createReservationsApi>;
