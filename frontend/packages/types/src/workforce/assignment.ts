// Таъиноти корманд ва даста ба лоиҳа/объект (Phase 8.4 — Assignments).
//
// Сарчашма: `apps/workforce/serializers_assignment.py` +
// `models_assignment.py` + `views_assignment.py` (roster).
//
// *** СТATUS НАВИШТА НАМЕШАВАД ***
// Ҳолат танҳо аз action-ҳо (activate/pause/resume/complete/cancel) тағйир
// меёбад; матритсаи гузариш дар қабати service-и backend аст.

import type { ISODate, UUID, WorkforceAuditFields, WorkforceListParams } from "./common";

// --- Enum-ҳо ------------------------------------------------------------------

/** `AssignmentStatus` — барои ҳам worker ва ҳам team assignment. */
export type AssignmentStatus = "planned" | "active" | "paused" | "completed" | "cancelled";

export const ASSIGNMENT_STATUSES = [
  "planned",
  "active",
  "paused",
  "completed",
  "cancelled",
] as const satisfies readonly AssignmentStatus[];

// --- Таъиноти корманд ---------------------------------------------------------

/** `WorkerAssignmentSerializer`. */
export interface WorkerAssignment extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  worker_display: string;
  worker_number: string;
  project: UUID;
  /** `project.name` — ҷадвал номи лоиҳаро нишон медиҳад, на UUID. */
  project_name: string;
  building: UUID | null;
  wbs_node: UUID | null;
  task: UUID | null;
  location: UUID | null;
  trade: UUID | null;
  trade_code: string | null;
  start_date: ISODate;
  end_date: ISODate | null;
  supervisor: UUID | null;
  status: AssignmentStatus;
  /**
   * `null` = таъиноти соатбайъ — дар ҳисоби иқтидор (қоидаи «ҷамъ <= 100»)
   * умуман иштирок намекунад. 0 иҷозат нест (CheckConstraint: 1..100).
   */
  allocation_percent: number | null;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `WorkerAssignmentWriteSerializer` — `status` ҚАСДАН нест. */
export interface WorkerAssignmentWriteBody {
  worker?: UUID;
  project?: UUID;
  building?: UUID | null;
  wbs_node?: UUID | null;
  task?: UUID | null;
  location?: UUID | null;
  trade?: UUID | null;
  start_date?: ISODate;
  end_date?: ISODate | null;
  supervisor?: UUID | null;
  allocation_percent?: number | null;
}

/** Бадани `POST worker-assignments/`. */
export interface WorkerAssignmentCreateBody extends WorkerAssignmentWriteBody {
  worker: UUID;
  project: UUID;
  start_date: ISODate;
}

export type WorkerAssignmentFilters = WorkforceListParams & {
  status?: AssignmentStatus;
  worker?: UUID;
  project?: UUID;
  building?: UUID;
  task?: UUID;
  trade?: UUID;
  supervisor?: UUID;
};

// --- Таъиноти даста -----------------------------------------------------------

/** `TeamAssignmentSerializer`. */
export interface TeamAssignment extends WorkforceAuditFields {
  id: UUID;
  team: UUID;
  team_code: string;
  team_name: string;
  project: UUID;
  /** `project.name` — ҷадвал номи лоиҳаро нишон медиҳад, на UUID. */
  project_name: string;
  building: UUID | null;
  wbs_node: UUID | null;
  task: UUID | null;
  start_date: ISODate;
  end_date: ISODate | null;
  status: AssignmentStatus;
  /** Рӯйхати `worker_id`-ҳо дар ЛАҲЗАИ фаъолсозӣ — далели таърихӣ. */
  members_snapshot: UUID[];
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `TeamAssignmentWriteSerializer` — `status`/`members_snapshot` танҳо аз action-ҳо. */
export interface TeamAssignmentWriteBody {
  team?: UUID;
  project?: UUID;
  building?: UUID | null;
  wbs_node?: UUID | null;
  task?: UUID | null;
  start_date?: ISODate;
  end_date?: ISODate | null;
}

/** Бадани `POST team-assignments/`. */
export interface TeamAssignmentCreateBody extends TeamAssignmentWriteBody {
  team: UUID;
  project: UUID;
  start_date: ISODate;
}

export type TeamAssignmentFilters = WorkforceListParams & {
  status?: AssignmentStatus;
  team?: UUID;
  project?: UUID;
  building?: UUID;
  task?: UUID;
};

// --- Roster-и лоиҳа (роҳи СОБИТ) ----------------------------------------------

/**
 * Ҷавоби `GET projects/{project_id}/roster/` — ҳайати ФАЪОЛи лоиҳа.
 *
 * ID-и лоиҳаи бегона/носанҷида 404 мегирад (tenant isolation), на рӯйхати
 * холии гумроҳкунанда.
 */
export interface ProjectRoster {
  project_id: UUID;
  workers: WorkerAssignment[];
  teams: TeamAssignment[];
}
