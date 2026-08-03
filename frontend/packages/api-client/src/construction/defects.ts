// API-и нуқс — `/construction/defects/`.
//
// `DELETE` нест: нуқс бойгонӣ мешавад (`archive/`) — акти таҳвил набояд сатри
// ҳазфшударо истинод кунад.
//
// *** ЧАРО ЧОР МЕТОДИ АЛОҲИДА ВА ЯК `changeStatus` ***
// `assign`/`resolve`/`verify`/`reopen` ҳар кадом ғайр аз ҳолат чизи ДИГАР низ
// менависанд (масъул, санади қабул, шумораи бозкушоӣ), бинобар ин роҳи худро
// доранд. Гузаришҳои «холӣ» (`in_progress`, `rejected`, `cancelled`) аз
// `status/`-и умумӣ мераванд. Кадомаш дастрас аст —
// аз `allowedActions()` гирифта мешавад, на аз мантиқи frontend.

import type {
  ConstructionDefect,
  ConstructionDefectFilters,
  ConstructionDefectListItem,
  DefectAllowedAction,
  DefectArchiveBody,
  DefectAssignBody,
  DefectAssignment,
  DefectComment,
  DefectCommentCreateBody,
  DefectCreateBody,
  DefectDownloadResponse,
  DefectEvidence,
  DefectEvidenceCompleteBody,
  DefectEvidenceUploadBody,
  DefectEvidenceUploadResponse,
  DefectHistoryEntry,
  DefectReopenBody,
  DefectResolveBody,
  DefectStatusChangeBody,
  DefectUpdateBody,
  DefectVerification,
  DefectVerifyBody,
  Paginated,
  UUID,
} from "@buildhub/types";
import { CONSTRUCTION_ROOT, type ConstructionHttp } from "./http";

const DEFECTS = `${CONSTRUCTION_ROOT}defects/`;

