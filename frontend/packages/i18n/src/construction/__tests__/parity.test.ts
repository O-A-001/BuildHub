import { describe, expect, it } from "vitest";

import { LOCALES, hasTranslation, localeKeys, translate, type Locale } from "../../index";
import {
  constructionErrorMessage,
  constructionMessages,
  constructionNamespaces,
  constructionStatusLabel,
  mergeConstructionNamespaces,
  status as statusNamespace,
} from "../index";
import type { ConstructionNamespace } from "../types";

// ============================================================================
// *** ЧАРО ҲАМАИ РӮЙХАТҲОИ ЗЕР ДАСТӢ НАВИШТА ШУДААНД ***
//
// Дарси Phase 4.5: ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард, зеро ҳар тараф fixture-и ШАКЛИ ХУДРО истифода мебурд. Агар ин
// рӯйхатҳо аз худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва рамзи
// фаромӯшшударо ҳеҷ гоҳ ошкор намекард.
//
// Ҳар рӯйхат аз ФАЙЛИ BACKEND (ё аз компоненти истеъмолкунанда) нусхабардорӣ
// шудааст ва сарчашмаи он нишон дода шудааст. Ҳангоми илова шудани рамзи нав
// ин ҷо низ як сатр илова мешавад — маҳз ҳамин ҷо тест сурх мешавад.
// ============================================================================

/**
 * 24 коди хатои Phase 5.
 *
 * Сарчашма: `backend/apps/common/api/errors.py`, бахши
 * «Phase 5: идоракунии сохтмон» (`CONSTRUCTION_PROJECT_NOT_FOUND` то
 * `CONSTRUCTION_LOCATION_INVALID`).
 */
const CONSTRUCTION_ERROR_CODES = [
  "construction_project_not_found",
  "wbs_node_not_found",
  "wbs_cycle_detected",
  "wbs_move_invalid",
  "schedule_date_invalid",
  "dependency_cycle_detected",
  "dependency_cross_project",
  "milestone_transition_invalid",
  "task_transition_invalid",
  "task_blocked_by_dependency",
  "task_checklist_incomplete",
  "task_stale_version",
  "daily_report_already_exists",
  "daily_report_transition_invalid",
  "progress_measurement_invalid",
  "progress_exceeds_plan",
  "inspection_result_incomplete",
  "inspection_critical_failure",
  "defect_transition_invalid",
  "defect_verification_required",
  "document_revision_conflict",
  "document_not_approved",
  "construction_wrong_tenant",
  "construction_location_invalid",
];

/** Кодҳои умумии транспорт, ки экранҳои сохтмон ҳар рӯз мебинанд. */
const SHARED_ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "invalid_expected_version",
  "conflict",
  "validation_error",
  "permission_denied",
  "not_found",
  "internal_error",
  "rate_limited",
  // `shared/errors.ts` маҳз ин вариантро мехонад (`RATE_LIMIT_KEY`).
  "rate_limit_exceeded",
];

/**
 * ҲАМАИ enum-ҳои Phase 5: `гурӯҳ -> рамзҳо`.
 *
 * Сарчашма — `backend/apps/construction/models*.py`, ду доимии хидматӣ
 * (`services_defect.TARGET_ACTIONS`, `services_schedule.COMPARE_*`),
 * `ENTITY*`-и `services_*.py` ва `files.FileObject.Status`.
 *
 * Калид ҲАМВОР аст: `construction.<гурӯҳ>.<рамз>` — маҳз ҳамин шаклро
 * `ConstructionStatusBadge` ва дигар компонентҳои муштарак месозанд.
 */
