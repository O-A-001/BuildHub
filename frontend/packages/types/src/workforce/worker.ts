// Феҳристи кормандон (Phase 8.1 — Workers & People Directory).
//
// Сарчашма: `apps/workforce/serializers_worker.py` + `models_worker.py`.
//
// *** PII ***
// `personal_phone`/`personal_email` бе `workforce.view_sensitive` маскшуда
// (`****XXXX`), `date_of_birth` -> `null`, `addresses`/`emergency_contacts`
// -> рӯйхати ХОЛӢ. Худи ресурсҳои `worker-addresses/` ва
// `worker-emergency-contacts/` ҲАТТО барои list `view_sensitive` мехоҳанд.

import type {
  ISODate,
  MaskableString,
  UUID,
  WorkforceAuditFields,
  WorkforceListParams,
} from "./common";

// --- Enum-ҳо (аз `WorkerProfile.*` TextChoices) -------------------------------

export type WorkerStatus =
  | "draft"
  | "active"
  | "on_leave"
  | "suspended"
  | "inactive"
  | "terminated"
  | "archived";

export const WORKER_STATUSES = [
  "draft",
  "active",
  "on_leave",
  "suspended",
  "inactive",
  "terminated",
  "archived",
] as const satisfies readonly WorkerStatus[];

export type EmploymentType =
  | "employee"
  | "temporary_worker"
  | "contract_worker"
  | "subcontractor_worker"
  | "consultant"
  | "intern"
  | "other";

export const EMPLOYMENT_TYPES = [
  "employee",
  "temporary_worker",
  "contract_worker",
  "subcontractor_worker",
  "consultant",
  "intern",
  "other",
] as const satisfies readonly EmploymentType[];

export type WorkerGender = "male" | "female" | "unspecified";

export const WORKER_GENDERS = [
  "male",
  "female",
  "unspecified",
] as const satisfies readonly WorkerGender[];

// --- Суроға ва контакти фавқулодда (PII-и пурра) ------------------------------

/** `WorkerAddressSerializer` — танҳо бо `view_sensitive` хонда мешавад. */
export interface WorkerAddress extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  country: string;
  region: string;
  city: string;
  district: string;
  address_line: string;
}

/** Бадани навиштани суроға (`create`/`update`). */
export interface WorkerAddressWriteBody {
  worker?: UUID;
  country?: string;
  region?: string;
  city?: string;
  district?: string;
  address_line?: string;
}

/** `WorkerEmergencyContactSerializer` — танҳо бо `view_sensitive`. */
export interface WorkerEmergencyContact extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  name: string;
  relation: string;
  phone: string;
}

export interface WorkerEmergencyContactWriteBody {
  worker?: UUID;
  name?: string;
  relation?: string;
  phone?: string;
}

// --- Корманд ------------------------------------------------------------------

/**
 * `WorkerSerializer` — намоиши пурраи корманд.
 *
 * Бе `view_sensitive`: `personal_phone`/`personal_email` маскшуда,
 * `date_of_birth` = `null`, `addresses`/`emergency_contacts` = `[]`.
 */
export interface Worker extends WorkforceAuditFields {
  id: UUID;
  /** Autogen `WRK-000001`; пас аз сохтан IMMUTABLE. */
  worker_number: string;
  user: UUID | null;
  first_name: string;
  last_name: string;
  middle_name: string;
  display_name: string;
  photo: UUID | null;
  work_phone: string;
  /** PII — маскшуда бе `view_sensitive`. */
  personal_phone: MaskableString;
  work_email: string;
  /** PII — маскшуда бе `view_sensitive`. */
  personal_email: MaskableString;
  /** PII — `null` бе `view_sensitive`. */
  date_of_birth: ISODate | null;
  gender: WorkerGender;
  employment_type: EmploymentType;
  /** Танҳо аз action-ҳои гузариш тағйир меёбад. */
  status: WorkerStatus;
  hire_date: ISODate | null;
  end_date: ISODate | null;
  primary_branch: UUID | null;
  primary_trade: UUID | null;
  notes: string;
  /** ХОЛӢ бе `view_sensitive`. */
  addresses: WorkerAddress[];
  /** ХОЛӢ бе `view_sensitive`. */
  emergency_contacts: WorkerEmergencyContact[];
  created_by: UUID | null;
  updated_by: UUID | null;
}

/**
 * `WorkerWriteSerializer` — сохтан/навсозӣ.
 *
 * `worker_number` ва `status` ҚАСДАН нестанд: рақам autogen ва immutable,
 * ҳолат танҳо аз action-ҳои гузариш.
 */
export interface WorkerWriteBody {
  user?: UUID | null;
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  display_name?: string;
  photo?: UUID | null;
  work_phone?: string;
  personal_phone?: string;
  work_email?: string;
  personal_email?: string;
  date_of_birth?: ISODate | null;
  gender?: WorkerGender;
  employment_type?: EmploymentType;
  hire_date?: ISODate | null;
  end_date?: ISODate | null;
  primary_branch?: UUID | null;
  primary_trade?: UUID | null;
  notes?: string;
}

/** Бадани `POST workers/` — ном/насаб ҳатмист (модел blank надорад). */
export interface WorkerCreateBody extends WorkerWriteBody {
  first_name: string;
  last_name: string;
}

/** Филтрҳои `GET workers/` (`filterset_fields` + params-и умумӣ). */
export type WorkerFilters = WorkforceListParams & {
  status?: WorkerStatus;
  employment_type?: EmploymentType;
  primary_branch?: UUID;
  include_archived?: boolean;
};

/** Филтрҳои сатрҳои тобеи PII (`worker-addresses/`, `worker-emergency-contacts/`). */
export type WorkerChildFilters = WorkforceListParams & {
  worker?: UUID;
};
