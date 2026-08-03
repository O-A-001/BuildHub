// ТЕСТИ ҚАРОРДОД: саҳифаҳои нақша ва BACKEND як шаклро мебинанд.
//
// *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД (дарси Phase 4.5) ***
// Дар Phase 4.5 ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард: frontend майдони `filters`-ро ҳамчун ВАРИАНТҲОи филтр мехонд, вале
// backend дар он филтрҳои ТАТБИҚШУДАро мегузошт, ва номҳо мувофиқ набуданд
// (`slug` бар зидди `public_slug`). Сабаб: ҳар тараф fixture-и ШАКЛИ ХУДРО
// истифода мебурд ва ҳеҷ гейт онҳоро бо ҳам намесанҷид.
//
// *** СЕ КУНҶ ***
// Ҳар рӯйхати поён ЛИТЕРАЛИ МУСТАҚИЛ аст — бо даст навишта шудааст ва аз ҳеҷ
// код ҳосил намешавад. Тест онро ДУ бор истифода мебарад:
//   1. литерал == майдонҳои serializer-и ВОҚЕИИ Python -> тағйири backend
//      тестро сурх мекунад;
//   2. литерал == калидҳои типи TypeScript, ки саҳифа истифода мебарад ->
//      drift-и frontend тестро сурх мекунад.
// Муқоисаи ду тарафи КОД кофӣ НЕСТ: ду нусхаи нодуруст бо ҳам мувофиқ мемонанд.
//
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро, бе import), бинобар ин
// тест дар CI-и frontend бе backend низ кор мекунад.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const read = (relative: string): string =>
  readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8");

const ROOT = "../../../../../../../..";
const backend = (name: string): string => read(`${ROOT}/backend/apps/construction/${name}`);
const types = (name: string): string => read(`${ROOT}/frontend/packages/types/src/construction/${name}`);
const apiClient = (name: string): string =>
  read(`${ROOT}/frontend/packages/api-client/src/construction/${name}`);

const SERIALIZERS_WBS = backend("serializers_wbs.py");
const SERIALIZERS_SCHEDULE = backend("serializers_schedule.py");
const URLS = backend("urls.py");
const VIEWS_SCHEDULE = backend("views_schedule.py");

const TYPES_WBS = types("wbs.ts");
const TYPES_SCHEDULE = types("schedule.ts");

const CLIENT_WBS = apiClient("wbs.ts");
const CLIENT_SCHEDULE = apiClient("schedule.ts");

const SEAM = read("../api.ts");

// --- хонандаҳои сода --------------------------------------------------------

/**
 * Бадани як синфи Python.
 *
 * *** ЧАРО САНҶИШИ ФОСИЛА ЛОЗИМ АСТ ***
 * `NodeType` ва `Status` синфҳои ДОХИЛИИ `WorkBreakdownNode` мебошанд. Ҷустуҷӯи
 * содаи «то сатри навбатии `class` дар сутуни 0» бадани `NodeType`-ро то охири
 * `Status` мекашид ва тест ҳар ду enum-ро ҳамчун ЯК рӯйхат мегирифт — яъне
 * ҳамеша сурх мешуд, ҳатто вақте код дуруст буд.
 */
function pythonClassBody(source: string, className: string): string {
  const lines = source.split("\n");
  const startIndex = lines.findIndex((line) => line.includes(`class ${className}(`));
  if (startIndex === -1) throw new Error(`Синфи "${className}" дар backend ёфт нашуд.`);
  const indent = (lines[startIndex] ?? "").search(/\S/);
  const body: string[] = [];
  for (let index = startIndex + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (line.trim() !== "" && line.search(/\S/) <= indent) break;
    body.push(line);
  }
  return body.join("\n");
}

/** `Meta.fields = [...]` ҳамчун рӯйхати ном. */
function metaFields(source: string, className: string): string[] {
  const body = pythonClassBody(source, className);
  const match = /fields\s*=\s*\[([\s\S]*?)\]/.exec(body);
  if (match === null) throw new Error(`"${className}" рӯйхати \`fields\` надорад.`);
  return [...(match[1] ?? "").matchAll(/"([^"]+)"/g)].map((item) => item[1] ?? "");
}

