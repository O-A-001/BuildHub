// Тугмаи муқоиса + синхронизатсияи tab-ҳо дар сатҳи React.

import React from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";

import {
  getSelectionStore,
  publicStorageKey,
  resetPublicStorageForTests,
} from "../../../../lib/storage";
import { renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import { COMPARE_LIMIT } from "../../favorites/useSelection";
import { CompareButton } from "../CompareButton";

const KEY = publicStorageKey("acme", "compare");
const tg = (key: string) => translate("tg", key);

beforeEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

afterEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

describe("CompareButton", () => {
  it("adds and removes the apartment", () => {
    renderWithTenant(<CompareButton apartmentId="apt-101" title="Хонаи 101" />);
    const button = screen.getByRole("button");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(getSelectionStore(KEY, COMPARE_LIMIT).getSnapshot()).toEqual(["apt-101"]);
    fireEvent.click(button);
    expect(getSelectionStore(KEY, COMPARE_LIMIT).getSnapshot()).toEqual([]);
  });

  it("stops at four apartments and explains why", () => {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ v: 1, items: ["a", "b", "c", "d"] }),
    );
    renderWithTenant(<CompareButton apartmentId="apt-new" title="Хонаи нав" />);
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(button);

    expect(getSelectionStore(KEY, COMPARE_LIMIT).getSnapshot()).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
    expect(screen.getByRole("status")).toHaveTextContent(
      tg("public.favorites.compare.limit"),
    );
  });

  it("still allows removing an apartment when the limit is reached", () => {
    window.localStorage.setItem(KEY, JSON.stringify({ v: 1, items: ["a", "b", "c", "d"] }));
    renderWithTenant(<CompareButton apartmentId="a" title="Хонаи A" />);
    const button = screen.getByRole("button");
    expect(button).not.toHaveAttribute("aria-disabled");
    fireEvent.click(button);
    expect(getSelectionStore(KEY, COMPARE_LIMIT).getSnapshot()).toEqual(["b", "c", "d"]);
  });

  it("follows a change made in another browser tab", () => {
    renderWithTenant(<CompareButton apartmentId="apt-101" title="Хонаи 101" />);
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("aria-pressed", "false");

    act(() => {
      window.localStorage.setItem(KEY, JSON.stringify({ v: 1, items: ["apt-101"] }));
      window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    });

    expect(button).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps favourites and comparison in separate keys", () => {
    renderWithTenant(<CompareButton apartmentId="apt-101" title="Хонаи 101" />);
    fireEvent.click(screen.getByRole("button"));
    expect(window.localStorage.getItem(publicStorageKey("acme", "favorites"))).toBeNull();
    expect(window.localStorage.getItem(KEY)).not.toBeNull();
  });
});
