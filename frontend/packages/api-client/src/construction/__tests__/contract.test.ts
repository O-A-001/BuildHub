// ТЕСТИ ҚАРОРДОД: типҳо ва роҳҳои модули сохтмон бо BACKEND як хел мебошанд.
//
// *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД (дарси Phase 4.5) ***
// Дар Phase 4.5 ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард: frontend майдони `filters`-ро ҳамчун вариантҳои филтр мехонд, вале
// backend дар он филтрҳои ТАТБИҚШУДА мегузошт; номи майдонҳо мувофиқ набуданд
// (`slug` бар зидди `public_slug`). Сабаб: ҳар тараф fixture-и ШАКЛИ ХУДРО
// истифода мебурд ва ҳеҷ гейт онҳоро бо ҳам намесанҷид.
//
// *** СЕ КУНҶИ МУҚОИСА ***
// Ҳар рӯйхати поён ЛИТЕРАЛИ МУСТАҚИЛ аст — бо даст навишта шудааст ва аз ҳеҷ
// код ҳосил намешавад. Тест онро ДУ бор истифода мебарад:
//   1. литерал == майдонҳои serializer-и ВОҚЕИИ Python  -> тағйири backend
//      тестро сурх мекунад;
//   2. литерал == калидҳои интерфейси TypeScript          -> drift-и frontend
//      тестро сурх мекунад.
// Агар танҳо ду тарафи КОД бо ҳам муқоиса мешуданд (чунон ки дар Phase 4.5
// буд), ду нусхаи НОДУРУСТ бо ҳам мувофиқ мемонданд ва тест сабз мешуд.
//
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро, бе import), бинобар ин
// тест дар CI-и frontend бе backend низ кор мекунад.

import { describe, expect, it } from "vitest";

import {
  actionSegments,
  backendFile,
  clientFile,
  declaredPaths,
  interfaceKeys,
  modelSerializerFields,
  routerPrefixes,
  serializerFields,
  textChoices,
  tsConstArray,
  typesFile,
} from "./backendSource";

/** Ҳамаи файлҳои типҳо — номҳо дар пакет ягонаанд, ниг. `construction/index.ts`. */
const TYPE_FILES = [
  "analytics.ts",
  "common.ts",
  "daily-reports.ts",
  "defects.ts",
  "documents.ts",
  "inspections.ts",
  "progress.ts",
  "schedule.ts",
  "tasks.ts",
  "wbs.ts",
] as const;
const ALL_TYPES = TYPE_FILES.map((name) => typesFile(name)).join("\n");

const VIEW_FILES = [
  "views_analytics.py",
  "views_wbs.py",
  "views_schedule.py",
  "views_task.py",
  "views_daily.py",
  "views_progress.py",
  "views_inspection.py",
  "views_defect.py",
  "views_document.py",
] as const;
const ALL_VIEWS = VIEW_FILES.map((name) => backendFile(name));

const CLIENT_FILES = [
  "analytics.ts",
  "daily-reports.ts",
  "defects.ts",
  "documents.ts",
  "http.ts",
  "inspections.ts",
  "progress.ts",
  "schedule.ts",
  "tasks.ts",
  "wbs.ts",
] as const;

type FieldCase = readonly [
  pythonFile: string,
  serializer: string,
  tsInterface: string,
  fields: readonly string[],
];

/**
 * `ModelSerializer`-ҳо — майдонҳо аз `Meta.fields` меоянд.
 *
 * Рӯйхатҳо бо тартиби АЛИФБОӢ навишта шудаанд, то илова кардани майдон дар
 * канори рӯйхат хатои муқоисаро пинҳон накунад.
 */
