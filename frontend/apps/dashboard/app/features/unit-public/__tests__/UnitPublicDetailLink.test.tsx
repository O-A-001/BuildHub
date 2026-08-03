// Истинод ба саҳифаи оммавии тафсилот (Phase 4.6): танҳо баъди нашр, ҳеҷ
// истиноди шикаста, ҳеҷ матни сахткодшуда.

import { render, screen } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import { describe, expect, it } from "vitest";

import {
  UnitPublicDetailLink,
  apartmentPublicPath,
} from "../UnitPublicDetailLink";

const t = (key: string): string => translate("tg", key);

function renderLink(overrides: Record<string, unknown> = {}) {
  return render(
    <UnitPublicDetailLink
      slug="apt-101"
      published
      publicSiteBase="https://demo.localhost"
      locale="tg"
      t={t}
      {...overrides}
    />,
  );
}

describe("apartmentPublicPath", () => {
  it("роҳи каноникии route-и frontend-ро месозад", () => {
    expect(apartmentPublicPath("ru", "apt-101")).toBe("/ru/apartments/apt-101");
  });

  it("slug-и хатарнокро кодгузорӣ мекунад", () => {
    expect(apartmentPublicPath("tg", "a/b?c")).toBe("/tg/apartments/a%2Fb%3Fc");
  });
});

describe("UnitPublicDetailLink", () => {
  it("барои объекти нашршуда истиноди воқеӣ медиҳад", () => {
    renderLink();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "https://demo.localhost/tg/apartments/apt-101");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("слэши зиёдатии базаро дубора намекунад", () => {
    renderLink({ publicSiteBase: "https://demo.localhost//" });
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "https://demo.localhost/tg/apartments/apt-101",
    );
  });

  it("объекти нанашршуда истинод намегирад (саҳифа ҳанӯз 404 медиҳад)", () => {
    renderLink({ published: false });
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByTestId("unit-public-page-hint")).toHaveTextContent(
      translate("tg", "unitPublic.publicPageHint"),
    );
  });

  it("бе базаи сайт истиноди нисбии шикаста намесозад", () => {
    renderLink({ publicSiteBase: "" });
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("бе slug истинод намедиҳад", () => {
    renderLink({ slug: "" });
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("локали ҷориро дар роҳ нигоҳ медорад", () => {
    renderLink({ locale: "en" });
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "https://demo.localhost/en/apartments/apt-101",
    );
  });
});
