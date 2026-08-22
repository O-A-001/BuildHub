// ТЕСТИ ҚАРОРДОД: типҳо ва роҳҳои модули ҚУВВАИ КОРӢ бо BACKEND як хеланд.
//
// Ҳамон услуби `finance/__tests__/contract.test.ts` (Phase 7): ҳар рӯйхат
// ЛИТЕРАЛИ МУСТАҚИЛ аст ва ду бор муқоиса мешавад —
//   1. литерал == майдонҳои serializer-и ВОҚЕИИ Python (backend drift);
//   2. литерал == калидҳои интерфейси TypeScript (frontend drift).
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро, бе Python).
// Ҳар ду тараф пеш аз муқоиса `.sort()` мешаванд (қарордоди Phase 7);
// enum-ҳо БЕ sort муқоиса мешаванд — ТАРТИБ ҳам қисми қарордод аст.

import { describe, expect, it } from "vitest";

import {
  actionSegments,
  backendFile,
  clientFile,
  commonApiFile,
  declaredPaths,
  interfaceKeys,
  modelSerializerFields,
  pythonEnumValues,
  pythonSet,
  routerPrefixes,
  serializerFields,
  textChoices,
  tsConstArray,
  typesFile,
  urlPatternPaths,
} from "./backendSource";

const TYPE_FILES = [
  "common.ts",
  "worker.ts",
  "qualification.ts",
  "org.ts",
  "assignment.ts",
  "attendance.ts",
  "time.ts",
  "safety.ts",
  "analytics.ts",
] as const;
const ALL_TYPES = TYPE_FILES.map((name) => typesFile(name)).join("\n");

const VIEW_FILES = [
  "views_worker.py",
  "views_qualification.py",
  "views_org.py",
  "views_assignment.py",
  "views_attendance.py",
  "views_time.py",
  "views_safety.py",
] as const;
const ALL_VIEWS = VIEW_FILES.map((name) => backendFile(name));

const CLIENT_FILES = [
  "http.ts",
  "worker.ts",
  "qualification.ts",
  "org.ts",
  "assignment.ts",
  "attendance.ts",
  "time.ts",
  "safety.ts",
  "analytics.ts",
] as const;

type FieldCase = readonly [
  pythonFile: string,
  serializer: string,
  tsInterface: string,
  fields: readonly string[],
];

const AUDIT = ["archived_at", "created_at", "updated_at", "row_version"] as const;

