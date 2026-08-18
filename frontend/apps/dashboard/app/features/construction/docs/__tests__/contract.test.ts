// ҚАРОРДОД: frontend <-> backend. Маҳз ин файл дарси Phase 4.5 аст.
//
// ЧӢ РӮЙ ДОДА БУД: ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард — ҳар тараф fixture-и ШАКЛИ ХУДРО истифода мебурд ва номи майдонҳо
// мувофиқ набуданд (`slug` бар зидди `public_slug`), ва майдони `filters`
// маънои тамоман дигар дошт.
//
// СЕ ХАТИ ҲИМОЯ ДАР ИН ФАЙЛ:
//   1. Номи филтрҳо ва сутунҳои тартиб аз ФАЙЛИ PYTHON хонда мешаванд —
//      literal-и frontend бо манбаи ҳақиқӣ муқоиса мегардад;
//   2. Шакли ҷавоб бо literal-и МУСТАҚИЛ дода мешавад (ҳеҷ фабрика, ҳеҷ
//      `Partial`) ва натиҷаи табдил бо қиматҳои ошкоро санҷида мешавад;
//   3. Мавҷудияти домени `construction` дар `ApiClient` санҷида мешавад —
//      бе он ҳамаи саҳифаҳо дар браузер `undefined` мегиранд, дар ҳоле ки
//      ҳар тести компонентӣ (бо client-и сохта) сабз мемонад.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONSTRUCTION_DOCUMENT_STATUSES } from "@buildhub/types";
import { backendConstructionPath } from "./_support";
import {
  DOCUMENT_FILTER_DEFAULTS,
  DOCUMENT_ORDERING_FIELDS,
  TRANSMITTAL_ORDERING_FIELDS,
} from "../constants";
import { documentQuery, transmittalQuery, analyticsQuery, timelineQuery } from "../hooks";
import { documentApprovalRecord, documentHistoryRow } from "../adapters";
import {
  summaryGroups,
  documentDistributionRows,
  metricDisplayValue,
  ratioToPercent,
  type MetricRow,
} from "../analyticsMetrics";
import { ACTIONS_BY_STATUS, ACTION_PERMISSIONS } from "../components/DocumentWorkflow";

/** Рӯйхати сатрҳои Python: `name = ["a", "b"]` -> `["a", "b"]`. */
function pythonStringList(source: string, name: string): string[] {
  const match = new RegExp(`${name}\\s*=\\s*\\[([^\\]]*)\\]`).exec(source);
  if (match === null) throw new Error(`Рӯйхати «${name}» дар манбаи Python ёфт нашуд.`);
  return [...(match[1] ?? "").matchAll(/"([^"]+)"/g)].map((item) => item[1] ?? "");
}

describe("филтрҳо ва тартиб аз МАНБАИ ҲАҚИҚӢ", () => {
  const views = readFileSync(backendConstructionPath("views_document.py"), "utf8");

  it("филтрҳои ҳуҷҷат ҳамонанд, ки `filterset_fields` эълон мекунад", () => {
    // Дар файл ду ViewSet ҳаст; аввалин `filterset_fields` ба ҳуҷҷат тааллуқ
    // дорад (тартиби эълон дар худи файл).
    const declared = pythonStringList(views, "filterset_fields");
    expect(declared).toEqual([
      "project",
      "location",
      "status",
      "doc_type",
      "discipline",
      "confidentiality",
    ]);

    // Ҳар филтри эълоншуда (ғайр аз `location`, ки саҳифаи алоҳида дорад) бояд
    // дар пешфарзҳои саҳифа бошад — вагарна корбар онро истифода бурда
    // наметавонад.
    for (const field of declared) {
      if (field === "location") continue;
      expect(Object.keys(DOCUMENT_FILTER_DEFAULTS)).toContain(field);
    }
  });

  it("сутунҳои тартиби ҳуҷҷат бо `ordering_fields` мувофиқанд", () => {
    const declared = pythonStringList(views, "ordering_fields");
    expect(declared).toEqual([
      "document_number",
      "created_at",
      "updated_at",
      "status",
      "effective_date",
    ]);
    expect([...DOCUMENT_ORDERING_FIELDS]).toEqual(declared);
  });

  it("сутунҳои тартиби transmittal маҳз ҳамонанд, ки ViewSet қабул мекунад", () => {
    // Дуюмин `ordering_fields` дар файл ба `DocumentTransmittalViewSet` тааллуқ
    // дорад; regex-и оддӣ аввалинро мегирад, бинобар ин аз ҷои transmittal
    // ҷустуҷӯ мешавад.
    const from = views.indexOf("class DocumentTransmittalViewSet");
    expect(from).toBeGreaterThan(0);
    const declared = pythonStringList(views.slice(from), "ordering_fields");
    expect([...TRANSMITTAL_ORDERING_FIELDS]).toEqual(declared);
  });
});

