// Тестҳои ҳолати «модул дар плани ҷорӣ нест».
//
// Камбудии сценарияи D-и Manual QA: саҳифаи модул 403 `feature_not_available`
// мегирифт ва онро ҳамчун хатои ОДДӢ нишон медод — матни «дастрасӣ манъ /
// ба маъмур муроҷиат кунед» + тугмаи «Такрор кӯшиш кунед». Ҳарду ҷавоб ғалат
// буданд: корбар ҳамаи иҷозатҳоро дошт (аксаран соҳиби ширкат), ва такрор то
// ивази ПЛАН ҳамеша ҳамон 403-ро бармегардонд.

import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  SaasFeatureLockedState,
  isFeatureLockedError,
} from "../feature-locked";
import { apiError } from "./_support";

const t = (key: string): string => translate("tg", key);

describe("isFeatureLockedError", () => {
  it("ҳарду коди дарвозаи планро мешиносад", () => {
    expect(isFeatureLockedError(apiError(403, "feature_not_available"))).toBe(true);
    // Ширкати БЕ обуна ҳамон паёмро мегирад — барои корбар як маъно доранд.
    expect(isFeatureLockedError(apiError(403, "subscription_required"))).toBe(true);
  });

  it("403-и ИҶОЗАТ-ро дарвозаи план намешуморад", () => {
    // Маҳз ҳамин ҷудокунӣ моҳияти ислоҳ аст: ҳарду 403-анд, вале роҳи
    // баромадашон фарқ мекунад.
    expect(isFeatureLockedError(apiError(403, "permission_denied"))).toBe(false);
    expect(isFeatureLockedError(apiError(500, "server_error"))).toBe(false);
    expect(isFeatureLockedError(null)).toBe(false);
  });
});

describe("SaasFeatureLockedState", () => {
  it("паёми план + истиноди каталоги планҳоро медиҳад", () => {
    renderWithLocale(<SaasFeatureLockedState requestId="req-locked-1" />);

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(t("saas.errors.feature_not_available"))).toBeInTheDocument();
    expect(within(alert).getByText(t("saas.subscription.noneHint"))).toBeInTheDocument();

    const link = within(alert).getByRole("link", { name: t("saas.common.action.upgrade") });
    expect(link).toHaveAttribute("href", "/settings/billing/plans");
  });

  it("НЕ тугмаи «Такрор» ва НЕ матни «иҷозат лозим»", () => {
    renderWithLocale(<SaasFeatureLockedState />);

    const alert = screen.getByRole("alert");
    // Такрор то ивази план ҳамон 403-ро медиҳад — тугма корбарро дар доира
    // мегардонд.
    expect(within(alert).queryByRole("button", { name: t("saas.common.action.retry") })).toBeNull();
    // «Дастрасӣ манъ» корбарро ба маъмури ширкат мефиристод, ҳол он ки маҳз
    // худи ӯ метавонад планро иваз кунад.
    expect(within(alert).queryByText(t("saas.common.forbidden"))).toBeNull();
    expect(within(alert).queryByText(new RegExp(t("saas.common.requiredPermission")))).toBeNull();
  });

  it("`request_id`-и сервер намоён аст", () => {
    renderWithLocale(<SaasFeatureLockedState requestId="req-locked-7" />);

    // Бе он дастгирӣ ҳодисаро дар log-и сервер ёфта наметавонад.
    expect(screen.getByText("req-locked-7")).toBeInTheDocument();
  });

  it("коди хоми backend ба экран НАМЕБАРОЯД", () => {
    renderWithLocale(<SaasFeatureLockedState />);

    expect(screen.queryByText("feature_not_available")).toBeNull();
  });
});
