// Геометрияи график ва ҳисоби хатар — тестҳои СОФ.
//
// Ҳамаи «имрӯз»-ҳо ОШКОРО дода мешаванд: тест набояд аз соати мошин вобаста
// бошад (маҳз ҳамин дар CI-и Phase 4 як тестро ноустувор карда буд).

import { describe, expect, it } from "vitest";
import {
  buildTimelineRows,
  dayNumberToIso,
  filterTimelineRows,
  milestoneRisk,
  riskOf,
  summarizeTimeline,
  timelineBar,
  timelineBounds,
  timelineMark,
  timelineTicks,
  type TimelineRow,
} from "../timeline";
import { baselineRow, criticalPathNode, entry } from "./fixtures";

const TODAY = "2026-03-15";

function row(overrides: Partial<TimelineRow> & { id: string }): TimelineRow {
  return {
    nodeId: overrides.id,
    code: overrides.id,
    name: overrides.id,
    plannedStart: null,
    plannedEnd: null,
    actualStart: null,
    actualEnd: null,
    forecastEnd: null,
    deadline: null,
    durationDays: 0,
    rowVersion: 1,
    isCritical: false,
    isNearCritical: false,
    isBlocked: false,
    blockedBy: [],
    totalFloatDays: null,
    daysLate: 0,
    risk: "unknown",
    baselineStart: null,
    baselineEnd: null,
    finishVarianceDays: null,
    ...overrides,
  };
}

describe("timelineBounds", () => {
  it("ҳамаи навъҳои сана — нақша, воқеият, форекаст, мӯҳлат, baseline — ба ҳисоб мераванд", () => {
    const bounds = timelineBounds([
      row({ id: "a", plannedStart: "2026-03-10", plannedEnd: "2026-03-12" }),
      row({ id: "b", deadline: "2026-03-20" }),
      row({ id: "c", baselineStart: "2026-03-01" }),
    ]);
    expect(bounds).not.toBeNull();
    expect(dayNumberToIso(bounds?.startDay ?? 0)).toBe("2026-03-01");
    expect(dayNumberToIso(bounds?.endDay ?? 0)).toBe("2026-03-20");
    expect(bounds?.span).toBe(20);
  });

  // Шкалаи сунъӣ («имрӯз ± 30 рӯз») графики БАРДУРӮҒ месохт: корбар хатҳоеро
  // медид, ки ба ҳеҷ сана вобаста нестанд.
  it("бе ягон сана `null` бармегардонад", () => {
    expect(timelineBounds([row({ id: "a" })])).toBeNull();
    expect(timelineBounds([])).toBeNull();
  });

  it("як рӯзро ҳамчун `span = 1` мешуморад", () => {
    const bounds = timelineBounds([row({ id: "a", plannedStart: "2026-03-05", plannedEnd: "2026-03-05" })]);
    expect(bounds?.span).toBe(1);
  });
});

describe("timelineBar", () => {
  const bounds = { startDay: 0, endDay: 9, span: 10 };

  it("фосиларо ба фоиз табдил медиҳад (ҳарду сар ДОХИЛ)", () => {
    const bar = timelineBar(bounds, dayNumberToIso(2), dayNumberToIso(4));
    expect(bar?.leftPercent).toBeCloseTo(20);
    expect(bar?.widthPercent).toBeCloseTo(30);
  });

  // Бе ин кори якрӯза дар график НОПАДИД мешуд.
  it("кори якрӯзаро бо бари як рӯз нишон медиҳад", () => {
    const bar = timelineBar(bounds, dayNumberToIso(3), dayNumberToIso(3));
    expect(bar?.widthPercent).toBeCloseTo(10);
  });

  it("санаҳои чаппаро мепазирад (сар ва охир иваз шудаанд)", () => {
    const forward = timelineBar(bounds, dayNumberToIso(2), dayNumberToIso(5));
    const backward = timelineBar(bounds, dayNumberToIso(5), dayNumberToIso(2));
    expect(backward).toEqual(forward);
  });

  it("бе ҳатто як сар `null` медиҳад — хати «нимкора» вақти бофтаро нишон медод", () => {
    expect(timelineBar(bounds, null, dayNumberToIso(3))).toBeNull();
    expect(timelineBar(bounds, dayNumberToIso(3), null)).toBeNull();
  });

  it("хатро аз сарҳади рост берун намебарорад", () => {
    const bar = timelineBar(bounds, dayNumberToIso(9), dayNumberToIso(9));
    expect((bar?.leftPercent ?? 0) + (bar?.widthPercent ?? 0)).toBeLessThanOrEqual(100.0001);
  });
});