/** `ModelSerializer`-ҳо — майдонҳо аз `Meta.fields`. */
const MODEL_SERIALIZERS: readonly FieldCase[] = [
  // --- 8.1 кормандон ---
  ["serializers_worker.py", "WorkerAddressSerializer", "WorkerAddress", ["id","worker","country","region","city","district","address_line",...AUDIT]],
  ["serializers_worker.py", "WorkerEmergencyContactSerializer", "WorkerEmergencyContact", ["id","worker","name","relation","phone",...AUDIT]],
  ["serializers_worker.py", "WorkerSerializer", "Worker", ["id","worker_number","user","first_name","last_name","middle_name","display_name","photo","work_phone","personal_phone","work_email","personal_email","date_of_birth","gender","employment_type","status","hire_date","end_date","primary_branch","primary_trade","notes","addresses","emergency_contacts","created_by","updated_by",...AUDIT]],
  ["serializers_worker.py", "WorkerWriteSerializer", "WorkerWriteBody", ["user","first_name","last_name","middle_name","display_name","photo","work_phone","personal_phone","work_email","personal_email","date_of_birth","gender","employment_type","hire_date","end_date","primary_branch","primary_trade","notes"]],
  // --- 8.2 тахассус ---
  ["serializers_qualification.py", "TradeSerializer", "Trade", ["id","code","name","description",...AUDIT]],
  ["serializers_qualification.py", "SkillSerializer", "Skill", ["id","trade","code","name",...AUDIT]],
  ["serializers_qualification.py", "CertificationTypeSerializer", "CertificationType", ["id","code","name","requires_expiry","validity_months",...AUDIT]],
  ["serializers_qualification.py", "WorkerSkillSerializer", "WorkerSkill", ["id","worker","skill","skill_name","level","verified","verified_by","verified_at","notes",...AUDIT]],
  ["serializers_qualification.py", "WorkerCertificationSerializer", "WorkerCertification", ["id","worker","worker_display","certification_type","certificate_number","issued_by","issued_date","expiry_date","revoked","revoked_reason","document","verified_by","verified_at","status","created_by","updated_by",...AUDIT]],
  ["serializers_qualification.py", "WorkerCertificationWriteSerializer", "WorkerCertificationWriteBody", ["worker","certification_type","certificate_number","issued_by","issued_date","expiry_date","revoked","revoked_reason","document"]],
  ["serializers_qualification.py", "QualificationRequirementSerializer", "QualificationRequirement", ["id","scope","trade","construction_task","project","equipment_category","required_trade","required_certification_type","required_skill","min_level",...AUDIT]],
  // --- 8.3 пудратчиён ва дастаҳо ---
  ["serializers_org.py", "WorkforceContractorSerializer", "WorkforceContractor", ["id","supplier","name","code","status","specialization","contact_name","contact_phone","insurance_expiry","notes","created_by","updated_by",...AUDIT]],
  ["serializers_org.py", "WorkforceContractorWriteSerializer", "WorkforceContractorWriteBody", ["supplier","name","code","specialization","contact_name","contact_phone","insurance_expiry","notes"]],
  ["serializers_org.py", "ContractorWorkerLinkSerializer", "ContractorWorkerLink", ["id","contractor","worker","worker_display","started_at","ended_at","created_by","updated_by",...AUDIT]],
  ["serializers_org.py", "WorkTeamMemberSerializer", "WorkTeamMember", ["id","team","worker","worker_display","role","joined_at","left_at","is_primary","created_by","updated_by",...AUDIT]],
  ["serializers_org.py", "WorkTeamMemberUpdateSerializer", "WorkTeamMemberUpdateBody", ["role","is_primary"]],
  ["serializers_org.py", "WorkTeamSerializer", "WorkTeam", ["id","project","name","code","team_type","leader","status","members","created_by","updated_by",...AUDIT]],
  ["serializers_org.py", "WorkTeamWriteSerializer", "WorkTeamWriteBody", ["project","name","code","team_type","status"]],
  // --- 8.4 таъинот ---
  ["serializers_assignment.py", "WorkerAssignmentSerializer", "WorkerAssignment", ["id","worker","worker_display","worker_number","project","project_name","building","wbs_node","task","location","trade","trade_code","start_date","end_date","supervisor","status","allocation_percent","created_by","updated_by",...AUDIT]],
  ["serializers_assignment.py", "WorkerAssignmentWriteSerializer", "WorkerAssignmentWriteBody", ["worker","project","building","wbs_node","task","location","trade","start_date","end_date","supervisor","allocation_percent"]],
  ["serializers_assignment.py", "TeamAssignmentSerializer", "TeamAssignment", ["id","team","team_code","team_name","project","project_name","building","wbs_node","task","start_date","end_date","status","members_snapshot","created_by","updated_by",...AUDIT]],
  ["serializers_assignment.py", "TeamAssignmentWriteSerializer", "TeamAssignmentWriteBody", ["team","project","building","wbs_node","task","start_date","end_date"]],
  // --- 8.5 бастҳо ва ҳозирӣ ---
  ["serializers_attendance.py", "ShiftTemplateSerializer", "ShiftTemplate", ["id","name","start_time","end_time","break_minutes","crosses_midnight","grace_minutes","created_by","updated_by",...AUDIT]],
  ["serializers_attendance.py", "WorkShiftSerializer", "WorkShift", ["id","worker","worker_number","worker_display","team","team_code","team_name","project","template","template_name","date","planned_start","planned_end","status","created_by","updated_by",...AUDIT]],
  ["serializers_attendance.py", "WorkShiftWriteSerializer", "WorkShiftWriteBody", ["worker","team","project","template","date"]],
  ["serializers_attendance.py", "AttendanceRecordSerializer", "AttendanceRecord", ["id","worker","worker_number","worker_display","project","shift","shift_name","date","check_in","check_out","worked_minutes","break_minutes","late_minutes","early_leave_minutes","overtime_minutes","status","source","created_by","updated_by",...AUDIT]],
  ["serializers_attendance.py", "AttendanceCorrectionSerializer", "AttendanceCorrection", ["id","record","field","old_value","new_value","reason","corrected_by","created_at"]],
  // --- 8.6–8.7 корвақт ва рухсатӣ ---
  ["serializers_time.py", "TimesheetSerializer", "Timesheet", ["id","worker","worker_display","worker_number","period_start","period_end","status","regular_minutes","overtime_minutes","approved_by","created_by","updated_by",...AUDIT]],
  ["serializers_time.py", "TimesheetWriteSerializer", "TimesheetWriteBody", ["worker","period_start","period_end"]],
  ["serializers_time.py", "TimesheetEntrySerializer", "TimesheetEntry", ["id","timesheet","date","project","project_name","task","regular_minutes","overtime_minutes","notes","source","created_by","updated_by",...AUDIT]],
  ["serializers_time.py", "TimesheetEntryWriteSerializer", "TimesheetEntryWriteBody", ["timesheet","date","project","task","regular_minutes","overtime_minutes","notes","source"]],
  ["serializers_time.py", "OvertimeRequestSerializer", "OvertimeRequest", ["id","worker","worker_display","worker_number","date","minutes","reason","status","approver","created_by","updated_by",...AUDIT]],
  ["serializers_time.py", "OvertimeRequestWriteSerializer", "OvertimeRequestWriteBody", ["worker","date","minutes","reason"]],
  ["serializers_time.py", "LeaveTypeSerializer", "LeaveType", ["id","code","name","kind","quota_days","created_by","updated_by",...AUDIT]],
  ["serializers_time.py", "LeaveRequestSerializer", "LeaveRequest", ["id","worker","worker_display","worker_number","leave_type","leave_type_code","start_date","end_date","partial_day","reason","status","approved_by","created_by","updated_by",...AUDIT]],
  ["serializers_time.py", "LeaveRequestWriteSerializer", "LeaveRequestWriteBody", ["worker","leave_type","start_date","end_date","partial_day","reason"]],
  // --- 8.8 бехатарӣ ---
  ["serializers_safety.py", "WorkerDocumentTypeSerializer", "WorkerDocumentType", ["id","code","name","requires_expiry","required_for_site_access",...AUDIT]],
  ["serializers_safety.py", "WorkerDocumentSerializer", "WorkerDocument", ["id","worker","worker_display","document_type","document_type_name","document_number","issued_date","expiry_date","file","status","derived_status","status_reason","verified_by","verified_at","created_by","updated_by",...AUDIT]],
  ["serializers_safety.py", "WorkerDocumentWriteSerializer", "WorkerDocumentWriteBody", ["worker","document_type","document_number","issued_date","expiry_date","file"]],
  ["serializers_safety.py", "SafetyInductionSerializer", "SafetyInduction", ["id","worker","worker_display","worker_number","project","project_name","induction_type","completed_at","expires_at","trainer","evidence","status",...AUDIT]],
  ["serializers_safety.py", "PPERequirementSerializer", "PPERequirement", ["id","project","project_name","item","is_mandatory",...AUDIT]],
  ["serializers_safety.py", "SiteAccessRuleSerializer", "SiteAccessRule", ["id","project","project_name","require_active_assignment","require_safety_induction","required_certification_types","required_document_types",...AUDIT]],
];

