// API-и пешрафт, ченкунӣ ва далел —
// `/construction/progress-updates|measurements|progress-evidence/`.
//
// *** ЧАРО `to_status` ДАР ҲЕҶ БАДАН НЕСТ ***
// Ҳар гузариш роҳи ХУДРО дорад (`submit`/`approve`/`reject`/`reverse`) ва
// иҷозати худро. Боре serializer-и умумии «ҳадафро худат нависӣ» вуҷуд дошт ва
// view ҳамон майдонро мепартофт — натиҷа payload-и ҳуҷҷатнокшуда 400 мегирифт.

import type {
  Paginated,
  ProgressApproveBody,
  ProgressEvidence,
  ProgressEvidenceCompleteBody,
  ProgressEvidenceFilters,
  ProgressEvidenceUploadBody,
  ProgressEvidenceUploadResponse,
  ProgressMeasurement,
  ProgressMeasurementCreateBody,
  ProgressMeasurementFilters,
  ProgressMeasurementReversal,
  ProgressRejectBody,
  ProgressReverseBody,
  ProgressUpdate,
  ProgressUpdateCreateBody,
  ProgressUpdateEditBody,
  ProgressUpdateFilters,
  ProgressUpdateReversal,
  ConstructionDownloadUrl,
  UUID,
} from "@buildhub/types";
import { CONSTRUCTION_ROOT, type ConstructionHttp } from "./http";

const UPDATES = `${CONSTRUCTION_ROOT}progress-updates/`;
const MEASUREMENTS = `${CONSTRUCTION_ROOT}measurements/`;
const EVIDENCE = `${CONSTRUCTION_ROOT}progress-evidence/`;

export function createConstructionProgressApi(http: ConstructionHttp) {
  return {
    list(params?: ProgressUpdateFilters): Promise<Paginated<ProgressUpdate>> {
      return http.getList<ProgressUpdate>(UPDATES, { ...params });
    },

    get(id: UUID): Promise<ProgressUpdate> {
      return http.get<ProgressUpdate>(`${UPDATES}${id}/`);
    },

    /** Эълони нав. Лоиҳа аз гиреҳи WBS гирифта мешавад, на аз бадан. */
    create(body: ProgressUpdateCreateBody): Promise<ProgressUpdate> {
      return http.post<ProgressUpdate>(UPDATES, body);
    },

    /** Таҳрири эълони ҳанӯз ТАСДИҚНАШУДА. */
    update(
      id: UUID,
      body: ProgressUpdateEditBody,
      expectedVersion: number
    ): Promise<ProgressUpdate> {
      return http.patch<ProgressUpdate>(`${UPDATES}${id}/`, http.withVersion(body, expectedVersion));
    },

    submit(id: UUID, expectedVersion: number): Promise<ProgressUpdate> {
      return http.post<ProgressUpdate>(
        `${UPDATES}${id}/submit/`,
        http.withVersion({}, expectedVersion)
      );
    },

    approve(
      id: UUID,
      body: ProgressApproveBody,
      expectedVersion: number
    ): Promise<ProgressUpdate> {
      return http.post<ProgressUpdate>(
        `${UPDATES}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reject(id: UUID, body: ProgressRejectBody, expectedVersion: number): Promise<ProgressUpdate> {
      return http.post<ProgressUpdate>(
        `${UPDATES}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Бозгардонӣ — сабаб ҲАТМист.
     *
     * ДИҚҚАТ: ҷавоб ДУ сатр аст (`{ original, reversal }`), на як. Schema-и
     * backend `ProgressUpdateSerializer`-ро эълон мекунад, вале худи view
     * `Response({"original": …, "reversal": …})` бармегардонад — типи ин ҷо аз
     * КОДи view гирифта шудааст, на аз schema.
     */
    reverse(
      id: UUID,
      body: ProgressReverseBody,
      expectedVersion: number
    ): Promise<ProgressUpdateReversal> {
      return http.post<ProgressUpdateReversal>(
        `${UPDATES}${id}/reverse/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createConstructionMeasurementsApi(http: ConstructionHttp) {
  return {
    list(params?: ProgressMeasurementFilters): Promise<Paginated<ProgressMeasurement>> {
      return http.getList<ProgressMeasurement>(MEASUREMENTS, { ...params });
    },

    get(id: UUID): Promise<ProgressMeasurement> {
      return http.get<ProgressMeasurement>(`${MEASUREMENTS}${id}/`);
    },

    /**
     * Сабти ченкунӣ.
     *
     * `PATCH` вуҷуд НАДОРАД (`http_method_names` танҳо `get`/`post`): леджер
     * append-only аст ва ислоҳ танҳо тавассути `reverse/` меравад.
     */
    create(body: ProgressMeasurementCreateBody): Promise<ProgressMeasurement> {
      return http.post<ProgressMeasurement>(MEASUREMENTS, body);
    },

    submit(id: UUID, expectedVersion: number): Promise<ProgressMeasurement> {
      return http.post<ProgressMeasurement>(
        `${MEASUREMENTS}${id}/submit/`,
        http.withVersion({}, expectedVersion)
      );
    },

    approve(
      id: UUID,
      body: ProgressApproveBody,
      expectedVersion: number
    ): Promise<ProgressMeasurement> {
      return http.post<ProgressMeasurement>(
        `${MEASUREMENTS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reject(
      id: UUID,
      body: ProgressRejectBody,
      expectedVersion: number
    ): Promise<ProgressMeasurement> {
      return http.post<ProgressMeasurement>(
        `${MEASUREMENTS}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Ҷавоб ДУ сатр аст — ниг. шарҳи `progress.reverse`. */
    reverse(
      id: UUID,
      body: ProgressReverseBody,
      expectedVersion: number
    ): Promise<ProgressMeasurementReversal> {
      return http.post<ProgressMeasurementReversal>(
        `${MEASUREMENTS}${id}/reverse/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createConstructionProgressEvidenceApi(http: ConstructionHttp) {
  return {
    list(params?: ProgressEvidenceFilters): Promise<Paginated<ProgressEvidence>> {
      return http.getList<ProgressEvidence>(EVIDENCE, { ...params });
    },

    get(id: UUID): Promise<ProgressEvidence> {
      return http.get<ProgressEvidence>(`${EVIDENCE}${id}/`);
    },

    /** Оғози боркунӣ — маҳз ЯК пайванд (эълон Ё ченкунӣ). */
    requestUpload(body: ProgressEvidenceUploadBody): Promise<ProgressEvidenceUploadResponse> {
      return http.post<ProgressEvidenceUploadResponse>(EVIDENCE, body);
    },

    complete(
      id: UUID,
      body: ProgressEvidenceCompleteBody,
      expectedVersion: number
    ): Promise<ProgressEvidence> {
      return http.post<ProgressEvidence>(
        `${EVIDENCE}${id}/complete/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** URL-и имзошудаи кӯтоҳумр. */
    downloadUrl(id: UUID): Promise<ConstructionDownloadUrl> {
      return http.get<ConstructionDownloadUrl>(`${EVIDENCE}${id}/download/`);
    },
  };
}

export type ConstructionProgressApi = ReturnType<typeof createConstructionProgressApi>;
export type ConstructionMeasurementsApi = ReturnType<typeof createConstructionMeasurementsApi>;
export type ConstructionProgressEvidenceApi = ReturnType<
  typeof createConstructionProgressEvidenceApi
>;
