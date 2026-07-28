// Тестҳои `analytics/filters.ts` — ҳолати URL -> параметрҳои API.
//
// СЕ ХАТАРИ ВОҚЕӢ, ки ин тестҳо онҳоро мебанданд:
//   1. **Марзи охири рӯз.** Backend `date_to`-ро ДОХИЛ мешуморад (`lte`). Агар
//      мо рӯзро ҳамчун 00:00 мефиристодем, тамоми рӯзи охирин аз ҳисоб меафтод
//      ва корбар «маълумот гум шуд» мегуфт;
//   2. **Параметри холӣ.** `?project=` барои сервер қимати нодуруст аст ва 400
//      медиҳад — калиди холӣ умуман набояд фиристода шавад;
//   3. **Доираи баръакс.** Ҳангоми таҳрири майдон корбар лаҳзае `from > to`
//      дорад; дар ҳамон лаҳза сана умуман фиристода намешавад, то ҳар пахши
//      клавиатура 400 нагирад.
//
// Минтақаи вақт: марзҳо дар минтақаи вақти БРАУЗЕР сохта мешаванд, зеро маҳз
// ҳамон рӯзро корбар дар тақвим мебинад. Тест инро БЕ вобастагӣ ба минтақаи
// мошини CI месанҷад: он худи ҳамон `Date`-и маҳаллиро месозад ва муқоиса
// мекунад.

import { describe, expect, it } from "vitest";
import {
  ANALYTICS_FILTER_DEFAULTS,
  activeFilterCount,
  dayEndIso,
  dayStartIso,
  filterKey,
  isValidRange,
  toAnalyticsParams,
  type AnalyticsFilterState,
} from "../filters";

function state(overrides: Partial<AnalyticsFilterState> = {}): AnalyticsFilterState {
  return { ...ANALYTICS_FILTER_DEFAULTS, ...overrides };
}

describe("day boundaries", () => {
  it("maps a picked day to local midnight and to the last millisecond of the day", () => {
    const start = dayStartIso("2026-06-15");
    const end = dayEndIso("2026-06-15");
    expect(start).toBe(new Date(2026, 5, 15, 0, 0, 0, 0).toISOString());
    expect(end).toBe(new Date(2026, 5, 15, 23, 59, 59, 999).toISOString());
  });

  it("keeps the whole final day inside the range (backend uses lte)", () => {
    const end = dayEndIso("2026-06-15");
    expect(end).not.toBeNull();
    const parsed = new Date(end ?? "");
    // Соати маҳаллӣ 23 аст — яъне рӯз пурра дохил мешавад.
    expect(parsed.getHours()).toBe(23);
    expect(parsed.getMinutes()).toBe(59);
  });

  it("rejects an impossible calendar day instead of silently shifting it", () => {
    // `new Date(2026, 1, 31)` хомӯшона ба 3 март меафтад — чунин қимат рад
    // мешавад, вагарна корбар давраи тамоман дигарро мегирифт.
    expect(dayStartIso("2026-02-31")).toBeNull();
    expect(dayStartIso("2026-13-01")).toBeNull();
    expect(dayStartIso("15.06.2026")).toBeNull();
    expect(dayStartIso("")).toBeNull();
  });
});

describe("isValidRange", () => {
  it("accepts an open-ended range", () => {
    expect(isValidRange(state({ date_from: "2026-06-01" }))).toBe(true);
    expect(isValidRange(state({ date_to: "2026-06-01" }))).toBe(true);
    expect(isValidRange(state())).toBe(true);
  });

  it("rejects a backwards range", () => {
    expect(isValidRange(state({ date_from: "2026-06-10", date_to: "2026-06-01" }))).toBe(false);
  });

  it("accepts equal bounds — a single day is a valid period", () => {
    expect(isValidRange(state({ date_from: "2026-06-10", date_to: "2026-06-10" }))).toBe(true);
  });
});

describe("toAnalyticsParams", () => {
  it("sends nothing at all when no filter is set", () => {
    expect(toAnalyticsParams(state())).toEqual({});
  });

  it("never sends an empty key — the backend answers 400 to `?project=`", () => {
    const params = toAnalyticsParams(state({ project: "", building: "" }));
    expect(Object.keys(params)).toEqual([]);
  });

  it("passes every identifier through under its backend name", () => {
    const params = toAnalyticsParams(
      state({
        project: "p-1",
        building: "b-1",
        sales_team: "t-1",
        assigned_to: "u-1",
        lead_source: "s-1",
        deal_stage: "d-1",
      })
    );
    expect(params).toEqual({
      project: "p-1",
      building: "b-1",
      sales_team: "t-1",
      assigned_to: "u-1",
      lead_source: "s-1",
      deal_stage: "d-1",
    });
  });

  it("converts the day range to an inclusive date-time window", () => {
    const params = toAnalyticsParams(state({ date_from: "2026-06-01", date_to: "2026-06-30" }));
    expect(params.date_from).toBe(new Date(2026, 5, 1, 0, 0, 0, 0).toISOString());
    expect(params.date_to).toBe(new Date(2026, 5, 30, 23, 59, 59, 999).toISOString());
  });

  it("drops the dates while the range is backwards, keeping the other filters", () => {
    const params = toAnalyticsParams(
      state({ date_from: "2026-06-30", date_to: "2026-06-01", project: "p-1" })
    );
    expect(params.date_from).toBeUndefined();
    expect(params.date_to).toBeUndefined();
    expect(params.project).toBe("p-1");
  });

  it("drops a malformed day rather than failing the whole report", () => {
    const params = toAnalyticsParams(state({ date_from: "not-a-day", date_to: "2026-06-30" }));
    expect(params.date_from).toBeUndefined();
    expect(params.date_to).toBe(new Date(2026, 5, 30, 23, 59, 59, 999).toISOString());
  });
});

describe("filter bookkeeping", () => {
  it("counts only the filters that differ from the default", () => {
    expect(activeFilterCount(state())).toBe(0);
    expect(activeFilterCount(state({ project: "p-1" }))).toBe(1);
    expect(activeFilterCount(state({ project: "p-1", date_from: "2026-06-01" }))).toBe(2);
  });

  it("produces a stable cache key regardless of object identity", () => {
    const a = state({ project: "p-1", date_from: "2026-06-01" });
    const b = state({ date_from: "2026-06-01", project: "p-1" });
    expect(filterKey(a)).toBe(filterKey(b));
    expect(filterKey(a)).not.toBe(filterKey(state({ project: "p-2" })));
  });
});
