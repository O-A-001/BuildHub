// Ҷавобҳои `/construction/analytics/*` -> сатрҳои ЯГОНАИ намоиш.
//
// *** ЧАРО ТАБДИЛ СОФ ВА ҶУДО АСТ (дарси Phase 4.5) ***
// Дар Phase 4.5 ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард: frontend майдонро аз fixture-и ХУДАШ мехонд ва ном мувофиқ набуд.
// Ин ҷо ҳар майдон АЙНАН аз `serializers_analytics.py` гирифта шудааст ва
// `__tests__/contract.test.ts` рӯйхати майдонҳоро бо literal-и МУСТАҚИЛ
// муқоиса мекунад — тахмин ҷои холӣ надорад.
//
// *** ЧАРО ҚИМАТ ҲАМЕША САТР МЕМОНАД ***
// Фоиз, ҳисса, соат ва рӯз дар backend `Decimal`-и ба сатр табдилшуда
// мебошанд (`COERCE_DECIMAL_TO_STRING`). `parseFloat("33.33")` ба
// 33.329999999999998 меафтад ва ҷамъи фоизҳо аз ҳисоби сервер фарқ мекард.
// Ин ҷо ҳеҷ ҳисоб намешавад — танҳо интихоб ва номгузорӣ.
//
// `kind` ба UI мегӯяд, ки пас аз рақам чӣ гузорад (`%`, «рӯз», «соат»).
// Худи UI матни воҳидро аз i18n мегирад, бинобар ин ин файл ба забон вобаста
// НЕСТ ва бе `LocaleProvider` санҷида мешавад.

import type {
  ConstructionDailyReportAnalytics,
  ConstructionDefectAnalytics,
  ConstructionDocumentAnalytics,
  ConstructionInspectionAnalytics,
  ConstructionProgressAnalytics,
  ConstructionScheduleAnalytics,
  ConstructionSummary,
  ConstructionTaskAnalytics,
} from "@buildhub/types";

/** Навъи қимат — танҳо барои воҳиди намоиш, ҳеҷ мантиқи домен надорад. */
export type MetricKind = "count" | "percent" | "days" | "hours" | "decimal";

export interface MetricRow {
  /** Калиди устувор барои `key`-и React ва сутуни аввали CSV. */
  key: string;
  /** Калиди i18n-и матни намоиш. */
  labelKey: string;
  /**
   * Қимати ХОМ чунон ки backend дод.
   *
   * `null` маънои «ҳисоб маъно надорад»-ро дорад (миёна бе сатр), на «сифр» —
   * ва UI бояд ҳамин фарқро нишон диҳад.
   */
  value: string | null;
  kind: MetricKind;
}

export interface MetricGroup {
  key: string;
  labelKey: string;
  rows: MetricRow[];
}

/** Сатри шумора (`IntegerField`). */
function count(key: string, labelKey: string, value: number): MetricRow {
  return { key, labelKey, value: String(value), kind: "count" };
}

/** Сатри қимати `Decimal`-и ба сатр табдилшуда. */
function decimal(
  key: string,
  labelKey: string,
  value: string | null,
  kind: MetricKind
): MetricRow {
  // Сатри холии сервер ҳамон «нест» аст: `""%` дар экран бемаъно менамуд.
  return { key, labelKey, value: value === null || value === "" ? null : value, kind };
}

const L = "construction.analytics.metric";

// =============================================================================
// SUMMARY — `ConstructionSummarySerializer`
// =============================================================================
/**
 * Сарлавҳаи dashboard ҳамчун ҳафт гурӯҳ.
 *
 * Гурӯҳҳо ҳамон тартиби serializer-ро нигоҳ медоранд: корбар рақамҳоро бо
 * ҳамон тартиб дар ҳуҷҷати API мебинад ва муқоиса осон мешавад.
 */
