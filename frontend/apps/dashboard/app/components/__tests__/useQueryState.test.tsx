// Тестҳои `app/components/useQueryState.ts`.
//
// Дубли `next/navigation` (ниг. `_harness/nextNavigation.ts`) суроғаро воқеан
// иваз мекунад, бинобар ин ин ҷо на танҳо «router даъват шуд», балки САТРИ
// ҲАҚИҚИИ дархост ва қиматҳои баъд аз render тафтиш карда мешаванд.

import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { pageFromQuery, useQueryState } from "../useQueryState";
import { currentUrl, resetNavigation, routerCalls, setTestLocation } from "./_harness/nextNavigation";

const DEFAULTS = { q: "", status: "", page: "1" } as const;

function renderQueryState() {
  return renderHook(() => useQueryState(DEFAULTS));
}

describe("useQueryState", () => {
  beforeEach(() => {
    resetNavigation("/projects");
  });

  it("returns the defaults when the query string is empty", () => {
    const { result } = renderQueryState();

    expect(result.current.values).toEqual({ q: "", status: "", page: "1" });
  });

  it("reads the values that are present in the query string", () => {
    setTestLocation("/projects?q=tower&page=3&unknown=ignored");

    const { result } = renderQueryState();

    expect(result.current.values).toEqual({ q: "tower", status: "", page: "3" });
  });

  it("encodes a new value into the query string and re-renders with it", () => {
    const { result } = renderQueryState();

    act(() => {
      result.current.setValue("q", "tower");
    });

    expect(currentUrl()).toBe("/projects?q=tower");
    expect(result.current.values.q).toBe("tower");
  });

  it("uses router.replace without scrolling, so the back button still works", () => {
    const { result } = renderQueryState();

    act(() => {
      result.current.setValue("q", "tower");
    });

    expect(routerCalls()).toEqual([{ method: "replace", url: "/projects?q=tower", scroll: false }]);
  });

  it("percent-encodes characters that are unsafe in a query string", () => {
    const { result } = renderQueryState();

    act(() => {
      result.current.setValue("q", "a b&c=d");
    });

    expect(currentUrl()).toBe("/projects?q=a+b%26c%3Dd");
    expect(result.current.values.q).toBe("a b&c=d");
  });

  it("keeps the URL clean: a value equal to the default is removed", () => {
    setTestLocation("/projects?q=tower&page=3");
    const { result } = renderQueryState();

    act(() => {
      result.current.setValue("page", "1");
    });

    expect(currentUrl()).toBe("/projects?q=tower");
    expect(result.current.values.page).toBe("1");
  });

  it("removes a key when the value becomes empty", () => {
    setTestLocation("/projects?q=tower&status=active");
    const { result } = renderQueryState();

    act(() => {
      result.current.setValue("q", "");
    });

    expect(currentUrl()).toBe("/projects?status=active");
  });

  it("applies several keys in a single navigation", () => {
    const { result } = renderQueryState();

    act(() => {
      result.current.setValues({ q: "tower", status: "active", page: "2" });
    });

    expect(currentUrl()).toBe("/projects?q=tower&status=active&page=2");
    expect(routerCalls()).toHaveLength(1);
  });

  it("ignores keys whose value is undefined", () => {
    setTestLocation("/projects?q=tower");
    const { result } = renderQueryState();

    act(() => {
      result.current.setValues({ q: undefined, status: "active" });
    });

    expect(currentUrl()).toBe("/projects?q=tower&status=active");
  });

  it("preserves query parameters it does not own", () => {
    setTestLocation("/projects?tab=map");
    const { result } = renderQueryState();

    act(() => {
      result.current.setValue("status", "active");
    });

    expect(currentUrl()).toBe("/projects?tab=map&status=active");
  });

  it("reset() drops the whole query string", () => {
    setTestLocation("/projects?q=tower&status=active&page=4");
    const { result } = renderQueryState();

    act(() => {
      result.current.reset();
    });

    expect(currentUrl()).toBe("/projects");
    expect(result.current.values).toEqual({ q: "", status: "", page: "1" });
  });
});

describe("pageFromQuery", () => {
  it("parses a positive page number", () => {
    expect(pageFromQuery("3")).toBe(3);
  });

  it("falls back to 1 for empty, zero, negative and non-numeric input", () => {
    expect(pageFromQuery("")).toBe(1);
    expect(pageFromQuery("0")).toBe(1);
    expect(pageFromQuery("-2")).toBe(1);
    expect(pageFromQuery("abc")).toBe(1);
  });

  it("uses the given fallback (page size defaults to 25)", () => {
    expect(pageFromQuery("", 25)).toBe(25);
    expect(pageFromQuery("50", 25)).toBe(50);
  });
});
