// Тестҳои модели ВАҚТи тақвим.
//
// ФАРЗИЯИ АСОСӢ, ки ин ҷо санҷида мешавад: ҳар ҳисоб дар минтақаи ШИРКАТ
// меравад, на дар минтақаи муҳити иҷро. Барои ҳамин ҳамаи санҷишҳо бо
// `Asia/Dushanbe` (UTC+5, бе DST) ва бо `America/New_York` (бо DST) такрор
// мешаванд — маҳз минтақаи дуюм хатои «як соат»-и ҳисоби якгузаштаро ошкор
// мекунад.

import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  calendarRange,
  dayEndIso,
  dayKeyOf,
  dayKeyOfIso,
  dayStartIso,
  endOfDay,
  eventsOverlap,
  fromDateTimeInputValue,
  groupEventsByDay,
  isCalendarViewMode,
  isSameMonth,
  monthGrid,
  resolveSelectedDay,
  safeDayKey,
  shiftAnchor,
  splitDayKey,
  startOfDay,
  startOfWeek,
  toDateTimeInputValue,
  weekDays,
  zonedParts,
  zonedTimeToInstant,
  type CalendarEvent,
} from "../model";

const DUSHANBE = "Asia/Dushanbe";
const NEW_YORK = "America/New_York";

describe("zonedParts", () => {
  it("лаҳзаи UTC-ро ба соати девори минтақа мебарад", () => {
    // 2026-07-28T20:30:00Z дар Душанбе аллакай 2026-07-29 соати 01:30 аст.
    const parts = zonedParts(new Date("2026-07-28T20:30:00Z"), DUSHANBE);
    expect(parts).toMatchObject({ year: 2026, month: 7, day: 29, hour: 1, minute: 30 });
  });

  it("нимишабро 0 медиҳад, на 24", () => {
    const parts = zonedParts(new Date("2026-07-28T19:00:00Z"), DUSHANBE);
    expect(parts.hour).toBe(0);
    expect(parts.day).toBe(29);
  });
});

describe("dayKeyOf", () => {
  it("ҳамон лаҳза дар ду минтақа ду рӯзи гуногун медиҳад", () => {
    const instant = new Date("2026-07-28T20:30:00Z");
    expect(dayKeyOf(instant, DUSHANBE)).toBe("2026-07-29");
    expect(dayKeyOf(instant, "UTC")).toBe("2026-07-28");
  });

  it("барои сатри нодуруст `null` медиҳад", () => {
    expect(dayKeyOfIso("на-сана", DUSHANBE)).toBeNull();
    expect(dayKeyOfIso(null, DUSHANBE)).toBeNull();
  });
});

describe("zonedTimeToInstant", () => {
  it("соати девори Душанберо ба лаҳзаи дурусти UTC мебарад", () => {
    const instant = zonedTimeToInstant(DUSHANBE, 2026, 7, 29, 9, 0, 0);
    expect(instant.toISOString()).toBe("2026-07-29T04:00:00.000Z");
  });

  it("дар марзи DST хатои як соат намедиҳад (гузашти дуюм)", () => {
    // 2026-11-01 дар Ню-Йорк соатро як соат ақиб мебаранд (EDT -> EST).
    // Соати 12:00-и рӯзи гузариш бояд 17:00 UTC бошад (EST = UTC-5).
    const instant = zonedTimeToInstant(NEW_YORK, 2026, 11, 1, 12, 0, 0);
    expect(instant.toISOString()).toBe("2026-11-01T17:00:00.000Z");
    // Ва як рӯз пеш (ҳанӯз EDT = UTC-4).
    const before = zonedTimeToInstant(NEW_YORK, 2026, 10, 31, 12, 0, 0);
    expect(before.toISOString()).toBe("2026-10-31T16:00:00.000Z");
  });
});

describe("startOfDay / endOfDay", () => {
  it("марзи рӯз дар минтақаи ширкат аст, на дар UTC", () => {
    expect(startOfDay("2026-07-29", DUSHANBE).toISOString()).toBe("2026-07-28T19:00:00.000Z");
    expect(endOfDay("2026-07-29", DUSHANBE).toISOString()).toBe("2026-07-29T18:59:59.000Z");
  });

  it("`dayStartIso`/`dayEndIso` барои қимати нодуруст `null` медиҳанд", () => {
    expect(dayStartIso("", DUSHANBE)).toBeNull();
    expect(dayEndIso("2026-13-40", DUSHANBE)).toBeNull();
    expect(dayStartIso("2026-07-29", DUSHANBE)).toBe("2026-07-28T19:00:00.000Z");
  });
});