/**
 * Serializer-ҳои оддӣ. `expected_version` пеш аз муқоиса хориҷ мешавад —
 * онро клиент бо `withVersion` илова мекунад ва дар Body-и TS қасдан нест.
 */
const PLAIN_SERIALIZERS: readonly FieldCase[] = [
  ["serializers_worker.py", "WorkerTransitionSerializer", "WorkforceTransitionBody", ["reason"]],
  ["serializers_org.py", "ContractorTransitionSerializer", "WorkforceTransitionBody", ["reason"]],
  ["serializers_org.py", "ContractorWorkerLinkCreateSerializer", "ContractorWorkerLinkCreateBody", ["contractor","worker","started_at"]],
  ["serializers_org.py", "ContractorWorkerLinkEndSerializer", "ContractorWorkerLinkEndBody", ["ended_at"]],
  ["serializers_org.py", "TeamSetLeaderSerializer", "TeamSetLeaderBody", ["worker"]],
  ["serializers_org.py", "TeamAddMemberSerializer", "TeamAddMemberBody", ["worker","role","joined_at","is_primary"]],
  ["serializers_org.py", "TeamRemoveMemberSerializer", "TeamRemoveMemberBody", ["worker","left_at"]],
  ["serializers_assignment.py", "AssignmentTransitionSerializer", "WorkforceTransitionBody", ["reason"]],
  ["serializers_attendance.py", "ShiftBulkScheduleSerializer", "ShiftBulkScheduleBody", ["team","project","template","dates"]],
  ["serializers_attendance.py", "AttendanceCheckInSerializer", "AttendanceCheckInBody", ["worker","project","shift","source","at"]],
  ["serializers_attendance.py", "AttendanceCheckOutSerializer", "AttendanceCheckOutBody", ["worker","project","at"]],
  ["serializers_attendance.py", "AttendanceCorrectionRequestSerializer", "AttendanceCorrectionRequestBody", ["field","new_value","reason"]],
  ["serializers_time.py", "TimeTransitionSerializer", "WorkforceTransitionBody", ["reason"]],
  ["serializers_safety.py", "WorkerDocumentTransitionSerializer", "WorkforceTransitionBody", ["reason"]],
  // --- 8.9 analytics ва ҳисоботҳо (serializer-ҳо дар худи view-ҳо) ---
  ["views_analytics.py", "WorkforceAnalyticsQuerySerializer", "WorkforceAnalyticsQuery", ["date_from","date_to","project","date"]],
  ["views_analytics.py", "_EnvelopeSerializer", "WorkforceAnalyticsEnvelope", ["date_from","date_to","generated_at","filters"]],
  ["views_analytics.py", "WorkforceSummarySerializer", "WorkforceSummaryAnalytics", ["date_from","date_to","generated_at","filters","cached","active_workers","workers_by_status","workers_by_employment_type","active_teams","active_contractors","on_site_now"]],
  ["views_analytics.py", "WorkforceAttendanceSummarySerializer", "WorkforceAttendanceAnalytics", ["date_from","date_to","generated_at","filters","date","scheduled","present","late","absent","on_leave","excused","missing_checkout","by_status"]],
  ["views_analytics.py", "WorkforceHoursSerializer", "WorkforceHoursAnalytics", ["date_from","date_to","generated_at","filters","window","attendance","timesheets"]],
  ["views_analytics.py", "WorkforceProjectsSerializer", "WorkforceProjectsAnalytics", ["date_from","date_to","generated_at","filters","window","projects"]],
  ["views_analytics.py", "WorkforceTradesSerializer", "WorkforceTradesAnalytics", ["date_from","date_to","generated_at","filters","trades"]],
  ["views_analytics.py", "WorkforceContractorsSerializer", "WorkforceContractorsAnalytics", ["date_from","date_to","generated_at","filters","contractors"]],
  ["views_analytics.py", "WorkforceComplianceSerializer", "WorkforceComplianceAnalytics", ["date_from","date_to","generated_at","filters","certifications","documents_available","documents"]],
  ["views_analytics.py", "WorkforceProductivitySerializer", "WorkforceProductivityAnalytics", ["date_from","date_to","generated_at","filters","window","projects"]],
  ["views_analytics.py", "WorkforceLeaveSerializer", "WorkforceLeaveAnalytics", ["date_from","date_to","generated_at","filters","active","upcoming","pending","by_kind"]],
  ["views_reports.py", "WorkforceReportQuerySerializer", "WorkforceReportQuery", ["format","date_from","date_to","project"]],
  ["views_reports.py", "WorkforceReportCatalogItemSerializer", "WorkforceReportCatalogItem", ["slug","title","columns"]],
  ["views_reports.py", "WorkforceReportCatalogSerializer", "WorkforceReportCatalog", ["reports","formats"]],
];

