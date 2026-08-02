// Форматкунандаҳои СОФи бахши тамос — бе DOM ва бе дархост.
//
// Ин функсияҳо дар ду ҷои гуногун истифода мешаванд (корти офис ва саҳифаи
// тамос), бинобар ин рафтори онҳо ҶУДОГОНА баста мешавад: агар онҳо танҳо
// тавассути render санҷида мешуданд, як тағйири шакли корт нимаи қоидаҳоро
// хомӯшона мекушт.

import { describe, expect, it } from "vitest";

import {
  addressLine,
  formErrorKey,
  hasContactBlock,
  hasPublicCoordinates,
  hoursText,
  mailtoHref,
  sortedHours,
  telHref,
  weekdayText,
} from "../format";
import { CONTACT, resolveTranslate } from "../messages";
import { makeHiddenOffice, makeOffice } from "./_fixtures";

const t = resolveTranslate("tg");

describe("telHref", () => {
  it("strips every separator so mobile dialers accept the number", () => {
    expect(telHref("+992 44 (600) 61-61")).toBe("tel:+992446006161");
  });

  it("keeps the leading plus — it is the country code, not decoration", () => {
    expect(telHref("+992900000000")).toContain("+992");
  });
});

describe("mailtoHref", () => {
  it("trims the address", () => {
    expect(mailtoHref("  info@example.tj ")).toBe("mailto:info@example.tj");
  });
});

describe("addressLine", () => {
  it("joins only the non-empty parts", () => {
    expect(addressLine(makeOffice())).toBe("к. Рӯдакӣ 55, Сино, Душанбе, Тоҷикистон");
  });

  it("never produces a dangling separator when a part is missing", () => {
    const office = makeOffice({ district: "", country: "" });
    expect(addressLine(office)).toBe("к. Рӯдакӣ 55, Душанбе");
  });

  it("returns an empty string when the office published no address at all", () => {
    const office = makeOffice({ address: "", city: "", district: "", country: "" });
    expect(addressLine(office)).toBe("");
  });
});

describe("hoursText", () => {
  it("renders an open day as an interval", () => {
    expect(hoursText({ day: 0, is_closed: false, opens: "09:00", closes: "18:00" }, t)).toBe(
      "09:00 – 18:00",
    );
  });

  it("renders a closed day with words, never with an empty cell", () => {
    expect(hoursText({ day: 5, is_closed: true, opens: "", closes: "" }, t)).toBe(
      t(CONTACT.hoursClosed),
    );
  });

  it("treats a half-filled interval as closed rather than showing a broken range", () => {
    expect(hoursText({ day: 1, is_closed: false, opens: "09:00", closes: "" }, t)).toBe(
      t(CONTACT.hoursClosed),
    );
  });
});

describe("weekdayText", () => {
  it("never leaks the raw weekday index to the visitor", () => {
    for (let day = 0; day <= 6; day += 1) {
      expect(weekdayText(day, t)).not.toBe(String(day));
    }
  });
});

describe("sortedHours", () => {
  it("orders the days even when the payload is shuffled", () => {
    const rows = [
      { day: 5, is_closed: true, opens: "", closes: "" },
      { day: 0, is_closed: false, opens: "09:00", closes: "18:00" },
    ];
    expect(sortedHours(rows).map((row) => row.day)).toEqual([0, 5]);
  });

  it("does not mutate the input array", () => {
    const rows = [
      { day: 5, is_closed: true, opens: "", closes: "" },
      { day: 0, is_closed: false, opens: "09:00", closes: "18:00" },
    ];
    sortedHours(rows);
    expect(rows[0]?.day).toBe(5);
  });
});

describe("visibility helpers", () => {
  it("reports a contact block only when something is actually published", () => {
    expect(hasContactBlock(makeOffice())).toBe(true);
    expect(hasContactBlock(makeHiddenOffice())).toBe(false);
  });

  it("requires both coordinates before offering a map link", () => {
    expect(hasPublicCoordinates(makeOffice())).toBe(true);
    expect(hasPublicCoordinates(makeOffice({ lng: null }))).toBe(false);
    expect(hasPublicCoordinates(makeHiddenOffice())).toBe(false);
  });
});

describe("formErrorKey", () => {
  it("maps a throttled response to the wait-and-retry message", () => {
    expect(formErrorKey("rate_limited", 429)).toBe(CONTACT.formErrorRateLimited);
  });

  it("maps a 404 to `feature disabled`, not to a network failure", () => {
    expect(formErrorKey("not_found", 404)).toBe(CONTACT.formErrorUnavailable);
  });

  it("maps a transport failure to the network message", () => {
    expect(formErrorKey("network_error", 0)).toBe(CONTACT.formErrorNetwork);
  });

  it("maps a 400 to the field-validation message", () => {
    expect(formErrorKey("validation_error", 400)).toBe(CONTACT.formErrorValidation);
  });

  it("falls back to a retryable message for an unknown server failure", () => {
    expect(formErrorKey("internal_error", 500)).toBe(CONTACT.formErrorNetwork);
  });
});