describe("тақвими арифметикӣ", () => {
  it("`addDays` аз марзи моҳ мегузарад", () => {
    expect(addDays("2026-07-31", 1)).toBe("2026-08-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("`addMonths` рӯзи аз ҳад зиёдро ба рӯзи охири моҳ маҳдуд мекунад", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-03-31", -1)).toBe("2026-02-28");
  });

  it("ҳафта аз душанбе сар мешавад", () => {
    // 2026-07-29 чоршанбе аст.
    expect(startOfWeek("2026-07-29")).toBe("2026-07-27");
    expect(weekDays("2026-07-29")).toHaveLength(7);
    expect(weekDays("2026-07-29")[0]).toBe("2026-07-27");
  });

  it("шабакаи моҳ ҳамеша 42 рӯз дорад", () => {
    for (const key of ["2026-02-01", "2026-07-15", "2027-01-31"]) {
      expect(monthGrid(key)).toHaveLength(42);
    }
  });

  it("`isSameMonth` танҳо сол ва моҳро муқоиса мекунад", () => {
    expect(isSameMonth("2026-07-01", "2026-07-31")).toBe(true);
    expect(isSameMonth("2026-07-31", "2026-08-01")).toBe(false);
  });

  it("`splitDayKey` шакли нодурустро рад мекунад", () => {
    expect(splitDayKey("2026-7-9")).toBeNull();
    expect(splitDayKey("2026-13-01")).toBeNull();
    expect(splitDayKey("2026-07-09")).toEqual({ year: 2026, month: 7, day: 9 });
  });

  it("`safeDayKey` қимати нодурустро ба имрӯзи минтақа иваз мекунад", () => {
    const now = new Date("2026-07-28T20:30:00Z");
    expect(safeDayKey("чизе", DUSHANBE, now)).toBe("2026-07-29");
    expect(safeDayKey("2026-01-05", DUSHANBE, now)).toBe("2026-01-05");
  });
});

describe("calendarRange", () => {
  it("намуди `day` як рӯз мегирад ва марзи он дар минтақаи ширкат аст", () => {
    const range = calendarRange("day", "2026-07-29", DUSHANBE);
    expect(range.days).toEqual(["2026-07-29"]);
    expect(range.fromIso).toBe("2026-07-28T19:00:00.000Z");
    expect(range.toIso).toBe("2026-07-29T18:59:59.000Z");
  });

  it("намуди `week` ҳафт рӯз ва намуди `month` 42 рӯз мегирад", () => {
    expect(calendarRange("week", "2026-07-29", DUSHANBE).days).toHaveLength(7);
    expect(calendarRange("month", "2026-07-29", DUSHANBE).days).toHaveLength(42);
  });

  it("намуди `agenda` аз худи рӯз ба пеш меравад", () => {
    const range = calendarRange("agenda", "2026-07-29", DUSHANBE);
    expect(range.days[0]).toBe("2026-07-29");
    expect(range.fromDay).toBe("2026-07-29");
  });

  it("`shiftAnchor` барои ҳар намуд қадами худро дорад", () => {
    expect(shiftAnchor("day", "2026-07-29", 1)).toBe("2026-07-30");
    expect(shiftAnchor("week", "2026-07-29", -1)).toBe("2026-07-22");
    expect(shiftAnchor("month", "2026-07-29", 1)).toBe("2026-08-29");
  });

  it("`isCalendarViewMode` номи ношиносро рад мекунад", () => {
    expect(isCalendarViewMode("month")).toBe(true);
    expect(isCalendarViewMode("year")).toBe(false);
  });
});

describe("майдонҳои форма", () => {
  it("лаҳза -> қимати `datetime-local` дар минтақаи ширкат", () => {
    expect(toDateTimeInputValue("2026-07-28T20:30:00Z", DUSHANBE)).toBe("2026-07-29T01:30");
  });

  it("қимати `datetime-local` -> лаҳза (роҳи баръакс)", () => {
    expect(fromDateTimeInputValue("2026-07-29T01:30", DUSHANBE)).toBe(
      "2026-07-28T20:30:00.000Z"
    );
  });

  it("табдили дукарата қиматро тағйир намедиҳад", () => {
    const iso = "2026-11-01T17:00:00.000Z";
    const input = toDateTimeInputValue(iso, NEW_YORK);
    expect(fromDateTimeInputValue(input, NEW_YORK)).toBe(iso);
  });

  it("қимати холӣ ё нодуруст `null`/сатри холӣ медиҳад", () => {
    expect(toDateTimeInputValue(null, DUSHANBE)).toBe("");
    expect(fromDateTimeInputValue("", DUSHANBE)).toBeNull();
    expect(fromDateTimeInputValue("на-сана", DUSHANBE)).toBeNull();
  });
});

// --- рӯйдодҳо ----------------------------------------------------------------

function event(id: string, start: string, end: string | null): CalendarEvent {
  return {
    id,
    kind: "activity",
    title: id,
    statusCode: "planned",
    startIso: start,
    endIso: end,
    href: `/crm/activities/${id}`,
    subtitle: "",
    overdue: false,
  };
}

describe("eventsOverlap", () => {
  it("вохӯриҳои ПАЙИҲАМ бархӯрд нестанд", () => {
    const first = event("a", "2026-07-29T05:00:00Z", "2026-07-29T06:00:00Z");
    const second = event("b", "2026-07-29T06:00:00Z", "2026-07-29T07:00:00Z");
    expect(eventsOverlap(first, second)).toBe(false);
  });

  it("вохӯриҳои ҳамдигарпӯш ошкор мешаванд", () => {
    const first = event("a", "2026-07-29T05:00:00Z", "2026-07-29T06:30:00Z");
    const second = event("b", "2026-07-29T06:00:00Z", "2026-07-29T07:00:00Z");
    expect(eventsOverlap(first, second)).toBe(true);
  });
});

