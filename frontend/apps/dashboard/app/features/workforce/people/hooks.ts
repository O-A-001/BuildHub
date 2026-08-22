"use client";

// Хониши маълумоти ОДАМОН — бастани `client.workforce.*` ба hook-ҳои
// муштараки модул. Ҳеҷ саҳифа `fetch`-и хом намефиристад; ҳимояи ҷавоби кӯҳна
// ва бекоркунӣ аз `useWorkforceQuery` ройгон меояд.
//
// ҚОИДАИ `enabled`: дархост танҳо вақте меравад, ки ID лозимӣ маълум бошад.
// ҚОИДАИ PII: `worker-addresses/`/`worker-emergency-contacts/` ҲАТТО барои
// list `workforce.view_sensitive` мехоҳанд — бе иҷозат дархост УМУМАН
// намеравад (403-и пешбинишаванда UI-ро идора намекунад).

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated, Project } from "@buildhub/types";
import type {
  AttendanceRecord,
  CertificationType,
  ContractorWorkerLink,
  LeaveRequest,
  SafetyInduction,
  Skill,
  Timesheet,
  Trade,
  WorkTeam,
  WorkTeamMember,
  Worker,
  WorkerAddress,
  WorkerAssignment,
  WorkerCertification,
  WorkerDocument,
  WorkerDocumentType,
  WorkerEmergencyContact,
  WorkerSkill,
  WorkforceContractor,
} from "@buildhub/types";
import {
  useWorkforceList,
  useWorkforceQuery,
  type WorkforceListState,
  type WorkforceQueryState,
} from "../shared";
import {
  CERTIFICATION_FILTER_DEFAULTS,
  CONTRACTOR_FILTER_DEFAULTS,
  DOCUMENT_FILTER_DEFAULTS,
  SKILL_FILTER_DEFAULTS,
  TEAM_FILTER_DEFAULTS,
  TRADE_FILTER_DEFAULTS,
  WORKER_FILTER_DEFAULTS,
  WORKFORCE_PERMISSIONS,
  toQuery,
  type CertificationFilterValues,
  type ContractorFilterValues,
  type DocumentFilterValues,
  type SkillFilterValues,
  type TeamFilterValues,
  type TradeFilterValues,
  type WorkerFilterValues,
} from "./constants";

/** Рӯйхатҳои дохилии як саҳифаи тафсилот — саҳифабандии UI надоранд. */
const NESTED_PAGE_SIZE = 100;

// =============================================================================
// 1. Кормандон (8.1)
// =============================================================================

export function useWorkerList(): WorkforceListState<Worker, WorkerFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: WorkerFilterValues & { page: number; page_size: number }) =>
      client.workforce.workers.list(toQuery(params)),
    [client]
  );
  return useWorkforceList<Worker, WorkerFilterValues>({
    defaults: WORKER_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useWorker(id: string): WorkforceQueryState<Worker> {
  const { client } = useAuth();
  return useWorkforceQuery<Worker>(() => client.workforce.workers.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/**
 * Суроғаҳои корманд — танҳо бо `view_sensitive`.
 *
 * Бе иҷозат дархост НАМЕРАВАД (`enabled: false`), зеро backend ҳатто ба list
 * 403 медиҳад; UI-и он паёми «дастрасӣ маҳдуд»-и худамон аст.
 */
export function useWorkerAddresses(
  workerId: string,
  canViewSensitive: boolean
): WorkforceQueryState<Paginated<WorkerAddress>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<WorkerAddress>>(
    () => client.workforce.workerAddresses.list({ worker: workerId, page_size: NESTED_PAGE_SIZE }),
    { deps: [workerId, canViewSensitive], enabled: workerId !== "" && canViewSensitive }
  );
}

/** Тамосҳои фавқулодда — ҳамон қоидаи PII. */
export function useWorkerEmergencyContacts(
  workerId: string,
  canViewSensitive: boolean
): WorkforceQueryState<Paginated<WorkerEmergencyContact>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<WorkerEmergencyContact>>(
    () =>
      client.workforce.workerEmergencyContacts.list({
        worker: workerId,
        page_size: NESTED_PAGE_SIZE,
      }),
    { deps: [workerId, canViewSensitive], enabled: workerId !== "" && canViewSensitive }
  );
}

/** Оё корбари ҷорӣ PII-ро мебинад? (гейти UI, қарори ниҳоӣ аз сервер) */
export function useCanViewSensitive(): boolean {
  const { hasPermission } = useAuth();
  return hasPermission(WORKFORCE_PERMISSIONS.viewSensitive);
}

// --- табҳои саҳифаи корманд ---------------------------------------------------

export function useWorkerAssignments(
  workerId: string,
  enabled = true
): WorkforceQueryState<Paginated<WorkerAssignment>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<WorkerAssignment>>(
    () =>
      client.workforce.workerAssignments.list({ worker: workerId, page_size: NESTED_PAGE_SIZE }),
    { deps: [workerId], enabled: workerId !== "" && enabled }
  );
}

export function useWorkerAttendance(
  workerId: string,
  enabled = true
): WorkforceQueryState<Paginated<AttendanceRecord>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<AttendanceRecord>>(
    () =>
      client.workforce.attendanceRecords.list({
        worker: workerId,
        page_size: NESTED_PAGE_SIZE,
      }),
    { deps: [workerId], enabled: workerId !== "" && enabled }
  );
}

