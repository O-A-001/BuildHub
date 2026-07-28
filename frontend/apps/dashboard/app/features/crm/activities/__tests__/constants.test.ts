// Тестҳои мантиқи «намуд -> филтр»-и рӯйхати фаъолиятҳо.
//
// ФАРЗИЯИ АСОСӢ: намуд танҳо ПЕШФАРЗ мегузорад ва интихоби ОШКОРОи корбарро
// ҳеҷ гоҳ намепӯшонад — вагарна корбар мебинад, ки филтри ӯ бесадо нест
// мешавад.

import { describe, expect, it } from "vitest";
import {
  ACTIVITY_FILTER_DEFAULTS,
  ACTIVITY_SORT_FIELDS,
  activityQueryEnabled,
  activityViewLabelKey,
  activityViewStatus,
  buildActivityParams,
  isActivityView,
  type ActivityFilterValues,
} from "../constants";

const TZ = "Asia/Dushanbe";
/** 2026-07-28T20:30:00Z = 2026-07-29 соати 01:30 дар Душанбе. */
const NOW = new Date("2026-07-28T20:30:00Z");

function values(overrides: Partial<ActivityFilterValues> = {}): ActivityFilterValues {
  return { ...ACTIVITY_FILTER_DEFAULTS, ...overrides };
}

function build(overrides: Partial<ActivityFilterValues>, userId: string | null = "user-1") {
  return buildActivityParams(values(overrides), 1, 25, {
    timeZone: TZ,
    currentUserId: userId,
    now: NOW,
  });
}

describe("isActivityView", () => {
  it("номи ношиносро рад мекунад", () => {
    expect(isActivityView("mine")).toBe(true);
    expect(isActivityView("archived")).toBe(false);
  });

  it("калиди i18n-и намудро месозад", () => {
    expect(activityViewLabelKey("overdue")).toBe("crm.activities.view.overdue");
  });
});

describe("buildActivityParams", () => {
  it("калиди `view`-ро ба сервер НАМЕФИРИСТАД", () => {
    const params = build({ view: "today" });
    expect(params).not.toHaveProperty("view");
  });

  it("филтрҳои холиро ҳазф мекунад", () => {
    const params = build({});
    expect(params.search).toBeUndefined();
    expect(params.status).toBeUndefined();
    expect(params.assigned_to).toBeUndefined();
    expect(params.page).toBe(1);
    expect(params.page_size).toBe(25);
  });

  it("намуди «Вазифаҳои ман» иҷрокунандаро аз корбари ҷорӣ мегирад", () => {
    expect(build({ view: "mine" }).assigned_to).toBe("user-1");
  });

  it("интихоби ОШКОРОи иҷрокунанда аз намуд авлотар аст", () => {
    expect(build({ view: "mine", assigned_to: "user-9" }).assigned_to).toBe("user-9");
  });

  it("намуди «Имрӯз» марзи рӯзро дар минтақаи ШИРКАТ мегирад", () => {
    const params = build({ view: "today" });
    // Дар Душанбе аллакай 29-ум аст, гарчанде дар UTC ҳанӯз 28-ум.
    expect(params.scheduled_after).toBe("2026-07-28T19:00:00.000Z");
    expect(params.scheduled_before).toBe("2026-07-29T18:59:59.000Z");
  });

  it("санаи ОШКОРОи корбар марзи намуди «Имрӯз»-ро паҳлӯ намезанад", () => {
    const params = build({ view: "today", date_from: "2026-07-01" });
    expect(params.scheduled_after).toBe("2026-06-30T19:00:00.000Z");
  });

  it("намуди «Пешистода» аз ҳозир сар мешавад ва тартиби вақтро мегузорад", () => {
    const params = build({ view: "upcoming" });
    expect(params.scheduled_after).toBe(NOW.toISOString());
    expect(params.ordering).toBe("scheduled_start");
  });

  it("намуди «Мӯҳлат гузашт» филтри серверии `overdue`-ро мегузорад", () => {
    expect(build({ view: "overdue" }).overdue).toBe(true);
  });

  it("намудҳои «Анҷомёфта» ва «Бекоршуда» коди ҳолати худро мегузоранд", () => {
    expect(build({ view: "completed" }).status).toBe("completed");
    expect(build({ view: "cancelled" }).status).toBe("cancelled");
    expect(activityViewStatus("completed")).toBe("completed");
    expect(activityViewStatus("today")).toBeNull();
  });

  it("парчами «танҳо шахсӣ»-ро ба boolean табдил медиҳад", () => {
    expect(build({ is_private: "true" }).is_private).toBe(true);
    expect(build({ is_private: "" }).is_private).toBeUndefined();
  });

  it("санаи филтр ба лаҳзаи минтақаи ширкат табдил меёбад", () => {
    const params = build({ date_from: "2026-07-01", date_to: "2026-07-31" });
    expect(params.scheduled_after).toBe("2026-06-30T19:00:00.000Z");
    expect(params.scheduled_before).toBe("2026-07-31T18:59:59.000Z");
  });
});

describe("activityQueryEnabled", () => {
  it("намуди «Вазифаҳои ман» бе ID-и корбар дархост НАМЕФИРИСТАД", () => {
    expect(activityQueryEnabled(values({ view: "mine" }), { currentUserId: null })).toBe(false);
  });

  it("бо ID-и корбар ё бо иҷрокунандаи ошкоро дархост мефиристад", () => {
    expect(activityQueryEnabled(values({ view: "mine" }), { currentUserId: "u" })).toBe(true);
    expect(
      activityQueryEnabled(values({ view: "mine", assigned_to: "u-2" }), { currentUserId: null })
    ).toBe(true);
  });

  it("намудҳои дигар ҳамеша дархост мефиристанд", () => {
    expect(activityQueryEnabled(values({ view: "all" }), { currentUserId: null })).toBe(true);
  });
});

describe("ACTIVITY_SORT_FIELDS", () => {
  it("танҳо майдонҳои `ordering_fields`-и backend-ро дар бар мегирад", () => {
    // Рӯйхат айнан аз `CRMActivityViewSet.ordering_fields` гирифта шудааст.
    expect(Object.values(ACTIVITY_SORT_FIELDS).sort()).toEqual(
      ["created_at", "priority", "scheduled_end", "scheduled_start", "status"].sort()
    );
  });
});
