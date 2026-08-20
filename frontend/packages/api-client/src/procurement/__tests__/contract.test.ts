// ТЕСТИ ҚАРОРДОД: типҳо ва роҳҳои модули таъминот бо BACKEND як хел мебошанд.
//
// Ҳамон услуби `construction/__tests__/contract.test.ts` (дарси Phase 4.5):
// ҳар рӯйхат ЛИТЕРАЛИ МУСТАҚИЛ аст ва ду бор муқоиса мешавад —
//   1. литерал == майдонҳои serializer-и ВОҚЕИИ Python (backend drift);
//   2. литерал == калидҳои интерфейси TypeScript (frontend drift).
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро).

import { describe, expect, it } from "vitest";

import {
  actionSegments,
  backendFile,
  clientFile,
  interfaceKeys,
  modelSerializerFields,
  routerPrefixes,
  serializerFields,
  textChoices,
  tsConstArray,
  typesFile,
} from "./backendSource";

const TYPE_FILES = ["common.ts", "foundation.ts", "orders.ts", "requests.ts", "suppliers.ts"] as const;
const ALL_TYPES = TYPE_FILES.map((name) => typesFile(name)).join("\n");

const VIEW_FILES = [
  "views_foundation.py",
  "views_suppliers.py",
  "views_requests.py",
  "views_orders.py",
] as const;
const ALL_VIEWS = VIEW_FILES.map((name) => backendFile(name));

const CLIENT_FILES = ["foundation.ts", "http.ts", "orders.ts", "requests.ts", "suppliers.ts"] as const;

type FieldCase = readonly [
  pythonFile: string,
  serializer: string,
  tsInterface: string,
  fields: readonly string[],
];

