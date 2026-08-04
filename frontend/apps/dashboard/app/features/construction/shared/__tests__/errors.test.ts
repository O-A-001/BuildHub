// Тестҳои коркарди хатоҳои модули сохтмон.
//
// ФАРЗИЯҲОИ АСОСӢ:
//   * рӯйхати кодҳо бо `apps/common/api/errors.py` мувофиқ аст — литерали
//     МУСТАҚИЛ (ҳамон қоидаи `contracts.test.ts`);
//   * `constructionErrorKey` СОФ аст ва аз мавҷудияти луғат ВОБАСТА НЕСТ:
//     ҳар коди домен ҳамеша калиди худро мегирад;
//   * 409-и ВЕРСИЯ аз 409-и ДОМЕН ҷудо мешавад — вагарна корбар диалоги «нав
//     кунед»-ро мегирифт ва бефоида давр мезад.

import { describe, expect, it } from "vitest";
import { ApiClientError } from "@buildhub/api-client";
import { translate } from "@buildhub/i18n";
import {
  CONSTRUCTION_DOMAIN_CONFLICT_CODES,
  CONSTRUCTION_ERROR_CODES,
  constructionErrorKey,
  constructionFieldErrors,
  constructionRequestId,
  isAbortError,
  isBusinessRuleError,
  isConflictError,
  isConstructionErrorCode,
  isDomainConflictError,
  isForbiddenError,
  isNetworkError,
  isNotFoundError,
  isStaleVersionError,
  NON_FIELD_KEY,
  requiredPermissionFromError,
} from "../errors";

/**
 * Литерали МУСТАҚИЛ: дастӣ аз `apps/common/api/errors.py` (`ErrorCode`, бахши
 * «Phase 5») ва аз ду коди умумӣ, ки хидматҳои сохтмон мепартоянд.
 *
 * Ин рӯйхат аз `CONSTRUCTION_ERROR_CODES` ВОБАСТА НЕСТ.
 */
const BACKEND_CODES = [
  "construction_project_not_found",
  "wbs_node_not_found",
  "wbs_cycle_detected",
  "wbs_move_invalid",
  "schedule_date_invalid",
  "dependency_cycle_detected",
  "dependency_cross_project",
  "milestone_transition_invalid",
  "task_transition_invalid",
  "task_blocked_by_dependency",
  "task_checklist_incomplete",
  "daily_report_already_exists",
  "daily_report_transition_invalid",
  "progress_measurement_invalid",
  "progress_exceeds_plan",
  "inspection_result_incomplete",
  "inspection_critical_failure",
  "defect_transition_invalid",
  "defect_verification_required",
  "document_revision_conflict",
  "document_not_approved",
  "construction_wrong_tenant",
  "construction_location_invalid",
  "hierarchy_mismatch",
  "cross_tenant_reference",
];

/** `DEFAULT_HTTP_STATUS`-и backend барои ҳамон кодҳо. */
const BACKEND_STATUS: Record<string, number> = {
  construction_project_not_found: 404,
  wbs_node_not_found: 404,
  wbs_cycle_detected: 422,
  wbs_move_invalid: 422,
  schedule_date_invalid: 422,
  dependency_cycle_detected: 422,
  dependency_cross_project: 422,
  milestone_transition_invalid: 422,
  task_transition_invalid: 422,
  task_blocked_by_dependency: 422,
  task_checklist_incomplete: 422,
  daily_report_already_exists: 409,
  daily_report_transition_invalid: 422,
  progress_measurement_invalid: 422,
  progress_exceeds_plan: 422,
  inspection_result_incomplete: 422,
  inspection_critical_failure: 422,
  defect_transition_invalid: 422,
  defect_verification_required: 422,
  document_revision_conflict: 409,
  document_not_approved: 422,
  construction_wrong_tenant: 404,
  construction_location_invalid: 422,
  hierarchy_mismatch: 422,
  cross_tenant_reference: 422,
};

/** Хатои сервер бо envelope-и воқеӣ месозад. */
function apiError(
  status: number,
  code: string,
  details: unknown = null,
  requestId = "req-1"
): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: "паёми хоми backend",
    details: details as never,
    request_id: requestId,
  } as never);
}

describe("рӯйхати кодҳо", () => {
  it("бо `ErrorCode`-и backend АЙНАН мувофиқ аст", () => {
    expect([...CONSTRUCTION_ERROR_CODES].sort()).toEqual([...BACKEND_CODES].sort());
  });

  it("25 коди домен дорад — ҳар кадом калиди i18n-и худро талаб мекунад", () => {
    expect(CONSTRUCTION_ERROR_CODES).toHaveLength(BACKEND_CODES.length);
    expect(new Set(CONSTRUCTION_ERROR_CODES).size).toBe(CONSTRUCTION_ERROR_CODES.length);
  });

  it("кодҳои 409-и ДОМЕН маҳз онҳоеанд, ки backend 409 медиҳад", () => {
    const conflictCodes = BACKEND_CODES.filter((code) => BACKEND_STATUS[code] === 409);
    expect([...CONSTRUCTION_DOMAIN_CONFLICT_CODES].sort()).toEqual(conflictCodes.sort());
  });

  it("`isConstructionErrorCode` танҳо кодҳои домениро мешиносад", () => {
    expect(isConstructionErrorCode("task_transition_invalid")).toBe(true);
    expect(isConstructionErrorCode("stale_version")).toBe(false);
    expect(isConstructionErrorCode("")).toBe(false);
  });
});