export function summaryGroups(data: ConstructionSummary): MetricGroup[] {
  return [
    {
      key: "progress",
      labelKey: "construction.common.navProgress",
      rows: [
        count(`${L}.projects`, `${L}.projects`, data.progress.projects),
        decimal(`${L}.planned`, "construction.common.planned", data.progress.planned, "percent"),
        decimal(`${L}.actual`, "construction.common.actual", data.progress.actual, "percent"),
        decimal(`${L}.variance`, `${L}.variance`, data.progress.variance, "percent"),
        count(`${L}.atRiskProjects`, `${L}.atRiskProjects`, data.progress.at_risk_projects),
      ],
    },
    {
      key: "schedule",
      labelKey: "construction.common.navSchedule",
      rows: [
        count(`${L}.milestonesTotal`, `${L}.milestonesTotal`, data.schedule.milestones_total),
        count(`${L}.achieved`, `${L}.achieved`, data.schedule.achieved),
        count(`${L}.missed`, `${L}.missed`, data.schedule.missed),
        count(`${L}.atRisk`, `${L}.atRisk`, data.schedule.at_risk),
        decimal(
          `${L}.completionRate`,
          `${L}.completionRate`,
          data.schedule.completion_rate,
          "percent"
        ),
      ],
    },
    {
      key: "tasks",
      labelKey: "construction.common.navTasks",
      rows: [
        count(`${L}.total`, "construction.common.total", data.tasks.total),
        count(`${L}.open`, "construction.common.open", data.tasks.open),
        count(`${L}.overdue`, "construction.common.overdue", data.tasks.overdue),
        count(`${L}.blocked`, `${L}.blocked`, data.tasks.blocked),
        count(`${L}.completed`, `${L}.completed`, data.tasks.completed),
        decimal(
          `${L}.taskCompletionRate`,
          `${L}.completionRate`,
          data.tasks.completion_rate,
          "percent"
        ),
      ],
    },
    {
      key: "dailyReports",
      labelKey: "construction.common.navDailyReports",
      rows: [
        count(`${L}.reportsTotal`, "construction.common.total", data.daily_reports.total),
        count(`${L}.submitted`, `${L}.submitted`, data.daily_reports.submitted),
        count(`${L}.approved`, `${L}.approved`, data.daily_reports.approved),
        count(`${L}.draft`, `${L}.draft`, data.daily_reports.draft),
      ],
    },
    {
      key: "inspections",
      labelKey: "construction.common.navInspections",
      rows: [
        count(`${L}.inspectionsTotal`, "construction.common.total", data.inspections.total),
        count(`${L}.passed`, `${L}.passed`, data.inspections.passed),
        count(`${L}.failed`, `${L}.failed`, data.inspections.failed),
        decimal(`${L}.passRate`, `${L}.passRate`, data.inspections.pass_rate, "percent"),
      ],
    },
    {
      key: "defects",
      labelKey: "construction.common.navDefects",
      rows: [
        count(`${L}.defectsTotal`, "construction.common.total", data.defects.total),
        count(`${L}.defectsOpen`, "construction.common.open", data.defects.open),
        count(`${L}.defectsOverdue`, "construction.common.overdue", data.defects.overdue),
        count(`${L}.criticalOpen`, `${L}.criticalOpen`, data.defects.critical_open),
      ],
    },
    {
      key: "documents",
      labelKey: "construction.common.navDocuments",
      rows: [
        count(`${L}.documentsTotal`, "construction.common.total", data.documents.total),
        count(`${L}.pendingReview`, `${L}.pendingReview`, data.documents.pending_review),
        count(`${L}.superseded`, `${L}.superseded`, data.documents.superseded),
        count(`${L}.unacknowledged`, `${L}.unacknowledged`, data.documents.unacknowledged),
        count(
          `${L}.expiredCertificates`,
          `${L}.expiredCertificates`,
          data.documents.expired_certificates
        ),
        count(
          `${L}.expiringCertificates`,
          `${L}.expiringCertificates`,
          data.documents.expiring_certificates
        ),
      ],
    },
  ];
}

