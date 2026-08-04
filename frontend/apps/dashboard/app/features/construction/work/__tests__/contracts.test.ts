// ТЕСТИ ҚАРОРДОД — маҳз он чизе, ки дар Phase 4.5 набуд.
//
// Дар Phase 4.5 ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард: frontend майдони `filters`-ро ҳамчун вариантҳои филтр мехонд, вале
// backend дар он филтрҳои ТАТБИҚШУДА мегузошт (`slug` бар зидди `public_slug`).
// Сабаб: ҳар тараф fixture-и ШАКЛИ ХУДРО истифода мебурд.
//
// *** ЧАРО ИН ТЕСТ КОРРО ТАКРОР НАМЕКУНАД ***
// Ҳамаи рӯйхатҳои поён аз файлҳои ВОҚЕИИ Python ДАСТӢ нусхабардорӣ шудаанд ва
// ба коди frontend ҳеҷ вобастагӣ надоранд. Агар касе дар `constants.ts` номи
// филтрро иваз кунад (ё backend онро тағйир диҳад ва frontend ақиб монад), тест
// СУРХ мешавад. Тест худашро бо худаш муқоиса намекунад.
//
// МАНБАЪҲО (санаи санҷиш: шохаи `feat/phase-5-construction-management`):
//   backend/apps/construction/views_task.py        (filterset_fields, ordering_fields)
//   backend/apps/construction/views_daily.py       (filterset_fields, ordering_fields)
//   backend/apps/construction/models_task.py       (Status, Priority)
//   backend/apps/construction/models_daily.py      (DailyReportStatus, Shift)
//   backend/apps/construction/serializers_daily.py (CHILD_SERIALIZERS)
//   backend/apps/construction/services_task.py     (VIEW/MANAGE/ASSIGN/APPROVE/ARCHIVE)

import { describe, expect, it } from "vitest";
import {
  DAILY_REPORT_FILTER_DEFAULTS,
  DAILY_REPORT_ORDERING_FIELDS,
  DAILY_REPORT_SHIFT_OPTIONS,
  DAILY_REPORT_STATUS_OPTIONS,
  TASK_BOARD_COLUMNS,
  TASK_FILTER_DEFAULTS,
  TASK_ORDERING_FIELDS,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  WORK_PERMISSIONS,
  cleanParams,
  isReportEditable,
  isTaskOverdue,
} from "../constants";
import { DAILY_COLLECTIONS } from "../dailyForm";

// =============================================================================
// Литералҳои МУСТАҚИЛ — нусхаи дастии backend
// =============================================================================

/** `views_task.ConstructionTaskViewSet.filterset_fields`. */
const TASK_FILTERSET_FIELDS = [
  "project",
  "wbs_node",
  "location",
  "status",
  "priority",
  "responsible_user",
] as const;

/** `views_task.ConstructionTaskViewSet.ordering_fields`. */
const TASK_ORDERING_BACKEND = [
  "created_at",
  "planned_end_date",
  "planned_start_date",
  "status",
  "progress_percent",
] as const;

/** `models_task.ConstructionTask.Status`. */
const TASK_STATUSES_BACKEND = [
  "draft",
  "planned",
  "ready",
  "in_progress",
  "blocked",
  "on_hold",
  "completed",
  "verified",
  "cancelled",
] as const;

/** `models_task.ConstructionTask.Priority`. */
const TASK_PRIORITIES_BACKEND = ["low", "normal", "high", "urgent"] as const;

/** `views_daily.DailySiteReportViewSet.filterset_fields`. */
const DAILY_FILTERSET_FIELDS = ["project", "status", "shift", "report_date", "author"] as const;

/** `views_daily.DailySiteReportViewSet.ordering_fields`. */
const DAILY_ORDERING_BACKEND = ["report_date", "created_at", "status"] as const;

/** `models_daily.DailyReportStatus`. */
const DAILY_STATUSES_BACKEND = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "reopened",
] as const;

/** `models_daily.DailyReportShift`. */
const DAILY_SHIFTS_BACKEND = ["day", "night", "full"] as const;

/** `serializers_daily.CHILD_SERIALIZERS` — ҳамон калидҳои `services.CHILD_MODELS`. */
const DAILY_COLLECTION_KEYS_BACKEND = [
  "work_entries",
  "worker_entries",
  "equipment_entries",
  "material_notes",
  "issues",
] as const;

/** `services_task` + `services_daily` — кодҳои иҷозат. */
const PERMISSION_CODES_BACKEND = {
  view: "construction.view",
  manage: "construction.manage",
  assign: "construction.assign",
  approve: "construction.approve",
  archive: "construction.archive",
} as const;

// =============================================================================

describe("филтрҳои вазифа", () => {
  it("ҳар филтри URL дар `filterset_fields`-и backend вуҷуд дорад", () => {
    // `search`/`ordering`/`page`/`page_size` филтр НЕСТАНД — онҳо ба
    // `SearchFilter`/`OrderingFilter`/pagination тааллуқ доранд.
    const generic = new Set(["search", "ordering", "include_archived", "view"]);
    const domainKeys = Object.keys(TASK_FILTER_DEFAULTS).filter((key) => !generic.has(key));
    expect(domainKeys.sort()).toEqual([...TASK_FILTERSET_FIELDS].sort());
  });

  it("`view` филтри сервер НЕСТ ва ба дархост намеравад", () => {
    // Санҷиши ошкоро: маҳз ҳамин майдон дар `useTaskList` пеш аз `cleanParams`
    // бароварда мешавад.
    expect(TASK_FILTER_DEFAULTS.view).toBe("list");
    expect(TASK_FILTERSET_FIELDS as readonly string[]).not.toContain("view");
  });

  it("майдонҳои тартиб бо backend мувофиқанд", () => {
    expect([...TASK_ORDERING_FIELDS].sort()).toEqual([...TASK_ORDERING_BACKEND].sort());
  });

  it("тартиби пешфарз майдони эътиборнок дорад", () => {
    const field = TASK_FILTER_DEFAULTS.ordering.replace(/^-/, "");
    expect(TASK_ORDERING_BACKEND as readonly string[]).toContain(field);
  });
});

