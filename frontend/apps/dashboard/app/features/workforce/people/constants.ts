// Доимиҳои workspace-и ОДАМОН (Phase 8.1–8.3): кормандон, тахассус,
// пудратчиён, дастаҳо, ҳуҷҷатҳо.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо
// қиматҳои собит, то ҳам саҳифа ва ҳам тест онро бе дарахти React ворид
// кунанд.

import type {
  ContractorStatus,
  WorkerStatus,
  WorkforcePermission,
} from "@buildhub/types";

// =============================================================================
// 1. Иҷозатҳо (аз `apps/permissions/constants.py`)
// =============================================================================

export const WORKFORCE_PERMISSIONS = {
  view: "workforce.view",
  viewSensitive: "workforce.view_sensitive",
  manage: "workforce.manage",
  manageEmployment: "workforce.manage_employment",
  manageSkills: "workforce.manage_skills",
  verifyCertification: "workforce.verify_certification",
  manageContractors: "workforce.manage_contractors",
  manageTeams: "workforce.manage_teams",
  manageDocuments: "workforce.manage_documents",
  verifyDocuments: "workforce.verify_documents",
  export: "workforce.export",
} as const satisfies Record<string, WorkforcePermission>;

// =============================================================================
// 2. Роҳҳо (§21) — ҳар истиноди UI аз ҳамин ҷо меояд
// =============================================================================

export const workforcePeopleRoutes = {
  home: "/workforce/workers",
  workers: "/workforce/workers",
  workerNew: "/workforce/workers/new",
  worker: (id: string): string => `/workforce/workers/${id}`,
  workerTab: (id: string, tab: string): string => `/workforce/workers/${id}?tab=${tab}`,
  contractors: "/workforce/contractors",
  contractor: (id: string): string => `/workforce/contractors/${id}`,
  teams: "/workforce/teams",
  teamNew: "/workforce/teams/new",
  team: (id: string): string => `/workforce/teams/${id}`,
  trades: "/workforce/trades",
  skills: "/workforce/skills",
  certifications: "/workforce/certifications",
  certificationsExpiring: "/workforce/certifications/expiring",
  documents: "/workforce/documents",
  documentsExpiring: "/workforce/documents/expiring",
} as const;

// =============================================================================
// 3. Namespace-ҳои i18n барои нишонаҳо
// =============================================================================

export const WORKFORCE_NAMESPACES = {
  workerStatus: "workforce.workerStatus",
  employmentType: "workforce.employmentType",
  gender: "workforce.gender",
  skillLevel: "workforce.skillLevel",
  certificationStatus: "workforce.certificationStatus",
  contractorStatus: "workforce.contractorStatus",
  teamType: "workforce.teamType",
  teamStatus: "workforce.teamStatus",
  teamRole: "workforce.teamRole",
  assignmentStatus: "workforce.assignmentStatus",
  attendanceStatus: "workforce.attendanceStatus",
  timesheetStatus: "workforce.timesheetStatus",
  leaveStatus: "workforce.leaveStatus",
  documentStatus: "workforce.documentStatus",
  inductionType: "workforce.inductionType",
} as const;

/** Марзи «ба қарибӣ мегузарад» — рӯзҳо; ҳамон const-и backend. */
export const EXPIRING_WITHIN_DAYS = 30;

// =============================================================================
// 4. Пешфарзи филтрҳо (номҳо АЙНАН аз `filterset_fields`-и backend)
// =============================================================================
//
// ҚОИДА: ҳар филтр пешфарзи ХОЛӢ (`""`) дорад, то `useQueryState` онро аз URL
// ҳазф кунад. `ordering` қасдан фиристода намешавад — пешфарзи худи ViewSet
// амал мекунад.

/** `WorkerViewSet.filterset_fields` + `include_archived`. */
export const WORKER_FILTER_DEFAULTS = {
  search: "",
  status: "",
  employment_type: "",
  primary_branch: "",
  include_archived: "",
};
export type WorkerFilterValues = typeof WORKER_FILTER_DEFAULTS;