// =============================================================================
// PROGRESS
// =============================================================================
export function progressRows(data: ConstructionProgressAnalytics): MetricRow[] {
  return [
    count(`${L}.projects`, `${L}.projects`, data.projects),
    decimal(`${L}.planned`, "construction.common.planned", data.planned, "percent"),
    decimal(`${L}.actual`, "construction.common.actual", data.actual, "percent"),
    decimal(`${L}.variance`, `${L}.variance`, data.variance, "percent"),
    decimal(`${L}.averageDelayDays`, `${L}.averageDelayDays`, data.average_delay_days, "days"),
    count(`${L}.atRiskProjects`, `${L}.atRiskProjects`, data.at_risk_projects),
    // «Кӯҳна» ҳолати ХАТОГИИ ҶАРАЁН аст, на ҳолати кор: лоиҳа метавонад
    // бе мушкил бошад, вале касе пешрафтро эълон накардааст.
    count(`${L}.staleProjects`, `${L}.staleProjects`, data.stale_projects),
  ];
}

// =============================================================================
// SCHEDULE — ду гурӯҳи ҷудогона (сатрҳо ва marraҳо)
// =============================================================================
export function scheduleGroups(data: ConstructionScheduleAnalytics): MetricGroup[] {
  const entries = data.entries;
  const milestones = data.milestones;
  return [
    {
      key: "entries",
      labelKey: `${L}.scheduleEntries`,
      rows: [
        count(`${L}.total`, "construction.common.total", entries.total),
        count(`${L}.notStarted`, `${L}.notStarted`, entries.not_started),
        count(`${L}.inProgress`, `${L}.inProgress`, entries.in_progress),
        count(`${L}.completed`, `${L}.completed`, entries.completed),
        count(`${L}.onTime`, "construction.common.onTime", entries.on_time),
        count(`${L}.finishedLate`, `${L}.finishedLate`, entries.finished_late),
        count(`${L}.overdue`, "construction.common.overdue", entries.overdue),
        count(`${L}.atRisk`, `${L}.atRisk`, entries.at_risk),
        decimal(`${L}.onTimeRate`, `${L}.onTimeRate`, entries.on_time_rate, "percent"),
        decimal(
          `${L}.averageFinishDelayDays`,
          `${L}.averageFinishDelayDays`,
          entries.average_finish_delay_days,
          "days"
        ),
        decimal(
          `${L}.averageOverdueDays`,
          `${L}.averageOverdueDays`,
          entries.average_overdue_days,
          "days"
        ),
        decimal(
          `${L}.averageDelayDays`,
          `${L}.averageDelayDays`,
          entries.average_delay_days,
          "days"
        ),
      ],
    },
    {
      key: "milestones",
      labelKey: `${L}.milestones`,
      rows: [
        count(`${L}.milestonesTotal`, "construction.common.total", milestones.total),
        count(`${L}.planned`, "construction.common.planned", milestones.planned),
        count(`${L}.atRisk`, `${L}.atRisk`, milestones.at_risk),
        count(`${L}.achieved`, `${L}.achieved`, milestones.achieved),
        count(`${L}.missed`, `${L}.missed`, milestones.missed),
        count(`${L}.cancelled`, `${L}.cancelled`, milestones.cancelled),
        count(`${L}.criticalOpen`, `${L}.criticalOpen`, milestones.critical_open),
        decimal(
          `${L}.completionRate`,
          `${L}.completionRate`,
          milestones.completion_rate,
          "percent"
        ),
        decimal(`${L}.onTimeRate`, `${L}.onTimeRate`, milestones.on_time_rate, "percent"),
        decimal(
          `${L}.averageDelayDays`,
          `${L}.averageDelayDays`,
          milestones.average_delay_days,
          "days"
        ),
      ],
    },
  ];
}

