// API-и тахассус (Phase 8.2) — `trades/`, `skills/`, `worker-skills/`,
// `certification-types/`, `worker-certifications/`,
// `qualification-requirements/`.

import type {
  CertificationType,
  CertificationTypeFilters,
  CertificationTypeWriteBody,
  Paginated,
  QualificationRequirement,
  QualificationRequirementFilters,
  QualificationRequirementWriteBody,
  Skill,
  SkillFilters,
  SkillWriteBody,
  Trade,
  TradeFilters,
  TradeWriteBody,
  UUID,
  WorkerCertification,
  WorkerCertificationCreateBody,
  WorkerCertificationFilters,
  WorkerCertificationWriteBody,
  WorkerSkill,
  WorkerSkillCreateBody,
  WorkerSkillFilters,
  WorkerSkillWriteBody,
} from "@buildhub/types";
import { WORKFORCE_ROOT, type WorkforceHttp } from "./http";

const TRADES = `${WORKFORCE_ROOT}trades/`;
const SKILLS = `${WORKFORCE_ROOT}skills/`;
const WORKER_SKILLS = `${WORKFORCE_ROOT}worker-skills/`;
const CERTIFICATION_TYPES = `${WORKFORCE_ROOT}certification-types/`;
const WORKER_CERTIFICATIONS = `${WORKFORCE_ROOT}worker-certifications/`;
const QUALIFICATION_REQUIREMENTS = `${WORKFORCE_ROOT}qualification-requirements/`;

