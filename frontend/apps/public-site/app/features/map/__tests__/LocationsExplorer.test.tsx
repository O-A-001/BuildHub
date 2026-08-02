// Интеграцияи бахши харита: боркунии lazy, режимҳо, пешнамоиш, дастрасӣ.

import axe from "axe-core";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LocationsExplorer, type LocationsView } from "../LocationsExplorer";
import { MapCanvas, type MapCanvasProps } from "../MapCanvas";
import { MAP } from "../messages";
import { renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import type { PublicLocationsResponse } from "../types";
import { makeLocationsResponse, makeOfficeLocation, makeProjectLocation } from "./_fixtures";

const t = (key: string): string => translate("tg", key);

/** `matchMedia`-и jsdom вуҷуд надорад — ин ҷо дубли идорашаванда. */
function stubMatchMedia(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );
}

interface MountOptions {
  data?: PublicLocationsResponse | null;
  initialView?: LocationsView;
  compact?: boolean;
  loadCanvas?: () => Promise<typeof MapCanvas>;
  prefix?: string;
}

function mount(options: MountOptions = {}) {
  stubMatchMedia(options.compact ?? false);
  const loads: number[] = [];
  const loadCanvas =
    options.loadCanvas ??
    (async () => {
      loads.push(1);
      return MapCanvas;
    });
  const view = renderWithTenant(
    <LocationsExplorer
      data={options.data === undefined ? makeLocationsResponse() : options.data}
      initialView={options.initialView ?? "map"}
      loadCanvas={loadCanvas as () => Promise<React.ComponentType<MapCanvasProps>>}
    />,
    { prefix: options.prefix ?? "" },
  );
  return { ...view, loads };
}

const markers = (): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>("button[data-marker]"),
];