describe("groupEventsByDay", () => {
  it("рӯйдодро аз рӯи рӯзи МАҲАЛЛӢ тақсим мекунад", () => {
    const days = ["2026-07-28", "2026-07-29"];
    const late = event("late", "2026-07-28T20:30:00Z", "2026-07-28T21:00:00Z");

    const inDushanbe = groupEventsByDay([late], days, DUSHANBE);
    expect(inDushanbe[0]?.events).toHaveLength(0);
    expect(inDushanbe[1]?.events).toHaveLength(1);

    const inUtc = groupEventsByDay([late], days, "UTC");
    expect(inUtc[0]?.events).toHaveLength(1);
    expect(inUtc[1]?.events).toHaveLength(0);
  });

  it("ҳамаи рӯзҳои дархостшуда мемонанд, ҳатто холӣ", () => {
    const days = ["2026-07-27", "2026-07-28", "2026-07-29"];
    const grouped = groupEventsByDay([], days, DUSHANBE);
    expect(grouped.map((day) => day.key)).toEqual(days);
  });

  it("ҳамдигарпӯширо дар ҲАР ДУ рӯйдод қайд мекунад", () => {
    const days = ["2026-07-29"];
    const first = event("a", "2026-07-29T05:00:00Z", "2026-07-29T06:30:00Z");
    const second = event("b", "2026-07-29T06:00:00Z", "2026-07-29T07:00:00Z");
    const third = event("c", "2026-07-29T09:00:00Z", "2026-07-29T10:00:00Z");

    const grouped = groupEventsByDay([third, second, first], days, DUSHANBE);
    const events = grouped[0]?.events ?? [];
    expect(events.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(events[0]?.overlapping).toBe(true);
    expect(events[1]?.overlapping).toBe(true);
    expect(events[2]?.overlapping).toBe(false);
  });

  it("рӯйдоди бе анҷом бо ҳеҷ кас бархӯрд намекунад", () => {
    const days = ["2026-07-29"];
    const point = event("point", "2026-07-29T05:00:00Z", null);
    const other = event("other", "2026-07-29T05:00:00Z", "2026-07-29T06:00:00Z");
    const grouped = groupEventsByDay([point, other], days, DUSHANBE);
    expect(grouped[0]?.events.every((item) => !item.overlapping)).toBe(true);
  });
});

describe("resolveSelectedDay", () => {
  // Шабакаи моҳи июли 2026: аз душанбеи 2026-06-29 то 2026-08-09.
  const grid = monthGrid("2026-07-29");

  it("интихоби ХУДИ корбарро нигоҳ медорад, агар дар шабака бошад", () => {
    expect(resolveSelectedDay(grid, "2026-07-15", "2026-07-29", "2026-08-12")).toBe("2026-07-15");
  });

  it("интихоби БЕРУН аз шабакаро партофта, ба лангари URL бармегардад", () => {
    // Пас аз иваз шудани намуд ё моҳ интихоби кӯҳна беэътибор мешавад.
    expect(resolveSelectedDay(grid, "2026-09-01", "2026-07-29", "2026-08-12")).toBe("2026-07-29");
  });

  it("рӯзи ошкорои URL аз имрӯз БОЛОТАР меистад", () => {
    // Пайванди фиристодашуда бояд ҳамон рӯзро кушояд, на имрӯзи хонанда.
    expect(resolveSelectedDay(grid, null, "2026-07-02", "2026-07-20")).toBe("2026-07-02");
  });

  it("бе рӯзи URL имрӯзро мегирад, агар ба шабака афтад", () => {
    expect(resolveSelectedDay(grid, null, "", "2026-07-20")).toBe("2026-07-20");
  });

  it("*** БОГИ АСОСӢ ***: имрӯзи БЕРУН аз шабака ҳеҷ гоҳ интихоб намешавад", () => {
    // 2026-08-12 берун аз шабакаи июл аст. Пештар маҳз ин ҳолат тамоми
    // навигатсияи клавиатураро мешикаст: ҳеҷ катак `tabIndex=0` намегирифт.
    const selected = resolveSelectedDay(grid, null, "", "2026-08-12");
    expect(grid).toContain(selected);
    expect(selected).toBe(grid[0]);
  });

  it("натиҷа ҲАМЕША яке аз рӯзҳои шабака аст", () => {
    const cases: [string | null, string, string][] = [
      ["2026-12-31", "2026-07-29", "2026-08-12"],
      [null, "2030-01-01", "2030-01-01"],
      [null, "", "2026-08-12"],
    ];
    for (const [chosen, requested, today] of cases) {
      expect(grid).toContain(resolveSelectedDay(grid, chosen, requested, today));
    }
  });
});
