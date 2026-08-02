// Саҳифаи ҷустуҷӯ — рафтори якҷоя.
//
// Тестҳо ба МАТНИ тарҷумашуда такя намекунанд (namespace-и `public.search.*`
// ҳанӯз ба barrel васл нашудааст — ниг. `messages.test.ts`), балки ба
// САХТОРИ дастрасӣ (role/aria) ва ба МАЪЛУМОТИ худи ҷавоб. Ин ҳам устувортар
// аст: тағйири матни луғат тестро намешиканад, вале нест шудани нақш ё
// вайрон шудани ҳолати URL — мешиканад.

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
// Дубли `next/navigation` МУСТАҚИМАН ворид мешавад, на бо alias-и vitest:
// `tsc` alias-и vitest-ро намебинад ва воридоти `next/navigation` хатои
// «чунин export нест» медод.
import {
  resetNavigation,
  setTestLocation,
} from "../../../components/__tests__/_harness/nextNavigation";

import { renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import { SearchView } from "../SearchView";
import type { SearchFetcher } from "../api";
import type { SearchResponse } from "../types";
import { makeResponse } from "./_fixtures";

function fetcherFor(response: SearchResponse): { fetcher: SearchFetcher; calls: string[] } {
  const calls: string[] = [];
  const fetcher: SearchFetcher = async ({ query }) => {
    calls.push(query.q);
    return { ok: true, data: response };
  };
  return { fetcher, calls };
}

function renderView(props: Parameters<typeof SearchView>[0] = {}) {
  return renderWithTenant(<SearchView debounceMs={0} {...props} />, { locale: "tg" });
}

describe("SearchView", () => {
  beforeEach(() => {
    resetNavigation("/tg/search");
    window.localStorage.clear();
  });

  it("shows the start state when the query is too short", () => {
    setTestLocation("/tg/search?q=T");
    const { fetcher, calls } = fetcherFor(makeResponse());
    renderView({ fetcher });
    // Пурсиши кӯтоҳ ба backend НАМЕРАВАД — вагарна корбар 400 мегирифт.
    expect(calls).toEqual([]);
    expect(screen.getByRole("region", { name: /.*/ })).toBeInTheDocument();
  });

  it("renders SSR data without a second request", () => {
    setTestLocation("/tg/search?q=Tower");
    const response = makeResponse();
    const { fetcher, calls } = fetcherFor(response);
    renderView({
      fetcher,
      initialData: response,
      initialQuery: {
        q: "Tower",
        types: [],
        project: "",
        city: "",
        rooms: [],
        min_price: "",
        max_price: "",
        currency: "",
        min_area: "",
        max_area: "",
        status: [],
        page: 1,
        page_size: 20,
      },
    });
    expect(calls).toEqual([]);
    // «Tower One» ду бор ҳаст: сарлавҳаи бино ва `meta.building`-и квартира.
    expect(screen.getAllByText("Tower One").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Sitora Residence").length).toBeGreaterThan(0);
    expect(screen.getByText("Apartment Tower A")).toBeInTheDocument();
  });

  it("groups results by type and shows the total count of each group", async () => {
    setTestLocation("/tg/search?q=Tower");
    const { fetcher } = fetcherFor(makeResponse());
    renderView({ fetcher });
    await waitFor(() => expect(screen.getAllByText("Tower One").length).toBeGreaterThan(0));
    const headings = screen.getAllByRole("heading", { level: 2 });
    // Се блоки натиҷа (лоиҳа, бино, квартира) + сарлавҳаи панели филтрҳо.
    expect(headings.length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText("(1)").length).toBe(3);
  });

  it("every result links to a real route with the tenant prefix", async () => {
    setTestLocation("/tg/search?q=Tower");
    const { fetcher } = fetcherFor(makeResponse());
    renderWithTenant(<SearchView debounceMs={0} fetcher={fetcher} />, {
      locale: "tg",
      prefix: "/c/acme",
    });
    await waitFor(() => expect(screen.getAllByText("Tower One").length).toBeGreaterThan(0));
    const link = screen.getByRole("link", { name: "Tower One" });
    expect(link).toHaveAttribute("href", "/c/acme/tg/projects/project-p1/buildings/building-b1");
  });

  it("writes the submitted query into the URL and remembers it locally", async () => {
    setTestLocation("/tg/search");
    const { fetcher } = fetcherFor(makeResponse());
    const navigate = vi.fn();
    renderView({ fetcher, onNavigate: navigate });

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Tower" } });
    fireEvent.submit(screen.getByRole("search"));

    expect(navigate).toHaveBeenCalledWith("/tg/search?q=Tower");
    expect(window.localStorage.getItem("bh.public.search.11111111-1111-4111-8111-111111111111")).toContain(
      "Tower",
    );
  });

  it("a filter change goes through the URL, never through hidden state", async () => {
    setTestLocation("/tg/search?q=Tower");
    const { fetcher } = fetcherFor(makeResponse());
    const navigate = vi.fn();
    renderView({ fetcher, onNavigate: navigate });
    await waitFor(() => expect(screen.getAllByText("Tower One").length).toBeGreaterThan(0));

    fireEvent.click(screen.getByLabelText("2"));
    expect(navigate).toHaveBeenCalledWith("/tg/search?q=Tower&rooms=2");
  });

  it("explains why other groups disappear when an apartment-only filter is set", async () => {
    setTestLocation("/tg/search?q=Tower&rooms=2");
    const { fetcher } = fetcherFor(makeResponse({ types: ["apartments"] }));
    renderView({ fetcher });
    await waitFor(() =>
      expect(screen.getAllByRole("status").some((node) => node.textContent !== "")).toBe(true),
    );
  });

  it("shows the empty state when nothing matched", async () => {
    setTestLocation("/tg/search?q=zzzz");
    const { fetcher } = fetcherFor(
      makeResponse({
        count: 0,
        counts: { projects: 0, buildings: 0, apartments: 0, content: 0 },
        groups: [],
        suggestions: [],
      }),
    );
    renderView({ fetcher });
    await waitFor(() => expect(screen.queryByText("Tower One")).not.toBeInTheDocument());
    expect(screen.getByText("0", { exact: false })).toBeInTheDocument();
  });

  it("shows an error state with a working retry", async () => {
    setTestLocation("/tg/search?q=Tower");
    let attempts = 0;
    const fetcher: SearchFetcher = async () => {
      attempts += 1;
      return {
        ok: false,
        error: { code: "public_search_invalid_filter", message: "bad", status: 400 },
      };
    };
    renderView({ fetcher });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button"));
    await waitFor(() => expect(attempts).toBeGreaterThan(1));
  });

  it("ignores a stale response that arrives after a newer one", async () => {
    setTestLocation("/tg/search?q=Tower");
    const slow = makeResponse({ groups: [], count: 111 });
    const fast = makeResponse({ groups: [], count: 222 });
    let call = 0;
    const fetcher: SearchFetcher = async () => {
      call += 1;
      if (call === 1) {
        await new Promise((resolve) => setTimeout(resolve, 30));
        return { ok: true, data: slow };
      }
      return { ok: true, data: fast };
    };
    renderView({ fetcher });
    await act(async () => {
      setTestLocation("/tg/search?q=Tower%20One");
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    // Ҷавоби дархости КӮҲНА дертар расид — вале ба ҳолат нагузашт.
    expect(screen.queryByText("111", { exact: false })).not.toBeInTheDocument();
  });
});

describe("SearchView drawer", () => {
  beforeEach(() => {
    resetNavigation("/tg/search?q=Tower");
    window.localStorage.clear();
  });

  it("opens as a modal dialog and closes on Escape, returning focus", async () => {
    const { fetcher } = fetcherFor(makeResponse());
    renderView({ fetcher });
    await waitFor(() => expect(screen.getAllByText("Tower One").length).toBeGreaterThan(0));

    const trigger = screen.getByRole("button", { expanded: false });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("aria-labelledby");
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.body.style.overflow).not.toBe("hidden");
    expect(document.activeElement).toBe(trigger);
  });
});
