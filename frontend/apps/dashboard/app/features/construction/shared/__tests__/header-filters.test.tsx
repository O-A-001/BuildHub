// Тестҳои сарлавҳаи саҳифа ва панели филтрҳо.
//
// ФАРЗИЯҲОИ АСОСӢ:
//   * дар саҳифа ЯК `<h1>` — маҳз аз `ConstructionPageHeader`;
//   * `data-hydrated` дар HTML-и СЕРВЕР `"false"` аст ва танҳо баъди hydration
//     `"true"` мешавад (камбудии воқеии CI-и Phase 2);
//   * шумораи филтрҳои фаъол МАТН аст, на танҳо нишонаи ранга (§28).

import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { translate } from "@buildhub/i18n";
import { LocaleProvider } from "../../../../locale";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ConstructionFilters } from "../components/ConstructionFilters";
import { ConstructionPageHeader } from "../components/ConstructionPageHeader";

const t = (key: string): string => translate("tg", key);

describe("ConstructionPageHeader", () => {
  it("ЯК `<h1>` месозад ва нишонаҳоро дар назди он мегузорад", () => {
    const { container } = renderWithLocale(
      <ConstructionPageHeader title="Вазифаҳо" badges={<span>Фаъол</span>} />
    );
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Вазифаҳо" })).toBeInTheDocument();
    expect(screen.getByText("Фаъол")).toBeInTheDocument();
  });

  it("роҳи ноншикаста `<nav>`-и номдор аст ва унсури охирин `aria-current` мегирад", () => {
    renderWithLocale(
      <ConstructionPageHeader
        title="Вазифа №12"
        breadcrumbs={[
          { label: "Лоиҳа", href: "/construction/projects/p-1" },
          { label: "WBS", href: "/construction/wbs" },
          { label: "Вазифа №12" },
        ]}
      />
    );
    const nav = screen.getByRole("navigation", { name: t("construction.common.breadcrumbs") });
    expect(nav).toBeInTheDocument();
    expect(screen.getByText("Вазифа №12", { selector: "span" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    // Унсури охирин ҳеҷ гоҳ истинод намешавад.
    expect(nav.querySelectorAll("a")).toHaveLength(2);
  });

  it("`titleId` барои `aria-labelledby`-и минтақаҳои поёнӣ дастрас аст", () => {
    renderWithLocale(<ConstructionPageHeader title="Нуқсҳо" titleId="defects-title" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveAttribute("id", "defects-title");
  });

  it("бе `breadcrumbs`/`actions`/`meta` ҳеҷ блоки холӣ намесозад", () => {
    const { container } = renderWithLocale(<ConstructionPageHeader title="Ҳуҷҷатҳо" />);
    expect(container.querySelector("nav")).toBeNull();
    expect(container.querySelectorAll("a")).toHaveLength(0);
  });

  it("истиноди «бозгашт» матни пешфарзи худро мегирад", () => {
    renderWithLocale(<ConstructionPageHeader title="Санҷиш" backHref="/construction/inspections" />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/construction/inspections");
    expect(link.textContent).toContain(t("construction.common.back"));
  });
});

describe("ConstructionFilters", () => {
  // *** КАМБУДИИ ВОҚЕИИ CI-и PHASE 2 ***
  it("HTML-и СЕРВЕР `data-hydrated=\"false\"` дорад", () => {
    const html = renderToString(
      <LocaleProvider>
        <ConstructionFilters>
          <input aria-label="Ном" />
        </ConstructionFilters>
      </LocaleProvider>
    );
    expect(html).toContain('data-hydrated="false"');
    expect(html).not.toContain('data-hydrated="true"');
  });

  it("баъди hydration `data-hydrated=\"true\"` мешавад", () => {
    const { container } = renderWithLocale(
      <ConstructionFilters>
        <input aria-label="Ном" />
      </ConstructionFilters>
    );
    expect(container.querySelector("details")).toHaveAttribute("data-hydrated", "true");
  });

  // *** §28 ***
  it("шумораи филтрҳо ҲАМ матн, ҲАМ `aria-label`-и `<summary>` аст", () => {
    renderWithLocale(
      <ConstructionFilters activeCount={3}>
        <input aria-label="Ном" />
      </ConstructionFilters>
    );
    const expected = `${t("construction.common.activeFilters")}: 3`;
    expect(screen.getByText(expected)).toBeInTheDocument();

    const summary = screen.getByText(t("construction.common.filters"), { selector: "span" })
      .parentElement;
    expect(summary?.tagName).toBe("SUMMARY");
    expect(summary).toHaveAttribute(
      "aria-label",
      `${t("construction.common.filters")}. ${expected}`
    );
  });

  it("бе филтри фаъол нишона умуман нест", () => {
    renderWithLocale(
      <ConstructionFilters>
        <input aria-label="Ном" />
      </ConstructionFilters>
    );
    expect(screen.queryByText(/activeFilters/)).not.toBeInTheDocument();
  });

  it("`data-active-filters` рақами воқеиро нигоҳ медорад", () => {
    const { container } = renderWithLocale(
      <ConstructionFilters activeCount={2}>
        <input aria-label="Ном" />
      </ConstructionFilters>
    );
    expect(container.querySelector("details")).toHaveAttribute("data-active-filters", "2");
  });

  it("тугмаи тозакунӣ бе филтри фаъол БАСТА аст", () => {
    renderWithLocale(
      <ConstructionFilters onClear={vi.fn()} defaultOpen>
        <input aria-label="Ном" />
      </ConstructionFilters>
    );
    expect(screen.getByRole("button", { name: t("construction.common.clearFilters") })).toBeDisabled();
  });

  it("тугмаи тозакунӣ волидро хабар медиҳад", async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    renderWithLocale(
      <ConstructionFilters activeCount={1} onClear={onClear} defaultOpen>
        <input aria-label="Ном" />
      </ConstructionFilters>
    );
    await user.click(screen.getByRole("button", { name: t("construction.common.clearFilters") }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("`toolbar` берун аз `<details>` меистад — ҳамеша намоён", () => {
    const { container } = renderWithLocale(
      <ConstructionFilters toolbar={<input aria-label="Ҷустуҷӯ" />}>
        <input aria-label="Ном" />
      </ConstructionFilters>
    );
    const search = screen.getByLabelText("Ҷустуҷӯ");
    expect(container.querySelector("details")?.contains(search)).toBe(false);
  });

  it("минтақа номи дастрас дорад", () => {
    renderWithLocale(
      <ConstructionFilters>
        <input aria-label="Ном" />
      </ConstructionFilters>
    );
    expect(
      screen.getByRole("region", { name: t("construction.common.filters") })
    ).toBeInTheDocument();
  });
});