export function createTradesApi(http: WorkforceHttp) {
  return {
    list(params?: TradeFilters): Promise<Paginated<Trade>> {
      return http.getList<Trade>(TRADES, { ...params });
    },

    get(id: UUID): Promise<Trade> {
      return http.get<Trade>(`${TRADES}${id}/`);
    },

    /** Дубликати код дар доираи ширкат 409 мегирад (на IntegrityError). */
    create(body: TradeWriteBody & { code: string; name: string }): Promise<Trade> {
      return http.post<Trade>(TRADES, body);
    },

    update(id: UUID, body: TradeWriteBody, expectedVersion: number): Promise<Trade> {
      return http.patch<Trade>(`${TRADES}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${TRADES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createSkillsApi(http: WorkforceHttp) {
  return {
    list(params?: SkillFilters): Promise<Paginated<Skill>> {
      return http.getList<Skill>(SKILLS, { ...params });
    },

    get(id: UUID): Promise<Skill> {
      return http.get<Skill>(`${SKILLS}${id}/`);
    },

    create(body: SkillWriteBody & { code: string; name: string }): Promise<Skill> {
      return http.post<Skill>(SKILLS, body);
    },

    update(id: UUID, body: SkillWriteBody, expectedVersion: number): Promise<Skill> {
      return http.patch<Skill>(`${SKILLS}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${SKILLS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createWorkerSkillsApi(http: WorkforceHttp) {
  return {
    list(params?: WorkerSkillFilters): Promise<Paginated<WorkerSkill>> {
      return http.getList<WorkerSkill>(WORKER_SKILLS, { ...params });
    },

    get(id: UUID): Promise<WorkerSkill> {
      return http.get<WorkerSkill>(`${WORKER_SKILLS}${id}/`);
    },

    /** Ҷуфти такрории (worker, skill) 409 `conflict` мегирад. */
    create(body: WorkerSkillCreateBody): Promise<WorkerSkill> {
      return http.post<WorkerSkill>(WORKER_SKILLS, body);
    },

    /**
     * `verified: true/false` иҷозат аст, вале «кӣ тасдиқ кард»
     * (`verified_by`/`verified_at`) ҳамеша аз СЕРВЕР меояд.
     */
    update(id: UUID, body: WorkerSkillWriteBody, expectedVersion: number): Promise<WorkerSkill> {
      return http.patch<WorkerSkill>(
        `${WORKER_SKILLS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${WORKER_SKILLS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createCertificationTypesApi(http: WorkforceHttp) {
  return {
    list(params?: CertificationTypeFilters): Promise<Paginated<CertificationType>> {
      return http.getList<CertificationType>(CERTIFICATION_TYPES, { ...params });
    },

    get(id: UUID): Promise<CertificationType> {
      return http.get<CertificationType>(`${CERTIFICATION_TYPES}${id}/`);
    },

    create(
      body: CertificationTypeWriteBody & { code: string; name: string }
    ): Promise<CertificationType> {
      return http.post<CertificationType>(CERTIFICATION_TYPES, body);
    },

    update(
      id: UUID,
      body: CertificationTypeWriteBody,
      expectedVersion: number
    ): Promise<CertificationType> {
      return http.patch<CertificationType>(
        `${CERTIFICATION_TYPES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CERTIFICATION_TYPES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createWorkerCertificationsApi(http: WorkforceHttp) {
  return {
    /** `status`/`expiring_within` филтрҳои деривативии СЕРВЕРанд. */
    list(params?: WorkerCertificationFilters): Promise<Paginated<WorkerCertification>> {
      return http.getList<WorkerCertification>(WORKER_CERTIFICATIONS, { ...params });
    },

    get(id: UUID): Promise<WorkerCertification> {
      return http.get<WorkerCertification>(`${WORKER_CERTIFICATIONS}${id}/`);
    },

    create(body: WorkerCertificationCreateBody): Promise<WorkerCertification> {
      return http.post<WorkerCertification>(WORKER_CERTIFICATIONS, body);
    },

    update(
      id: UUID,
      body: WorkerCertificationWriteBody,
      expectedVersion: number
    ): Promise<WorkerCertification> {
      return http.patch<WorkerCertification>(
        `${WORKER_CERTIFICATIONS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Тасдиқи сертификат — иҷозати ҶУДО (`workforce.verify_certification`).
     * Бадан танҳо `expected_version` дорад — онро `withVersion` месозад.
     */
    verify(id: UUID, expectedVersion: number): Promise<WorkerCertification> {
      return http.post<WorkerCertification>(
        `${WORKER_CERTIFICATIONS}${id}/verify/`,
        http.withVersion({}, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${WORKER_CERTIFICATIONS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createQualificationRequirementsApi(http: WorkforceHttp) {
  return {
    list(
      params?: QualificationRequirementFilters
    ): Promise<Paginated<QualificationRequirement>> {
      return http.getList<QualificationRequirement>(QUALIFICATION_REQUIREMENTS, { ...params });
    },

    get(id: UUID): Promise<QualificationRequirement> {
      return http.get<QualificationRequirement>(`${QUALIFICATION_REQUIREMENTS}${id}/`);
    },

    /** Лангар бояд ба `scope` мувофиқ бошад ва ақаллан як талабот лозим аст. */
    create(body: QualificationRequirementWriteBody): Promise<QualificationRequirement> {
      return http.post<QualificationRequirement>(QUALIFICATION_REQUIREMENTS, body);
    },

    update(
      id: UUID,
      body: QualificationRequirementWriteBody,
      expectedVersion: number
    ): Promise<QualificationRequirement> {
      return http.patch<QualificationRequirement>(
        `${QUALIFICATION_REQUIREMENTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${QUALIFICATION_REQUIREMENTS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export type TradesApi = ReturnType<typeof createTradesApi>;
export type SkillsApi = ReturnType<typeof createSkillsApi>;
export type WorkerSkillsApi = ReturnType<typeof createWorkerSkillsApi>;
export type CertificationTypesApi = ReturnType<typeof createCertificationTypesApi>;
export type WorkerCertificationsApi = ReturnType<typeof createWorkerCertificationsApi>;
export type QualificationRequirementsApi = ReturnType<typeof createQualificationRequirementsApi>;
