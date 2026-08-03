// Майдони ҷустуҷӯ: пешниҳодҳо, таърих ва клавиатура.
//
// Ин ҷо маҳз ДАСТРАСӢ санҷида мешавад — намунаи `combobox`/`listbox` бе
// клавиатура барои корбари screen reader истифоданашаванда аст.

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SearchBox } from "../SearchBox";
import type { SearchSuggestion } from "../types";

const SUGGESTIONS: SearchSuggestion[] = [
  { text: "Tower One", type: "buildings" },
  { text: "Tower Two", type: "buildings" },
];

const t = (key: string): string => key;

function renderBox(overrides: Partial<Parameters<typeof SearchBox>[0]> = {}) {
  const onSubmit = vi.fn();
  const onRemoveHistory = vi.fn();
  const onClearHistory = vi.fn();
  render(
    <SearchBox
      value=""
      suggestions={SUGGESTIONS}
      history={[]}
      t={t}
      onSubmit={onSubmit}
      onRemoveHistory={onRemoveHistory}
      onClearHistory={onClearHistory}
      {...overrides}
    />,
  );
  return { onSubmit, onRemoveHistory, onClearHistory };
}

describe("SearchBox", () => {
  it("uses the combobox pattern", () => {
    renderBox();
    const input = screen.getByRole("combobox");
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).toHaveAttribute("aria-autocomplete", "list");
    expect(input).toHaveAttribute("aria-controls");
  });

  it("opens the suggestion list while typing", () => {
    renderBox();
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "Tow" } });
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(2);
  });

  it("moves through the options with the arrow keys and selects with Enter", () => {
    const { onSubmit } = renderBox();
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "Tow" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("Tower Two");
  });

  it("wraps around at the ends of the list", () => {
    const { onSubmit } = renderBox();
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "Tow" } });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("Tower Two");
  });

  it("closes the list on Escape without submitting", () => {
    const { onSubmit } = renderBox();
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "Tow" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the typed text with the form", () => {
    const { onSubmit } = renderBox();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Sitora" } });
    fireEvent.submit(screen.getByRole("search"));
    expect(onSubmit).toHaveBeenCalledWith("Sitora");
  });

  it("shows the local history when the field is empty", () => {
    const { onRemoveHistory } = renderBox({ history: ["Tower", "Sitora"] });
    fireEvent.focus(screen.getByRole("combobox"));
    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options).toHaveLength(2);
    fireEvent.mouseDown(within(options[0]!).getByRole("button", { name: /remove/i }));
    expect(onRemoveHistory).toHaveBeenCalled();
  });

  it("follows the URL when it changes outside the component", () => {
    const { rerender } = render(
      <SearchBox
        value="Tower"
        suggestions={[]}
        history={[]}
        t={t}
        onSubmit={vi.fn()}
        onRemoveHistory={vi.fn()}
        onClearHistory={vi.fn()}
      />,
    );
    expect(screen.getByRole("combobox")).toHaveValue("Tower");
    rerender(
      <SearchBox
        value="Sitora"
        suggestions={[]}
        history={[]}
        t={t}
        onSubmit={vi.fn()}
        onRemoveHistory={vi.fn()}
        onClearHistory={vi.fn()}
      />,
    );
    expect(screen.getByRole("combobox")).toHaveValue("Sitora");
  });
});