const ENUM_GROUPS: Record<string, string[]> = {
  status: [
    "draft",
    "active",
    "locked",
    "completed",
    "archived",
    "planned",
    "at_risk",
    "achieved",
    "missed",
    "cancelled",
    "ready",
    "in_progress",
    "blocked",
    "on_hold",
    "verified",
    "submitted",
    "approved",
    "rejected",
    "reopened",
    "reversed",
    "scheduled",
    "passed",
    "failed",
    "conditional",
    "pass",
    "fail",
    "not_applicable",
    "not_checked",
    "issued",
    "revoked",
    "open",
    "assigned",
    "ready_for_review",
    "resolved",
    "under_review",
    "superseded",
    "acknowledged",
    "pending",
    "approved_with_comments",
  ],
  wbsStatus: ["draft", "active", "completed", "archived"],
  scheduleStatus: ["draft", "active", "locked", "archived"],
  milestoneStatus: ["planned", "at_risk", "achieved", "missed", "cancelled"],
  taskStatus: [
    "draft",
    "planned",
    "ready",
    "in_progress",
    "blocked",
    "on_hold",
    "completed",
    "verified",
    "cancelled",
  ],
  dailyReportStatus: ["draft", "submitted", "approved", "rejected", "reopened"],
  progressStatus: ["draft", "submitted", "approved", "rejected", "reversed"],
  inspectionStatus: [
    "draft",
    "scheduled",
    "in_progress",
    "passed",
    "failed",
    "conditional",
    "cancelled",
  ],
  itemResult: ["pass", "fail", "not_applicable", "not_checked"],
  certificateStatus: ["draft", "issued", "revoked"],
  defectStatus: [
    "open",
    "assigned",
    "in_progress",
    "ready_for_review",
    "resolved",
    "verified",
    "reopened",
    "rejected",
    "cancelled",
  ],
  documentStatus: [
    "draft",
    "under_review",
    "approved",
    "rejected",
    "issued",
    "superseded",
    "archived",
  ],
  transmittalStatus: ["draft", "issued", "acknowledged", "cancelled"],
  priority: ["low", "minor", "normal", "medium", "major", "high", "urgent", "critical"],
  severity: ["low", "minor", "normal", "medium", "major", "high", "urgent", "critical"],
  taskPriority: ["low", "normal", "high", "urgent"],
  defectPriority: ["low", "normal", "high", "urgent"],
  defectSeverity: ["low", "medium", "high", "critical"],
  issueSeverity: ["low", "medium", "high", "critical"],
  itemSeverity: ["minor", "major", "critical"],
  decision: ["pending", "approved", "approved_with_comments", "rejected"],
  progressDecision: ["approved", "rejected"],
  inspectionDecision: ["approved", "rejected"],
  documentDecision: ["pending", "approved", "approved_with_comments", "rejected"],
  nodeType: ["phase", "category", "work_package", "milestone_group"],
  locationKind: ["project", "building", "block", "entrance", "floor", "unit", "zone"],
  zone: ["site", "foundation", "roof", "facade", "yard", "parking", "technical_room", "other"],
  locationZone: ["site", "foundation", "roof", "facade", "yard", "parking", "technical_room", "other"],
  role: [
    "project_manager",
    "site_manager",
    "foreman",
    "engineer",
    "quality_inspector",
    "safety_officer",
    "document_controller",
    "contractor",
  ],
  rollupMethod: ["equal", "weighted", "quantity"],
  templateScope: ["residential", "commercial", "mixed", "infrastructure", "generic"],
  nonWorkingKind: ["holiday", "company", "weather", "maintenance", "other"],
  dependencyType: ["finish_to_start", "start_to_start", "finish_to_finish", "start_to_finish"],
  shift: ["day", "night", "full"],
  weather: [
    "clear",
    "cloudy",
    "overcast",
    "rain",
    "heavy_rain",
    "snow",
    "wind",
    "fog",
    "storm",
    "unknown",
  ],
  weatherSource: ["manual", "provider"],
  materialNoteKind: ["delivered", "consumed", "shortage", "remark"],
  dailyAttachmentKind: ["photo", "document", "other"],
  taskAttachmentKind: ["photo", "document", "drawing", "other"],
  measurementUnit: ["m", "m2", "m3", "kg", "ton", "piece", "set", "lm", "hour", "shift"],
  progressMethod: ["percent", "quantity", "milestone"],
  evidenceKind: [
    "photo",
    "document",
    "drawing",
    "measurement_sheet",
    "before",
    "after",
    "other",
  ],
  progressEvidenceKind: ["photo", "document", "measurement_sheet", "other"],
  defectEvidenceKind: ["before", "after"],
  fileStatus: ["pending", "uploaded", "ready", "quarantined", "failed", "deleted"],
  inspectionType: [
    "structural",
    "electrical",
    "plumbing",
    "finishing",
    "fire_safety",
    "waterproofing",
    "concrete",
    "handover",
    "custom",
  ],
  certificateType: [
    "material",
    "work_acceptance",
    "commissioning",
    "fire_safety",
    "electrical",
    "lab_test",
    "other",
  ],
  defectCategory: [
    "structural",
    "finishing",
    "electrical",
    "plumbing",
    "hvac",
    "waterproofing",
    "facade",
    "joinery",
    "safety",
    "cleanliness",
    "other",
  ],
  responsibleParty: ["own_crew", "subcontractor", "supplier", "designer", "client", "unknown"],
  defectAction: ["assign", "resolve", "verify", "reopen", "status"],
  documentType: [
    "drawing",
    "specification",
    "method_statement",
    "calculation",
    "permit",
    "contract",
    "report",
    "certificate",
    "photo_log",
    "other",
  ],
  discipline: [
    "general",
    "architectural",
    "structural",
    "electrical",
    "mechanical",
    "plumbing",
    "hvac",
    "civil",
    "geotechnical",
    "fire_safety",
    "landscape",
  ],
  confidentiality: ["internal", "restricted", "confidential"],
  distributionPurpose: [
    "for_information",
    "for_review",
    "for_approval",
    "for_construction",
    "for_record",
  ],
  baselineRow: ["on_track", "delayed", "ahead", "removed", "added"],
  entity: [
    "construction_wbs_node",
    "construction_schedule",
    "construction_milestone",
    "construction_task",
    "construction_daily_report",
    "construction_daily_report_attachment",
    "progress_update",
    "progress_measurement",
    "progress_evidence",
    "construction_inspection",
    "construction_inspection_template",
    "construction_inspection_evidence",
    "construction_quality_certificate",
    "construction_defect",
    "construction_document",
    "construction_document_revision",
    "construction_transmittal",
  ],
};