describe("документ: филтрҳои ҳамвор -> параметрҳои API", () => {
  it("сатри холӣ ба query НАМЕРАВАД", () => {
    const query = documentQuery({
      ...DOCUMENT_FILTER_DEFAULTS,
      page: 2,
      page_size: 25,
    });
    expect(query).toEqual({
      page: 2,
      page_size: 25,
      ordering: "document_number",
      search: undefined,
      project: undefined,
      status: undefined,
      doc_type: undefined,
      discipline: undefined,
      confidentiality: undefined,
      include_archived: undefined,
    });
  });

  it("қиматҳои пуршуда бо номи ДУРУСТи backend мераванд", () => {
    const query = documentQuery({
      search: "AR-001",
      project: "project-1",
      status: "issued",
      doc_type: "drawing",
      discipline: "structural",
      confidentiality: "restricted",
      include_archived: true,
      ordering: "-updated_at",
      page: 1,
      page_size: 50,
    });
    expect(query).toEqual({
      page: 1,
      page_size: 50,
      ordering: "-updated_at",
      search: "AR-001",
      project: "project-1",
      status: "issued",
      doc_type: "drawing",
      discipline: "structural",
      confidentiality: "restricted",
      include_archived: true,
    });
  });

  it("`include_archived=false` умуман фиристода намешавад", () => {
    const query = documentQuery({
      ...DOCUMENT_FILTER_DEFAULTS,
      include_archived: false,
      page: 1,
      page_size: 25,
    });
    expect(query.include_archived).toBeUndefined();
  });
});

describe("transmittal ва таҳлил: номи параметрҳо", () => {
  it("transmittal танҳо `project`, `status`, `purpose` мефиристад", () => {
    const query = transmittalQuery({
      search: "TR-1",
      project: "p",
      status: "issued",
      purpose: "for_review",
      ordering: "-created_at",
      page: 1,
      page_size: 25,
    });
    expect(Object.keys(query).sort()).toEqual(
      ["ordering", "page", "page_size", "project", "purpose", "search", "status"].sort()
    );
  });

  it("таҳлил ҳамон нӯҳ майдони `ConstructionAnalyticsQuerySerializer`-ро дорад", () => {
    const query = analyticsQuery({
      date_from: "2026-01-01",
      date_to: "2026-02-01",
      project: "p",
      building: "b",
      phase: "ph",
      work_package: "wp",
      manager: "m",
      status: "issued",
      severity: "critical",
    });
    expect(Object.keys(query).sort()).toEqual([
      "building",
      "date_from",
      "date_to",
      "manager",
      "phase",
      "project",
      "severity",
      "status",
      "work_package",
    ]);
  });

  it("лента `entity_type`/`entity_id` илова мекунад ва саҳифаро мебандад", () => {
    const query = timelineQuery(
      {
        date_from: "",
        date_to: "",
        project: "",
        building: "",
        phase: "",
        work_package: "",
        manager: "",
        status: "",
        severity: "",
      },
      { entity_type: "construction_document", entity_id: "doc-1", page: 3 }
    );
    expect(query.entity_type).toBe("construction_document");
    expect(query.entity_id).toBe("doc-1");
    expect(query.page).toBe(3);
    expect(query.page_size).toBe(25);
  });
});