type EnumCase = readonly [
  modelsFile: string,
  pythonEnum: string,
  tsFile: string,
  tsConst: string,
  values: readonly string[],
];

/** `TextChoices` бар зидди массиви `as const` — ТАРТИБ низ муқоиса мешавад. */
const ENUMS: readonly EnumCase[] = [
  ["models_worker.py", "WorkerProfile.EmploymentType", "worker.ts", "EMPLOYMENT_TYPES", ["employee","temporary_worker","contract_worker","subcontractor_worker","consultant","intern","other"]],
  ["models_worker.py", "WorkerProfile.Status", "worker.ts", "WORKER_STATUSES", ["draft","active","on_leave","suspended","inactive","terminated","archived"]],
  ["models_worker.py", "WorkerProfile.Gender", "worker.ts", "WORKER_GENDERS", ["male","female","unspecified"]],
  ["models_qualification.py", "SkillLevel", "qualification.ts", "SKILL_LEVELS", ["beginner","intermediate","advanced","expert"]],
  ["models_qualification.py", "CertificationStatus", "qualification.ts", "CERTIFICATION_STATUSES", ["valid","expiring_soon","expired","revoked","pending_verification"]],
  ["models_qualification.py", "WorkforceQualificationRequirement.Scope", "qualification.ts", "QUALIFICATION_SCOPES", ["trade","task_type","construction_task","equipment_type","project","site"]],
  ["models_org.py", "WorkforceContractor.Status", "org.ts", "CONTRACTOR_STATUSES", ["draft","approved","active","suspended","blocked","archived"]],
  ["models_org.py", "WorkTeam.TeamType", "org.ts", "WORK_TEAM_TYPES", ["brigade","crew","engineering_team","inspection_team","maintenance_team","other"]],
  ["models_org.py", "WorkTeam.Status", "org.ts", "WORK_TEAM_STATUSES", ["active","inactive","archived"]],
  ["models_org.py", "WorkTeamMember.Role", "org.ts", "WORK_TEAM_MEMBER_ROLES", ["member","leader","deputy"]],
  ["models_assignment.py", "AssignmentStatus", "assignment.ts", "ASSIGNMENT_STATUSES", ["planned","active","paused","completed","cancelled"]],
  ["models_attendance.py", "WorkShiftStatus", "attendance.ts", "WORK_SHIFT_STATUSES", ["scheduled","in_progress","completed","cancelled"]],
  ["models_attendance.py", "AttendanceStatus", "attendance.ts", "ATTENDANCE_STATUSES", ["scheduled","present","late","absent","partial","on_leave","sick","excused","missing_checkout","cancelled"]],
  ["models_attendance.py", "AttendanceSource", "attendance.ts", "ATTENDANCE_SOURCES", ["manual","supervisor","web","import","system"]],
  ["models_time.py", "TimesheetStatus", "time.ts", "TIMESHEET_STATUSES", ["draft","submitted","approved","rejected","reopened","locked"]],
  ["models_time.py", "TimesheetEntrySource", "time.ts", "TIMESHEET_ENTRY_SOURCES", ["attendance","manual","task","daily_report"]],
  ["models_time.py", "OvertimeStatus", "time.ts", "OVERTIME_STATUSES", ["draft","submitted","approved","rejected","cancelled"]],
  ["models_time.py", "LeaveKind", "time.ts", "LEAVE_KINDS", ["annual","sick","unpaid","emergency","training","other"]],
  ["models_time.py", "LeaveStatus", "time.ts", "LEAVE_STATUSES", ["draft","submitted","approved","rejected","cancelled"]],
  ["models_safety.py", "WorkerDocumentStatus", "safety.ts", "WORKER_DOCUMENT_STATUSES", ["expired","expiring_soon","pending","valid","rejected","revoked"]],
  ["models_safety.py", "SafetyInduction.InductionType", "safety.ts", "SAFETY_INDUCTION_TYPES", ["site_induction","toolbox_talk","height_work","confined_space","other"]],
  ["models_safety.py", "PPEItem", "safety.ts", "PPE_ITEMS", ["helmet","vest","safety_shoes","gloves","harness","eye_protection","hearing_protection"]],
];

/** 32 коди хатои домении Phase 8 — блоки «Phase 8» -и `errors.py`. */
const WORKFORCE_ERROR_CODES: readonly string[] = [
  "worker_not_found",
  "worker_wrong_tenant",
  "worker_not_active",
  "worker_already_terminated",
  "worker_number_conflict",
  "trade_not_found",
  "skill_not_found",
  "certification_expired",
  "certification_required",
  "certification_invalid",
  "contractor_not_found",
  "contractor_blocked",
  "team_not_found",
  "team_member_duplicate",
  "assignment_invalid",
  "assignment_overlap",
  "assignment_capacity_exceeded",
  "assignment_qualification_missing",
  "shift_not_found",
  "shift_overlap",
  "attendance_already_checked_in",
  "attendance_not_checked_in",
  "attendance_already_checked_out",
  "attendance_time_invalid",
  "timesheet_not_found",
  "timesheet_already_locked",
  "timesheet_overlap",
  "overtime_invalid",
  "leave_overlap",
  "leave_transition_invalid",
  "worker_document_expired",
  "site_access_denied",
];