/**
 * Гурӯҳҳое, ки матнашон метавонад бо худи рамз ЯКХЕЛА бошад.
 *
 * Танҳо воҳидҳои ченак: `m`, `kg`, `set`, `lm`, `shift` дар англисӣ айнан
 * рамзанд ва ин ДУРУСТ аст — дар сутуни миқдор корбар маҳз рамзи кӯтоҳро
 * интизор аст. Ҳамаи гурӯҳҳои дигар бояд матни воқеӣ дошта бошанд.
 */
const RAW_CODE_ALLOWED_GROUPS = new Set(["measurementUnit"]);

/**
 * Соҳибии префикси калид: `номи namespace -> префиксҳои он`.
 *
 * *** ЧАРО ХАРИТА, НА ҚОИДАИ «префикс = номи namespace» ***
 * Дар CRM ҳар namespace як префикси ҳамном дошт. Ин ҷо ду истисно ҳаст ва
 * ҳарду ҚАСДАНанд:
 *   `status`  — ҳамаи гурӯҳҳои enum-ро дар шакли ҲАМВОР нигоҳ медорад, зеро
 *               компонентҳои муштарак калидро ҳамчун «namespace + код»
 *               месозанд ва сатҳи иловагии `status.` онҳоро вайрон мекард;
 *   `pickers` — се префикси хурди ҲАМОН қабат (`evidence`, `assignee`,
 *               `location`) — ҳамагӣ 13 калид, ки якҷоя тағйир меёбанд.
 * Харита ин истисноҳоро ОШКОР мекунад: калиди нав дар ҷои нодуруст тестро
 * сурх мекунад, на ин ки хомӯшона мегузарад.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["construction.common."],
  status: Object.keys(ENUM_GROUPS).map((group) => `construction.${group}.`),
  errors: ["construction.errors."],
  validation: ["construction.validation."],
  timeline: ["construction.timeline."],
  approval: ["construction.approval."],
  audit: ["construction.audit."],
  pickers: ["construction.evidence.", "construction.assignee.", "construction.location."],
  wbs: ["construction.wbs."],
  schedule: ["construction.schedule."],
  tasks: ["construction.tasks."],
  dailyReports: ["construction.dailyReports."],
  progress: ["construction.progress."],
  inspections: ["construction.inspections."],
  defects: ["construction.defects."],
  documents: ["construction.documents."],
  analytics: ["construction.analytics."],
};

/**
 * Калидҳое, ки қабати муштараки dashboard ВОҚЕАН талаб мекунад.
 *
 * *** ИН МУҲИМТАРИН РӮЙХАТИ ФАЙЛ АСТ ***
 * Он аз `apps/dashboard/app/features/construction/shared/**` нусхабардорӣ
 * шудааст. Пакети i18n ба app вобастагӣ надорад ва аз он import карда
 * наметавонад, бинобар ин қарордод ин ҷо ҳамчун literal-и МУСТАҚИЛ такрор
 * мешавад — маҳз ҳамон коре, ки дар Phase 4.5 карда нашуд ва ҳарду тараф
 * шакли худро сохтанд.
 *
 * Калидҳои динамикӣ (`construction.status.<код>`, `construction.role.<код>` …)
 * ин ҷо НЕСТанд: онҳо тавассути `ENUM_GROUPS` пурра санҷида мешаванд.
 */