/** `ModelSerializer`-ҳо — майдонҳо аз `Meta.fields`; тартиби алифбоӣ. */
const MODEL_SERIALIZERS: readonly FieldCase[] = [
  ["serializers_foundation.py", "ProcurementSettingsSerializer", "ProcurementSettings", ["allow_negative_stock","company","created_at","default_currency","id","over_receipt_tolerance_percent","row_version","self_approval_allowed","updated_at"]],
  ["serializers_foundation.py", "ApprovalStepSerializer", "ApprovalStep", ["approver_role","approver_user","id","is_parallel","sequence"]],
  ["serializers_foundation.py", "ApprovalPolicySerializer", "ApprovalPolicy", ["archived_at","created_at","created_by","document_type","id","is_active","max_amount","min_amount","row_version","steps","updated_at","updated_by"]],
  ["serializers_suppliers.py", "SupplierCategorySerializer", "SupplierCategory", ["archived_at","code","created_at","id","name","row_version","updated_at"]],
  ["serializers_suppliers.py", "SupplierBankDetailSerializer", "SupplierBankDetail", ["account_number","archived_at","bank_name","bik","comment","created_at","id","row_version","supplier","swift","updated_at"]],
  ["serializers_suppliers.py", "SupplierSerializer", "Supplier", ["archived_at","bank_details","categories","created_at","created_by","currency","display_name","id","lead_time_days","legal_name","minimum_order_amount","notes","payment_terms","rating","registration_number","risk_status","row_version","status","supplier_code","tax_id","updated_at","updated_by"]],
  ["serializers_suppliers.py", "SupplierContactSerializer", "SupplierContact", ["archived_at","created_at","email","id","is_primary","locale","name","notify","phone","role","row_version","supplier","updated_at"]],
  ["serializers_suppliers.py", "SupplierAddressSerializer", "SupplierAddress", ["address_line","archived_at","city","country","created_at","id","kind","row_version","supplier","updated_at"]],
  ["serializers_suppliers.py", "SupplierDocumentSerializer", "SupplierDocument", ["archived_at","created_at","expires_at","file","id","kind","row_version","supplier","title","updated_at"]],
  ["serializers_suppliers.py", "SupplierEvaluationSerializer", "SupplierEvaluation", ["archived_at","communication","compliance","created_at","delivery","id","manual","notes","period","price","quality","row_version","supplier","updated_at"]],
  ["serializers_suppliers.py", "SupplierContractSerializer", "SupplierContract", ["archived_at","contract_number","created_at","currency","delivery_terms","end_date","file","id","limit_amount","payment_terms","row_version","start_date","status","supplier","updated_at"]],
  ["serializers_suppliers.py", "SupplierBankDetailWriteSerializer", "SupplierBankDetailCreateBody", ["account_number","bank_name","bik","comment","swift"]],
  ["serializers_requests.py", "MaterialRequirementSerializer", "MaterialRequirement", ["archived_at","created_at","id","material","preferred_warehouse","priority","project","quantity","required_date","row_version","source","specification","status","task","unit","updated_at"]],
  ["serializers_requests.py", "PurchaseRequestLineSerializer", "PurchaseRequestLine", ["archived_at","created_at","estimated_price","id","material","note","quantity","request","requirement","row_version","sourced_quantity","unit","updated_at"]],
  ["serializers_requests.py", "PurchaseRequestSerializer", "PurchaseRequest", ["archived_at","cancel_reason","created_at","created_by","id","lines","number","priority","project","required_date","row_version","status","total_estimated","updated_at","updated_by"]],
  ["serializers_requests.py", "PurchaseRequestUpdateSerializer", "PurchaseRequestUpdateBody", ["priority","project","required_date"]],
  ["serializers_requests.py", "RFQLineSerializer", "RfqLine", ["archived_at","awarded_quantity","created_at","id","material","quantity","rfq","row_version","source_request_line","unit","updated_at"]],
  ["serializers_requests.py", "RFQSupplierSerializer", "RfqSupplier", ["archived_at","created_at","id","invited_at","responded","rfq","row_version","supplier","updated_at"]],
  ["serializers_requests.py", "RFQSerializer", "Rfq", ["archived_at","created_at","created_by","currency","id","issue_date","lines","number","response_deadline","row_version","status","suppliers","terms","updated_at","updated_by"]],
  ["serializers_requests.py", "SupplierQuotationLineSerializer", "SupplierQuotationLine", ["archived_at","awarded_quantity","created_at","discount_percent","id","line_total","quantity","quotation","rfq_line","row_version","unit_price","updated_at"]],
  ["serializers_requests.py", "SupplierQuotationSerializer", "SupplierQuotation", ["archived_at","created_at","created_by","currency","delivery_days","id","lines","payment_terms","quotation_number","quote_date","rfq","row_version","status","supplier","tax_percent","total","updated_at","updated_by","valid_until"]],
  ["serializers_orders.py", "PurchaseOrderLineSerializer", "PurchaseOrderLine", ["archived_at","cost_code","created_at","discount_percent","id","line_total","material","order","quantity","received_quantity","row_version","source_quotation_line","unit","unit_price","updated_at"]],
  ["serializers_orders.py", "PurchaseOrderAmendmentSerializer", "PurchaseOrderAmendment", ["approved_by","archived_at","changes","created_at","id","order","reason","row_version","sequence","updated_at"]],
  ["serializers_orders.py", "PurchaseOrderSerializer", "PurchaseOrder", ["amendments","archived_at","cancel_reason","created_at","created_by","currency","delivery_terms","discount_amount","id","issued_at","lines","number","payment_terms","project","row_version","source_request","source_rfq","status","subtotal","supplier","tax_amount","tax_percent","total_amount","updated_at","updated_by","warehouse"]],
  ["serializers_orders.py", "PurchaseOrderUpdateSerializer", "PurchaseOrderUpdateBody", ["currency","delivery_terms","payment_terms","project","tax_percent","warehouse"]],
  ["serializers_orders.py", "DeliveryScheduleSerializer", "DeliverySchedule", ["archived_at","created_at","expected_date","id","note","order","row_version","updated_at"]],
  ["serializers_orders.py", "SupplierDeliveryLineSerializer", "SupplierDeliveryLine", ["archived_at","created_at","delivery","id","order_line","quantity_delivered","row_version","updated_at"]],
  ["serializers_orders.py", "SupplierDeliverySerializer", "SupplierDelivery", ["archived_at","arrived_at","created_at","created_by","delivery_reference","driver_name","id","lines","note","order","row_version","updated_at","updated_by","vehicle"]],
];

/**
 * Serializer-ҳои оддӣ. `expected_version` пеш аз муқоиса хориҷ мешавад —
 * онро клиент бо `withVersion` илова мекунад ва дар Body-и TS қасдан нест.
 */
