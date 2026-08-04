// Fixture-ҳои тестӣ барои бахши нақша.
//
// *** ДИҚҚАТ: ИН FIXTURE ҚАРОРДОД НЕСТ ***
// Дар Phase 4.5 маҳз fixture-и «шакли худӣ» камбудиро пинҳон кард. Барои ҳамин
// ин ҷо ҳар объект ҲАМАИ майдонҳои serializer-ро дорад (на танҳо онҳое, ки ба
// тест лозиманд), ва мувофиқати номи майдонҳо бо backend дар
// `contract.test.ts` бо литерали МУСТАҚИЛ санҷида мешавад — на ин ҷо.

import type {
  BaselineCompareRow,
  ConstructionMilestone,
  CriticalPathNode,
  ScheduleEntry,
  WbsNode,
} from "@buildhub/types/src/construction";

export interface NodeOverrides {
  id: string;
  code: string;
  name?: string;
  parent?: string | null;
  ancestor_ids?: string[];
  sort_order?: number;
  status?: WbsNode["status"];
  node_type?: WbsNode["node_type"];
  path?: string;
  depth?: number;
  archived_at?: string | null;
  row_version?: number;
}

export function node(overrides: NodeOverrides): WbsNode {
  const parent = overrides.parent ?? null;
  return {
    id: overrides.id,
    project: "p-1",
    stage: null,
    parent,
    path: overrides.path ?? overrides.code,
    depth: overrides.depth ?? (overrides.ancestor_ids ?? []).length,
    ancestor_ids: overrides.ancestor_ids ?? [],
    node_type: overrides.node_type ?? "work_package",
    code: overrides.code,
    name: overrides.name ?? overrides.code,
    description: "",
    sort_order: overrides.sort_order ?? 0,
    status: overrides.status ?? "active",
    weight: "1.0000",
    responsible_user: null,
    responsible_user_name: "",
    archived_at: overrides.archived_at ?? null,
    created_by: null,
    updated_by: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: overrides.row_version ?? 1,
  };
}

export interface EntryOverrides {
  id: string;
  node: string;
  code?: string;
  name?: string;
  planned_start?: string | null;
  planned_end?: string | null;
  actual_start?: string | null;
  actual_end?: string | null;
  forecast_end?: string | null;
  deadline?: string | null;
  duration_days?: number;
  row_version?: number;
}

export function entry(overrides: EntryOverrides): ScheduleEntry {
  return {
    id: overrides.id,
    schedule: "s-1",
    node: overrides.node,
    node_code: overrides.code ?? overrides.node,
    node_name: overrides.name ?? overrides.node,
    planned_start: overrides.planned_start ?? null,
    planned_end: overrides.planned_end ?? null,
    actual_start: overrides.actual_start ?? null,
    actual_end: overrides.actual_end ?? null,
    forecast_end: overrides.forecast_end ?? null,
    deadline: overrides.deadline ?? null,
    duration_days: overrides.duration_days ?? 0,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: overrides.row_version ?? 1,
  };
}

export interface CpOverrides {
  node_id: string;
  code?: string;
  is_critical?: boolean;
  is_near_critical?: boolean;
  is_blocked?: boolean;
  total_float_days?: number;
  is_late?: boolean;
  days_late?: number;
  deadline?: string | null;
}

export function criticalPathNode(overrides: CpOverrides): CriticalPathNode {
  return {
    node_id: overrides.node_id,
    code: overrides.code ?? overrides.node_id,
    name: overrides.code ?? overrides.node_id,
    duration_days: 1,
    early_start: "2026-03-01",
    early_finish: "2026-03-02",
    late_start: "2026-03-01",
    late_finish: "2026-03-02",
    total_float_days: overrides.total_float_days ?? 5,
    is_critical: overrides.is_critical ?? false,
    is_near_critical: overrides.is_near_critical ?? false,
    is_blocked: overrides.is_blocked ?? false,
    blocked_by: [],
    deadline: overrides.deadline ?? null,
    is_late: overrides.is_late ?? false,
    days_late: overrides.days_late ?? 0,
  };
}

export function baselineRow(overrides: {
  node_id: string | null;
  baseline_start?: string | null;
  baseline_end?: string | null;
  finish_variance_days?: number;
}): BaselineCompareRow {
  return {
    node_id: overrides.node_id,
    node_code: overrides.node_id ?? "",
    node_name: overrides.node_id ?? "",
    baseline_start: overrides.baseline_start ?? null,
    baseline_end: overrides.baseline_end ?? null,
    current_start: null,
    current_end: null,
    start_variance_days: 0,
    finish_variance_days: overrides.finish_variance_days ?? 0,
    status: "on_track",
  };
}

export function milestone(overrides: {
  id: string;
  code?: string;
  planned_date: string;
  actual_date?: string | null;
  status?: ConstructionMilestone["status"];
  allowed_transitions?: ConstructionMilestone["status"][];
  is_critical?: boolean;
}): ConstructionMilestone {
  return {
    id: overrides.id,
    project: "p-1",
    schedule: "s-1",
    node: null,
    code: overrides.code ?? overrides.id,
    name: overrides.code ?? overrides.id,
    description: "",
    planned_date: overrides.planned_date,
    actual_date: overrides.actual_date ?? null,
    status: overrides.status ?? "planned",
    owner: null,
    owner_name: "",
    is_critical: overrides.is_critical ?? false,
    evidence: null,
    allowed_transitions: overrides.allowed_transitions ?? ["achieved", "at_risk"],
    archived_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: 1,
  };
}