const MODEL_SERIALIZERS: readonly FieldCase[] = [
  ["serializers_wbs.py", "WbsNodeSerializer", "WbsNode", ["ancestor_ids","archived_at","code","created_at","created_by","depth","description","id","name","node_type","parent","path","project","responsible_user","responsible_user_name","row_version","sort_order","stage","status","updated_at","updated_by","weight"]],
  ["serializers_wbs.py", "ConstructionLocationSerializer", "ConstructionLocation", ["block","building","created_at","entrance","floor","id","kind","label","project","row_version","unit","updated_at","zone"]],
  ["serializers_wbs.py", "WbsTemplateSerializer", "WbsTemplate", ["code","created_at","description","id","is_active","is_system","name","node_count","row_version","scope","updated_at","version"]],
  ["serializers_wbs.py", "WbsTemplateNodeSerializer", "WbsTemplateNode", ["code","default_duration_days","depth","description","id","name","node_type","parent","path","sort_order","template","weight"]],
  ["serializers_schedule.py", "WorkingCalendarSerializer", "WorkingCalendar", ["code","created_at","description","id","is_default","name","project","row_version","timezone","updated_at","working_days"]],
  ["serializers_schedule.py", "NonWorkingDaySerializer", "NonWorkingDay", ["calendar","created_at","day","id","is_working","kind","name","note"]],
  ["serializers_schedule.py", "ConstructionScheduleSerializer", "ConstructionSchedule", ["active_baseline_id","archived_at","calendar","created_at","data_date","entry_count","id","name","notes","project","row_version","status","updated_at"]],
  ["serializers_schedule.py", "ScheduleEntrySerializer", "ScheduleEntry", ["actual_end","actual_start","created_at","deadline","duration_days","forecast_end","id","node","node_code","node_name","planned_end","planned_start","row_version","schedule","updated_at"]],
  ["serializers_schedule.py", "ConstructionMilestoneSerializer", "ConstructionMilestone", ["actual_date","allowed_transitions","archived_at","code","created_at","description","evidence","id","is_critical","name","node","owner","owner_name","planned_date","project","row_version","schedule","status","updated_at"]],
  ["serializers_schedule.py", "TaskDependencySerializer", "TaskDependency", ["created_at","dependency_type","id","lag_days","notes","predecessor","predecessor_code","project","row_version","successor","successor_code"]],
  ["serializers_schedule.py", "ScheduleBaselineSerializer", "ScheduleBaseline", ["captured_at","captured_by","captured_by_name","created_at","entry_count","id","is_active","name","reason","row_version","schedule","superseded_at"]],
  ["serializers_schedule.py", "ScheduleBaselineEntrySerializer", "ScheduleBaselineEntry", ["deadline","duration_days","id","node","node_code","node_name","planned_end","planned_start"]],
  ["serializers_task.py", "ConstructionTaskListSerializer", "ConstructionTaskListItem", ["archived_at","created_at","id","location","location_label","planned_end_date","planned_start_date","priority","progress_percent","project","project_name","responsible_user","responsible_user_name","row_version","status","title","wbs_node","wbs_node_code"]],
  ["serializers_task.py", "ConstructionTaskSerializer", "ConstructionTask", ["actual_end_date","actual_start_date","allowed_transitions","archived_at","blocked_reason","cancel_reason","checklist_items","completed_at","completed_by","created_at","description","estimated_hours","id","location","planned_end_date","planned_start_date","predecessor_ids","priority","progress_percent","project","responsible_user","responsible_user_name","row_version","started_at","status","task_assignees","title","updated_at","verified_at","verified_by","wbs_node"]],
  ["serializers_task.py", "TaskChecklistItemSerializer", "TaskChecklistItem", ["completed_at","completed_by","completed_by_name","created_at","evidence","id","is_completed","is_required","note","position","text"]],
  ["serializers_task.py", "TaskAssigneeSerializer", "TaskAssignee", ["assigned_at","assigned_by","id","note","user","user_name"]],
  ["serializers_task.py", "TaskFollowerSerializer", "TaskFollower", ["added_by","created_at","id","user","user_name"]],
  ["serializers_task.py", "TaskCommentSerializer", "TaskComment", ["author","author_name","body","created_at","edited_at","id","is_edited","task"]],
  ["serializers_task.py", "TaskAttachmentSerializer", "TaskAttachment", ["caption","content_type","created_at","file","file_status","filename","id","kind","size","task","uploaded_by","uploaded_by_name"]],
  ["serializers_task.py", "TaskHistorySerializer", "TaskHistoryEntry", ["changed_by","changed_by_name","entity_id","entity_type","from_status","id","metadata","occurred_at","reason","to_status"]],
  ["serializers_daily.py", "DailySiteReportSerializer", "DailySiteReport", ["allowed_transitions","approved_at","attachments","author","created_at","created_by","equipment_entries","id","is_editable","issues","material_notes","project","reject_reason","report_date","row_version","shift","site_conditions","status","submitted_at","supervisor","temperature_c","updated_at","weather","weather_source","work_entries","worker_count","worker_entries"]],
  ["serializers_daily.py", "DailySiteReportListSerializer", "DailySiteReportListItem", ["approved_at","author","created_at","id","project","report_date","row_version","shift","status","submitted_at","supervisor","temperature_c","weather","worker_count"]],
  ["serializers_daily.py", "DailyReportWorkEntrySerializer", "DailyReportWorkEntry", ["description","id","location","quantity","sort_order","unit_of_measure","wbs_node"]],
  ["serializers_daily.py", "DailyReportWorkerEntrySerializer", "DailyReportWorkerEntry", ["contractor_label","count","hours","id","man_hours","sort_order","trade"]],
  ["serializers_daily.py", "DailyReportEquipmentEntrySerializer", "DailyReportEquipmentEntry", ["downtime_hours","hours_used","id","label","notes","sort_order"]],
  ["serializers_daily.py", "DailyReportMaterialNoteSerializer", "DailyReportMaterialNote", ["id","kind","material_label","note","quantity","sort_order","unit_of_measure"]],
  ["serializers_daily.py", "DailyReportIssueSerializer", "DailyReportIssue", ["description","id","resolved","resolved_at","severity","sort_order"]],
  ["serializers_daily.py", "DailyReportAttachmentSerializer", "DailyReportAttachment", ["caption","content_type","created_at","file","file_status","id","issue","kind","original_filename","report","row_version","size"]],
  ["serializers_progress.py", "ProgressUpdateSerializer", "ProgressUpdate", ["allowed_transitions","approved_at","archived_at","created_at","delta_percent","evidence_count","id","location","method","note","percent","previous_percent","project","reported_at","reported_by","reported_by_name","reversal_of","row_version","status","task_id","updated_at","wbs_node","wbs_node_code"]],
  ["serializers_progress.py", "ProgressMeasurementSerializer", "ProgressMeasurement", ["allowed_transitions","approved_at","archived_at","completed_quantity","created_at","cumulative","id","idempotency_key","increment","is_reversal","location","measured_at","measured_by","measured_by_name","note","planned_quantity","previous_quantity","progress_update","project","reversal_of","row_version","status","task_id","unit","updated_at","wbs_node","wbs_node_code"]],
  ["serializers_progress.py", "ProgressEvidenceSerializer", "ProgressEvidence", ["caption","captured_at","content_type","created_at","file","file_name","file_size","file_status","id","is_private","kind","location","measurement","progress_update","project","row_version","updated_at"]],
  ["serializers_progress.py", "ProgressSnapshotSerializer", "ProgressSnapshot", ["actual_progress","at_risk","created_at","forecast_completion","id","is_stale","last_progress_at","method","planned_progress","project","row_version","schedule_delay_days","snapshot_date","variance","wbs_node"]],
  ["serializers_progress.py", "ProgressApprovalSerializer", "ProgressApproval", ["approved_percent","approved_quantity","decided_at","decided_by","decided_by_name","decision","id","measurement","note","progress_update","project"]],
  ["serializers_inspection.py", "InspectionTemplateItemSerializer", "InspectionTemplateItem", ["acceptance_criteria","code","description","id","is_critical","requires_evidence","sort_order","title"]],
  ["serializers_inspection.py", "InspectionTemplateSerializer", "InspectionTemplate", ["archived_at","code","created_at","description","id","inspection_type","is_active","items","name","row_version","updated_at","version"]],
  ["serializers_inspection.py", "InspectionItemResultSerializer", "InspectionItemResult", ["checked_at","checked_by","comment","corrective_action_required","id","is_critical","item_key","requires_evidence","result","row_version","severity","sort_order","title"]],
  ["serializers_inspection.py", "InspectionEvidenceSerializer", "InspectionEvidence", ["caption","captured_at","content_type","created_at","file","file_status","id","inspection","item_key","item_result","original_filename","row_version","size"]],
  ["serializers_inspection.py", "InspectionApprovalSerializer", "InspectionApproval", ["approver","comment","created_at","decided_at","decision","id","status_at_decision"]],
  ["serializers_inspection.py", "InspectionListSerializer", "InspectionListItem", ["approved_at","completed_at","conditions_due_at","created_at","id","inspection_type","inspector","location","project","reopened_count","result_summary","row_version","scheduled_at","started_at","status","template","template_version","title","updated_at"]],
  // Phase 15: `allowed_actions` илова шуд ва `allowed_transitions` МОНД.
  // Ҳарду қасдан: майдони кӯҳна рӯйхати соддаи ҳолат аст ва мизоҷони мавҷуд
  // ба он такя мекунанд; майдони нав `requires_reason`/`required_permission`
  // медиҳад — бе он UI-и саҳроӣ маҷбур мешуд матритсаро худаш такрор кунад.
  ["serializers_inspection.py", "InspectionSerializer", "Inspection", ["allowed_actions","allowed_transitions","approvals","approved_at","approved_by","completed_at","conditions_due_at","created_at","evidence","id","inspection_type","inspector","item_results","location","notes","project","reopened_count","result_summary","row_version","scheduled_at","started_at","status","template","template_snapshot","template_version","title","updated_at"]],
  ["serializers_inspection.py", "QualityCertificateSerializer", "QualityCertificate", ["certificate_type","created_at","expires_at","file","file_status","id","inspection","is_expired","issue_date","issuer","notes","number","original_filename","project","revoked_at","revoked_reason","row_version","status","updated_at"]],
  ["serializers_defect.py", "DefectSerializer", "ConstructionDefect", ["archived_at","assigned_to","assigned_to_name","category","created_at","description","detected_at","due_date","id","is_overdue","location","location_label","priority","project","reopened_count","resolution_note","resolved_at","resolved_by","responsible_party","responsible_party_kind","row_version","severity","short_code","source_inspection","source_task","status","title","updated_at","verified_at","verified_by"]],
  ["serializers_defect.py", "DefectListSerializer", "ConstructionDefectListItem", ["archived_at","assigned_to","assigned_to_name","category","detected_at","due_date","id","location","location_label","priority","project","project_name","reopened_count","row_version","severity","short_code","status","title"]],
  ["serializers_defect.py", "DefectCommentSerializer", "DefectComment", ["author","author_name","body","created_at","defect","id","is_internal"]],
  ["serializers_defect.py", "DefectAssignmentSerializer", "DefectAssignment", ["assigned_at","assigned_by","assigned_to","assigned_to_name","defect","due_date","id","is_current","note","released_at"]],
  ["serializers_defect.py", "DefectVerificationSerializer", "DefectVerification", ["attempt","defect","id","note","passed","resolved_by","verified_at","verified_by","verified_by_name"]],
  ["serializers_defect.py", "DefectEvidenceSerializer", "DefectEvidence", ["caption","content_type","created_at","defect","file","file_name","file_status","id","kind","taken_at","uploaded_by"]],
  ["serializers_defect.py", "DefectHistorySerializer", "DefectHistoryEntry", ["changed_by","changed_by_name","entity_id","entity_type","from_status","id","metadata","occurred_at","project","reason","to_status"]],
  ["serializers_document.py", "ConstructionDocumentRevisionSerializer", "ConstructionDocumentRevision", ["checksum","content_type","created_at","created_by","document","file_size","file_status","id","is_immutable","issued_at","notes","original_filename","revision_code","row_version","updated_at"]],
  ["serializers_document.py", "ConstructionDocumentSerializer", "ConstructionDocument", ["approver","archived_at","author","confidentiality","created_at","created_by","current_revision","description","discipline","doc_type","document_number","effective_date","id","location","project","reviewer","revisions_count","row_version","status","superseded_by","superseded_date","title","updated_at"]],
  ["serializers_document.py", "ConstructionDocumentListSerializer", "ConstructionDocumentListItem", ["archived_at","confidentiality","current_revision","current_revision_code","discipline","doc_type","document_number","effective_date","id","project","row_version","status","title","updated_at"]],
  ["serializers_document.py", "ConstructionDocumentApprovalSerializer", "ConstructionDocumentApproval", ["approver","comment","decided_at","decision","document","id","revision","row_version","sequence"]],
  ["serializers_document.py", "ConstructionDocumentDistributionSerializer", "ConstructionDocumentDistribution", ["acknowledged_at","document","id","issued_at","recipient","revision","row_version","transmittal"]],
  ["serializers_document.py", "DocumentTransmittalSerializer", "DocumentTransmittal", ["acknowledged_at","created_at","created_by","distributions","due_date","id","issued_at","issued_by","note","project","purpose","row_version","status","subject","transmittal_number","updated_at"]],
  ["serializers_analytics.py", "ConstructionTimelineEventSerializer", "ConstructionTimelineEvent", ["changed_by","changed_by_name","entity_id","entity_type","from_status","id","metadata","occurred_at","project","reason","to_status"]],
  ["serializers_document.py", "DocumentTransmittalListSerializer", "DocumentTransmittalListItem", ["acknowledged_at","due_date","id","issued_at","project","purpose","row_version","status","subject","transmittal_number","updated_at"]],
];