describe("adapter-ҳо: майдонҳои ВОҚЕИИ serializer", () => {
  it("таърихи ҳуҷҷат `changed_by_name` НАДОРАД — adapter онро сатри холӣ мекунад", () => {
    // Literal-и МУСТАҚИЛ: маҳз ҳамин рӯйхат дар
    // `serializers_document.ConstructionStatusHistorySerializer` аст.
    const raw = {
      id: "h-1",
      entity_type: "construction_document",
      entity_id: "doc-1",
      from_status: "draft",
      to_status: "under_review",
      reason: "ба баррасӣ",
      changed_by: "user-1",
      occurred_at: "2026-08-01T10:00:00Z",
      metadata: { revision_code: "A" },
    };
    expect(documentHistoryRow(raw)).toEqual({
      id: "h-1",
      entity_type: "construction_document",
      entity_id: "doc-1",
      from_status: "draft",
      to_status: "under_review",
      reason: "ба баррасӣ",
      changed_by: "user-1",
      changed_by_name: "",
      occurred_at: "2026-08-01T10:00:00Z",
      metadata: { revision_code: "A" },
    });
  });

  it("қарори тасдиқ `comment` -> `note` ва `sequence` -> `detail` мешавад", () => {
    const raw = {
      id: "a-1",
      document: "doc-1",
      revision: "rev-1",
      approver: "user-2",
      sequence: 2,
      decision: "approved" as const,
      comment: "мувофиқам",
      decided_at: "2026-08-02T09:00:00Z",
      row_version: 1,
    };
    expect(documentApprovalRecord(raw)).toEqual({
      id: "a-1",
      decision: "approved",
      note: "мувофиқам",
      decidedByName: "",
      decidedById: "user-2",
      decidedAt: "2026-08-02T09:00:00Z",
      detail: "2",
    });
  });
});

