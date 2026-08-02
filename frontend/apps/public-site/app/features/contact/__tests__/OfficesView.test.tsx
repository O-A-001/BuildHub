// Рӯйхати офисҳо — ҷои ЯГОНАи кафолати дастрасӣ ва сарҳади намоиш.
//
// Ду чиз баста мешавад:
//
// 1. **Ҳар маълумоти оммавӣ дар МАТН ҳаст.** Харита ҳеҷ гоҳ ягона манбаи
//    маълумот намешавад — ҳамон қоидаи Phase 4.8.
// 2. **Блоки хомӯшшуда УМУМАН render намешавад.** Агар backend `phones: []`
//    дода бошад (таҳриргар намоишро хомӯш кардааст), корт сарлавҳаи холии
//    «Телефон»-ро нишон намедиҳад.

import axe from "axe-core";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OfficesView } from "../OfficesView";
import { CONTACT, resolveTranslate } from "../messages";
import { makeHiddenOffice, makeOffice } from "./_fixtures";

const t = resolveTranslate("tg");

function mount(offices = [makeOffice()], props: Record<string, unknown> = {}) {
  return render(<OfficesView offices={offices} t={t} locale="tg" {...props} />);
}

describe("OfficesView", () => {
  it("renders one card per office", () => {
    mount([makeOffice(), makeHiddenOffice()]);
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });

  it("shows the office count", () => {
    mount([makeOffice(), makeHiddenOffice()]);
    expect(screen.getByText(t(CONTACT.officesCount), { exact: false })).toBeInTheDocument();
  });

  it("marks the primary office with a visible badge", () => {
    mount([makeOffice(), makeHiddenOffice()]);
    expect(screen.getByText(t(CONTACT.primaryBadge))).toBeInTheDocument();
  });

  it("shows the full textual address, not only the map", () => {
    mount();
    expect(screen.getByText("к. Рӯдакӣ 55, Сино, Душанбе, Тоҷикистон")).toBeInTheDocument();
  });

  it("renders every published phone as a tel: link", () => {
    mount();
    const link = screen.getByRole("link", { name: "+992 44 600 61 61" });
    expect(link).toHaveAttribute("href", "tel:+992446006161");
  });

  it("renders every published email as a mailto: link", () => {
    mount();
    expect(screen.getByRole("link", { name: "info@example.tj" })).toHaveAttribute(
      "href",
      "mailto:info@example.tj",
    );
  });

  it("renders the working hours as a real table with weekday names", () => {
    mount();
    expect(screen.getByRole("rowheader", { name: t("public.contact.weekday.0") })).toBeInTheDocument();
    expect(screen.getByText("09:00 – 18:00")).toBeInTheDocument();
  });

  it("labels a closed day with words, never with an empty cell", () => {
    mount();
    expect(screen.getByText(t(CONTACT.hoursClosed))).toBeInTheDocument();
  });

  it("offers external navigation links when coordinates are public", () => {
    mount();
    expect(screen.getByRole("link", { name: t(CONTACT.officeShowOnMap) })).toHaveAttribute(
      "href",
      expect.stringContaining("openstreetmap.org"),
    );
    expect(screen.getByRole("link", { name: t(CONTACT.officeNavigate) })).toHaveAttribute(
      "href",
      "geo:38.560000,68.787000",
    );
  });

  it("warns that the navigation link leaves the site", () => {
    mount();
    expect(screen.getByText(t(CONTACT.officeExternalHint))).toBeInTheDocument();
  });

  it("opens the external map in a new tab safely", () => {
    mount();
    const link = screen.getByRole("link", { name: t(CONTACT.officeShowOnMap) });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });
});

describe("hidden blocks never leave an empty shell", () => {
  it("renders no phone section when the profile hides phones", () => {
    mount([makeHiddenOffice()]);
    expect(screen.queryByText(t(CONTACT.officePhones))).not.toBeInTheDocument();
  });

  it("renders no email section when the profile hides emails", () => {
    mount([makeHiddenOffice()]);
    expect(screen.queryByText(t(CONTACT.officeEmails))).not.toBeInTheDocument();
  });

  it("renders no working-hours table when the profile hides the schedule", () => {
    mount([makeHiddenOffice()]);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("renders no navigation link when the coordinates are not public", () => {
    mount([makeHiddenOffice()]);
    expect(screen.queryByRole("link", { name: t(CONTACT.officeShowOnMap) })).not.toBeInTheDocument();
  });
});

describe("empty and error states are distinguishable", () => {
  it("shows a dedicated empty state with an explanation", () => {
    mount([]);
    expect(screen.getByText(t(CONTACT.emptyTitle))).toBeInTheDocument();
    expect(screen.getByText(t(CONTACT.emptyText))).toBeInTheDocument();
  });

  it("shows an alert with a retry hint when the request failed", () => {
    mount([], { failed: true });
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(t(CONTACT.errorTitle))).toBeInTheDocument();
  });

  it("never shows the empty state as if it were an error", () => {
    mount([]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("accessibility", () => {
  it("has no axe violation in the default state", async () => {
    const { container } = mount([makeOffice(), makeHiddenOffice()]);
    const results = await axe.run(container);
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("labels every office card for screen readers", () => {
    mount();
    expect(
      screen.getByRole("article", { name: `${t(CONTACT.officeA11yCard)}: Дафтари марказӣ` }),
    ).toBeInTheDocument();
  });
});
