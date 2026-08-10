// API-и 8.4 — `worker-assignments/`, `team-assignments/` ва роҳи СОБИТи
// `projects/{id}/roster/`.

import type {
  Paginated,
  ProjectRoster,
  TeamAssignment,
  TeamAssignmentCreateBody,
  TeamAssignmentFilters,
  TeamAssignmentWriteBody,
  UUID,
  WorkerAssignment,
  WorkerAssignmentCreateBody,
  WorkerAssignmentFilters,
  WorkerAssignmentWriteBody,
  WorkforceTransitionBody,
} from "@buildhub/types";
import { WORKFORCE_ROOT, type WorkforceHttp } from "./http";

const WORKER_ASSIGNMENTS = `${WORKFORCE_ROOT}worker-assignments/`;
const TEAM_ASSIGNMENTS = `${WORKFORCE_ROOT}team-assignments/`;

export function createWorkerAssignmentsApi(http: WorkforceHttp) {
  return {
    list(params?: WorkerAssignmentFilters): Promise<Paginated<WorkerAssignment>> {
      return http.getList<WorkerAssignment>(WORKER_ASSIGNMENTS, { ...params });
    },

    get(id: UUID): Promise<WorkerAssignment> {
      return http.get<WorkerAssignment>(`${WORKER_ASSIGNMENTS}${id}/`);
    },

    /** Ҳадафҳо (building/wbs/task/location) бояд ҳамон лоиҳа бошанд — 422. */
    create(body: WorkerAssignmentCreateBody): Promise<WorkerAssignment> {
      return http.post<WorkerAssignment>(WORKER_ASSIGNMENTS, body);
    },

    update(
      id: UUID,
      body: WorkerAssignmentWriteBody,
      expectedVersion: number
    ): Promise<WorkerAssignment> {
      return http.patch<WorkerAssignment>(
        `${WORKER_ASSIGNMENTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${WORKER_ASSIGNMENTS}${id}/`, http.withVersion({}, expectedVersion));
    },

    // --- гузаришҳо: иқтидор ва тахассус маҳз дар activate санҷида мешаванд ----
    activate(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkerAssignment> {
      return http.post<WorkerAssignment>(
        `${WORKER_ASSIGNMENTS}${id}/activate/`,
        http.withVersion(body, expectedVersion)
      );
    },

    pause(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkerAssignment> {
      return http.post<WorkerAssignment>(
        `${WORKER_ASSIGNMENTS}${id}/pause/`,
        http.withVersion(body, expectedVersion)
      );
    },

    resume(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkerAssignment> {
      return http.post<WorkerAssignment>(
        `${WORKER_ASSIGNMENTS}${id}/resume/`,
        http.withVersion(body, expectedVersion)
      );
    },

    complete(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkerAssignment> {
      return http.post<WorkerAssignment>(
        `${WORKER_ASSIGNMENTS}${id}/complete/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkerAssignment> {
      return http.post<WorkerAssignment>(
        `${WORKER_ASSIGNMENTS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createTeamAssignmentsApi(http: WorkforceHttp) {
  return {
    list(params?: TeamAssignmentFilters): Promise<Paginated<TeamAssignment>> {
      return http.getList<TeamAssignment>(TEAM_ASSIGNMENTS, { ...params });
    },

    get(id: UUID): Promise<TeamAssignment> {
      return http.get<TeamAssignment>(`${TEAM_ASSIGNMENTS}${id}/`);
    },

    create(body: TeamAssignmentCreateBody): Promise<TeamAssignment> {
      return http.post<TeamAssignment>(TEAM_ASSIGNMENTS, body);
    },

    update(
      id: UUID,
      body: TeamAssignmentWriteBody,
      expectedVersion: number
    ): Promise<TeamAssignment> {
      return http.patch<TeamAssignment>(
        `${TEAM_ASSIGNMENTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${TEAM_ASSIGNMENTS}${id}/`, http.withVersion({}, expectedVersion));
    },

    /**
     * Фаъолсозӣ: барои ҳар узви фаъол WorkerAssignment месозад ва
     * `members_snapshot`-ро сабт мекунад (далели таърихӣ).
     */
    activate(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<TeamAssignment> {
      return http.post<TeamAssignment>(
        `${TEAM_ASSIGNMENTS}${id}/activate/`,
        http.withVersion(body, expectedVersion)
      );
    },

    complete(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<TeamAssignment> {
      return http.post<TeamAssignment>(
        `${TEAM_ASSIGNMENTS}${id}/complete/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<TeamAssignment> {
      return http.post<TeamAssignment>(
        `${TEAM_ASSIGNMENTS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // `pause`/`resume` ҚАСДАН НЕСТАНД: `TeamAssignmentViewSet` танҳо
    // activate/complete/cancel дорад — таваққуф сатҳи узви инфиродист.
  };
}

/** Роҳи СОБИТ: ҳайати фаъоли лоиҳа (таъиноти ACTIVE + дастаҳо). */
export function createProjectRosterApi(http: WorkforceHttp) {
  return {
    /** ID-и лоиҳаи бегона 404 мегирад — на рӯйхати холии гумроҳкунанда. */
    get(projectId: UUID): Promise<ProjectRoster> {
      return http.get<ProjectRoster>(`${WORKFORCE_ROOT}projects/${projectId}/roster/`);
    },
  };
}

export type WorkerAssignmentsApi = ReturnType<typeof createWorkerAssignmentsApi>;
export type TeamAssignmentsApi = ReturnType<typeof createTeamAssignmentsApi>;
export type ProjectRosterApi = ReturnType<typeof createProjectRosterApi>;
