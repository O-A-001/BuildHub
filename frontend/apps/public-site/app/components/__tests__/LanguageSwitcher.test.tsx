// Тестҳои интихобкунандаи забон: истинод ба ҲАМОН саҳифа бо locale-и дигар,
// aria-current барои забони ҷорӣ, cookie баъди клик, префикси /c/<slug> ва
// пинҳоншавӣ вақте танҳо як забон дастгирӣ мешавад.

import React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { PUBLIC_LOCALE_COOKIE } from "../../../lib/tenant";
import { LanguageSwitcher } from "../LanguageSwitcher";
import { makeBootstrap, renderWithTenant } from "./_harness/fixtures";
import { resetNavigation, setTestLocation } from "./_harness/nextNavigation";

describe("LanguageSwitcher", () => {
  beforeEach(() => {
    resetNavigation("/tg");
  });

  it("links every supported locale to the same page", () => {
    setTestLocation("/tg/about");
    renderWithTenant(<LanguageSwitcher />, { locale: "tg" });

    expect(screen.getByRole("link", { name: "Тоҷикӣ" })).toHaveAttribute("href", "/tg/about");
    expect(screen.getByRole("link", { name: "Русский" })).toHaveAttribute("href", "/ru/about");
    expect(screen.getByRole("link", { name: "English" })).toHaveAttribute("href", "/en/about");
  });

  it("marks only the current locale with aria-current", () => {
    setTestLocation("/ru/contact");
    renderWithTenant(<LanguageSwitcher />, { locale: "ru" });

    expect(screen.getByRole("link", { name: "Русский" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Тоҷикӣ" })).not.toHaveAttribute("aria-current");
  });

  it("keeps the /c/<slug> prefix in every locale link", () => {
    setTestLocation("/c/acme/tg/about");
    renderWithTenant(<LanguageSwitcher />, { locale: "tg", prefix: "/c/acme" });

    expect(screen.getByRole("link", { name: "Русский" })).toHaveAttribute(
      "href",
      "/c/acme/ru/about"
    );
    expect(screen.getByRole("link", { name: "Тоҷикӣ" })).toHaveAttribute(
      "href",
      "/c/acme/tg/about"
    );
  });

  it("remembers the chosen locale in the bh.public.locale cookie", async () => {
    const user = userEvent.setup();
    setTestLocation("/tg");
    renderWithTenant(<LanguageSwitcher />, { locale: "tg" });

    await user.click(screen.getByRole("link", { name: "English" }));
    expect(document.cookie).toContain(`${PUBLIC_LOCALE_COOKIE}=en`);
  });

  it("renders nothing when the tenant supports a single locale", () => {
    const bootstrap = makeBootstrap({ locales: { default: "tg", supported: ["tg"] } });
    const { container } = renderWithTenant(<LanguageSwitcher />, { bootstrap });
    expect(container).toBeEmptyDOMElement();
  });
});