export function useWorkerTimesheets(
  workerId: string,
  enabled = true
): WorkforceQueryState<Paginated<Timesheet>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<Timesheet>>(
    () => client.workforce.timesheets.list({ worker: workerId, page_size: NESTED_PAGE_SIZE }),
    { deps: [workerId], enabled: workerId !== "" && enabled }
  );
}

export function useWorkerSkills(
  workerId: string,
  enabled = true
): WorkforceQueryState<Paginated<WorkerSkill>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<WorkerSkill>>(
    () => client.workforce.workerSkills.list({ worker: workerId, page_size: NESTED_PAGE_SIZE }),
    { deps: [workerId], enabled: workerId !== "" && enabled }
  );
}

export function useWorkerCertifications(
  workerId: string,
  enabled = true
): WorkforceQueryState<Paginated<WorkerCertification>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<WorkerCertification>>(
    () =>
      client.workforce.workerCertifications.list({
        worker: workerId,
        page_size: NESTED_PAGE_SIZE,
      }),
    { deps: [workerId], enabled: workerId !== "" && enabled }
  );
}

export function useWorkerDocuments(
  workerId: string,
  enabled = true
): WorkforceQueryState<Paginated<WorkerDocument>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<WorkerDocument>>(
    () =>
      client.workforce.workerDocuments.list({ worker: workerId, page_size: NESTED_PAGE_SIZE }),
    { deps: [workerId], enabled: workerId !== "" && enabled }
  );
}

export function useWorkerLeave(
  workerId: string,
  enabled = true
): WorkforceQueryState<Paginated<LeaveRequest>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<LeaveRequest>>(
    () => client.workforce.leaveRequests.list({ worker: workerId, page_size: NESTED_PAGE_SIZE }),
    { deps: [workerId], enabled: workerId !== "" && enabled }
  );
}

export function useWorkerInductions(
  workerId: string,
  enabled = true
): WorkforceQueryState<Paginated<SafetyInduction>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<SafetyInduction>>(
    () =>
      client.workforce.safetyInductions.list({ worker: workerId, page_size: NESTED_PAGE_SIZE }),
    { deps: [workerId], enabled: workerId !== "" && enabled }
  );
}

// =============================================================================
// 2. Пудратчиён (8.3)
// =============================================================================

export function useContractorList(): WorkforceListState<
  WorkforceContractor,
  ContractorFilterValues
> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: ContractorFilterValues & { page: number; page_size: number }) =>
      client.workforce.contractors.list(toQuery(params)),
    [client]
  );
  return useWorkforceList<WorkforceContractor, ContractorFilterValues>({
    defaults: CONTRACTOR_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useContractor(id: string): WorkforceQueryState<WorkforceContractor> {
  const { client } = useAuth();
  return useWorkforceQuery<WorkforceContractor>(() => client.workforce.contractors.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/** Пайвандҳои корманд–пудратчӣ (таърих бо `ended_at`). */
export function useContractorLinks(
  contractorId: string
): WorkforceQueryState<Paginated<ContractorWorkerLink>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<ContractorWorkerLink>>(
    () =>
      client.workforce.contractorWorkerLinks.list({
        contractor: contractorId,
        page_size: NESTED_PAGE_SIZE,
      }),
    { deps: [contractorId], enabled: contractorId !== "" }
  );
}

// =============================================================================
// 3. Дастаҳо (8.3)
// =============================================================================

export function useTeamList(): WorkforceListState<WorkTeam, TeamFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: TeamFilterValues & { page: number; page_size: number }) =>
      client.workforce.teams.list(toQuery(params)),
    [client]
  );
  return useWorkforceList<WorkTeam, TeamFilterValues>({
    defaults: TEAM_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useTeam(id: string): WorkforceQueryState<WorkTeam> {
  const { client } = useAuth();
  return useWorkforceQuery<WorkTeam>(() => client.workforce.teams.get(id), {
    deps: [id],
    enabled: id !== "",
  });
}

/** Кормандони ФАЪОЛ барои интихобкунандаи «илова кардани узв». */
export function useActiveWorkers(enabled: boolean): WorkforceQueryState<Paginated<Worker>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<Worker>>(
    () => client.workforce.workers.list({ status: "active", page_size: NESTED_PAGE_SIZE }),
    { deps: [], enabled }
  );
}

// =============================================================================
// 4. Луғатҳо: касбҳо, малакаҳо, навъҳо (8.2)
// =============================================================================

export function useTradeList(): WorkforceListState<Trade, TradeFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: TradeFilterValues & { page: number; page_size: number }) =>
      client.workforce.trades.list(toQuery(params)),
    [client]
  );
  return useWorkforceList<Trade, TradeFilterValues>({
    defaults: TRADE_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

export function useSkillList(): WorkforceListState<Skill, SkillFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: SkillFilterValues & { page: number; page_size: number }) =>
      client.workforce.skills.list(toQuery(params)),
    [client]
  );
  return useWorkforceList<Skill, SkillFilterValues>({
    defaults: SKILL_FILTER_DEFAULTS,
    fetch: fetchPage,
  });
}

