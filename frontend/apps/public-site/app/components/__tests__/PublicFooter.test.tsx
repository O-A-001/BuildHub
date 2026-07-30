// Тестҳои footer (қарордод §7.2): сутунҳо, контактҳо, истинодҳои иҷтимоӣ бо
// noopener noreferrer, копирайт; сутуни холӣ тамоман render намешавад.

import React from "react";
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { PublicFooter } from "../PublicFooter";
import { makeBootstrap, renderWithTenant } from "./_harness/fixtures";
import { resetNavigation } from "./_harness/nextNavigation";

describe("PublicFooter", () => {
  beforeEach(() => {
    resetNavigation("/tg");
  });

  it("renders brand, menu, contacts, social links and the copyright line", () => {
    renderWithTenant(<PublicFooter />);
    const footer = screen.getByRole("contentinfo");

    expect(within(footer).getByText("Acme Build")).toBeInTheDocument();
    expect(
      within(footer).getByRole("navigation", { name: "Менюи поёни саҳифа" })
    ).toBeInTheDocument();

    // контактҳо: телефон tel:, почта mailto:, суроға ҳамчун матн
    expect(within(footer).getByRole("link", { name: "+992 900 00 00 01" })).toHaveAttribute(
      "href",
      "tel:+992900000001"
    );
    expect(within(footer).getByRole("link", { name: "info@acme.example" })).toHaveAttribute(
      "href",
      "mailto:info@acme.example"
    );
    expect(within(footer).getByText("к. Душанбе, х. Рӯдакӣ 1")).toBeInTheDocument();

    const year = String(new Date().getFullYear());
    expect(
      within(footer).getByText((text) => text.includes(year) && text.includes("Acme Build LLC"))
    ).toBeInTheDocument();
  });

  it("opens social links in a new tab with rel=noopener noreferrer", () => {
    renderWithTenant(<PublicFooter />);
    const footer = screen.getByRole("contentinfo");

    const whatsapp = within(footer).getByRole("link", { name: "whatsapp" });
    expect(whatsapp).toHaveAttribute("href", "https://wa.me/992900000001");
    expect(whatsapp).toHaveAttribute("target", "_blank");
    expect(whatsapp).toHaveAttribute("rel", "noopener noreferrer");

    const telegram = within(footer).getByRole("link", { name: "telegram" });
    expect(telegram).toHaveAttribute("href", "https://t.me/acmebuild");
    expect(telegram).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("hides the contacts and social columns entirely when they are empty", () => {
    const bootstrap = makeBootstrap();
    bootstrap.company = {
      ...bootstrap.company,
      address: "",
      contacts: {
        phone: null,
        email: null,
        whatsapp: null,
        telegram: null,
        instagram: null,
        facebook: null,
        youtube: null,
      },
    };
    renderWithTenant(<PublicFooter />, { bootstrap });
    const footer = screen.getByRole("contentinfo");

    expect(within(footer).queryByText("Тамосҳо")).not.toBeInTheDocument();
    expect(within(footer).queryByText("Шабакаҳои иҷтимоӣ")).not.toBeInTheDocument();
    // копирайт ва меню мемонанд
    expect(
      within(footer).getByRole("navigation", { name: "Менюи поёни саҳифа" })
    ).toBeInTheDocument();
  });
});
