// Қабати шабакаи формаи оммавӣ (Phase 4.9).
//
// Мебандад:
//   * баданаи дархост ТАНҲО майдонҳои қарордоди backend-ро дорад (allowlist,
//     баробарии маҷмӯи калидҳо — на subset);
//   * майдони дом ҲАМЕША фиристода мешавад (холӣ будани он қисми қарордод аст);
//   * ҳеҷ exception: хатои шабака ҳамчун натиҷаи типдор бармегардад;
//   * кодҳои хатои backend ба кодҳои луғат дуруст харита мешаванд;
//   * ҷавоби вайроншуда «муваффақият»-и бардурӯғ намедиҳад.

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  INQUIRY_PATHS,
  buildRequestBody,
  createIdempotencyKey,
  submitInquiry,
} from "../api";
import { emptyInquiryValue } from "../validation";
import type { InquiryFormValue } from "../types";

function value(overrides: Partial<InquiryFormValue> = {}): InquiryFormValue {
  return emptyInquiryValue({
    fullName: "  Аҳмад Раҳимов  ",
    phone: " +992 44 600 61 61 ",
    email: " ahmad@example.com ",
    message: "Салом",
    consent: true,
    ...overrides,
  });
}

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** URL-и n-умин даъвати `fetch` (бо санҷиши ошкоро — на `!`). */
function calledUrl(fetchMock: ReturnType<typeof vi.fn>, index = 0): string {
  const call = fetchMock.mock.calls[index];
  if (!call) throw new Error(`fetch #${index} даъват нашуд`);
  return String(call[0]);
}

const SUCCESS = {
  reference: "INQ-2026-000001",
  status: "received",
  message_key: "public.inquiry.success.message",
  next_steps: ["public.inquiry.success.step.review"],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("buildRequestBody", () => {
  it("барои муроҷиат маҷмӯи ДАҚИҚи калидҳоро месозад", () => {
    const body = buildRequestBody({ kind: "inquiry", value: value() });
    expect(new Set(Object.keys(body))).toEqual(
      new Set([
        "full_name",
        "phone",
        "email",
        "message",
        "preferred_language",
        "consent",
        "marketing_consent",
        "company_website",
        "topic",
      ])
    );
  });

  it("барои дархости банд майдонҳои худро мефиристад", () => {
    const body = buildRequestBody({
      kind: "reservation",
      value: value({ financingType: "mortgage", contactTime: "evening" }),
      apartment: "a-101",
    });
    expect(body.financing_type).toBe("mortgage");
    expect(body.preferred_contact_time).toBe("evening");
    expect(body.apartment).toBe("a-101");
    // Мавзӯъ ба дархости банд тааллуқ надорад.
    expect(body).not.toHaveProperty("topic");
  });

  it("фосилаҳои атрофи ном, телефон ва email-ро мебурад", () => {
    const body = buildRequestBody({ kind: "inquiry", value: value() });
    expect(body.full_name).toBe("Аҳмад Раҳимов");
    expect(body.phone).toBe("+992 44 600 61 61");
    expect(body.email).toBe("ahmad@example.com");
  });

  it("майдони домро ҳамеша мефиристад", () => {
    const body = buildRequestBody({ kind: "inquiry", value: value() });
    expect(body.company_website).toBe("");
  });

  it("ризоиятро ҳамчун boolean мефиристад, на ҳамчун сатр", () => {
    const body = buildRequestBody({ kind: "inquiry", value: value({ consent: true }) });
    expect(body.consent).toBe(true);
    expect(buildRequestBody({ kind: "inquiry", value: value({ consent: false }) }).consent).toBe(
      false
    );
  });

  it("майдонҳои ихтиёриро танҳо ҳангоми мавҷудият меафзояд", () => {
    const bare = buildRequestBody({ kind: "inquiry", value: value() });
    expect(bare).not.toHaveProperty("source_page");
    expect(bare).not.toHaveProperty("idempotency_key");
    const rich = buildRequestBody({
      kind: "inquiry",
      value: value(),
      sourcePage: "/tg/apartments/a-101",
      idempotencyKey: "abcdefgh",
    });
    expect(rich.source_page).toBe("/tg/apartments/a-101");
    expect(rich.idempotency_key).toBe("abcdefgh");
  });
});

describe("createIdempotencyKey", () => {
  it("ба формати қабулшавандаи backend мувофиқ аст", () => {
    for (let index = 0; index < 20; index += 1) {
      expect(createIdempotencyKey()).toMatch(/^[A-Za-z0-9._:-]{8,64}$/);
    }
  });

  it("ҳар бор калиди НАВ медиҳад", () => {
    const keys = new Set(Array.from({ length: 20 }, () => createIdempotencyKey()));
    expect(keys.size).toBe(20);
  });
});

describe("submitInquiry", () => {
  it("ба роҳи дурусти endpoint меравад", async () => {
    const fetchMock = mockFetch(201, SUCCESS);
    await submitInquiry({ kind: "reservation", value: value(), apartment: "a-101" });
    expect(calledUrl(fetchMock)).toContain(INQUIRY_PATHS.reservation);
  });

  it("забонро ҳамчун query мефиристад", async () => {
    const fetchMock = mockFetch(201, SUCCESS);
    await submitInquiry({ kind: "inquiry", value: value(), locale: "ru" });
    expect(calledUrl(fetchMock)).toContain("?locale=ru");
  });

  it("ҷавоби муваффақро бармегардонад", async () => {
    mockFetch(201, SUCCESS);
    const outcome = await submitInquiry({ kind: "inquiry", value: value() });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data.reference).toBe("INQ-2026-000001");
      expect(outcome.data.next_steps).toEqual(["public.inquiry.success.step.review"]);
    }
  });

  it("`reference: null` (дархости хомӯшона партофташуда) -ро нигоҳ медорад", async () => {
    mockFetch(202, { ...SUCCESS, reference: null });
    const outcome = await submitInquiry({ kind: "inquiry", value: value() });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.data.reference).toBeNull();
  });

  it("хатои шабакаро ба код табдил медиҳад ва exception намепартояд", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("offline"))
    );
    const outcome = await submitInquiry({ kind: "inquiry", value: value() });
    expect(outcome).toEqual({ ok: false, error: { code: "network", fields: {} } });
  });

  it.each([
    [429, "rate_limited", "rateLimited"],
    [404, "apartment_not_public", "notFound"],
    [400, "validation_error", "generic"],
    [500, "internal_error", "generic"],
  ])("HTTP %s (%s) -> коди луғати %s", async (status, code, expected) => {
    mockFetch(status as number, { error: { code } });
    const outcome = await submitInquiry({ kind: "inquiry", value: value() });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.error.code).toBe(expected);
  });

  it("дарвозаи хомӯши feature-ро аз 404-и оддӣ фарқ мекунад", async () => {
    mockFetch(404, {
      error: { code: "not_found", details: { reason: "PUBLIC_CONTACT_FORM_DISABLED" } },
    });
    const outcome = await submitInquiry({ kind: "inquiry", value: value() });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.error.code).toBe("disabled");
  });

  it("ҷавоби вайроншуда муваффақияти бардурӯғ намедиҳад", async () => {
    mockFetch(201, { unexpected: true });
    const outcome = await submitInquiry({ kind: "inquiry", value: value() });
    expect(outcome.ok).toBe(false);
  });

  it("баданаи ғайри-JSON низ ба хатои тоза меафтад", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error("not json");
        },
      } as unknown as Response)
    );
    const outcome = await submitInquiry({ kind: "inquiry", value: value() });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.error.code).toBe("generic");
  });
});
