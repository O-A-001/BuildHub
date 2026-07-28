// Тестҳои `features/crm/shared/errors.ts`.
//
// ФАРЗИЯИ АСОСӢ: корбар ҲЕҶ ГОҲ матни хоми серверро намебинад. Ҳар паём аз
// луғати i18n меояд ва калид ҳамеша аз рӯи `code`/`status` сохта мешавад.
// Барои исботи ин ҳар тест на танҳо калидро, балки МАТНИ тарҷумашударо низ
// месанҷад ва тафтиш мекунад, ки он ба коди хом баробар НЕСТ.
//
// Ин файл `.ts` аст (на `.tsx`), бинобар ин ҷои JSX `React.createElement`
// истифода мешавад — hook-и `useCrmError` ба `<LocaleProvider>` ниёз дорад.

import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import React from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, LOCALES, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import type { ApiError, ApiErrorDetailField } from "@buildhub/types";
import { LocaleProvider } from "../../../../locale";
import {
  NON_FIELD_KEY,
  crmErrorKey,
  crmErrorMessageFor,
  crmFieldErrors,
  crmRequestId,
  isAbortError,
  isConflictError,
  isForbiddenError,
  isNetworkError,
  isNotFoundError,
  isStaleVersionError,
  useCrmError,
} from "../errors";

/** Хатои сервер бо envelope-и воқеии backend. */
function apiError(
  status: number,
  code: string,
  details: ApiError["details"] = null,
  requestId = "req-1"
): ApiClientError {
  return new ApiClientError(status, {
    code,
    // Матни backend ТОҶИКӢ аст ва барои корбари ru/en тарҷума намешавад —
    // маҳз барои ҳамин ҳеҷ тест интизори ҳамин сатр нест.
    message: "матни хоми backend",
    details,
    request_id: requestId,
  });
}

function field(
  name: string,
  code: string,
  message = "raw"
): ApiErrorDetailField {
  return { field: name, code, message };
}

/** `AbortError`-и воқеӣ — ҳамон тавре, ки `AbortController` месозад. */
function abortError(): Error {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
}

// --- калиди паём -------------------------------------------------------------

/**
 * Кодҳои backend, ки луғати мо матни худро дорад.
 *
 * Рӯйхат аз `packages/i18n/src/crm/errors.ts` гирифта шудааст ва ҳамаи гурӯҳҳоро
 * дар бар мегирад: optimistic locking, контакт, lead/deal, фаъолият, банд,
 * воридот/содирот ва файл.
 */
const MAPPED_CODES: readonly string[] = [
  "stale_version",
  "expected_version_required",
  "invalid_expected_version",
  "conflict",
  "validation_error",
  "permission_denied",
  "not_found",
  "authentication_required",
  "tenant_mismatch",
  "cross_tenant_reference",
  "business_rule_violation",
  "invalid_state_transition",
  "invalid_status_transition",
  "immutable_record",
  "bulk_limit_exceeded",
  "rate_limited",
  "rate_limit_exceeded",
  "service_unavailable",
  "internal_error",
  "idempotency_key_conflict",
  "idempotency_in_progress",
  "duplicate_contact",
  "contact_merge_conflict",
  "invalid_lead_transition",
  "lead_already_converted",
  "invalid_deal_stage_transition",
  "missing_stage_requirements",
  "duplicate_unit_interest",
  "invalid_activity_transition",
  "activity_schedule_conflict",
  "note_not_current",
  "unit_not_available",
  "unit_already_reserved",
  "reservation_expired",
  "reservation_conflict",
  "reservation_not_active",
  "reservation_already_confirmed",
  "invalid_hold_duration",
  "import_invalid_file",
  "import_invalid_headers",
  "import_not_ready",
  "import_already_confirmed",
  "export_not_ready",
  "export_failed",
  "export_expired",
  "file_not_found",
  "file_access_denied",
  "file_too_large",
  "file_type_not_allowed",
  "file_extension_mismatch",
];

