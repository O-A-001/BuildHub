// ТЕСТИ ҚАРОРДОД: типҳо ва роҳҳои модули анбор бо BACKEND як хел мебошанд.
// Ҳамон услуби construction/procurement (ниг. шарҳи он ҷо).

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

const TYPE_FILES = ["common.ts", "catalog.ts", "issues.ts", "receiving.ts", "stock.ts"] as const;
const ALL_TYPES = TYPE_FILES.map((name) => typesFile(name)).join("\n");

const VIEW_FILES = [
  "views_catalog.py",
  "views_stock.py",
  "views_receiving.py",
  "views_issues.py",
] as const;
const ALL_VIEWS = VIEW_FILES.map((name) => backendFile(name));

const CLIENT_FILES = ["catalog.ts", "http.ts", "issues.ts", "receiving.ts", "stock.ts"] as const;

type FieldCase = readonly [
  pythonFile: string,
  serializer: string,
  tsInterface: string,
  fields: readonly string[],
];

const MODEL_SERIALIZERS: readonly FieldCase[] = [
  ["serializers_catalog.py", "UnitOfMeasureSerializer", "UnitOfMeasure", ["archived_at","category","code","created_at","id","is_active","name","row_version","updated_at"]],
  ["serializers_catalog.py", "UnitConversionSerializer", "UnitConversion", ["created_at","factor","from_unit","id","row_version","to_unit","updated_at"]],
  ["serializers_catalog.py", "MaterialCategorySerializer", "MaterialCategory", ["archived_at","code","created_at","depth","id","name","parent","row_version","sort_order","updated_at"]],
  ["serializers_catalog.py", "MaterialSerializer", "Material", ["archived_at","base_unit","batch_tracked","brand","category","code","created_at","description","dimensions","expiry_tracked","id","lead_time_days","manufacturer","material_type","name","reorder_level","row_version","safety_stock","serial_tracked","shelf_life_days","sku","specifications","status","updated_at","volume_m3","weight_kg"]],
  ["serializers_catalog.py", "MaterialBarcodeSerializer", "MaterialBarcode", ["barcode_type","created_at","id","is_generated","material","row_version","updated_at","value"]],
  ["serializers_stock.py", "WarehouseSerializer", "Warehouse", ["address","archived_at","branch","code","created_at","default_issue_location","default_receiving_location","id","manager","name","project","row_version","status","updated_at","warehouse_type"]],
  ["serializers_stock.py", "WarehouseLocationSerializer", "WarehouseLocation", ["archived_at","code","created_at","depth","id","is_active","kind","parent","row_version","updated_at","warehouse"]],
  ["serializers_stock.py", "StockItemSerializer", "StockItem", ["average_cost","batch","created_at","id","location","material","quantity_available","quantity_in_transit","quantity_on_hand","quantity_reserved","row_version","serial","updated_at","warehouse"]],
  ["serializers_stock.py", "StockMovementLineSerializer", "StockMovementLine", ["batch","from_location","id","material","quantity","serial","to_location","unit"]],
  ["serializers_stock.py", "StockMovementSerializer", "StockMovement", ["created_at","destination_warehouse","id","lines","movement_type","number","posted_at","posted_by","reason","reference_id","reference_type","reversed_movement","row_version","status","transfer_pair","updated_at","warehouse"]],
  ["serializers_stock.py", "StockReservationSerializer", "StockReservation", ["batch","created_at","expires_at","id","material","project","quantity","row_version","status","task","updated_at","warehouse"]],
  ["serializers_stock.py", "StockCountLineSerializer", "StockCountLine", ["batch","counted_quantity","id","location","material","row_version","serial","snapshot_quantity","variance"]],
  ["serializers_stock.py", "StockCountSerializer", "StockCount", ["created_at","id","lines","number","row_version","snapshot_taken_at","status","updated_at","warehouse"]],
  ["serializers_receiving.py", "GoodsReceiptLineSerializer", "GoodsReceiptLine", ["batch","expiry_date","id","location","note","order_line","material","quantity_accepted","quantity_damaged","quantity_received","quantity_rejected","row_version"].sort()],
  // Phase 15: `attachments` — акси қабули мол аз телефони саҳро.
  ["serializers_receiving.py", "GoodsReceiptSerializer", "GoodsReceipt", ["attachments","created_at","delivery","id","lines","movement","number","order","posted_at","received_at","row_version","status","supplier","updated_at","warehouse"]],
  // Id-и ФАЙЛ ҚАСДАН нест — ниг. эзоҳи ҳамон қоида дар домени таҷҳизот:
  // `/api/v1/files/{id}/download-url/` танҳо `file.view` мехоҳад ва дарвозаи
  // анборро аз паҳлу мекушод.
  ["serializers_receiving.py", "GoodsReceiptAttachmentSerializer", "GoodsReceiptAttachment", ["attachment_kind","caption","captured_at","content_type","created_at","file_name","file_status","id","line","receipt","row_version","size","updated_at"]],
  ["serializers_receiving.py", "ReceivingInspectionLineSerializer", "ReceivingInspectionLine", ["id","quantity_failed","quantity_passed","quarantine","reason","receipt_line","row_version"]],
  ["serializers_receiving.py", "ReceivingInspectionSerializer", "ReceivingInspection", ["created_at","id","inspector","lines","notes","receipt","row_version","status","updated_at"]],
  ["serializers_receiving.py", "SupplierReturnLineSerializer", "SupplierReturnLine", ["id","quantity","receipt_line","row_version"]],
  ["serializers_receiving.py", "SupplierReturnSerializer", "SupplierReturn", ["created_at","id","lines","movement","number","reason","receipt","row_version","status","supplier","updated_at"]],
  ["serializers_issues.py", "MaterialIssueLineSerializer", "MaterialIssueLine", ["batch","id","issued_quantity","material","quantity","returned_quantity","row_version","unit"]],
  ["serializers_issues.py", "MaterialIssueSerializer", "MaterialIssue", ["created_at","id","lines","movement","number","project","requested_by","reservation","row_version","status","task","updated_at","warehouse","wbs_node"]],
  ["serializers_issues.py", "MaterialConsumptionLineSerializer", "MaterialConsumptionLine", ["id","issue_line","quantity","row_version"]],
  ["serializers_issues.py", "MaterialConsumptionSerializer", "MaterialConsumption", ["approved_by","consumed_at","created_at","id","issue","lines","movement","project","reported_by","row_version","status","task","updated_at"]],
  ["serializers_issues.py", "MaterialReturnLineSerializer", "MaterialReturnLine", ["id","issue_line","quantity","row_version"]],
  ["serializers_issues.py", "MaterialReturnSerializer", "MaterialReturn", ["condition","created_at","id","issue","lines","movement","row_version","status","updated_at","warehouse"]],
  ["serializers_issues.py", "MaterialWasteSerializer", "MaterialWaste", ["created_at","id","material","movement","project","quantity","reason","row_version","status","updated_at","warehouse"]],
];

