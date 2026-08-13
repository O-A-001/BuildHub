// Тестҳои коркарди хатоҳои платформаи SaaS — функсияҳои СОФ, бе React.
//
// Ду камбудии воқеӣ ин ҷо баста мешаванд:
//   1. ду коди «stale» (`stale_version` ва `saas_stale_version`) — агар танҳо
//      яке шинохта мешуд, диалоги «саҳифаро нав кунед» ним вақт намебаромад;
//   2. `plan_limit_reached` бе `details` — рақами тахминӣ сохта НАМЕШАВАД.

import { describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import {
  SAAS_ERROR_CODES,
  isFeatureUnavailableError,
  isForbiddenError,
  isPlanLimitError,
  isStaleVersionError,
  isSubscriptionExpiredError,
  planLimitDetails,
  requiredPermissionFromError,
  saasErrorKey,
  saasErrorMessageFor,
} from "../errors";
import { apiError, planLimitError } from "./_support";

describe("рӯйхати кодҳо", () => {
  it("маҳз 12 коди домении Phase 11-ро дорад", () => {
    expect(SAAS_ERROR_CODES).toHaveLength(12);
  });

  it("ҳар код дар луғат матни ХУДРО дорад (§127)", () => {
    const raw = SAAS_ERROR_CODES.filter(
      (code) => translate("tg", `saas.errors.${code}`) === `saas.errors.${code}`
    );
    expect(raw).toEqual([]);
  });
});

describe("saasErrorKey", () => {
  it("коди доменро айнан ба калиди луғат мебарад", () => {
    expect(saasErrorKey(apiError(409, "plan_limit_reached"))).toBe(
      "saas.errors.plan_limit_reached"
    );
  });

  it("коди НОШИНОСро ба статуси HTTP мегардонад, на ба худи код", () => {
    expect(saasErrorKey(apiError(403, "some_new_code"))).toBe("saas.errors.permission_denied");
    expect(saasErrorKey(apiError(404, "some_new_code"))).toBe("saas.errors.not_found");
    expect(saasErrorKey(apiError(429, "some_new_code"))).toBe("saas.errors.rate_limited");
  });

  it("хатои шабака ба паёми номаълум меафтад", () => {
    expect(saasErrorKey(new TypeError("failed to fetch"))).toBe("saas.errors.unknown");
  });

  it("паёми тайёр ҳеҷ гоҳ худи калид нест", () => {
    const message = saasErrorMessageFor("tg", apiError(409, "downgrade_usage_exceeded"));
    expect(message).not.toContain("saas.errors.");
  });
});

describe("ду коди `stale`", () => {
  it("ҳарду ҳамчун ихтилофи версия шинохта мешаванд", () => {
    expect(isStaleVersionError(apiError(409, "stale_version"))).toBe(true);
    expect(isStaleVersionError(apiError(409, "saas_stale_version"))).toBe(true);
  });

  it("ихтилофи дигари 409 ба он намеафтад", () => {
    expect(isStaleVersionError(apiError(409, "plan_limit_reached"))).toBe(false);
  });
});

describe("plan_limit_reached", () => {
  it("тафсилоти сервер бе тағйир хонда мешавад", () => {
    const details = planLimitDetails(planLimitError({ resource: "projects", current: 10, limit: 10 }));
    expect(details).toEqual({
      resource: "projects",
      current: 10,
      limit: 10,
      upgradeRequired: true,
    });
  });

  it("бе `details` рақами тахминӣ намесозад", () => {
    expect(planLimitDetails(apiError(409, "plan_limit_reached"))).toBeNull();
  });

  it("хатои дигар тафсилоти ҳудуд надорад", () => {
    expect(planLimitDetails(planLimitError())).not.toBeNull();
    expect(isPlanLimitError(apiError(409, "conflict"))).toBe(false);
  });
});

describe("дарвозаҳои план", () => {
  it("ҳарду коди «имконият нест» як маъно доранд", () => {
    expect(isFeatureUnavailableError(apiError(403, "feature_not_available"))).toBe(true);
    expect(isFeatureUnavailableError(apiError(403, "subscription_required"))).toBe(true);
    expect(isFeatureUnavailableError(apiError(403, "permission_denied"))).toBe(false);
  });

  it("хотимаи обуна ва trial як гурӯҳанд", () => {
    expect(isSubscriptionExpiredError(apiError(403, "subscription_expired"))).toBe(true);
    expect(isSubscriptionExpiredError(apiError(403, "trial_expired"))).toBe(true);
  });

  it("ҳамаи дарвозаҳои план 403-и `forbidden` низ ҳастанд", () => {
    expect(isForbiddenError(apiError(403, "feature_not_available"))).toBe(true);
  });
});

describe("иҷозати лозимӣ", () => {
  it("аз `details` гирифта мешавад, агар backend онро гуфта бошад", () => {
    const error = apiError(403, "permission_denied", {
      details: { required_permission: "billing.manage" },
    });
    expect(requiredPermissionFromError(error)).toBe("billing.manage");
  });

  it("бе он сатри холӣ медиҳад, на `undefined`", () => {
    expect(requiredPermissionFromError(apiError(403, "permission_denied"))).toBe("");
  });
});
