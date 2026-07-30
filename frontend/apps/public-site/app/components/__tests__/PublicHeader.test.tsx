// Тестҳои header (қарордод §7.2): меню, CTA, менюи мобилӣ бо aria-expanded,
// Esc + бозгашти фокус, focus trap, scroll lock ва атрибутҳои истиноди беруна.

import React from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import type { PublicNavigationNode } from "../../../lib/types";
import { PublicHeader } from "../PublicHeader";
import { makeBootstrap, renderWithTenant } from "./_harness/fixtures";
import { resetNavigation } from "./_harness/nextNavigation";

const externalNode: PublicNavigationNode = {
  key: "partner",
  labels: { tg: "Шарик", ru: "Партнёр", en: "Partner" },
  type: "external",
  route: null,
  url: "https://partner.example.com/",
  new_tab: true,
  children: [],
};

describe("PublicHeader", () => {
  beforeEach(() => {
    resetNavigation("/tg");
    document.body.style.overflow = "";
  });

  it("renders the default menu, logo text and contact CTA", () => {
    renderWithTenant(<PublicHeader />);

    const nav = screen.getByRole("navigation", { name: "Менюи асосӣ" });
    const names = within(nav)
      .getAllByRole("link")
      .map((link) => link.textContent);
    // feature-ҳо хомӯшанд -> танҳо home/about/contact + CTA
    expect(names).toContain("Асосӣ");
    expect(names).toContain("Дар бораи мо");
    expect(names).toContain("Тамос");
    expect(names).not.toContain("Лоиҳаҳо");

    expect(within(nav).getByRole("link", { name: "Бо мо тамос гиред" })).toHaveAttribute(
      "href",
      "/tg/contact"
    );
    expect(screen.getByRole("link", { name: "Acme Build" })).toHaveAttribute("href", "/tg");
  });

  it("shows feature-gated routes only when the feature is enabled", () => {
    const bootstrap = makeBootstrap();
    bootstrap.features = { ...bootstrap.features, projects: true };
    renderWithTenant(<PublicHeader />, { bootstrap });
    const nav = screen.getByRole("navigation", { name: "Менюи асосӣ" });
    expect(within(nav).getByRole("link", { name: "Лоиҳаҳо" })).toHaveAttribute(
      "href",
      "/tg/projects"
    );
  });

  it("marks external links with rel=noopener noreferrer and optional target", () => {
    const bootstrap = makeBootstrap({ navigation: [externalNode] });
    renderWithTenant(<PublicHeader />, { bootstrap });
    const nav = screen.getByRole("navigation", { name: "Менюи асосӣ" });
    const link = within(nav).getByRole("link", { name: "Шарик" });
    expect(link).toHaveAttribute("href", "https://partner.example.com/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("toggles the mobile menu with aria-expanded and aria-controls", async () => {
    const user = userEvent.setup();
    renderWithTenant(<PublicHeader />);

    const button = screen.getByRole("button", { name: "Кушодани меню" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    const panelId = button.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();

    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAccessibleName("Пӯшидани меню");
    const panel = document.getElementById(panelId!);
    expect(panel).not.toBeNull();
    expect(
      within(panel as HTMLElement).getByRole("navigation", { name: "Менюи мобилӣ" })
    ).toBeInTheDocument();
  });

  it("locks the page scroll while the mobile menu is open", async () => {
    const user = userEvent.setup();
    renderWithTenant(<PublicHeader />);
    const button = screen.getByRole("button", { name: "Кушодани меню" });

    await user.click(button);
    expect(document.body.style.overflow).toBe("hidden");

    await user.click(button);
    expect(document.body.style.overflow).toBe("");
  });

  it("closes the menu on Escape and returns focus to the toggle button", async () => {
    const user = userEvent.setup();
    renderWithTenant(<PublicHeader />);
    const button = screen.getByRole("button", { name: "Кушодани меню" });

    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");

    await user.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });

  it("traps focus inside the open mobile menu", async () => {
    const user = userEvent.setup();
    renderWithTenant(<PublicHeader />);
    const button = screen.getByRole("button", { name: "Кушодани меню" });

    await user.click(button);
    const panel = document.getElementById(button.getAttribute("aria-controls")!)!;
    const links = within(panel).getAllByRole("link");
    const last = links[links.length - 1]!;

    // Tab аз охирин унсури панел ба тугма бармегардад
    last.focus();
    await user.keyboard("{Tab}");
    expect(button).toHaveFocus();

    // Shift+Tab аз тугма ба охирин унсури панел меравад
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(last).toHaveFocus();
  });

  it("closes the mobile menu after navigating through a link", async () => {
    const user = userEvent.setup();
    renderWithTenant(<PublicHeader />);
    const button = screen.getByRole("button", { name: "Кушодани меню" });

    await user.click(button);
    const panel = document.getElementById(button.getAttribute("aria-controls")!)!;
    await user.click(within(panel).getByRole("link", { name: "Тамос" }));
    expect(button).toHaveAttribute("aria-expanded", "false");
  });
});