/** `expected_version` пеш аз муқоиса хориҷ мешавад (клиент онро илова мекунад). */
const PLAIN_SERIALIZERS: readonly FieldCase[] = [
  ["serializers_stock.py", "StockMovementLineWriteSerializer", "StockMovementLineWriteBody", ["batch","from_location","material","quantity","serial","to_location","unit"]],
  ["serializers_stock.py", "StockMovementCreateSerializer", "StockMovementCreateBody", ["lines","movement_type","reason","reference_id","reference_type","warehouse"]],
  ["serializers_stock.py", "MovementReverseSerializer", "StockMovementReverseBody", ["reason"]],
  ["serializers_stock.py", "TransferSerializer", "StockTransferBody", ["destination_warehouse","lines","source_warehouse"]],
  ["serializers_stock.py", "StockReservationCreateSerializer", "StockReservationCreateBody", ["batch","expires_at","material","project","quantity","task","warehouse"]],
  ["serializers_stock.py", "StockCountCreateSerializer", "StockCountCreateBody", ["warehouse"]],
  ["serializers_stock.py", "StockCountLineSubmitSerializer", "StockCountSubmitLine", ["counted_quantity","line_id"]],
  ["serializers_stock.py", "StockCountSubmitSerializer", "StockCountSubmitBody", ["lines"]],
  ["serializers_receiving.py", "GoodsReceiptLineWriteSerializer", "GoodsReceiptLineWriteBody", ["batch","batch_number","expiry_date","location","material","note","order_line","quantity_received"]],
  ["serializers_receiving.py", "GoodsReceiptCreateSerializer", "GoodsReceiptCreateBody", ["delivery","lines","order","supplier","warehouse"]],
  ["serializers_receiving.py", "ReceiveActionSerializer", "GoodsReceiptReceiveBody", ["require_inspection"]],
  ["serializers_receiving.py", "InspectionLineWriteSerializer", "ReceivingInspectionLineWriteBody", ["quantity_damaged","quantity_failed","quantity_passed","quarantine","reason","receipt_line_id"]],
  ["serializers_receiving.py", "InspectReceiptSerializer", "GoodsReceiptInspectBody", ["lines","notes"]],
  ["serializers_receiving.py", "ReceiptReverseSerializer", "GoodsReceiptReverseBody", ["reason"]],
  ["serializers_receiving.py", "SupplierReturnLineWriteSerializer", "SupplierReturnLineWriteBody", ["quantity","receipt_line"]],
  ["serializers_receiving.py", "SupplierReturnCreateSerializer", "SupplierReturnCreateBody", ["lines","reason","receipt"]],
  ["serializers_issues.py", "MaterialIssueLineWriteSerializer", "MaterialIssueLineWriteBody", ["batch","material","quantity","unit"]],
  ["serializers_issues.py", "MaterialIssueCreateSerializer", "MaterialIssueCreateBody", ["lines","project","reservation","task","warehouse","wbs_node"]],
  ["serializers_issues.py", "MaterialConsumptionLineWriteSerializer", "MaterialConsumptionLineWriteBody", ["issue_line","quantity"]],
  ["serializers_issues.py", "MaterialConsumptionCreateSerializer", "MaterialConsumptionCreateBody", ["consumed_at","issue","lines","task"]],
  ["serializers_issues.py", "MaterialReturnLineWriteSerializer", "MaterialReturnLineWriteBody", ["issue_line","quantity"]],
  ["serializers_issues.py", "MaterialReturnCreateSerializer", "MaterialReturnCreateBody", ["condition","issue","lines","warehouse"]],
  ["serializers_issues.py", "MaterialWasteCreateSerializer", "MaterialWasteCreateBody", ["material","project","quantity","reason","warehouse"]],
];

