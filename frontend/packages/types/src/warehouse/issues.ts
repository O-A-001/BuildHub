// Додан/истеъмол/баргардонӣ/партови мавод (Phase 6.7).
//
// САРЧАШМА: `backend/apps/warehouse/serializers_issues.py` ва
// `models_issues.py`. Ҳуҷҷатҳо пас аз сохтан танҳо бо АМАЛҲО тағйир
// меёбанд — serializer-и update нест, бинобар ин Body-и update ҳам нест.

import type {
  DecimalString,
  ISODateTime,
  UUID,
  WarehouseListParams,
  WarehouseRowVersionFields,
} from "./common";

// --- Enum-ҳо (аз `models_issues.py`) -----------------------------------------

/** `MaterialIssue.Status`. */
export const MATERIAL_ISSUE_STATUSES = [
  "draft",
  "requested",
  "approved",
  "issued",
  "partially_returned",
  "closed",
  "cancelled",
] as const;
export type MaterialIssueStatus = (typeof MATERIAL_ISSUE_STATUSES)[number];

/** `MaterialConsumption.Status`. */
export const MATERIAL_CONSUMPTION_STATUSES = ["draft", "submitted", "approved"] as const;
export type MaterialConsumptionStatus = (typeof MATERIAL_CONSUMPTION_STATUSES)[number];

/** `MaterialReturn.Status`. */
export const MATERIAL_RETURN_STATUSES = ["draft", "approved", "received", "cancelled"] as const;
export type MaterialReturnStatus = (typeof MATERIAL_RETURN_STATUSES)[number];

/** `MaterialReturn.Condition`. */
export const MATERIAL_RETURN_CONDITIONS = ["ok", "damaged"] as const;
export type MaterialReturnCondition = (typeof MATERIAL_RETURN_CONDITIONS)[number];

/** `MaterialWaste.Status`. */
export const MATERIAL_WASTE_STATUSES = ["draft", "approved", "posted"] as const;
export type MaterialWasteStatus = (typeof MATERIAL_WASTE_STATUSES)[number];

// --- MaterialIssue -----------------------------------------------------------

/** `MaterialIssueLineSerializer` (танҳо хониш). */
export interface MaterialIssueLine {
  id: UUID;
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  batch: UUID | null;
  issued_quantity: DecimalString;
  returned_quantity: DecimalString;
  row_version: number;
}

/** `MaterialIssueSerializer`. */
export interface MaterialIssue extends WarehouseRowVersionFields {
  id: UUID;
  number: string;
  warehouse: UUID;
  project: UUID;
  task: UUID | null;
  wbs_node: UUID | null;
  requested_by: UUID | null;
  status: MaterialIssueStatus;
  movement: UUID | null;
  reservation: UUID | null;
  lines: MaterialIssueLine[];
}

/** `MaterialIssueLineWriteSerializer`. */
export interface MaterialIssueLineWriteBody {
  material: UUID;
  quantity: DecimalString;
  unit: UUID;
  batch?: UUID | null;
}

/** `MaterialIssueCreateSerializer`. */
export interface MaterialIssueCreateBody {
  warehouse: UUID;
  project: UUID;
  task?: UUID | null;
  wbs_node?: UUID | null;
  reservation?: UUID | null;
  lines: MaterialIssueLineWriteBody[];
}

/** Филтрҳои `GET /warehouse/material-issues/`. */
export type MaterialIssueFilters = WarehouseListParams & {
  warehouse?: UUID;
  project?: UUID;
  task?: UUID;
  status?: MaterialIssueStatus;
};

// --- MaterialConsumption -----------------------------------------------------

/** `MaterialConsumptionLineSerializer`. */
export interface MaterialConsumptionLine {
  id: UUID;
  issue_line: UUID;
  quantity: DecimalString;
  row_version: number;
}

/** `MaterialConsumptionSerializer`. */
export interface MaterialConsumption extends WarehouseRowVersionFields {
  id: UUID;
  issue: UUID;
  project: UUID;
  task: UUID | null;
  consumed_at: ISODateTime;
  reported_by: UUID | null;
  approved_by: UUID | null;
  status: MaterialConsumptionStatus;
  movement: UUID | null;
  lines: MaterialConsumptionLine[];
}

/** `MaterialConsumptionLineWriteSerializer`. */
export interface MaterialConsumptionLineWriteBody {
  issue_line: UUID;
  quantity: DecimalString;
}

/** `MaterialConsumptionCreateSerializer`. */
export interface MaterialConsumptionCreateBody {
  issue: UUID;
  task?: UUID | null;
  consumed_at?: ISODateTime | null;
  lines: MaterialConsumptionLineWriteBody[];
}

/** Филтрҳои `GET /warehouse/material-consumptions/`. */
export type MaterialConsumptionFilters = WarehouseListParams & {
  issue?: UUID;
  project?: UUID;
  status?: MaterialConsumptionStatus;
};

// --- MaterialReturn ----------------------------------------------------------

/** `MaterialReturnLineSerializer`. */
export interface MaterialReturnLine {
  id: UUID;
  issue_line: UUID;
  quantity: DecimalString;
  row_version: number;
}

/** `MaterialReturnSerializer`. */
export interface MaterialReturn extends WarehouseRowVersionFields {
  id: UUID;
  issue: UUID;
  warehouse: UUID;
  status: MaterialReturnStatus;
  condition: MaterialReturnCondition;
  movement: UUID | null;
  lines: MaterialReturnLine[];
}

/** `MaterialReturnLineWriteSerializer`. */
export interface MaterialReturnLineWriteBody {
  issue_line: UUID;
  quantity: DecimalString;
}

/** `MaterialReturnCreateSerializer`. */
export interface MaterialReturnCreateBody {
  issue: UUID;
  warehouse: UUID;
  condition?: MaterialReturnCondition;
  lines: MaterialReturnLineWriteBody[];
}

/** Филтрҳои `GET /warehouse/material-returns/`. */
export type MaterialReturnFilters = WarehouseListParams & {
  issue?: UUID;
  warehouse?: UUID;
  status?: MaterialReturnStatus;
  condition?: MaterialReturnCondition;
};

// --- MaterialWaste -----------------------------------------------------------

/** `MaterialWasteSerializer` — сатр надорад: як мавод, як миқдор. */
export interface MaterialWaste extends WarehouseRowVersionFields {
  id: UUID;
  warehouse: UUID;
  project: UUID | null;
  material: UUID;
  quantity: DecimalString;
  reason: string;
  status: MaterialWasteStatus;
  movement: UUID | null;
}

/** `MaterialWasteCreateSerializer`. */
export interface MaterialWasteCreateBody {
  warehouse: UUID;
  material: UUID;
  quantity: DecimalString;
  reason: string;
  project?: UUID | null;
}

/** Филтрҳои `GET /warehouse/material-wastes/`. */
export type MaterialWasteFilters = WarehouseListParams & {
  warehouse?: UUID;
  material?: UUID;
  project?: UUID;
  status?: MaterialWasteStatus;
};