/** Ҳамаи касбҳо барои интихобкунандаҳо (бе саҳифабандии UI). */
export function useAllTrades(enabled = true): WorkforceQueryState<Paginated<Trade>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<Trade>>(
    () => client.workforce.trades.list({ page_size: NESTED_PAGE_SIZE }),
    { deps: [], enabled }
  );
}

/** Ҳамаи навъҳои сертификат барои филтр/интихобкунанда. */
export function useAllCertificationTypes(
  enabled = true
): WorkforceQueryState<Paginated<CertificationType>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<CertificationType>>(
    () => client.workforce.certificationTypes.list({ page_size: NESTED_PAGE_SIZE }),
    { deps: [], enabled }
  );
}

/**
 * Лоиҳаҳо барои интихобкунандаи диалог.
 *
 * Ин луғати Phase 1 аст, на домени workforce — бинобар ин методи РЕШАГИИ
 * `client.projects()` даъват мешавад. Дархост танҳо ҳангоми кушода будани
 * диалог меравад (`enabled`), то реестрҳо онро бесабаб накашанд.
 */
export function useProjectOptions(enabled: boolean): WorkforceQueryState<Paginated<Project>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<Project>>(
    () => client.projects({ page_size: NESTED_PAGE_SIZE, ordering: "name" }),
    { deps: [], enabled }
  );
}

/** Ҳамаи навъҳои ҳуҷҷат барои филтр/интихобкунанда. */
export function useAllDocumentTypes(
  enabled = true
): WorkforceQueryState<Paginated<WorkerDocumentType>> {
  const { client } = useAuth();
  return useWorkforceQuery<Paginated<WorkerDocumentType>>(
    () => client.workforce.workerDocumentTypes.list({ page_size: NESTED_PAGE_SIZE }),
    { deps: [], enabled }
  );
}

// =============================================================================
// 5. Сертификатҳо ва ҳуҷҷатҳо (реестрҳои умумӣ, 8.2/8.8)
// =============================================================================

export function useCertificationList(
  overrides: Partial<CertificationFilterValues> = {}
): WorkforceListState<WorkerCertification, CertificationFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: CertificationFilterValues & { page: number; page_size: number }) =>
      client.workforce.workerCertifications.list(toQuery(params)),
    [client]
  );
  return useWorkforceList<WorkerCertification, CertificationFilterValues>({
    defaults: { ...CERTIFICATION_FILTER_DEFAULTS, ...overrides },
    fetch: fetchPage,
  });
}

export function useDocumentList(
  overrides: Partial<DocumentFilterValues> = {}
): WorkforceListState<WorkerDocument, DocumentFilterValues> {
  const { client } = useAuth();
  const fetchPage = useCallback(
    (params: DocumentFilterValues & { page: number; page_size: number }) =>
      client.workforce.workerDocuments.list(toQuery(params)),
    [client]
  );
  return useWorkforceList<WorkerDocument, DocumentFilterValues>({
    defaults: { ...DOCUMENT_FILTER_DEFAULTS, ...overrides },
    fetch: fetchPage,
  });
}

// =============================================================================
// 6. Харитаҳои ном (ID -> матн) барои ҷадвалҳо
// =============================================================================

/** `Map<id, label>` аз ҷавоби саҳифабандишуда; барои сутунҳои истинодӣ. */
export function labelMap<T extends { id: string }>(
  data: Paginated<T> | null,
  label: (item: T) => string
): ReadonlyMap<string, string> {
  const map = new Map<string, string>();
  for (const item of data?.results ?? []) map.set(item.id, label(item));
  return map;
}

/** Аъзои ФАЪОЛи даста (бе `left_at`). */
export function activeMembers(team: WorkTeam | null): WorkTeamMember[] {
  return (team?.members ?? []).filter((member) => member.left_at === null);
}

/** Аъзои СОБИҚи даста (бо `left_at`). */
export function formerMembers(team: WorkTeam | null): WorkTeamMember[] {
  return (team?.members ?? []).filter((member) => member.left_at !== null);
}