type EnumCase = readonly [
  modelsFile: string,
  pythonEnum: string,
  tsFile: string,
  tsConst: string,
  values: readonly string[],
];

const ENUMS: readonly EnumCase[] = [
  ["models_catalog.py", "UnitOfMeasure.Category", "catalog.ts", "UNIT_OF_MEASURE_CATEGORIES", ["mass", "length", "area", "volume", "count", "other"]],
  ["models_catalog.py", "Material.MaterialType", "catalog.ts", "MATERIAL_TYPES", ["cement", "steel", "brick", "sand", "aggregate", "wood", "cable", "pipe", "paint", "tile", "glass", "insulation", "equipment_part", "consumable", "other"]],
  ["models_catalog.py", "Material.Status", "catalog.ts", "MATERIAL_STATUSES", ["draft", "active", "archived"]],
  ["models_catalog.py", "MaterialBarcode.BarcodeType", "catalog.ts", "MATERIAL_BARCODE_TYPES", ["ean13", "code128", "qr", "manual"]],
  ["models_stock.py", "Warehouse.WarehouseType", "stock.ts", "WAREHOUSE_TYPES", ["central", "project", "temporary", "site", "returns", "quarantine"]],
  ["models_stock.py", "Warehouse.Status", "stock.ts", "WAREHOUSE_STATUSES", ["active", "inactive"]],
  ["models_stock.py", "WarehouseLocation.Kind", "stock.ts", "WAREHOUSE_LOCATION_KINDS", ["zone", "aisle", "rack", "shelf", "bin"]],
  ["models_stock.py", "StockMovement.MovementType", "stock.ts", "STOCK_MOVEMENT_TYPES", ["receipt", "issue", "transfer_out", "transfer_in", "return_to_warehouse", "return_to_supplier", "adjustment_in", "adjustment_out", "reservation", "reservation_release", "consumption", "reversal"]],
  ["models_stock.py", "StockMovement.Status", "stock.ts", "STOCK_MOVEMENT_STATUSES", ["draft", "posted", "reversed", "cancelled"]],
  ["models_stock.py", "StockReservation.Status", "stock.ts", "STOCK_RESERVATION_STATUSES", ["active", "released", "consumed", "expired"]],
  ["models_stock.py", "StockCount.Status", "stock.ts", "STOCK_COUNT_STATUSES", ["draft", "in_progress", "submitted", "approved", "posted", "cancelled"]],
  ["models_receiving.py", "GoodsReceipt.Status", "receiving.ts", "GOODS_RECEIPT_STATUSES", ["draft", "received", "inspection_pending", "accepted", "partially_accepted", "rejected", "posted", "reversed"]],
  ["models_receiving.py", "ReceivingInspection.Status", "receiving.ts", "RECEIVING_INSPECTION_STATUSES", ["pending", "passed", "failed", "partial"]],
  ["models_receiving.py", "SupplierReturn.Status", "receiving.ts", "SUPPLIER_RETURN_STATUSES", ["draft", "approved", "dispatched", "closed", "cancelled"]],
  ["models_issues.py", "MaterialIssue.Status", "issues.ts", "MATERIAL_ISSUE_STATUSES", ["draft", "requested", "approved", "issued", "partially_returned", "closed", "cancelled"]],
  ["models_issues.py", "MaterialConsumption.Status", "issues.ts", "MATERIAL_CONSUMPTION_STATUSES", ["draft", "submitted", "approved"]],
  ["models_issues.py", "MaterialReturn.Status", "issues.ts", "MATERIAL_RETURN_STATUSES", ["draft", "approved", "received", "cancelled"]],
  ["models_issues.py", "MaterialReturn.Condition", "issues.ts", "MATERIAL_RETURN_CONDITIONS", ["ok", "damaged"]],
  ["models_issues.py", "MaterialWaste.Status", "issues.ts", "MATERIAL_WASTE_STATUSES", ["draft", "approved", "posted"]],
];