describe("crmErrorKey — ҳар коди backend калиди i18n-и худро мегирад", () => {
  it("рӯйхати санҷидашаванда аз 18 код зиёд аст", () => {
    expect(MAPPED_CODES.length).toBeGreaterThanOrEqual(18);
  });

  it.each(MAPPED_CODES)("код «%s» -> crm.errors.<code>", (code) => {
    const error = apiError(400, code);
    expect(crmErrorKey(error)).toBe(`crm.errors.${code}`);
    // Калид бояд дар ҲАР СЕ забон вуҷуд дошта бошад.
    for (const locale of LOCALES) {
      expect(hasTranslation(locale, `crm.errors.${code}`)).toBe(true);
      const text = crmErrorMessageFor(locale, error);
      expect(text).not.toBe("");
      expect(text).not.toBe(code);
      expect(text).not.toContain("crm.errors.");
    }
  });

  it("коди номаълум ба `unknown` меафтад, на ба матни хом", () => {
    const error = apiError(500, "some_brand_new_backend_code");
    expect(crmErrorKey(error)).toBe("crm.errors.unknown");
    const text = crmErrorMessageFor("tg", error);
    expect(text).toBe(translate("tg", "crm.errors.unknown"));
    expect(text).not.toContain("some_brand_new_backend_code");
    expect(text).not.toContain("матни хоми backend");
  });

  it("хатои шабака (`TypeError`-и `fetch`) -> `network`", () => {
    expect(crmErrorKey(new TypeError("Failed to fetch"))).toBe("crm.errors.network");
    expect(crmErrorMessageFor("tg", new TypeError("Failed to fetch"))).toBe(
      translate("tg", "crm.errors.network")
    );
  });

  it("статуси 0 (пайваст қатъ шуд) низ `network` аст", () => {
    expect(crmErrorKey(apiError(0, ""))).toBe("crm.errors.network");
  });

  it("403 ва 401 бе коди шинос -> `forbidden`", () => {
    expect(crmErrorKey(apiError(403, "unmapped"))).toBe("crm.errors.forbidden");
    expect(crmErrorKey(apiError(401, ""))).toBe("crm.errors.forbidden");
  });

  it("404 бе коди шинос -> `notFound`", () => {
    expect(crmErrorKey(apiError(404, "unmapped"))).toBe("crm.errors.notFound");
  });

  it("429 бе коди шинос -> `rate_limit_exceeded`", () => {
    expect(crmErrorKey(apiError(429, "throttled_by_gateway"))).toBe(
      "crm.errors.rate_limit_exceeded"
    );
  });

  it("коди шинос аз статус БОЛОТАР аст", () => {
    // 403 бо коди мушаххас: паёми мушаххас муфидтар аз «иҷозат надоред» аст.
    expect(crmErrorKey(apiError(403, "permission_denied"))).toBe(
      "crm.errors.permission_denied"
    );
    expect(crmErrorKey(apiError(404, "file_not_found"))).toBe("crm.errors.file_not_found");
    expect(crmErrorKey(apiError(429, "rate_limited"))).toBe("crm.errors.rate_limited");
  });

  it("объекти тамоман бегона -> `unknown`", () => {
    expect(crmErrorKey(null)).toBe("crm.errors.unknown");
    expect(crmErrorKey(undefined)).toBe("crm.errors.unknown");
    expect(crmErrorKey("сатр")).toBe("crm.errors.unknown");
    expect(crmErrorKey(new Error("boom"))).toBe("crm.errors.unknown");
  });

  it("паём барои ҳар се забон ФАРҚ мекунад (тарҷума воқеан кор мекунад)", () => {
    const error = apiError(409, "stale_version");
    const texts = LOCALES.map((locale) => crmErrorMessageFor(locale, error));
    expect(new Set(texts).size).toBe(LOCALES.length);
  });
});

// --- предикатҳо --------------------------------------------------------------

