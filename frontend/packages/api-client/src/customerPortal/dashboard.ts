// Сарлавҳаи кабинети муштарӣ (Phase 9.9) — `GET /portal/dashboard/`.
//
// *** ЯК ДАРХОСТ БАРОИ ҲАФТ БЛОК ***
// То ин мавҷ саҳифаи «Асосӣ» ҳафт дархости алоҳида мекард (тавозун,
// шартномаҳо, ҳуҷҷатҳо, пешрафт ва СЕ дархост барои шумурдани муроҷиатҳои
// кушода). Ҳоло backend ҳамаашро дар як ҷавоб медиҳад. Ин на танҳо тезтар
// аст: ҳар дархост дарвозаи ҷудогонаи амниятӣ дошт.
//
// *** ЧАРО `get`, НА `getList` ***
// Роҳ префикси router аст ва `list`-и viewset objecti ЯГОНА бармегардонад,
// на саҳифаи `{count, results}` — ҳамон қарори `GET /portal/balance/`.
// `getList` ин ҷо `results`-и набударо мехонд ва саҳифа холӣ мемонд.

import type { CustomerDashboard } from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const DASHBOARD = `${PORTAL_ROOT}dashboard/`;

/** `GET /portal/dashboard/` — ҳамаи блокҳои саҳифаи аввал (§74). */
export function createPortalDashboardApi(http: CustomerPortalHttp) {
  return {
    get(): Promise<CustomerDashboard> {
      return http.get<CustomerDashboard>(DASHBOARD);
    },
  };
}

export type PortalDashboardApi = ReturnType<typeof createPortalDashboardApi>;