const USED_ROUTER_PREFIXES: readonly string[] = [
  "units",
  "unit-conversions",
  "material-categories",
  "materials",
  "material-barcodes",
  "warehouses",
  "locations",
  "stock-items",
  "movements",
  "transfers",
  "reservations",
  "stock-counts",
  "goods-receipts",
  "receiving-inspections",
  "supplier-returns",
  "material-issues",
  "material-consumptions",
  "material-returns",
  "material-wastes",
];

const USED_ACTIONS: readonly string[] = [
  "archive",
  "post",
  "reverse",
  "cancel",
  "release",
  "consume",
  "start",
  "submit",
  "approve",
  "receive",
  "inspect",
  "dispatch",
  "issue",
  "close",
];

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

describe("warehouse contract: self-check", () => {
  it("манбаъҳои backend воқеан хонда ва таҳлил шуданд", () => {
    expect(backendFile("serializers_stock.py").length).toBeGreaterThan(1000);
    expect(
      modelSerializerFields(backendFile("serializers_catalog.py"), "MaterialSerializer").length
    ).toBeGreaterThan(20);
    expect(
      serializerFields(backendFile("serializers_stock.py"), "StockMovementCreateSerializer").length
    ).toBeGreaterThan(4);
    expect(textChoices(backendFile("models_stock.py"), "StockMovement.MovementType").length).toBe(12);
    expect(routerPrefixes(backendFile("urls.py")).length).toBe(19);
    expect(actionSegments(...ALL_VIEWS).length).toBeGreaterThan(10);
    expect(ALL_TYPES.length).toBeGreaterThan(10000);
  });
});