const SHARED_COMPONENT_KEYS = [
  // ConstructionPageHeader
  "construction.common.breadcrumbs",
  "construction.common.back",
  // ConstructionDialog
  "construction.common.irreversible",
  "construction.common.cancel",
  "construction.common.saving",
  "construction.common.confirm",
  "construction.common.submitInProgress",
  // ConstructionFilters
  "construction.common.filters",
  "construction.common.activeFilters",
  "construction.common.clearFilters",
  // primitives.tsx — ҳолатҳои саҳифа
  "construction.common.loading",
  "construction.common.loadingMore",
  "construction.common.emptyTitle",
  "construction.common.emptyHint",
  "construction.common.errorTitle",
  "construction.common.errorHint",
  "construction.common.forbiddenTitle",
  "construction.common.forbiddenHint",
  "construction.common.notFoundTitle",
  "construction.common.notFoundHint",
  "construction.common.ruleTitle",
  "construction.common.ruleHint",
  "construction.common.noResults",
  "construction.common.noResultsHint",
  // ConstructionDateRange
  "construction.common.noDate",
  "construction.common.planned",
  "construction.common.actual",
  "construction.common.delay",
  "construction.common.ahead",
  "construction.common.onTime",
  "construction.common.days",
  // ConstructionProgressBar
  "construction.common.plannedProgress",
  "construction.common.unknown",
  // ConstructionPriorityBadge
  "construction.common.levelOf",
  // ConstructionVersionConflictDialog
  "construction.common.reload",
  "construction.common.unsavedChanges",
  "construction.common.leaveWithoutSaving",
  "construction.common.stayOnPage",
  "construction.errors.title",
  "construction.errors.stale_version",
  "construction.errors.requestId",
  "construction.errors.reportHint",
  "construction.errors.unknown",
  // shared/errors.ts
  "construction.errors.network",
  "construction.errors.forbidden",
  "construction.errors.notFound",
  "construction.errors.rate_limit_exceeded",
  "construction.errors.requiredPermission",
  "construction.validation.invalid",
  "construction.validation.required",
  "construction.validation.emptyNotAllowed",
  "construction.validation.selectValue",
  "construction.validation.duplicateValue",
  "construction.validation.tooLong",
  "construction.validation.tooShort",
  "construction.validation.tooLarge",
  "construction.validation.tooSmall",
  "construction.validation.tooManyDecimals",
  "construction.validation.notANumber",
  "construction.validation.negativeNotAllowed",
  "construction.validation.invalidDate",
  "construction.validation.invalidTime",
  "construction.validation.fileRequired",
  "construction.validation.reasonRequired",
  // ConstructionTimeline
  "construction.timeline.title",
  "construction.timeline.tableCaption",
  "construction.timeline.viewSwitch",
  "construction.timeline.view.timeline",
  "construction.timeline.view.table",
  "construction.timeline.loadMore",
  "construction.timeline.actorSystem",
  "construction.timeline.empty",
  "construction.timeline.emptyHint",
  "construction.timeline.column.occurredAt",
  "construction.timeline.column.entity",
  "construction.timeline.column.fromStatus",
  "construction.timeline.column.toStatus",
  "construction.timeline.column.reason",
  "construction.timeline.column.changedBy",
  // ConstructionApprovalPanel
  "construction.approval.title",
  "construction.approval.empty",
  "construction.approval.emptyHint",
  "construction.approval.unknownApprover",
  "construction.approval.approve",
  "construction.approval.reject",
  "construction.approval.approveTitle",
  "construction.approval.rejectTitle",
  "construction.approval.approveMessage",
  "construction.approval.rejectMessage",
  "construction.approval.note",
  "construction.approval.noteOptional",
  // ConstructionAuditSummary
  "construction.audit.title",
  "construction.audit.created",
  "construction.audit.updated",
  "construction.audit.version",
  "construction.audit.archived",
  "construction.audit.archivedYes",
  "construction.audit.systemActor",
  // ConstructionEvidenceGallery
  "construction.evidence.title",
  "construction.evidence.empty",
  "construction.evidence.emptyHint",
  "construction.evidence.unnamed",
  "construction.evidence.notReady",
  "construction.common.download",
  "construction.common.remove",
  // ConstructionAssigneePicker
  "construction.assignee.one",
  "construction.assignee.many",
  "construction.assignee.empty",
  "construction.assignee.limitReached",
  "construction.assignee.manualHint",
  // ConstructionLocationPicker
  "construction.location.kind",
  "construction.location.label",
  "construction.location.manualHint",
  "construction.common.all",
  "construction.common.none",
  "construction.common.required",
  "construction.common.retry",
];