// =============================================================================
// TASKS
// =============================================================================
export function taskRows(data: ConstructionTaskAnalytics): MetricRow[] {
  return [
    count(`${L}.total`, "construction.common.total", data.total),
    count(`${L}.open`, "construction.common.open", data.open),
    count(`${L}.overdue`, "construction.common.overdue", data.overdue),
    count(`${L}.blocked`, `${L}.blocked`, data.blocked),
    count(`${L}.unassigned`, `${L}.unassigned`, data.unassigned),
    decimal(`${L}.completionRate`, `${L}.completionRate`, data.completion_rate, "percent"),
    decimal(
      `${L}.averageOpenProgress`,
      `${L}.averageOpenProgress`,
      data.average_open_progress,
      "percent"
    ),
    decimal(
      `${L}.averageVerificationHours`,
      `${L}.averageVerificationHours`,
      data.average_verification_hours,
      "hours"
    ),
    count(`${L}.createdInPeriod`, `${L}.createdInPeriod`, data.created_in_period),
    count(`${L}.completedInPeriod`, `${L}.completedInPeriod`, data.completed_in_period),
    count(`${L}.verifiedTotal`, `${L}.verifiedTotal`, data.verified_total),
  ];
}

/**
 * Тақсимоти ҳолат ҳамчун сатрҳо.
 *
 * `labelKey` намунаи `construction.<namespace>.<code>`-ро месозад — маҳз ҳамон
 * шакле, ки `constructionStatusLabel` ва `ConstructionStatusBadge` интизоранд.
 * Ҳамин як функсия барои ҳашт домен кор мекунад, бинобар ин рӯйхати ҳолатҳо
 * дар ҳеҷ ҷо такрор намешавад.
 */
export function breakdownRows<T extends object>(breakdown: T, namespace: string): MetricRow[] {
  // `T extends object`, на `Record<string, number>`: `TaskStatusBreakdown` ва
  // ҳамсояҳои он INTERFACE мебошанд ва TypeScript ба interface index
  // signature-и ноошкор НАМЕДИҲАД — `Record<string, number>` ҳар даъватро рад
  // мекард. Илова кардани `[key: string]: number` ба худи типҳо хатарнок аст:
  // он гоҳ хатои имло дар номи майдон (`by_status.drfat`) хомӯшона `undefined`
  // медод, на хатои компилятсия.
  return Object.entries(breakdown).map(([code, value]) =>
    count(`${namespace}.${code}`, `${namespace}.${code}`, Number(value))
  );
}

// =============================================================================
// DAILY REPORTS
// =============================================================================
export function dailyReportRows(data: ConstructionDailyReportAnalytics): MetricRow[] {
  return [
    count(`${L}.total`, "construction.common.total", data.total),
    count(`${L}.submitted`, `${L}.submitted`, data.submitted),
    count(`${L}.approved`, `${L}.approved`, data.approved),
    decimal(`${L}.submissionRate`, `${L}.submissionRate`, data.submission_rate, "percent"),
    decimal(`${L}.approvalRate`, `${L}.approvalRate`, data.approval_rate, "percent"),
    decimal(
      `${L}.averageApprovalHours`,
      `${L}.averageApprovalHours`,
      data.average_approval_hours,
      "hours"
    ),
    // Ду рақами ГУНОГУН бо номи ошкоро: сарлавҳаи ҳисобот ва сатрҳои қувваи
    // корӣ метавонанд фарқ кунанд ва маҳз ҳамин фарқ саволи назоратист.
    count(`${L}.workerCountReported`, `${L}.workerCountReported`, data.worker_count_reported),
    count(`${L}.workerCountDetailed`, `${L}.workerCountDetailed`, data.worker_count_detailed),
    decimal(`${L}.workerHours`, `${L}.workerHours`, data.worker_hours, "hours"),
    count(`${L}.equipmentEntries`, `${L}.equipmentEntries`, data.equipment_entries),
    decimal(`${L}.equipmentHours`, `${L}.equipmentHours`, data.equipment_hours, "hours"),
    decimal(
      `${L}.equipmentDowntimeHours`,
      `${L}.equipmentDowntimeHours`,
      data.equipment_downtime_hours,
      "hours"
    ),
    count(`${L}.issuesTotal`, `${L}.issuesTotal`, data.issues_total),
    count(`${L}.issuesUnresolved`, `${L}.issuesUnresolved`, data.issues_unresolved),
    count(`${L}.issuesCritical`, `${L}.issuesCritical`, data.issues_critical),
    count(`${L}.expectedReportDays`, `${L}.expectedReportDays`, data.expected_report_days),
    count(`${L}.reportedDays`, `${L}.reportedDays`, data.reported_days),
    count(`${L}.missingDays`, `${L}.missingDays`, data.missing_days),
  ];
}

