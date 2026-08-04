// Мантиқи СОФи форма-и ҳисоботи рӯзона.
//
// Муҳимтарин чизи ин файл — санҷиши қоидаи КОЛЛЕКСИЯ: калиди набуда «даст
// нарасон», калиди бо `[]` «ҳамаро тоза кун». Агар `collectionsPatch` ҳамеша
// ҳамаи панҷ калидро мефиристод, як `PATCH`-и «ҳарорат» ҳамаи сатрҳои
// коргаронро НЕСТ мекард — ва ҳеҷ тести UI инро намедид, зеро дархост
// муваффақ мешуд.

import { describe, expect, it } from "vitest";
import type { DailySiteReport } from "@buildhub/types";
import {
  collectionsFrom,
  collectionsPatch,
  createBodyFrom,
  emptyDailyForm,
  emptyIssueRow,
  emptyWorkRow,
  reportToForm,
  updateBodyFrom,
  validateDailyForm,
  type DailyCollectionKey,
  type DailyFormValues,
} from "../dailyForm";

const TODAY = "2026-08-03";

function form(overrides: Partial<DailyFormValues> = {}): DailyFormValues {
  return { ...emptyDailyForm(TODAY, "p-1"), ...overrides };
}

function workRow(description: string, extra: Partial<ReturnType<typeof emptyWorkRow>> = {}) {
  return { ...emptyWorkRow(), description, wbs_node: "w-1", ...extra };
}

describe("collectionsPatch", () => {
  it("калиди ДАСТ НАРАСИДА умуман дар бадан НЕСТ", () => {
    const values = form({ work_entries: [workRow("Бетонрезӣ")] });
    const patch = collectionsPatch(values, new Set<DailyCollectionKey>(["issues"]));

    expect(patch).not.toHaveProperty("work_entries");
    expect(patch).not.toHaveProperty("worker_entries");
    expect(patch.issues).toEqual([]);
  });

  it("калиди дастрасида бо рӯйхати ХОЛӢ меравад — ин «ҳамаро тоза кун» аст", () => {
    const patch = collectionsPatch(form(), new Set<DailyCollectionKey>(["worker_entries"]));
    expect(patch.worker_entries).toEqual([]);
  });

  it("бе ягон тағйир бадан комилан холӣ мемонад", () => {
    expect(collectionsPatch(form(), new Set())).toEqual({});
  });
});

describe("collectionsFrom", () => {
  it("сатри холӣ ба сервер намеравад", () => {
    const values = form({ work_entries: [workRow("Бетонрезӣ"), emptyWorkRow()] });
    expect(collectionsFrom(values).work_entries).toHaveLength(1);
  });

  it("`sort_order` аз рӯи тартиби НАМОЁН гузошта мешавад", () => {
    const values = form({
      work_entries: [workRow("Аввал"), workRow("Дуюм"), workRow("Сеюм")],
    });
    expect(collectionsFrom(values).work_entries.map((row) => row.sort_order)).toEqual([0, 1, 2]);
  });

  it("майдони холии FK ҳамчун `null` меравад, на сатри холӣ", () => {
    // `UUIDField(allow_null=True)` сатри холиро рад мекунад ва хатои `invalid`
    // медиҳад — маҳз ҳамин тарҷума камбудии маъмул аст.
    const values = form({ work_entries: [workRow("Кор", { wbs_node: "", location: "l-1" })] });
    const [row] = collectionsFrom(values).work_entries;
    expect(row?.wbs_node).toBeNull();
    expect(row?.location).toBe("l-1");
  });

  it("`id`-и монеа танҳо барои сатри МАВҶУДА фиристода мешавад", () => {
    const values = form({
      issues: [
        { ...emptyIssueRow(), description: "Нав" },
        { ...emptyIssueRow(), id: "i-9", description: "Кӯҳна" },
      ],
    });
    const rows = collectionsFrom(values).issues;
    expect(rows[0]).not.toHaveProperty("id");
    expect(rows[1]?.id).toBe("i-9");
  });
});