describe("constructionErrorKey", () => {
  // *** МАҲЗ ҲАМИН ТЕСТ ДАРСИ PHASE 4.5-РО НИГОҲ МЕДОРАД ***
  // Луғати `construction.*` дар пакети i18n аз агенти ДИГАР меояд. Агар
  // калиди хато бо `hasTranslation` интихоб мешуд, то он лаҳза ҲАР коди
  // ҳақиқии backend хомӯшона ба `unknown` мефтод: тестҳо сабз, браузер хароб.
  it("ҳар коди домен калиди ошкорои худро мегирад — бе вобастагӣ ба луғат", () => {
    for (const code of BACKEND_CODES) {
      const status = BACKEND_STATUS[code] ?? 422;
      expect(constructionErrorKey(apiError(status, code))).toBe(`construction.errors.${code}`);
    }
  });

  it("коди 404-и домен ба `notFound`-и умумӣ намеафтад", () => {
    // `construction_wrong_tenant` статуси 404 дорад, вале маънои он «захира ба
    // ширкати дигар тааллуқ дорад» аст — паёми умумии «ёфт нашуд» нокифоя буд.
    expect(constructionErrorKey(apiError(404, "construction_wrong_tenant"))).toBe(
      "construction.errors.construction_wrong_tenant"
    );
  });

  it("коди НОШИНОС аз рӯи статус ҳал мешавад", () => {
    expect(constructionErrorKey(apiError(403, "some_future_code"))).toBe(
      "construction.errors.forbidden"
    );
    expect(constructionErrorKey(apiError(404, "some_future_code"))).toBe(
      "construction.errors.notFound"
    );
    expect(constructionErrorKey(apiError(429, "some_future_code"))).toBe(
      "construction.errors.rate_limit_exceeded"
    );
    expect(constructionErrorKey(apiError(0, "some_future_code"))).toBe(
      "construction.errors.network"
    );
    expect(constructionErrorKey(apiError(500, "some_future_code"))).toBe(
      "construction.errors.unknown"
    );
  });

  it("хатои шабака ҳамеша `network` аст", () => {
    expect(constructionErrorKey(new TypeError("Failed to fetch"))).toBe(
      "construction.errors.network"
    );
  });

  it("чизи ношинос `unknown` мегирад", () => {
    expect(constructionErrorKey(null)).toBe("construction.errors.unknown");
    expect(constructionErrorKey("рах")).toBe("construction.errors.unknown");
  });
});

describe("таснифи хатоҳо", () => {
  it("409-и ВЕРСИЯ аз 409-и ДОМЕН ҷудо мешавад", () => {
    const stale = apiError(409, "stale_version");
    const daily = apiError(409, "daily_report_already_exists");
    const revision = apiError(409, "document_revision_conflict");

    expect(isStaleVersionError(stale)).toBe(true);
    expect(isStaleVersionError(daily)).toBe(false);
    expect(isStaleVersionError(revision)).toBe(false);

    // Ҳамаи се 409-анд...
    expect(isConflictError(stale)).toBe(true);
    expect(isConflictError(daily)).toBe(true);
    expect(isConflictError(revision)).toBe(true);

    // ...вале танҳо дуи охирин низои ДОМЕНанд: «нав кунед» кӯмак намекунад.
    expect(isDomainConflictError(stale)).toBe(false);
    expect(isDomainConflictError(daily)).toBe(true);
    expect(isDomainConflictError(revision)).toBe(true);
  });

  it("422 вайронии қоидаи домен аст", () => {
    expect(isBusinessRuleError(apiError(422, "task_blocked_by_dependency"))).toBe(true);
    expect(isBusinessRuleError(apiError(400, "validation_error"))).toBe(false);
    expect(isBusinessRuleError(apiError(409, "stale_version"))).toBe(false);
  });

  it("403/401 ва 404 шинохта мешаванд", () => {
    expect(isForbiddenError(apiError(403, "permission_denied"))).toBe(true);
    expect(isForbiddenError(apiError(401, "authentication_required"))).toBe(true);
    expect(isNotFoundError(apiError(404, "wbs_node_not_found"))).toBe(true);
    expect(isNotFoundError(apiError(403, "permission_denied"))).toBe(false);
  });

  it("`AbortError` хато нест ва бо хатои шабака омехта намешавад", () => {
    const abort = new Error("aborted");
    abort.name = "AbortError";
    expect(isAbortError(abort)).toBe(true);
    expect(isNetworkError(abort)).toBe(false);
    // `ApiClientError` маънои «сервер ҶАВОБ ДОД»-ро дорад — шабака дуруст аст.
    expect(isNetworkError(apiError(500, "internal_error"))).toBe(false);
  });

  it("`request_id` барои дастгирӣ бармегардад", () => {
    expect(constructionRequestId(apiError(422, "wbs_move_invalid", null, "req-77"))).toBe("req-77");
    expect(constructionRequestId(new Error("x"))).toBe("");
  });
});

