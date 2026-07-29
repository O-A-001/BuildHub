// Тестҳои қисми СОФи домени банд: ҳисоби мӯҳлат, хондани `details`-и хатоҳо ва
// табдили филтрҳо.
//
// Ин функсияҳо бе render санҷида мешаванд — маҳз онҳо мантиқи хатарнокро дар
// бар мегиранд (кадом рақам ба сервер меравад, кадом паём ба корбар).

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@buildhub/api-client";
import { translate } from "@buildhub/i18n";
import { RESERVATION_FILTER_DEFAULTS, toReservationFilters } from "../api";
import { newHoldHref } from "../constants";
import { isUnitStaleError, reservationConflictInfo } from "../errors";
import { unitStatusLabel } from "../labels";
import { formatHoldDuration, holdDurationParts, useHoldCountdown } from "../useHoldCountdown";

/** Матни воҳид барои тест — калидро ҳамон тавр бармегардонад. */
const unit = (key: "unitDay" | "unitHour" | "unitMinute" | "unitSecond"): string => key;

const HOUR = 3_600_000;
const MINUTE = 60_000;

describe("holdDurationParts", () => {
  it("миллисонияро ба рӯз/соат/дақиқа/сония тақсим мекунад", () => {
    expect(holdDurationParts(2 * 86_400_000 + 3 * HOUR + 4 * MINUTE + 5000)).toEqual({
      days: 2,
      hours: 3,
      minutes: 4,
      seconds: 5,
    });
  });

  it("қимати манфиро ба сифр меорад — «-3 дақиқа» матни бемаънист", () => {
    expect(holdDurationParts(-10_000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});

describe("formatHoldDuration", () => {
  it("ду воҳиди калонтаринро мегирад, вақте рӯз ҳаст", () => {
    expect(formatHoldDuration(2 * 86_400_000 + 5 * HOUR + 30 * MINUTE, unit)).toBe(
      "2 unitDay 5 unitHour"
    );
  });

  it("дар доираи як рӯз соат ва дақиқа медиҳад", () => {
    expect(formatHoldDuration(5 * HOUR + 30 * MINUTE + 12_000, unit)).toBe("5 unitHour 30 unitMinute");
  });

  it("дар соати охирин сония низ муҳим мешавад", () => {
    expect(formatHoldDuration(9 * MINUTE + 7000, unit)).toBe("9 unitMinute 7 unitSecond");
  });
});

describe("useHoldCountdown", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("бе мӯҳлат ҳеҷ рақам намедиҳад", () => {
    const { result } = renderHook(() => useHoldCountdown(null));
    expect(result.current.remainingMs).toBeNull();
    expect(result.current.reachedZero).toBe(false);
  });

  it("боқимондаро аз манбаи вақти додашуда ҳисоб мекунад", () => {
    const now = vi.fn(() => Date.parse("2026-07-28T12:00:00Z"));
    const { result } = renderHook(() =>
      useHoldCountdown("2026-07-28T14:30:00Z", { now })
    );
    expect(result.current.remainingMs).toBe(2 * HOUR + 30 * MINUTE);
  });

  it("ҳангоми ба сифр расидан ЯК бор сигнал медиҳад — на ҳар сония", () => {
    vi.useFakeTimers();
    let clock = Date.parse("2026-07-28T12:00:00Z");
    const onReachedZero = vi.fn();

    renderHook(() =>
      useHoldCountdown("2026-07-28T12:00:03Z", { now: () => clock, onReachedZero })
    );

    expect(onReachedZero).not.toHaveBeenCalled();

    act(() => {
      clock += 5000;
      vi.advanceTimersByTime(3000);
    });
    expect(onReachedZero).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    // Таймер пас аз сифр меистад — такрори сигнал нест.
    expect(onReachedZero).toHaveBeenCalledTimes(1);
  });
});

/** Хатои API бо коди ва `details`-и додашуда. */
function apiError(
  status: number,
  code: string,
  details: ApiClientError["details"]
): ApiClientError {
  return new ApiClientError(status, { code, message: "x", details, request_id: "req" });
}

describe("reservationConflictInfo", () => {
  it("банди рақибро бо рақами он мешиносад", () => {
    const info = reservationConflictInfo(
      apiError(409, "unit_already_reserved", {
        unit_id: "u-1",
        reservation_id: "r-9",
        reservation_number: "RES-9",
        reservation_status: "active",
      })
    );
    expect(info).toMatchObject({
      kind: "unitTaken",
      reservationId: "r-9",
      reservationNumber: "RES-9",
    });
  });

  it("ихтилофи ҳамзамониро ҷудо мекунад — он ҷо рақами рақиб нест", () => {
    const info = reservationConflictInfo(
      apiError(409, "unit_already_reserved", {
        reason: "concurrent_hold",
        constraint: "uq_reservation_active_unit",
      })
    );
    expect(info?.kind).toBe("concurrent");
    expect(info?.reservationId).toBeNull();
  });

  it("ҳолатҳои иҷозатдодашударо аз сервер мегирад", () => {
    const info = reservationConflictInfo(
      apiError(409, "unit_not_available", {
        unit_id: "u-1",
        status: "sold",
        allowed_statuses: ["available", "draft"],
      })
    );
    expect(info).toMatchObject({
      kind: "unitNotAvailable",
      unitStatus: "sold",
      allowedStatuses: ["available", "draft"],
    });
  });

  it("ҳадди мӯҳлатро аз сервер мегирад, на аз frontend", () => {
    const info = reservationConflictInfo(
      apiError(409, "reservation_conflict", { reason: "max_hold_exceeded", max_hours: 72 })
    );
    expect(info).toMatchObject({ kind: "maxHold", maxHours: 72 });
  });

  it("409-и дигари домен (`not_hold_owner`) ба блоки махсус намеафтад", () => {
    expect(
      reservationConflictInfo(
        apiError(409, "reservation_conflict", { reason: "not_hold_owner", unit_id: "u-1" })
      )
    ).toBeNull();
  });

  it("шакли ғайричашмдошти `details` барномаро намешиканад", () => {
    expect(reservationConflictInfo(apiError(409, "unit_already_reserved", null))?.kind).toBe(
      "concurrent"
    );
    expect(
      reservationConflictInfo(
        apiError(400, "validation_error", [{ field: "unit", code: "required", message: "x" }])
      )
    ).toBeNull();
  });

  it("хатои ғайри-API `null` медиҳад", () => {
    expect(reservationConflictInfo(new Error("boom"))).toBeNull();
    expect(reservationConflictInfo(null)).toBeNull();
  });
});

describe("isUnitStaleError", () => {
  it("версияи кӯҳнаи ОБЪЕКТро аз версияи кӯҳнаи БАНД фарқ мекунад", () => {
    const unitStale = apiError(409, "stale_version", {
      reason: "row_version_mismatch",
      entity_type: "unit",
      entity_id: "u-1",
    });
    const reservationStale = apiError(409, "stale_version", {
      reason: "row_version_mismatch",
      entity_type: "reservation",
      entity_id: "r-1",
    });
    expect(isUnitStaleError(unitStale)).toBe(true);
    expect(isUnitStaleError(reservationStale)).toBe(false);
  });
});

describe("toReservationFilters", () => {
  const base = { ...RESERVATION_FILTER_DEFAULTS, page: 1, page_size: 25 };

  it("майдонҳои холиро ба сервер намефиристад", () => {
    expect(toReservationFilters(base)).toEqual({
      page: 1,
      page_size: 25,
      ordering: "-created_at",
    });
  });

  it("`active`-ро ба boolean табдил медиҳад", () => {
    expect(toReservationFilters({ ...base, active: "true" }).active).toBe(true);
    expect(toReservationFilters({ ...base, active: "false" }).active).toBe(false);
    expect(toReservationFilters({ ...base, active: "" }).active).toBeUndefined();
  });

  it("филтрҳои доменро бо номи ВОҚЕИИ backend мефиристад", () => {
    const filters = toReservationFilters({
      ...base,
      status: "active",
      reservation_type: "soft_hold",
      deposit_status: "pending",
      project: "p-1",
      unit: "u-1",
      contact: "c-1",
      assigned_to: "user-1",
      expires_after: "2026-07-28T00:00",
      expires_before: "2026-07-29T00:00",
      search: "RES-1",
    });
    expect(filters).toMatchObject({
      status: "active",
      reservation_type: "soft_hold",
      deposit_status: "pending",
      project: "p-1",
      unit: "u-1",
      contact: "c-1",
      assigned_to: "user-1",
      expires_after: "2026-07-28T00:00",
      expires_before: "2026-07-29T00:00",
      search: "RES-1",
    });
  });
});

describe("newHoldHref", () => {
  it("танҳо қиматҳои пурро ба суроға мегузорад", () => {
    expect(newHoldHref({ unit: "u-1", contact: null, lead: "", opportunity: undefined })).toBe(
      "/crm/reservations/new?unit=u-1"
    );
  });

  it("бе контекст суроғаи тозаро медиҳад", () => {
    expect(newHoldHref({})).toBe("/crm/reservations/new");
  });
});

describe("unitStatusLabel", () => {
  const t = (key: string): string => translate("tg", key);

  it("ҳолати маълумро аз луғати Phase 2 мегирад", () => {
    expect(unitStatusLabel("tg", t, "available")).toBe(translate("tg", "status.available"));
  });

  it("коди номаълумро ҳамчун матни хом НАМЕДИҲАД", () => {
    const label = unitStatusLabel("tg", t, "some_future_status");
    expect(label).toBe(translate("tg", "crm.common.unknown"));
    expect(label).not.toContain("some_future_status");
  });

  it("қимати холиро «муайян нашудааст» мегӯяд", () => {
    expect(unitStatusLabel("tg", t, "")).toBe(translate("tg", "crm.common.notSet"));
    expect(unitStatusLabel("tg", t, null)).toBe(translate("tg", "crm.common.notSet"));
  });
});
