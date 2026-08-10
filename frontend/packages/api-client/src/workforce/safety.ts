// API-и 8.8 — `worker-document-types/`, `worker-documents/`,
// `safety-inductions/`, `ppe-requirements/`, `site-access-rules/` ва роҳи
// СОБИТи `access/evaluate/`.
//
// *** ФАЙЛИ ҲУҶҶАТ PRIVATE АСТ ***
// `downloadUrl` иҷозати иловагӣ мехоҳад (`view_sensitive` Ё
// `verify_documents`) — скан худи PII аст; бе иҷозат 403-и дақиқ меояд.

import type {
  Paginated,
  PPERequirement,
  PPERequirementCreateBody,
  PPERequirementFilters,
  PPERequirementWriteBody,
  SafetyInduction,
  SafetyInductionCreateBody,
  SafetyInductionFilters,
  SafetyInductionWriteBody,
  SiteAccessEvaluateParams,
  SiteAccessEvaluation,
  SiteAccessRule,
  SiteAccessRuleCreateBody,
  SiteAccessRuleFilters,
  SiteAccessRuleWriteBody,
  UUID,
  WorkerDocument,
  WorkerDocumentCreateBody,
  WorkerDocumentDownloadUrl,
  WorkerDocumentFilters,
  WorkerDocumentType,
  WorkerDocumentTypeFilters,
  WorkerDocumentTypeWriteBody,
  WorkerDocumentWriteBody,
  WorkforceTransitionBody,
} from "@buildhub/types";
import { WORKFORCE_ROOT, type WorkforceHttp } from "./http";

const DOCUMENT_TYPES = `${WORKFORCE_ROOT}worker-document-types/`;
const DOCUMENTS = `${WORKFORCE_ROOT}worker-documents/`;
const INDUCTIONS = `${WORKFORCE_ROOT}safety-inductions/`;
const PPE_REQUIREMENTS = `${WORKFORCE_ROOT}ppe-requirements/`;
const ACCESS_RULES = `${WORKFORCE_ROOT}site-access-rules/`;

