// Мизи кории КОРМАНД — кафолат (Phase 9.8).
//
// Ду router-и ҶУДОГОНА, зеро ду чизи ҷудогонаанд:
//   * `/customers/warranty-periods/`  — ваъдаи ширкат («сохтор — 5 сол»);
//   * `/customers/warranty-requests/` — муроҷиати мушаххаси харидор.
//
// *** ЧАРО `allow_expired` ТАНҲО ИН ҶОСТ ***
// Қабули даъво баъди гузаштани мӯҳлат қарори ОШКОРИ ширкат аст. Дар сарҳади
// портал он умуман вуҷуд надорад: `views_portal_handover` онро сахт `False`
// мегузорад, вагарна харидор метавонист кафолати тамомшударо худаш дароз
// кунад.
//
// *** ГУЗАРИШ ДАР BACKEND МЕМОНАД ***
// `TRANSITIONS`, `REASON_REQUIRED_STATUSES` (`rejected`) ва
// `SCHEDULE_REQUIRED_STATUSES` (`scheduled`) дар `services_warranty`-анд ва
// ин ҷо ТАКРОР намешаванд.

import type {
  Paginated,
  StaffWarrantyPeriod,
  StaffWarrantyPeriodCreateBody,
  StaffWarrantyPeriodFilters,
  StaffWarrantyPeriodUpdateBody,
  StaffWarrantyRequest,
  StaffWarrantyRequestCreateBody,
  StaffWarrantyRequestFilters,
  StaffWarrantyStatusHistory,
  StaffWarrantyTransitionBody,
  UUID,
} from "@buildhub/types";
import { STAFF_ROOT, type CustomerPortalHttp } from "./http";

const PERIODS = `${STAFF_ROOT}warranty-periods/`;
const REQUESTS = `${STAFF_ROOT}warranty-requests/`;

function periodPath(periodId: UUID): string {
  return `${PERIODS}${periodId}/`;
}

function requestPath(requestId: UUID): string {
  return `${REQUESTS}${requestId}/`;
}

/** `/customers/warranty-periods/` — CRUD-и давраҳои кафолат. */
export function createStaffWarrantyPeriodsApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffWarrantyPeriodFilters): Promise<Paginated<StaffWarrantyPeriod>> {
      return http.getList<StaffWarrantyPeriod>(PERIODS, { ...params });
    },

    get(periodId: UUID): Promise<StaffWarrantyPeriod> {
      return http.get<StaffWarrantyPeriod>(periodPath(periodId));
    },

    create(body: StaffWarrantyPeriodCreateBody): Promise<StaffWarrantyPeriod> {
      return http.post<StaffWarrantyPeriod>(PERIODS, body);
    },

    update(
      periodId: UUID,
      body: StaffWarrantyPeriodUpdateBody,
      expectedVersion: number
    ): Promise<StaffWarrantyPeriod> {
      return http.patch<StaffWarrantyPeriod>(
        periodPath(periodId),
        http.withVersion(body, expectedVersion)
      );
    },

    remove(periodId: UUID, expectedVersion: number): Promise<void> {
      return http.del(periodPath(periodId), { expected_version: expectedVersion });
    },
  };
}

/** `/customers/warranty-requests/` — даъвоҳо, гузариш ва таърих. */
export function createStaffWarrantyRequestsApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffWarrantyRequestFilters): Promise<Paginated<StaffWarrantyRequest>> {
      return http.getList<StaffWarrantyRequest>(REQUESTS, { ...params });
    },

    get(requestId: UUID): Promise<StaffWarrantyRequest> {
      return http.get<StaffWarrantyRequest>(requestPath(requestId));
    },

    create(body: StaffWarrantyRequestCreateBody): Promise<StaffWarrantyRequest> {
      return http.post<StaffWarrantyRequest>(REQUESTS, body);
    },

    remove(requestId: UUID, expectedVersion: number): Promise<void> {
      return http.del(requestPath(requestId), { expected_version: expectedVersion });
    },

    /** `POST …/transition/` — ягона роҳи иваз кардани ҳолати даъво. */
    transition(
      requestId: UUID,
      body: StaffWarrantyTransitionBody,
      expectedVersion: number
    ): Promise<StaffWarrantyRequest> {
      return http.post<StaffWarrantyRequest>(
        `${requestPath(requestId)}transition/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** `GET …/history/` — сатрҳои APPEND-ONLY, аз кӯҳна ба нав. */
    history(requestId: UUID): Promise<StaffWarrantyStatusHistory[]> {
      return http.get<StaffWarrantyStatusHistory[]>(`${requestPath(requestId)}history/`);
    },
  };
}

export type StaffWarrantyPeriodsApi = ReturnType<typeof createStaffWarrantyPeriodsApi>;
export type StaffWarrantyRequestsApi = ReturnType<typeof createStaffWarrantyRequestsApi>;
