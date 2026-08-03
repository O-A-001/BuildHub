// Худи харита: маркерҳо, кластерҳо, навигатсияи клавиатурӣ, дастрасӣ.

import axe from "axe-core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { describe, expect, it, vi, type Mock } from "vitest";

import { MapCanvas } from "../MapCanvas";
import { MAP } from "../messages";
import type { MapLocation } from "../types";
import { makeOfficeLocation, makeProjectLocation } from "./_fixtures";

const t = (key: string): string => translate("tg", key);

const at = (key: string, lat: number, lng: number, title = key): MapLocation =>
  makeProjectLocation({ key, slug: key, lat, lng, title });

function mount(
  locations: MapLocation[],
  options: { selectedKey?: string | null; onSelect?: Mock } = {},
) {
  const onSelect: Mock = options.onSelect ?? vi.fn();
  const view = render(
    <MapCanvas
      locations={locations}
      t={t}
      selectedKey={options.selectedKey ?? null}
      onSelect={onSelect}
    />,
  );
  return { ...view, onSelect };
}

function markers(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("button[data-marker]")];
}

describe("MapCanvas", () => {
  it("renders one button per marker", () => {
    mount([at("a", 38.1, 68.1), at("b", 38.9, 68.9)]);
    expect(markers()).toHaveLength(2);
  });

  it("labels each marker with its kind and title", () => {
    mount([makeOfficeLocation(), makeProjectLocation()]);
    expect(
      screen.getByRole("button", { name: `${t(MAP.markerOffice)}: Acme Build` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: `${t(MAP.markerProject)}: Резиденсияи А` }),
    ).toBeInTheDocument();
  });

  it("positions markers inside the viewport", () => {
    mount([at("a", 38.1, 68.1), at("b", 38.9, 68.9)]);
    for (const marker of markers()) {
      const left = Number.parseFloat(marker.style.left);
      const top = Number.parseFloat(marker.style.top);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left).toBeLessThanOrEqual(100);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(top).toBeLessThanOrEqual(100);
    }
  });

  it("collapses overlapping markers into one cluster with a count", () => {
    mount([at("a", 38.5, 68.5), at("b", 38.5001, 68.5001), at("c", 38.9, 68.9)]);
    expect(markers()).toHaveLength(2);
    const cluster = screen.getByRole("button", { name: `${t(MAP.cluster)}: 2` });
    expect(cluster).toHaveAttribute("data-kind", "cluster");
    expect(cluster).toHaveTextContent("2");
  });

  it("hands the whole cluster to the selection handler", async () => {
    const user = userEvent.setup();
    const { onSelect } = mount([at("a", 38.5, 68.5), at("b", 38.5001, 68.5001)]);
    await user.click(screen.getByRole("button", { name: `${t(MAP.cluster)}: 2` }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    const [, items] = onSelect.mock.calls[0] as [string, MapLocation[]];
    expect(items.map((item) => item.key)).toEqual(["a", "b"]);
  });

  it("hands a single marker to the selection handler", async () => {
    const user = userEvent.setup();
    const { onSelect } = mount([at("a", 38.1, 68.1), at("b", 38.9, 68.9)]);
    await user.click(screen.getByRole("button", { name: `${t(MAP.markerProject)}: a` }));
    const [key, items] = onSelect.mock.calls[0] as [string, MapLocation[]];
    expect(key).toBe("a");
    expect(items).toHaveLength(1);
  });

  it("marks the selected marker with aria-pressed", () => {
    mount([at("a", 38.1, 68.1), at("b", 38.9, 68.9)], { selectedKey: "b" });
    expect(screen.getByRole("button", { name: `${t(MAP.markerProject)}: b` })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: `${t(MAP.markerProject)}: a` })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("distinguishes offices from projects by shape, not by colour alone", () => {
    mount([makeOfficeLocation(), makeProjectLocation()]);
    const kinds = markers().map((marker) => marker.dataset.kind);
    expect(kinds).toContain("office");
    expect(kinds).toContain("project");
  });

  it("moves focus between markers with the arrow keys", async () => {
    const user = userEvent.setup();
    mount([at("a", 38.1, 68.1), at("b", 38.5, 68.5), at("c", 38.9, 68.9)]);
    const [first, second, third] = markers();
    first!.focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(second);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(third);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(first);
  });

  it("walks backwards with ArrowLeft and wraps around", async () => {
    const user = userEvent.setup();
    mount([at("a", 38.1, 68.1), at("b", 38.9, 68.9)]);
    const [first, second] = markers();
    first!.focus();
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(second);
  });

  it("jumps to the first and last marker with Home and End", async () => {
    const user = userEvent.setup();
    mount([at("a", 38.1, 68.1), at("b", 38.5, 68.5), at("c", 38.9, 68.9)]);
    const list = markers();
    list[1]!.focus();
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(list[2]);
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(list[0]);
  });

  it("keeps every marker reachable with plain Tab", async () => {
    const user = userEvent.setup();
    mount([at("a", 38.1, 68.1), at("b", 38.9, 68.9)]);
    await user.tab();
    expect(document.activeElement).toBe(markers()[0]);
  });

  it("hides the decorative grid from assistive technology", () => {
    const { container } = mount([at("a", 38.1, 68.1)]);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("shows an explicit empty state instead of a blank box", () => {
    mount([]);
    expect(screen.getByRole("status")).toHaveTextContent(t(MAP.emptyTitle));
    expect(markers()).toHaveLength(0);
  });

  it("never asks for the browser geolocation", () => {
    const getCurrentPosition = vi.fn();
    vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition } });
    mount([at("a", 38.1, 68.1)]);
    expect(getCurrentPosition).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("has no accessibility violations (axe)", async () => {
    const { container } = mount([makeOfficeLocation(), makeProjectLocation()]);
    const result = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});
