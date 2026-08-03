// Саҳифаи муқоиса: барқарорсозӣ аз URL, ҷадвали дастрас, хориҷкунӣ ва пайванд.

import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";

import {
  getSelectionStore,
  publicStorageKey,
  resetPublicStorageForTests,
} from "../../../../lib/storage";
import { renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import { resetNavigation, setTestLocation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeCard, makeFetcher } from "../../favorites/__tests__/_fixtures";
import { COMPARE_LIMIT } from "../../favorites/useSelection";
import { CompareView } from "../CompareView";

const KEY = publicStorageKey("acme", "compare");
const tg = (key: string) => translate("tg", key);

function seed(ids: string[]): void {
  window.localStorage.setItem(KEY, JSON.stringify({ v: 1, items: ids }));
}

beforeEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
  resetNavigation("/tg/compare");
});

afterEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

const twoCards = () =>
  makeFetcher([
    [
      makeCard({ slug: "apt-a", title: "Хонаи A" }),
      makeCard({ slug: "apt-b", title: "Хонаи B" }),
      makeCard({ slug: "apt-c", title: "Хонаи C" }),
    ],
  ]);

describe("CompareView", () => {
  it("shows the empty state when nothing is selected", () => {
    const { fetcher } = twoCards();
    renderWithTenant(<CompareView fetcher={fetcher} />);
    expect(screen.getByText(tg("public.favorites.compare.empty.title"))).toBeInTheDocument();
  });

  it("renders an accessible table with one column per apartment", async () => {
    seed(["apt-a", "apt-b"]);
    const { fetcher } = twoCards();
    renderWithTenant(<CompareView fetcher={fetcher} />);

    const table = await screen.findByRole("table");
    const headers = within(table).getAllByRole("columnheader");
    expect(headers.map((node) => node.textContent)).toEqual([
      tg("public.favorites.compare.row.apartment"),
      expect.stringContaining("Хонаи A"),
      expect.stringContaining("Хонаи B"),
    ]);
    // Сарлавҳаи ҳар сатр — `<th scope="row">`.
    expect(within(table).getAllByRole("rowheader").length).toBeGreaterThan(5);
  });

  it("puts the horizontal scroll inside a keyboard-reachable region", async () => {
    seed(["apt-a", "apt-b"]);
    const { fetcher } = twoCards();
    const { container } = renderWithTenant(<CompareView fetcher={fetcher} />);

    await screen.findByRole("table");
    const region = container.querySelector(".cmp-scroll");
    expect(region).toHaveAttribute("role", "region");
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region).toHaveAttribute("aria-label", tg("public.favorites.compare.table"));
  });

  it("restores the selection from a shared ?ids= link", async () => {
    setTestLocation("/tg/compare?ids=apt-c,apt-a");
    const { fetcher } = twoCards();
    renderWithTenant(<CompareView fetcher={fetcher} />);

    await waitFor(() => {
      expect(getSelectionStore(KEY, COMPARE_LIMIT).getSnapshot()).toEqual(["apt-c", "apt-a"]);
    });
    const table = await screen.findByRole("table");
    const headers = within(table).getAllByRole("columnheader");
    expect(headers[1]?.textContent).toContain("Хонаи C");
  });

  it("silently ignores unknown or foreign ids in a shared link", async () => {
    setTestLocation("/tg/compare?ids=apt-a,foreign-slug,../etc/passwd");
    const { fetcher } = twoCards();
    renderWithTenant(<CompareView fetcher={fetcher} />);

    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("columnheader")).toHaveLength(2);
    // Ҳеҷ хабари «чунин квартира ҳаст, вале нашр нашуд» — ин ихроҷи маълумот мебуд.
    expect(screen.queryByText("foreign-slug")).toBeNull();
    await waitFor(() => {
      expect(getSelectionStore(KEY, COMPARE_LIMIT).getSnapshot()).toEqual(["apt-a"]);
    });
  });

  it("caps a shared link at the comparison limit", async () => {
    setTestLocation("/tg/compare?ids=a1,a2,a3,a4,a5,a6");
    const { fetcher } = makeFetcher([[]]);
    renderWithTenant(<CompareView fetcher={fetcher} />);
    await waitFor(() => {
      expect(getSelectionStore(KEY, COMPARE_LIMIT).getSnapshot()).toHaveLength(COMPARE_LIMIT);
    });
  });

  it("removes a single apartment from the table", async () => {
    seed(["apt-a", "apt-b"]);
    const { fetcher } = twoCards();
    renderWithTenant(<CompareView fetcher={fetcher} />);

    await screen.findByRole("table");
    fireEvent.click(
      screen.getByRole("button", {
        name: `${tg("public.favorites.compare.remove")} — Хонаи A`,
      }),
    );

    await waitFor(() => {
      expect(getSelectionStore(KEY, COMPARE_LIMIT).getSnapshot()).toEqual(["apt-b"]);
    });
  });

  it("clears the whole comparison", async () => {
    seed(["apt-a", "apt-b"]);
    const { fetcher } = twoCards();
    renderWithTenant(<CompareView fetcher={fetcher} />);

    await screen.findByRole("table");
    fireEvent.click(
      screen.getByRole("button", { name: tg("public.favorites.compare.clearAll") }),
    );

    expect(
      await screen.findByText(tg("public.favorites.compare.empty.title")),
    ).toBeInTheDocument();
  });

  it("asks for a second apartment when only one is selected", async () => {
    seed(["apt-a"]);
    const { fetcher } = twoCards();
    renderWithTenant(<CompareView fetcher={fetcher} />);
    expect(await screen.findByText(tg("public.favorites.compare.min"))).toBeInTheDocument();
  });

  it("offers a share link that round-trips the current selection", async () => {
    seed(["apt-a", "apt-b"]);
    const { fetcher } = twoCards();
    renderWithTenant(<CompareView fetcher={fetcher} />);

    const input = (await screen.findByLabelText(
      tg("public.favorites.compare.share.label"),
    )) as HTMLInputElement;
    await waitFor(() => {
      expect(input.value).toContain("ids=apt-a%2Capt-b");
    });
    expect(input.value).toContain("/tg/compare");
  });

  it("reports a failed copy instead of staying silent", async () => {
    seed(["apt-a", "apt-b"]);
    const { fetcher } = twoCards();
    renderWithTenant(
      <CompareView fetcher={fetcher} copyText={async () => Promise.reject(new Error("no"))} />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: tg("public.favorites.compare.share.copy") }),
    );

    expect(
      await screen.findByText(tg("public.favorites.compare.share.failed")),
    ).toBeInTheDocument();
  });

  it("confirms a successful copy", async () => {
    seed(["apt-a", "apt-b"]);
    const { fetcher } = twoCards();
    const copied: string[] = [];
    renderWithTenant(
      <CompareView
        fetcher={fetcher}
        copyText={async (text: string) => {
          copied.push(text);
        }}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: tg("public.favorites.compare.share.copy") }),
    );

    expect(
      await screen.findByText(tg("public.favorites.compare.share.copied")),
    ).toBeInTheDocument();
    expect(copied[0]).toContain("ids=apt-a%2Capt-b");
  });

  it("does not fight the user after a shared link was applied", async () => {
    setTestLocation("/tg/compare?ids=apt-a,apt-b");
    const { fetcher } = twoCards();
    renderWithTenant(<CompareView fetcher={fetcher} />);

    await screen.findByRole("table");
    fireEvent.click(
      screen.getByRole("button", {
        name: `${tg("public.favorites.compare.remove")} — Хонаи A`,
      }),
    );

    // URL ҳанӯз ҳамон аст; effect набояд банди хориҷшударо баргардонад.
    await waitFor(() => {
      expect(getSelectionStore(KEY, COMPARE_LIMIT).getSnapshot()).toEqual(["apt-b"]);
    });
  });
});