const PLAIN_SERIALIZERS: readonly FieldCase[] = [
  ["serializers_suppliers.py", "SupplierTransitionSerializer", "ProcurementTransitionBody", ["reason"]],
  ["serializers_requests.py", "ProcurementTransitionSerializer", "ProcurementTransitionBody", ["reason"]],
  ["serializers_requests.py", "PurchaseRequestLineNestedSerializer", "PurchaseRequestLineNestedBody", ["estimated_price","material","note","quantity","requirement","unit"]],
  ["serializers_requests.py", "PurchaseRequestCreateSerializer", "PurchaseRequestCreateBody", ["lines","priority","project","required_date"]],
  ["serializers_requests.py", "RFQLineNestedSerializer", "RfqLineNestedBody", ["material","quantity","source_request_line","unit"]],
  ["serializers_requests.py", "RFQCreateSerializer", "RfqCreateBody", ["currency","lines","response_deadline","suppliers","terms"]],
  ["serializers_requests.py", "RFQRecordResponseSerializer", "RfqRecordResponseBody", ["quotation","supplier"]],
  ["serializers_requests.py", "RFQAwardSelectionSerializer", "RfqAwardSelection", ["quantity","quotation_line"]],
  ["serializers_requests.py", "RFQAwardSerializer", "RfqAwardBody", ["selections","warehouse"]],
  ["serializers_requests.py", "SupplierQuotationLineNestedSerializer", "SupplierQuotationLineNestedBody", ["discount_percent","quantity","rfq_line","unit_price"]],
  ["serializers_requests.py", "SupplierQuotationCreateSerializer", "SupplierQuotationCreateBody", ["currency","delivery_days","lines","payment_terms","quotation_number","quote_date","rfq","supplier","tax_percent","valid_until"]],
  ["serializers_orders.py", "PurchaseOrderLineNestedSerializer", "PurchaseOrderLineNestedBody", ["cost_code","discount_percent","material","quantity","unit","unit_price"]],
  ["serializers_orders.py", "PurchaseOrderCreateSerializer", "PurchaseOrderCreateBody", ["currency","delivery_terms","lines","payment_terms","project","source_request","source_rfq","supplier","tax_percent","warehouse"]],
  ["serializers_orders.py", "PurchaseOrderAmendSerializer", "PurchaseOrderAmendBody", ["header","lines","reason"]],
  ["serializers_orders.py", "SupplierDeliveryLineNestedSerializer", "SupplierDeliveryLineNestedBody", ["order_line","quantity_delivered"]],
  ["serializers_orders.py", "SupplierDeliveryCreateSerializer", "SupplierDeliveryCreateBody", ["arrived_at","delivery_reference","driver_name","lines","note","order","vehicle"]],
];

type EnumCase = readonly [
  modelsFile: string,
  pythonEnum: string,
  tsFile: string,
  tsConst: string,
  values: readonly string[],
];

/** `TextChoices` бар зидди массиви `as const` — тартиб низ муқоиса мешавад. */
const ENUMS: readonly EnumCase[] = [
  // Ҳашт қимати охирин — Phase 9 (портали муштарӣ): реестри навъи ҳуҷҷат
  // ЯГОНА аст, бинобар ин моделҳои `apps/portal` низ ҳамин ҷо сабт мешаванд.
  ["models_foundation.py", "ApprovalDocumentType", "foundation.ts", "APPROVAL_DOCUMENT_TYPES", ["PR", "RFQ", "PO", "GRN", "ISS", "TRF", "ADJ", "SUPPLIER", "BUD", "EST", "CON", "INV", "PAY", "CO", "CUS", "CSC", "INS", "CPAY", "RCP", "REQ", "HND", "WRQ"]],
  ["models_foundation.py", "ApprovalDecision.Decision", "foundation.ts", "APPROVAL_DECISIONS", ["approved", "rejected", "returned"]],
  ["models_suppliers.py", "Supplier.Status", "suppliers.ts", "SUPPLIER_STATUSES", ["draft", "pending_review", "approved", "suspended", "blocked", "archived"]],
  ["models_suppliers.py", "Supplier.RiskStatus", "suppliers.ts", "SUPPLIER_RISK_STATUSES", ["normal", "watch", "high"]],
  ["models_suppliers.py", "SupplierContact.Locale", "suppliers.ts", "SUPPLIER_CONTACT_LOCALES", ["tg", "ru", "en"]],
  ["models_suppliers.py", "SupplierAddress.Kind", "suppliers.ts", "SUPPLIER_ADDRESS_KINDS", ["legal", "physical", "warehouse"]],
  ["models_suppliers.py", "SupplierDocument.Kind", "suppliers.ts", "SUPPLIER_DOCUMENT_KINDS", ["registration", "tax", "quality", "contract", "license", "other"]],
  ["models_suppliers.py", "SupplierContract.Status", "suppliers.ts", "SUPPLIER_CONTRACT_STATUSES", ["draft", "active", "expired", "terminated"]],
  ["models_requests.py", "RequirementPriority", "requests.ts", "REQUIREMENT_PRIORITIES", ["low", "normal", "high", "urgent"]],
  ["models_requests.py", "MaterialRequirement.Source", "requests.ts", "MATERIAL_REQUIREMENT_SOURCES", ["manual", "construction_task", "low_stock"]],
  ["models_requests.py", "MaterialRequirement.Status", "requests.ts", "MATERIAL_REQUIREMENT_STATUSES", ["open", "in_request", "sourced", "cancelled"]],
  ["models_requests.py", "PurchaseRequest.Status", "requests.ts", "PURCHASE_REQUEST_STATUSES", ["draft", "submitted", "in_review", "approved", "partially_sourced", "fully_sourced", "rejected", "cancelled", "closed"]],
  ["models_requests.py", "RequestForQuotation.Status", "requests.ts", "RFQ_STATUSES", ["draft", "issued", "responses_pending", "responses_received", "evaluating", "awarded", "closed", "cancelled"]],
  ["models_requests.py", "SupplierQuotation.Status", "requests.ts", "QUOTATION_STATUSES", ["draft", "submitted", "selected", "rejected", "expired"]],
  ["models_orders.py", "PurchaseOrder.Status", "orders.ts", "PURCHASE_ORDER_STATUSES", ["draft", "submitted", "approved", "issued", "partially_delivered", "delivered", "closed", "cancelled"]],
];