// =============================================================================
// INSPECTIONS
// =============================================================================
export function inspectionRows(data: ConstructionInspectionAnalytics): MetricRow[] {
  return [
    count(`${L}.total`, "construction.common.total", data.total),
    // Махраҷи `pass_rate` — маҳз ҳамин, на `total`.
    count(`${L}.decided`, `${L}.decided`, data.decided),
    decimal(`${L}.passRate`, `${L}.passRate`, data.pass_rate, "percent"),
    decimal(`${L}.failRate`, `${L}.failRate`, data.fail_rate, "percent"),
    decimal(`${L}.conditionalRate`, `${L}.conditionalRate`, data.conditional_rate, "percent"),
    count(`${L}.repeatCount`, `${L}.repeatCount`, data.repeat_count),
    decimal(`${L}.repeatRate`, `${L}.repeatRate`, data.repeat_rate, "percent"),
    decimal(`${L}.averageReopened`, `${L}.averageReopened`, data.average_reopened, "decimal"),
    count(`${L}.overdueConditions`, `${L}.overdueConditions`, data.overdue_conditions),
    decimal(
      `${L}.averageDurationHours`,
      `${L}.averageDurationHours`,
      data.average_duration_hours,
      "hours"
    ),
    count(`${L}.itemsChecked`, `${L}.itemsChecked`, data.items_checked),
    count(`${L}.itemsFailed`, `${L}.itemsFailed`, data.items_failed),
    decimal(`${L}.itemFailRate`, `${L}.itemFailRate`, data.item_fail_rate, "percent"),
    count(`${L}.criticalFailures`, `${L}.criticalFailures`, data.critical_failures),
    count(
      `${L}.inspectionsWithCriticalFailure`,
      `${L}.inspectionsWithCriticalFailure`,
      data.inspections_with_critical_failure
    ),
    count(
      `${L}.correctiveActionsRequired`,
      `${L}.correctiveActionsRequired`,
      data.corrective_actions_required
    ),
  ];
}

/** `CertificateMetricsSerializer` — ЯК шакл, ду ҷавоб (санҷиш ва ҳуҷҷат). */
export function certificateRows(
  data: ConstructionInspectionAnalytics["certificates"]
): MetricRow[] {
  return [
    count(`${L}.certTotal`, "construction.common.total", data.total),
    count(`${L}.certDraft`, `${L}.draft`, data.draft),
    count(`${L}.certIssued`, `${L}.issued`, data.issued),
    count(`${L}.certRevoked`, `${L}.revoked`, data.revoked),
    count(`${L}.certExpired`, `${L}.expired`, data.expired),
    count(`${L}.certExpiringSoon`, `${L}.expiringSoon`, data.expiring_soon),
  ];
}