/**
 * Намунаҳои ПЕШФАРЗи компонентҳои муштарак.
 *
 * Сарчашма: қиматҳои пешфарзи `namespace`/`kindNamespace`/`statusNamespace` дар
 * `shared/components/*.tsx`. Агар компонент namespace-и худро иваз кунад ва ин
 * ҷо гурӯҳи мувофиқ набошад, тест сурх мешавад — на браузер.
 */
const SHARED_COMPONENT_NAMESPACES = [
  "status", // ConstructionStatusBadge, ConstructionTimeline, ConstructionApprovalPanel
  "priority", // ConstructionPriorityBadge
  "severity", // ConstructionPriorityBadge (варианти шиддат)
  "decision", // ConstructionApprovalPanel
  "evidenceKind", // ConstructionEvidenceGallery
  "fileStatus", // ConstructionEvidenceGallery
  "locationKind", // ConstructionLocationPicker
  "role", // ConstructionAssigneePicker
  "entity", // ConstructionTimeline
  "defectStatus", // намунаи override дар `shared/__tests__/badges.test.tsx`
];

/** 17 namespace-и модул (`construction/index.ts`). */
const NAMESPACE_NAMES = [
  "common",
  "status",
  "errors",
  "validation",
  "timeline",
  "approval",
  "audit",
  "pickers",
  "wbs",
  "schedule",
  "tasks",
  "dailyReports",
  "progress",
  "inspections",
  "defects",
  "documents",
  "analytics",
];

/** Калидҳои як забон (тартиби устувор, то паёми фарқият доимӣ бошад). */
const keysOf = (locale: Locale): string[] => Object.keys(constructionMessages[locale]).sort();