/** Префиксҳои router, ки клиент истифода мебарад (аз `urls.py`). */
const USED_ROUTER_PREFIXES: readonly string[] = [
  "workers",
  "worker-addresses",
  "worker-emergency-contacts",
  "trades",
  "skills",
  "worker-skills",
  "certification-types",
  "worker-certifications",
  "qualification-requirements",
  "contractors",
  "contractor-worker-links",
  "teams",
  "team-members",
  "worker-assignments",
  "team-assignments",
  "shift-templates",
  "shifts",
  "attendance-records",
  "timesheets",
  "timesheet-entries",
  "overtime-requests",
  "leave-types",
  "leave-requests",
  "worker-document-types",
  "worker-documents",
  "safety-inductions",
  "ppe-requirements",
  "site-access-rules",
];

/** Сегментҳои amali клиент — ҳар яке бояд дар ягон viewset вуҷуд дошта бошад. */
const USED_ACTIONS: readonly string[] = [
  "activate",
  "suspend",
  "terminate",
  "archive",
  "restore",
  "verify",
  "approve",
  "block",
  "end",
  "set-leader",
  "add-member",
  "remove-member",
  "pause",
  "resume",
  "complete",
  "cancel",
  "bulk-schedule",
  "correct",
  "corrections",
  "generate-from-attendance",
  "submit",
  "reject",
  "reopen",
  "lock",
  "revoke",
  "download-url",
];

/** Матни TS бе шарҳҳо ва import/export-ҳои модулӣ (роҳҳо мемонанд). */
function stripNonPathText(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\bimport[\s\S]*?from\s+"[^"]*";/g, "")
    .replace(/\bexport\s+(?:type\s+)?\{[\s\S]*?\}\s+from\s+"[^"]*";/g, "")
    .replace(/\bexport\s+\*\s+from\s+"[^"]*";/g, "");
}

