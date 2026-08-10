// ТЕСТИ ҚАРОРДОД: типҳо ва роҳҳои модули МОЛИЯ бо BACKEND як хел мебошанд.
//
// Ҳамон услуби `procurement/__tests__/contract.test.ts` (дарси Phase 4.5):
// ҳар рӯйхат ЛИТЕРАЛИ МУСТАҚИЛ аст ва ду бор муқоиса мешавад —
//   1. литерал == майдонҳои serializer-и ВОҚЕИИ Python (backend drift);
//   2. литерал == калидҳои интерфейси TypeScript (frontend drift).
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро, бе Python).
//
// *** ТАФОВУТИ ЯГОНА АЗ PHASE 6 ***
// Ин ҷо ҲАР ДУ тараф пеш аз муқоиса `.sort()` мешаванд. Дар Phase 6 литерал
// бояд дастӣ бо тартиби алифбоӣ навишта мешуд ва ҳар иловаи нав ба хатои
// «тартиб» мебурд, ки ба қарордод ҳеҷ рабте надорад. Мустақилии литерал
// нигоҳ дошта мешавад — он ҳанӯз ДАСТӢ навишта шудааст ва аз ҳеҷ манбаъ
// сохта намешавад.

import { describe, expect, it } from "vitest";

import {
  actionSegments,
  backendFile,
  clientFile,
  commonApiFile,
  interfaceKeys,
  modelSerializerFields,
  pythonEnumValues,
  pythonTuple,
  routerPrefixes,
  serializerFields,
  textChoices,
  tsConstArray,
  typesFile,
  urlPatternPaths,
} from "./backendSource";

const TYPE_FILES = [
  "common.ts",
  "foundation.ts",
  "budget.ts",
  "estimate.ts",
  "contract.ts",
  "invoice.ts",
  "cost.ts",
  "change-order.ts",
  "forecast.ts",
  "analytics.ts",
] as const;
const ALL_TYPES = TYPE_FILES.map((name) => typesFile(name)).join("\n");

const VIEW_FILES = [
  "views_foundation.py",
  "views_budget.py",
  "views_estimate.py",
  "views_contract.py",
  "views_invoice.py",
  "views_cost.py",
  "views_change_order.py",
] as const;
const ALL_VIEWS = VIEW_FILES.map((name) => backendFile(name));

const CLIENT_FILES = [
  "http.ts",
  "foundation.ts",
  "budget.ts",
  "estimate.ts",
  "contract.ts",
  "invoice.ts",
  "cost.ts",
  "change-order.ts",
  "forecast.ts",
  "analytics.ts",
] as const;

type FieldCase = readonly [
  pythonFile: string,
  serializer: string,
  tsInterface: string,
  fields: readonly string[],
];

