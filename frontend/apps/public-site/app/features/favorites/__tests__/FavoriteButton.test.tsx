// Тугмаи дилхоҳ: ҳолати ду вазъиятӣ, ҳад ва номи дастраси беназир.

import React from "react";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";

import {
  getSelectionStore,
  publicStorageKey,
  resetPublicStorageForTests,
} from "../../../../lib/storage";
import { renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import { FavoriteButton } from "../FavoriteButton";
import { FAVORITES_LIMIT } from "../useSelection";

const KEY = publicStorageKey("acme", "favorites");

beforeEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

afterEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

describe("FavoriteButton", () => {
  it("starts unpressed and adds the apartment on click", () => {
    renderWithTenant(<FavoriteButton apartmentId="apt-101" title="Хонаи 101" />);
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(button);

    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(getSelectionStore(KEY, FAVORITES_LIMIT).getSnapshot()).toEqual(["apt-101"]);
  });

  it("removes the apartment on the second click", () => {
    renderWithTenant(<FavoriteButton apartmentId="apt-101" title="Хонаи 101" />);
    const button = screen.getByRole("button");
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(getSelectionStore(KEY, FAVORITES_LIMIT).getSnapshot()).toEqual([]);
  });

  it("names the apartment so that a screen reader can tell buttons apart", () => {
    renderWithTenant(<FavoriteButton apartmentId="apt-101" title="Хонаи 101" />);
    expect(
      screen.getByRole("button", {
        name: `${translate("tg", "public.favorites.add")} — Хонаи 101`,
      }),
    ).toBeInTheDocument();
  });

  it("shows the saved state that another tab has written", () => {
    window.localStorage.setItem(KEY, JSON.stringify({ v: 1, items: ["apt-101"] }));
    renderWithTenant(<FavoriteButton apartmentId="apt-101" title="Хонаи 101" />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  });

  it("blocks a new apartment once the limit is reached and says why", () => {
    const ids = Array.from({ length: FAVORITES_LIMIT }, (_, index) => `apt-${index}`);
    window.localStorage.setItem(KEY, JSON.stringify({ v: 1, items: ids }));

    renderWithTenant(<FavoriteButton apartmentId="apt-new" title="Хонаи нав" />);
    const button = screen.getByRole("button");
    // Тугма `disabled` НЕСТ — фокусро нигоҳ медорад ва сабабро мегӯяд.
    expect(button).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(button);

    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("status")).toHaveTextContent(
      translate("tg", "public.favorites.limit"),
    );
  });

  it("renders nothing for an empty id", () => {
    const { container } = renderWithTenant(<FavoriteButton apartmentId="" title="Хона" />);
    expect(container.querySelector("button")).toBeNull();
  });

  it("keeps two buttons for the same apartment in sync", () => {
    renderWithTenant(
      <>
        <FavoriteButton apartmentId="apt-101" title="Хонаи 101" />
        <FavoriteButton apartmentId="apt-101" title="Хонаи 101" />
      </>,
    );
    const [first, second] = screen.getAllByRole("button");
    fireEvent.click(first as HTMLElement);
    expect(second).toHaveAttribute("aria-pressed", "true");
  });
});
