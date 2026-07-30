// Тести экрани «сайт дастнорас»: бе bootstrap/контекст кор мекунад ва матни
// системавиро дар забони додашуда нишон медиҳад.

import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SiteUnavailable } from "../SiteUnavailable";

describe("SiteUnavailable", () => {
  it("renders the localized message in Tajik", () => {
    render(<SiteUnavailable locale="tg" />);
    expect(
      screen.getByRole("heading", { name: "Сайт ҳоло дастнорас аст" })
    ).toBeInTheDocument();
  });

  it("renders the localized message in Russian and English", () => {
    const { unmount } = render(<SiteUnavailable locale="ru" />);
    expect(screen.getByRole("heading", { name: "Сайт сейчас недоступен" })).toBeInTheDocument();
    unmount();

    render(<SiteUnavailable locale="en" />);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 }).textContent).not.toBe("");
  });
});
