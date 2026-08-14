// ТЕСТИ ҚАРОРДОД: типҳо ва роҳҳои модули таҷҳизот бо BACKEND як хел мебошанд.
// Ҳамон услуби construction/procurement/warehouse.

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

const TYPE_FILES = ["common.ts", "equipment.ts", "maintenance.ts"] as const;
const ALL_TYPES = TYPE_FILES.map((name) => typesFile(name)).join("\n");

const ALL_VIEWS = [backendFile("views.py")];

const CLIENT_FILES = ["equipment.ts", "http.ts", "maintenance.ts"] as const;

type FieldCase = readonly [
  pythonFile: string,
  serializer: string,
  tsInterface: string,
  fields: readonly string[],
];

const MODEL_SERIALIZERS: readonly FieldCase[] = [
  ["serializers.py", "EquipmentCategorySerializer", "EquipmentCategory", ["archived_at","code","created_at","id","name","row_version","updated_at"]],
  ["serializers.py", "EquipmentSerializer", "Equipment", ["archived_at","category","code","created_at","current_project","id","last_maintenance_at","maintenance_interval_days","maintenance_interval_value","manufacturer","meter_type","meter_value","model_name","name","notes","ownership","row_version","serial_number","status","updated_at","warehouse","year"]],
  ["serializers.py", "EquipmentAssignmentSerializer", "EquipmentAssignment", ["condition_in","condition_out","created_at","equipment","expected_return_at","id","project","responsible","returned_at","row_version","started_at","status","task","updated_at"]],
  ["serializers.py", "EquipmentUsageLogSerializer", "EquipmentUsageLog", ["created_at","date","equipment","hours","id","meter_reading","notes","operator_label","project","row_version","task","updated_at"]],
  ["serializers.py", "EquipmentMaintenancePlanSerializer", "EquipmentMaintenancePlan", ["created_at","equipment","id","interval_days","interval_meter","is_active","kind","next_due_at","next_due_meter","row_version","updated_at"]],
  ["serializers.py", "EquipmentMaintenanceRecordSerializer", "EquipmentMaintenanceRecord", ["completed_at","cost","created_at","equipment","id","kind","notes","performed_by","plan","row_version","scheduled_at","started_at","status","updated_at"]],
  // Phase 15: `attachments` — акси шикаст аз телефони саҳро.
  ["serializers.py", "EquipmentDowntimeSerializer", "EquipmentDowntime", ["attachments","created_at","ended_at","equipment","id","maintenance","reason","row_version","severity","started_at","status","updated_at"]],
  // Id-и ФАЙЛ дар ин рӯйхат ҚАСДАН нест: `/api/v1/files/{id}/download-url/`-и
  // умумӣ танҳо `file.view`-ро талаб мекунад ва боркаширо аз паҳлуи дарвозаи
  // таҷҳизот мекушод. Мизоҷ файлро аз `…/attachments/{id}/download-url/`
  // мегирад — он ҷо audit «акси шикаст гирифта шуд» менависад.
  ["serializers.py", "EquipmentDowntimeAttachmentSerializer", "EquipmentDowntimeAttachment", ["caption","captured_at","content_type","created_at","downtime","file_name","file_status","id","photo_kind","row_version","size","updated_at"]],
  ["serializers.py", "EquipmentDocumentSerializer", "EquipmentDocument", ["created_at","equipment","expires_at","file","id","kind","row_version","title","updated_at"]],
];

/** `expected_version` пеш аз муқоиса хориҷ мешавад (клиент илова мекунад). */
const PLAIN_SERIALIZERS: readonly FieldCase[] = [
  ["serializers.py", "EquipmentAssignSerializer", "EquipmentAssignBody", ["condition_out","expected_return_at","project","responsible","started_at","task"]],
  ["serializers.py", "EquipmentReturnSerializer", "EquipmentReturnBody", ["condition_in","returned_at"]],
  ["serializers.py", "EquipmentStartMaintenanceSerializer", "EquipmentStartMaintenanceBody", ["kind","notes","plan"]],
  ["serializers.py", "MaintenanceScheduleSerializer", "MaintenanceScheduleBody", ["scheduled_at"]],
  ["serializers.py", "MaintenanceCompleteSerializer", "MaintenanceCompleteBody", ["cost","notes","performed_by"]],
  ["serializers.py", "DowntimeResolveSerializer", "EquipmentDowntimeResolveBody", ["ended_at"]],
];

type EnumCase = readonly [
  modelsFile: string,
  pythonEnum: string,
  tsFile: string,
  tsConst: string,
  values: readonly string[],
];

