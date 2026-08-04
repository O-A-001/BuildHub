// API-и ҳуҷҷатҳо ва transmittal — `/construction/documents|transmittals/`.
//
// `DELETE` нест: ҳуҷҷат `superseded`/`archived` мешавад. Ревизия умуман
// тағйирнопазир аст (`is_immutable`) — нусхаи нав ҳамеша ревизияи НАВ аст.

import type {
  ConstructionDocument,
  ConstructionDocumentApproval,
  ConstructionDocumentCreateBody,
  ConstructionDocumentDistribution,
  ConstructionDocumentFilters,
  ConstructionDocumentHistoryEntry,
  ConstructionDocumentListItem,
  ConstructionDocumentRevision,
  ConstructionDocumentUpdateBody,
  ConstructionDownloadUrl,
  DocumentApproveBody,
  DocumentArchiveBody,
  DocumentIssueBody,
  DocumentRejectBody,
  DocumentSubmitReviewBody,
  DocumentSupersedeBody,
  DocumentTransmittal,
  DocumentTransmittalFilters,
  DocumentTransmittalListItem,
  Paginated,
  RevisionCompleteBody,
  RevisionCreateBody,
  RevisionCreated,
  TransmittalCreateBody,
  UUID,
} from "@buildhub/types";
import { CONSTRUCTION_ROOT, type ConstructionHttp } from "./http";

const DOCUMENTS = `${CONSTRUCTION_ROOT}documents/`;
const TRANSMITTALS = `${CONSTRUCTION_ROOT}transmittals/`;

