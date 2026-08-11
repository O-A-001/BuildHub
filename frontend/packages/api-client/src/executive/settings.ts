// Ҳадафҳо, танзимоти шахсӣ ва намудҳои нигоҳдошташуда (Phase 10 W0).
//
// Се захира, се сарҳади иҷозат:
//   * `targets/`     — хониш `executive.view`, навиштан `executive.manage_targets`;
//   * `preferences/` — ҳамеша сатри ХУДИ корбар (`executive.view`);
//   * `saved-views/` — CRUD-и соҳибӣ (`executive.view`), намуди умумии каси
//     дигар барои таҳрир 404 медиҳад.

import type {
  ExecutiveKPITarget,
  ExecutiveKPITargetFilters,
  ExecutiveKPITargetWriteBody,
  ExecutivePreference,
  ExecutivePreferenceWriteBody,
  ExecutiveSavedView,
  ExecutiveSavedViewFilters,
  ExecutiveSavedViewWriteBody,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

const TARGETS = `${EXECUTIVE_ROOT}targets/`;
const PREFERENCES = `${EXECUTIVE_ROOT}preferences/`;
const SAVED_VIEWS = `${EXECUTIVE_ROOT}saved-views/`;

export function createExecutiveTargetsApi(http: ExecutiveHttp) {
  return {
    list: (params?: ExecutiveKPITargetFilters) =>
      http.getList<ExecutiveKPITarget>(TARGETS, params as QueryParams | undefined),

    retrieve: (id: UUID) => http.get<ExecutiveKPITarget>(`${TARGETS}${id}/`),

    create: (body: ExecutiveKPITargetWriteBody) => http.post<ExecutiveKPITarget>(TARGETS, body),

    update: (id: UUID, body: Partial<ExecutiveKPITargetWriteBody>, expectedVersion: number) =>
      http.patch<ExecutiveKPITarget>(`${TARGETS}${id}/`, http.withVersion(body, expectedVersion)),

    /**
     * `DELETE /executive/targets/{id}/` — ҳазфи НАРМ (204).
     *
     * Версия дар БАДАН меравад: `get_expected_version` онро аз
     * `request.data` мехонад ва `?expected_version=` 400 медод.
     */
    remove: (id: UUID, expectedVersion: number) =>
      http.del(`${TARGETS}${id}/`, { expected_version: expectedVersion }),
  };
}

export type ExecutiveTargetsApi = ReturnType<typeof createExecutiveTargetsApi>;

export function createExecutivePreferencesApi(http: ExecutiveHttp) {
  return {
    /** `GET /executive/preferences/` — сатр агар набошад, сохта мешавад. */
    retrieve: () => http.get<ExecutivePreference>(PREFERENCES),

    /**
     * `PUT /executive/preferences/` — `PATCH` дар backend вуҷуд НАДОРАД.
     *
     * `expected_version` ин ҷо ҚАСДАН НЕСТ: сатр ба ЯК корбар тааллуқ дорад
     * ва охирин чиниш ғолиб аст (ниг. эзоҳи `ExecutivePreferenceView.put`).
     */
    update: (body: ExecutivePreferenceWriteBody) =>
      http.put<ExecutivePreference>(PREFERENCES, body),
  };
}

export type ExecutivePreferencesApi = ReturnType<typeof createExecutivePreferencesApi>;

export function createExecutiveSavedViewsApi(http: ExecutiveHttp) {
  return {
    list: (params?: ExecutiveSavedViewFilters) =>
      http.getList<ExecutiveSavedView>(SAVED_VIEWS, params as QueryParams | undefined),

    retrieve: (id: UUID) => http.get<ExecutiveSavedView>(`${SAVED_VIEWS}${id}/`),

    create: (body: ExecutiveSavedViewWriteBody) =>
      http.post<ExecutiveSavedView>(SAVED_VIEWS, body),

    update: (id: UUID, body: Partial<ExecutiveSavedViewWriteBody>, expectedVersion: number) =>
      http.patch<ExecutiveSavedView>(
        `${SAVED_VIEWS}${id}/`,
        http.withVersion(body, expectedVersion)
      ),

    remove: (id: UUID, expectedVersion: number) =>
      http.del(`${SAVED_VIEWS}${id}/`, { expected_version: expectedVersion }),
  };
}

export type ExecutiveSavedViewsApi = ReturnType<typeof createExecutiveSavedViewsApi>;