describe("хатоҳои майдонҳо", () => {
  it("массиви `validation_error` -> калиди i18n аз рӯи `code`-и майдон", () => {
    const error = apiError(400, "validation_error", [
      { field: "title", code: "required", message: "..." },
      { field: "planned_end_date", code: "invalid_date", message: "..." },
    ]);
    const result = constructionFieldErrors("tg", error);
    expect(Object.keys(result)).toEqual(["title", "planned_end_date"]);
    // i18n васл шуд: `translate` матни ВОҚЕИРО медиҳад, на калиди хом. Корбар
    // ҳеҷ гоҳ калиди хомро набояд бинад — бо тарҷумаи калид муқоиса мекунем.
    expect(result.title).toBe(translate("tg", "construction.validation.required"));
  });

  it("майдони бе ном ба `non_field_errors` меафтад", () => {
    const error = apiError(400, "validation_error", [{ field: "", code: "invalid", message: "" }]);
    expect(Object.keys(constructionFieldErrors("tg", error))).toEqual([NON_FIELD_KEY]);
  });

  it("як майдон бо чанд хато — АВВАЛИН нигоҳ дошта мешавад", () => {
    const error = apiError(400, "validation_error", [
      { field: "weight", code: "min_value", message: "" },
      { field: "weight", code: "invalid", message: "" },
    ]);
    const result = constructionFieldErrors("tg", error);
    // Хатои АВВАЛ (`min_value` -> `tooSmall`) нигоҳ дошта мешавад, на дуюм
    // (`invalid`). Ду калид матни гуногун доранд — бинобар ин муқоиса бо
    // тарҷумаи `tooSmall` собит мекунад, ки маҳз аввалин ғолиб омад.
    expect(result.weight).toBe(translate("tg", "construction.validation.tooSmall"));
    expect(result.weight).not.toBe(translate("tg", "construction.validation.invalid"));
  });

  it("`AppError` бо як майдон — паёми хато ба ҳамон майдон меравад", () => {
    // `services_task._guard_hierarchy` маҳз ҳамин шаклро мефиристад.
    const error = apiError(422, "wbs_node_not_found", { field: "wbs_node", node_id: "n-1" });
    const result = constructionFieldErrors("tg", error);
    // i18n васл шуд: паём аз рӯи `code`-и худи хато тарҷума мешавад.
    expect(result.wbs_node).toBe(translate("tg", "construction.errors.wbs_node_not_found"));
  });

  it("`AppError` бо чанд майдон — ҳамон паём ба ҳар яке меравад", () => {
    const error = apiError(422, "schedule_date_invalid", {
      fields: ["planned_start_date", "planned_end_date"],
    });
    const result = constructionFieldErrors("tg", error);
    expect(Object.keys(result)).toEqual(["planned_start_date", "planned_end_date"]);
    expect(result.planned_start_date).toBe(result.planned_end_date);
  });

  it("объекти ТЕХНИКӢ бе ном майдонҳо намедиҳад", () => {
    // `services_task` барои давра маҳз чунин `details` мефиристад.
    const error = apiError(422, "dependency_cycle_detected", { reason: "cycle", task_id: "t-9" });
    expect(constructionFieldErrors("tg", error)).toEqual({});
  });

  it("`details: null` объекти холӣ медиҳад", () => {
    expect(constructionFieldErrors("tg", apiError(422, "wbs_move_invalid", null))).toEqual({});
  });

  it("хатои ғайри-API объекти холӣ медиҳад", () => {
    expect(constructionFieldErrors("tg", new TypeError("boom"))).toEqual({});
  });
});

describe("иҷозати норасида", () => {
  it("`required_permission` аз `details` гирифта мешавад", () => {
    // `services_task` ҳангоми гузариш ба `verified` маҳз ҳаминро мефиристад.
    const error = apiError(403, "permission_denied", {
      required_permission: "construction.approve",
    });
    expect(requiredPermissionFromError(error)).toBe("construction.approve");
  });

  it("агар набошад — сатри холӣ, на `undefined`", () => {
    expect(requiredPermissionFromError(apiError(403, "permission_denied"))).toBe("");
    expect(requiredPermissionFromError(apiError(400, "validation_error", []))).toBe("");
    expect(requiredPermissionFromError(new Error("x"))).toBe("");
  });
});