describe("timelineMark ва timelineTicks", () => {
  const bounds = { startDay: 100, endDay: 109, span: 10 };

  it("санаи берун аз шкала нишона намегирад", () => {
    expect(timelineMark(bounds, dayNumberToIso(99))).toBeNull();
    expect(timelineMark(bounds, dayNumberToIso(110))).toBeNull();
    expect(timelineMark(bounds, dayNumberToIso(100))).toBe(0);
  });

  it("нишонаҳо аз сар то охир мераванд", () => {
    const ticks = timelineTicks(bounds, 5);
    expect(ticks).toHaveLength(5);
    expect(ticks[0]?.iso).toBe(dayNumberToIso(100));
    expect(ticks[4]?.iso).toBe(dayNumberToIso(109));
    expect(ticks[0]?.percent).toBe(0);
    expect(ticks[4]?.percent).toBe(100);
  });

  it("ҳамеша ҳадди ақал ду нишона медиҳад — бе онҳо шкала маъно надорад", () => {
    expect(timelineTicks(bounds, 1)).toHaveLength(2);
    expect(timelineTicks(bounds, 999)).toHaveLength(12);
  });
});

describe("riskOf", () => {
  const base = { planned_end: null, actual_end: null, forecast_end: null, deadline: null };

  it("кори тамомшуда дар мӯҳлат — `on_track`", () => {
    expect(
      riskOf({ ...base, planned_end: "2026-03-10", actual_end: "2026-03-09" }, TODAY, null)
    ).toBe("on_track");
  });

  it("кори тамомшуда баъди мӯҳлат — `overdue`, ҳатто вақте имрӯз хеле дертар аст", () => {
    expect(
      riskOf({ ...base, deadline: "2026-03-10", actual_end: "2026-03-12" }, TODAY, null)
    ).toBe("overdue");
  });

  it("кори нотамом бо мӯҳлати гузашта — `overdue`", () => {
    expect(riskOf({ ...base, deadline: "2026-03-14" }, TODAY, null)).toBe("overdue");
  });

  it("бе мӯҳлат ба анҷоми НАҚШАВӢ меафтад", () => {
    expect(riskOf({ ...base, planned_end: "2026-03-14" }, TODAY, null)).toBe("overdue");
    expect(riskOf({ ...base, planned_end: "2026-03-20" }, TODAY, null)).toBe("on_track");
  });

  it("форекаст аз мӯҳлат берун — `at_risk`", () => {
    expect(
      riskOf(
        { ...base, deadline: "2026-03-20", forecast_end: "2026-03-25" },
        TODAY,
        null
      )
    ).toBe("at_risk");
  });

  // Сервер ҳақиқати ниҳоӣ аст: `is_late` аз `critical_path/` меояд.
  it("`is_late`-и сервер аз ҳисоби маҳаллӣ болотар аст", () => {
    expect(
      riskOf({ ...base, planned_end: "2026-03-30" }, TODAY, criticalPathNode({ node_id: "n", is_late: true }))
    ).toBe("overdue");
  });

  it("роҳи критикӣ бо захираи сифр — `at_risk`", () => {
    expect(
      riskOf(
        { ...base, planned_end: "2026-03-30" },
        TODAY,
        criticalPathNode({ node_id: "n", is_critical: true, total_float_days: 0 })
      )
    ).toBe("at_risk");
  });

  it("кори басташуда — `at_risk`", () => {
    expect(
      riskOf(
        { ...base, planned_end: "2026-03-30" },
        TODAY,
        criticalPathNode({ node_id: "n", is_blocked: true })
      )
    ).toBe("at_risk");
  });

  it("бе ягон сана — `unknown`, на «хуб»", () => {
    expect(riskOf(base, TODAY, null)).toBe("unknown");
  });

  it("`overdue` аз `at_risk` болотар аст (тартиби санҷиш)", () => {
    expect(
      riskOf(
        { ...base, deadline: "2026-03-01", forecast_end: "2026-04-01" },
        TODAY,
        criticalPathNode({ node_id: "n", is_critical: true, total_float_days: -3 })
      )
    ).toBe("overdue");
  });
});

describe("milestoneRisk", () => {
  it("marra-и дертар расида — `overdue`", () => {
    expect(
      milestoneRisk({ planned_date: "2026-03-01", actual_date: "2026-03-05", status: "achieved" }, TODAY)
    ).toBe("overdue");
  });

  it("marra-и саривақт расида — `on_track`", () => {
    expect(
      milestoneRisk({ planned_date: "2026-03-05", actual_date: "2026-03-05", status: "achieved" }, TODAY)
    ).toBe("on_track");
  });

  it("`missed` ҳамеша `overdue`", () => {
    expect(milestoneRisk({ planned_date: "2026-04-01", actual_date: null, status: "missed" }, TODAY)).toBe(
      "overdue"
    );
  });

  it("`cancelled` хатар надорад", () => {
    expect(
      milestoneRisk({ planned_date: "2026-01-01", actual_date: null, status: "cancelled" }, TODAY)
    ).toBe("unknown");
  });

  it("санаи гузашта бе анҷом — `overdue`", () => {
    expect(milestoneRisk({ planned_date: "2026-03-14", actual_date: null, status: "planned" }, TODAY)).toBe(
      "overdue"
    );
  });

  it("`at_risk`-и backend нигоҳ дошта мешавад", () => {
    expect(milestoneRisk({ planned_date: "2026-04-01", actual_date: null, status: "at_risk" }, TODAY)).toBe(
      "at_risk"
    );
  });
});