export function createWorkerDocumentTypesApi(http: WorkforceHttp) {
  return {
    list(params?: WorkerDocumentTypeFilters): Promise<Paginated<WorkerDocumentType>> {
      return http.getList<WorkerDocumentType>(DOCUMENT_TYPES, { ...params });
    },

    get(id: UUID): Promise<WorkerDocumentType> {
      return http.get<WorkerDocumentType>(`${DOCUMENT_TYPES}${id}/`);
    },

    create(
      body: WorkerDocumentTypeWriteBody & { code: string; name: string }
    ): Promise<WorkerDocumentType> {
      return http.post<WorkerDocumentType>(DOCUMENT_TYPES, body);
    },

    update(
      id: UUID,
      body: WorkerDocumentTypeWriteBody,
      expectedVersion: number
    ): Promise<WorkerDocumentType> {
      return http.patch<WorkerDocumentType>(
        `${DOCUMENT_TYPES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${DOCUMENT_TYPES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createWorkerDocumentsApi(http: WorkforceHttp) {
  return {
    /** `status`/`expiring_within` филтрҳои деривативии СЕРВЕРанд. */
    list(params?: WorkerDocumentFilters): Promise<Paginated<WorkerDocument>> {
      return http.getList<WorkerDocument>(DOCUMENTS, { ...params });
    },

    get(id: UUID): Promise<WorkerDocument> {
      return http.get<WorkerDocument>(`${DOCUMENTS}${id}/`);
    },

    create(body: WorkerDocumentCreateBody): Promise<WorkerDocument> {
      return http.post<WorkerDocument>(DOCUMENTS, body);
    },

    update(
      id: UUID,
      body: WorkerDocumentWriteBody,
      expectedVersion: number
    ): Promise<WorkerDocument> {
      return http.patch<WorkerDocument>(`${DOCUMENTS}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${DOCUMENTS}${id}/`, http.withVersion({}, expectedVersion));
    },

    // --- гузаришҳои статус (иҷозати ҶУДО: workforce.verify_documents) ---------
    verify(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkerDocument> {
      return http.post<WorkerDocument>(
        `${DOCUMENTS}${id}/verify/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Сабаб ҲАТМист (қоидаи service). */
    reject(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkerDocument> {
      return http.post<WorkerDocument>(
        `${DOCUMENTS}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Сабаб ҲАТМист (қоидаи service). */
    revoke(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkerDocument> {
      return http.post<WorkerDocument>(
        `${DOCUMENTS}${id}/revoke/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * URL-и имзошудаи кӯтоҳумри скани ҳуҷҷат.
     *
     * Танҳо бо `view_sensitive` Ё `verify_documents` — вагарна 403-и дақиқ
     * (на 404: мавҷудияти сатр аллакай бо `view` дида мешавад).
     */
    downloadUrl(id: UUID): Promise<WorkerDocumentDownloadUrl> {
      return http.get<WorkerDocumentDownloadUrl>(`${DOCUMENTS}${id}/download-url/`);
    },
  };
}

export function createSafetyInductionsApi(http: WorkforceHttp) {
  return {
    list(params?: SafetyInductionFilters): Promise<Paginated<SafetyInduction>> {
      return http.getList<SafetyInduction>(INDUCTIONS, { ...params });
    },

    get(id: UUID): Promise<SafetyInduction> {
      return http.get<SafetyInduction>(`${INDUCTIONS}${id}/`);
    },

    create(body: SafetyInductionCreateBody): Promise<SafetyInduction> {
      return http.post<SafetyInduction>(INDUCTIONS, body);
    },

    update(
      id: UUID,
      body: SafetyInductionWriteBody,
      expectedVersion: number
    ): Promise<SafetyInduction> {
      return http.patch<SafetyInduction>(
        `${INDUCTIONS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${INDUCTIONS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createPPERequirementsApi(http: WorkforceHttp) {
  return {
    list(params?: PPERequirementFilters): Promise<Paginated<PPERequirement>> {
      return http.getList<PPERequirement>(PPE_REQUIREMENTS, { ...params });
    },

    get(id: UUID): Promise<PPERequirement> {
      return http.get<PPERequirement>(`${PPE_REQUIREMENTS}${id}/`);
    },

    /** Дубликати (project, item) 409-и хушсифат мегирад. */
    create(body: PPERequirementCreateBody): Promise<PPERequirement> {
      return http.post<PPERequirement>(PPE_REQUIREMENTS, body);
    },

    update(
      id: UUID,
      body: PPERequirementWriteBody,
      expectedVersion: number
    ): Promise<PPERequirement> {
      return http.patch<PPERequirement>(
        `${PPE_REQUIREMENTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${PPE_REQUIREMENTS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createSiteAccessRulesApi(http: WorkforceHttp) {
  return {
    list(params?: SiteAccessRuleFilters): Promise<Paginated<SiteAccessRule>> {
      return http.getList<SiteAccessRule>(ACCESS_RULES, { ...params });
    },

    get(id: UUID): Promise<SiteAccessRule> {
      return http.get<SiteAccessRule>(`${ACCESS_RULES}${id}/`);
    },

    /** Як қоидаи ЗИНДА ба ҳар лоиҳа — дубликат 409 мегирад. */
    create(body: SiteAccessRuleCreateBody): Promise<SiteAccessRule> {
      return http.post<SiteAccessRule>(ACCESS_RULES, body);
    },

    update(
      id: UUID,
      body: SiteAccessRuleWriteBody,
      expectedVersion: number
    ): Promise<SiteAccessRule> {
      return http.patch<SiteAccessRule>(
        `${ACCESS_RULES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${ACCESS_RULES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

/** Роҳи СОБИТ: арзёбии дастрасӣ ба объект (checkpoint). */
export function createSiteAccessApi(http: WorkforceHttp) {
  return {
    /**
     * Оё корманд ба объект даромада метавонад? Бе қоида — пешфарзи
     * серверӣ (таъиноти фаъол + инструктаж). `blocked` ҲАМАИ сабабҳоро
     * дорад; ҳукм танҳо бо `allowed`.
     */
    evaluate(params: SiteAccessEvaluateParams): Promise<SiteAccessEvaluation> {
      return http.get<SiteAccessEvaluation>(`${WORKFORCE_ROOT}access/evaluate/`, { ...params });
    },
  };
}

export type WorkerDocumentTypesApi = ReturnType<typeof createWorkerDocumentTypesApi>;
export type WorkerDocumentsApi = ReturnType<typeof createWorkerDocumentsApi>;
export type SafetyInductionsApi = ReturnType<typeof createSafetyInductionsApi>;
export type PPERequirementsApi = ReturnType<typeof createPPERequirementsApi>;
export type SiteAccessRulesApi = ReturnType<typeof createSiteAccessRulesApi>;
export type SiteAccessApi = ReturnType<typeof createSiteAccessApi>;