/** Serializer-ҳои оддӣ — майдонҳо ошкоро эълон мешаванд (мерос низ ҳал мешавад). */
const PLAIN_SERIALIZERS: readonly FieldCase[] = [
  ["serializers_wbs.py", "WbsTemplateApplyResultSerializer", "WbsTemplateApplyResult", ["already_applied","created_count","dry_run","idempotency_key","items","parent_id","project_id","renamed_codes","template_id","template_version"]],
  ["serializers_wbs.py", "WbsTemplateApplyItemSerializer", "WbsTemplateApplyItem", ["code","depth","name","node_id","node_type","renamed","sort_order","source_code","template_node_id","weight"]],
  ["serializers_wbs.py", "WbsNodeCreateSerializer", "WbsNodeCreateBody", ["code","description","name","node_type","parent","responsible_user","sort_order","stage","weight"]],
  ["serializers_schedule.py", "WorkingCalendarPreviewSerializer", "WorkingCalendarPreview", ["calendar_id","extra_working","holidays","timezone","today","working_days"]],
  ["serializers_schedule.py", "BaselineCompareRowSerializer", "BaselineCompareRow", ["baseline_end","baseline_start","current_end","current_start","finish_variance_days","node_code","node_id","node_name","start_variance_days","status"]],
  ["serializers_schedule.py", "BaselineCompareSummarySerializer", "BaselineCompareSummary", ["added","ahead","delayed","max_finish_slip_days","on_track","removed","total"]],
  ["serializers_schedule.py", "BaselineCompareResponseSerializer", "BaselineCompareResponse", ["baseline_id","baseline_name","captured_at","is_active","rows","summary"]],
  ["serializers_schedule.py", "CriticalPathNodeSerializer", "CriticalPathNode", ["blocked_by","code","days_late","deadline","duration_days","early_finish","early_start","is_blocked","is_critical","is_late","is_near_critical","late_finish","late_start","name","node_id","total_float_days"]],
  ["serializers_schedule.py", "CriticalPathResponseSerializer", "CriticalPathResponse", ["critical_path","nodes","project_finish","project_start"]],
  ["serializers_task.py", "TaskAllowedTransitionSerializer", "TaskAllowedTransition", ["is_reopen","required_permission","requires_reason","to_status"]],
  ["serializers_daily.py", "DailyReportHistorySerializer", "DailyReportHistoryEntry", ["changed_by","from_status","id","metadata","occurred_at","reason","to_status"]],
  ["serializers_progress.py", "ProgressNodeReportSerializer", "ProgressNodeReport", ["code","completed_quantity","depth","has_own_progress","id","is_leaf","last_progress_at","name","node_type","own_percent","parent_id","percent","planned_quantity","unit","weight"]],
  ["serializers_progress.py", "ProgressBuildingReportSerializer", "ProgressBuildingReport", ["building_id","node_count","percent"]],
  ["serializers_progress.py", "ProjectProgressReportSerializer", "ProjectProgressReport", ["actual_progress","as_of","at_risk","buildings","forecast_completion","is_stale","last_progress_at","method","nodes","percent","planned_end","planned_progress","planned_start","project_id","schedule_delay_days","variance"]],
  ["serializers_defect.py", "DefectAllowedActionSerializer", "DefectAllowedAction", ["action","required_permission","requires_reason","to_status"]],
  ["serializers_analytics.py", "AnalyticsFiltersSerializer", "AnalyticsAppliedFilters", ["building","manager","phase","project","severity","status","work_package"]],
  ["serializers_analytics.py", "_EnvelopeSerializer", "ConstructionAnalyticsEnvelope", ["date_from","date_to","filters","generated_at"]],
  ["serializers_analytics.py", "ConstructionAnalyticsQuerySerializer", "ConstructionAnalyticsQuery", ["building","date_from","date_to","manager","phase","project","severity","status","work_package"]],
  ["serializers_analytics.py", "SummaryProgressSerializer", "ConstructionSummaryProgress", ["actual","at_risk_projects","planned","projects","variance"]],
  ["serializers_analytics.py", "SummaryScheduleSerializer", "ConstructionSummarySchedule", ["achieved","at_risk","completion_rate","milestones_total","missed"]],
  ["serializers_analytics.py", "SummaryTasksSerializer", "ConstructionSummaryTasks", ["blocked","completed","completion_rate","open","overdue","total"]],
  ["serializers_analytics.py", "SummaryDailyReportsSerializer", "ConstructionSummaryDailyReports", ["approved","draft","submitted","total"]],
  ["serializers_analytics.py", "SummaryInspectionsSerializer", "ConstructionSummaryInspections", ["failed","pass_rate","passed","total"]],
  ["serializers_analytics.py", "SummaryDefectsSerializer", "ConstructionSummaryDefects", ["critical_open","open","overdue","total"]],
  ["serializers_analytics.py", "SummaryDocumentsSerializer", "ConstructionSummaryDocuments", ["expired_certificates","expiring_certificates","pending_review","superseded","total","unacknowledged"]],
  ["serializers_analytics.py", "ConstructionSummarySerializer", "ConstructionSummary", ["cached","daily_reports","date_from","date_to","defects","documents","filters","generated_at","inspections","progress","schedule","tasks"]],
  ["serializers_analytics.py", "ProgressTrendPointSerializer", "ProgressTrendPoint", ["actual","date","planned","projects","variance"]],
  ["serializers_analytics.py", "ProgressByPhaseSerializer", "ProgressByPhase", ["actual","code","name","node_id","planned","variance"]],
  ["serializers_analytics.py", "ProgressByBuildingSerializer", "ProgressByBuilding", ["actual","building_id","node_count","planned","variance"]],
  ["serializers_analytics.py", "ConstructionProgressAnalyticsSerializer", "ConstructionProgressAnalytics", ["actual","at_risk_projects","average_delay_days","by_building","by_phase","date_from","date_to","filters","generated_at","planned","projects","stale_projects","trend","variance"]],
  ["serializers_analytics.py", "ScheduleEntryMetricsSerializer", "ScheduleEntryMetrics", ["at_risk","average_delay_days","average_finish_delay_days","average_overdue_days","completed","finished_late","in_progress","not_started","on_time","on_time_rate","overdue","total"]],
  ["serializers_analytics.py", "ScheduleMilestoneMetricsSerializer", "ScheduleMilestoneMetrics", ["achieved","at_risk","average_delay_days","cancelled","completion_rate","critical_open","missed","on_time_rate","planned","total"]],
  ["serializers_analytics.py", "ConstructionScheduleAnalyticsSerializer", "ConstructionScheduleAnalytics", ["date_from","date_to","entries","filters","generated_at","milestones"]],
  ["serializers_analytics.py", "TaskStatusBreakdownSerializer", "TaskStatusBreakdown", ["blocked","cancelled","completed","draft","in_progress","on_hold","planned","ready","verified"]],
  ["serializers_analytics.py", "ConstructionTaskAnalyticsSerializer", "ConstructionTaskAnalytics", ["average_open_progress","average_verification_hours","blocked","by_status","completed_in_period","completion_rate","created_in_period","date_from","date_to","filters","generated_at","open","overdue","total","unassigned","verified_total"]],
  ["serializers_analytics.py", "DailyReportStatusBreakdownSerializer", "DailyReportStatusBreakdown", ["approved","draft","rejected","reopened","submitted"]],
  ["serializers_analytics.py", "DailyReportMissingProjectSerializer", "DailyReportMissingProject", ["expected_days","missing_days","project_id","reported_days"]],
  ["serializers_analytics.py", "InspectionStatusBreakdownSerializer", "InspectionStatusBreakdown", ["cancelled","conditional","draft","failed","in_progress","passed","scheduled"]],
  ["serializers_analytics.py", "CertificateMetricsSerializer", "CertificateMetrics", ["draft","expired","expiring_soon","issued","revoked","total"]],
  ["serializers_analytics.py", "DefectStatusBreakdownSerializer", "DefectStatusBreakdown", ["cancelled","rejected","resolved","verified"]],
  ["serializers_analytics.py", "DefectSeverityBreakdownSerializer", "DefectSeverityBreakdown", ["critical","high","low","medium"]],
  ["serializers_analytics.py", "DefectCategoryRowSerializer", "DefectCategoryRow", ["code","critical","name","open","total"]],
  ["serializers_analytics.py", "DefectLocationRowSerializer", "DefectLocationRow", ["kind","location_id","location_label","open","total"]],
  ["serializers_analytics.py", "DocumentStatusBreakdownSerializer", "DocumentStatusBreakdown", ["approved","archived","draft","issued","rejected","superseded","under_review"]],
  ["serializers_analytics.py", "DocumentApprovalMetricsSerializer", "DocumentApprovalMetrics", ["approved","average_decision_hours","pending","rejected","total"]],
  ["serializers_analytics.py", "DocumentDistributionMetricsSerializer", "DocumentDistributionMetrics", ["acknowledged","acknowledgement_rate","average_acknowledgement_hours","issued","overdue_acknowledgement","total","unacknowledged"]],
  ["serializers_document.py", "ConstructionStatusHistorySerializer", "ConstructionDocumentHistoryEntry", ["changed_by","entity_id","entity_type","from_status","id","metadata","occurred_at","reason","to_status"]],
];

