// Валидатсияи формаи оммавӣ (Phase 4.9).
//
// Инварианти муҳим: валидатсияи КЛИЕНТ ҳеҷ гоҳ аз валидатсияи BACKEND сахттар
// нест. Агар мебуд, вуруди комилан дуруст (масалан рақами маҳаллии бе коди
// кишвар) рад мешуд ва корбар сабабро намефаҳмид. Ҳадҳо ин ҷо ошкоро бо ҳамон
// қиматҳои `apps/public_site/antispam.py` муқоиса мешаванд.

import { describe, expect, it } from "vitest";

import {
  MAX_MESSAGE_LENGTH,
  MAX_PHONE_DIGITS,
  MIN_PHONE_DIGITS,
  emptyInquiryValue,
  firstErrorField,
  hasErrors,
  isValidEmail,
  isValidPhone,
  phoneDigits,
  validateInquiry,
} from "../validation";
import type { InquiryFormValue } from "../types";

function filled(overrides: Partial<InquiryFormValue> = {}): InquiryFormValue {
  return emptyInquiryValue({
    fullName: "Аҳмад Раҳимов",
    phone: "+992 44 600 61 61",
    email: "ahmad@example.com",
    message: "Салом",
    consent: true,
    ...overrides,
  });
}

describe("ҳадҳо ба backend мувофиқанд", () => {
  it("ҳамон қиматҳои `antispam.py`", () => {
    expect(MAX_MESSAGE_LENGTH).toBe(2000);
    expect(MIN_PHONE_DIGITS).toBe(9);
    expect(MAX_PHONE_DIGITS).toBe(15);
  });
});

describe("phoneDigits", () => {
  it("ҳама чизи ғайрирақамро мепартояд", () => {
    expect(phoneDigits("+992 (44) 600-61-61")).toBe("992446006161");
    expect(phoneDigits("")).toBe("");
  });
});

describe("isValidPhone", () => {
  it.each([
    "+992 44 600 61 61",
    "992-44-600-61-61",
    "(44) 600 61 61",
    "0446006161",
    "+1 202 555 0143",
  ])("шакли маъмулиро қабул мекунад: %s", (value) => {
    expect(isValidPhone(value)).toBe(true);
  });

  it.each(["", "12", "abc", "1234567", "9".repeat(20)])(
    "шакли нодурустро рад мекунад: %s",
    (value) => {
      expect(isValidPhone(value)).toBe(false);
    }
  );
});

describe("isValidEmail", () => {
  it.each(["ali@example.com", "a.b+c@sub.example.co"])("қабул мекунад: %s", (value) => {
    expect(isValidEmail(value)).toBe(true);
  });

  it.each(["", "ali", "ali@", "@example.com", "ali@example", "a b@example.com", "a@@b.com"])(
    "рад мекунад: %s",
    (value) => {
      expect(isValidEmail(value)).toBe(false);
    }
  );
});

describe("validateInquiry", () => {
  it("формаи дуруст хато надорад", () => {
    const errors = validateInquiry(filled());
    expect(errors).toEqual({});
    expect(hasErrors(errors)).toBe(false);
  });

  it("номи холӣ ва номи кӯтоҳ кодҳои гуногун медиҳанд", () => {
    expect(validateInquiry(filled({ fullName: "  " })).fullName).toBe("name.required");
    expect(validateInquiry(filled({ fullName: "A" })).fullName).toBe("name.tooShort");
  });

  it("телефони холӣ ва нодуруст кодҳои гуногун медиҳанд", () => {
    expect(validateInquiry(filled({ phone: "" })).phone).toBe("phone.required");
    expect(validateInquiry(filled({ phone: "123" })).phone).toBe("phone.invalid");
  });

  it("email ихтиёрист, вале агар бошад — дуруст", () => {
    expect(validateInquiry(filled({ email: "" })).email).toBeUndefined();
    expect(validateInquiry(filled({ email: "nope" })).email).toBe("email.invalid");
  });

  it("паём ихтиёрист ва танҳо дарозии он маҳдуд аст", () => {
    expect(validateInquiry(filled({ message: "" })).message).toBeUndefined();
    expect(validateInquiry(filled({ message: "x".repeat(MAX_MESSAGE_LENGTH) })).message).toBe(
      undefined
    );
    expect(
      validateInquiry(filled({ message: "x".repeat(MAX_MESSAGE_LENGTH + 1) })).message
    ).toBe("message.tooLong");
  });

  it("ризоият ҲАТМИСТ", () => {
    expect(validateInquiry(filled({ consent: false })).consent).toBe("consent.required");
  });

  it("квартира танҳо барои дархости банд ҳатмист", () => {
    expect(validateInquiry(filled(), { requireApartment: false }).apartment).toBeUndefined();
    expect(validateInquiry(filled(), { requireApartment: true }).apartment).toBe(
      "apartment.required"
    );
    expect(
      validateInquiry(filled(), { requireApartment: true, apartment: "a-101" }).apartment
    ).toBeUndefined();
  });
});

describe("firstErrorField", () => {
  it("тартиби собит дорад (ҳамон тартиби намоиш)", () => {
    const errors = validateInquiry(
      emptyInquiryValue({ fullName: "", phone: "", consent: false })
    );
    expect(firstErrorField(errors)).toBe("fullName");
    expect(firstErrorField({ consent: "consent.required" })).toBe("consent");
    expect(firstErrorField({})).toBeNull();
  });
});

describe("emptyInquiryValue", () => {
  it("ҳамаи майдонҳо назоратшаванда ва бехатаранд", () => {
    const value = emptyInquiryValue();
    expect(value.consent).toBe(false);
    expect(value.marketingConsent).toBe(false);
    // Дом ҳамеша холӣ сар мешавад — вагарна ҳар корбар «бот» мешуд.
    expect(value.companyWebsite).toBe("");
    expect(value.topic).toBe("general");
    expect(value.financingType).toBe("unknown");
    expect(value.contactTime).toBe("any");
  });

  it("override-ро эҳтиром мекунад", () => {
    expect(emptyInquiryValue({ topic: "apartment" }).topic).toBe("apartment");
  });
});