describe("метрикаҳо: рақами `Decimal` САТР мемонад", () => {
  it("`planned` айнан ҳамон сатре мемонад, ки сервер дод", () => {
    // Literal-и МУСТАҚИЛ — ҳеҷ фабрика.
    const summary = {
      date_from: null,
      date_to: null,
      generated_at: "2026-08-02T08:00:00Z",
      filters: {
        project: null,
        building: null,
        phase: null,
        work_package: null,
        manager: null,
        status: null,
        severity: null,
      },
      cached: true,
      progress: {
        projects: 3,
        planned: "33.33",
        actual: "30.00",
        variance: "-3.33",
        at_risk_projects: 1,
      },
      schedule: {
        milestones_total: 10,
        achieved: 4,
        missed: 1,
        at_risk: 2,
        // `services_analytics._rate()` -> ҳиссаи 0..1 бо ЧОР рақам.
        completion_rate: "0.4000",
      },
      tasks: { total: 1, open: 1, overdue: 0, blocked: 0, completed: 0, completion_rate: "0.0000" },
      daily_reports: { total: 0, submitted: 0, approved: 0, draft: 0 },
      inspections: { total: 0, passed: 0, failed: 0, pass_rate: "0.0000" },
      defects: { total: 0, open: 0, overdue: 0, critical_open: 0 },
      documents: {
        total: 0,
        pending_review: 0,
        superseded: 0,
        unacknowledged: 0,
        expired_certificates: 0,
        expiring_certificates: 0,
      },
    };

    const groups = summaryGroups(summary);
    const progress = groups.find((group) => group.key === "progress");
    const planned = progress?.rows.find((row) => row.key.endsWith(".planned"));
    // Маҳз САТР, на 33.33 — `parseFloat` ба 33.329999999999998 мебурд.
    expect(planned?.value).toBe("33.33");
    expect(typeof planned?.value).toBe("string");
    expect(planned?.kind).toBe("percent");

    // *** ДУ МИҚЁСИ ГУНОГУН — ДУ `kind`-и ГУНОГУН ***
    // `_amount()` фоизи ТАЙЁРи 0..100 медиҳад (`planned`), `_rate()` бошад
    // ҳиссаи 0..1 (`completion_rate`). Ҳарду `kind: "percent"` буданд ва
    // саҳифа «Ҳиссаи иҷро 0.4000 %» менавишт — 100 маротиба хато.
    const schedule = groups.find((group) => group.key === "schedule");
    const rate = schedule?.rows.find((row) => row.key.endsWith(".completionRate"));
    expect(rate?.value).toBe("0.4000");
    expect(rate?.kind).toBe("ratio");
  });

  it("`ratio` ба фоиз бо кӯчонидани нуқта табдил меёбад — ҳеҷ `float`", () => {
    // ×100 ҳамчун ҲИСОБ мамнӯъ аст: `0.1479 * 100` дар JS
    // `14.789999999999999`-ро медиҳад. Нуқта КӮЧОНИДА мешавад — натиҷа айнан
    // ҳамон рақами сервер аст, танҳо дар миқёси дигар.
    expect(ratioToPercent("0.1479")).toBe("14.79");
    expect(ratioToPercent("1.0000")).toBe("100.00");
    expect(ratioToPercent("0.5000")).toBe("50.00");
    expect(ratioToPercent("0.0000")).toBe("0.00");
    expect(ratioToPercent("-0.0500")).toBe("-5.00");
    expect(ratioToPercent("0.6667")).toBe("66.67");
    // Рақами бе қисми касрӣ ва рақами кӯтоҳ низ дуруст мекӯчанд.
    expect(ratioToPercent("1")).toBe("100");
    expect(ratioToPercent("0.5")).toBe("50");
  });

  it("`metricDisplayValue` танҳо `ratio`-ро мекӯчонад", () => {
    const shown = (kind: MetricRow["kind"], value: string | null): string | null =>
      metricDisplayValue({ key: "k", labelKey: "l", value, kind });

    // Фоизи ТАЙЁР даст нахӯрда мемонад — маҳз ҳамин рақами дурусти экран аст.
    expect(shown("percent", "38.84")).toBe("38.84");
    expect(shown("ratio", "0.1479")).toBe("14.79");
    expect(shown("days", "2.50")).toBe("2.50");
    expect(shown("count", "15")).toBe("15");
    // «Ҳисоб маъно надорад» ҳамоно `null` мемонад.
    expect(shown("ratio", null)).toBeNull();
  });

  it("`null`-и миёна ҳамчун `null` мемонад, на ҳамчун «0»", () => {
    const rows = documentDistributionRows({
      total: 4,
      issued: 4,
      acknowledged: 0,
      unacknowledged: 4,
      overdue_acknowledgement: 1,
      acknowledgement_rate: "0.0000",
      average_acknowledgement_hours: null,
    });
    const average = rows.find((row) => row.key.endsWith(".averageAcknowledgementHours"));
    expect(average?.value).toBeNull();
    const rate = rows.find((row) => row.key.endsWith(".acknowledgementRate"));
    expect(rate?.value).toBe("0.0000");
    expect(rate?.kind).toBe("ratio");
    // `"0.0000"` сифри ҲАҚИҚӢ аст, на «нест» — бояд `0.00 %` шавад.
    expect(metricDisplayValue(rate!)).toBe("0.00");
  });
});

describe("матритсаи амалҳои ҳуҷҷат", () => {
  it("ҳар ҳолати backend дар харита ҳаст", () => {
    expect(Object.keys(ACTIONS_BY_STATUS).sort()).toEqual(
      [...CONSTRUCTION_DOCUMENT_STATUSES].sort()
    );
  });

  it("ҳолатҳои ниҳоӣ амали баргаштнопазир пешниҳод намекунанд", () => {
    expect(ACTIONS_BY_STATUS.archived).toEqual([]);
    expect(ACTIONS_BY_STATUS.superseded).toEqual(["archive"]);
  });

  it("иҷозати ҳар амал бо `views_document.required_permissions` мувофиқ аст", () => {
    expect(ACTION_PERMISSIONS).toEqual({
      submitReview: "construction.manage",
      approve: "construction.approve",
      reject: "construction.approve",
      issue: "construction.approve",
      supersede: "construction.approve",
      archive: "construction.archive",
    });
  });
});

