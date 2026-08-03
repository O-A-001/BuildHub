// API-и санҷиш, шаблони санҷиш ва сертификати сифат —
// `/construction/inspection-templates|inspections|certificates/`.
//
// `DELETE` дар ҳеҷ кадоме нест: бекоркунӣ `cancel/`, бекор кардани сертификат
// `revoke/`, шаблон `archive/` — ҳамааш ҳолат аст, на ҳазф.

import type {
  CertificateCreated,
  CertificateRevokeBody,
  CertificateUploadBody,
  ConstructionDownloadUrl,
  Inspection,
  InspectionApproveBody,
  InspectionApproveResponse,
  InspectionCreateBody,
  InspectionEvidence,
  InspectionEvidenceCreated,
  InspectionEvidenceUploadBody,
  InspectionFilters,
  InspectionHistoryEntry,
  InspectionListItem,
  InspectionReasonBody,
  InspectionScheduleBody,
  InspectionSubmitResultsBody,
  InspectionTemplate,
  InspectionTemplateCreateBody,
  InspectionTemplateFilters,
  InspectionTemplateUpdateBody,
  InspectionUpdateBody,
  InspectionUploadCompleteBody,
  Paginated,
  QualityCertificate,
  QualityCertificateCreateBody,
  QualityCertificateFilters,
  UUID,
} from "@buildhub/types";
import { CONSTRUCTION_ROOT, type ConstructionHttp } from "./http";

const TEMPLATES = `${CONSTRUCTION_ROOT}inspection-templates/`;
const INSPECTIONS = `${CONSTRUCTION_ROOT}inspections/`;
const CERTIFICATES = `${CONSTRUCTION_ROOT}certificates/`;