/** `ModelSerializer`-ҳо — майдонҳо аз `Meta.fields`. */
const MODEL_SERIALIZERS: readonly FieldCase[] = [
  ["serializers_foundation.py", "FinanceSettingsSerializer", "FinanceSettings", ["id","company","default_currency","invoice_tolerance_percent","self_approval_allowed","require_po_for_invoice","budget_overrun_block","created_at","updated_at","row_version"]],
  ["serializers_foundation.py", "CostCategorySerializer", "CostCategory", ["id","code","name","kind","is_active","archived_at","created_at","updated_at","row_version"]],
  ["serializers_foundation.py", "CostCodeSerializer", "CostCode", ["id","parent","code","name","description","category","is_active","display_order","depth","path","archived_at","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_foundation.py", "CostCenterSerializer", "CostCenter", ["id","kind","project","building","block","floor","wbs_node","task","warehouse","department","label","is_active","archived_at","created_at","updated_at","row_version"]],
  ["serializers_foundation.py", "FinancialPeriodSerializer", "FinancialPeriod", ["id","year","month","status","closed_at","locked_at","created_at","updated_at","row_version"]],
  ["serializers_budget.py", "BudgetLineSerializer", "BudgetLine", ["id","budget","cost_code","category","building","wbs_node","description","quantity","unit","unit_rate","amount","contingency","notes","source","sort_order","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_budget.py", "ProjectBudgetSerializer", "ProjectBudget", ["id","project","number","name","currency","status","version","total_budget","contingency","grand_total","approved_changes_total","original_total","current_total","approved_at","approved_by","superseded_by","source_estimate","notes","lines","archived_at","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_budget.py", "BudgetSnapshotSerializer", "BudgetSnapshot", ["id","budget","taken_at","payload","created_at","row_version"]],
  ["serializers_estimate.py", "EstimateSectionSerializer", "EstimateSection", ["id","estimate","code","name","sort_order","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_estimate.py", "EstimateItemSerializer", "EstimateItem", ["id","estimate","section","cost_code","description","quantity","uom","unit_rate","waste_percentage","amount","building","wbs_node","sort_order","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_estimate.py", "EstimateSerializer", "Estimate", ["id","project","number","name","kind","currency","status","version","total","prepared_by","reviewed_by","approved_by","approved_at","superseded_by","notes","sections","items","archived_at","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_contract.py", "ProjectContractLineSerializer", "ProjectContractLine", ["id","contract","cost_code","description","quantity","unit","unit_rate","amount","wbs_node","created_at","updated_at","row_version"]],
  ["serializers_contract.py", "ContractRetentionSerializer", "ContractRetention", ["id","contract","retention_amount","released_amount","notes","created_at","updated_at","row_version"]],
  ["serializers_contract.py", "ProjectContractSerializer", "ProjectContract", ["id","project","contract_type","counterparty_supplier","counterparty_name","counterparty_label","contract_number","number","title","currency","start_date","end_date","original_value","current_value","retention_percent","payment_terms","status","file","source_supplier_contract","lines","retention","archived_at","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_contract.py", "ContractRevisionSerializer", "ContractRevision", ["id","contract","sequence","reason","value_delta","snapshot","approved_by","applied","created_by","created_at","updated_at","row_version"]],
  ["serializers_contract.py", "ContractMilestoneSerializer", "ContractMilestone", ["id","contract","name","due_date","amount","status","created_at","updated_at","row_version"]],
  ["serializers_contract.py", "CommitmentSerializer", "Commitment", ["id","project","cost_code","source_type","source_id","original_amount","current_amount","released_amount","open_amount","committed_at","status","currency","created_at","updated_at","row_version"]],
  ["serializers_invoice.py", "VendorInvoiceLineSerializer", "VendorInvoiceLine", ["id","invoice","cost_code","description","quantity","unit_rate","amount","tax_percent","po_line","contract_line","goods_receipt_line","wbs_node","created_at","updated_at","row_version"]],
  ["serializers_invoice.py", "InvoiceAttachmentSerializer", "InvoiceAttachment", ["id","invoice","file","title","created_by","created_at","updated_at","row_version"]],
  ["serializers_invoice.py", "VendorInvoiceSerializer", "VendorInvoice", ["id","project","supplier","counterparty_name","counterparty_label","contract","purchase_order","number","invoice_number","invoice_date","due_date","currency","subtotal","tax_amount","discount_amount","total_amount","paid_amount","outstanding_amount","status","match_status","match_flags","notes","lines","attachments","archived_at","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_invoice.py", "PaymentAllocationSerializer", "PaymentAllocation", ["id","payment","invoice","amount","created_at","updated_at","row_version"]],
  ["serializers_invoice.py", "PaymentRecordSerializer", "PaymentRecord", ["id","project","supplier","counterparty_name","counterparty_label","invoice","number","payment_reference","payment_date","currency","amount","method","status","reversed_by","notes","allocations","archived_at","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_cost.py", "CostAllocationSerializer", "CostAllocation", ["id","transaction","cost_code","wbs_node","building","task","amount","percentage","created_at","updated_at","row_version"]],
  ["serializers_cost.py", "ProjectCostTransactionSerializer", "ProjectCostTransaction", ["id","project","cost_code","category","source_type","source_id","basis","transaction_date","currency","amount","quantity","description","status","posted_at","reversed_by","wbs_node","building","allocations","allocated_amount","unallocated_amount","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_cost.py", "CostTransferSerializer", "CostTransfer", ["id","project","from_cost_code","to_cost_code","from_wbs","to_wbs","amount","currency","transfer_date","reason","status","approved_by","approved_at","applied_at","from_transaction","to_transaction","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_change_order.py", "ChangeOrderLineSerializer", "ChangeOrderLine", ["id","change_order","cost_code","description","quantity","unit","unit_rate","amount","wbs_node","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_change_order.py", "ChangeOrderImpactSerializer", "ChangeOrderImpact", ["id","change_order","target_type","target_id","amount_before","amount_after","delta","applied_at","created_at","row_version"]],
  ["serializers_change_order.py", "ChangeOrderSerializer", "ChangeOrder", ["id","project","contract","number","title","change_type","reason","status","cost_impact","schedule_impact_days","currency","requested_by","approved_by","effective_date","applied_at","is_applied","lines","impacts","archived_at","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_forecast.py", "ProjectForecastSerializer", "ProjectForecast", ["id","project","currency","etc_method","etc_amount","manual_reason","last_calculated_at","created_by","updated_by","created_at","updated_at","row_version"]],
  ["serializers_forecast.py", "ProjectForecastSnapshotSerializer", "ProjectForecastSnapshot", ["id","project","period","taken_at","original_budget","current_budget","committed","actual","paid","remaining_commitment","etc","eac","vac","payload","created_by","created_at","row_version"]],
  ["serializers_forecast.py", "ProjectCashFlowEntrySerializer", "ProjectCashFlowEntry", ["id","project","period","planned_outgoing","actual_paid","forecast_outgoing","notes","created_at","updated_at","row_version"]],
];

/**
 * Serializer-ҳои оддӣ. `expected_version` пеш аз муқоиса хориҷ мешавад —
 * онро клиент бо `withVersion` илова мекунад ва дар Body-и TS қасдан нест.
 */
const PLAIN_SERIALIZERS: readonly FieldCase[] = [
  // --- 7.1 пойдевор ---
  ["serializers_foundation.py", "CostCodeWriteSerializer", "CostCodeCreateBody", ["parent","code","name","description","category","is_active","display_order"]],
  ["serializers_foundation.py", "CostCodeUpdateSerializer", "CostCodeUpdateBody", ["code","name","description","category","is_active","display_order"]],
  ["serializers_foundation.py", "CostCodeMoveSerializer", "CostCodeMoveBody", ["parent","reason"]],
  ["serializers_foundation.py", "CostCodeArchiveSerializer", "CostCodeArchiveBody", ["reason"]],
  ["serializers_foundation.py", "CostCodeTreeNodeSerializer", "CostCodeTreeNode", ["id","code","name","parent","category","depth","display_order","is_active","archived_at","row_version","children"]],
  ["serializers_foundation.py", "CostCenterWriteSerializer", "CostCenterCreateBody", ["kind","project","building","block","floor","wbs_node","task","warehouse","department","label","is_active"]],
  ["serializers_foundation.py", "CostCenterUpdateSerializer", "CostCenterUpdateBody", ["label","is_active"]],
  ["serializers_foundation.py", "FinancialPeriodWriteSerializer", "FinancialPeriodCreateBody", ["year","month"]],
  ["serializers_foundation.py", "FinancialPeriodActionSerializer", "FinancialPeriodActionBody", ["reason"]],
  // --- 7.2 буҷет ---
  ["serializers_budget.py", "BudgetLineWriteSerializer", "BudgetLineCreateBody", ["budget","cost_code","category","building","wbs_node","description","quantity","unit","unit_rate","amount","contingency","notes","source","sort_order"]],
  ["serializers_budget.py", "BudgetLineNestedSerializer", "BudgetLineNestedBody", ["cost_code","category","building","wbs_node","description","quantity","unit","unit_rate","amount","contingency","notes","source","sort_order"]],
  ["serializers_budget.py", "BudgetLineUpdateSerializer", "BudgetLineUpdateBody", ["cost_code","category","building","wbs_node","description","quantity","unit","unit_rate","amount","contingency","notes","source","sort_order"]],
  ["serializers_budget.py", "ProjectBudgetCreateSerializer", "ProjectBudgetCreateBody", ["project","name","currency","notes","lines"]],
  ["serializers_budget.py", "ProjectBudgetUpdateSerializer", "ProjectBudgetUpdateBody", ["name","currency","notes"]],
  ["serializers_budget.py", "BudgetTransitionSerializer", "FinanceTransitionBody", ["reason"]],
  ["serializers_budget.py", "BudgetRejectSerializer", "FinanceReasonRequiredBody", ["reason"]],
  ["serializers_budget.py", "BudgetImportSerializer", "BudgetImportBody", ["rows"]],
  // --- 7.3 смета ---
  ["serializers_estimate.py", "EstimateItemWriteSerializer", "EstimateItemCreateBody", ["estimate","section","cost_code","description","quantity","uom","unit_rate","waste_percentage","amount","building","wbs_node","sort_order"]],
  ["serializers_estimate.py", "EstimateItemNestedSerializer", "EstimateItemNestedBody", ["cost_code","description","quantity","uom","unit_rate","waste_percentage","amount","building","wbs_node","sort_order"]],
  ["serializers_estimate.py", "EstimateItemUpdateSerializer", "EstimateItemUpdateBody", ["section","cost_code","description","quantity","uom","unit_rate","waste_percentage","amount","building","wbs_node","sort_order"]],
  ["serializers_estimate.py", "EstimateCreateSerializer", "EstimateCreateBody", ["project","name","kind","currency","notes","items"]],
  ["serializers_estimate.py", "EstimateUpdateSerializer", "EstimateUpdateBody", ["name","currency","notes","reviewed_by"]],
  ["serializers_estimate.py", "EstimateCompareSerializer", "EstimateCompareQuery", ["other"]],
  ["serializers_estimate.py", "EstimateBudgetDraftSerializer", "EstimateBudgetDraftBody", ["name"]],
  // --- 7.4 шартнома ---
  ["serializers_contract.py", "ContractTransitionSerializer", "FinanceTransitionBody", ["reason"]],
  ["serializers_contract.py", "ProjectContractLineWriteSerializer", "ProjectContractLineNestedBody", ["cost_code","description","quantity","unit","unit_rate","wbs_node"]],
  ["serializers_contract.py", "ProjectContractLineCreateSerializer", "ProjectContractLineCreateBody", ["contract","cost_code","description","quantity","unit","unit_rate","wbs_node"]],
  ["serializers_contract.py", "ProjectContractLineUpdateSerializer", "ProjectContractLineUpdateBody", ["cost_code","description","quantity","unit","unit_rate","wbs_node"]],
  ["serializers_contract.py", "ProjectContractCreateSerializer", "ProjectContractCreateBody", ["project","contract_type","counterparty_supplier","counterparty_name","contract_number","title","currency","start_date","end_date","original_value","retention_percent","payment_terms","file","source_supplier_contract","lines"]],
  ["serializers_contract.py", "ProjectContractUpdateSerializer", "ProjectContractUpdateBody", ["contract_type","counterparty_supplier","counterparty_name","contract_number","title","start_date","end_date","original_value","retention_percent","payment_terms","file"]],
  ["serializers_contract.py", "ContractReviseSerializer", "ContractReviseBody", ["reason","value_delta"]],
  ["serializers_contract.py", "ContractRevisionCreateSerializer", "ContractRevisionCreateBody", ["contract","reason","value_delta"]],
  ["serializers_contract.py", "ContractMilestoneWriteSerializer", "ContractMilestoneCreateBody", ["contract","name","due_date","amount"]],
  ["serializers_contract.py", "ContractMilestoneUpdateSerializer", "ContractMilestoneUpdateBody", ["name","due_date","amount","status","reason"]],
  ["serializers_contract.py", "CommitmentReleaseSerializer", "CommitmentReleaseBody", ["amount","reason"]],
  // --- 7.5 ҳисобнома ва пардохт ---
  ["serializers_invoice.py", "InvoiceTransitionSerializer", "FinanceTransitionBody", ["reason"]],
  ["serializers_invoice.py", "VendorInvoiceLineWriteSerializer", "VendorInvoiceLineNestedBody", ["cost_code","description","quantity","unit_rate","tax_percent","po_line","contract_line","goods_receipt_line","wbs_node"]],
  ["serializers_invoice.py", "VendorInvoiceLineCreateSerializer", "VendorInvoiceLineCreateBody", ["invoice","cost_code","description","quantity","unit_rate","tax_percent","po_line","contract_line","goods_receipt_line","wbs_node"]],
  ["serializers_invoice.py", "VendorInvoiceLineUpdateSerializer", "VendorInvoiceLineUpdateBody", ["cost_code","description","quantity","unit_rate","tax_percent","po_line","contract_line","goods_receipt_line","wbs_node"]],
  ["serializers_invoice.py", "InvoiceAttachmentWriteSerializer", "InvoiceAttachmentCreateBody", ["file","title"]],
  ["serializers_invoice.py", "InvoiceAttachmentRemoveSerializer", "InvoiceAttachmentRemoveBody", ["attachment"]],
  ["serializers_invoice.py", "VendorInvoiceCreateSerializer", "VendorInvoiceCreateBody", ["project","supplier","counterparty_name","contract","purchase_order","invoice_number","invoice_date","due_date","currency","discount_amount","notes","lines","claimed_total"]],
  ["serializers_invoice.py", "VendorInvoiceUpdateSerializer", "VendorInvoiceUpdateBody", ["supplier","counterparty_name","contract","purchase_order","invoice_number","invoice_date","due_date","discount_amount","notes","claimed_total"]],
  ["serializers_invoice.py", "InvoiceMatchResultSerializer", "InvoiceMatchResult", ["match_status","match_flags","tolerance_percent","lines","checked_at"]],
  ["serializers_invoice.py", "PaymentAllocationWriteSerializer", "PaymentAllocationInputBody", ["invoice","amount"]],
  ["serializers_invoice.py", "PaymentRecordCreateSerializer", "PaymentRecordCreateBody", ["project","supplier","counterparty_name","invoice","payment_reference","payment_date","currency","amount","method","notes","allocations","auto_post"]],
  ["serializers_invoice.py", "PaymentAllocateSerializer", "PaymentAllocateBody", ["allocations"]],
  ["serializers_invoice.py", "PaymentTransitionSerializer", "FinanceTransitionBody", ["reason"]],
  // --- 7.6 хароҷот ---
  ["serializers_cost.py", "CostVersionSerializer", "FinanceTransitionBody", ["reason"]],
  ["serializers_cost.py", "CostReverseSerializer", "CostReverseBody", ["reason","reversal_date"]],
  ["serializers_cost.py", "CostAllocationRowSerializer", "CostAllocationRowBody", ["cost_code","wbs_node","building","task","amount"]],
  ["serializers_cost.py", "CostAllocationCreateSerializer", "CostAllocationCreateBody", ["transaction","cost_code","wbs_node","building","task","amount"]],
  ["serializers_cost.py", "CostAllocateSerializer", "CostAllocateBody", ["allocations"]],
  ["serializers_cost.py", "CostAllocationUpdateSerializer", "CostAllocationUpdateBody", ["cost_code","wbs_node","building","task","amount"]],
  ["serializers_cost.py", "ProjectCostTransactionCreateSerializer", "ProjectCostTransactionCreateBody", ["project","cost_code","category","basis","source_type","source_id","transaction_date","currency","amount","quantity","description","wbs_node","building"]],
  ["serializers_cost.py", "ProjectCostTransactionUpdateSerializer", "ProjectCostTransactionUpdateBody", ["cost_code","category","transaction_date","currency","amount","quantity","description","wbs_node","building"]],
  ["serializers_cost.py", "CostTransferCreateSerializer", "CostTransferCreateBody", ["project","from_cost_code","to_cost_code","from_wbs","to_wbs","amount","currency","transfer_date","reason"]],
  // --- 7.8 фармоиши тағйирот ---
  ["serializers_change_order.py", "ChangeOrderTransitionSerializer", "FinanceTransitionBody", ["reason"]],
  ["serializers_change_order.py", "ChangeOrderReasonRequiredSerializer", "FinanceReasonRequiredBody", ["reason"]],
  ["serializers_change_order.py", "ChangeOrderLineWriteSerializer", "ChangeOrderLineNestedBody", ["cost_code","description","quantity","unit","unit_rate","wbs_node"]],
  ["serializers_change_order.py", "ChangeOrderLineCreateSerializer", "ChangeOrderLineCreateBody", ["change_order","cost_code","description","quantity","unit","unit_rate","wbs_node"]],
  ["serializers_change_order.py", "ChangeOrderLineUpdateSerializer", "ChangeOrderLineUpdateBody", ["cost_code","description","quantity","unit","unit_rate","wbs_node"]],
  ["serializers_change_order.py", "ChangeOrderCreateSerializer", "ChangeOrderCreateBody", ["project","contract","title","change_type","reason","schedule_impact_days","currency","effective_date","lines"]],
  ["serializers_change_order.py", "ChangeOrderUpdateSerializer", "ChangeOrderUpdateBody", ["contract","title","change_type","reason","schedule_impact_days","effective_date"]],
  // --- 7.7 пешбинӣ ---
  ["serializers_forecast.py", "ProjectForecastWriteSerializer", "ProjectForecastWriteBody", ["etc_method","etc_amount","manual_reason","currency"]],
  ["serializers_forecast.py", "ForecastCalculationSerializer", "ForecastCalculation", ["project_id","currency","etc_method","effective_etc_method","original_budget","current_budget","committed","accrual","actual","paid","actual_against_commitments","remaining_commitment","progress","etc","eac","vac","calculated_at"]],
  ["serializers_forecast.py", "ProjectForecastDetailSerializer", "ProjectForecastDetail", ["forecast","calculation"]],
  ["serializers_forecast.py", "ForecastSnapshotCreateSerializer", "ForecastSnapshotCreateBody", ["period"]],
  ["serializers_forecast.py", "ForecastSnapshotQuerySerializer", "ForecastSnapshotQuery", ["limit","period"]],
  ["serializers_forecast.py", "CashFlowQuerySerializer", "ProjectCashFlowQuery", ["months"]],
  ["serializers_forecast.py", "CashFlowRowSerializer", "CashFlowRow", ["period","planned_outgoing","actual_paid","forecast_outgoing","notes"]],
  // --- 7.9 analytics ва ҳисоботҳо (serializer-ҳо дар худи view-ҳо) ---
  ["views_analytics.py", "FinanceAnalyticsQuerySerializer", "FinanceAnalyticsQuery", ["date_from","date_to","project","cost_code"]],
  ["views_analytics.py", "FinanceAnalyticsFiltersSerializer", "FinanceAnalyticsFilters", ["project","cost_code"]],
  ["views_analytics.py", "_EnvelopeSerializer", "FinanceAnalyticsEnvelope", ["date_from","date_to","generated_at","filters"]],
  ["views_analytics.py", "FinanceProjectRowSerializer", "FinanceProjectRow", ["project_id","project_name","project_code","project_status","currency","budget_id","total_budget","current_budget","contingency","approved_changes","committed","accrual","actual","paid","invoiced","invoice_paid","outstanding","etc","eac","vac","etc_method","effective_etc_method","variance_percent","at_risk"]],
  ["views_analytics.py", "FinanceTotalsSerializer", "FinanceTotals", ["total_budget","current_budget","contingency","approved_changes","committed","accrual","actual","paid","invoiced","invoice_paid","outstanding","etc","eac","vac","variance_percent","projects","projects_at_risk"]],
  ["views_analytics.py", "FinanceCostCodeRowSerializer", "FinanceCostCodeRow", ["cost_code_id","code","name","category_id","budget","contingency","committed","accrual","actual","paid","etc","eac","vac","variance_percent"]],
  ["views_analytics.py", "FinancePortfolioSerializer", "FinancePortfolioAnalytics", ["date_from","date_to","generated_at","filters","cached","totals","projects"]],
  ["views_analytics.py", "FinanceProjectAnalyticsSerializer", "FinanceProjectAnalytics", ["date_from","date_to","generated_at","filters","project","totals","cost_codes"]],
  ["views_analytics.py", "FinanceBudgetAnalyticsSerializer", "FinanceBudgetAnalytics", ["date_from","date_to","generated_at","filters","budgets","by_cost_code","by_category"]],
  ["views_analytics.py", "FinanceCommitmentAnalyticsSerializer", "FinanceCommitmentAnalytics", ["date_from","date_to","generated_at","filters","count","original_amount","current_amount","released_amount","open_amount","by_source","by_status"]],
  ["views_analytics.py", "FinanceActualsAnalyticsSerializer", "FinanceActualsAnalytics", ["date_from","date_to","generated_at","filters","count","total","by_cost_code","by_month"]],
  ["views_analytics.py", "FinanceInvoiceAnalyticsSerializer", "FinanceInvoiceAnalytics", ["date_from","date_to","generated_at","filters","count","invoiced","paid","outstanding","unapproved_count","overdue_count","overdue_outstanding","without_purchase_order","by_status"]],
  ["views_analytics.py", "FinanceCashFlowSerializer", "FinanceCashFlowAnalytics", ["date_from","date_to","generated_at","filters","months","invoiced","due","paid"]],
  ["views_analytics.py", "FinanceVarianceSerializer", "FinanceVarianceAnalytics", ["date_from","date_to","generated_at","filters","threshold_percent","totals","projects","high_variance_projects"]],
  ["views_analytics.py", "FinanceChangeOrderAnalyticsSerializer", "FinanceChangeOrderAnalytics", ["date_from","date_to","generated_at","filters","count","cost_impact","applied_count","applied_cost_impact","applied_schedule_impact_days","by_type","by_status"]],
  ["views_analytics.py", "FinanceAlertsSerializer", "FinanceAlertsResponse", ["date_from","date_to","generated_at","filters","count","by_code","alerts"]],
  ["views_reports.py", "FinanceReportQuerySerializer", "FinanceReportQuery", ["format","date_from","date_to","project","cost_code"]],
  ["views_reports.py", "FinanceReportCatalogItemSerializer", "FinanceReportCatalogItem", ["slug","title","columns"]],
  ["views_reports.py", "FinanceReportCatalogSerializer", "FinanceReportCatalog", ["reports","formats"]],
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
  ["models_foundation.py", "CostCategory.Kind", "foundation.ts", "COST_CATEGORY_KINDS", ["material","labor","equipment","subcontract","professional_service","permit","overhead","other"]],
  ["models_foundation.py", "CostCenter.Kind", "foundation.ts", "COST_CENTER_KINDS", ["project","building","block","floor","wbs","task","warehouse","department"]],
  ["models_foundation.py", "FinancialPeriod.Status", "foundation.ts", "FINANCIAL_PERIOD_STATUSES", ["open","closed","locked"]],
  ["models_budget.py", "BudgetLineSource", "budget.ts", "BUDGET_LINE_SOURCES", ["manual","estimate","boq","contract","import"]],
  ["models_budget.py", "ProjectBudget.Status", "budget.ts", "BUDGET_STATUSES", ["draft","submitted","approved","superseded","cancelled"]],
  ["models_estimate.py", "Estimate.Status", "estimate.ts", "ESTIMATE_STATUSES", ["draft","submitted","approved","superseded","cancelled"]],
  ["models_estimate.py", "Estimate.Kind", "estimate.ts", "ESTIMATE_KINDS", ["estimate","boq"]],
  ["models_contract.py", "ProjectContract.ContractType", "contract.ts", "CONTRACT_TYPES", ["supplier","subcontractor","consultant","service","equipment_rental","other"]],
  ["models_contract.py", "ProjectContract.Status", "contract.ts", "PROJECT_CONTRACT_STATUSES", ["draft","submitted","approved","active","suspended","completed","terminated","cancelled"]],
  ["models_contract.py", "ContractMilestone.Status", "contract.ts", "CONTRACT_MILESTONE_STATUSES", ["pending","achieved","invoiced","paid"]],
  ["models_contract.py", "Commitment.SourceType", "contract.ts", "COMMITMENT_SOURCE_TYPES", ["purchase_order","contract","change_order","manual"]],
  ["models_contract.py", "Commitment.Status", "contract.ts", "COMMITMENT_STATUSES", ["active","partially_released","released","cancelled"]],
  ["models_invoice.py", "VendorInvoice.Status", "invoice.ts", "INVOICE_STATUSES", ["draft","submitted","under_review","approved","partially_paid","paid","disputed","rejected","cancelled"]],
  ["models_invoice.py", "VendorInvoice.MatchStatus", "invoice.ts", "INVOICE_MATCH_STATUSES", ["not_required","matched","variance","failed"]],
  ["models_invoice.py", "PaymentRecord.Method", "invoice.ts", "PAYMENT_METHODS", ["bank_transfer","cash","card","other"]],
  ["models_invoice.py", "PaymentRecord.Status", "invoice.ts", "PAYMENT_STATUSES", ["draft","posted","reversed","cancelled"]],
  ["models_cost.py", "ProjectCostTransaction.SourceType", "cost.ts", "COST_SOURCE_TYPES", ["goods_receipt","vendor_invoice","payment","material_consumption","equipment_usage","manual"]],
  ["models_cost.py", "ProjectCostTransaction.Basis", "cost.ts", "COST_BASES", ["accrual","actual","cash"]],
  ["models_cost.py", "ProjectCostTransaction.Status", "cost.ts", "COST_TRANSACTION_STATUSES", ["pending","posted","reversed"]],
  ["models_cost.py", "CostTransfer.Status", "cost.ts", "COST_TRANSFER_STATUSES", ["draft","approved","applied"]],
  ["models_change_order.py", "ChangeOrder.ChangeType", "change-order.ts", "CHANGE_TYPES", ["scope_change","quantity_change","price_change","design_change","client_change","unforeseen_condition","other"]],
  ["models_change_order.py", "ChangeOrder.Status", "change-order.ts", "CHANGE_ORDER_STATUSES", ["draft","submitted","under_review","approved","rejected","cancelled","implemented"]],
  ["models_change_order.py", "ChangeOrderImpact.TargetType", "change-order.ts", "CHANGE_ORDER_TARGET_TYPES", ["budget","contract","commitment"]],
  ["models_forecast.py", "ProjectForecast.EtcMethod", "forecast.ts", "FORECAST_ETC_METHODS", ["manual","remaining_commitment","budget_remaining","progress_based"]],
];

type TupleCase = readonly [
  pythonFile: string,
  pythonConst: string,
  tsFile: string,
  tsConst: string,
  values: readonly string[],
];

/**
 * Собитҳои `tuple[str, ...]`-и сатҳи модул. Онҳо `TextChoices` НЕСТАНД, вале
 * ба қоидаи бизнес мераванд (кадом ҳолат «пардохтшаванда» аст ва ғ.) —
 * бинобар ин ҳамон қадар қатъӣ муқоиса мешаванд.
 */
const TUPLES: readonly TupleCase[] = [
  ["models_invoice.py", "MATCH_FLAGS", "invoice.ts", "INVOICE_MATCH_FLAGS", ["quantity_variance","price_variance","missing_receipt","over_invoice","duplicate_invoice","missing_po"]],
  ["models_invoice.py", "APPROVED_INVOICE_STATUSES", "invoice.ts", "APPROVED_INVOICE_STATUSES", ["approved","partially_paid","paid","disputed"]],
  ["models_invoice.py", "PAYABLE_INVOICE_STATUSES", "invoice.ts", "PAYABLE_INVOICE_STATUSES", ["approved","partially_paid"]],
  ["models_contract.py", "LIVE_CONTRACT_STATUSES", "contract.ts", "LIVE_CONTRACT_STATUSES", ["approved","active","suspended"]],
];

/** 31 коди хатои домении Phase 7 — блоки «Phase 7» -и `errors.py`. */
const FINANCE_ERROR_CODES: readonly string[] = [
  "finance_wrong_tenant",
  "cost_code_not_found",
  "cost_code_cycle",
  "budget_not_found",
  "budget_already_approved",
  "budget_version_conflict",
  "budget_total_invalid",
  "budget_approval_required",
  "estimate_not_found",
  "estimate_version_invalid",
  "contract_not_found",
  "contract_value_invalid",
  "contract_limit_exceeded",
  "commitment_duplicate",
  "commitment_invalid",
  "invoice_not_found",
  "invoice_duplicate",
  "invoice_total_invalid",
  "invoice_over_po",
  "invoice_match_failed",
  "invoice_already_paid",
  "payment_invalid",
  "payment_exceeds_outstanding",
  "payment_already_reversed",
  "cost_allocation_invalid",
  "cost_double_count",
  "cost_transfer_invalid",
  "forecast_invalid",
  "change_order_not_found",
  "change_order_already_applied",
  "finance_period_locked",
];

/** Префиксҳои router, ки клиент истифода мебарад (аз `urls.py`). */
const USED_ROUTER_PREFIXES: readonly string[] = [
  "settings",
  "cost-categories",
  "cost-codes",
  "cost-centers",
  "periods",
  "budgets",
  "budget-lines",
  "estimates",
  "estimate-sections",
  "estimate-items",
  "contracts",
  "contract-lines",
  "contract-revisions",
  "contract-milestones",
  "commitments",
  "invoices",
  "invoice-lines",
  "payments",
  "payment-allocations",
  "cost-transactions",
  "cost-allocations",
  "cost-transfers",
  "change-orders",
  "change-order-lines",
  "change-order-impacts",
];

/** Сегментҳои amali клиент — ҳар яке бояд дар ягон viewset вуҷуд дошта бошад. */
const USED_ACTIONS: readonly string[] = [
  "tree",
  "move",
  "archive",
  "restore",
  "close",
  "reopen",
  "lock",
  "submit",
  "approve",
  "reject",
  "cancel",
  "create-revision",
  "import-preview",
  "import-commit",
  "snapshot",
  "compare",
  "create-budget-draft",
  "activate",
  "suspend",
  "complete",
  "terminate",
  "revise",
  "summary",
  "release",
  "dispute",
  "match",
  "attachments",
  "post",
  "reverse",
  "allocations",
  "apply",
];

/** Матни TS бе шарҳҳо ва import/export-ҳои модулӣ (роҳҳо намemonанд). */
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

/** `projects/<uuid:project_id>/forecast/` -> `["projects", "forecast"]`. */
function fixedPathSegments(...paths: string[]): string[] {
  const out: string[] = [];
  for (const raw of paths) {
    for (const piece of raw.split("/")) {
      if (piece.length > 0 && !piece.startsWith("<")) out.push(piece);
    }
  }
  return [...new Set(out)];
}

describe("finance contract: self-check", () => {
  it("манбаъҳои backend воқеан хонда ва таҳлил шуданд", () => {
    expect(backendFile("serializers_invoice.py").length).toBeGreaterThan(1000);
    expect(
      modelSerializerFields(backendFile("serializers_invoice.py"), "VendorInvoiceSerializer").length
    ).toBeGreaterThan(25);
    expect(
      serializerFields(backendFile("serializers_contract.py"), "ProjectContractCreateSerializer")
        .length
    ).toBeGreaterThan(10);
    expect(textChoices(backendFile("models_invoice.py"), "VendorInvoice.Status").length).toBe(9);
    expect(pythonTuple(backendFile("models_invoice.py"), "MATCH_FLAGS").length).toBe(6);
    expect(routerPrefixes(backendFile("urls.py")).length).toBe(25);
    expect(actionSegments(...ALL_VIEWS).length).toBeGreaterThan(25);
    expect(ALL_TYPES.length).toBeGreaterThan(30000);
  });
});

describe("finance contract: ModelSerializer -> TypeScript", () => {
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

describe("finance contract: Serializer -> TypeScript", () => {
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

describe("finance contract: enum-ҳо", () => {
  it.each(ENUMS)("%s :: %s == %s :: %s", (modelsFile, pythonEnum, tsFile, tsConst, values) => {
    expect(textChoices(backendFile(modelsFile), pythonEnum)).toEqual([...values]);
    expect(tsConstArray(typesFile(tsFile), tsConst)).toEqual([...values]);
  });

  it.each(TUPLES)("%s :: %s == %s :: %s", (pythonFile, pythonConst, tsFile, tsConst, values) => {
    expect(pythonTuple(backendFile(pythonFile), pythonConst)).toEqual([...values]);
    expect(tsConstArray(typesFile(tsFile), tsConst)).toEqual([...values]);
  });

  it("`LEDGER_STATUSES` ҳарду ҳолати ledger-ро дорад", () => {
    // Собити Python истиноди enum аст (`Status.POSTED`), на сатр — бинобар ин
    // мазмунаш аз матн санҷида мешавад, на бо `pythonTuple`.
    const models = backendFile("models_cost.py");
    const block = models.slice(models.indexOf("LEDGER_STATUSES: tuple[str, ...] = ("));
    expect(block).toContain("ProjectCostTransaction.Status.POSTED");
    expect(block).toContain("ProjectCostTransaction.Status.REVERSED");
    expect(tsConstArray(typesFile("cost.ts"), "LEDGER_COST_STATUSES")).toEqual([
      "posted",
      "reversed",
    ]);
  });
});

describe("finance contract: кодҳои хато", () => {
  // Лангари анҷом акнун блоки Phase 8 аст (на «Default HTTP status»): пас аз
  // илова шудани кодҳои workforce блоки Phase 7 маҳз то ҳамин ҷо мерасад.
  const python = pythonEnumValues(
    commonApiFile("errors.py"),
    "# --- Phase 7: молияи лоиҳа",
    "# --- Phase 8: workforce"
  );

  it("блоки Phase 7-и `errors.py` маҳз ҳамин кодҳоро дорад", () => {
    expect(python).toEqual([...FINANCE_ERROR_CODES]);
  });

  it("`FINANCE_DOMAIN_ERROR_CODES` бо backend як ба як мехонад", () => {
    expect(tsConstArray(typesFile("common.ts"), "FINANCE_DOMAIN_ERROR_CODES")).toEqual([
      ...FINANCE_ERROR_CODES,
    ]);
  });

  it("union-и `FinanceDomainErrorCode` ҳамон кодҳоро дорад", () => {
    const source = typesFile("common.ts");
    const anchor = source.indexOf("export type FinanceDomainErrorCode =");
    const block = source.slice(anchor, source.indexOf(";", anchor));
    const union = Array.from(block.matchAll(/"([a-z_0-9]+)"/g)).map((match) => match[1] ?? "");
    expect(union).toEqual([...FINANCE_ERROR_CODES]);
  });

  it("ҳар коди Phase 7 дар `DEFAULT_HTTP_STATUS` статуси худро дорад", () => {
    // Коди бе статус ба fallback-и 500 меафтод — ва хатои қоидаи бизнес
    // ҳамчун «хатои сервер» ба корбар мерафт.
    const errors = commonApiFile("errors.py");
    const missing = FINANCE_ERROR_CODES.filter((code) => {
      const constant = code.toUpperCase();
      return !errors.includes(`ErrorCode.${constant}:`);
    });
    expect(missing).toEqual([]);
  });
});

describe("finance contract: роҳҳо", () => {
  const urls = backendFile("urls.py");
  const prefixes = routerPrefixes(urls);
  const actions = actionSegments(...ALL_VIEWS);
  const analyticsPaths = urlPatternPaths(backendFile("views_analytics.py"), "ANALYTICS_URLPATTERNS");
  const forecastPaths = urlPatternPaths(backendFile("views_forecast.py"), "FORECAST_URLPATTERNS");
  const reportPaths = urlPatternPaths(backendFile("views_reports.py"), "REPORT_URLPATTERNS");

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
    // Талаби Phase 7: пӯшиши ПУРРА. Action-и нави backend бе методи клиент
    // маънои саҳифаи нимкораро дорад ва ҳеҷ гейти дигар онро намебинад.
    expect(actions.filter((action) => !USED_ACTIONS.includes(action))).toEqual([]);
  });

  it("роҳҳои СОБИТ ПЕШ аз `router.urls` дохил мешаванд", () => {
    // Дарси Phase 4/5: вагарна `DefaultRouter` калимаи `analytics`/`reports`/
    // `projects`-ро ҳамчун `pk` мегирад ва саҳифа 404 мешавад.
    const forecastAt = urls.indexOf("*FORECAST_URLPATTERNS");
    const analyticsAt = urls.indexOf("*ANALYTICS_URLPATTERNS");
    const reportsAt = urls.indexOf("*REPORT_URLPATTERNS");
    const routerAt = urls.indexOf("*router.urls");
    expect(forecastAt).toBeGreaterThan(-1);
    expect(analyticsAt).toBeGreaterThan(-1);
    expect(reportsAt).toBeGreaterThan(-1);
    expect(routerAt).toBeGreaterThan(-1);
    expect(Math.max(forecastAt, analyticsAt, reportsAt)).toBeLessThan(routerAt);
  });

  it("клиент ҲАМАИ роҳҳои собити analytics-ро мепӯшонад", () => {
    const client = clientFile("analytics.ts");
    const segments = new Set(clientPathSegments(client));
    const missing = analyticsPaths.filter((raw) => {
      const leaf = raw.replace(/\/$/, "").split("/").pop() ?? "";
      return !segments.has(leaf);
    });
    expect(missing).toEqual([]);
  });

  it("клиент ҳар се роҳи собити пешбиниро мепӯшонад", () => {
    const client = clientFile("forecast.ts");
    expect(client).toContain("/forecast/`");
    expect(client).toContain("/forecast/snapshots/`");
    expect(client).toContain("/cash-flow/`");
    expect(forecastPaths).toHaveLength(3);
  });

  it("каталоги ҳисоботҳо ва slug-ҳо бо backend мехонанд", () => {
    const services = backendFile("services_reports.py");
    const slugs = Array.from(services.matchAll(/slug="([a-z_]+)"/g)).map(
      (match) => match[1] ?? ""
    );
    expect(tsConstArray(typesFile("analytics.ts"), "FINANCE_REPORT_SLUGS")).toEqual(slugs);
    expect(services).toContain('FORMAT_CSV = "csv"');
    expect(services).toContain('FORMAT_XLSX = "xlsx"');
    expect(tsConstArray(typesFile("analytics.ts"), "FINANCE_REPORT_FORMATS")).toEqual([
      "csv",
      "xlsx",
    ]);
    expect(reportPaths).toEqual(["reports/", "reports/<slug:slug>/"]);
  });

  it("кодҳои огоҳӣ бо `services_analytics.ALERT_CODES` мехонанд", () => {
    const services = backendFile("services_analytics.py");
    const codes = Array.from(
      services.matchAll(/^ALERT_[A-Z_]+ = "([a-z_]+)"/gm)
    ).map((match) => match[1] ?? "");
    expect(tsConstArray(typesFile("analytics.ts"), "FINANCE_ALERT_CODES")).toEqual(codes);
  });

  it("ҳеҷ сегменти ИХТИРОЪШУДА дар клиент нест", () => {
    const known = new Set<string>(["finance"]);
    for (const prefix of prefixes) known.add(prefix);
    for (const action of actions) {
      for (const piece of action.split("/")) {
        if (piece.length > 0 && piece !== "*") known.add(piece);
      }
    }
    for (const segment of fixedPathSegments(
      ...analyticsPaths,
      ...forecastPaths,
      ...reportPaths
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

describe("finance contract: ҷавобҳои ғайри-serializer", () => {
  it("`cost-transactions/summary/` калиди «ҷамъи умумӣ» НАДОРАД", () => {
    // Ҳимояи асосии зидди ҳисоби дукарата: ҳар ченак калиди ҷудои худро
    // дорад ва ҳеҷ endpoint онҳоро ҷамъ намекунад.
    const services = backendFile("services_cost.py");
    const anchor = services.indexOf("def project_cost_summary(");
    expect(anchor).toBeGreaterThan(-1);
    const block = services.slice(anchor);
    for (const key of [
      "project_id",
      "committed",
      "accrual",
      "actual",
      "cash",
      "unallocated",
      "generated_at",
    ]) {
      expect(block).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "ProjectCostSummary").sort()).toEqual(
      ["project_id", "committed", "accrual", "actual", "cash", "unallocated", "generated_at"].sort()
    );
  });

  it("`contracts/{id}/summary/` шакли `contract_summary`-ро дорад", () => {
    const services = backendFile("services_contract.py");
    const block = services.slice(services.indexOf("def contract_summary("));
    for (const key of [
      "lines_total",
      "milestones_total",
      "commitment_id",
      "commitment_open",
      "generated_at",
    ]) {
      expect(block).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "ContractSummary").sort()).toEqual(
      ["lines_total", "milestones_total", "commitment_id", "commitment_open", "generated_at"].sort()
    );
  });

  it("`invoices/{id}/summary/` шакли `invoice_summary`-ро дорад", () => {
    const services = backendFile("services_invoice.py");
    const block = services.slice(services.indexOf("def invoice_summary("));
    for (const key of [
      "lines_total",
      "subtotal",
      "tax_amount",
      "discount_amount",
      "total_amount",
      "paid_amount",
      "outstanding_amount",
      "match_status",
      "match_flags",
      "generated_at",
    ]) {
      expect(block).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "InvoiceSummary").sort()).toEqual(
      [
        "lines_total",
        "subtotal",
        "tax_amount",
        "discount_amount",
        "total_amount",
        "paid_amount",
        "outstanding_amount",
        "match_status",
        "match_flags",
        "generated_at",
      ].sort()
    );
  });

  it("`payments/{id}/summary/` ҳеҷ маълумоти махфӣ надорад", () => {
    const services = backendFile("services_payment.py");
    const block = services.slice(
      services.indexOf("def payment_summary("),
      services.indexOf("def payment_summary(") + 900
    );
    expect(block).not.toContain("payment_reference");
    expect(interfaceKeys(ALL_TYPES, "PaymentSummary").sort()).toEqual(
      [
        "amount",
        "allocated_amount",
        "unallocated_amount",
        "invoice_count",
        "status",
        "generated_at",
      ].sort()
    );
  });

  it("`change-orders/{id}/summary/` ҳар се рақами буҷетро ҷудо медиҳад", () => {
    const services = backendFile("services_change_order.py");
    const block = services.slice(services.indexOf("def change_order_summary("));
    for (const key of [
      "change_order_id",
      "lines_total",
      "cost_impact",
      "schedule_impact_days",
      "applied",
      "budget_id",
      "budget_original_total",
      "budget_approved_changes_total",
      "budget_current_total",
      "generated_at",
    ]) {
      expect(block).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "ChangeOrderSummary").sort()).toEqual(
      [
        "change_order_id",
        "lines_total",
        "cost_impact",
        "schedule_impact_days",
        "applied",
        "budget_id",
        "budget_original_total",
        "budget_approved_changes_total",
        "budget_current_total",
        "generated_at",
      ].sort()
    );
  });

  it("`estimates/{id}/compare/` шакли `services_estimate.compare`-ро дорад", () => {
    const services = backendFile("services_estimate.py");
    const block = services.slice(services.indexOf("def compare("));
    for (const key of ["cost_code_id", "cost_code", "name", "status", "first", "second", "delta"]) {
      expect(block).toContain(`"${key}":`);
    }
    expect(block).toContain('"total_delta":');
    expect(interfaceKeys(ALL_TYPES, "EstimateComparison").sort()).toEqual(
      ["first", "second", "total_delta", "rows"].sort()
    );
    expect(interfaceKeys(ALL_TYPES, "EstimateCompareRow").sort()).toEqual(
      ["cost_code_id", "cost_code", "name", "status", "quantity", "unit_rate", "amount"].sort()
    );
    expect(interfaceKeys(ALL_TYPES, "EstimateCompareDelta").sort()).toEqual([
      "delta",
      "first",
      "second",
    ]);
  });

  it("ҳисоботи импорти буҷет шакли `import_lines`-ро дорад", () => {
    const services = backendFile("services_budget.py");
    const block = services.slice(services.indexOf("report: dict[str, Any] = {"));
    for (const key of [
      "budget_id",
      "committed",
      "total_rows",
      "valid_rows",
      "invalid_rows",
      "created",
      "errors",
      "preview",
    ]) {
      expect(block).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "BudgetImportReport").sort()).toEqual(
      [
        "budget_id",
        "committed",
        "total_rows",
        "valid_rows",
        "invalid_rows",
        "created",
        "errors",
        "preview",
      ].sort()
    );
  });

  it("`contracts/{id}/revise/` ҳам revision ва ҳам шартномаро бармегардонад", () => {
    const views = backendFile("views_contract.py");
    expect(views).toContain('"revision": ContractRevisionSerializer(revision).data,');
    expect(views).toContain('"contract": self._render(contract),');
    expect(interfaceKeys(ALL_TYPES, "ContractReviseResult").sort()).toEqual([
      "contract",
      "revision",
    ]);
  });

  it("`projects/{id}/cash-flow/` се калиди сатҳи болоро дорад", () => {
    const views = backendFile("views_forecast.py");
    for (const key of ["project_id", "months", "rows"]) {
      expect(views).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "ProjectCashFlowResponse").sort()).toEqual([
      "months",
      "project_id",
      "rows",
    ]);
  });
});

describe("finance contract: қоидаҳои методҳои HTTP", () => {
  type MethodCase = readonly [viewFile: string, viewSet: string, methods: string];

  /**
   * Viewset-ҳое, ки `PATCH`/`DELETE` НАДОРАНД. Агар клиент барояшон
   * `update`/`remove` медошт, ҳар клики корбар 405 мегирифт ва ҳеҷ тести
   * пакет инро намедид.
   */
  const RESTRICTED: readonly MethodCase[] = [
    ["views_foundation.py", "FinancialPeriodViewSet", '["get", "post", "head", "options"]'],
    ["views_foundation.py", "CostCenterViewSet", '["get", "post", "patch", "head", "options"]'],
    ["views_contract.py", "ContractRevisionViewSet", '["get", "post", "head", "options"]'],
    ["views_contract.py", "CommitmentViewSet", '["get", "post", "head", "options"]'],
    ["views_invoice.py", "PaymentRecordViewSet", '["get", "post", "head", "options"]'],
    ["views_invoice.py", "PaymentAllocationViewSet", '["get", "head", "options"]'],
    ["views_cost.py", "CostTransferViewSet", '["get", "post", "head", "options"]'],
    ["views_change_order.py", "ChangeOrderImpactViewSet", '["get", "head", "options"]'],
  ];

  it.each(RESTRICTED)("%s :: %s методҳои маҳдуд дорад", (viewFile, viewSet, methods) => {
    const source = backendFile(viewFile);
    const anchor = source.indexOf(`\nclass ${viewSet}(`);
    expect(anchor).toBeGreaterThan(-1);
    const next = source.indexOf("\nclass ", anchor + 1);
    const block = source.slice(anchor, next === -1 ? source.length : next);
    expect(block).toContain(`http_method_names = ${methods}`);
  });

  it("клиенти давра, ӯҳдадорӣ ва тақсим `remove` НАДОРАД", () => {
    const foundation = clientFile("foundation.ts");
    const periodsBlock = foundation.slice(foundation.indexOf("createFinancialPeriodsApi"));
    expect(periodsBlock).not.toContain("http.del");

    const contract = clientFile("contract.ts");
    const commitments = contract.slice(contract.indexOf("createCommitmentsApi"));
    expect(commitments).not.toContain("http.del");
    const revisions = contract.slice(
      contract.indexOf("createContractRevisionsApi"),
      contract.indexOf("createContractMilestonesApi")
    );
    expect(revisions).not.toContain("http.del");
    expect(revisions).not.toContain("http.patch");

    const invoice = clientFile("invoice.ts");
    const allocations = invoice.slice(invoice.indexOf("createPaymentAllocationsApi"));
    expect(allocations).not.toContain("http.del");
    expect(allocations).not.toContain("http.post");
  });

  it("маркази хароҷот `remove` надорад ва пардохт `patch` надорад", () => {
    const foundation = clientFile("foundation.ts");
    const centers = foundation.slice(
      foundation.indexOf("createCostCentersApi"),
      foundation.indexOf("createFinancialPeriodsApi")
    );
    // `CostCenterViewSet.http_method_names` бе "delete" аст.
    expect(centers).not.toContain("http.del");

    const invoice = clientFile("invoice.ts");
    const payments = invoice.slice(
      invoice.indexOf("createPaymentRecordsApi"),
      invoice.indexOf("createPaymentAllocationsApi")
    );
    expect(payments).not.toContain("http.patch");
    expect(payments).not.toContain("http.del");
  });

  it("ҳар `del`-и клиент бадан мефиристад", () => {
    // `expected_version` дар query 400 медиҳад — ниг. `FinanceHttp.del`.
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
});

describe("finance contract: қоидаи Decimal", () => {
  it("ҳеҷ майдони пул/миқдор дар типҳо `number` нест", () => {
    // Ҳамаи `DecimalField`-ҳо бо `COERCE_DECIMAL_TO_STRING` САТР меоянд.
    // Рӯйхати номҳо аз худи моделҳо гирифта шудааст.
    const MONEY_FIELDS = [
      "amount",
      "total_budget",
      "contingency",
      "grand_total",
      "current_total",
      "original_total",
      "approved_changes_total",
      "unit_rate",
      "quantity",
      "cost_impact",
      "original_value",
      "current_value",
      "value_delta",
      "retention_amount",
      "released_amount",
      "current_amount",
      "original_amount",
      "open_amount",
      "subtotal",
      "tax_amount",
      "discount_amount",
      "total_amount",
      "paid_amount",
      "outstanding_amount",
      "allocated_amount",
      "unallocated_amount",
      "etc",
      "eac",
      "vac",
      "percentage",
      "waste_percentage",
      "tax_percent",
      "retention_percent",
      "invoice_tolerance_percent",
      "variance_percent",
    ];
    const offenders: string[] = [];
    for (const name of TYPE_FILES) {
      const source = typesFile(name);
      for (const line of source.split("\n")) {
        const match = /^ {2}([a-z_][a-z0-9_]*)\??:\s*(.+);$/.exec(line);
        if (match === null) continue;
        const field = match[1] ?? "";
        const type = match[2] ?? "";
        if (!MONEY_FIELDS.includes(field)) continue;
        if (/\bnumber\b/.test(type)) offenders.push(`${name}: ${field}: ${type}`);
      }
    }
    expect(offenders).toEqual([]);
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