type EnumCase = readonly [
  modelsFile: string,
  pythonEnum: string,
  tsFile: string,
  tsConst: string,
  values: readonly string[],
];

/**
 * `TextChoices`-и backend бар зидди массиви `as const`-и TypeScript.
 *
 * *** ЧАРО РӮЙХАТ ДАР FRONTEND ТАКРОР МЕШАВАД ***
 * Модули сохтмон endpoint-и `meta/enums/` НАДОРАД (бар хилофи CRM), бинобар ин
 * қиматҳо дар frontend навишта мешаванд. Такрори БЕНАЗОРАТ хатарнок мебуд —
 * ҳамин тест онро назорат мекунад.
 */
const ENUMS: readonly EnumCase[] = [
  ["models.py", "WorkBreakdownNode.NodeType", "wbs.ts", "WBS_NODE_TYPES", ["phase", "category", "work_package", "milestone_group"]],
  ["models.py", "WorkBreakdownNode.Status", "wbs.ts", "WBS_NODE_STATUSES", ["draft", "active", "completed", "archived"]],
  ["models.py", "ConstructionLocation.Kind", "wbs.ts", "CONSTRUCTION_LOCATION_KINDS", ["project", "building", "block", "entrance", "floor", "unit", "zone"]],
  ["models.py", "ConstructionLocation.Zone", "wbs.ts", "CONSTRUCTION_LOCATION_ZONES", ["site", "foundation", "roof", "facade", "yard", "parking", "technical_room", "other"]],
  ["models_template.py", "WbsTemplate.Scope", "wbs.ts", "WBS_TEMPLATE_SCOPES", ["residential", "commercial", "mixed", "infrastructure", "generic"]],
  ["models_schedule.py", "ConstructionSchedule.Status", "schedule.ts", "CONSTRUCTION_SCHEDULE_STATUSES", ["draft", "active", "locked", "archived"]],
  ["models_schedule.py", "ConstructionMilestone.Status", "schedule.ts", "CONSTRUCTION_MILESTONE_STATUSES", ["planned", "at_risk", "achieved", "missed", "cancelled"]],
  ["models_schedule.py", "TaskDependency.DependencyType", "schedule.ts", "TASK_DEPENDENCY_TYPES", ["finish_to_start", "start_to_start", "finish_to_finish", "start_to_finish"]],
  ["models_schedule.py", "NonWorkingDay.Kind", "schedule.ts", "NON_WORKING_DAY_KINDS", ["holiday", "company", "weather", "maintenance", "other"]],
  ["models_task.py", "ConstructionTask.Status", "tasks.ts", "CONSTRUCTION_TASK_STATUSES", ["draft", "planned", "ready", "in_progress", "blocked", "on_hold", "completed", "verified", "cancelled"]],
  ["models_task.py", "ConstructionTask.Priority", "tasks.ts", "CONSTRUCTION_TASK_PRIORITIES", ["low", "normal", "high", "urgent"]],
  ["models_task.py", "ConstructionTaskAttachment.Kind", "tasks.ts", "CONSTRUCTION_TASK_ATTACHMENT_KINDS", ["photo", "document", "drawing", "other"]],
  ["models_daily.py", "DailyReportStatus", "daily-reports.ts", "DAILY_REPORT_STATUSES", ["draft", "submitted", "approved", "rejected", "reopened"]],
  ["models_daily.py", "DailyReportShift", "daily-reports.ts", "DAILY_REPORT_SHIFTS", ["day", "night", "full"]],
  ["models_daily.py", "WeatherCondition", "daily-reports.ts", "DAILY_REPORT_WEATHER_CONDITIONS", ["clear", "cloudy", "overcast", "rain", "heavy_rain", "snow", "wind", "fog", "storm", "unknown"]],
  ["models_daily.py", "WeatherSource", "daily-reports.ts", "DAILY_REPORT_WEATHER_SOURCES", ["manual", "provider"]],
  ["models_daily.py", "DailyReportMaterialNote.Kind", "daily-reports.ts", "DAILY_REPORT_MATERIAL_KINDS", ["delivered", "consumed", "shortage", "remark"]],
  ["models_daily.py", "DailyReportIssue.Severity", "daily-reports.ts", "DAILY_REPORT_ISSUE_SEVERITIES", ["low", "medium", "high", "critical"]],
  ["models_daily.py", "DailyReportAttachment.Kind", "daily-reports.ts", "DAILY_REPORT_ATTACHMENT_KINDS", ["photo", "document", "other"]],
  ["models_progress.py", "ProgressStatus", "progress.ts", "PROGRESS_STATUSES", ["draft", "submitted", "approved", "rejected", "reversed"]],
  ["models_progress.py", "ProgressMethod", "progress.ts", "PROGRESS_METHODS", ["percent", "quantity", "milestone"]],
  ["models_progress.py", "MeasurementUnit", "progress.ts", "MEASUREMENT_UNITS", ["m", "m2", "m3", "kg", "ton", "piece", "set", "lm", "hour", "shift"]],
  ["models_progress.py", "ProgressEvidence.Kind", "progress.ts", "PROGRESS_EVIDENCE_KINDS", ["photo", "document", "measurement_sheet", "other"]],
  ["models_progress.py", "ProgressApproval.Decision", "progress.ts", "PROGRESS_APPROVAL_DECISIONS", ["approved", "rejected"]],
  ["models_inspection.py", "InspectionType", "inspections.ts", "INSPECTION_TYPES", ["structural", "electrical", "plumbing", "finishing", "fire_safety", "waterproofing", "concrete", "handover", "custom"]],
  ["models_inspection.py", "InspectionStatus", "inspections.ts", "INSPECTION_STATUSES", ["draft", "scheduled", "in_progress", "passed", "failed", "conditional", "cancelled"]],
  ["models_inspection.py", "ItemResult", "inspections.ts", "INSPECTION_ITEM_RESULTS", ["pass", "fail", "not_applicable", "not_checked"]],
  ["models_inspection.py", "ItemSeverity", "inspections.ts", "INSPECTION_ITEM_SEVERITIES", ["minor", "major", "critical"]],
  ["models_inspection.py", "ApprovalDecision", "inspections.ts", "INSPECTION_APPROVAL_DECISIONS", ["approved", "rejected"]],
  ["models_inspection.py", "CertificateType", "inspections.ts", "CERTIFICATE_TYPES", ["material", "work_acceptance", "commissioning", "fire_safety", "electrical", "lab_test", "other"]],
  ["models_inspection.py", "CertificateStatus", "inspections.ts", "CERTIFICATE_STATUSES", ["draft", "issued", "revoked"]],
  ["models_defect.py", "DefectStatus", "defects.ts", "DEFECT_STATUSES", ["open", "assigned", "in_progress", "ready_for_review", "resolved", "verified", "reopened", "rejected", "cancelled"]],
  ["models_defect.py", "DefectSeverity", "defects.ts", "DEFECT_SEVERITIES", ["low", "medium", "high", "critical"]],
  ["models_defect.py", "DefectPriority", "defects.ts", "DEFECT_PRIORITIES", ["low", "normal", "high", "urgent"]],
  ["models_defect.py", "DefectCategory", "defects.ts", "DEFECT_CATEGORIES", ["structural", "finishing", "electrical", "plumbing", "hvac", "waterproofing", "facade", "joinery", "safety", "cleanliness", "other"]],
  ["models_defect.py", "ResponsiblePartyKind", "defects.ts", "DEFECT_RESPONSIBLE_PARTY_KINDS", ["own_crew", "subcontractor", "supplier", "designer", "client", "unknown"]],
  ["models_defect.py", "DefectEvidence.Kind", "defects.ts", "DEFECT_EVIDENCE_KINDS", ["before", "after"]],
  ["models_document.py", "DocumentStatus", "documents.ts", "CONSTRUCTION_DOCUMENT_STATUSES", ["draft", "under_review", "approved", "rejected", "issued", "superseded", "archived"]],
  ["models_document.py", "DocumentType", "documents.ts", "CONSTRUCTION_DOCUMENT_TYPES", ["drawing", "specification", "method_statement", "calculation", "permit", "contract", "report", "certificate", "photo_log", "other"]],
  ["models_document.py", "DocumentDiscipline", "documents.ts", "CONSTRUCTION_DOCUMENT_DISCIPLINES", ["general", "architectural", "structural", "electrical", "mechanical", "plumbing", "hvac", "civil", "geotechnical", "fire_safety", "landscape"]],
  ["models_document.py", "DocumentConfidentiality", "documents.ts", "CONSTRUCTION_DOCUMENT_CONFIDENTIALITIES", ["internal", "restricted", "confidential"]],
  ["models_document.py", "DistributionPurpose", "documents.ts", "DISTRIBUTION_PURPOSES", ["for_information", "for_review", "for_approval", "for_construction", "for_record"]],
  ["models_document.py", "DocumentApprovalDecision", "documents.ts", "DOCUMENT_APPROVAL_DECISIONS", ["pending", "approved", "approved_with_comments", "rejected"]],
  ["models_document.py", "TransmittalStatus", "documents.ts", "TRANSMITTAL_STATUSES", ["draft", "issued", "acknowledged", "cancelled"]]
];

