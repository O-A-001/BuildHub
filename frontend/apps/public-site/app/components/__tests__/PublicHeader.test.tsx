// Тестҳои header (қарордод §7.2): меню, CTA, менюи мобилӣ бо aria-expanded,
// Esc + бозгашти фокус, focus trap, scroll lock ва атрибутҳои истиноди беруна.

import React from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { PublicFeatures, PublicNavigationNode } from "../../../lib/types";
import { publicStorageKey, resetPublicStorageForTests } from "../../../lib/storage";
import { PublicHeader } from "../PublicHeader";
import { makeBootstrap, renderWithTenant } from "./_harness/fixtures";
import { resetNavigation } from "./_harness/nextNavigation";

/** Header бо маҷмӯи feature-ҳои додашуда. */
function renderHeader(features: Partial<PublicFeatures> = {}) {
  const bootstrap = makeBootstrap();
  bootstrap.features = { ...bootstrap.features, ...features };
  return renderWithTenant(<PublicHeader />, { bootstrap });
}

const tg = (key: string): string => translate("tg", key);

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
    window.localStorage.clear();
    resetPublicStorageForTests();
  });

  afterEach(() => {
    window.localStorage.clear();
    resetPublicStorageForTests();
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

  // --- амалҳои зуд: ҷустуҷӯ, дилхоҳҳо, муқоиса ---

  it("shows no quick action while every feature is disabled", () => {
    const { container } = renderHeader();
    expect(container.querySelector(".pub-header-actions")).toBeNull();
    expect(container.querySelector('[data-action="search"]')).toBeNull();
    expect(container.querySelector('[data-action="favorites"]')).toBeNull();
    expect(container.querySelector('[data-action="compare"]')).toBeNull();
  });

  it("opens the search link only together with the apartments feature", () => {
    const { container } = renderHeader({ apartments: true });
    const nav = screen.getByRole("navigation", { name: "Менюи асосӣ" });
    expect(within(nav).getByRole("link", { name: tg("public.navigation.search") })).toHaveAttribute(
      "href",
      "/tg/search",
    );
    // Дилхоҳҳо ва муқоиса парчами ХУДРО доранд — бо `apartments` намеоянд.
    expect(container.querySelector('[data-action="favorites"]')).toBeNull();
    expect(container.querySelector('[data-action="compare"]')).toBeNull();
  });

  it("shows the favourites and compare links with their own flags", () => {
    const { container } = renderHeader({ favorites: true, compare: true });
    expect(container.querySelector('[data-action="favorites"]')).toHaveAttribute(
      "href",
      "/tg/favorites",
    );
    expect(container.querySelector('[data-action="compare"]')).toHaveAttribute(
      "href",
      "/tg/compare",
    );
    expect(container.querySelector('[data-action="search"]')).toBeNull();
  });

  it("counts what the visitor saved and names the counter for a screen reader", () => {
    window.localStorage.setItem(
      publicStorageKey("acme", "favorites"),
      JSON.stringify({ v: 1, items: ["apt-101", "apt-102"] }),
    );
    window.localStorage.setItem(
      publicStorageKey("acme", "compare"),
      JSON.stringify({ v: 1, items: ["apt-101"] }),
    );

    const { container } = renderHeader({ favorites: true, compare: true });

    const favorites = container.querySelector('[data-action="favorites"]');
    expect(favorites).toHaveAttribute("data-count", "2");
    expect(favorites).toHaveAccessibleName(
      `${tg("public.navigation.favorites")} — ${tg("public.navigation.favoritesCount")}: 2`,
    );
    // Рақами намоён такрори ҳамон маълумот аст ва аз AT пинҳон мешавад.
    expect(favorites?.querySelector(".pub-header-count")).toHaveAttribute(
      "aria-hidden",
      "true",
    );

    const compare = container.querySelector('[data-action="compare"]');
    expect(compare).toHaveAttribute("data-count", "1");
    expect(compare).toHaveAccessibleName(
      `${tg("public.navigation.compare")} — ${tg("public.navigation.compareCount")}: 1`,
    );
  });

  it("shows a zero counter when nothing is saved yet", () => {
    const { container } = renderHeader({ favorites: true });
    const favorites = container.querySelector('[data-action="favorites"]');
    expect(favorites).toHaveAttribute("data-count", "0");
    expect(favorites).toHaveAccessibleName(
      `${tg("public.navigation.favorites")} — ${tg("public.navigation.favoritesCount")}: 0`,
    );
  });

  it("gives the search link a plain name and no counter", () => {
    const { container } = renderHeader({ apartments: true });
    const search = container.querySelector('[data-action="search"]');
    expect(search).toHaveAccessibleName(tg("public.navigation.search"));
    expect(search?.querySelector(".pub-header-count")).toBeNull();
    expect(search).not.toHaveAttribute("data-count");
  });

  it("repeats the quick actions inside the mobile menu and closes it on click", async () => {
    const user = userEvent.setup();
    renderHeader({ favorites: true });
    const button = screen.getByRole("button", { name: "Кушодани меню" });

    await user.click(button);
    const panel = document.getElementById(button.getAttribute("aria-controls")!)!;
    const link = panel.querySelector('[data-action="favorites"]');
    expect(link).not.toBeNull();

    await user.click(link as HTMLElement);
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("groups the quick actions under a named group", () => {
    renderHeader({ favorites: true, compare: true });
    const nav = screen.getByRole("navigation", { name: "Менюи асосӣ" });
    expect(
      within(nav).getByRole("group", { name: tg("public.navigation.actionsLabel") }),
    ).toBeInTheDocument();
  });
});