const ENUMS: readonly EnumCase[] = [
  ["models_equipment.py", "Equipment.Ownership", "equipment.ts", "EQUIPMENT_OWNERSHIPS", ["owned", "rented", "leased"]],
  ["models_equipment.py", "Equipment.Status", "equipment.ts", "EQUIPMENT_STATUSES", ["available", "assigned", "in_use", "maintenance", "out_of_service", "retired"]],
  ["models_equipment.py", "Equipment.MeterType", "equipment.ts", "EQUIPMENT_METER_TYPES", ["none", "hours", "km"]],
  ["models_equipment.py", "EquipmentAssignment.Status", "equipment.ts", "EQUIPMENT_ASSIGNMENT_STATUSES", ["active", "returned", "overdue"]],
  ["models_equipment.py", "MaintenanceKind", "maintenance.ts", "MAINTENANCE_KINDS", ["preventive", "corrective", "inspection", "calibration"]],
  ["models_equipment.py", "EquipmentMaintenanceRecord.Status", "maintenance.ts", "MAINTENANCE_RECORD_STATUSES", ["planned", "scheduled", "in_progress", "completed", "cancelled"]],
  ["models_equipment.py", "EquipmentDowntime.Severity", "maintenance.ts", "EQUIPMENT_DOWNTIME_SEVERITIES", ["low", "medium", "high"]],
  ["models_equipment.py", "EquipmentDowntime.Status", "maintenance.ts", "EQUIPMENT_DOWNTIME_STATUSES", ["open", "resolved"]],
  ["models_equipment.py", "EquipmentDocument.Kind", "maintenance.ts", "EQUIPMENT_DOCUMENT_KINDS", ["registration", "certificate", "manual", "inspection", "insurance", "service_report"]],
];

const USED_ROUTER_PREFIXES: readonly string[] = [
  "categories",
  "equipment",
  "assignments",
  "usage-logs",
  "maintenance-plans",
  "maintenance-records",
  "downtimes",
  "documents",
];

const USED_ACTIONS: readonly string[] = [
  "assign",
  "return",
  "start-maintenance",
  "schedule",
  "start",
  "complete",
  "cancel",
  "resolve",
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

describe("equipment contract: self-check", () => {
  it("манбаъҳои backend воқеан хонда ва таҳлил шуданд", () => {
    expect(backendFile("serializers.py").length).toBeGreaterThan(1000);
    expect(
      modelSerializerFields(backendFile("serializers.py"), "EquipmentSerializer").length
    ).toBeGreaterThan(15);
    expect(
      serializerFields(backendFile("serializers.py"), "EquipmentAssignSerializer").length
    ).toBeGreaterThan(4);
    expect(textChoices(backendFile("models_equipment.py"), "Equipment.Status").length).toBe(6);
    expect(routerPrefixes(backendFile("urls.py")).length).toBe(8);
    expect(actionSegments(...ALL_VIEWS).length).toBeGreaterThan(6);
    expect(ALL_TYPES.length).toBeGreaterThan(5000);
  });
});

describe("equipment contract: ModelSerializer -> TypeScript", () => {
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

describe("equipment contract: Serializer -> TypeScript", () => {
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

describe("equipment contract: enum-ҳо", () => {
  it.each(ENUMS)("%s :: %s == %s :: %s", (modelsFile, pythonEnum, tsFile, tsConst, values) => {
    expect(textChoices(backendFile(modelsFile), pythonEnum)).toEqual([...values]);
    expect(tsConstArray(typesFile(tsFile), tsConst)).toEqual([...values]);
  });
});

describe("equipment contract: роҳҳо", () => {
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
    const known = new Set<string>(["equipment"]);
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

describe("equipment contract: рафтори махсус", () => {
  it("`assign/` ва `return/` ТАЪИН бармегардонанд, на таҷҳизот", () => {
    const views = backendFile("views.py");
    expect(views).toContain("EquipmentAssignmentSerializer(assignment");
    const client = clientFile("equipment.ts");
    const assignAnchor = client.indexOf("assign(");
    expect(client.slice(assignAnchor, assignAnchor + 220)).toContain(
      "Promise<EquipmentAssignment>"
    );
  });

  it("`start-maintenance/` САБТИ хизматрасонӣ бармегардонад", () => {
    const views = backendFile("views.py");
    expect(views).toContain("EquipmentMaintenanceRecordSerializer(");
    const client = clientFile("equipment.ts");
    const anchor = client.indexOf("startMaintenance(");
    expect(client.slice(anchor, anchor + 260)).toContain("Promise<EquipmentMaintenanceRecord>");
  });

  it("таъинҳо ва сабти истифода mutation-и версиядор надоранд", () => {
    // Таъин танҳо аз `assign`, изи истифода append-only — клиент set-и
    // маҳдуди методҳо дорад.
    const client = clientFile("equipment.ts");
    const assignApi = client.slice(
      client.indexOf("export function createEquipmentAssignmentsApi("),
      client.indexOf("export function createEquipmentUsageLogsApi(")
    );
    expect(assignApi).not.toContain("http.post");
    expect(assignApi).not.toContain("http.patch");
    expect(assignApi).not.toContain("http.del");

    const usageApi = client.slice(client.indexOf("export function createEquipmentUsageLogsApi("));
    expect(usageApi).not.toContain("http.patch");
    expect(usageApi).not.toContain("http.del");
  });
});