/**
 * Сегментҳои роҳ, ки КЛИЕНТ истифода мебарад.
 *
 * Ҳар сегмент бояд дар backend вуҷуд дошта бошад. `*` ҷои параметри UUID аст
 * (`(?P<evidence_id>[^/.]+)` дар `url_path`).
 */
const USED_ACTIONS: readonly string[] = [
  // WBS ва шаблон
  "move",
  "status",
  "archive",
  "apply",
  // вазифа
  "transition",
  "assign",
  "checklist",
  "checklist/*/complete",
  "comments",
  "attachments",
  "attachments/*/complete",
  "attachments/*/download",
  "followers",
  "unfollow",
  "restore",
  "history",
  "allowed-actions",
  "assignees",
  // ҳисоботи рӯзона
  "submit",
  "approve",
  "reject",
  "reopen",
  "duplicate",
  "attachments-complete",
  "attachments-remove",
  "attachments-download-url",
  // пешрафт
  "reverse",
  "complete",
  "download",
  // санҷиш ва сертификат
  "schedule",
  "start",
  "submit-results",
  "cancel",
  "request-evidence-upload",
  "evidence/*/complete",
  "evidence/*/download-url",
  "request-upload",
  "complete-upload",
  "issue",
  "revoke",
  "download-url",
  // нуқс
  "resolve",
  "verify",
  "by-code/*",
  "evidence",
  "evidence/*/download",
  "assignments",
  "verifications",
  // ҳуҷҷат ва transmittal
  "revisions",
  "revisions/*/complete",
  "revisions/*/download-url",
  "submit-review",
  "supersede",
  "approvals",
  "distributions",
  "acknowledge",
];