/** `WorkforceContractorViewSet.filterset_fields`. */
export const CONTRACTOR_FILTER_DEFAULTS = {
  search: "",
  status: "",
  supplier: "",
  include_archived: "",
};
export type ContractorFilterValues = typeof CONTRACTOR_FILTER_DEFAULTS;

/** `WorkTeamViewSet.filterset_fields`. */
export const TEAM_FILTER_DEFAULTS = {
  search: "",
  status: "",
  team_type: "",
  project: "",
};
export type TeamFilterValues = typeof TEAM_FILTER_DEFAULTS;

/** `TradeViewSet` — танҳо ҷустуҷӯ. */
export const TRADE_FILTER_DEFAULTS = {
  search: "",
};
export type TradeFilterValues = typeof TRADE_FILTER_DEFAULTS;

/** `SkillViewSet.filterset_fields`. */
export const SKILL_FILTER_DEFAULTS = {
  search: "",
  trade: "",
};
export type SkillFilterValues = typeof SKILL_FILTER_DEFAULTS;

/** `WorkerCertificationViewSet` — `status`/`expiring_within` деривативии сервер. */
export const CERTIFICATION_FILTER_DEFAULTS = {
  search: "",
  worker: "",
  certification_type: "",
  status: "",
  expiring_within: "",
};
export type CertificationFilterValues = typeof CERTIFICATION_FILTER_DEFAULTS;

/** `WorkerDocumentViewSet` — `status`/`expiring_within` деривативии сервер. */
export const DOCUMENT_FILTER_DEFAULTS = {
  search: "",
  worker: "",
  document_type: "",
  status: "",
  expiring_within: "",
};
export type DocumentFilterValues = typeof DOCUMENT_FILTER_DEFAULTS;

/**
 * Филтрҳои холиро аз дархост мепартояд ва сатрҳои boolean/adad-ро табдил
 * медиҳад — `?status=` (холӣ) набояд ба сервер равад.
 */
export function toQuery(
  params: Record<string, unknown>,
  booleanKeys: readonly string[] = ["include_archived", "verified", "revoked", "is_primary"],
  numberKeys: readonly string[] = ["expiring_within", "page", "page_size"]
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (booleanKeys.includes(key)) {
      if (value === "true" || value === true) result[key] = true;
      else if (value === "false" || value === false) result[key] = false;
      continue;
    }
    if (numberKeys.includes(key)) {
      const parsed = typeof value === "number" ? value : Number.parseInt(String(value), 10);
      if (Number.isFinite(parsed)) result[key] = parsed;
      continue;
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      result[key] = value;
    }
  }
  return result;
}

// =============================================================================
// 5. Амалҳои иҷозатдодашуда: status + permission -> тугмаҳо
// =============================================================================
//
// Backend endpoint-и `allowed-actions` НАДОРАД, бинобар ин матритсаи гузаришҳо
// ин ҷо АЙНАН аз қабати service-и backend навишта шудааст
// (`services_worker.TRANSITIONS`/`REASON_REQUIRED`,
// `services_org.CONTRACTOR_TRANSITIONS`/`CONTRACTOR_REASON_REQUIRED`), ва
// иҷозати ҳар амал аз `required_permissions`-и view гирифта шудааст.
//
// Ин танҳо ГЕЙТИ UI аст: қарори ниҳоӣ аз они сервер аст ва ҷавоби 422/403
// дар саҳифа graceful нишон дода мешавад.

export interface WorkforceActionSpec<TAction extends string> {
  /** Номи амал — айнан номи методи api-client. */
  action: TAction;
  /** Калиди i18n-и тугма. */
  labelKey: string;
  /** Иҷозати лозима барои нишон додани тугма. */
  permission: WorkforcePermission;
  /** Амали бебозгашт — диалог огоҳии сурх мегирад. */
  danger?: boolean;
  /** Майдони сабаб дар диалог ҲАТМӢ бошад (`REASON_REQUIRED`-и backend). */
  requiresReason?: boolean;
}

// --- корманд -----------------------------------------------------------------