describe("warehouse contract: ModelSerializer -> TypeScript", () => {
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

describe("warehouse contract: Serializer -> TypeScript", () => {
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

describe("warehouse contract: enum-ҳо", () => {
  it.each(ENUMS)("%s :: %s == %s :: %s", (modelsFile, pythonEnum, tsFile, tsConst, values) => {
    expect(textChoices(backendFile(modelsFile), pythonEnum)).toEqual([...values]);
    expect(tsConstArray(typesFile(tsFile), tsConst)).toEqual([...values]);
  });

  it("рӯйхати навъҳои аз API сохташаванда аз serializer гирифта мешавад", () => {
    // `API_CREATABLE_MOVEMENT_TYPES` TextChoices нест — литерали худи
    // serializer аст; transfer/reversal/reservation ҚАСДАН дар он нестанд.
    const source = backendFile("serializers_stock.py");
    const anchor = source.indexOf("API_CREATABLE_MOVEMENT_TYPES = [");
    expect(anchor).toBeGreaterThan(-1);
    const block = source.slice(anchor, source.indexOf("]", anchor));
    const names = Array.from(block.matchAll(/MovementType\.(\w+)/g)).map(
      (match) => (match[1] ?? "").toLowerCase()
    );
    expect(names).toEqual([
      "receipt",
      "issue",
      "return_to_warehouse",
      "return_to_supplier",
      "adjustment_in",
      "adjustment_out",
      "consumption",
    ]);
    expect(tsConstArray(typesFile("stock.ts"), "API_CREATABLE_MOVEMENT_TYPES")).toEqual(names);
  });
});

describe("warehouse contract: роҳҳо", () => {
  const prefixes = routerPrefixes(backendFile("urls.py"));
  const actions = actionSegments(...ALL_VIEWS);

  it("ҳар префикси router, ки клиент истифода мебарад, сабт шудааст", () => {
    expect(USED_ROUTER_PREFIXES.filter((prefix) => !prefixes.includes(prefix))).toEqual([]);
  });

  it("клиент ҲАМАИ префиксҳои router-ро мепӯшонад", () => {
    expect(prefixes.filter((prefix) => !USED_ROUTER_PREFIXES.includes(prefix))).toEqual([]);
  });

  it("ҳар amali клиент дар ягон viewset вуҷуд дорад", () => {
    expect(USED_ACTIONS.filter((action) => !actions.includes(action))).toEqual([]);
  });

  it("ҳеҷ сегменти ИХТИРОЪШУДА дар клиент нест", () => {
    const known = new Set<string>(["warehouse"]);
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

describe("warehouse contract: рафтори махсус", () => {
  it("StockItem танҳо хониш аст — клиент mutation надорад", () => {
    const views = backendFile("views_stock.py");
    const anchor = views.indexOf("class StockItemViewSet(");
    const block = views.slice(anchor, views.indexOf("class StockMovementViewSet("));
    expect(block).toContain('http_method_names = ["get", "head", "options"]');

    const client = clientFile("stock.ts");
    const apiAnchor = client.indexOf("export function createStockItemsApi(");
    const apiBlock = client.slice(apiAnchor, client.indexOf("export function createStockMovementsApi("));
    expect(apiBlock).not.toContain("http.post");
    expect(apiBlock).not.toContain("http.patch");
    expect(apiBlock).not.toContain("http.del");
  });

  it("`transfers/` рӯйхати ДУ ҳаракатро бармегардонад", () => {
    const views = backendFile("views_stock.py");
    expect(views).toContain("[out_movement, in_movement], many=True");
    const client = clientFile("stock.ts");
    expect(client).toContain("Promise<StockMovement[]>");
  });

  it("`reservations/{id}/consume/` ҲАРАКАТ бармегардонад, на банд", () => {
    const views = backendFile("views_stock.py");
    expect(views).toContain("StockMovementSerializer(movement, context=self.get_serializer_context()).data");
    const client = clientFile("stock.ts");
    const anchor = client.indexOf("consume(id: UUID)");
    expect(client.slice(anchor, anchor + 120)).toContain("Promise<StockMovement>");
  });

  it("`goods-receipts/{id}/inspect/` санҷиш бармегардонад, на GRN", () => {
    const views = backendFile("views_receiving.py");
    expect(views).toContain("ReceivingInspectionSerializer(inspection");
    const client = clientFile("receiving.ts");
    const anchor = client.indexOf("inspect(");
    expect(client.slice(anchor, anchor + 200)).toContain("Promise<ReceivingInspection>");
  });

  it("мавод DELETE надорад — роҳи ягона archive аст", () => {
    const views = backendFile("views_catalog.py");
    const anchor = views.indexOf("class MaterialViewSet(");
    const block = views.slice(anchor, views.indexOf("class MaterialBarcodeViewSet("));
    expect(block).toContain('http_method_names = ["get", "post", "patch", "head", "options"]');

    const client = clientFile("catalog.ts");
    const apiAnchor = client.indexOf("export function createMaterialsApi(");
    const apiBlock = client.slice(apiAnchor, client.indexOf("export function createMaterialBarcodesApi("));
    expect(apiBlock).not.toContain("http.del");
    expect(apiBlock).toContain("archive/");
  });
});