/** Префиксҳои router, ки клиент мустақим истифода мебарад. */
const USED_ROUTER_PREFIXES: readonly string[] = [
  "wbs",
  "locations",
  "templates",
  "tasks",
  "daily-reports",
  "progress-updates",
  "measurements",
  "progress-evidence",
  "inspection-templates",
  "inspections",
  "certificates",
  "defects",
  "documents",
  "transmittals",
];

/**
 * Роҳҳои СОБИТ (лоиҳа-scoped ва тақвим), ки клиент месозад.
 *
 * Шакл АЙНАН ҳамон аст, ки дар `urls.py`/`views_schedule.py` эълон шудааст —
 * ҳамин ки касе `schedule/entries/`-ро ба `schedule-entries/` иваз кунад, тест
 * сурх мешавад.
 */
const USED_DECLARED_PATHS: readonly string[] = [
  "projects/<uuid:project_id>/wbs/",
  "projects/<uuid:project_id>/wbs/reorder/",
  "projects/<uuid:project_id>/progress/",
  "projects/<uuid:project_id>/schedule/",
  "projects/<uuid:project_id>/schedule/critical-path/",
  "projects/<uuid:project_id>/schedule/change-status/",
  "projects/<uuid:project_id>/schedule/entries/",
  "projects/<uuid:project_id>/schedule/entries/<uuid:pk>/",
  "projects/<uuid:project_id>/milestones/",
  "projects/<uuid:project_id>/milestones/<uuid:pk>/",
  "projects/<uuid:project_id>/milestones/<uuid:pk>/change-status/",
  "projects/<uuid:project_id>/dependencies/",
  "projects/<uuid:project_id>/dependencies/<uuid:pk>/",
  "projects/<uuid:project_id>/baselines/",
  "projects/<uuid:project_id>/baselines/<uuid:pk>/",
  "projects/<uuid:project_id>/baselines/<uuid:pk>/compare/",
  "calendars/",
  "calendars/<uuid:pk>/",
  "calendars/<uuid:pk>/non-working-days/",
  "calendars/<uuid:pk>/non-working-days/<uuid:day_id>/",
  "calendars/<uuid:pk>/preview/",
  // --- Phase 5.9: dashboard, analytics ва timeline ---
  "analytics/summary/",
  "analytics/progress/",
  "analytics/schedule/",
  "analytics/tasks/",
  "analytics/daily-reports/",
  "analytics/inspections/",
  "analytics/defects/",
  "analytics/documents/",
  "timeline/",
];

/** `f"{_PROJECT}…"` -и `views_schedule.py` ба шакли пурра оварда мешавад. */
function expandProjectPrefix(path: string): string {
  return path.replace("{_PROJECT}", "projects/<uuid:project_id>/");
}

/**
 * Матни TypeScript бе шарҳҳо ва бе `import`/`export … from "…"`.
 *
 * Ҳарду партофта мешаванд, зеро ҳарду сатри бо `/` доранд, ки роҳи API НЕСТ:
 * шарҳ метавонад намунаи роҳро нишон диҳад, ва мушаххаскунандаи модул
 * (`@buildhub/types`, `./http`) умуман ба URL дахл надорад.
 */
function stripNonPathText(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\bimport[\s\S]*?from\s+"[^"]*";/g, "")
    .replace(/\bexport\s+(?:type\s+)?\{[\s\S]*?\}\s+from\s+"[^"]*";/g, "")
    .replace(/\bexport\s+\*\s+from\s+"[^"]*";/g, "");
}

/** Ҳамаи сегментҳои роҳ, ки дар сатрҳои литералии клиент вомехӯранд. */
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

describe("construction contract: self-check", () => {
  it("манбаъҳои backend воқеан хонда ва таҳлил шуданд", () => {
    // Агар таҳлил хомӯшона рӯйхати холӣ медод, ҳамаи муқоисаҳои поён
    // «мегузаштанд» — маҳз ҳамон навъи сабзии дурӯғ, ки Phase 4.5-ро шикаст.
    expect(backendFile("serializers_task.py").length).toBeGreaterThan(1000);
    expect(modelSerializerFields(backendFile("serializers_task.py"), "ConstructionTaskSerializer").length)
      .toBeGreaterThan(20);
    expect(serializerFields(backendFile("serializers_wbs.py"), "WbsTemplateApplyResultSerializer").length)
      .toBeGreaterThan(5);
    expect(textChoices(backendFile("models_task.py"), "ConstructionTask.Status").length).toBe(9);
    // *** ЧАРО 14 ВА НА «БЕШТАР АЗ 15» ***
    // Ҳадд СУСТ КАРДА НАШУДААСТ — баръакс, вай ба шумораи ДАҚИҚ гузашт.
    // Дар `apps/construction/urls.py` панҷ сабти ҳамвор (`schedules`,
    // `schedule-entries`, `milestones`, `dependencies`, `baselines`) ҚАСДАН
    // хориҷ шуданд: онҳо `ProjectScopedMixin` доранд ва роҳи ҳамвор
    // `project_id` надорад, бинобар ин ҳар ~20 амалиёт ҳамеша 500 медод.
    // Сабаби пурра дар шарҳи `urls.py:56`. Ҳамтоёни nested дар
    // `SCHEDULE_URLPATTERNS` мемонанд, пас ҳеҷ функсия гум нашуд.
    // Шумораи дақиқ ин ҷо аз `toBeGreaterThan` ҚАВӢТАР аст: ҳам рӯйхати
    // холии таҳлилгарро мегирад, ҳам барқарор шудани роҳҳои ҳамешагӣ-500-ро.
    //
    // 14 -> 15: `role-assignments` илова шуд. Доираи лоиҳа бе он
    // вазифанашаванда буд — `ConstructionRoleAssignment` манбаи ягонаи
    // ҳақиқати таъинот аст ва ҳеҷ API надошт, яъне мудири лоиҳа маҳсулоти
    // ХОЛӢ медид ва ҳеҷ маъмур инро ислоҳ карда наметавонист.
    expect(routerPrefixes(backendFile("urls.py"))).toHaveLength(15);
    expect(actionSegments(...ALL_VIEWS).length).toBeGreaterThan(40);
    expect(ALL_TYPES.length).toBeGreaterThan(20000);
  });
});