/**
 * Майдонҳои ЭЪЛОНШУДАи як serializer.
 *
 * На танҳо `serializers.X(`: домени сохтмон майдонҳои худро низ дорад
 * (`TenantPrimaryKeyRelatedField`, `UserNameField`). Регексаи танги
 * «`serializers.`» маҳз `node`, `predecessor` ва `successor`-ро гум мекард —
 * яъне ҳамон майдонҳое, ки бе онҳо форма умуман кор намекунад.
 */
function declaredFields(source: string, className: string): string[] {
  const body = pythonClassBody(source, className);
  return [
    ...body.matchAll(/^\s{4}([a-z_][a-z0-9_]*)\s*=\s*(?:serializers\.\w+|\w*Field)\(/gm),
  ].map((item) => item[1] ?? "");
}

/** Калидҳои сатҳи БОЛОИИ як `interface`/`type` -и TypeScript. */
function tsKeys(source: string, name: string): string[] {
  const pattern = new RegExp(`(?:interface|type)\\s+${name}\\b[^{]*\\{`, "m");
  const match = pattern.exec(source);
  if (match === null) throw new Error(`Типи "${name}" ёфт нашуд.`);
  const from = (match.index ?? 0) + match[0].length;
  let depth = 1;
  let index = from;
  while (index < source.length && depth > 0) {
    const char = source[index];
    if (char === "{") depth += 1;
    else if (char === "}") depth -= 1;
    index += 1;
  }
  const body = source.slice(from, index - 1);
  return [...body.matchAll(/^\s{2}([a-z_][A-Za-z0-9_]*)\??:/gm)].map((item) => item[1] ?? "");
}

/** Қиматҳои як массиви `as const` дар TypeScript. */
function tsConstArray(source: string, name: string): string[] {
  const pattern = new RegExp(`const\\s+${name}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as const`, "m");
  const match = pattern.exec(source);
  if (match === null) throw new Error(`Массиви "${name}" ёфт нашуд.`);
  return [...(match[1] ?? "").matchAll(/"([^"]+)"/g)].map((item) => item[1] ?? "");
}

/** `TextChoices` -и Python ҳамчун рӯйхати ҚИМАТ. */
function textChoices(source: string, className: string): string[] {
  const body = pythonClassBody(source, className);
  return [...body.matchAll(/^\s{8}[A-Z_]+\s*=\s*"([^"]+)"/gm)].map((item) => item[1] ?? "");
}

const sorted = (values: readonly string[]): string[] => [...values].sort();

// =============================================================================
// 1. Гиреҳи WBS
// =============================================================================
/** ЛИТЕРАЛИ МУСТАҚИЛ: `WbsNodeSerializer.Meta.fields`. */
const WBS_NODE_FIELDS = [
  "id",
  "project",
  "stage",
  "parent",
  "path",
  "depth",
  "ancestor_ids",
  "node_type",
  "code",
  "name",
  "description",
  "sort_order",
  "status",
  "weight",
  "responsible_user",
  "responsible_user_name",
  "archived_at",
  "created_by",
  "updated_by",
  "created_at",
  "updated_at",
  "row_version",
] as const;

describe("гиреҳи WBS", () => {
  it("майдонҳои serializer-и backend бо литерал мувофиқанд", () => {
    expect(sorted(metaFields(SERIALIZERS_WBS, "WbsNodeSerializer"))).toEqual(
      sorted(WBS_NODE_FIELDS)
    );
  });

  it("типи `WbsNode` ҳамон майдонҳоро дорад", () => {
    expect(sorted(tsKeys(TYPES_WBS, "WbsNode"))).toEqual(sorted(WBS_NODE_FIELDS));
  });

  // Дарахт БЕ ин ду майдон умуман сохта намешавад.
  it("`parent` ва `ancestor_ids` — калидҳои сохтани дарахт — мавҷуданд", () => {
    expect(WBS_NODE_FIELDS).toContain("parent");
    expect(WBS_NODE_FIELDS).toContain("ancestor_ids");
  });

  it("`row_version` ҳаст — бе он `expected_version` гирифта намешавад", () => {
    expect(WBS_NODE_FIELDS).toContain("row_version");
  });
});

// =============================================================================
// 2. Mutation-ҳои WBS
// =============================================================================
const WBS_UPDATE_FIELDS = [
  "stage",
  "node_type",
  "code",
  "name",
  "description",
  "sort_order",
  "weight",
  "responsible_user",
  "expected_version",
] as const;

const WBS_MOVE_FIELDS = ["new_parent", "reason", "expected_version"] as const;
const WBS_STATUS_FIELDS = ["to_status", "reason", "expected_version"] as const;
const WBS_ARCHIVE_FIELDS = ["reason", "expected_version"] as const;
const WBS_REORDER_FIELDS = ["parent", "ordered_ids"] as const;

describe("mutation-ҳои WBS", () => {
  it("`WbsNodeUpdateSerializer` бо литерал мувофиқ аст", () => {
    expect(sorted(declaredFields(SERIALIZERS_WBS, "WbsNodeUpdateSerializer"))).toEqual(
      sorted(WBS_UPDATE_FIELDS)
    );
    expect(sorted(tsKeys(TYPES_WBS, "WbsNodeUpdateBody"))).toEqual(
      sorted(WBS_UPDATE_FIELDS.filter((field) => field !== "expected_version"))
    );
  });

  // *** ҚОИДАИ ДОМЕН, НА СЛУЧАЙНОСТ ***
  // `parent` ва `status` дар PATCH НЕСТанд: кӯчонидан ва ивази ҳолат амалҳои
  // алоҳидаанд, зеро ҳар кадоми онҳо қоидаи худро дорад. Агар backend онҳоро
  // илова кунад, форма бояд аз нав дида шавад — ин тест маҳз ҳамон лаҳзаро
  // мегирад.
  it("PATCH ҳеҷ гоҳ `parent` ё `status` намегирад", () => {
    const fields = declaredFields(SERIALIZERS_WBS, "WbsNodeUpdateSerializer");
    expect(fields).not.toContain("parent");
    expect(fields).not.toContain("status");
  });

  it("`WbsMoveSerializer` бо литерал мувофиқ аст", () => {
    expect(sorted(declaredFields(SERIALIZERS_WBS, "WbsMoveSerializer"))).toEqual(
      sorted(WBS_MOVE_FIELDS)
    );
  });

  it("`WbsStatusSerializer` бо литерал мувофиқ аст", () => {
    expect(sorted(declaredFields(SERIALIZERS_WBS, "WbsStatusSerializer"))).toEqual(
      sorted(WBS_STATUS_FIELDS)
    );
  });

  it("`WbsArchiveSerializer` бо литерал мувофиқ аст", () => {
    expect(sorted(declaredFields(SERIALIZERS_WBS, "WbsArchiveSerializer"))).toEqual(
      sorted(WBS_ARCHIVE_FIELDS)
    );
  });

  // `reorder` `expected_version` НАДОРАД — ҳимоя дар худи service аст (рӯйхат
  // бояд МАҲЗ ҳамаи фарзандони фаъол бошад). Агар саҳифа версия мефиристод,
  // сервер 400 медод.
  it("`WbsReorderSerializer` версия ТАЛАБ НАМЕКУНАД", () => {
    expect(sorted(declaredFields(SERIALIZERS_WBS, "WbsReorderSerializer"))).toEqual(
      sorted(WBS_REORDER_FIELDS)
    );
    expect(WBS_REORDER_FIELDS).not.toContain("expected_version");
  });
});

// =============================================================================
// 3. Enum-ҳо
// =============================================================================
describe("enum-ҳои WBS", () => {
  it("`WBS_NODE_STATUSES` бо `WorkBreakdownNode.Status` мувофиқ аст", () => {
    expect(sorted(tsConstArray(TYPES_WBS, "WBS_NODE_STATUSES"))).toEqual(
      sorted(textChoices(backend("models.py"), "Status"))
    );
  });

  it("`WBS_NODE_TYPES` бо `WorkBreakdownNode.NodeType` мувофиқ аст", () => {
    expect(sorted(tsConstArray(TYPES_WBS, "WBS_NODE_TYPES"))).toEqual(
      sorted(textChoices(backend("models.py"), "NodeType"))
    );
  });
});

// =============================================================================
// 4. Сатри ҷадвал
// =============================================================================
const SCHEDULE_ENTRY_FIELDS = [
  "id",
  "schedule",
  "node",
  "node_code",
  "node_name",
  "planned_start",
  "planned_end",
  "actual_start",
  "actual_end",
  "forecast_end",
  "deadline",
  "duration_days",
  "created_at",
  "updated_at",
  "row_version",
] as const;

const ENTRY_DATE_FIELDS = [
  "planned_start",
  "planned_end",
  "actual_start",
  "actual_end",
  "forecast_end",
  "deadline",
] as const;

describe("сатри ҷадвал", () => {
  it("майдонҳои `ScheduleEntrySerializer` бо литерал мувофиқанд", () => {
    expect(sorted(metaFields(SERIALIZERS_SCHEDULE, "ScheduleEntrySerializer"))).toEqual(
      sorted(SCHEDULE_ENTRY_FIELDS)
    );
    expect(sorted(tsKeys(TYPES_SCHEDULE, "ScheduleEntry"))).toEqual(sorted(SCHEDULE_ENTRY_FIELDS));
  });

  it("формаи сохтан МАҲЗ ҳамон шаш санаро мегирад + `node`", () => {
    expect(sorted(declaredFields(SERIALIZERS_SCHEDULE, "ScheduleEntryCreateSerializer"))).toEqual(
      sorted([...ENTRY_DATE_FIELDS, "node"])
    );
  });

  it("формаи таҳрир `node`-ро НАМЕГИРАД — гиреҳ пас аз сохтан иваз намешавад", () => {
    const fields = declaredFields(SERIALIZERS_SCHEDULE, "ScheduleEntryUpdateSerializer");
    expect(sorted(fields)).toEqual(sorted(ENTRY_DATE_FIELDS));
    expect(fields).not.toContain("node");
  });

  // `duration_days` аз ТАҚВИМИ КОРӢ ҳисоб мешавад — форма набояд онро дошта
  // бошад, вагарна корбар фикр мекард, ки онро иваз карда метавонад.
  it("`duration_days` таҳриршаванда НЕСТ", () => {
    expect(declaredFields(SERIALIZERS_SCHEDULE, "ScheduleEntryUpdateSerializer")).not.toContain(
      "duration_days"
    );
    expect(SCHEDULE_ENTRY_FIELDS).toContain("duration_days");
  });
});

// =============================================================================
// 5. Critical path ва baseline
// =============================================================================
const CRITICAL_PATH_NODE_FIELDS = [
  "node_id",
  "code",
  "name",
  "duration_days",
  "early_start",
  "early_finish",
  "late_start",
  "late_finish",
  "total_float_days",
  "is_critical",
  "is_near_critical",
  "is_blocked",
  "blocked_by",
  "deadline",
  "is_late",
  "days_late",
] as const;

const BASELINE_COMPARE_ROW_FIELDS = [
  "node_id",
  "node_code",
  "node_name",
  "baseline_start",
  "baseline_end",
  "current_start",
  "current_end",
  "start_variance_days",
  "finish_variance_days",
  "status",
] as const;

describe("critical path ва baseline", () => {
  it("`CriticalPathNodeSerializer` бо литерал мувофиқ аст", () => {
    expect(sorted(declaredFields(SERIALIZERS_SCHEDULE, "CriticalPathNodeSerializer"))).toEqual(
      sorted(CRITICAL_PATH_NODE_FIELDS)
    );
    expect(sorted(tsKeys(TYPES_SCHEDULE, "CriticalPathNode"))).toEqual(
      sorted(CRITICAL_PATH_NODE_FIELDS)
    );
  });

  // *** КАЛИДИ ПАЙВАСТ ***
  // `node_id` (гиреҳ), на `id` (сатри ҷадвал). Пайвасти нодуруст ҷадвали
  // «ҳама on_track» месохт — бе ягон хато ва бе ягон тести сурх.
  it("critical path бо `node_id` пайваст мешавад, на бо `id`", () => {
    expect(CRITICAL_PATH_NODE_FIELDS).toContain("node_id");
    expect(CRITICAL_PATH_NODE_FIELDS as readonly string[]).not.toContain("id");
    expect(BASELINE_COMPARE_ROW_FIELDS).toContain("node_id");
  });

  it("`BaselineCompareRowSerializer` бо литерал мувофиқ аст", () => {
    expect(sorted(declaredFields(SERIALIZERS_SCHEDULE, "BaselineCompareRowSerializer"))).toEqual(
      sorted(BASELINE_COMPARE_ROW_FIELDS)
    );
    expect(sorted(tsKeys(TYPES_SCHEDULE, "BaselineCompareRow"))).toEqual(
      sorted(BASELINE_COMPARE_ROW_FIELDS)
    );
  });

  it("гирифтани baseline `reason`-и ҲАТМӢ ва парчами `supersede` дорад", () => {
    const fields = declaredFields(SERIALIZERS_SCHEDULE, "ScheduleBaselineCaptureSerializer");
    expect(sorted(fields)).toEqual(sorted(["name", "reason", "supersede"]));
    // `expected_version` аз `ExpectedVersionMixin` меояд ва дар бадани синф
    // эълон намешавад — вале ба дархост ҲАТМИСТ.
    expect(SERIALIZERS_SCHEDULE).toContain(
      "class ScheduleBaselineCaptureSerializer(ExpectedVersionMixin)"
    );
  });
});

// =============================================================================
// 6. Вобастагӣ ва marra
// =============================================================================
describe("вобастагӣ ва marra", () => {
  it("`TaskDependencyCreateSerializer` бо литерал мувофиқ аст", () => {
    expect(sorted(declaredFields(SERIALIZERS_SCHEDULE, "TaskDependencyCreateSerializer"))).toEqual(
      sorted(["predecessor", "successor", "dependency_type", "lag_days", "notes"])
    );
  });

  // `expected_version` ин ҷо версияи ГРАФ аст. Агар mixin гум шавад, ду
  // нақшакаш метавонанд ҳамзамон давра созанд.
  it("сохтани вобастагӣ версияи ГРАФро талаб мекунад", () => {
    expect(SERIALIZERS_SCHEDULE).toContain(
      "class TaskDependencyCreateSerializer(ExpectedVersionMixin)"
    );
  });

  it("формаи marra `status` НАДОРАД — ҳолат танҳо аз `change-status/`", () => {
    const fields = metaFields(SERIALIZERS_SCHEDULE, "ConstructionMilestoneWriteSerializer");
    expect(sorted(fields)).toEqual(
      sorted(["node", "code", "name", "description", "planned_date", "owner", "is_critical", "evidence"])
    );
    expect(fields).not.toContain("status");
  });

  // Матритсаи гузариш дар service аст; UI онро ҲЕҶ ГОҲ ҳисоб намекунад.
  it("`ConstructionMilestoneSerializer` `allowed_transitions` медиҳад", () => {
    expect(metaFields(SERIALIZERS_SCHEDULE, "ConstructionMilestoneSerializer")).toContain(
      "allowed_transitions"
    );
    expect(tsKeys(TYPES_SCHEDULE, "ConstructionMilestone")).toContain("allowed_transitions");
  });

  it("`MilestoneStatusChangeSerializer` `actual_date`-ро қабул мекунад", () => {
    expect(sorted(declaredFields(SERIALIZERS_SCHEDULE, "MilestoneStatusChangeSerializer"))).toEqual(
      sorted(["to_status", "reason", "actual_date"])
    );
  });
});

// =============================================================================
// 7. Шаблон
// =============================================================================
describe("шаблони WBS", () => {
  it("`WbsTemplateApplySerializer` бо литерал мувофиқ аст", () => {
    expect(sorted(declaredFields(SERIALIZERS_WBS, "WbsTemplateApplySerializer"))).toEqual(
      sorted(["project", "parent", "stage", "dry_run", "idempotency_key"])
    );
  });

  // *** ПЕШФАРЗИ БЕХАТАР ***
  // Татбиқ амали БЕБОЗГАШТ аст. Агар backend пешфарзро ба `False` иваз кунад,
  // диалоги «пешнамоиш» ногаҳон дарахти воқеӣ месохт.
  it("`dry_run` дар backend ПЕШФАРЗ `True` аст", () => {
    expect(pythonClassBody(SERIALIZERS_WBS, "WbsTemplateApplySerializer")).toMatch(
      /dry_run\s*=\s*serializers\.BooleanField\(default=True\)/
    );
  });

  it("натиҷаи татбиқ `already_applied` ва `renamed_codes` дорад", () => {
    const fields = declaredFields(SERIALIZERS_WBS, "WbsTemplateApplyResultSerializer");
    expect(fields).toContain("already_applied");
    expect(fields).toContain("renamed_codes");
    expect(fields).toContain("created_count");
  });
});

// =============================================================================
// 8. Роҳҳо ва дарзи API
// =============================================================================
describe("роҳҳои backend", () => {
  it("дарахти лоиҳа ва тартиб дар роҳҳои СОБИТ мебошанд", () => {
    expect(URLS).toContain('"projects/<uuid:project_id>/wbs/"');
    expect(URLS).toContain('"projects/<uuid:project_id>/wbs/reorder/"');
  });

  // Тартиб дар `SCHEDULE_URLPATTERNS` муҳим аст: сегменти СОБИТ ПЕШ аз роҳи
  // параметрдор — вагарна `critical-path` ҳамчун `pk` гирифта мешавад (маҳз
  // камбудии `filter-options`-и Phase 4).
  it("сегментҳои собити ҷадвал пеш аз роҳҳои параметрдор меистанд", () => {
    const criticalPath = VIEWS_SCHEDULE.indexOf("schedule/critical-path/");
    const entryDetail = VIEWS_SCHEDULE.indexOf("schedule/entries/<uuid:pk>/");
    const entryList = VIEWS_SCHEDULE.indexOf('f"{_PROJECT}schedule/entries/"');
    const scheduleDetail = VIEWS_SCHEDULE.indexOf('f"{_PROJECT}schedule/"');
    expect(criticalPath).toBeGreaterThan(-1);
    expect(criticalPath).toBeLessThan(entryDetail);
    expect(entryDetail).toBeLessThan(entryList);
    expect(entryList).toBeLessThan(scheduleDetail);
  });

  // Муқоисаи baseline `POST` аст, на `GET` — ҳисоб тамоми дарахтро мехонад ва
  // backend онро аз кэши браузер/proxy берун гузоштааст.
  it("муқоисаи baseline тавассути POST меравад", () => {
    expect(VIEWS_SCHEDULE).toContain('{"post": "compare"}');
    expect(CLIENT_SCHEDULE).toMatch(/compare\([\s\S]*?http\.post</);
  });

  it("ивази ҳолати гиреҳ роҳи `status/` дорад, на `change-status/`", () => {
    expect(SERIALIZERS_WBS).toContain("class WbsStatusSerializer");
    expect(CLIENT_WBS).toContain("/status/");
    expect(CLIENT_WBS).not.toContain("wbs/${id}/change-status/");
  });
});

describe("дарзи `ConstructionPlanApi`", () => {
  // *** ЧАРО ИН ЛОЗИМ АСТ ***
  // Саҳифаҳо ба interface-и танги `plan/api.ts` вобастаанд, зеро
  // `client.construction` ҳанӯз дар `ApiClient` сабт нашудааст. Агар ном ё
  // имзои методи ВОҚЕӢ фарқ кунад, дар браузер `undefined is not a function`
  // мебарояд — TypeScript инро намебинад. Ин тест ҳар методро дар файли
  // ВОҚЕИИ пакет меҷӯяд.
  const WBS_METHODS = [
    "listForProject",
    "create",
    "update",
    "move",
    "changeStatus",
    "archive",
    "reorder",
  ] as const;

  const SCHEDULE_METHODS = [
    "criticalPath",
    "listEntries",
    "createEntry",
    "updateEntry",
    "deleteEntry",
  ] as const;

  it("ҳар методи WBS дар пакети api-client вуҷуд дорад", () => {
    for (const method of WBS_METHODS) {
      expect(CLIENT_WBS, `метод "${method}"`).toMatch(new RegExp(`\\n\\s{4}${method}\\(`));
      expect(SEAM, `метод "${method}"`).toMatch(new RegExp(`\\n\\s{2}${method}\\(`));
    }
  });

  it("ҳар методи ҷадвал дар пакети api-client вуҷуд дорад", () => {
    for (const method of SCHEDULE_METHODS) {
      expect(CLIENT_SCHEDULE, `метод "${method}"`).toMatch(new RegExp(`\\n\\s{4}${method}\\(`));
      expect(SEAM, `метод "${method}"`).toMatch(new RegExp(`\\n\\s{2}${method}\\(`));
    }
  });

  it("домен-ҳои дарз ҳамонанд, ки `createConstructionApi` месозад", () => {
    const composition = apiClient("index.ts");
    for (const domain of ["wbs", "schedule", "milestones", "dependencies", "baselines", "templates"]) {
      expect(composition, `домени "${domain}"`).toMatch(new RegExp(`\\n\\s{4}${domain}:`));
      expect(SEAM, `домени "${domain}"`).toMatch(new RegExp(`\\n\\s{2}${domain}:`));
    }
  });
});