beforeEach(() => {
  stubMatchMedia(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("LocationsExplorer — SSR fallback", () => {
  it("renders the full list before the map chunk arrives", () => {
    mount({ loadCanvas: () => new Promise(() => undefined) });
    expect(screen.getByRole("list", { name: t(MAP.a11yList) })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("shows a loading state while the chunk is pending", () => {
    mount({ loadCanvas: () => new Promise(() => undefined) });
    expect(screen.getByRole("status")).toHaveTextContent(t(MAP.loading));
  });

  it("keeps the list when the chunk fails to load", async () => {
    mount({ loadCanvas: () => Promise.reject(new Error("chunk error")) });
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(t(MAP.errorText)),
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("shows an error block when the server returned no data", () => {
    mount({ data: null });
    expect(screen.getByRole("alert")).toHaveTextContent(t(MAP.errorTitle));
  });
});

describe("LocationsExplorer — lazy loading", () => {
  it("does not load the map chunk in list mode", async () => {
    const { loads } = mount({ initialView: "list" });
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
    expect(loads).toHaveLength(0);
    expect(markers()).toHaveLength(0);
  });

  it("loads the chunk exactly once when the map is shown", async () => {
    const user = userEvent.setup();
    const { loads } = mount({ initialView: "map" });
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(screen.getByRole("button", { name: t(MAP.viewList) }));
    await user.click(screen.getByRole("button", { name: t(MAP.viewMap) }));
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    expect(loads).toHaveLength(1);
  });

  it("loads the chunk on demand when the user switches to the map", async () => {
    const user = userEvent.setup();
    const { loads } = mount({ initialView: "list" });
    expect(loads).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: t(MAP.viewMap) }));
    await waitFor(() => expect(loads).toHaveLength(1));
  });
});

describe("LocationsExplorer — view toggle", () => {
  it("exposes the current mode through aria-pressed", async () => {
    const user = userEvent.setup();
    mount();
    expect(screen.getByRole("button", { name: t(MAP.viewMap) })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: t(MAP.viewList) }));
    expect(screen.getByRole("button", { name: t(MAP.viewList) })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("keeps the list visible in both modes (no map-only data)", async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: t(MAP.viewList) }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(markers()).toHaveLength(0);
  });

  it("shows the marker counts from the payload", () => {
    mount({
      data: makeLocationsResponse({
        projects: [makeProjectLocation(), makeProjectLocation({ slug: "b" })],
      }),
    });
    const counts = screen.getByText(t(MAP.markersTotal), { exact: false });
    expect(counts).toHaveTextContent("3");
  });
});

describe("LocationsExplorer — preview", () => {
  it("opens a non-modal side panel on a wide screen", async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(markers()[0]!);
    const preview = screen.getByRole("region", { name: t(MAP.previewTitle) });
    expect(preview).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the same facts the list shows", async () => {
    const user = userEvent.setup();
    mount({ data: makeLocationsResponse({ offices: [] }) });
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(markers()[0]!);
    const preview = screen.getByRole("region", { name: t(MAP.previewTitle) });
    expect(within(preview).getByText("Душанбе, Сино")).toBeInTheDocument();
    expect(within(preview).getByText("38.575000, 68.790000")).toBeInTheDocument();
  });

  it("closes the preview from its own button", async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(markers()[0]!);
    await user.click(screen.getByRole("button", { name: t(MAP.previewClose) }));
    expect(screen.queryByRole("region", { name: t(MAP.previewTitle) })).not.toBeInTheDocument();
  });

  it("lists every member of a cluster", async () => {
    const user = userEvent.setup();
    mount({
      data: makeLocationsResponse({
        offices: [makeOfficeLocation({ lat: 38.5, lng: 68.5 })],
        projects: [makeProjectLocation({ lat: 38.5001, lng: 68.5001 })],
      }),
    });
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    expect(markers()).toHaveLength(1);
    await user.click(markers()[0]!);
    const preview = screen.getByRole("region", { name: t(MAP.previewTitle) });
    expect(within(preview).getAllByRole("listitem")).toHaveLength(2);
  });

  it("selects a marker from the list and switches to the map", async () => {
    const user = userEvent.setup();
    mount({ initialView: "list" });
    const buttons = screen.getAllByRole("button", { name: t(MAP.actionShowOnMap) });
    await user.click(buttons[0]!);
    await waitFor(() =>
      expect(screen.getByRole("region", { name: t(MAP.previewTitle) })).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: t(MAP.viewMap) })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("links the preview through the tenant prefix", async () => {
    const user = userEvent.setup();
    mount({ data: makeLocationsResponse({ offices: [] }), prefix: "/c/acme" });
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(markers()[0]!);
    const preview = screen.getByRole("region", { name: t(MAP.previewTitle) });
    expect(within(preview).getByRole("link", { name: t(MAP.actionDetails) })).toHaveAttribute(
      "href",
      "/c/acme/tg/projects/residence-a",
    );
  });
});

describe("LocationsExplorer — mobile bottom sheet", () => {
  it("becomes a modal dialog on a compact viewport", async () => {
    const user = userEvent.setup();
    mount({ compact: true });
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(markers()[0]!);
    const dialog = await screen.findByRole("dialog", { name: t(MAP.previewTitle) });
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  it("moves focus into the sheet and locks page scrolling", async () => {
    const user = userEvent.setup();
    mount({ compact: true });
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(markers()[0]!);
    const dialog = await screen.findByRole("dialog", { name: t(MAP.previewTitle) });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("closes on Escape and restores page scrolling", async () => {
    const user = userEvent.setup();
    mount({ compact: true });
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(markers()[0]!);
    await screen.findByRole("dialog", { name: t(MAP.previewTitle) });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("traps Tab inside the sheet", async () => {
    const user = userEvent.setup();
    mount({ compact: true });
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(markers()[0]!);
    const dialog = await screen.findByRole("dialog", { name: t(MAP.previewTitle) });
    for (let step = 0; step < 12; step += 1) {
      // eslint-disable-next-line no-await-in-loop
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it("hides the backdrop from assistive technology", async () => {
    const user = userEvent.setup();
    const { container } = mount({ compact: true });
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    await user.click(markers()[0]!);
    await screen.findByRole("dialog", { name: t(MAP.previewTitle) });
    expect(container.querySelector(".pubmap-sheet-backdrop")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });
});

describe("LocationsExplorer — accessibility", () => {
  it("always exposes the keyboard hint", () => {
    mount();
    expect(screen.getByText(t(MAP.a11yKeyboardHint))).toBeInTheDocument();
  });

  it("always exposes the approximation disclaimer", () => {
    mount();
    expect(screen.getByText(t(MAP.disclaimer))).toBeInTheDocument();
  });

  it("has no accessibility violations in map mode (axe)", async () => {
    const { container } = mount();
    await waitFor(() => expect(markers().length).toBeGreaterThan(0));
    const result = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("has no accessibility violations in list mode (axe)", async () => {
    const { container } = mount({ initialView: "list" });
    const result = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});