describe("construction contract: ModelSerializer -> TypeScript", () => {
  it.each(MODEL_SERIALIZERS)(
    "%s :: %s == %s (backend)",
    (pythonFile, serializer, _tsInterface, fields) => {
      expect(modelSerializerFields(backendFile(pythonFile), serializer).sort()).toEqual([...fields]);
    }
  );

  it.each(MODEL_SERIALIZERS)(
    "%s :: %s == %s (typescript)",
    (_pythonFile, _serializer, tsInterface, fields) => {
      expect(interfaceKeys(ALL_TYPES, tsInterface).sort()).toEqual([...fields]);
    }
  );
});

describe("construction contract: Serializer -> TypeScript", () => {
  it.each(PLAIN_SERIALIZERS)(
    "%s :: %s == %s (backend)",
    (pythonFile, serializer, _tsInterface, fields) => {
      expect(serializerFields(backendFile(pythonFile), serializer).sort()).toEqual([...fields]);
    }
  );

  it.each(PLAIN_SERIALIZERS)(
    "%s :: %s == %s (typescript)",
    (_pythonFile, _serializer, tsInterface, fields) => {
      expect(interfaceKeys(ALL_TYPES, tsInterface).sort()).toEqual([...fields]);
    }
  );
});

describe("construction contract: enum-ҳо", () => {
  it.each(ENUMS)(
    "%s :: %s == %s :: %s",
    (modelsFile, pythonEnum, tsFile, tsConst, values) => {
      // Тартиб низ муқоиса мешавад: рӯйхати `choices` тартиби намоишро низ
      // муайян мекунад ва ивази он дар UI дида мешавад.
      expect(textChoices(backendFile(modelsFile), pythonEnum)).toEqual([...values]);
      expect(tsConstArray(typesFile(tsFile), tsConst)).toEqual([...values]);
    }
  );

  it("луғати `entity_type`-и timeline айнан аз `services_analytics` гирифта шудааст", () => {
    // `TIMELINE_ENTITY_TYPES` `TextChoices` нест — он tuple-и сатҳи модул аст.
    // Қимати берун аз он 400 мегирад (`_one_of`), бинобар ин union-и TS бояд
    // ЯК ба ЯК бо он мувофиқ бошад, ҳатто бо ҳамон тартиб.
    const source = backendFile("services_analytics.py");
    const anchor = source.indexOf("TIMELINE_ENTITY_TYPES: tuple[str, ...] = (");
    expect(anchor).toBeGreaterThan(-1);
    const tuple = source.slice(anchor, source.indexOf(")", anchor));
    const values = Array.from(tuple.matchAll(/"([a-z_]+)"/g)).map((match) => match[1] ?? "");
    expect(values.length).toBe(19);
    expect(tsConstArray(typesFile("analytics.ts"), "CONSTRUCTION_TIMELINE_ENTITY_TYPES")).toEqual(
      values
    );
  });

  it("сарчашмаҳои `history/` зермаҷмӯи префиксҳои сабтшуда мебошанд", () => {
    // `CONSTRUCTION_TIMELINE_SOURCES` бо `TIMELINE_ENTITY_TYPES` ЯК ХЕЛ НЕСТ:
    // ҷадвали таърих рӯйдодҳои 19 навъро нигоҳ медорад, вале роҳи оммавии
    // «таърихи ҳамин объект» танҳо дар панҷ домен вуҷуд дорад.
    expect(tsConstArray(typesFile("analytics.ts"), "CONSTRUCTION_TIMELINE_SOURCES")).toEqual([
      "task",
      "daily_report",
      "inspection",
      "defect",
      "document",
    ]);
  });

  it("натиҷаҳои дархостшавандаи санҷиш аз serializer гирифта мешаванд", () => {
    // `_REQUESTABLE_OUTCOMES` `TextChoices` нест — он зермаҷмӯи ошкоро дар
    // худи serializer аст ва `cancelled` қасдан дар он НЕСТ.
    const source = backendFile("serializers_inspection.py");
    const anchor = source.indexOf("_REQUESTABLE_OUTCOMES = (");
    expect(anchor).toBeGreaterThan(-1);
    const tuple = source.slice(anchor, source.indexOf(")", anchor));
    expect(Array.from(tuple.matchAll(/InspectionStatus\.(\w+)/g)).map((m) => m[1])).toEqual([
      "PASSED",
      "FAILED",
      "CONDITIONAL",
    ]);
    expect(tsConstArray(typesFile("inspections.ts"), "INSPECTION_REQUESTABLE_OUTCOMES")).toEqual([
      "passed",
      "failed",
      "conditional",
    ]);
  });
});

