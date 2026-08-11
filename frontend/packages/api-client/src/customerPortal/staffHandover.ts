// Мизи кории КОРМАНД — супоридани квартира (Phase 9.8), `/customers/handovers/`.
//
// *** ЧАРО САРҲАДИ ҶУДОГОНА ***
// Ҳамон домен, вале дигар дарвоза: ин ҷо RBAC-и `customers.view` /
// `customers.manage_handover` кор мекунад, на `IsCustomerMembership`. Аз ин рӯ
// ҳар функсияи ин файл аз `STAFF_ROOT` сар мешавад ва портали муштарӣ онро
// ҳеҷ гоҳ даъват намекунад (`apps/customer-portal/.../isolation.test.ts`).
//
// *** ЧАРО `checklist`, `defects` ва `documents` ДУ ФУНКСИЯ доранд ***
// Дар backend онҳо як `@action`-и `["get", "post"]`-анд, вале ду КОРИ
// гуногунро иҷро мекунанд. Як функсияи «ҳам хондан, ҳам навиштан» имзои
// норавшан медод — ин ҷо ном мегӯяд, ки чӣ рух медиҳад.
//
// *** ГУЗАРИШ ҲЕҶ ГОҲ ДАР FRONTEND ҲИСОБ НАМЕШАВАД ***
// Матритсаи `TRANSITIONS`, дарвозаи омодагӣ (§63) ва `DEDICATED_TARGETS`
// (ҳолати `accepted` танҳо тавассути `accept/`) дар backend мемонанд. UI
// танҳо натиҷаро мехонад.

import type {
  Paginated,
  StaffHandoverAcceptBody,
  StaffHandoverAcceptance,
  StaffHandoverAppointment,
  StaffHandoverChecklistCreateBody,
  StaffHandoverChecklistItemUpdateBody,
  StaffHandoverChecklistResponse,
  StaffHandoverCreateBody,
  StaffHandoverDefect,
  StaffHandoverDefectCreateBody,
  StaffHandoverDocument,
  StaffHandoverDocumentCreateBody,
  StaffHandoverFilters,
  StaffHandoverReadiness,
  StaffHandoverScheduleBody,
  StaffHandoverTransitionBody,
  StaffHandoverUpdateBody,
  StaffPropertyHandover,
  UUID,
} from "@buildhub/types";
import { STAFF_ROOT, type CustomerPortalHttp } from "./http";

const HANDOVERS = `${STAFF_ROOT}handovers/`;

function handoverPath(handoverId: UUID): string {
  return `${HANDOVERS}${handoverId}/`;
}