describe("предикатҳои хато", () => {
  it("`isAbortError` танҳо барои хатои номи AbortError", () => {
    expect(isAbortError(abortError())).toBe(true);
    expect(isAbortError(new Error("boom"))).toBe(false);
    expect(isAbortError(new TypeError("Failed to fetch"))).toBe(false);
    expect(isAbortError(null)).toBe(false);
  });

  it("`isNetworkError` танҳо `TypeError`-и соф аст", () => {
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    // Сервер ҷавоб дод -> ин хатои шабака НЕСТ.
    expect(isNetworkError(apiError(500, "internal_error"))).toBe(false);
    expect(isNetworkError(abortError())).toBe(false);
    expect(isNetworkError(new Error("boom"))).toBe(false);
  });

  it("`isStaleVersionError` танҳо ба `stale_version` ҷавоб медиҳад", () => {
    expect(isStaleVersionError(apiError(409, "stale_version"))).toBe(true);
    // Дигар 409-ҳо низоъи ДОМЕН мебошанд, на версия.
    expect(isStaleVersionError(apiError(409, "unit_already_reserved"))).toBe(false);
    expect(isStaleVersionError(apiError(409, "reservation_conflict"))).toBe(false);
    expect(isStaleVersionError(new Error("stale_version"))).toBe(false);
  });

  it("`isConflictError` ҳар 409-ро мегирад", () => {
    expect(isConflictError(apiError(409, "unit_already_reserved"))).toBe(true);
    expect(isConflictError(apiError(409, "stale_version"))).toBe(true);
    expect(isConflictError(apiError(400, "validation_error"))).toBe(false);
  });

  it("`isForbiddenError` 401 ва 403-ро мегирад", () => {
    expect(isForbiddenError(apiError(401, "authentication_required"))).toBe(true);
    expect(isForbiddenError(apiError(403, "permission_denied"))).toBe(true);
    expect(isForbiddenError(apiError(404, "not_found"))).toBe(false);
  });

  it("`isNotFoundError` танҳо 404", () => {
    expect(isNotFoundError(apiError(404, "not_found"))).toBe(true);
    expect(isNotFoundError(apiError(410, "not_found"))).toBe(false);
  });

  it("`crmRequestId` рамзи дархостро медиҳад, вагарна сатри холӣ", () => {
    expect(crmRequestId(apiError(500, "internal_error", null, "req-abc-123"))).toBe(
      "req-abc-123"
    );
    expect(crmRequestId(new Error("boom"))).toBe("");
    expect(crmRequestId(null)).toBe("");
  });
});

// --- хатоҳои майдонҳо --------------------------------------------------------

describe("crmFieldErrors — панҷ шакли воқеии `details`", () => {
  it("массиви валидатсия: ҳар майдон паёми маҳаллисозишуда мегирад", () => {
    const error = apiError(400, "validation_error", [
      field("email", "invalid_email"),
      field("phone", "required"),
      field("total_amount", "max_digits"),
    ]);

    expect(crmFieldErrors("tg", error)).toEqual({
      email: translate("tg", "crm.validation.invalidEmail"),
      phone: translate("tg", "crm.validation.required"),
      total_amount: translate("tg", "crm.validation.tooLarge"),
    });
  });

  it("майдони бе ном калиди `non_field_errors` мегирад", () => {
    const error = apiError(400, "validation_error", [
      field("", "invalid"),
      field("non_field_errors", "required"),
    ]);
    const result = crmFieldErrors("tg", error);
    expect(NON_FIELD_KEY).toBe("non_field_errors");
    // Аввалин хатои ҳамон майдон нигоҳ дошта мешавад.
    expect(result[NON_FIELD_KEY]).toBe(translate("tg", "crm.validation.invalid"));
    expect(Object.keys(result)).toEqual([NON_FIELD_KEY]);
  });

  it("аввалин хатои майдон паёми дуюмро НАМЕПӮШОНАД", () => {
    const error = apiError(400, "validation_error", [
      field("name", "required"),
      field("name", "max_length"),
    ]);
    expect(crmFieldErrors("tg", error).name).toBe(translate("tg", "crm.validation.required"));
  });

  it("коди валидатсияи НОМАЪЛУМ ба `invalid` меафтад, на ба матни хом", () => {
    const error = apiError(400, "validation_error", [field("stage", "brand_new_rule")]);
    const result = crmFieldErrors("tg", error);
    expect(result.stage).toBe(translate("tg", "crm.validation.invalid"));
    expect(result.stage).not.toContain("brand_new_rule");
    expect(result.stage).not.toBe("raw");
  });

  it("унсури вайрони массив хомӯшона партофта мешавад", () => {
    const error = apiError(400, "validation_error", [
      { field: 5, code: "required" } as unknown as ApiErrorDetailField,
      null as unknown as ApiErrorDetailField,
      field("email", "required"),
    ]);
    expect(crmFieldErrors("tg", error)).toEqual({
      email: translate("tg", "crm.validation.required"),
    });
  });

  it("`AppError` бо ЯК майдон (`{field: \"outcome\"}`)", () => {
    const error = apiError(400, "business_rule_violation", { field: "outcome" });
    expect(crmFieldErrors("tg", error)).toEqual({
      outcome: translate("tg", "crm.errors.business_rule_violation"),
    });
  });

  it("`AppError` бо ЧАНД майдон (`{fields: [...]}`)", () => {
    const error = apiError(400, "activity_schedule_conflict", {
      fields: ["scheduled_start", "scheduled_end"],
      reason: "overlap",
    });
    const message = translate("tg", "crm.errors.activity_schedule_conflict");
    expect(crmFieldErrors("tg", error)).toEqual({
      scheduled_start: message,
      scheduled_end: message,
    });
  });

  it("объекти техникӣ бе ному нишони майдон объекти ХОЛӢ медиҳад", () => {
    expect(crmFieldErrors("tg", apiError(429, "rate_limited", { retry_after: 30 }))).toEqual({});
    expect(
      crmFieldErrors("tg", apiError(401, "authentication_required", { reason: "token_expired" }))
    ).toEqual({});
  });

  it("`details: null` ва хатои ғайри-API объекти холӣ медиҳанд", () => {
    expect(crmFieldErrors("tg", apiError(500, "internal_error", null))).toEqual({});
    expect(crmFieldErrors("tg", new Error("boom"))).toEqual({});
    expect(crmFieldErrors("tg", null)).toEqual({});
  });

  it("забон паёми майдонро воқеан иваз мекунад", () => {
    const error = apiError(400, "validation_error", [field("email", "invalid_email")]);
    const tg = crmFieldErrors("tg", error).email;
    const ru = crmFieldErrors("ru", error).email;
    const en = crmFieldErrors("en", error).email;
    expect(new Set([tg, ru, en]).size).toBe(3);
  });
});