// =============================================================================
// DEFECTS
// =============================================================================
export function defectRows(data: ConstructionDefectAnalytics): MetricRow[] {
  return [
    count(`${L}.total`, "construction.common.total", data.total),
    count(`${L}.open`, "construction.common.open", data.open),
    count(`${L}.closed`, `${L}.closed`, data.closed),
    count(`${L}.overdue`, "construction.common.overdue", data.overdue),
    count(`${L}.criticalOpen`, `${L}.criticalOpen`, data.critical_open),
    count(`${L}.unassigned`, `${L}.unassigned`, data.unassigned),
    count(`${L}.reopenedCount`, `${L}.reopenedCount`, data.reopened_count),
    decimal(`${L}.reopenRate`, `${L}.reopenRate`, data.reopen_rate, "percent"),
    decimal(
      `${L}.averageResolutionHours`,
      `${L}.averageResolutionHours`,
      data.average_resolution_hours,
      "hours"
    ),
    decimal(
      `${L}.averageVerificationHours`,
      `${L}.averageVerificationHours`,
      data.average_verification_hours,
      "hours"
    ),
  ];
}

// =============================================================================
// DOCUMENTS
// =============================================================================
export function documentRows(data: ConstructionDocumentAnalytics): MetricRow[] {
  return [
    count(`${L}.total`, "construction.common.total", data.total),
    count(`${L}.pendingReview`, `${L}.pendingReview`, data.pending_review),
    count(`${L}.superseded`, `${L}.superseded`, data.superseded),
    // Ҳуҷҷати БЕ ревизия — сатре, ки ҳеҷ файл надорад: он на «сифр фоиз», балки
    // хатои ҷараёни ҳуҷҷатгузорист.
    count(`${L}.withoutRevision`, `${L}.withoutRevision`, data.without_revision),
  ];
}

export function documentApprovalRows(
  data: ConstructionDocumentAnalytics["approvals"]
): MetricRow[] {
  return [
    count(`${L}.approvalsTotal`, "construction.common.total", data.total),
    count(`${L}.approvalsPending`, `${L}.pending`, data.pending),
    count(`${L}.approvalsApproved`, `${L}.approved`, data.approved),
    count(`${L}.approvalsRejected`, `${L}.rejected`, data.rejected),
    decimal(
      `${L}.averageDecisionHours`,
      `${L}.averageDecisionHours`,
      data.average_decision_hours,
      "hours"
    ),
  ];
}

export function documentDistributionRows(
  data: ConstructionDocumentAnalytics["distributions"]
): MetricRow[] {
  return [
    count(`${L}.distributionsTotal`, "construction.common.total", data.total),
    count(`${L}.distributionsIssued`, `${L}.issued`, data.issued),
    count(`${L}.acknowledged`, `${L}.acknowledged`, data.acknowledged),
    count(`${L}.unacknowledged`, `${L}.unacknowledged`, data.unacknowledged),
    // «Мӯҳлат» ду маъно дорад — ин ҷо маҳз мӯҳлати ТАСДИҚИ ГИРИФТАН.
    count(
      `${L}.overdueAcknowledgement`,
      `${L}.overdueAcknowledgement`,
      data.overdue_acknowledgement
    ),
    decimal(
      `${L}.acknowledgementRate`,
      `${L}.acknowledgementRate`,
      data.acknowledgement_rate,
      "percent"
    ),
    decimal(
      `${L}.averageAcknowledgementHours`,
      `${L}.averageAcknowledgementHours`,
      data.average_acknowledgement_hours,
      "hours"
    ),
  ];
}

// =============================================================================
// Содирот
// =============================================================================
/**
 * Сатрҳои метрикаро ба ҷадвали CSV табдил медиҳад.
 *
 * `translate` матни маҳаллисозишударо медиҳад; қимат ХОМ мемонад (бе `%` ва бе
 * ҷудокунандаи ҳазорҳо), то дар Excel ҳамчун РАҚАМ хонда шавад. Воҳид дар
 * сутуни алоҳида меравад — «12.5 рӯз» дар як катак рақамро ба матн табдил
 * медод ва ҳисоби минбаъда имконнопазир мешуд.
 */
export function metricsToCsvRows(
  rows: readonly MetricRow[],
  translate: (key: string) => string
): (readonly unknown[])[] {
  return rows.map((row) => [translate(row.labelKey), row.value ?? "", row.kind]);
}
