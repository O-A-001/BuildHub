// ТЕСТИ ҚАРОРДОД: типҳо ва роҳҳои МАРКАЗИ НАЗОРАТИ РОҲБАРИЯТ бо BACKEND як
// хел мебошанд (Phase 10.2–10.4).
//
// Ҳамон услуби `finance/__tests__/contract.test.ts`: ҳар рӯйхат ЛИТЕРАЛИ
// МУСТАҚИЛ аст ва ду бор муқоиса мешавад —
//   1. литерал == майдонҳои serializer-и ВОҚЕИИ Python (backend drift);
//   2. литерал == калидҳои интерфейси TypeScript (frontend drift).
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро, бе Python).
//
// *** ГЕЙТИ ХОСИ ИН ДОМЕН: «МАЙДОНИ МАНЪШУДА НЕСТ, НА `null`» ***
// `services_engine._mask_row` майдонҳои домени манъшударо аз ҷавоб БЕРУН
// мекунад. Агар типҳои TS онҳоро ҲАТМӢ (бе `?`) эълон мекарданд, ҳар саҳифа
// `row.budget`-ро мехонд ва `undefined`-ро ҳамчун «сифр» нишон медод — маҳз
// ҳамон сӯрохи маълумот, ки §107 мебандад. Блоки «маскаи иҷозат»-и поён ҳар
// гурӯҳи майдонро бо `_ROW_FIELD_GROUPS`-и Python муқоиса мекунад ВА талаб
// мекунад, ки ҳар кадоме дар TS бо `?` эълон шуда бошад.

import { describe, expect, it } from "vitest";

import {
  actionSegments,
  backendFile,
  clientFile,
  commonApiFile,
  declaredPaths,
  interfaceKeys,
  modelSerializerFields,
  pythonClassConstantMap,
  pythonCodeValues,
  pythonDictKeys,
  pythonEnumValues,
  pythonModuleConstants,
  pythonStringLiterals,
  pythonTuple,
  pythonTupleRefs,
  routerPrefixes,
  serializerFields,
  textChoices,
  tsConstArray,
  typesFile,
  urlPatternPaths,
} from "./backendSource";

const TYPE_FILES = [
  "common.ts",
  "kpi.ts",
  "dashboard.ts",
  "project.ts",
  "portfolio.ts",
  "preferences.ts",
  "savedView.ts",
  "target.ts",
] as const;
const ALL_TYPES = TYPE_FILES.map((name) => typesFile(name)).join("\n");

/** Алиаси кӯтоҳ — ҳамон `typesFile`, вале бо номи хондашавандатар дар тестҳо. */
const typesText = typesFile;

const CLIENT_FILES = [
  "http.ts",
  "dashboard.ts",
  "kpis.ts",
  "portfolios.ts",
  "settings.ts",
  "index.ts",
] as const;

const VIEW_FILES = ["views_foundation.py", "views_dashboard.py", "views_portfolio.py"] as const;
const ALL_VIEWS = VIEW_FILES.map((name) => backendFile(name));

const REGISTRY = backendFile("kpi_registry.py");
const ENGINE = backendFile("services_engine.py");
const HEALTH = backendFile("services_health.py");
const DASHBOARDS = backendFile("services_dashboard.py");
const KPI_SERVICE = backendFile("services_kpi.py");

type FieldCase = readonly [
  pythonFile: string,
  serializer: string,
  tsInterface: string,
  fields: readonly string[],
];

/** `ModelSerializer`-ҳо — майдонҳо аз `Meta.fields`. */
const MODEL_SERIALIZERS: readonly FieldCase[] = [
  ["serializers_portfolio.py", "PortfolioSerializer", "ExecutivePortfolio", ["id","name","code","description","manager","status","sort_order","project_ids","project_count","row_version","created_at","updated_at"]],
  ["serializers_portfolio.py", "ProjectHealthOverrideSerializer", "ExecutiveHealthOverride", ["id","project","manual_status","reason","expires_at","set_by","row_version","created_at","updated_at"]],
  ["serializers_foundation.py", "ExecutiveKPITargetInlineSerializer", "ExecutiveKPIRegistryTarget", ["id","target_value","warning_threshold","critical_threshold","effective_from","effective_to","project"]],
  ["serializers_foundation.py", "KPITargetSerializer", "ExecutiveKPITarget", ["id","kpi_code","project","portfolio","target_value","warning_threshold","critical_threshold","effective_from","effective_to","note","row_version","created_at","updated_at"]],
  ["serializers_foundation.py", "KPITargetWriteSerializer", "ExecutiveKPITargetWriteBody", ["kpi_code","project","target_value","warning_threshold","critical_threshold","effective_from","effective_to","note"]],
  ["serializers_foundation.py", "ExecutivePreferenceSerializer", "ExecutivePreference", ["id","card_order","hidden_widgets","default_project","default_portfolio","date_range_code","compact","row_version","updated_at"]],
  ["serializers_foundation.py", "ExecutivePreferenceWriteSerializer", "ExecutivePreferenceWriteBody", ["card_order","hidden_widgets","default_project","date_range_code","compact"]],
  ["serializers_foundation.py", "ExecutiveSavedViewSerializer", "ExecutiveSavedView", ["id","name","slug","scope","filters","route","is_owner","row_version","created_at","updated_at"]],
  ["serializers_foundation.py", "ExecutiveSavedViewWriteSerializer", "ExecutiveSavedViewWriteBody", ["name","slug","scope","filters","route"]],
];