/** Префиксҳои router, ки клиент истифода мебарад (аз `urls.py`). */
const USED_ROUTER_PREFIXES: readonly string[] = [
  "settings",
  "approval-policies",
  "suppliers",
  "supplier-categories",
  "supplier-contacts",
  "supplier-addresses",
  "supplier-documents",
  "supplier-evaluations",
  "supplier-contracts",
  "material-requirements",
  "purchase-requests",
  "purchase-request-lines",
  "rfqs",
  "supplier-quotations",
  "purchase-orders",
  "purchase-order-lines",
  "delivery-schedules",
  "supplier-deliveries",
];

/** Сегментҳои amali клиент — ҳар яке бояд дар ягон viewset вуҷуд дошта бошад. */
const USED_ACTIONS: readonly string[] = [
  "submit-for-review",
  "approve",
  "suspend",
  "block",
  "archive",
  "bank-details",
  "submit",
  "reject",
  "cancel",
  "close",
  "issue",
  "record-response",
  "award",
  "comparison",
  "amend",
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

describe("procurement contract: self-check", () => {
  it("манбаъҳои backend воқеан хонда ва таҳлил шуданд", () => {
    expect(backendFile("serializers_suppliers.py").length).toBeGreaterThan(1000);
    expect(
      modelSerializerFields(backendFile("serializers_suppliers.py"), "SupplierSerializer").length
    ).toBeGreaterThan(15);
    expect(
      serializerFields(backendFile("serializers_requests.py"), "RFQCreateSerializer").length
    ).toBeGreaterThan(3);
    expect(textChoices(backendFile("models_orders.py"), "PurchaseOrder.Status").length).toBe(8);
    expect(routerPrefixes(backendFile("urls.py")).length).toBe(18);
    expect(actionSegments(...ALL_VIEWS).length).toBeGreaterThan(10);
    expect(ALL_TYPES.length).toBeGreaterThan(10000);
  });
});

describe("procurement contract: ModelSerializer -> TypeScript", () => {
  it.each(MODEL_SERIALIZERS)(
    "%s :: %s == %s (backend)",
    (pythonFile, serializer, _tsInterface, fields) => {
      expect(modelSerializerFields(backendFile(pythonFile), serializer).sort()).toEqual([
        ...fields,
      ]);
    }
  );

  it.each(MODEL_SERIALIZERS)(
    "%s :: %s == %s (typescript)",
    (_pythonFile, _serializer, tsInterface, fields) => {
      expect(interfaceKeys(ALL_TYPES, tsInterface).sort()).toEqual([...fields]);
    }
  );
});

describe("procurement contract: Serializer -> TypeScript", () => {
  it.each(PLAIN_SERIALIZERS)(
    "%s :: %s == %s (backend)",
    (pythonFile, serializer, _tsInterface, fields) => {
      const backend = serializerFields(backendFile(pythonFile), serializer)
        .filter((field) => field !== "expected_version")
        .sort();
      expect(backend).toEqual([...fields]);
    }
  );

  it.each(PLAIN_SERIALIZERS)(
    "%s :: %s == %s (typescript)",
    (_pythonFile, _serializer, tsInterface, fields) => {
      expect(interfaceKeys(ALL_TYPES, tsInterface).sort()).toEqual([...fields]);
    }
  );
});

describe("procurement contract: enum-ҳо", () => {
  it.each(ENUMS)("%s :: %s == %s :: %s", (modelsFile, pythonEnum, tsFile, tsConst, values) => {
    expect(textChoices(backendFile(modelsFile), pythonEnum)).toEqual([...values]);
    expect(tsConstArray(typesFile(tsFile), tsConst)).toEqual([...values]);
  });
});

describe("procurement contract: роҳҳо", () => {
  const prefixes = routerPrefixes(backendFile("urls.py"));
  const actions = actionSegments(...ALL_VIEWS);

  it("ҳар префикси router, ки клиент истифода мебарад, сабт шудааст", () => {
    expect(USED_ROUTER_PREFIXES.filter((prefix) => !prefixes.includes(prefix))).toEqual([]);
  });

  it("клиент ҲАМАИ префиксҳои router-ро мепӯшонад", () => {
    // Ҳар endpoint-и router бояд дар api-client методи худро дошта бошад —
    // маҳз талаби Phase 6 (пӯшиши пурраи се app).
    expect(prefixes.filter((prefix) => !USED_ROUTER_PREFIXES.includes(prefix))).toEqual([]);
  });

  it("ҳар amali клиент дар ягон viewset вуҷуд дорад", () => {
    expect(USED_ACTIONS.filter((action) => !actions.includes(action))).toEqual([]);
  });

  it("ҳеҷ сегменти ИХТИРОЪШУДА дар клиент нест", () => {
    const known = new Set<string>(["procurement"]);
    for (const prefix of prefixes) known.add(prefix);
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
});

describe("procurement contract: ҷавобҳои ғайри-serializer", () => {
  it("`award/` RFQ ва рӯйхати фармоишҳоро якҷоя медиҳад", () => {
    // Ҷавоб dict-и дастист (на serializer) — шакли он аз коди view санҷида
    // мешавад, то `RfqAwardResult` афсона нашавад.
    const views = backendFile("views_requests.py");
    expect(views).toContain('"rfq": self._render(rfq),');
    expect(views).toContain('"orders": [');
    expect(interfaceKeys(ALL_TYPES, "RfqAwardResult").sort()).toEqual(["orders", "rfq"]);
    expect(interfaceKeys(ALL_TYPES, "RfqAwardOrderSummary").sort()).toEqual([
      "id",
      "number",
      "status",
      "supplier",
      "total_amount",
    ]);
  });

  it("`comparison/` шакли `build_comparison`-ро дорад", () => {
    const services = backendFile("services_requests.py");
    const anchor = services.indexOf("def build_comparison(");
    expect(anchor).toBeGreaterThan(-1);
    const block = services.slice(anchor);
    for (const key of ["rfq_id", "rfq_number", "status", "formula", "weights", "auto_award", "rows"]) {
      expect(block).toContain(`"${key}":`);
    }
    expect(interfaceKeys(ALL_TYPES, "RfqComparison").sort()).toEqual([
      "auto_award",
      "formula",
      "rfq_id",
      "rfq_number",
      "rows",
      "status",
      "weights",
    ]);
    expect(interfaceKeys(ALL_TYPES, "RfqComparisonRow").sort()).toEqual([
      "currency",
      "delivery_days",
      "lines",
      "payment_terms",
      "score",
      "scores",
      "status",
      "supplier_id",
      "supplier_name",
      "supplier_rating",
      "total",
      "quotation_id",
    ].sort());
  });

  it("`amend/` ҳам amendment ва ҳам фармоишро бармегардонад", () => {
    const views = backendFile("views_orders.py");
    expect(views).toContain('"amendment": PurchaseOrderAmendmentSerializer(amendment).data,');
    expect(views).toContain('"order": self._render(order),');
    expect(interfaceKeys(ALL_TYPES, "PurchaseOrderAmendResult").sort()).toEqual([
      "amendment",
      "order",
    ]);
  });

  it("RFQ ва нархнома PATCH НАДОРАНД — клиент ҳам update надорад", () => {
    const views = backendFile("views_requests.py");
    // http_method_names-и RFQViewSet/SupplierQuotationViewSet бе "patch".
    const rfqAnchor = views.indexOf("class RFQViewSet(");
    const rfqBlock = views.slice(rfqAnchor, views.indexOf("class SupplierQuotationViewSet("));
    expect(rfqBlock).toContain('http_method_names = ["get", "post", "delete", "head", "options"]');
    const client = clientFile("requests.ts");
    const rfqApiAnchor = client.indexOf("export function createRfqsApi(");
    const rfqApiBlock = client.slice(rfqApiAnchor, client.indexOf("export function createSupplierQuotationsApi("));
    expect(rfqApiBlock).not.toContain("http.patch");
  });
});
