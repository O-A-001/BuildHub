// Ёварони СОФи саҳифаи офисҳо (Phase 4.13).
//
// Ин табдилҳо дар ду ҷои гуногун истифода мешаванд (сохтан ва таҳрир) ва
// маҳз онҳо шакли формаро ба шакли API мебаранд. Санҷиши ҶУДОГОНА ҳатмист:
// тавассути render онҳо танҳо қисман фаро гирифта мешуданд ва ҳар тағйири
// нишондиҳанда нимаи қоидаҳоро хомӯшона мекушт.

import { describe, expect, it } from "vitest";

import {
  WEEKDAYS,
  coordinateValue,
  emptyForm,
  fullWeek,
  hoursToPayload,
  linesToList,
  listToLines,
  movedOrder,
  toWriteBody,
} from "../helpers";

describe("linesToList", () => {
  it("drops empty lines and surrounding whitespace", () => {
    expect(linesToList(" +992 44 600 61 61 \n\n  \n+992900000000")).toEqual([
      "+992 44 600 61 61",
      "+992900000000",
    ]);
  });

  it("collapses duplicates so the backend never sees the same number twice", () => {
    expect(linesToList("+992900000000\n+992900000000")).toEqual(["+992900000000"]);
  });

  it("preserves the order — the first number is the office's main one", () => {
    expect(linesToList("b@x.tj\na@x.tj")).toEqual(["b@x.tj", "a@x.tj"]);
  });

  it("returns an empty list for empty input", () => {
    expect(linesToList("   \n  ")).toEqual([]);
  });
});

describe("listToLines", () => {
  it("round-trips through linesToList", () => {
    const values = ["+992900000000", "+992444444444"];
    expect(linesToList(listToLines(values))).toEqual(values);
  });
});

describe("fullWeek", () => {
  it("always produces seven rows so no day silently disappears", () => {
    expect(fullWeek([])).toHaveLength(WEEKDAYS.length);
  });

  it("marks a missing day as closed rather than leaving it blank", () => {
    expect(fullWeek([])[3]).toEqual({ day: 3, is_closed: true, opens: "", closes: "" });
  });

  it("keeps the published values of the days that exist", () => {
    const rows = fullWeek([{ day: 2, is_closed: false, opens: "09:00", closes: "18:00" }]);
    expect(rows[2]).toEqual({ day: 2, is_closed: false, opens: "09:00", closes: "18:00" });
  });

  it("orders the days from Monday to Sunday", () => {
    const rows = fullWeek([{ day: 6, is_closed: false, opens: "10:00", closes: "14:00" }]);
    expect(rows.map((row) => row.day)).toEqual([...WEEKDAYS]);
  });
});

describe("hoursToPayload", () => {
  it("clears the times of a closed day — the backend rejects the contradiction", () => {
    const payload = hoursToPayload([
      { day: 0, is_closed: true, opens: "09:00", closes: "18:00" },
    ]);
    expect(payload[0]).toEqual({ day: 0, is_closed: true, opens: "", closes: "" });
  });

  it("keeps the times of an open day untouched", () => {
    const payload = hoursToPayload([
      { day: 1, is_closed: false, opens: "09:00", closes: "18:00" },
    ]);
    expect(payload[0]?.opens).toBe("09:00");
  });
});

describe("coordinateValue", () => {
  it("maps an empty field to null, never to zero", () => {
    expect(coordinateValue("   ")).toBeNull();
  });

  it("keeps the decimal string as-is so precision is not lost to a float", () => {
    expect(coordinateValue(" 38.123456 ")).toBe("38.123456");
  });
});

describe("toWriteBody", () => {
  it("never sends publication fields — they move only through publish/unpublish", () => {
    const body = toWriteBody(emptyForm()) as Record<string, unknown>;
    expect(body).not.toHaveProperty("publication_status");
    expect(body).not.toHaveProperty("is_public");
    expect(body).not.toHaveProperty("published_at");
  });

  it("converts the multi-line contact fields into arrays", () => {
    const body = toWriteBody({
      ...emptyForm(),
      phones: "+992900000000\n+992444444444",
      emails: "info@x.tj",
    });
    expect(body.phones).toEqual(["+992900000000", "+992444444444"]);
    expect(body.emails).toEqual(["info@x.tj"]);
  });

  it("sends a full seven-day schedule", () => {
    expect(toWriteBody(emptyForm()).working_hours).toHaveLength(7);
  });

  it("sends null coordinates when the fields are empty", () => {
    const body = toWriteBody(emptyForm());
    expect(body.latitude).toBeNull();
    expect(body.longitude).toBeNull();
  });
});

describe("movedOrder", () => {
  const ids = ["a", "b", "c"];

  it("moves a row up", () => {
    expect(movedOrder(ids, "c", -1)).toEqual(["a", "c", "b"]);
  });

  it("moves a row down", () => {
    expect(movedOrder(ids, "a", 1)).toEqual(["b", "a", "c"]);
  });

  it("refuses to move past the first position", () => {
    expect(movedOrder(ids, "a", -1)).toEqual(ids);
  });

  it("refuses to move past the last position", () => {
    expect(movedOrder(ids, "c", 1)).toEqual(ids);
  });

  it("always returns the COMPLETE list — the backend rejects a partial order", () => {
    expect(movedOrder(ids, "b", 1)).toHaveLength(ids.length);
  });

  it("does not mutate the input", () => {
    movedOrder(ids, "a", 1);
    expect(ids).toEqual(["a", "b", "c"]);
  });
});