/**
 * Serializer-ҳои оддӣ. `expected_version` пеш аз муқоиса хориҷ мешавад —
 * онро клиент бо `withVersion` илова мекунад ва дар Body-и TS қасдан нест.
 */
const PLAIN_SERIALIZERS: readonly FieldCase[] = [
  // --- 10.2 портфел ---
  ["serializers_portfolio.py", "PortfolioWriteSerializer", "ExecutivePortfolioWriteBody", ["name","code","description","manager","status","sort_order"]],
  ["serializers_portfolio.py", "PortfolioProjectWriteSerializer", "ExecutivePortfolioProjectBody", ["project","note"]],
  ["serializers_portfolio.py", "HealthOverrideEnvelopeSerializer", "ExecutiveHealthOverrideEnvelope", ["override"]],
  ["serializers_portfolio.py", "HealthOverrideWriteSerializer", "ExecutiveHealthOverrideWriteBody", ["manual_status","reason","expires_at"]],
  // --- 10 W0 реестри KPI ---
  ["serializers_foundation.py", "ExecutiveKPISerializer", "ExecutiveKPIDefinition", ["code","name_key","domain","unit","direction","source_domain","description_key","accepts_target","target"]],
  ["serializers_foundation.py", "ExecutiveKPIDetailSerializer", "ExecutiveKPIDefinition", ["code","name_key","domain","unit","direction","source_domain","description_key","accepts_target","target"]],
  // --- 10.3 мизи корӣ ---
  ["views_dashboard.py", "ExecutiveQueryParamsSerializer", "ExecutiveQueryParams", ["period","date_from","date_to","project","portfolio"]],
  ["views_dashboard.py", "PeriodSerializer", "ExecutivePeriodEcho", ["code","date_from","date_to"]],
  ["views_dashboard.py", "HealthDimensionSerializer", "ExecutiveHealthDimension", ["code","status","points","reason_key","detail"]],
  ["views_dashboard.py", "HealthSerializer", "ExecutiveProjectHealth", ["status","system_status","score","blocking_dimensions","dimensions","override"]],
  ["views_dashboard.py", "DashboardCardSerializer", "ExecutiveDashboardCard", ["code","value","unit"]],
  ["views_dashboard.py", "ExecutiveDashboardSerializer", "ExecutiveDashboard", ["generated_at","period","cached","cards","projects","health","totals","last_refreshed"]],
  ["views_dashboard.py", "ActionItemSerializer", "ExecutiveActionItem", ["code","severity","impact","count","reason_key","project_id","project_code","project_name","source_link","priority","priority_inputs"]],
  ["views_dashboard.py", "ActionRequiredSerializer", "ExecutiveActionRequired", ["generated_at","period","count","items"]],
  ["views_dashboard.py", "ExecutiveProjectListSerializer", "ExecutiveProjectListResponse", ["generated_at","period","count","projects"]],
  ["views_dashboard.py", "ExecutiveProjectDetailSerializer", "ExecutiveProjectDetail", ["generated_at","period","project","health","sections","action_required"]],
  ["views_dashboard.py", "ExecutiveCompareSerializer", "ExecutiveCompareResponse", ["generated_at","period","columns","projects"]],
  // --- 10.4 KPI ---
  ["views_dashboard.py", "KPIValueSerializer", "ExecutiveKPIValue", ["code","name_key","domain","unit","direction","value","previous","delta","delta_percent","target","status","source"]],
  ["views_dashboard.py", "KPIValueListSerializer", "ExecutiveKPIValueList", ["generated_at","period","cached","count","kpis"]],
];

/** 17 коди хатои домении Phase 10 — блоки «Phase 10»-и `errors.py`. */
const EXECUTIVE_ERROR_CODES: readonly string[] = [
  "executive_access_denied",
  "executive_project_not_found",
  "executive_portfolio_not_found",
  "kpi_not_found",
  "kpi_target_invalid",
  "portfolio_membership_invalid",
  "risk_not_found",
  "risk_transition_invalid",
  "risk_assessment_invalid",
  "alert_not_found",
  "alert_transition_invalid",
  "alert_already_resolved",
  "executive_date_range_invalid",
  "executive_wrong_tenant",
  "executive_stale_version",
  "executive_snapshot_not_found",
  "executive_saved_view_not_found",
];

