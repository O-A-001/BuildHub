// Тестҳои `app/components/Pagination.tsx`.
//
// Матнҳои интизорӣ ОШКОРО навишта шудаанд (тоҷикӣ/англисӣ), на тавассути
// даъвати ҳамон `t()`, ки компонент истифода мебарад — вагарна тест
// худашро тасдиқ мекард ва тарҷумаи гумшуда ошкор намешуд.

import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Pagination from "../Pagination";
import { renderWithLocale } from "./_harness/render";

describe("Pagination", () => {
  it("shows the from-to-total summary for the current page", () => {
    renderWithLocale(
      <Pagination page={2} pageSize={10} count={34} onPageChange={vi.fn()} />
    );

    expect(screen.getByText("Нишон дода шуд: 11–20 аз 34")).toBeInTheDocument();
  });

  it("reports a zero range when there are no records", () => {
    renderWithLocale(<Pagination page={1} pageSize={25} count={0} onPageChange={vi.fn()} />);

    expect(screen.getByText("Нишон дода шуд: 0–0 аз 0")).toBeInTheDocument();
  });

  it("disables the previous button on the first page", () => {
    renderWithLocale(<Pagination page={1} pageSize={10} count={34} onPageChange={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Қаблӣ" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Баъдӣ" })).toBeEnabled();
  });

  it("disables the next button on the last page", () => {
    // 34 сабт / 10 = 4 саҳифа.
    renderWithLocale(<Pagination page={4} pageSize={10} count={34} onPageChange={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Баъдӣ" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Қаблӣ" })).toBeEnabled();
  });

  it("marks the current page with aria-current", () => {
    renderWithLocale(<Pagination page={3} pageSize={10} count={34} onPageChange={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Саҳифа 3" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(screen.getByRole("button", { name: "Саҳифа 2" })).not.toHaveAttribute("aria-current");
  });

  it("calls onPageChange with the neighbouring page", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    renderWithLocale(<Pagination page={2} pageSize={10} count={34} onPageChange={onPageChange} />);

    await user.click(screen.getByRole("button", { name: "Баъдӣ" }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    await user.click(screen.getByRole("button", { name: "Қаблӣ" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it("calls onPageChange with the number of a page button", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    renderWithLocale(<Pagination page={1} pageSize={10} count={34} onPageChange={onPageChange} />);

    await user.click(screen.getByRole("button", { name: "Саҳифа 4" }));
    expect(onPageChange).toHaveBeenCalledTimes(1);
    expect(onPageChange).toHaveBeenCalledWith(4);
  });

  it("calls onPageSizeChange with a number, not a string", async () => {
    const user = userEvent.setup();
    const onPageSizeChange = vi.fn();
    renderWithLocale(
      <Pagination
        page={1}
        pageSize={25}
        count={340}
        onPageChange={vi.fn()}
        onPageSizeChange={onPageSizeChange}
      />
    );

    await user.selectOptions(screen.getByLabelText("Дар саҳифа"), "50");
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });

  it("hides the page-size control when no handler is given", () => {
    renderWithLocale(<Pagination page={1} pageSize={25} count={340} onPageChange={vi.fn()} />);

    expect(screen.queryByLabelText("Дар саҳифа")).toBeNull();
  });

  it("honours a custom list of page sizes", () => {
    renderWithLocale(
      <Pagination
        page={1}
        pageSize={5}
        count={40}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        pageSizeOptions={[5, 15]}
      />
    );

    const options = screen
      .getAllByRole("option")
      .map((option) => (option as HTMLOptionElement).value);
    expect(options).toEqual(["5", "15"]);
  });

  it("disables every control while the list is loading", () => {
    renderWithLocale(
      <Pagination
        page={2}
        pageSize={10}
        count={34}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        disabled
      />
    );

    expect(screen.getByRole("button", { name: "Қаблӣ" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Баъдӣ" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Саҳифа 1" })).toBeDisabled();
    expect(screen.getByLabelText("Дар саҳифа")).toBeDisabled();
  });

  it("takes every label from i18n, not from hardcoded strings", () => {
    renderWithLocale(
      <Pagination
        page={2}
        pageSize={10}
        count={34}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
      />,
      { locale: "en" }
    );

    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeInTheDocument();
    expect(screen.getByText("Showing: 11–20 of 34")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByLabelText("Per page")).toBeInTheDocument();
    // Матни тоҷикӣ дигар набояд бошад.
    expect(screen.queryByRole("button", { name: "Қаблӣ" })).toBeNull();
  });
});
