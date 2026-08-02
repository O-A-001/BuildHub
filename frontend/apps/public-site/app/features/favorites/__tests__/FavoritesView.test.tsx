// Саҳифаи дилхоҳҳо: ҳолати холӣ, рӯйхат, тозакунии худкор ва хато.

import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";

import {
  getSelectionStore,
  publicStorageKey,
  resetPublicStorageForTests,
} from "../../../../lib/storage";
import { renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import { FavoritesView } from "../FavoritesView";
import { FAVORITES_LIMIT } from "../useSelection";

import { makeCard, makeFailingFetcher, makeFetcher } from "./_fixtures";

const KEY = publicStorageKey("acme", "favorites");
const tg = (key: string) => translate("tg", key);

function seed(ids: string[]): void {
  window.localStorage.setItem(KEY, JSON.stringify({ v: 1, items: ids }));
}

beforeEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

afterEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

describe("FavoritesView", () => {
  it("shows the empty state and a link to the catalogue", () => {
    const { fetcher } = makeFetcher([[]]);
    renderWithTenant(<FavoritesView fetcher={fetcher} />);
    expect(screen.getByText(tg("public.favorites.empty.title"))).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: tg("public.favorites.empty.cta") }),
    ).toHaveAttribute("href", "/tg/apartments");
  });

  it("renders the saved apartments in the stored order", async () => {
    seed(["apt-b", "apt-a"]);
    const { fetcher } = makeFetcher([
      [makeCard({ slug: "apt-a", title: "Хонаи A" }), makeCard({ slug: "apt-b", title: "Хонаи B" })],
    ]);

    renderWithTenant(<FavoritesView fetcher={fetcher} />);

    const list = await screen.findByRole("list", { name: tg("public.favorites.a11y.list") });
    await waitFor(() => {
      expect(list.querySelectorAll("article")).toHaveLength(2);
    });
    const titles = [...list.querySelectorAll(".fav-card-title")].map((node) => node.textContent);
    expect(titles).toEqual(["Хонаи B", "Хонаи A"]);
  });

  it("silently drops an apartment that is no longer public and says so softly", async () => {
    seed(["apt-a", "apt-gone"]);
    const { fetcher } = makeFetcher([[makeCard({ slug: "apt-a" })]]);

    renderWithTenant(<FavoritesView fetcher={fetcher} />);

    await waitFor(() => {
      expect(getSelectionStore(KEY, FAVORITES_LIMIT).getSnapshot()).toEqual(["apt-a"]);
    });
    // Қайди МУЛОИМ, на экрани хато.
    expect(await screen.findByText(tg("public.favorites.notice.removed"))).toBeInTheDocument();
    expect(screen.queryByText(tg("public.favorites.error.title"))).toBeNull();
  });

  it("keeps favourites untouched when the catalogue could not be scanned fully", async () => {
    seed(["apt-a", "apt-far"]);
    // Панҷ саҳифа, вале дар ҳар саҳифа як банд — банди «apt-far» ёфт намешавад,
    // зеро fetcher онро тамоман надорад; скан то охир меравад ва...
    const { fetcher } = makeFetcher([[makeCard({ slug: "apt-a" })]]);
    renderWithTenant(<FavoritesView fetcher={fetcher} />);
    await waitFor(() => {
      expect(getSelectionStore(KEY, FAVORITES_LIMIT).getSnapshot()).toEqual(["apt-a"]);
    });
  });

  it("shows an error state with a retry button when the request fails", async () => {
    seed(["apt-a"]);
    renderWithTenant(<FavoritesView fetcher={makeFailingFetcher()} />);

    expect(await screen.findByText(tg("public.favorites.error.title"))).toBeInTheDocument();
    // Ҳеҷ банд хориҷ намешавад — хато далели набудани квартира нест.
    expect(getSelectionStore(KEY, FAVORITES_LIMIT).getSnapshot()).toEqual(["apt-a"]);
    expect(
      screen.getByRole("button", { name: tg("public.favorites.error.retry") }),
    ).toBeInTheDocument();
  });

  it("clears the whole list", async () => {
    seed(["apt-a"]);
    const { fetcher } = makeFetcher([[makeCard({ slug: "apt-a" })]]);
    renderWithTenant(<FavoritesView fetcher={fetcher} />);

    fireEvent.click(screen.getByRole("button", { name: tg("public.favorites.clearAll") }));

    expect(await screen.findByText(tg("public.favorites.empty.title"))).toBeInTheDocument();
    expect(getSelectionStore(KEY, FAVORITES_LIMIT).getSnapshot()).toEqual([]);
  });

  it("shows the price policy text instead of inventing a number", async () => {
    seed(["apt-hidden"]);
    const { fetcher } = makeFetcher([
      [
        makeCard({
          slug: "apt-hidden",
          price: null,
          price_per_m2: null,
          price_display: "public.apartments.price.hidden",
        }),
      ],
    ]);

    renderWithTenant(<FavoritesView fetcher={fetcher} />);

    expect(
      await screen.findByText(tg("public.apartments.price.hidden")),
    ).toBeInTheDocument();
  });
});
