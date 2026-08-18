// Пудратчиён, дастаҳо ва бригадаҳо (Phase 8.3 — Contractors & Teams).
//
// Сарчашма: `apps/workforce/serializers_org.py` + `models_org.py`.
//
// *** СТATUS/LEADER НАВИШТА НАМЕШАВАНД ***
// Ҳолати пудратчӣ танҳо аз action-ҳои гузариш, `leader`-и даста танҳо аз
// action-и `set-leader`. Узвият танҳо аз `add-member`/`remove-member` —
// таърих бо `left_at` нигоҳ дошта мешавад, на бо ҳазф.

import type {
  ISODate,
  MaskableString,
  UUID,
  WorkforceAuditFields,
  WorkforceListParams,
} from "./common";

// --- Enum-ҳо ------------------------------------------------------------------

/** `WorkforceContractor.Status`. */
export type ContractorStatus =
  | "draft"
  | "approved"
  | "active"
  | "suspended"
  | "blocked"
  | "archived";

export const CONTRACTOR_STATUSES = [
  "draft",
  "approved",
  "active",
  "suspended",
  "blocked",
  "archived",
] as const satisfies readonly ContractorStatus[];

/** `WorkTeam.TeamType`. */
export type WorkTeamType =
  | "brigade"
  | "crew"
  | "engineering_team"
  | "inspection_team"
  | "maintenance_team"
  | "other";

export const WORK_TEAM_TYPES = [
  "brigade",
  "crew",
  "engineering_team",
  "inspection_team",
  "maintenance_team",
  "other",
] as const satisfies readonly WorkTeamType[];

/** `WorkTeam.Status` — матритса надорад, вале танҳо аз write serializer. */
export type WorkTeamStatus = "active" | "inactive" | "archived";

export const WORK_TEAM_STATUSES = [
  "active",
  "inactive",
  "archived",
] as const satisfies readonly WorkTeamStatus[];

/** `WorkTeamMember.Role`. */
export type WorkTeamMemberRole = "member" | "leader" | "deputy";

export const WORK_TEAM_MEMBER_ROLES = [
  "member",
  "leader",
  "deputy",
] as const satisfies readonly WorkTeamMemberRole[];

// --- Пудратчӣ -----------------------------------------------------------------

/** `WorkforceContractorSerializer`; `contact_phone` маскшуда бе `view_sensitive`. */
export interface WorkforceContractor extends WorkforceAuditFields {
  id: UUID;
  /** Link ба Supplier-и procurement, на дубликат; `null` = танҳо-workforce. */
  supplier: UUID | null;
  name: string;
  code: string;
  /** Танҳо аз action-ҳои approve/activate/suspend/block/archive. */
  status: ContractorStatus;
  specialization: string;
  contact_name: string;
  /** PII-и сабук — маскшуда бе `view_sensitive`. */
  contact_phone: MaskableString;
  insurance_expiry: ISODate | null;
  notes: string;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `WorkforceContractorWriteSerializer` — `status` ҚАСДАН нест. */
export interface WorkforceContractorWriteBody {
  supplier?: UUID | null;
  name?: string;
  code?: string;
  specialization?: string;
  contact_name?: string;
  contact_phone?: string;
  insurance_expiry?: ISODate | null;
  notes?: string;
}

/** Бадани `POST contractors/` — ном ва код ҳатмист. */
export interface WorkforceContractorCreateBody extends WorkforceContractorWriteBody {
  name: string;
  code: string;
}

export type WorkforceContractorFilters = WorkforceListParams & {
  status?: ContractorStatus;
  supplier?: UUID;
  include_archived?: boolean;
};

// --- Пайванди корманд ба пудратчӣ ---------------------------------------------

/** `ContractorWorkerLinkSerializer` — сатри таърихӣ (`ended_at` = хуруҷ). */
export interface ContractorWorkerLink extends WorkforceAuditFields {
  id: UUID;
  contractor: UUID;
  worker: UUID;
  /** `worker.display_name` — сутуни «корманд» номро нишон медиҳад, на UUID. */
  worker_display: string;
  started_at: ISODate;
  ended_at: ISODate | null;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `ContractorWorkerLinkCreateSerializer` — аз service (blocked + дубликат). */
export interface ContractorWorkerLinkCreateBody {
  contractor: UUID;
  worker: UUID;
  started_at?: ISODate | null;
}

/** `ContractorWorkerLinkEndSerializer` БЕ `expected_version` (клиент меафзояд). */
export interface ContractorWorkerLinkEndBody {
  ended_at?: ISODate | null;
}

export type ContractorWorkerLinkFilters = WorkforceListParams & {
  contractor?: UUID;
  worker?: UUID;
};

// --- Даста --------------------------------------------------------------------

/** `WorkTeamMemberSerializer`. */
export interface WorkTeamMember extends WorkforceAuditFields {
  id: UUID;
  team: UUID;
  worker: UUID;
  worker_display: string;
  role: WorkTeamMemberRole;
  joined_at: ISODate;
  left_at: ISODate | null;
  is_primary: boolean;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `WorkTeamMemberUpdateSerializer` — танҳо `role` ва `is_primary`. */
export interface WorkTeamMemberUpdateBody {
  role?: WorkTeamMemberRole;
  is_primary?: boolean;
}

export type WorkTeamMemberFilters = WorkforceListParams & {
  team?: UUID;
  worker?: UUID;
  role?: WorkTeamMemberRole;
  is_primary?: boolean;
};

/** `WorkTeamSerializer` — бо рӯйхати пурраи узвият. */
export interface WorkTeam extends WorkforceAuditFields {
  id: UUID;
  project: UUID | null;
  name: string;
  code: string;
  team_type: WorkTeamType;
  /** Танҳо аз action-и `set-leader` (инвариант: узви фаъол). */
  leader: UUID | null;
  status: WorkTeamStatus;
  members: WorkTeamMember[];
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `WorkTeamWriteSerializer` — `leader` ҚАСДАН нест. */
export interface WorkTeamWriteBody {
  project?: UUID | null;
  name?: string;
  code?: string;
  team_type?: WorkTeamType;
  status?: WorkTeamStatus;
}

/** Бадани `POST teams/`. */
export interface WorkTeamCreateBody extends WorkTeamWriteBody {
  name: string;
  code: string;
}

/** `TeamSetLeaderSerializer` БЕ `expected_version`. */
export interface TeamSetLeaderBody {
  worker: UUID;
}

/** `TeamAddMemberSerializer` БЕ `expected_version`. */
export interface TeamAddMemberBody {
  worker: UUID;
  role?: WorkTeamMemberRole;
  joined_at?: ISODate | null;
  is_primary?: boolean;
}

/** `TeamRemoveMemberSerializer` БЕ `expected_version`. */
export interface TeamRemoveMemberBody {
  worker: UUID;
  left_at?: ISODate | null;
}

export type WorkTeamFilters = WorkforceListParams & {
  status?: WorkTeamStatus;
  team_type?: WorkTeamType;
  project?: UUID;
};