export function createConstructionInspectionTemplatesApi(http: ConstructionHttp) {
  return {
    list(params?: InspectionTemplateFilters): Promise<Paginated<InspectionTemplate>> {
      return http.getList<InspectionTemplate>(TEMPLATES, { ...params });
    },

    get(id: UUID): Promise<InspectionTemplate> {
      return http.get<InspectionTemplate>(`${TEMPLATES}${id}/`);
    },

    /** Шаблони нав — бандҳо ҲАТМианд (шаблони холӣ маъно надорад). */
    create(body: InspectionTemplateCreateBody): Promise<InspectionTemplate> {
      return http.post<InspectionTemplate>(TEMPLATES, body);
    },

    /** Агар `items` дода шавад, рӯйхат ПУРРА иваз мешавад ва `version` мебарояд. */
    update(
      id: UUID,
      body: InspectionTemplateUpdateBody,
      expectedVersion: number
    ): Promise<InspectionTemplate> {
      return http.patch<InspectionTemplate>(
        `${TEMPLATES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    archive(
      id: UUID,
      body: { reason?: string },
      expectedVersion: number
    ): Promise<InspectionTemplate> {
      return http.post<InspectionTemplate>(
        `${TEMPLATES}${id}/archive/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createConstructionInspectionsApi(http: ConstructionHttp) {
  return {
    list(params?: InspectionFilters): Promise<Paginated<InspectionListItem>> {
      return http.getList<InspectionListItem>(INSPECTIONS, { ...params });
    },

    /** Санҷиши пурра — бо бандҳо, далелҳо, қарорҳо ва snapshot-и шаблон. */
    get(id: UUID): Promise<Inspection> {
      return http.get<Inspection>(`${INSPECTIONS}${id}/`);
    },

    /**
     * Санҷиши нав.
     *
     * Агар шаблон дода шавад, бандҳои он ҳамон лаҳза НУСХА гирифта мешаванд
     * (`template_snapshot`) — тағйири баъдии шаблон санҷиши кушодаро намешиканад.
     */
    create(body: InspectionCreateBody): Promise<Inspection> {
      return http.post<Inspection>(INSPECTIONS, body);
    },

    update(id: UUID, body: InspectionUpdateBody, expectedVersion: number): Promise<Inspection> {
      return http.patch<Inspection>(`${INSPECTIONS}${id}/`, http.withVersion(body, expectedVersion));
    },

    schedule(
      id: UUID,
      body: InspectionScheduleBody,
      expectedVersion: number
    ): Promise<Inspection> {
      return http.post<Inspection>(
        `${INSPECTIONS}${id}/schedule/`,
        http.withVersion(body, expectedVersion)
      );
    },

    start(id: UUID, expectedVersion: number): Promise<Inspection> {
      return http.post<Inspection>(
        `${INSPECTIONS}${id}/start/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /**
     * Сабти натиҷаҳо ва ҷамъбаст.
     *
     * `outcome` ихтиёрист: агар дода нашавад, service натиҷаро аз ҷавобҳо
     * БАРМЕОРАД (банди критикии афтода `passed`-ро манъ мекунад).
     */
    submitResults(
      id: UUID,
      body: InspectionSubmitResultsBody,
      expectedVersion: number
    ): Promise<Inspection> {
      return http.post<Inspection>(
        `${INSPECTIONS}${id}/submit-results/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Тасдиқ ё радди санҷиш — ҷавоб ҳам санҷиш, ҳам сатри қарор. */
    approve(
      id: UUID,
      body: InspectionApproveBody,
      expectedVersion: number
    ): Promise<InspectionApproveResponse> {
      return http.post<InspectionApproveResponse>(
        `${INSPECTIONS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Бозкушоӣ — сабаб ҲАТМист (`ReasonSerializer`). */
    reopen(id: UUID, body: InspectionReasonBody, expectedVersion: number): Promise<Inspection> {
      return http.post<Inspection>(
        `${INSPECTIONS}${id}/reopen/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Бекоркунӣ — сабаб низ ҲАТМист. */
    cancel(id: UUID, body: InspectionReasonBody, expectedVersion: number): Promise<Inspection> {
      return http.post<Inspection>(
        `${INSPECTIONS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // --- далелҳо ---
    /** Оғози боркунӣ — `expectedVersion` версияи САНҶИШ аст, на далел. */
    requestEvidenceUpload(
      id: UUID,
      body: InspectionEvidenceUploadBody,
      expectedVersion: number
    ): Promise<InspectionEvidenceCreated> {
      return http.post<InspectionEvidenceCreated>(
        `${INSPECTIONS}${id}/request-evidence-upload/`,
        http.withVersion(body, expectedVersion)
      );
    },

    completeEvidenceUpload(
      id: UUID,
      evidenceId: UUID,
      body: InspectionUploadCompleteBody,
      expectedVersion: number
    ): Promise<InspectionEvidence> {
      return http.post<InspectionEvidence>(
        `${INSPECTIONS}${id}/evidence/${evidenceId}/complete/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * URL-и боркашӣ.
     *
     * `POST`, на `GET` — ниг. `views_inspection.evidence_download_url`
     * (`methods=["post"]`); ҳар боркашӣ audit мешавад.
     */
    evidenceDownloadUrl(id: UUID, evidenceId: UUID): Promise<ConstructionDownloadUrl> {
      return http.post<ConstructionDownloadUrl>(
        `${INSPECTIONS}${id}/evidence/${evidenceId}/download-url/`,
        {}
      );
    },

    /**
     * Таърих — рӯйхати ХОМ бо тартиби ХРОНОЛОГӢ.
     *
     * ДИҚҚАТ: сатрҳо `id` НАДОРАНД — view онҳоро бе serializer месозад.
     */
    history(id: UUID): Promise<InspectionHistoryEntry[]> {
      return http.get<InspectionHistoryEntry[]>(`${INSPECTIONS}${id}/history/`);
    },
  };
}

export function createConstructionCertificatesApi(http: ConstructionHttp) {
  return {
    list(params?: QualityCertificateFilters): Promise<Paginated<QualityCertificate>> {
      return http.getList<QualityCertificate>(CERTIFICATES, { ...params });
    },

    get(id: UUID): Promise<QualityCertificate> {
      return http.get<QualityCertificate>(`${CERTIFICATES}${id}/`);
    },

    /** Сабти сертификати БЕРУНА — рақам, сана ва додашуда ҳатмианд. */
    create(body: QualityCertificateCreateBody): Promise<QualityCertificate> {
      return http.post<QualityCertificate>(CERTIFICATES, body);
    },

    requestUpload(
      id: UUID,
      body: CertificateUploadBody,
      expectedVersion: number
    ): Promise<CertificateCreated> {
      return http.post<CertificateCreated>(
        `${CERTIFICATES}${id}/request-upload/`,
        http.withVersion(body, expectedVersion)
      );
    },

    completeUpload(
      id: UUID,
      body: InspectionUploadCompleteBody,
      expectedVersion: number
    ): Promise<QualityCertificate> {
      return http.post<QualityCertificate>(
        `${CERTIFICATES}${id}/complete-upload/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Ба гардиш баровардан — сертификат `issued` мешавад. */
    issue(id: UUID, expectedVersion: number): Promise<QualityCertificate> {
      return http.post<QualityCertificate>(
        `${CERTIFICATES}${id}/issue/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /** Бекор кардан — сабаб ҲАТМист (ҳуҷҷат аз гардиш мебарояд). */
    revoke(
      id: UUID,
      body: CertificateRevokeBody,
      expectedVersion: number
    ): Promise<QualityCertificate> {
      return http.post<QualityCertificate>(
        `${CERTIFICATES}${id}/revoke/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** URL-и боркашии скан — `POST` (ниг. `views_inspection.download_url`). */
    downloadUrl(id: UUID): Promise<ConstructionDownloadUrl> {
      return http.post<ConstructionDownloadUrl>(`${CERTIFICATES}${id}/download-url/`, {});
    },
  };
}

export type ConstructionInspectionTemplatesApi = ReturnType<
  typeof createConstructionInspectionTemplatesApi
>;
export type ConstructionInspectionsApi = ReturnType<typeof createConstructionInspectionsApi>;
export type ConstructionCertificatesApi = ReturnType<typeof createConstructionCertificatesApi>;