// --- hook --------------------------------------------------------------------

/** `<LocaleProvider>` бо забони пешакӣ гузошташуда (ҳамон роҳи корбари воқеӣ). */
function localeWrapper(locale: Locale) {
  window.localStorage.setItem("bh.locale", locale);
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(LocaleProvider, null, children);
  };
}

describe("useCrmError", () => {
  it("`message(null)` сатри холӣ медиҳад, на «хатои номаълум»", () => {
    const { result } = renderHook(() => useCrmError(), { wrapper: localeWrapper("tg") });
    expect(result.current.message(null)).toBe("");
    expect(result.current.message(undefined)).toBe("");
  });

  it("паёмро бо забони ҶОРӢ медиҳад", () => {
    const error = apiError(409, "stale_version");

    const tg = renderHook(() => useCrmError(), { wrapper: localeWrapper("tg") });
    expect(tg.result.current.message(error)).toBe(translate("tg", "crm.errors.stale_version"));

    const en = renderHook(() => useCrmError(), { wrapper: localeWrapper("en") });
    expect(en.result.current.message(error)).toBe(translate("en", "crm.errors.stale_version"));
  });

  it("`isStale`/`isConflict`/`requestId`/`fieldErrors` ҳамон рафтори функсияҳои софро доранд", () => {
    const { result } = renderHook(() => useCrmError(), { wrapper: localeWrapper("ru") });
    const stale = apiError(409, "stale_version", null, "req-9");
    const domain = apiError(409, "unit_already_reserved");

    expect(result.current.isStale(stale)).toBe(true);
    expect(result.current.isStale(domain)).toBe(false);
    expect(result.current.isConflict(domain)).toBe(true);
    expect(result.current.requestId(stale)).toBe("req-9");
    expect(
      result.current.fieldErrors(
        apiError(400, "validation_error", [field("email", "invalid_email")])
      )
    ).toEqual({ email: translate("ru", "crm.validation.invalidEmail") });
  });

  it("забони пешфарзи барнома `tg` аст ва он манбаи санҷиши мавҷудияти калид аст", () => {
    expect(DEFAULT_LOCALE).toBe("tg");
    expect(hasTranslation(DEFAULT_LOCALE, "crm.errors.unknown")).toBe(true);
  });
});