function clientPathSegments(source: string): string[] {
  const body = stripNonPathText(source);
  const literals = [
    ...Array.from(body.matchAll(/`([^`]*)`/g)).map((match) => match[1] ?? ""),
    ...Array.from(body.matchAll(/"([^"]*)"/g)).map((match) => match[1] ?? ""),
  ];
  const out: string[] = [];
  for (const literal of literals) {
    if (!literal.includes("/")) continue;
    for (const piece of literal.replace(/\$\{[^}]*\}/g, "").split("/")) {
      if (piece.length > 0) out.push(piece);
    }
  }
  return [...new Set(out)];
}

/** `projects/<uuid:project_id>/roster/` -> `["projects", "roster"]`. */
function fixedPathSegments(...paths: string[]): string[] {
  const out: string[] = [];
  for (const raw of paths) {
    for (const piece of raw.split("/")) {
      if (piece.length > 0 && !piece.startsWith("<")) out.push(piece);
    }
  }
  return [...new Set(out)];
}

describe("workforce contract: self-check", () => {
  it("манбаъҳои backend воқеан хонда ва таҳлил шуданд", () => {
    expect(backendFile("serializers_worker.py").length).toBeGreaterThan(1000);
    expect(
      modelSerializerFields(backendFile("serializers_worker.py"), "WorkerSerializer").length
    ).toBeGreaterThan(20);
    expect(
      serializerFields(backendFile("serializers_attendance.py"), "AttendanceCheckInSerializer")
        .length
    ).toBeGreaterThan(3);
    expect(textChoices(backendFile("models_attendance.py"), "AttendanceStatus").length).toBe(10);
    expect(routerPrefixes(backendFile("urls.py")).length).toBe(28);
    expect(actionSegments(...ALL_VIEWS).length).toBeGreaterThan(20);
    expect(ALL_TYPES.length).toBeGreaterThan(20000);
  });
});

describe("workforce contract: ModelSerializer -> TypeScript", () => {
  it.each(MODEL_SERIALIZERS)(
    "%s :: %s == %s (backend)",
    (pythonFile, serializer, _tsInterface, fields) => {
      expect(modelSerializerFields(backendFile(pythonFile), serializer).sort()).toEqual(
        [...fields].sort()
      );
    }
  );

  it.each(MODEL_SERIALIZERS)(
    "%s :: %s == %s (typescript)",
    (_pythonFile, _serializer, tsInterface, fields) => {
      expect(interfaceKeys(ALL_TYPES, tsInterface).sort()).toEqual([...fields].sort());
    }
  );
});

describe("workforce contract: Serializer -> TypeScript", () => {
  it.each(PLAIN_SERIALIZERS)(
    "%s :: %s == %s (backend)",
    (pythonFile, serializer, _tsInterface, fields) => {
      const backend = serializerFields(backendFile(pythonFile), serializer)
        .filter((field) => field !== "expected_version")
        .sort();
      expect(backend).toEqual([...fields].sort());
    }
  );

  it.each(PLAIN_SERIALIZERS)(
    "%s :: %s == %s (typescript)",
    (_pythonFile, _serializer, tsInterface, fields) => {
      expect(interfaceKeys(ALL_TYPES, tsInterface).sort()).toEqual([...fields].sort());
    }
  );
});

describe("workforce contract: enum-ҳо", () => {
  it.each(ENUMS)("%s :: %s == %s :: %s", (modelsFile, pythonEnum, tsFile, tsConst, values) => {
    expect(textChoices(backendFile(modelsFile), pythonEnum)).toEqual([...values]);
    expect(tsConstArray(typesFile(tsFile), tsConst)).toEqual([...values]);
  });

  it("статусҳои ТАЪИНШАВАНДАи ҳуҷҷат subset-и дурустанд", () => {
    // Собити Python истиноди enum аст (`WorkerDocumentStatus.PENDING`), на
    // сатр — мазмунаш аз матн санҷида мешавад (ҳамон услуби LEDGER_STATUSES).
    const models = backendFile("models_safety.py");
    const block = models.slice(models.indexOf("ASSIGNABLE_DOCUMENT_STATUSES"));
    for (const name of ["PENDING", "VALID", "REJECTED", "REVOKED"]) {
      expect(block.slice(0, 400)).toContain(`WorkerDocumentStatus.${name}`);
    }
    expect(tsConstArray(typesFile("safety.ts"), "WORKER_DOCUMENT_ASSIGNABLE_STATUSES")).toEqual([
      "pending",
      "valid",
      "rejected",
      "revoked",
    ]);
  });

  it("майдонҳои ислоҳшавандаи ҳозирӣ бо service мехонанд", () => {
    const python = pythonSet(
      backendFile("services_attendance.py"),
      "CORRECTABLE_FIELDS"
    ).sort();
    expect(
      tsConstArray(typesFile("attendance.ts"), "ATTENDANCE_CORRECTABLE_FIELDS")
    ).toEqual(python);
  });

  it("шаш ҳолати availability бо service мехонанд (ҳамон тартиб)", () => {
    const services = backendFile("services_time.py");
    const codes = Array.from(
      services.matchAll(/^AVAILABILITY_[A-Z_]+ = "([a-z_]+)"/gm)
    ).map((match) => match[1] ?? "");
    expect(tsConstArray(typesFile("time.ts"), "WORKER_AVAILABILITY_STATUSES")).toEqual(codes);
  });
});

describe("workforce contract: кодҳои хато", () => {
  const python = pythonEnumValues(
    commonApiFile("errors.py"),
    "# --- Phase 8: workforce",
    // Марзи ПОЁН — оғози блоки Phase 9, на охири класс. Пеш аз ин ҷо
    // «# Default HTTP status per code» меистод ва он то пайдо шудани блоки
    // портали муштарӣ дуруст кор мекард; баъд аз он 32 коди Phase 9 ба
    // натиҷаи ҳамин таҳлилгар медаромаданд ва тест сурх мешуд. Ҳар блоки
    // нави домен бояд ҳамин тавр марзи худро ошкоро гузорад.
    "# --- Phase 9: customer portal"
  );

  it("блоки Phase 8-и `errors.py` маҳз ҳамин 32 кодро дорад", () => {
    expect(WORKFORCE_ERROR_CODES).toHaveLength(32);
    expect(python).toEqual([...WORKFORCE_ERROR_CODES]);
  });

  it("`WORKFORCE_DOMAIN_ERROR_CODES` бо backend як ба як мехонад", () => {
    expect(tsConstArray(typesFile("common.ts"), "WORKFORCE_DOMAIN_ERROR_CODES")).toEqual([
      ...WORKFORCE_ERROR_CODES,
    ]);
  });

  it("union-и `WorkforceDomainErrorCode` ҳамон кодҳоро дорад", () => {
    const source = typesFile("common.ts");
    const anchor = source.indexOf("export type WorkforceDomainErrorCode =");
    const block = source.slice(anchor, source.indexOf(";", anchor));
    const union = Array.from(block.matchAll(/"([a-z_0-9]+)"/g)).map((match) => match[1] ?? "");
    expect(union).toEqual([...WORKFORCE_ERROR_CODES]);
  });

  it("ҳар коди Phase 8 дар `DEFAULT_HTTP_STATUS` статуси худро дорад", () => {
    // Коди бе статус ба fallback-и 500 меафтод — хатои қоидаи бизнес ҳамчун
    // «хатои сервер» ба корбар мерафт.
    const errors = commonApiFile("errors.py");
    const missing = WORKFORCE_ERROR_CODES.filter((code) => {
      const constant = code.toUpperCase();
      return !errors.includes(`ErrorCode.${constant}:`);
    });
    expect(missing).toEqual([]);
  });
});

describe("workforce contract: роҳҳо", () => {
  const urls = backendFile("urls.py");
  const prefixes = routerPrefixes(urls);
  const actions = actionSegments(...ALL_VIEWS);
  const analyticsPaths = urlPatternPaths(
    backendFile("views_analytics.py"),
    "ANALYTICS_URLPATTERNS"
  );
  const reportPaths = urlPatternPaths(backendFile("views_reports.py"), "REPORT_URLPATTERNS");
  const urlsFixedPaths = declaredPaths(urls);

  it("ҳар префикси router, ки клиент истифода мебарад, сабт шудааст", () => {
    expect(USED_ROUTER_PREFIXES.filter((prefix) => !prefixes.includes(prefix))).toEqual([]);
  });

  it("клиент ҲАМАИ префиксҳои router-ро мепӯшонад", () => {
    expect(prefixes.filter((prefix) => !USED_ROUTER_PREFIXES.includes(prefix))).toEqual([]);
  });

  it("ҳар amali клиент дар ягон viewset вуҷуд дорад", () => {
    expect(USED_ACTIONS.filter((action) => !actions.includes(action))).toEqual([]);
  });

  it("ҳеҷ amali backend бе методи клиент намемонад", () => {
    // Талаби Phase 8: пӯшиши ПУРРА. Action-и нави backend бе методи клиент
    // маънои саҳифаи нимкораро дорад ва ҳеҷ гейти дигар онро намебинад.
    expect(actions.filter((action) => !USED_ACTIONS.includes(action))).toEqual([]);
  });

  it("роҳҳои СОБИТ ПЕШ аз `router.urls` дохил мешаванд", () => {
    // Дарси Phase 4/5: вагарна `DefaultRouter` калимаи `analytics`/`reports`/
    // `projects`/`attendance`/`access`-ро ҳамчун `pk` мегирад ва 404 мешавад.
    const analyticsAt = urls.indexOf("*ANALYTICS_URLPATTERNS");
    const reportsAt = urls.indexOf("*REPORT_URLPATTERNS");
    const routerAt = urls.indexOf("*router.urls");
    expect(analyticsAt).toBeGreaterThan(-1);
    expect(reportsAt).toBeGreaterThan(-1);
    expect(routerAt).toBeGreaterThan(-1);
    expect(Math.max(analyticsAt, reportsAt)).toBeLessThan(routerAt);
    for (const fixed of [
      "projects/<uuid:project_id>/roster/",
      "availability/",
      "attendance/check-in/",
      "attendance/check-out/",
      "attendance/today/",
      "attendance/presence/",
      "attendance/daily-report-comparison/",
      "access/evaluate/",
    ]) {
      const at = urls.indexOf(`"${fixed}"`);
      expect(at, fixed).toBeGreaterThan(-1);
      expect(at, fixed).toBeLessThan(routerAt);
    }
  });

  it("клиент ҲАМАИ 9 роҳи собити analytics-ро мепӯшонад", () => {
    expect(analyticsPaths).toHaveLength(9);
    const client = clientFile("analytics.ts");
    const segments = new Set(clientPathSegments(client));
    const missing = analyticsPaths.filter((raw) => {
      const leaf = raw.replace(/\/$/, "").split("/").pop() ?? "";
      return !segments.has(leaf);
    });
    expect(missing).toEqual([]);
  });

  it("каталоги ҳисоботҳо ва slug-ҳо бо backend мехонанд", () => {
    const services = backendFile("services_reports.py");
    const slugs = Array.from(services.matchAll(/slug="([a-z_]+)"/g)).map(
      (match) => match[1] ?? ""
    );
    expect(tsConstArray(typesFile("analytics.ts"), "WORKFORCE_REPORT_SLUGS")).toEqual(slugs);
    expect(services).toContain('FORMAT_CSV = "csv"');
    expect(services).toContain('FORMAT_XLSX = "xlsx"');
    expect(tsConstArray(typesFile("analytics.ts"), "WORKFORCE_REPORT_FORMATS")).toEqual([
      "csv",
      "xlsx",
    ]);
    expect(reportPaths).toEqual(["reports/", "reports/<slug:slug>/"]);
  });

  it("ҳеҷ сегменти ИХТИРОЪШУДА дар клиент нест", () => {
    const known = new Set<string>(["workforce"]);
    for (const prefix of prefixes) known.add(prefix);
    for (const action of actions) {
      for (const piece of action.split("/")) {
        if (piece.length > 0 && piece !== "*") known.add(piece);
      }
    }
    for (const segment of fixedPathSegments(
      ...analyticsPaths,
      ...reportPaths,
      ...urlsFixedPaths
    )) {
      known.add(segment);
    }

    const invented = new Set<string>();
    for (const name of CLIENT_FILES) {
      for (const segment of clientPathSegments(clientFile(name))) {
        if (!known.has(segment)) invented.add(`${name}: ${segment}`);
      }
    }
    expect([...invented]).toEqual([]);
  });
});

describe("workforce contract: ҷавобҳои ғайри-serializer", () => {
  it("`projects/{id}/roster/` шакли `ProjectRoster`-ро дорад", () => {
    const views = backendFile("views_assignment.py");
    const block = views.slice(views.indexOf("class ProjectRosterView("));
    for (const key of ["project_id", "workers", "teams"]) {
      expect(block).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "ProjectRoster").sort()).toEqual(
      ["project_id", "workers", "teams"].sort()
    );
  });

  it("`attendance/presence/` шакли `site_presence`-ро дорад", () => {
    const services = backendFile("services_attendance.py");
    const block = services.slice(services.indexOf("def site_presence("));
    const keys = [
      "record_id",
      "worker_id",
      "worker_number",
      "worker_display",
      "date",
      "check_in",
      "shift_id",
      "status",
    ];
    for (const key of keys) {
      expect(block).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "SitePresenceRow").sort()).toEqual([...keys].sort());
    expect(interfaceKeys(ALL_TYPES, "SitePresenceResponse").sort()).toEqual(
      ["project_id", "results"].sort()
    );
  });

  it("`attendance/daily-report-comparison/` шакли service-ро дорад", () => {
    const services = backendFile("services_attendance.py");
    const block = services.slice(services.indexOf("def daily_report_comparison("));
    const keys = ["project_id", "date", "attendance", "reported", "difference", "has_report"];
    for (const key of keys) {
      expect(block).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "DailyReportComparison").sort()).toEqual([...keys].sort());
  });

  it("`shifts/bulk-schedule/` ҷуфти created/skipped-ро бармегардонад", () => {
    const services = backendFile("services_attendance.py");
    const block = services.slice(services.indexOf("def bulk_schedule_team("));
    expect(block).toContain('return {"created": created, "skipped": skipped}');
    expect(interfaceKeys(ALL_TYPES, "ShiftBulkScheduleResult").sort()).toEqual(
      ["created", "skipped"].sort()
    );
  });

  it("`availability/` шакли `worker_availability`-ро дорад", () => {
    const services = backendFile("services_time.py");
    const block = services.slice(services.indexOf("def worker_availability("));
    for (const key of ["worker_id", "worker_number", "date", "details", "status"]) {
      expect(block).toContain(`"${key}"`);
    }
    expect(interfaceKeys(ALL_TYPES, "WorkerAvailabilityRow").sort()).toEqual(
      ["worker_id", "worker_number", "date", "details", "status"].sort()
    );
    expect(interfaceKeys(ALL_TYPES, "WorkerAvailabilityResponse").sort()).toEqual(
      ["date", "results"].sort()
    );
  });

  it("`access/evaluate/` шакли `evaluate_site_access`-ро дорад", () => {
    const services = backendFile("services_safety.py");
    const block = services.slice(services.indexOf("def evaluate_site_access("));
    expect(block).toContain('"allowed": not blocked');
    expect(block).toContain('"blocked": blocked');
    expect(block).toContain('"warnings": warnings');
    const views = backendFile("views_safety.py");
    expect(views).toContain('{"worker_id": str(worker.pk), "project_id": str(project.pk), **result}');
    expect(interfaceKeys(ALL_TYPES, "SiteAccessEvaluation").sort()).toEqual(
      ["worker_id", "project_id", "allowed", "blocked", "warnings"].sort()
    );
  });

  it("кодҳои манъ/огоҳии дастрасӣ бо service мехонанд", () => {
    const services = backendFile("services_safety.py");
    const codes = Array.from(services.matchAll(/"code": "([a-z_]+)"/g)).map(
      (match) => match[1] ?? ""
    );
    const blocks = tsConstArray(typesFile("safety.ts"), "SITE_ACCESS_BLOCK_CODES");
    const warnings = tsConstArray(typesFile("safety.ts"), "SITE_ACCESS_WARNING_CODES");
    // Ҳар коди backend дар яке аз ду рӯйхат бошад — ва баръакс.
    expect([...new Set(codes)].sort()).toEqual([...blocks, ...warnings].sort());
  });
});

describe("workforce contract: қоидаҳои методҳои HTTP", () => {
  it("`ContractorWorkerLinkViewSet` PATCH надорад (end танҳо аз action)", () => {
    const source = backendFile("views_org.py");
    const anchor = source.indexOf("class ContractorWorkerLinkViewSet(");
    const block = source.slice(anchor, source.indexOf("\nclass ", anchor + 1));
    expect(block).toContain('http_method_names = ["get", "post", "delete", "head", "options"]');
    const client = clientFile("org.ts");
    const links = client.slice(
      client.indexOf("createContractorWorkerLinksApi"),
      client.indexOf("createTeamsApi")
    );
    expect(links).not.toContain("http.patch");
  });

  it("`WorkTeamMemberViewSet` танҳо GET/PATCH дорад", () => {
    const source = backendFile("views_org.py");
    const anchor = source.indexOf("class WorkTeamMemberViewSet(");
    const block = source.slice(anchor);
    expect(block).toContain('http_method_names = ["get", "patch", "head", "options"]');
    const client = clientFile("org.ts");
    const members = client.slice(client.indexOf("createTeamMembersApi"));
    expect(members).not.toContain("http.post");
    expect(members).not.toContain("http.del");
  });

  it("сабти ҳозирӣ танҳо-хонданист (танҳо correct/corrections)", () => {
    expect(backendFile("views_attendance.py")).toContain("viewsets.ReadOnlyModelViewSet");
    const client = clientFile("attendance.ts");
    const records = client.slice(
      client.indexOf("createAttendanceRecordsApi"),
      client.indexOf("createAttendanceApi")
    );
    expect(records).not.toContain("http.patch");
    expect(records).not.toContain("http.del");
  });

  it("ҳар `del`-и клиент бадан мефиристад", () => {
    // `expected_version` дар query 400 медиҳад — ниг. `WorkforceHttp.del`.
    const bare: string[] = [];
    for (const name of CLIENT_FILES) {
      const source = clientFile(name);
      for (const match of source.matchAll(/http\.del\(([^;]*?)\)/g)) {
        if (!(match[1] ?? "").includes(",")) bare.push(`${name}: ${match[0]}`);
      }
    }
    expect(bare).toEqual([]);
  });

  it("ҳеҷ ҷои клиент `fetch`-и хом надорад", () => {
    const raw: string[] = [];
    for (const name of CLIENT_FILES) {
      if (/\bfetch\s*\(/.test(clientFile(name))) raw.push(name);
    }
    expect(raw).toEqual([]);
  });

  it("ҳеҷ `any` дар типҳо ва дар клиент нест", () => {
    const offenders: string[] = [];
    for (const name of TYPE_FILES) {
      if (/:\s*any\b/.test(typesFile(name))) offenders.push(`types/${name}`);
    }
    for (const name of CLIENT_FILES) {
      if (/:\s*any\b/.test(clientFile(name))) offenders.push(`client/${name}`);
    }
    expect(offenders).toEqual([]);
  });
});