/** `/customers/handovers/` — CRUD ва ҳамаи амалҳои раванди супоридан. */
export function createStaffHandoversApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffHandoverFilters): Promise<Paginated<StaffPropertyHandover>> {
      return http.getList<StaffPropertyHandover>(HANDOVERS, { ...params });
    },

    get(handoverId: UUID): Promise<StaffPropertyHandover> {
      return http.get<StaffPropertyHandover>(handoverPath(handoverId));
    },

    /** Раванди нав. Версия НЕСТ — сатр ҳанӯз вуҷуд надорад. */
    create(body: StaffHandoverCreateBody): Promise<StaffPropertyHandover> {
      return http.post<StaffPropertyHandover>(HANDOVERS, body);
    },

    /** `PATCH` — ТАНҲО `note`; ҳолат ва рақам аз сервис меоянд. */
    update(
      handoverId: UUID,
      body: StaffHandoverUpdateBody,
      expectedVersion: number
    ): Promise<StaffPropertyHandover> {
      return http.patch<StaffPropertyHandover>(
        handoverPath(handoverId),
        http.withVersion(body, expectedVersion)
      );
    },

    remove(handoverId: UUID, expectedVersion: number): Promise<void> {
      return http.del(handoverPath(handoverId), { expected_version: expectedVersion });
    },

    /**
     * `GET …/readiness/` — панҷ дарвоза бо кодҳо ва матни КОРМАНД.
     *
     * Ҳамин ҷо ЯГОНА ҷоест, ки худи blocker-ҳо бармегарданд: сарҳади муштарӣ
     * танҳо шумораи онҳоро мебинад.
     */
    readiness(handoverId: UUID): Promise<StaffHandoverReadiness> {
      return http.get<StaffHandoverReadiness>(`${handoverPath(handoverId)}readiness/`);
    },

    transition(
      handoverId: UUID,
      body: StaffHandoverTransitionBody,
      expectedVersion: number
    ): Promise<StaffPropertyHandover> {
      return http.post<StaffPropertyHandover>(
        `${handoverPath(handoverId)}transition/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** `POST …/schedule/` — вохӯрии нав; ҷавоб худи вохӯрӣ аст. */
    schedule(
      handoverId: UUID,
      body: StaffHandoverScheduleBody,
      expectedVersion: number
    ): Promise<StaffHandoverAppointment> {
      return http.post<StaffHandoverAppointment>(
        `${handoverPath(handoverId)}schedule/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** `POST …/accept/` — тарафи КОРМАНД (тарафи муштарӣ дар портал аст). */
    accept(
      handoverId: UUID,
      body: StaffHandoverAcceptBody,
      expectedVersion: number
    ): Promise<StaffPropertyHandover> {
      return http.post<StaffPropertyHandover>(
        `${handoverPath(handoverId)}accept/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** `GET …/checklist/` — рӯйхат ё `{detail: null, items: []}`. */
    checklist(handoverId: UUID): Promise<StaffHandoverChecklistResponse> {
      return http.get<StaffHandoverChecklistResponse>(`${handoverPath(handoverId)}checklist/`);
    },

    /** `POST …/checklist/` БЕ `item` — рӯйхатро аз шаблон месозад. */
    createChecklist(
      handoverId: UUID,
      body: StaffHandoverChecklistCreateBody
    ): Promise<StaffHandoverChecklistResponse> {
      return http.post<StaffHandoverChecklistResponse>(
        `${handoverPath(handoverId)}checklist/`,
        body
      );
    },

    /**
     * `POST …/checklist/` БО `item` — натиҷаи як сатрро мегузорад.
     *
     * Версия ин ҷо НЕСТ: backend `expected_version`-ро дар ин бадан эълон
     * накардааст (сатри рӯйхат объекти мустақили versioned нест).
     */
    setChecklistResult(
      handoverId: UUID,
      body: StaffHandoverChecklistItemUpdateBody
    ): Promise<StaffHandoverChecklistResponse> {
      return http.post<StaffHandoverChecklistResponse>(
        `${handoverPath(handoverId)}checklist/`,
        body
      );
    },

    /** `GET …/defects/` — нуқсҳо бо кэши НАВШУДА. */
    defects(handoverId: UUID): Promise<StaffHandoverDefect[]> {
      return http.get<StaffHandoverDefect[]>(`${handoverPath(handoverId)}defects/`);
    },

    /** `POST …/defects/` — нуқси ВОҚЕИИ домени сохтмон низ сохта мешавад. */
    addDefect(
      handoverId: UUID,
      body: StaffHandoverDefectCreateBody
    ): Promise<StaffHandoverDefect> {
      return http.post<StaffHandoverDefect>(`${handoverPath(handoverId)}defects/`, body);
    },

    documents(handoverId: UUID): Promise<StaffHandoverDocument[]> {
      return http.get<StaffHandoverDocument[]>(`${handoverPath(handoverId)}documents/`);
    },

    addDocument(
      handoverId: UUID,
      body: StaffHandoverDocumentCreateBody
    ): Promise<StaffHandoverDocument> {
      return http.post<StaffHandoverDocument>(`${handoverPath(handoverId)}documents/`, body);
    },

    appointments(handoverId: UUID): Promise<StaffHandoverAppointment[]> {
      return http.get<StaffHandoverAppointment[]>(`${handoverPath(handoverId)}appointments/`);
    },

    /** `GET …/acceptance/` — 404 бо коди `handover_not_found`, агар ҳанӯз набошад. */
    acceptance(handoverId: UUID): Promise<StaffHandoverAcceptance> {
      return http.get<StaffHandoverAcceptance>(`${handoverPath(handoverId)}acceptance/`);
    },
  };
}

export type StaffHandoversApi = ReturnType<typeof createStaffHandoversApi>;