describe("buildTimelineRows", () => {
  // *** КАМБУДИИ ЭҲТИМОЛӢ: ПАЙВАСТ АЗ РӮИ `id`-и НОДУРУСТ ***
  // `ScheduleEntry.id` калиди САТР аст, `CriticalPathNode.node_id` — калиди
  // ГИРЕҲ. Пайвасти нодуруст ҷадвали «ҳама on_track» месохт, бе ягон хато.
  it("critical path-ро аз рӯи `node`, на аз рӯи `id`-и сатр мепайвандад", () => {
    const rows = buildTimelineRows({
      entries: [entry({ id: "entry-1", node: "node-1", code: "1.1" })],
      criticalPath: [criticalPathNode({ node_id: "node-1", is_critical: true, total_float_days: 0 })],
      baselineRows: [],
      today: TODAY,
    });
    expect(rows[0]?.isCritical).toBe(true);
    expect(rows[0]?.totalFloatDays).toBe(0);
  });

  it("сатреро, ки дар critical path нест, бе тахмин мемонад", () => {
    const rows = buildTimelineRows({
      entries: [entry({ id: "entry-1", node: "node-1" })],
      criticalPath: [criticalPathNode({ node_id: "other" })],
      baselineRows: [],
      today: TODAY,
    });
    expect(rows[0]?.isCritical).toBe(false);
    expect(rows[0]?.totalFloatDays).toBeNull();
  });

  it("сатри baseline-ро низ аз рӯи `node_id` мепайвандад", () => {
    const rows = buildTimelineRows({
      entries: [entry({ id: "entry-1", node: "node-1" })],
      criticalPath: [],
      baselineRows: [
        baselineRow({ node_id: "node-1", baseline_end: "2026-03-01", finish_variance_days: 4 }),
      ],
      today: TODAY,
    });
    expect(rows[0]?.baselineEnd).toBe("2026-03-01");
    expect(rows[0]?.finishVarianceDays).toBe(4);
  });

  it("сатри baseline-и бе гиреҳ (`node_id: null`) харитаро вайрон намекунад", () => {
    const rows = buildTimelineRows({
      entries: [entry({ id: "entry-1", node: "node-1" })],
      criticalPath: [],
      baselineRows: [baselineRow({ node_id: null })],
      today: TODAY,
    });
    expect(rows[0]?.baselineEnd).toBeNull();
  });

  it("код ва номро аз худи сатр мегирад (`node_code`/`node_name`)", () => {
    const rows = buildTimelineRows({
      entries: [entry({ id: "e", node: "n", code: "2.4", name: "Бом" })],
      criticalPath: [],
      baselineRows: [],
      today: TODAY,
    });
    expect(rows[0]?.code).toBe("2.4");
    expect(rows[0]?.name).toBe("Бом");
  });
});

describe("filterTimelineRows ва summarizeTimeline", () => {
  const rows = [
    row({ id: "a", code: "1.1", name: "Фундамент", risk: "overdue", isCritical: true }),
    row({ id: "b", code: "1.2", name: "Девор", risk: "at_risk" }),
    row({ id: "c", code: "1.3", name: "Бом", risk: "on_track", isCritical: true }),
  ];

  it("филтри «танҳо роҳи критикӣ»", () => {
    expect(
      filterTimelineRows(rows, { query: "", criticalOnly: true, riskOnly: false }).map((item) => item.id)
    ).toEqual(["a", "c"]);
  });

  it("филтри «танҳо хатарнок» ҳарду ҳолати хатарро мегирад", () => {
    expect(
      filterTimelineRows(rows, { query: "", criticalOnly: false, riskOnly: true }).map((item) => item.id)
    ).toEqual(["a", "b"]);
  });

  it("ҷустуҷӯ ҳам аз рӯи код, ҳам аз рӯи ном кор мекунад", () => {
    expect(
      filterTimelineRows(rows, { query: "1.2", criticalOnly: false, riskOnly: false }).map((i) => i.id)
    ).toEqual(["b"]);
    expect(
      filterTimelineRows(rows, { query: "бом", criticalOnly: false, riskOnly: false }).map((i) => i.id)
    ).toEqual(["c"]);
  });

  it("филтрҳо якҷоя татбиқ мешаванд", () => {
    expect(
      filterTimelineRows(rows, { query: "", criticalOnly: true, riskOnly: true }).map((i) => i.id)
    ).toEqual(["a"]);
  });

  it("ҷамъбаст ҳар ҳолатро алоҳида мешуморад", () => {
    expect(summarizeTimeline(rows)).toEqual({ total: 3, overdue: 1, atRisk: 1, critical: 2 });
  });
});