describe("рӯйхатҳои enum-и вазифа", () => {
  it("ҳолатҳо айнан ҳамонҳои backend мебошанд", () => {
    expect([...TASK_STATUS_OPTIONS]).toEqual([...TASK_STATUSES_BACKEND]);
  });

  it("аввалиятҳо айнан ҳамонҳои backend мебошанд", () => {
    expect([...TASK_PRIORITY_OPTIONS]).toEqual([...TASK_PRIORITIES_BACKEND]);
  });

  it("сутунҳои тахта ҳамаи ҳолатҳо ҶУЗ `cancelled` мебошанд", () => {
    // Ҳолати бекоршуда сутуни доимӣ намегирад (ниг. шарҳи `TASK_BOARD_COLUMNS`),
    // вале ҳар ҳолати ДИГАРи backend бояд ҷои худро дошта бошад — вагарна
    // вазифа аз тахта хомӯшона нопадид мешуд.
    const expected = TASK_STATUSES_BACKEND.filter((status) => status !== "cancelled");
    expect([...TASK_BOARD_COLUMNS]).toEqual([...expected]);
  });
});

describe("филтрҳои ҳисоботи рӯзона", () => {
  it("ҳар филтри URL дар `filterset_fields`-и backend вуҷуд дорад", () => {
    const domainKeys = Object.keys(DAILY_REPORT_FILTER_DEFAULTS).filter(
      (key) => key !== "ordering"
    );
    expect(domainKeys.sort()).toEqual([...DAILY_FILTERSET_FIELDS].sort());
  });

  it("«сана аз/то» вуҷуд НАДОРАД — backend танҳо санаи дақиқ дорад", () => {
    expect(DAILY_REPORT_FILTER_DEFAULTS).not.toHaveProperty("report_date__gte");
    expect(DAILY_REPORT_FILTER_DEFAULTS).not.toHaveProperty("date_from");
    expect(DAILY_FILTERSET_FIELDS as readonly string[]).toContain("report_date");
  });

  it("майдонҳои тартиб ва enum-ҳо бо backend мувофиқанд", () => {
    expect([...DAILY_REPORT_ORDERING_FIELDS].sort()).toEqual([...DAILY_ORDERING_BACKEND].sort());
    expect([...DAILY_REPORT_STATUS_OPTIONS]).toEqual([...DAILY_STATUSES_BACKEND]);
    expect([...DAILY_REPORT_SHIFT_OPTIONS]).toEqual([...DAILY_SHIFTS_BACKEND]);
  });

  it("номи коллексияҳо айнан ҳамонҳои serializer мебошанд", () => {
    expect([...DAILY_COLLECTIONS]).toEqual([...DAILY_COLLECTION_KEYS_BACKEND]);
  });
});

describe("кодҳои иҷозат", () => {
  it("айнан ҳамонҳои `services_task`/`services_daily` мебошанд", () => {
    expect(WORK_PERMISSIONS).toEqual(PERMISSION_CODES_BACKEND);
  });
});

describe("cleanParams", () => {
  it("қиматҳои холӣ ва `false`-ро мепартояд", () => {
    // `?status=` дар DRF маънои «ҳолати холӣ»-ро дорад ва рӯйхати ХОЛӢ
    // бармегардонад — маҳз ҳамин камбудӣ ин функсияро ба вуҷуд овард.
    expect(cleanParams({ status: "", project: "p-1", include_archived: false, page: 2 })).toEqual({
      project: "p-1",
      page: 2,
    });
  });

  it("`true` ва ададҳои сифрро НИГОҲ медорад", () => {
    expect(cleanParams({ include_archived: true, page: 0 })).toEqual({
      include_archived: true,
      page: 0,
    });
  });
});

describe("isTaskOverdue", () => {
  it("вазифаи мӯҳлатгузашта", () => {
    expect(isTaskOverdue("2026-01-01", "in_progress", "2026-01-02")).toBe(true);
  });

  it("вазифаи ба анҷом расида ҲЕҶ ГОҲ мӯҳлатгузашта нест", () => {
    for (const status of ["completed", "verified", "cancelled"] as const) {
      expect(isTaskOverdue("2026-01-01", status, "2026-01-02")).toBe(false);
    }
  });

  it("бе санаи нақшавӣ — не", () => {
    expect(isTaskOverdue(null, "in_progress", "2026-01-02")).toBe(false);
  });
});

describe("isReportEditable", () => {
  it("манбаи ягона майдони `is_editable`-и сервер аст", () => {
    expect(isReportEditable("draft", true)).toBe(true);
    expect(isReportEditable("draft", false)).toBe(false);
    // Ҳатто агар сервер хато кунад, ҳисоботи ТАСДИҚШУДА таҳрир намешавад.
    expect(isReportEditable("approved", true)).toBe(false);
  });
});
