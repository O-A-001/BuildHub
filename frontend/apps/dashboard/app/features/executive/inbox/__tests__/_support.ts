// Ёварони тестҳои ОГОҲӢ ва QУТТИИ КОРӢ (Phase 10.6).
//
// Ҳамон дарзи шабакаи мавҷи 10.2–10.4: роҳҳо аз `createExecutiveApi`-и
// ВОҚЕӢ меоянд, на аз рӯйхати дастнависи тест.

import type {
  ExecutiveAlert,
  ExecutiveAlertEvaluateResult,
  ExecutiveAlertMetric,
  ExecutiveAlertRule,
  ExecutiveInbox,
  ExecutiveInboxEntry,
} from "@buildhub/types";

export {
  apiError,
  makeExecutiveClient,
  paginated,
  type RecordedRequest,
  type RouteHandler,
  type TestExecutiveHttp,
} from "../../overview/__tests__/_support";

const ROOT = "/executive/";

export const ALERT_ROUTES = {
  metrics: `${ROOT}alert-metrics/`,
  rules: `${ROOT}alert-rules/`,
  rule: (id: string) => `${ROOT}alert-rules/${id}/`,
  alerts: `${ROOT}alerts/`,
  alert: (id: string) => `${ROOT}alerts/${id}/`,
  acknowledge: (id: string) => `${ROOT}alerts/${id}/acknowledge/`,
  assign: (id: string) => `${ROOT}alerts/${id}/assign/`,
  transition: (id: string) => `${ROOT}alerts/${id}/transition/`,
  resolve: (id: string) => `${ROOT}alerts/${id}/resolve/`,
  dismiss: (id: string) => `${ROOT}alerts/${id}/dismiss/`,
  evaluate: `${ROOT}alerts/evaluate/`,
  inbox: `${ROOT}inbox/`,
} as const;

export function makeAlertMetric(
  overrides: Partial<ExecutiveAlertMetric> = {}
): ExecutiveAlertMetric {
  return {
    code: "schedule.delay_days",
    name_key: "executive.alert.metric.schedule.delay_days",
    category: "schedule",
    unit: "days",
    permission: "executive.view_operations",
    higher_is_worse: true,
    ...overrides,
  };
}

export function makeAlertRule(overrides: Partial<ExecutiveAlertRule> = {}): ExecutiveAlertRule {
  return {
    id: "rule-1",
    code: "schedule_delay",
    name: "Таъхири ҷадвал",
    description: "",
    category: "schedule",
    metric: "schedule.delay_days",
    operator: "gt",
    threshold: "14.0000",
    severity: "critical",
    is_active: true,
    auto_resolve: true,
    cooldown_hours: 0,
    row_version: 1,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T10:00:00Z",
    ...overrides,
  };
}

export function makeAlert(overrides: Partial<ExecutiveAlert> = {}): ExecutiveAlert {
  return {
    id: "alert-1",
    rule: "rule-1",
    rule_code: "schedule_delay",
    category: "schedule",
    severity: "critical",
    // Калиди корбарсохта — тарҷума надорад ва UI бояд ба номи фаҳмо афтад.
    title_key: "executive.alert.rule.schedule_delay",
    detail: { metric_value: "31", threshold: "14" },
    project: "prj-1",
    fingerprint: "abc",
    status: "open",
    metric_value: "31.0000",
    threshold_value: "14.0000",
    first_seen_at: "2026-08-01T10:00:00Z",
    last_seen_at: "2026-08-10T10:00:00Z",
    occurrence_count: 4,
    acknowledged_at: null,
    resolved_at: null,
    resolved_reason: "",
    ready_for_review: false,
    dismissed_reason: "",
    source_type: "project",
    source_id: "prj-1",
    source_link: { type: "project", id: "prj-1" },
    row_version: 2,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-10T10:00:00Z",
    ...overrides,
  };
}

export function makeEvaluateResult(
  overrides: Partial<ExecutiveAlertEvaluateResult> = {}
): ExecutiveAlertEvaluateResult {
  return {
    rules: 2,
    rows: 5,
    created: 1,
    updated: 0,
    resolved: 0,
    flagged: 0,
    skipped: 0,
    ...overrides,
  };
}

export function makeInboxEntry(
  overrides: Partial<ExecutiveInboxEntry> = {}
): ExecutiveInboxEntry {
  return {
    kind: "alert",
    id: "alert-1",
    title_key: "executive.alert.rule.schedule_delay",
    severity: "critical",
    category: "schedule",
    status: "open",
    project_id: "prj-1",
    due_date: null,
    source_link: { type: "project", id: "prj-1", url: "/executive/projects/prj-1" },
    occurrence_count: 4,
    ready_for_review: false,
    last_seen_at: "2026-08-10T10:00:00Z",
    ...overrides,
  };
}

/**
 * Ҷавоби пурраи inbox — ҲАМАИ шаш бахш.
 *
 * Бахши холӣ низ ҳатман ҳаст: `services_inbox` ҳеҷ бахшро нест намекунад ва
 * табҳои UI ба ҳамин такя мекунанд.
 */
export function makeInbox(
  sections: Partial<Record<string, ExecutiveInboxEntry[]>> = {}
): ExecutiveInbox {
  const names = [
    "critical",
    "due_today",
    "overdue",
    "awaiting_my_decision",
    "acknowledged",
    "resolved",
  ] as const;
  const filled: Record<string, ExecutiveInboxEntry[]> = {};
  for (const name of names) filled[name] = sections[name] ?? [];
  return {
    generated_at: "2026-08-11T09:00:00Z",
    counts: Object.fromEntries(names.map((name) => [name, (filled[name] ?? []).length])),
    sections: filled,
  };
}