describe("construction i18n parity", () => {
  it("defines the same key set in tg, ru and en", () => {
    const reference = new Set(keysOf("tg"));

    // Фарқиятро ҶАМЪ мекунем ва ЯКҶОЯ нишон медиҳем: `expect`-и дохили ҳалқа
    // дар аввалин калиди камбуд меистод ва боқимондаро пинҳон мекард.
    const missing: string[] = [];
    const extra: string[] = [];

    for (const locale of LOCALES) {
      if (locale === "tg") continue;
      const current = new Set(keysOf(locale));
      for (const key of reference) {
        if (!current.has(key)) missing.push(`${locale}: "${key}" нест (дар tg ҳаст)`);
      }
      for (const key of current) {
        if (!reference.has(key)) extra.push(`${locale}: "${key}" зиёдатӣ (дар tg нест)`);
      }
    }

    expect([...missing, ...extra]).toEqual([]);
  });

  it("prefixes every construction key with `construction.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("construction.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("keeps every key inside a prefix its own namespace owns", () => {
    const wrong: string[] = [];
    for (const [name, namespace] of constructionNamespaces) {
      const prefixes = NAMESPACE_PREFIXES[name] ?? [];
      for (const locale of LOCALES) {
        for (const key of Object.keys(namespace[locale])) {
          if (!prefixes.some((prefix) => key.startsWith(prefix))) {
            wrong.push(`${name}/${locale}: ${key}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("gives no two namespaces an overlapping prefix", () => {
    // Агар ду namespace ҳамон префиксро даъво кунанд, тести боло маънои худро
    // гум мекард: калиди ҷойивазкарда дар ҳарду ҷо «дуруст» менамуд.
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const [name, prefixes] of Object.entries(NAMESPACE_PREFIXES)) {
      for (const prefix of prefixes) {
        for (const [other, otherName] of seen) {
          if (prefix.startsWith(other) || other.startsWith(prefix)) {
            clashes.push(`${name}:${prefix} ↔ ${otherName}:${other}`);
          }
        }
        seen.set(prefix, name);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("never leaves an empty value", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(constructionMessages[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    // Пакет функсияи интерполятсия надорад — `{count}`-и боқимонда рост ба
    // корбар мерасид. Матнҳо бояд бе placeholder навишта шаванд.
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(constructionMessages[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("never leaves an untranslated ASCII-only value in tg or ru", () => {
    // Матни кириллӣ интизор аст. Сатри пурра лотинӣ дар tg/ru аломати он аст,
    // ки арзиши англисӣ нусхабардорӣ шуда, тарҷума фаромӯш шудааст.
    // Истисно: рамзҳои кӯтоҳ (воҳиди ченак, «HVAC»), бинобар ин танҳо сатрҳои
    // дарозтар аз 3 аломат санҷида мешаванд.
    const suspicious: string[] = [];
    for (const locale of ["tg", "ru"] as Locale[]) {
      for (const [key, value] of Object.entries(constructionMessages[locale])) {
        if (value.length > 3 && !/[Ѐ-ӿ]/.test(value)) {
          suspicious.push(`${locale}: ${key} = "${value}"`);
        }
      }
    }
    expect(suspicious).toEqual([]);
  });

  it("mixes no alphabet inside a single word", () => {
    // Хатои ҲАМСОЯ ба тести болоӣ ва барои он нонамоён: матн кириллӣ аст,
    // вале ЯК калима бо ҳарфи лотинӣ навишта шудааст («Ҳамаи marraҳо» дар
    // луғати маҳаллии dashboard). Тести «пурра лотинӣ» онро намебинад, зеро
    // сатр ҳарфи кириллӣ дорад.
    //
    // Калимаи алоҳидаи лотинӣ («CSV», «WBS», «HVAC») иҷозат аст — санҷиш маҳз
    // ба сатҳи КАЛИМА мераваду халос.
    const mixed: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(constructionMessages[locale])) {
        for (const word of value.match(/\p{L}+/gu) ?? []) {
          if (/[Ѐ-ӿ]/.test(word) && /[A-Za-z]/.test(word)) {
            mixed.push(`${locale}: ${key} = "${value}" -> "${word}"`);
          }
        }
      }
    }
    expect(mixed).toEqual([]);
  });
});

describe("construction i18n merge", () => {
  it("throws when two namespaces define the same key", () => {
    const first: ConstructionNamespace = {
      tg: { "construction.a.title": "Як" },
      ru: { "construction.a.title": "Один" },
      en: { "construction.a.title": "One" },
    };
    const second: ConstructionNamespace = {
      tg: { "construction.a.title": "Ду" },
      ru: { "construction.a.title": "Два" },
      en: { "construction.a.title": "Two" },
    };

    expect(() =>
      mergeConstructionNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/construction\.a\.title/);
  });

  it("keeps every namespace value in the merged dictionary", () => {
    for (const [, namespace] of constructionNamespaces) {
      for (const locale of LOCALES) {
        for (const [key, value] of Object.entries(namespace[locale])) {
          expect(constructionMessages[locale][key]).toBe(value);
        }
      }
    }
  });

  it("registers every namespace file exactly once", () => {
    const names = constructionNamespaces.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(NAMESPACE_NAMES);
  });
});

describe("construction error messages", () => {
  it("has a message for all 24 Phase-5 error codes in every locale", () => {
    expect(CONSTRUCTION_ERROR_CODES).toHaveLength(24);

    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of CONSTRUCTION_ERROR_CODES) {
        if (constructionMessages[locale][`construction.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("has a message for the shared transport error codes too", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SHARED_ERROR_CODES) {
        if (constructionMessages[locale][`construction.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("has the generic error keys the UI needs", () => {
    for (const locale of LOCALES) {
      for (const key of [
        "construction.errors.unknown",
        "construction.errors.network",
        "construction.errors.forbidden",
        "construction.errors.notFound",
        "construction.errors.requestId",
        "construction.errors.reportHint",
      ]) {
        expect(constructionMessages[locale][key]).toBeTypeOf("string");
      }
    }
  });

  it("gives each Phase-5 code its own message, not the generic fallback", () => {
    const generic = new Set(
      LOCALES.map((locale) => constructionMessages[locale]["construction.errors.unknown"])
    );
    for (const locale of LOCALES) {
      for (const code of CONSTRUCTION_ERROR_CODES) {
        expect(generic.has(constructionErrorMessage(locale, code))).toBe(false);
      }
    }
  });

  it("falls back to the unknown message for an unmapped code", () => {
    expect(constructionErrorMessage("tg", "totally_unknown_code")).toBe(
      constructionMessages.tg["construction.errors.unknown"]
    );
  });

  it("prefers an explicit fallback over the unknown message", () => {
    expect(constructionErrorMessage("ru", "totally_unknown_code", "backend text")).toBe(
      "backend text"
    );
  });

  it("tells task_stale_version apart from the generic conflict message", () => {
    // 409-и вазифа паёми худро дорад: «сабтро корбари дигар тағйир дод» кофӣ
    // нест, корбар бояд фаҳмад, ки маҳз ВАЗИФА тағйир ёфт.
    for (const locale of LOCALES) {
      expect(constructionErrorMessage(locale, "task_stale_version")).not.toBe(
        constructionMessages[locale]["construction.errors.conflict"]
      );
    }
  });
});

describe("construction enum labels", () => {
  it("labels every backend enum code in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        for (const code of codes) {
          const key = `construction.${group}.${code}`;
          if (constructionMessages[locale][key] === undefined) {
            missing.push(`${locale}: ${key}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("defines no enum key the backend does not have", () => {
    // Ҳимояи муқобил: калиди «худсохт» дар `status.ts` маънои онро дорад, ки
    // ё рамз дар backend ҳазф шудааст, ё дар ин ҷо хатои имло рафтааст.
    const known = new Set<string>();
    for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
      for (const code of codes) known.add(`construction.${group}.${code}`);
    }

    const unexpected = Object.keys(statusNamespace.tg).filter((key) => !known.has(key));
    expect(unexpected).toEqual([]);
  });

  it("covers every default namespace the shared components build keys from", () => {
    // `ConstructionStatusBadge` ва ҳамсояҳояш калидро ҳамчун
    // «namespace + нуқта + код» месозанд. Агар гурӯҳи мувофиқ набошад, ҳар
    // нишонаи он экран матни хом чоп мекунад.
    const missing = SHARED_COMPONENT_NAMESPACES.filter(
      (group) => ENUM_GROUPS[group] === undefined
    );
    expect(missing).toEqual([]);
  });

  it("never shows the raw backend code to the user", () => {
    // Маҳз ҳамин чизест, ки бахши «ҳолат ва шиддат ҳатман тарҷума шавад»
    // талаб мекунад. Воҳидҳои ченак истиснои эълоншудаанд.
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
        if (RAW_CODE_ALLOWED_GROUPS.has(group)) continue;
        for (const code of codes) {
          if (constructionStatusLabel(locale, group, code) === code) {
            raw.push(`${locale}: ${group}.${code}`);
          }
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it("resolves the generic status group for every domain status code", () => {
    // Домен метавонад namespace надиҳад — он гоҳ пешфарзи `construction.status`
    // кор мекунад. Пас гурӯҳи умумӣ бояд ҳамаи рамзҳои гурӯҳҳои домениро дошта
    // бошад, вагарна як экран матн медиҳад ва дигаре рамзи хом.
    const domainStatusGroups = [
      "wbsStatus",
      "scheduleStatus",
      "milestoneStatus",
      "taskStatus",
      "dailyReportStatus",
      "progressStatus",
      "inspectionStatus",
      "itemResult",
      "certificateStatus",
      "defectStatus",
      "documentStatus",
      "transmittalStatus",
    ];
    const generic = new Set(ENUM_GROUPS.status);
    const missing: string[] = [];
    for (const group of domainStatusGroups) {
      for (const code of ENUM_GROUPS[group] ?? []) {
        if (!generic.has(code)) missing.push(`${group}.${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("resolves the generic priority group for every domain priority scale", () => {
    const generic = new Set(ENUM_GROUPS.priority);
    const missing: string[] = [];
    for (const group of [
      "taskPriority",
      "defectPriority",
      "defectSeverity",
      "issueSeverity",
      "itemSeverity",
    ]) {
      for (const code of ENUM_GROUPS[group] ?? []) {
        if (!generic.has(code)) missing.push(`${group}.${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("keeps severity scales distinct from priority scales", () => {
    // `low` дар шиддат ва `low` дар аввалият ду калиди ҷудогонаанд — вагарна
    // як ҷадвал матни ҷадвали дигарро мегирад.
    for (const locale of LOCALES) {
      expect(constructionStatusLabel(locale, "defectSeverity", "low")).not.toBe("");
      expect(constructionStatusLabel(locale, "defectPriority", "low")).not.toBe("");
      expect(constructionStatusLabel(locale, "defectPriority", "normal")).not.toBe("normal");
    }
  });

  it("falls back to the raw code for an unknown enum value", () => {
    // Backend метавонад рамзи НАВ илова кунад. Он гоҳ худи рамз камаш ҳақиқат
    // аст — калиди хоми `construction.taskStatus.foo` не.
    expect(constructionStatusLabel("tg", "taskStatus", "brand_new_status")).toBe(
      "brand_new_status"
    );
    expect(constructionStatusLabel("en", "totallyUnknownGroup", "x")).toBe("x");
  });

  it("returns an empty string for an empty code", () => {
    for (const locale of LOCALES) {
      expect(constructionStatusLabel(locale, "defectCategory", "")).toBe("");
    }
  });
});

describe("construction shared component contract", () => {
  it("defines every key the dashboard shared layer asks for", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of SHARED_COMPONENT_KEYS) {
        if (constructionMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(
      missing,
      "Компоненти муштараки dashboard калиди мавҷуднабударо мехонад — " +
        "дар браузер ба ҷои матн худи калид чоп мешавад."
    ).toEqual([]);
  });

  it("lists no duplicate in the shared-key contract", () => {
    // Такрор дар рӯйхат хатои механикист ва «пӯшиши» бардурӯғ месозад.
    const seen = new Set<string>();
    const duplicates = SHARED_COMPONENT_KEYS.filter((key) => {
      if (seen.has(key)) return true;
      seen.add(key);
      return false;
    });
    expect(duplicates).toEqual([]);
  });
});

describe("construction keys inside the package dictionary", () => {
  // *** ИН ГУРӮҲ САБТИ ДОМЕНРО МЕСАНҶАД ***
  //
  // `construction/` ПАПКА аст, на файли решагӣ, бинобар ин тести
  // `i18n.test.ts` («registers every dictionary module that exists on disk»)
  // онро бо `import.meta.glob("./*.ts")` НАМЕБИНАД — ҳамон тавре ки `crm/` ва
  // `public/`-ро намебинад. Пас ягона муҳофиз ҳамин ҷост: агар
  // `constructionMessages` ба `DOMAIN_DICTIONARIES` дар
  // `packages/i18n/src/index.ts` илова нашавад, `translate()` калиди хомро
  // бармегардонад ва саҳифаҳо ба ҷои матн `construction.tasks.title` чоп
  // мекунанд — маҳз ҳамон камбудии `publicContent`/`officeSettings`.
  it("exposes every construction key through translate()", () => {
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (translate(locale, key) !== constructionMessages[locale][key]) {
          unreachable.push(`${locale}: ${key}`);
        }
      }
    }
    expect(
      unreachable,
      "Домени `construction` дар `DOMAIN_DICTIONARIES` сабт нашудааст. " +
        "Ба `packages/i18n/src/index.ts` илова кунед: " +
        'import { constructionMessages } from "./construction"; ' +
        'ва сатри ["construction", constructionMessages] дар `DOMAIN_DICTIONARIES`.'
    ).toEqual([]);
  });

  it("is reachable through hasTranslation() too", () => {
    for (const locale of LOCALES) {
      expect(hasTranslation(locale, "construction.common.moduleTitle")).toBe(true);
      expect(hasTranslation(locale, "construction.errors.wbs_cycle_detected")).toBe(true);
    }
  });

  it("overwrites no Phase-1/2 key", () => {
    // Ҳамаи калидҳои сохтмон префикси `construction.` доранд, ва ягон калиди
    // кӯҳна бо он сар намешавад — пас spread дар `DICTS` ҳеҷ чизро гум карда
    // наметавонад.
    const constructionKeys = new Set(keysOf("tg"));
    const legacy = localeKeys("tg").filter((key) => !key.startsWith("construction."));
    expect(legacy.filter((key) => constructionKeys.has(key))).toEqual([]);
    expect(legacy.length).toBeGreaterThan(0);
  });
});