describe("createBodyFrom", () => {
  it("коллексияи ХОЛӢ дар бадани сохтан умуман нест", () => {
    const body = createBodyFrom(form());
    expect(body).not.toHaveProperty("work_entries");
    expect(body).not.toHaveProperty("issues");
  });

  it("сана ва лоиҳа ҳамеша мераванд", () => {
    const body = createBodyFrom(form());
    expect(body.project).toBe("p-1");
    expect(body.report_date).toBe(TODAY);
  });

  it("ҳарорати холӣ ҳамчун `null` меравад", () => {
    expect(createBodyFrom(form({ temperature_c: "" })).temperature_c).toBeNull();
    expect(createBodyFrom(form({ temperature_c: "21.5" })).temperature_c).toBe("21.5");
  });
});

describe("updateBodyFrom", () => {
  it("`project` ва `report_date` дар бадани навсозӣ НЕСТАНД", () => {
    // Serializer онҳоро надорад: кӯчонидан ба санаи дигар ҳуҷҷати ДИГАР аст.
    const body = updateBodyFrom(form(), 4, new Set());
    expect(body).not.toHaveProperty("project");
    expect(body).not.toHaveProperty("report_date");
  });

  it("`expected_version` ҳамеша ҳаст", () => {
    expect(updateBodyFrom(form(), 7, new Set()).expected_version).toBe(7);
  });
});

describe("validateDailyForm", () => {
  it("санаи ОЯНДА рад мешавад", () => {
    const problems = validateDailyForm(form({ report_date: "2026-12-31" }), "create", TODAY);
    expect(problems.report_date).toBe("future");
  });

  it("сатри кор бе WBS ва бе ҷойгиршавӣ рад мешавад", () => {
    const values = form({ work_entries: [workRow("Кор", { wbs_node: "", location: "" })] });
    expect(validateDailyForm(values, "create", TODAY)["work_entries.0.location"]).toBe("required");
  });

  it("миқдор бе воҳиди ченак рад мешавад", () => {
    const values = form({ work_entries: [workRow("Кор", { quantity: "12" })] });
    expect(validateDailyForm(values, "create", TODAY)["work_entries.0.unit_of_measure"]).toBe(
      "required"
    );
  });

  it("ҷамъи соати техника аз 24 гузашта наметавонад", () => {
    const values = form({
      equipment_entries: [
        { key: "e1", label: "Кран", hours_used: "20", downtime_hours: "6", notes: "" },
      ],
    });
    expect(validateDailyForm(values, "create", TODAY)["equipment_entries.0.hours_used"]).toBe(
      "tooLarge"
    );
  });

  it("сатри ХОЛӢ ҳеҷ хато намедиҳад", () => {
    const values = form({ work_entries: [emptyWorkRow()] });
    expect(validateDailyForm(values, "create", TODAY)).toEqual({});
  });

  it("дар реҷаи таҳрир лоиҳа ва сана талаб намешаванд", () => {
    const values = form({ project: "", report_date: "" });
    expect(validateDailyForm(values, "edit", TODAY)).toEqual({});
  });
});

describe("reportToForm", () => {
  it("`id`-и монеаҳо нигоҳ дошта мешавад, вале дар дигар коллексияҳо не", () => {
    const report = {
      project: "p-1",
      report_date: TODAY,
      shift: "day",
      weather: "clear",
      weather_source: "manual",
      temperature_c: "18.00",
      site_conditions: "",
      worker_count: 12,
      work_entries: [
        {
          id: "we-1",
          wbs_node: "w-1",
          location: null,
          description: "Кор",
          quantity: null,
          unit_of_measure: "",
          sort_order: 0,
        },
      ],
      worker_entries: [],
      equipment_entries: [],
      material_notes: [],
      issues: [
        {
          id: "i-1",
          severity: "high",
          description: "Об нест",
          resolved: false,
          resolved_at: null,
          sort_order: 0,
        },
      ],
    } as unknown as DailySiteReport;

    const values = reportToForm(report);
    expect(values.issues[0]?.id).toBe("i-1");
    // Сатри кор `id` НАДОРАД — он дар шакли форма умуман эълон нашудааст.
    expect(values.work_entries[0]).not.toHaveProperty("id");
    expect(values.worker_count).toBe("12");
  });
});