export type WorkerAction = "activate" | "suspend" | "terminate" | "archive" | "restore";

const WORKER_ACTION_SPECS: Record<WorkerAction, WorkforceActionSpec<WorkerAction>> = {
  activate: {
    action: "activate",
    labelKey: "workforce.common.action.activate",
    permission: WORKFORCE_PERMISSIONS.manage,
  },
  // Сабаб ҲАТМист (`REASON_REQUIRED` дар service) — бе он 400/422 меояд.
  suspend: {
    action: "suspend",
    labelKey: "workforce.common.action.suspend",
    permission: WORKFORCE_PERMISSIONS.manage,
    requiresReason: true,
  },
  terminate: {
    action: "terminate",
    labelKey: "workforce.common.action.terminate",
    permission: WORKFORCE_PERMISSIONS.manage,
    danger: true,
    requiresReason: true,
  },
  archive: {
    action: "archive",
    labelKey: "workforce.common.action.archive",
    permission: WORKFORCE_PERMISSIONS.manage,
  },
  restore: {
    action: "restore",
    labelKey: "workforce.common.action.restore",
    permission: WORKFORCE_PERMISSIONS.manage,
  },
};

/**
 * `services_worker.TRANSITIONS`, вале танҳо гузаришҳое, ки ACTION-и API
 * доранд: `on_leave` аз тасдиқи рухсатӣ меояд ва `inactive` ҳолати
 * автоматист — тугмаи дастӣ надоранд.
 */
const WORKER_TRANSITIONS: Record<WorkerStatus, readonly WorkerAction[]> = {
  draft: ["activate"],
  active: ["suspend", "terminate"],
  on_leave: ["activate"],
  suspended: ["activate", "terminate"],
  inactive: ["activate", "archive"],
  terminated: ["archive"],
  archived: ["restore"],
};

export function workerActionsFor(
  status: WorkerStatus,
  hasPermission: (code: string) => boolean
): WorkforceActionSpec<WorkerAction>[] {
  return (WORKER_TRANSITIONS[status] ?? [])
    .map((action) => WORKER_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}

// --- пудратчӣ ----------------------------------------------------------------

export type ContractorAction = "approve" | "activate" | "suspend" | "block" | "archive";

const CONTRACTOR_ACTION_SPECS: Record<ContractorAction, WorkforceActionSpec<ContractorAction>> = {
  approve: {
    action: "approve",
    labelKey: "workforce.common.action.approve",
    permission: WORKFORCE_PERMISSIONS.manageContractors,
  },
  activate: {
    action: "activate",
    labelKey: "workforce.common.action.activate",
    permission: WORKFORCE_PERMISSIONS.manageContractors,
  },
  suspend: {
    action: "suspend",
    labelKey: "workforce.common.action.suspend",
    permission: WORKFORCE_PERMISSIONS.manageContractors,
    requiresReason: true,
  },
  // Пудратчии блокшуда таъиноти нав намегирад — амали ҷиддист.
  block: {
    action: "block",
    labelKey: "workforce.common.action.block",
    permission: WORKFORCE_PERMISSIONS.manageContractors,
    danger: true,
    requiresReason: true,
  },
  archive: {
    action: "archive",
    labelKey: "workforce.common.action.archive",
    permission: WORKFORCE_PERMISSIONS.manageContractors,
  },
};

/** `services_org.CONTRACTOR_TRANSITIONS`. */
const CONTRACTOR_TRANSITIONS: Record<ContractorStatus, readonly ContractorAction[]> = {
  draft: ["approve", "block", "archive"],
  approved: ["activate", "suspend", "block"],
  active: ["suspend", "block"],
  suspended: ["activate", "block", "archive"],
  blocked: ["archive"],
  archived: [],
};

export function contractorActionsFor(
  status: ContractorStatus,
  hasPermission: (code: string) => boolean
): WorkforceActionSpec<ContractorAction>[] {
  return (CONTRACTOR_TRANSITIONS[status] ?? [])
    .map((action) => CONTRACTOR_ACTION_SPECS[action])
    .filter((spec) => hasPermission(spec.permission));
}