export function createConstructionDocumentsApi(http: ConstructionHttp) {
  return {
    list(params?: ConstructionDocumentFilters): Promise<Paginated<ConstructionDocumentListItem>> {
      return http.getList<ConstructionDocumentListItem>(DOCUMENTS, { ...params });
    },

    /** Ҳуҷҷат бо ревизияи ҷории ҶОБАҶОШУДА (объект, на ID). */
    get(id: UUID): Promise<ConstructionDocument> {
      return http.get<ConstructionDocument>(`${DOCUMENTS}${id}/`);
    },

    create(body: ConstructionDocumentCreateBody): Promise<ConstructionDocument> {
      return http.post<ConstructionDocument>(DOCUMENTS, body);
    },

    update(
      id: UUID,
      body: ConstructionDocumentUpdateBody,
      expectedVersion: number
    ): Promise<ConstructionDocument> {
      return http.patch<ConstructionDocument>(
        `${DOCUMENTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // --- ревизияҳо ---
    /** Рӯйхати ХОМ, аз нав ба кӯҳна (`order_by("-created_at")`). */
    listRevisions(id: UUID): Promise<ConstructionDocumentRevision[]> {
      return http.get<ConstructionDocumentRevision[]>(`${DOCUMENTS}${id}/revisions/`);
    },

    /**
     * Ревизияи нав — presigned PUT.
     *
     * `checksum` ҲАТМист (бар хилофи дигар боркуниҳои Phase 5): ҳуҷҷати
     * расмӣ бояд то боркунӣ маълум бошад, вагарна «аслӣ будан»-и файлро
     * баъдтар исбот кардан мумкин набуд. `expectedVersion` версияи ҲУҶҶАТ аст.
     */
    createRevision(
      id: UUID,
      body: RevisionCreateBody,
      expectedVersion: number
    ): Promise<RevisionCreated> {
      return http.post<RevisionCreated>(
        `${DOCUMENTS}${id}/revisions/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Анҷоми боркунӣ — ревизия `current` мешавад (идемпотент). */
    completeRevision(
      id: UUID,
      revisionId: UUID,
      body: RevisionCompleteBody,
      expectedVersion: number
    ): Promise<ConstructionDocumentRevision> {
      return http.post<ConstructionDocumentRevision>(
        `${DOCUMENTS}${id}/revisions/${revisionId}/complete/`,
        http.withVersion(body, expectedVersion)
      );
    },

    revisionDownloadUrl(id: UUID, revisionId: UUID): Promise<ConstructionDownloadUrl> {
      return http.get<ConstructionDownloadUrl>(
        `${DOCUMENTS}${id}/revisions/${revisionId}/download-url/`
      );
    },

    // --- ҷараёни тасдиқ ---
    /** Ба баррасӣ — рӯйхати тасдиқкунандагон ҲАТМист (1…20). */
    submitReview(
      id: UUID,
      body: DocumentSubmitReviewBody,
      expectedVersion: number
    ): Promise<ConstructionDocument> {
      return http.post<ConstructionDocument>(
        `${DOCUMENTS}${id}/submit-review/`,
        http.withVersion(body, expectedVersion)
      );
    },

    approve(
      id: UUID,
      body: DocumentApproveBody,
      expectedVersion: number
    ): Promise<ConstructionDocument> {
      return http.post<ConstructionDocument>(
        `${DOCUMENTS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Рад — сабаб ҲАТМӢ. */
    reject(
      id: UUID,
      body: DocumentRejectBody,
      expectedVersion: number
    ): Promise<ConstructionDocument> {
      return http.post<ConstructionDocument>(
        `${DOCUMENTS}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Ба гардиш баровардан (`issued`) — талаби ҳуҷҷати ТАСДИҚШУДА. */
    issue(
      id: UUID,
      body: DocumentIssueBody,
      expectedVersion: number
    ): Promise<ConstructionDocument> {
      return http.post<ConstructionDocument>(
        `${DOCUMENTS}${id}/issue/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Иваз шудан бо ҳуҷҷати дигар. */
    supersede(
      id: UUID,
      body: DocumentSupersedeBody,
      expectedVersion: number
    ): Promise<ConstructionDocument> {
      return http.post<ConstructionDocument>(
        `${DOCUMENTS}${id}/supersede/`,
        http.withVersion(body, expectedVersion)
      );
    },

    archive(
      id: UUID,
      body: DocumentArchiveBody,
      expectedVersion: number
    ): Promise<ConstructionDocument> {
      return http.post<ConstructionDocument>(
        `${DOCUMENTS}${id}/archive/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // --- хондани иловагӣ ---
    history(id: UUID): Promise<ConstructionDocumentHistoryEntry[]> {
      return http.get<ConstructionDocumentHistoryEntry[]>(`${DOCUMENTS}${id}/history/`);
    },

    /** Қарорҳои тасдиқ барои ҲАМАИ ревизияҳои ҳуҷҷат. */
    approvals(id: UUID): Promise<ConstructionDocumentApproval[]> {
      return http.get<ConstructionDocumentApproval[]>(`${DOCUMENTS}${id}/approvals/`);
    },

    /** «Кӣ ва кадом ревизияро гирифт». */
    distributions(id: UUID): Promise<ConstructionDocumentDistribution[]> {
      return http.get<ConstructionDocumentDistribution[]>(`${DOCUMENTS}${id}/distributions/`);
    },
  };
}

export function createConstructionTransmittalsApi(http: ConstructionHttp) {
  return {
    list(params?: DocumentTransmittalFilters): Promise<Paginated<DocumentTransmittalListItem>> {
      return http.getList<DocumentTransmittalListItem>(TRANSMITTALS, { ...params });
    },

    /** Transmittal бо ҳамаи сатрҳои тақсимот. */
    get(id: UUID): Promise<DocumentTransmittal> {
      return http.get<DocumentTransmittal>(`${TRANSMITTALS}${id}/`);
    },

    /**
     * Transmittal-и нав ҳамроҳ бо сатрҳо дар ЯК дархост.
     *
     * Сохтани холӣ ва баъд илова кардани сатрҳо ду ҳолати нимкора медод, ки
     * ҳеҷ кас онҳоро тоза намекард.
     */
    create(body: TransmittalCreateBody): Promise<DocumentTransmittal> {
      return http.post<DocumentTransmittal>(TRANSMITTALS, body);
    },

    /** Мефиристад: `issued_at` + огоҳиномаи дохилӣ ба ҳар гиранда. */
    issue(id: UUID, expectedVersion: number): Promise<DocumentTransmittal> {
      return http.post<DocumentTransmittal>(
        `${TRANSMITTALS}${id}/issue/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /** Гиранда гирифтанро тасдиқ мекунад (идемпотент). */
    acknowledge(id: UUID, expectedVersion: number): Promise<DocumentTransmittal> {
      return http.post<DocumentTransmittal>(
        `${TRANSMITTALS}${id}/acknowledge/`,
        http.withVersion({}, expectedVersion)
      );
    },
  };
}

export type ConstructionDocumentsApi = ReturnType<typeof createConstructionDocumentsApi>;
export type ConstructionTransmittalsApi = ReturnType<typeof createConstructionTransmittalsApi>;