/** Префиксҳои router, ки клиенти ин МАВҶ (10.2–10.4) истифода мебарад. */
const USED_ROUTER_PREFIXES: readonly string[] = [
  "kpis",
  "targets",
  "saved-views",
  "portfolios",
];

/**
 * Префиксҳои router-и мавҷҳои ДИГАРИ Phase 10 (10.5 хавфҳо, 10.6 огоҳиҳо).
 *
 * *** ЧАРО ОНҲО ИН ҶО ОШКОРО НОМБАР МЕШАВАНД ***
 * `urls.py` як файли ОРКЕСТРАТОР аст ва ҳамаи мавҷҳо ба он менависанд.
 * Агар тест «ҳар префикси backend методи клиент дошта бошад»-ро бе истисно
 * талаб мекард, мавҷи ҳамсоя гейти моро мешикаст ва рӯзи дигар касе онро
 * хомӯш мекард. Ва агар мо санҷишро умуман мебардоштем, префикси ИХТИРОЪШУДА
 * аз назар мемонд. Аз ин рӯ рӯйхати ДАСТӢ: префикси нав, ки на дар ин ҷо ва
 * на дар боло нест, тестро сурх мекунад ва касе бояд қарор қабул кунад —
 * «мавҷи ман аст» ё «фаромӯш шудааст».
 */
const OTHER_WAVE_ROUTER_PREFIXES: readonly string[] = [
  "risk-categories",
  "risks",
  "alert-rules",
  "alerts",
];

/** Сегментҳои action-и клиент — ҳар яке бояд дар ягон viewset вуҷуд дошта бошад. */
const USED_ACTIONS: readonly string[] = ["projects", "projects/*"];

/**
 * Гурӯҳҳои маскаи иҷозат: коди иҷозат -> интерфейси TS.
 *
 * Ҳар гурӯҳ ду шарт дорад: майдонҳо АЙНАН бо `_ROW_FIELD_GROUPS`-и Python
 * мехонанд, ва ҳар майдон дар TS бо `?` эълон шудааст.
 */
const ROW_FIELD_GROUPS: readonly (readonly [permission: string, tsInterface: string])[] = [
  ["executive.view_financial", "ExecutiveFinanceFields"],
  ["executive.view_sales", "ExecutiveSalesFields"],
  ["executive.view_workforce", "ExecutiveWorkforceFields"],
  ["executive.view_customers", "ExecutiveCustomerFields"],
  ["executive.view_operations", "ExecutiveOperationsFields"],
];

// --- ёварони маҳаллӣ ---------------------------------------------------------

/** Майдонҳои як гурӯҳи `_ROW_FIELD_GROUPS` (ё `FINANCIAL_ROW_FIELDS`). */
function rowFieldGroup(permission: string): string[] {
  if (permission === "executive.view_financial") {
    return pythonStringLiterals(ENGINE, "FINANCIAL_ROW_FIELDS");
  }
  const anchor = ENGINE.indexOf(`"${permission}": frozenset(`);
  if (anchor === -1) throw new Error(`Гурӯҳи «${permission}» дар _ROW_FIELD_GROUPS нест.`);
  const open = ENGINE.indexOf("frozenset(", anchor);
  const close = ENGINE.indexOf("\n    ),", open);
  if (close === -1) throw new Error(`Бадани гурӯҳи «${permission}» хонда нашуд.`);
  return Array.from(ENGINE.slice(open, close).matchAll(/"([a-z_]+)"/g)).map(
    (match) => match[1] ?? ""
  );
}

/** Оё майдон дар интерфейси TS ИХТИЁРӢ (`name?:`) эълон шудааст? */
function isOptionalInTs(tsInterface: string, field: string): boolean {
  const header = new RegExp(`\\ninterface ${tsInterface}(?:\\s+extends [^{]+)?\\s*\\{`).exec(
    ALL_TYPES
  );
  const start = header === null ? ALL_TYPES.indexOf(`interface ${tsInterface}`) : header.index;
  const close = ALL_TYPES.indexOf("\n}", start);
  const body = ALL_TYPES.slice(start, close);
  return new RegExp(`^ {2}${field}\\?:`, "m").test(body);
}

/** Матни TS бе шарҳҳо ва import/export-ҳои модулӣ (роҳҳо намемонанд). */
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

/** `projects/<uuid:project_id>/kpis/` -> `["projects", "kpis"]`. */
function fixedPathSegments(...paths: string[]): string[] {
  const out: string[] = [];
  for (const raw of paths) {
    for (const piece of raw.split("/")) {
      if (piece.length > 0 && !piece.startsWith("<")) out.push(piece);
    }
  }
  return [...new Set(out)];
}