export function createConstructionDefectsApi(http: ConstructionHttp) {
  return {
    list(params?: ConstructionDefectFilters): Promise<Paginated<ConstructionDefectListItem>> {
      return http.getList<ConstructionDefectListItem>(DEFECTS, { ...params });
    },

    get(id: UUID): Promise<ConstructionDefect> {
      return http.get<ConstructionDefect>(`${DEFECTS}${id}/`);
    },

    /**
     * Кушодани нуқс аз рӯи рамзи ЧОПШУДА (стикер/QR-и сайт).
     *
     * Роҳи `by-code/` ҳамчун amali `detail=False` сабт шудааст, бинобар ин
     * рамз сегменти ОХИРИН аст, на `pk`.
     */
    getByCode(shortCode: string): Promise<ConstructionDefect> {
      return http.get<ConstructionDefect>(`${DEFECTS}by-code/${shortCode}/`);
    },

    /** Нуқси нав — ҳамеша аз `open` сар мешавад; `short_code` сервер месозад. */
    create(body: DefectCreateBody): Promise<ConstructionDefect> {
      return http.post<ConstructionDefect>(DEFECTS, body);
    },

    /** PATCH-и маълумот — БЕ `status` ва БЕ `assigned_to`. */
    update(
      id: UUID,
      body: DefectUpdateBody,
      expectedVersion: number
    ): Promise<ConstructionDefect> {
      return http.patch<ConstructionDefect>(`${DEFECTS}${id}/`, http.withVersion(body, expectedVersion));
    },

    assign(
      id: UUID,
      body: DefectAssignBody,
      expectedVersion: number
    ): Promise<ConstructionDefect> {
      return http.post<ConstructionDefect>(
        `${DEFECTS}${id}/assign/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** «Ҳал шуд» — service далели «баъд» Ё шарҳро талаб мекунад. */
    resolve(
      id: UUID,
      body: DefectResolveBody,
      expectedVersion: number
    ): Promise<ConstructionDefect> {
      return http.post<ConstructionDefect>(
        `${DEFECTS}${id}/resolve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Қабул; `passed: false` нуқсро ба `reopened` бармегардонад. */
    verify(
      id: UUID,
      body: DefectVerifyBody,
      expectedVersion: number
    ): Promise<ConstructionDefect> {
      return http.post<ConstructionDefect>(
        `${DEFECTS}${id}/verify/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Бозкушоӣ — `reason` ҲАТМист. */
    reopen(
      id: UUID,
      body: DefectReopenBody,
      expectedVersion: number
    ): Promise<ConstructionDefect> {
      return http.post<ConstructionDefect>(
        `${DEFECTS}${id}/reopen/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Гузариши ОДДӢ — роҳи `status/` (на `change-status/`). */
    changeStatus(
      id: UUID,
      body: DefectStatusChangeBody,
      expectedVersion: number
    ): Promise<ConstructionDefect> {
      return http.post<ConstructionDefect>(
        `${DEFECTS}${id}/status/`,
        http.withVersion(body, expectedVersion)
      );
    },

    archive(
      id: UUID,
      body: DefectArchiveBody,
      expectedVersion: number
    ): Promise<ConstructionDefect> {
      return http.post<ConstructionDefect>(
        `${DEFECTS}${id}/archive/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // --- шарҳ, далел, таърих ---
    /** Рӯйхати ХОМ (бе саҳифабандӣ) — ниг. `views_defect.comments`. */
    listComments(id: UUID): Promise<DefectComment[]> {
      return http.get<DefectComment[]>(`${DEFECTS}${id}/comments/`);
    },

    /** Шарҳ БЕ `expected_version` — он ҳолати нуқсро тағйир намедиҳад. */
    addComment(id: UUID, body: DefectCommentCreateBody): Promise<DefectComment> {
      return http.post<DefectComment>(`${DEFECTS}${id}/comments/`, body);
    },

    listEvidence(id: UUID): Promise<DefectEvidence[]> {
      return http.get<DefectEvidence[]>(`${DEFECTS}${id}/evidence/`);
    },

    /** Оғози боркунӣ — `expected_version` НЕСТ (сатри нуқс даст намехӯрад). */
    requestEvidenceUpload(
      id: UUID,
      body: DefectEvidenceUploadBody
    ): Promise<DefectEvidenceUploadResponse> {
      return http.post<DefectEvidenceUploadResponse>(`${DEFECTS}${id}/evidence/`, body);
    },

    completeEvidence(
      id: UUID,
      evidenceId: UUID,
      body: DefectEvidenceCompleteBody
    ): Promise<DefectEvidence> {
      return http.post<DefectEvidence>(
        `${DEFECTS}${id}/evidence/${evidenceId}/complete/`,
        body
      );
    },

    /**
     * URL-и боркашӣ.
     *
     * ДИҚҚАТ: ҷавоб ТАНҲО `url` дорад — `expires_in` дар ин домен НЕСТ
     * (`DefectDownloadResponseSerializer`).
     */
    evidenceDownloadUrl(id: UUID, evidenceId: UUID): Promise<DefectDownloadResponse> {
      return http.get<DefectDownloadResponse>(
        `${DEFECTS}${id}/evidence/${evidenceId}/download/`
      );
    },

    /** Таърихи гузаришҳо — рӯйхати ХОМ. */
    history(id: UUID): Promise<DefectHistoryEntry[]> {
      return http.get<DefectHistoryEntry[]>(`${DEFECTS}${id}/history/`);
    },

    /** «Кӣ кай масъул буд» — таърихи таъинот. */
    assignments(id: UUID): Promise<DefectAssignment[]> {
      return http.get<DefectAssignment[]>(`${DEFECTS}${id}/assignments/`);
    },

    /** Ҳамаи кӯшишҳои қабул — ҳам муваффақ ва ҳам номуваффақ. */
    verifications(id: UUID): Promise<DefectVerification[]> {
      return http.get<DefectVerification[]>(`${DEFECTS}${id}/verifications/`);
    },

    /** Чӣ кор кардан мумкин аст — то UI тугмаҳои бемаъно нанамояд. */
    allowedActions(id: UUID): Promise<DefectAllowedAction[]> {
      return http.get<DefectAllowedAction[]>(`${DEFECTS}${id}/allowed-actions/`);
    },
  };
}

export type ConstructionDefectsApi = ReturnType<typeof createConstructionDefectsApi>;
