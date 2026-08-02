// Алтернативаи рӯйхатӣ — ҷои ЯГОНАи кафолати дастрасӣ.
//
// Ҳар маълумоте, ки харита нишон медиҳад, бояд ин ҷо низ бошад: ном, суроға,
// координата ва ҳамаи истинодҳо.

import axe from "axe-core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { describe, expect, it, vi } from "vitest";

import { LocationList } from "../LocationList";
import { MAP } from "../messages";
import { makeOfficeLocation, makeProjectLocation } from "./_fixtures";

const t = (key: string): string => translate("tg", key);

function mount(locations = [makeOfficeLocation(), makeProjectLocation()], onSelect?: () => void) {
  return render(
    <LocationList
      locations={locations}
      locale="tg"
      prefix=""
      t={t}
      {...(onSelect ? { onSelect } : {})}
    />,
  );
}

describe("LocationList", () => {
  it("renders every marker as a list item", () => {
    mount();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("labels the list for screen readers", () => {
    mount();
    expect(screen.getByRole("list", { name: t(MAP.a11yList) })).toBeInTheDocument();
  });

  it("shows the textual address of every marker", () => {
    mount();
    expect(screen.getByText("Душанбе, Сино")).toBeInTheDocument();
    expect(screen.getByText("Душанбе, Рӯдакӣ 105")).toBeInTheDocument();
  });

  it("shows readable coordinates so the data is never map-only", () => {
    mount();
    expect(screen.getByText("38.575000, 68.790000")).toBeInTheDocument();
    expect(screen.getByText("38.560000, 68.787000")).toBeInTheDocument();
  });

  it("formats the starting price from the decimal string", () => {
    mount([makeProjectLocation()]);
    expect(screen.getByText(/250\s?000/)).toBeInTheDocument();
    expect(screen.getByText(/TJS/)).toBeInTheDocument();
  });

  it("omits the price row entirely when the price is hidden", () => {
    mount([makeProjectLocation({ starting_price: null, currency: null })]);
    expect(screen.queryByText(t(MAP.previewStartingPrice))).not.toBeInTheDocument();
  });

  it("links a project to its detail route with the tenant prefix", () => {
    render(
      <LocationList
        locations={[makeProjectLocation()]}
        locale="tg"
        prefix="/c/acme"
        t={t}
      />,
    );
    expect(screen.getByRole("link", { name: t(MAP.actionDetails) })).toHaveAttribute(
      "href",
      "/c/acme/tg/projects/residence-a",
    );
  });

  it("never renders a detail link for an office", () => {
    mount([makeOfficeLocation()]);
    expect(screen.queryByRole("link", { name: t(MAP.actionDetails) })).not.toBeInTheDocument();
  });

  it("opens the external map safely in a new window", () => {
    mount([makeProjectLocation()]);
    const link = screen.getByRole("link", { name: new RegExp(t(MAP.actionOpenExternal)) });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link.getAttribute("rel")).toContain("noreferrer");
    expect(link).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/?mlat=38.575000&mlon=68.790000#map=16/38.575000/68.790000",
    );
  });

  it("offers a geo: link for the device navigator", () => {
    mount([makeProjectLocation()]);
    expect(screen.getByRole("link", { name: t(MAP.actionNavigate) })).toHaveAttribute(
      "href",
      "geo:38.575000,68.790000",
    );
  });

  it("shows the empty state instead of an empty list", () => {
    mount([]);
    expect(screen.getByText(t(MAP.emptyTitle))).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("hides the map-only button when no handler is given (no dead controls)", () => {
    mount([makeProjectLocation()]);
    expect(screen.queryByRole("button", { name: t(MAP.actionShowOnMap) })).not.toBeInTheDocument();
  });

  it("reports the selected marker key to the handler", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    mount([makeProjectLocation()], onSelect);
    await user.click(screen.getByRole("button", { name: t(MAP.actionShowOnMap) }));
    expect(onSelect).toHaveBeenCalledWith("project:residence-a");
  });

  it("marks the selected item without relying on colour alone", () => {
    render(
      <LocationList
        locations={[makeProjectLocation()]}
        locale="tg"
        prefix=""
        t={t}
        selectedKey="project:residence-a"
      />,
    );
    expect(screen.getByRole("listitem")).toHaveAttribute("data-selected", "true");
  });

  it("names the office and the project by kind", () => {
    mount();
    expect(screen.getByText(t(MAP.markerOffice))).toBeInTheDocument();
    expect(screen.getByText(t(MAP.markerProject))).toBeInTheDocument();
  });

  it("keeps every item inside its own labelled article", () => {
    mount();
    const items = screen.getAllByRole("listitem");
    expect(within(items[0]!).getByRole("heading", { level: 3 })).toBeInTheDocument();
  });

  it("has no accessibility violations (axe)", async () => {
    const { container } = mount();
    const result = await axe.run(container, {
      rules: { region: { enabled: false } },
    });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});