// =============================================================================
describe("executive contract: self-check", () => {
  it("манбаъҳои backend воқеан хонда ва таҳлил шуданд", () => {
    expect(REGISTRY.length).toBeGreaterThan(5000);
    expect(ENGINE.length).toBeGreaterThan(20000);
    expect(
      modelSerializerFields(backendFile("serializers_portfolio.py"), "PortfolioSerializer").length
    ).toBe(12);
    expect(
      serializerFields(backendFile("views_dashboard.py"), "ActionItemSerializer").length
    ).toBe(11);
    // `>= 4`, на `=== 4`: `urls.py` файли ОРКЕСТРАТОР аст ва мавҷҳои
    // 10.5/10.6 префиксҳои худро ба ҳамон router илова мекунанд.
    expect(routerPrefixes(backendFile("urls.py")).length).toBeGreaterThanOrEqual(4);
    expect(ALL_TYPES.length).toBeGreaterThan(15000);
  });
});

describe("executive contract: ModelSerializer -> TypeScript", () => {
  it.each(MODEL_SERIALIZERS)(
    "%s :: %s == %s (backend)",
    (pythonFile, serializer, _tsInterface, fields) => {
      const backend = modelSerializerFields(backendFile(pythonFile), serializer)
        .filter((field) => field !== "expected_version")
        .sort();
      expect(backend).toEqual([...fields].sort());
    }
  );

  it.each(MODEL_SERIALIZERS)(
    "%s :: %s == %s (typescript)",
    (_pythonFile, _serializer, tsInterface, fields) => {
      expect(interfaceKeys(ALL_TYPES, tsInterface).sort()).toEqual([...fields].sort());
    }
  );
});

