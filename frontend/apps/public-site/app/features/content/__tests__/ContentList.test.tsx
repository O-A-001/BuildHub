// Рӯйхати мазмун: филтрҳо, саҳифабандӣ ва URL-и детерминистӣ.

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ContentList, sectionHref } from "../ContentList";
import { makeCard, makeList } from "./_fixtures";

const t = (key: string) => key;

function renderList(overrides = {}, props = {}) {
  return render(
    <ContentList
      data={makeList(overrides)}
      locale="tg"
      prefix=""
      basePath="/tg/news"
      activeCategory={null}
      activeSort="newest"
      t={t}
      {...props}
    />,
  );
}

describe("sectionHref", () => {
  it("omits every default value from the URL", () => {
    expect(sectionHref("/tg/news", { sort: "newest", page: 1 })).toBe("/tg/news");
  });

  it("keeps non-default values", () => {
    expect(sectionHref("/tg/news", { category: "shahr", sort: "oldest", page: 3 })).toBe(
      "/tg/news?category=shahr&sort=oldest&page=3",
    );
  });

  it("drops a null category", () => {
    expect(sectionHref("/tg/news", { category: null, sort: "featured" })).toBe(
      "/tg/news?sort=featured",
    );
  });
});

describe("ContentList", () => {
  it("renders one card per result", () => {
    renderList({
      count: 2,
      results: [makeCard(), makeCard({ public_id: "cnt-2", slug: "dovom", title: "Идома" })],
    });
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("shows the localised empty state instead of a bare empty list", () => {
    renderList({ count: 0, results: [] });
    expect(screen.getByText("public.content.list.empty.title")).toBeInTheDocument();
    expect(screen.getByText("public.content.list.empty.text")).toBeInTheDocument();
  });

  it("hides the category filter when the tenant has no categories", () => {
    renderList();
    expect(screen.queryByRole("navigation", { name: "public.content.filters.category" })).toBeNull();
  });

  it("marks the active category with aria-current", () => {
    renderList(
      { categories: [{ slug: "shahr", label: "Шаҳр" }] },
      { activeCategory: "shahr" },
    );
    expect(screen.getByRole("link", { name: "Шаҳр" })).toHaveAttribute("aria-current", "true");
  });

  it("offers exactly the four allowed sorts", () => {
    renderList();
    const sorts = screen.getByRole("navigation", { name: "public.content.filters.sort" });
    expect(sorts.querySelectorAll("a")).toHaveLength(4);
  });

  it("hides pagination for a single page", () => {
    renderList();
    expect(
      screen.queryByRole("navigation", { name: "public.content.pagination.label" }),
    ).toBeNull();
  });

  it("renders prev and next links with the right rel attributes", () => {
    renderList({ page: 2, total_pages: 3, count: 30 });
    const previous = screen.getByRole("link", { name: "public.content.pagination.previous" });
    const next = screen.getByRole("link", { name: "public.content.pagination.next" });
    expect(previous).toHaveAttribute("rel", "prev");
    expect(previous).toHaveAttribute("href", "/tg/news");
    expect(next).toHaveAttribute("rel", "next");
    expect(next).toHaveAttribute("href", "/tg/news?page=3");
  });

  it("omits the previous link on the first page", () => {
    renderList({ page: 1, total_pages: 3, count: 30 });
    expect(
      screen.queryByRole("link", { name: "public.content.pagination.previous" }),
    ).toBeNull();
  });

  it("keeps the active filter while paging", () => {
    renderList(
      { page: 1, total_pages: 2, count: 20, categories: [{ slug: "shahr", label: "Шаҳр" }] },
      { activeCategory: "shahr", activeSort: "oldest" },
    );
    expect(screen.getByRole("link", { name: "public.content.pagination.next" })).toHaveAttribute(
      "href",
      "/tg/news?category=shahr&sort=oldest&page=2",
    );
  });

  it("announces the result count in a live region", () => {
    renderList({ count: 7 });
    expect(screen.getByRole("status")).toHaveTextContent("7");
  });

  it("labels the whole section for assistive technology", () => {
    renderList();
    expect(
      screen.getByRole("region", { name: "public.content.list.region" }),
    ).toBeInTheDocument();
  });
});