describe("construction contract: ҷавобҳои ғайри-serializer", () => {
  // Ҷавобҳое, ки view бо dict-и дастӣ месозад, ба `Meta.fields` намеафтанд —
  // яъне муқоисаи болоӣ онҳоро НАМЕБИНАД. Ҳамин ҷо шакли онҳо аз КОДи view
  // санҷида мешавад, на аз `@extend_schema`.

  it("`reverse/` ДУ сатр бармегардонад, гарчанде schema як сатрро эълон мекунад", () => {
    // *** КАМБУДИИ ВОҚЕИИ BACKEND ***
    // `views_progress.reverse` (ҳам барои эълон, ҳам барои ченкунӣ)
    // `@extend_schema(responses=ProgressUpdateSerializer)` дорад, вале
    // `Response({"original": …, "reversal": …})` мефиристад. Агар frontend ба
    // schema бовар мекард, саҳифа `undefined` мегирифт ва ҳарду тараф сабз
    // мемонданд — маҳз камбудии Phase 4.5.
    const views = backendFile("views_progress.py");
    const matches = Array.from(
      views.matchAll(/Response\(\{"original": ([^,]+), "reversal": ([^}]+)\}\)/g)
    );
    expect(matches.length).toBe(2);

    expect(interfaceKeys(ALL_TYPES, "ProgressUpdateReversal").sort()).toEqual([
      "original",
      "reversal",
    ]);
    expect(interfaceKeys(ALL_TYPES, "ProgressMeasurementReversal").sort()).toEqual([
      "original",
      "reversal",
    ]);
  });

  it("`inspections/{id}/approve/` санҷиш ва қарорро якҷоя медиҳад", () => {
    const views = backendFile("views_inspection.py");
    expect(views).toContain('"inspection": self._payload(inspection),');
    // Phase 15: қарор акнун аз `jsonable(...)` мегузарад.
    //
    // Сабаб рафтории аниқ дорад: `approve` бо `@idempotent` пӯшида шуд (навбати
    // офлайни телефон онро такрор мефиристад), ва декоратор ҷавобро ба
    // `JSONField` менависад. `json.dumps` объекти `UUID`-и хомро НАМЕПАЗИРАД —
    // яъне бе ин печонидан такрори дархост дар лаҳзаи САБТ 500 медод, дар ҳоле
    // ки худи амал муваффақ буд. Ҳамон дарси Phase 13.
    expect(views).toContain('"approval": jsonable(');
    expect(views).toContain("InspectionApprovalSerializer(");
    expect(interfaceKeys(ALL_TYPES, "InspectionApproveResponse").sort()).toEqual([
      "approval",
      "inspection",
    ]);
  });

  it("`inspections/{id}/history/` бе serializer сохта мешавад ва `id` НАДОРАД", () => {
    const views = backendFile("views_inspection.py");
    const anchor = views.indexOf("def history(self, request, pk=None):");
    const block = views.slice(anchor, views.indexOf("\n    @action", anchor + 1));
    const keys = Array.from(block.matchAll(/^\s{20}"(\w+)":/gm)).map((match) => match[1] ?? "");
    expect(keys).toEqual([
      "from_status",
      "to_status",
      "reason",
      "changed_by",
      "occurred_at",
      "metadata",
    ]);
    // `InspectionHistoryEntry` alias-и `ConstructionHistoryCore` аст — маҳз
    // барои он ки ин рӯйхати боркам дар ду ҷо такрор нашавад.
    expect(typesFile("inspections.ts")).toContain(
      "export type InspectionHistoryEntry = ConstructionHistoryCore;"
    );
    expect(interfaceKeys(ALL_TYPES, "ConstructionHistoryCore").sort()).toEqual([...keys].sort());
  });

  it("ҷавоби боркашии НУҚС `expires_in` надорад", () => {
    // Ҳамаи домен-ҳои дигар `{url, expires_in}` медиҳанд; нуқс танҳо `{url}`.
    expect(serializerFields(backendFile("serializers_defect.py"), "DefectDownloadResponseSerializer"))
      .toEqual(["url"]);
    expect(interfaceKeys(ALL_TYPES, "DefectDownloadResponse")).toEqual(["url"]);
    expect(interfaceKeys(ALL_TYPES, "ConstructionDownloadUrl").sort()).toEqual([
      "expires_in",
      "url",
    ]);
  });

  it("гузаришҳои иҷозатдодашуда: танҳо ВАЗИФА `is_reopen` дорад", () => {
    const taskService = backendFile("services_task.py");
    const dailyService = backendFile("services_daily.py");
    const progressService = backendFile("services_progress.py");
    const detailBlock = (source: string): string => {
      const anchor = source.indexOf("def allowed_transitions_detail(");
      return source.slice(anchor, source.indexOf("\n\n\n", anchor));
    };
    expect(detailBlock(taskService)).toContain('"is_reopen"');
    expect(detailBlock(dailyService)).not.toContain('"is_reopen"');
    expect(detailBlock(progressService)).not.toContain('"is_reopen"');

    expect(interfaceKeys(ALL_TYPES, "TaskAllowedTransition")).toContain("is_reopen");
    expect(interfaceKeys(ALL_TYPES, "DailyReportAllowedTransition")).not.toContain("is_reopen");
    expect(interfaceKeys(ALL_TYPES, "ProgressAllowedTransition")).not.toContain("is_reopen");
  });

  it("`allowed_transitions`-и САНҶИШ рӯйхати СОДДАи ҳолатҳост", () => {
    // `InspectionSerializer.get_allowed_transitions` -> `list[str]`, на dict.
    const source = backendFile("serializers_inspection.py");
    expect(source).toContain("def get_allowed_transitions(self, obj: Inspection) -> list[str]:");
    const types = typesFile("inspections.ts");
    expect(types).toContain("allowed_transitions: InspectionStatus[];");
  });
});

describe("construction contract: роҳҳо", () => {
  const urls = backendFile("urls.py");
  const prefixes = routerPrefixes(urls);
  // `views_analytics.py` низ хонда мешавад: он `ANALYTICS_URLPATTERNS`-и
  // тайёрро содир мекунад ва оркестратор онро ЯК сатр дар `urls.py` дохил
  // мекунад — ҳамон намунаи `SCHEDULE_URLPATTERNS`.
  const paths = declaredPaths(
    urls,
    backendFile("views_schedule.py"),
    backendFile("views_analytics.py")
  ).map(expandProjectPrefix);
  const actions = actionSegments(...ALL_VIEWS);

  it("ҳар префикси router, ки клиент истифода мебарад, сабт шудааст", () => {
    expect(USED_ROUTER_PREFIXES.filter((prefix) => !prefixes.includes(prefix))).toEqual([]);
  });

  it("ҳар роҳи собити клиент дар URLconf эълон шудааст", () => {
    expect(USED_DECLARED_PATHS.filter((path) => !paths.includes(path))).toEqual([]);
  });

  it("ҳар amali клиент дар ягон viewset вуҷуд дорад", () => {
    expect(USED_ACTIONS.filter((action) => !actions.includes(action))).toEqual([]);
  });

  it("ҳеҷ сегменти ИХТИРОЪШУДА дар клиент нест", () => {
    // Маҳз ҳамин санҷиш `filter-options`-и Phase 4-ро мегирифт: сегменте, ки
    // дар ҳеҷ роҳи backend вуҷуд надорад, ба рӯйхат намеафтад.
    const known = new Set<string>(["construction", "projects"]);
    for (const prefix of prefixes) known.add(prefix);
    for (const path of paths) {
      for (const piece of path.split("/")) {
        if (piece.length > 0 && !piece.startsWith("<")) known.add(piece);
      }
    }
    for (const action of actions) {
      for (const piece of action.split("/")) {
        if (piece.length > 0 && piece !== "*") known.add(piece);
      }
    }

    const invented = new Set<string>();
    for (const name of CLIENT_FILES) {
      for (const segment of clientPathSegments(clientFile(name))) {
        if (!known.has(segment)) invented.add(`${name}: ${segment}`);
      }
    }
    expect([...invented]).toEqual([]);
  });

  it("харитаи `TIMELINE_PATHS` танҳо префиксҳои сабтшударо истифода мебарад", () => {
    const source = clientFile("analytics.ts");
    const anchor = source.indexOf("TIMELINE_PATHS: Record<");
    const block = source.slice(anchor, source.indexOf("};", anchor));
    const values = Array.from(block.matchAll(/:\s*"([a-z-]+)"/g)).map((match) => match[1] ?? "");
    expect(values.length).toBe(5);
    expect(values.filter((value) => !prefixes.includes(value))).toEqual([]);
  });

  it("камбудии МАЪЛУМ: `snapshots`/`capture-snapshot` ҳанӯз роҳ надоранд", () => {
    // `ProjectProgressViewSet` ин ду amal-ро дорад, вале `urls.py` онро дар
    // router САБТ НАМЕКУНАД — танҳо як роҳи дастии `projects/<uuid>/progress/`.
    // Барои ҳамин клиент метод надорад: метод бо роҳи 404-дор маҳз ҳамон
    // хатогии Phase 4.5 мебуд.
    //
    // ҲАМИН КИ ИН ТЕСТ СУРХ ШАВАД, роҳ пайдо шудааст ва ба
    // `construction/analytics.ts` бояд `snapshots()` ва `captureSnapshot()`
    // илова карда шаванд (типи `ProgressSnapshot` аллакай тайёр аст).
    expect(prefixes).not.toContain("projects");
    expect(paths).not.toContain("projects/<uuid:project_id>/snapshots/");
    expect(paths).not.toContain("projects/<uuid:project_id>/capture-snapshot/");
  });
});