describe("executive contract: Serializer -> TypeScript", () => {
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

describe("executive contract: enum-ҳо ва луғатҳо", () => {
  const domains = pythonClassConstantMap(REGISTRY, "KPIDomain");
  const directions = pythonClassConstantMap(REGISTRY, "KPIDirection");
  const units = pythonClassConstantMap(REGISTRY, "KPIUnit");
  const engineConstants = pythonModuleConstants(ENGINE);
  const healthConstants = pythonModuleConstants(HEALTH);
  const kpiConstants = pythonModuleConstants(KPI_SERVICE);

  it("`KPI_DOMAINS` — 13 домени §12 бо ҳамон тартиб", () => {
    const python = pythonTupleRefs(REGISTRY, "KPI_DOMAINS", domains);
    expect(python).toHaveLength(13);
    expect(tsConstArray(typesText("common.ts"), "KPI_DOMAINS")).toEqual(python);
  });

  it("`KPI_DIRECTIONS` бо `KPIDirection` мехонад", () => {
    const python = pythonTupleRefs(REGISTRY, "KPI_DIRECTIONS", directions);
    expect(tsConstArray(typesText("common.ts"), "KPI_DIRECTIONS")).toEqual(python);
  });

  it("`KPI_UNITS` бо `KPIUnit` мехонад", () => {
    const python = pythonTupleRefs(REGISTRY, "KPI_UNITS", units);
    expect(tsConstArray(typesText("common.ts"), "KPI_UNITS")).toEqual(python);
  });

  it("`PERIOD_CODES` бо `EXECUTIVE_PERIODS` мехонад ва пешфарз `30d` аст", () => {
    const python = pythonTupleRefs(ENGINE, "PERIOD_CODES", engineConstants);
    expect(tsConstArray(typesText("common.ts"), "EXECUTIVE_PERIODS")).toEqual(python);
    expect(ENGINE).toContain("DEFAULT_PERIOD: Final = PERIOD_30D");
    expect(typesText("common.ts")).toContain(
      'export const EXECUTIVE_DEFAULT_PERIOD: ExecutivePeriod = "30d";'
    );
  });

  it("`HEALTH_STATUSES` бо чор ҳолати саломатӣ мехонад", () => {
    const python = pythonTupleRefs(HEALTH, "HEALTH_STATUSES", healthConstants);
    expect(python).toEqual(["healthy", "watch", "at_risk", "critical"]);
    expect(tsConstArray(typesText("common.ts"), "HEALTH_STATUSES")).toEqual(python);
  });

  it("`DIMENSION_CODES` — шаш ченаки мустақил", () => {
    const python = pythonTupleRefs(HEALTH, "DIMENSION_CODES", healthConstants);
    expect(python).toHaveLength(6);
    expect(tsConstArray(typesText("common.ts"), "DIMENSION_CODES")).toEqual(python);
  });

  it("`CRITICAL_DIMENSIONS` бо `BLOCKING_DIMENSION_CODES` мехонад", () => {
    const anchor = HEALTH.indexOf("CRITICAL_DIMENSIONS: Final[frozenset[str]] = frozenset(");
    expect(anchor).toBeGreaterThan(-1);
    const block = HEALTH.slice(anchor, HEALTH.indexOf("\n", anchor));
    const python = Array.from(block.matchAll(/DIM_([A-Z_]+)/g)).map(
      (match) => healthConstants[`DIM_${match[1] ?? ""}`] ?? ""
    );
    expect(python).toEqual(["schedule", "cost", "quality"]);
    expect(tsConstArray(typesText("common.ts"), "BLOCKING_DIMENSION_CODES")).toEqual(python);
  });

  it("ҳолати ченак (`STATUS_*`-и `services_health`) бо `DIMENSION_STATUSES` мехонад", () => {
    const python = ["STATUS_GOOD", "STATUS_WARNING", "STATUS_CRITICAL", "STATUS_UNKNOWN"].map(
      (name) => healthConstants[name] ?? ""
    );
    expect(python).toEqual(["good", "warning", "critical", "unknown"]);
    expect(tsConstArray(typesText("common.ts"), "DIMENSION_STATUSES")).toEqual(python);
  });

  it("`services_kpi.STATUS_VALUES` бо `KPI_STATUSES` мехонад", () => {
    const python = pythonTupleRefs(KPI_SERVICE, "STATUS_VALUES", kpiConstants);
    expect(tsConstArray(typesText("common.ts"), "KPI_STATUSES")).toEqual(python);
  });

  it("`EXECUTIVE_PERMISSION_CODES` бо `EXECUTIVE_VIEW_PERMISSION_CODES` мехонад", () => {
    const python = pythonTuple(ENGINE, "EXECUTIVE_PERMISSION_CODES");
    expect(python).toHaveLength(9);
    expect(tsConstArray(typesText("common.ts"), "EXECUTIVE_VIEW_PERMISSION_CODES")).toEqual(
      python
    );
  });

  it("`PortfolioStatus` бо `PORTFOLIO_STATUSES` мехонад", () => {
    const python = textChoices(backendFile("models_portfolio.py"), "PortfolioStatus");
    expect(python).toEqual(["active", "paused", "completed", "archived"]);
    expect(tsConstArray(typesText("portfolio.ts"), "PORTFOLIO_STATUSES")).toEqual(python);
  });

  it("`SavedViewScope` бо `SAVED_VIEW_SCOPES` мехонад", () => {
    const python = textChoices(backendFile("models_foundation.py"), "SavedViewScope");
    expect(tsConstArray(typesText("savedView.ts"), "SAVED_VIEW_SCOPES")).toEqual(python);
  });

  it("`ExecutiveDateRange` бо `EXECUTIVE_DATE_RANGES` мехонад", () => {
    const python = textChoices(backendFile("models_foundation.py"), "ExecutiveDateRange");
    expect(tsConstArray(typesText("preferences.ts"), "EXECUTIVE_DATE_RANGES")).toEqual(python);
  });

  it("вазнҳои шиддат ва таъсир бо луғатҳои TS мехонанд (§27)", () => {
    expect(tsConstArray(typesText("dashboard.ts"), "EXECUTIVE_SEVERITIES")).toEqual(
      pythonDictKeys(DASHBOARDS, "SEVERITY_WEIGHTS")
    );
    expect(tsConstArray(typesText("dashboard.ts"), "EXECUTIVE_IMPACTS")).toEqual(
      pythonDictKeys(DASHBOARDS, "IMPACT_WEIGHTS")
    );
  });

  it("кодҳои `ACTION_RULES` бо `EXECUTIVE_ACTION_CODES` мехонанд (§26)", () => {
    const python = pythonCodeValues(DASHBOARDS, "ACTION_RULES: Final", "def _rule_applies");
    expect(python).toHaveLength(9);
    expect(tsConstArray(typesText("dashboard.ts"), "EXECUTIVE_ACTION_CODES")).toEqual(python);
  });

  it("кортҳои `_cards` бо `EXECUTIVE_CARD_CODES` мехонанд (§24)", () => {
    const python = pythonCodeValues(DASHBOARDS, "def _cards(", "return cards");
    expect(tsConstArray(typesText("dashboard.ts"), "EXECUTIVE_CARD_CODES")).toEqual(python);
  });

  it("бахшҳои `_SECTION_FIELDS` бо `EXECUTIVE_SECTION_CODES` мехонанд", () => {
    const python = pythonDictKeys(DASHBOARDS, "_SECTION_FIELDS");
    expect(python).toEqual([
      "finance",
      "progress",
      "schedule",
      "quality",
      "procurement",
      "sales",
      "workforce",
      "customers",
    ]);
    expect(tsConstArray(typesText("project.ts"), "EXECUTIVE_SECTION_CODES")).toEqual(python);
  });

  it("ҳудуди муқоиса ва ҳадди рӯйхат бо backend мехонанд", () => {
    expect(DASHBOARDS).toContain("COMPARE_MIN: Final = 2");
    expect(DASHBOARDS).toContain("COMPARE_MAX: Final = 10");
    expect(DASHBOARDS).toContain("MAX_ACTION_ITEMS: Final = 50");
    const common = typesText("common.ts");
    expect(common).toContain("export const EXECUTIVE_COMPARE_MIN = 2;");
    expect(common).toContain("export const EXECUTIVE_COMPARE_MAX = 10;");
    expect(common).toContain("export const EXECUTIVE_MAX_ACTION_ITEMS = 50;");
  });
});

describe("executive contract: маскаи иҷозат (§107)", () => {
  it.each(ROW_FIELD_GROUPS)(
    "%s == %s (майдонҳо)",
    (permission, tsInterface) => {
      expect(interfaceKeys(ALL_TYPES, tsInterface).sort()).toEqual(rowFieldGroup(permission).sort());
    }
  );

  it.each(ROW_FIELD_GROUPS)(
    "%s :: ҳар майдони %s дар TS ИХТИЁРӢ аст",
    (permission, tsInterface) => {
      // Ҳатмӣ будани як майдон маънои онро дошт, ки саҳифа онро бе санҷиш
      // мехонад ва `undefined`-ро ҳамчун «сифр» нишон медиҳад.
      const required = rowFieldGroup(permission).filter(
        (field) => !isOptionalInTs(tsInterface, field)
      );
      expect(required).toEqual([]);
    }
  );

  it("`_ROW_ALWAYS_VISIBLE` бо `ExecutiveProjectIdentity` мехонад", () => {
    const python = pythonStringLiterals(ENGINE, "_ROW_ALWAYS_VISIBLE").sort();
    expect(interfaceKeys(ALL_TYPES, "ExecutiveProjectIdentity").sort()).toEqual(python);
  });

  it("`ExecutiveProjectRow` маҳз ҳамаи майдонҳои сатри backend-ро дорад", () => {
    const python = new Set<string>([
      ...pythonStringLiterals(ENGINE, "_ROW_ALWAYS_VISIBLE"),
      ...ROW_FIELD_GROUPS.flatMap(([permission]) => rowFieldGroup(permission)),
    ]);
    expect(interfaceKeys(ALL_TYPES, "ExecutiveProjectRow").sort()).toEqual(
      [...python].sort()
    );
  });

  it("ҳар майдони `_SECTION_FIELDS` дар `ExecutiveProjectRow` мавҷуд аст", () => {
    // Бахши тафсилот аз ҲАМОН сатр сохта мешавад; майдони бегона дар он
    // маънои «ҷадвали холии сутуни номаълум»-ро дошт.
    const anchor = DASHBOARDS.indexOf("_SECTION_FIELDS: Final");
    const block = DASHBOARDS.slice(anchor, DASHBOARDS.indexOf("\n}", anchor));
    const fields = Array.from(block.matchAll(/^\s{8}"([a-z_]+)",/gm)).map(
      (match) => match[1] ?? ""
    );
    expect(fields.length).toBeGreaterThan(50);
    const known = new Set(interfaceKeys(ALL_TYPES, "ExecutiveProjectRow"));
    expect(fields.filter((field) => !known.has(field))).toEqual([]);
  });

  it("`ExecutiveTotals` ҳамаи майдонҳои ҷамъшавандаро дорад", () => {
    const python = [
      ...pythonTuple(ENGINE, "_SUM_MONEY_FIELDS"),
      ...pythonTuple(ENGINE, "_SUM_COUNT_FIELDS"),
      // Ҳосилавӣ — `company_totals` онҳоро баъд аз ҷамъ мегузорад.
      "variance_percent",
      "margin_percent",
      "milestone_on_time_rate",
      "inspection_pass_rate",
      "sell_through_rate",
      "collection_rate",
      "projects",
      "projects_at_risk",
    ];
    expect(interfaceKeys(ALL_TYPES, "ExecutiveTotals").sort()).toEqual([...new Set(python)].sort());
  });

  it("`projects` ва `projects_at_risk` дар `ExecutiveTotals` ҲАТМӢ мебошанд", () => {
    // Онҳо ҳеҷ гоҳ маск намешаванд (`company_totals` онҳоро ҳамеша мегузорад).
    expect(isOptionalInTs("ExecutiveTotals", "projects")).toBe(false);
    expect(isOptionalInTs("ExecutiveTotals", "projects_at_risk")).toBe(false);
  });
});

describe("executive contract: кодҳои хато", () => {
  // Блоки Phase 10 ОХИРИН аст, бинобар ин лангари анҷом сарлавҳаи луғати
  // статусҳост.
  const python = pythonEnumValues(
    commonApiFile("errors.py"),
    "# --- Phase 10: executive control center",
    "# Default HTTP status per code"
  );

  it("блоки Phase 10-и `errors.py` маҳз ҳамин 17 кодро дорад", () => {
    expect(python).toEqual([...EXECUTIVE_ERROR_CODES]);
  });

  it("`EXECUTIVE_DOMAIN_ERROR_CODES` бо backend як ба як мехонад", () => {
    expect(tsConstArray(typesText("common.ts"), "EXECUTIVE_DOMAIN_ERROR_CODES")).toEqual([
      ...EXECUTIVE_ERROR_CODES,
    ]);
  });

  it("ҳар коди Phase 10 дар `DEFAULT_HTTP_STATUS` статуси худро дорад", () => {
    const errors = commonApiFile("errors.py");
    const missing = EXECUTIVE_ERROR_CODES.filter(
      (code) => !errors.includes(`ErrorCode.${code.toUpperCase()}:`)
    );
    expect(missing).toEqual([]);
  });
});

describe("executive contract: роҳҳо", () => {
  const urls = backendFile("urls.py");
  const prefixes = routerPrefixes(urls);
  const actions = actionSegments(...ALL_VIEWS);
  const dashboardPaths = urlPatternPaths(
    backendFile("views_dashboard.py"),
    "EXECUTIVE_DASHBOARD_URLPATTERNS"
  );
  const urlsPaths = declaredPaths(urls);

  it("ҳар префикси router, ки клиент истифода мебарад, сабт шудааст", () => {
    expect(USED_ROUTER_PREFIXES.filter((prefix) => !prefixes.includes(prefix))).toEqual([]);
  });

  it("ҳеҷ префикси router бе соҳиб намемонад", () => {
    // Ҳар префикс ё ба ин мавҷ тааллуқ дорад, ё ба мавҷи ошкоро номбаршуда.
    const known = new Set([...USED_ROUTER_PREFIXES, ...OTHER_WAVE_ROUTER_PREFIXES]);
    expect(prefixes.filter((prefix) => !known.has(prefix))).toEqual([]);
  });

  it("префикси мавҷи дигар дар клиенти ин мавҷ ҷой надорад", () => {
    // Ҳимояи баръакс: агар касе `risks/`-ро ба ин домен часпонад, сарҳади
    // мавҷҳо мешиканад ва ду клиент як роҳро идора мекунанд.
    const client = CLIENT_FILES.map((name) => clientFile(name)).join("\n");
    expect(
      OTHER_WAVE_ROUTER_PREFIXES.filter((prefix) => client.includes(`}${prefix}/`))
    ).toEqual([]);
  });

  it("ҳар action-и клиент дар ягон viewset вуҷуд дорад", () => {
    expect(USED_ACTIONS.filter((action) => !actions.includes(action))).toEqual([]);
  });

  it("ҳеҷ action-и backend бе методи клиент намемонад", () => {
    expect(actions.filter((action) => !USED_ACTIONS.includes(action))).toEqual([]);
  });

  it("роҳҳои СОБИТ ПЕШ аз `router.urls` дохил мешаванд", () => {
    // Дарси Phase 4/5: вагарна `DefaultRouter` калимаи `dashboard`/`values`-ро
    // ҳамчун `pk` мегирад ва саҳифа 404 мешавад.
    const preferencesAt = urls.indexOf('path("preferences/"');
    const dashboardAt = urls.indexOf("*EXECUTIVE_DASHBOARD_URLPATTERNS");
    const overrideAt = urls.indexOf('"projects/<uuid:project_id>/health-override/"');
    const routerAt = urls.indexOf("*router.urls");
    expect(Math.min(preferencesAt, dashboardAt, overrideAt)).toBeGreaterThan(-1);
    expect(Math.max(preferencesAt, dashboardAt, overrideAt)).toBeLessThan(routerAt);
  });

  it("`projects/compare/` ПЕШ аз `projects/<uuid:project_id>/` меистад", () => {
    // Дар ҳолати иваз шудани навъи роҳ (`uuid` -> `str`) тартиби нодуруст
    // «compare»-ро ҳамчун ID мехонд ва муқоиса 404 мешуд.
    expect(dashboardPaths.indexOf("projects/compare/")).toBeLessThan(
      dashboardPaths.indexOf("projects/<uuid:project_id>/")
    );
  });

  it("ҳашт роҳи собити мизи корӣ ҳамон роҳҳое мебошанд, ки клиент даъват мекунад", () => {
    expect(dashboardPaths).toEqual([
      "dashboard/",
      "dashboard/action-required/",
      "projects/compare/",
      "projects/",
      "projects/<uuid:project_id>/",
      "projects/<uuid:project_id>/kpis/",
      "portfolios/<uuid:portfolio_id>/kpis/",
      "kpis/values/",
    ]);

    const client = `${clientFile("dashboard.ts")}\n${clientFile("kpis.ts")}`;
    expect(client).toContain("${EXECUTIVE_ROOT}dashboard/`");
    expect(client).toContain("${EXECUTIVE_ROOT}dashboard/action-required/`");
    expect(client).toContain("${EXECUTIVE_ROOT}projects/compare/`");
    expect(client).toContain("${EXECUTIVE_ROOT}projects/`");
    expect(client).toContain("${EXECUTIVE_ROOT}projects/${projectId}/`");
    expect(client).toContain("${EXECUTIVE_ROOT}projects/${projectId}/kpis/`");
    expect(client).toContain("${EXECUTIVE_ROOT}portfolios/${portfolioId}/kpis/`");
    expect(client).toContain("${EXECUTIVE_ROOT}kpis/values/`");
  });

  it("`preferences/` ва `health-override/` дар клиент ҲАМОН роҳро доранд", () => {
    expect(urlsPaths).toContain("preferences/");
    expect(urlsPaths).toContain("projects/<uuid:project_id>/health-override/");
    expect(clientFile("settings.ts")).toContain('`${EXECUTIVE_ROOT}preferences/`');
    expect(clientFile("dashboard.ts")).toContain(
      "${EXECUTIVE_ROOT}projects/${projectId}/health-override/`"
    );
  });

  it("`preferences/` ва `health-override/` бо `PUT` мераванд, на `PATCH`", () => {
    // Backend барои ин ду захира `patch` ЭЪЛОН НАМЕКУНАД — `PATCH` 405 мегирад.
    expect(backendFile("views_foundation.py")).toContain('"PUT": VIEW_PERMISSION');
    expect(backendFile("urls.py")).toContain('{"get": "retrieve", "put": "update", "delete": "destroy"}');
    expect(clientFile("settings.ts")).toContain("http.put<ExecutivePreference>");
    expect(clientFile("dashboard.ts")).toContain("http.put<ExecutiveHealthOverrideEnvelope>");
    expect(clientFile("http.ts")).toContain("put<T>(path: string, body: unknown): Promise<T>;");
  });

  it("ҳеҷ сегменти ИХТИРОЪШУДА дар клиент нест", () => {
    const known = new Set<string>(["executive"]);
    for (const prefix of prefixes) known.add(prefix);
    for (const action of actions) {
      for (const piece of action.split("/")) {
        if (piece.length > 0 && piece !== "*") known.add(piece);
      }
    }
    for (const segment of fixedPathSegments(...dashboardPaths, ...urlsPaths)) known.add(segment);

    const invented = new Set<string>();
    for (const name of CLIENT_FILES) {
      for (const segment of clientPathSegments(clientFile(name))) {
        if (!known.has(segment)) invented.add(`${name}: ${segment}`);
      }
    }
    expect([...invented]).toEqual([]);
  });
});

describe("executive contract: реестри KPI", () => {
  /** Ҳамаи кодҳои реестр бо тартиби эълон. */
  const codes = Array.from(REGISTRY.matchAll(/^\s{4}_kpi\(\s*\n?\s*"([a-z_.]+)"/gm)).map(
    (match) => match[1] ?? ""
  );

  it("реестр 53 KPI дар 13 домен дорад", () => {
    expect(codes.length).toBe(53);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("ҳар коди KPI шакли `<домен>.<ном>`-ро дорад", () => {
    const domains = new Set(Object.values(pythonClassConstantMap(REGISTRY, "KPIDomain")));
    const wrong = codes.filter((code) => !domains.has(code.split(".")[0] ?? ""));
    expect(wrong).toEqual([]);
  });

  it("`name_key`/`description_key` аз рӯи ҚОИДА сохта мешаванд, на дастӣ", () => {
    // Калиди дастнависи хато ба frontend мерафт ва роҳбар матни хомро медид.
    expect(REGISTRY).toContain('name_key=f"executive.kpi.{code}.name"');
    expect(REGISTRY).toContain('description_key=f"executive.kpi.{code}.description"');
  });

  it("`reason_key`-и саломатӣ шакли `executive.health.<ченак>.<сабаб>` дорад", () => {
    expect(HEALTH).toContain('reason_key": f"executive.health.{code}.{reason_key}"');
  });

  it("`reason_key`-и масъала шакли `executive.action.<код>` дорад", () => {
    expect(DASHBOARDS).toContain('"reason_key": f"executive.action.{rule[\'code\']}"');
  });
});
