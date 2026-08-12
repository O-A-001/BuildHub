// Тестҳои абзорҳои 10.9: тамоюл, ҷустуҷӯи умумӣ, баррасии ҳафтагӣ ва ҳисобот.
//
// Мавзӯи ин файл панҷ дарвоза аст:
//   1. §136 — график ҳамеша мегӯяд, ки рақам «аз сурат» аст ё «зинда»;
//   2. §124 — ҷадвали тамоюл ҲАМЕША дар DOM аст;
//   3. §90 — ҷустуҷӯ debounce-и ≥300ms дорад ва навъи манъшуда умуман нест;
//   4. §84 — бахши `null` ҳамчун «дастрасӣ нест» меояд ва ТАРТИБ намешиканад;
//   5. §83 — бе `executive.export` саҳифаи ҳисоботҳо умуман кушода намешавад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import { EXECUTIVE_SEARCH_DEBOUNCE_MS } from "../../../features/executive/analytics";
import {
  ANALYTICS_ROUTES,
  makeExecutiveClient,
  makeReportCatalog,
  makeReview,
  makeSearchResponse,
  makeTrend,
  makeTrendMetrics,
  type RouteHandler,
  type TestExecutiveHttp,
} from "../../../features/executive/analytics/__tests__/_support";

import ExecutiveTrendsPage from "../trends/page";
import ExecutiveReviewPage from "../review/page";
import ExecutiveReportsPage from "../reports/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const VIEW = "executive.view";
const EXPORT = "executive.export";

function setup(
  handlers: Record<string, RouteHandler>,
  permissions: readonly string[]
): TestExecutiveHttp {
  const { client, http } = makeExecutiveClient(handlers);
  auth.state = makeAuthState({ client: client as unknown as ClientStub, permissions });
  return http;
}

beforeEach(() => {
  auth.state = null;
  resetNavigation("/executive/trends");
});

// =============================================================================
describe("тамоюлҳо (§82, §136)", () => {
  const HANDLERS: Record<string, RouteHandler> = {
    [ANALYTICS_ROUTES.trendMetrics]: () => makeTrendMetrics(),
    [ANALYTICS_ROUTES.trend]: () => makeTrend(),
  };

  it("рӯйхати ченакҳо аз СЕРВЕР меояд — ченаки манъшуда дар он нест", async () => {
    // Каталоги сервер танҳо ду ченак дорад; ҳама 12 ченаки реестр набояд
    // дар интихобкунанда пайдо шаванд, вагарна роҳбар тугмаи ҳамеша-403
    // мегирифт.
    setup(HANDLERS, [VIEW]);
    renderWithLocale(<ExecutiveTrendsPage />);

    const select = await screen.findByLabelText(tg("executive.trends.metric"));
    const options = within(select).getAllByRole("option");
    expect(options).toHaveLength(2);
    expect(options.map((option) => option.textContent)).toEqual([
      tg("executive.trend.sales.units_sold"),
      tg("executive.trend.risk.open_risks"),
    ]);
    expect(
      screen.queryByText(tg("executive.trend.finance.budget"))
    ).not.toBeInTheDocument();
  });

  it("манбаи рақамро ҳамчун МАТН мегӯяд (§136)", async () => {
    setup(HANDLERS, [VIEW]);
    renderWithLocale(<ExecutiveTrendsPage />);

    const badge = await screen.findByText(
      `${tg("executive.trends.source")}: ${tg("executive.trends.source.snapshot")}`
    );
    expect(badge).toHaveAttribute("data-trend-source", "snapshot");
    expect(screen.getByText(tg("executive.trends.sourceHint.snapshot"))).toBeInTheDocument();
  });

  it("«зинда» матни ДИГАР дорад ва ҳамчун таърих хонда намешавад", async () => {
    setup(
      {
        ...HANDLERS,
        [ANALYTICS_ROUTES.trend]: () =>
          makeTrend({
            source: "live",
            points: [{ date: "2026-08-11", value: "15.00" }],
            table: [
              { date: "2026-08-11", value: "15.00", delta: null, delta_percent: null },
            ],
          }),
      },
      [VIEW]
    );
    renderWithLocale(<ExecutiveTrendsPage />);

    await screen.findByText(
      `${tg("executive.trends.source")}: ${tg("executive.trends.source.live")}`
    );
    expect(screen.getByText(tg("executive.trends.sourceHint.live"))).toBeInTheDocument();
    expect(
      screen.queryByText(tg("executive.trends.sourceHint.snapshot"))
    ).not.toBeInTheDocument();
  });

  it("`as_of` ва тиреза дар сарлавҳа меистанд", async () => {
    const http = setup(HANDLERS, [VIEW]);
    renderWithLocale(<ExecutiveTrendsPage />);

    await screen.findByRole("table");
    expect(http.paramsFor(ANALYTICS_ROUTES.trend).metric).toBe("sales.units_sold");
    expect(http.paramsFor(ANALYTICS_ROUTES.trend).window).toBe("30d");
    expect(screen.getByText(new RegExp(tg("executive.trends.asOf")))).toBeInTheDocument();
  });

  it("ҷадвал ҲАМЕША дар DOM аст — ҳатто вақте ки нуқтаҳо кофӣ нестанд (§124)", async () => {
    setup(
      {
        ...HANDLERS,
        [ANALYTICS_ROUTES.trend]: () =>
          makeTrend({
            points: [{ date: "2026-08-11", value: "15.00" }],
            table: [
              { date: "2026-08-11", value: "15.00", delta: null, delta_percent: null },
            ],
          }),
      },
      [VIEW]
    );
    renderWithLocale(<ExecutiveTrendsPage />);

    const table = await screen.findByRole("table");
    expect(table).toBeInTheDocument();
    // `ExecutiveTable` дар ҳар ячейка нишонаи матнии сутунро такрор
    // мекунад (намуди корти мобилӣ), бинобар ин такрор интизорист.
    expect(within(table).getAllByText(tg("executive.trends.value")).length).toBeGreaterThan(0);
  });

  it("иваз кардани тиреза ба дархост коди НАВРО мефиристад", async () => {
    const http = setup(HANDLERS, [VIEW]);
    renderWithLocale(<ExecutiveTrendsPage />);

    const select = await screen.findByLabelText(tg("executive.trends.window"));
    fireEvent.change(select, { target: { value: "12m" } });

    await waitFor(() => {
      expect(http.paramsFor(ANALYTICS_ROUTES.trend).window).toBe("12m");
    });
  });
});

// =============================================================================
describe("ҷустуҷӯи умумӣ (§87, §90, §135)", () => {
  const HANDLERS: Record<string, RouteHandler> = {
    [ANALYTICS_ROUTES.trendMetrics]: () => makeTrendMetrics(),
    [ANALYTICS_ROUTES.trend]: () => makeTrend(),
    [ANALYTICS_ROUTES.search]: () => makeSearchResponse(),
  };

  it("матни кӯтоҳ УМУМАН дархост намефиристад", async () => {
    const http = setup(HANDLERS, [VIEW]);
    renderWithLocale(<ExecutiveTrendsPage />);

    const input = await screen.findByRole("searchbox");
    vi.useFakeTimers();
    try {
      fireEvent.change(input, { target: { value: "t" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(EXECUTIVE_SEARCH_DEBOUNCE_MS + 50);
      });
    } finally {
      vi.useRealTimers();
    }

    expect(http.last(ANALYTICS_ROUTES.search)).toBeUndefined();
    expect(screen.queryByTestId("executive-search-results")).toBeNull();
  });

  it("дархост ТАНҲО баъд аз таъхир меравад (§90)", async () => {
    const http = setup(HANDLERS, [VIEW]);
    renderWithLocale(<ExecutiveTrendsPage />);

    const input = await screen.findByRole("searchbox");

    vi.useFakeTimers();
    try {
      fireEvent.change(input, { target: { value: "tower" } });

      // Пеш аз таъхир — ҳеҷ дархост.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(EXECUTIVE_SEARCH_DEBOUNCE_MS - 50);
      });
      expect(http.last(ANALYTICS_ROUTES.search)).toBeUndefined();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
    } finally {
      vi.useRealTimers();
    }

    await waitFor(() => {
      expect(http.last(ANALYTICS_ROUTES.search)).toBeDefined();
    });
    expect(http.paramsFor(ANALYTICS_ROUTES.search).q).toBe("tower");
  });

  it("натиҷа аз рӯи навъ гурӯҳбандӣ мешавад ва ҳар банд ПАЙВАНД дорад", async () => {
    setup(HANDLERS, [VIEW]);
    renderWithLocale(<ExecutiveTrendsPage />);

    const input = await screen.findByRole("searchbox");
    vi.useFakeTimers();
    try {
      fireEvent.change(input, { target: { value: "tower" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(EXECUTIVE_SEARCH_DEBOUNCE_MS + 50);
      });
    } finally {
      vi.useRealTimers();
    }

    const results = await screen.findByTestId("executive-search-results");
    expect(within(results).getByText(tg("executive.search.type.project"))).toBeInTheDocument();
    expect(within(results).getByText(tg("executive.search.type.unit"))).toBeInTheDocument();

    const link = within(results).getByRole("link", { name: "Tower A" });
    expect(link).toHaveAttribute("href", "/executive/projects/prj-1");
  });

  it("навъе, ки сервер надодааст, сарлавҳаи холӣ намегирад (§87)", async () => {
    setup(
      {
        ...HANDLERS,
        [ANALYTICS_ROUTES.search]: () =>
          makeSearchResponse({
            types: ["project"],
            count: 1,
            counts: { project: 1 },
            results: [
              {
                type: "project",
                id: "prj-1",
                label: "Tower A",
                sublabel: "P-001",
                url: "/executive/projects/prj-1",
              },
            ],
          }),
      },
      [VIEW]
    );
    renderWithLocale(<ExecutiveTrendsPage />);

    const input = await screen.findByRole("searchbox");
    vi.useFakeTimers();
    try {
      fireEvent.change(input, { target: { value: "tower" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(EXECUTIVE_SEARCH_DEBOUNCE_MS + 50);
      });
    } finally {
      vi.useRealTimers();
    }

    const results = await screen.findByTestId("executive-search-results");
    expect(within(results).getByText(tg("executive.search.type.project"))).toBeInTheDocument();
    // Навъи манъшуда ҳатто ҳамчун сарлавҳаи холӣ намеояд — сифр «ёфт нашуд»
    // хонда мешавад ва ин дурӯғ аст.
    expect(within(results).queryByText(tg("executive.search.type.worker"))).toBeNull();
    expect(within(results).queryByText(tg("executive.search.type.customer"))).toBeNull();
  });
});

// =============================================================================
describe("баррасии ҳафтагӣ (§84)", () => {
  const HANDLERS: Record<string, RouteHandler> = {
    [ANALYTICS_ROUTES.review]: () => makeReview(),
  };

  beforeEach(() => resetNavigation("/executive/review"));

  it("нӯҳ бахшро бо тартиби `sections_order` месозад", async () => {
    setup(HANDLERS, [VIEW]);
    const { container } = renderWithLocale(<ExecutiveReviewPage />);

    await screen.findByText(tg("executive.review.section.overview"));

    const order = Array.from(container.querySelectorAll("[data-review-section]"))
      .map((node) => node.getAttribute("data-review-section"))
      .filter((code) => code !== "summary");

    expect(order).toEqual([
      "overview",
      "portfolio_health",
      "financial",
      "sales",
      "delivery",
      "quality",
      "supply_chain",
      "people",
      "risks_and_actions",
    ]);
  });

  it("бахши `null` ҳамчун «дастрасӣ нест» меояд ва ҷои худро нигоҳ медорад", async () => {
    setup(HANDLERS, [VIEW]);
    const { container } = renderWithLocale(<ExecutiveReviewPage />);

    await screen.findByText(tg("executive.review.section.financial"));

    const financial = container.querySelector('[data-review-section="financial"]');
    expect(financial).not.toBeNull();
    expect(within(financial as HTMLElement).getByText(tg("executive.review.noAccess"))).toBeInTheDocument();

    // «Дастрасӣ нест» ҳеҷ гоҳ бо «маълумот нест» омехта намешавад.
    expect(
      within(financial as HTMLElement).queryByText(tg("executive.common.empty"))
    ).toBeNull();

    // Бахши ДАСТРАС ҳамон нишонаро надорад.
    const sales = container.querySelector('[data-review-section="sales"]');
    expect(within(sales as HTMLElement).queryByText(tg("executive.review.noAccess"))).toBeNull();
  });

  it("ҷамъбасти қоидавӣ рақами ВОРИДӢ ва ҳадро нишон медиҳад", async () => {
    setup(HANDLERS, [VIEW]);
    const { container } = renderWithLocale(<ExecutiveReviewPage />);

    await screen.findByText(tg("executive.review.summary"));
    const item = container.querySelector('[data-summary-code="portfolio.critical_projects"]');
    expect(item).not.toBeNull();
    expect(item).toHaveTextContent(tg("executive.review.portfolio.critical_projects"));
    expect(item).toHaveTextContent(tg("executive.review.summaryThreshold"));
  });

  it("тугмаи ЧОП ҳаст ва ҳеҷ дархост намефиристад", async () => {
    const http = setup(HANDLERS, [VIEW]);
    renderWithLocale(<ExecutiveReviewPage />);

    const button = await screen.findByRole("button", { name: tg("executive.review.print") });
    const before = http.requests.length;

    const print = vi.fn();
    Object.defineProperty(window, "print", { value: print, writable: true });
    fireEvent.click(button);

    expect(print).toHaveBeenCalledTimes(1);
    expect(http.requests.length).toBe(before);
  });
});

// =============================================================================
describe("ҳисоботҳо (§83, §134)", () => {
  const HANDLERS: Record<string, RouteHandler> = {
    [ANALYTICS_ROUTES.reports]: () => makeReportCatalog(),
  };

  beforeEach(() => resetNavigation("/executive/reports"));

  it("бе `executive.export` саҳифа УМУМАН кушода намешавад", () => {
    // Худи КАТАЛОГ низ ҳамон иҷозатро талаб мекунад, бинобар ин дархост
    // ҳатто фиристода намешавад — вагарна корбар саҳифаи холии номафҳумро
    // медид.
    const http = setup(HANDLERS, [VIEW]);
    renderWithLocale(<ExecutiveReportsPage />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      tg("executive.errors.permission_denied")
    );
    expect(screen.getByText(EXPORT)).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });

  it("ҳар ҳисобот истиноди боркашӣ бо slug ва формат дорад", async () => {
    setup(HANDLERS, [VIEW, EXPORT]);
    renderWithLocale(<ExecutiveReportsPage />);

    const links = await screen.findAllByRole("link", {
      name: `${tg("executive.reports.download")} · ${tg("executive.reports.format.csv")}`,
    });
    const link = links[0] as HTMLAnchorElement;
    expect(link).toHaveAttribute("data-slug", "executive-summary");
    expect(link.getAttribute("href")).toContain("/executive/reports/executive-summary/");
    expect(link.getAttribute("href")).toContain("format=csv");
  });

  it("иваз кардани формат ба ҳамаи истинодҳо мегузарад", async () => {
    setup(HANDLERS, [VIEW, EXPORT]);
    renderWithLocale(<ExecutiveReportsPage />);

    await screen.findByText(tg("executive.reports.slug.executive-summary"));
    fireEvent.change(screen.getByLabelText(tg("executive.reports.format")), {
      target: { value: "xlsx" },
    });

    const links = await screen.findAllByRole("link", {
      name: `${tg("executive.reports.download")} · ${tg("executive.reports.format.xlsx")}`,
    });
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link.getAttribute("href")).toContain("format=xlsx");
    }
  });

  it("сутунҳо бо номи ТАРҶУМАШУДА меоянд, коди ношинос ҳамчун код мемонад", async () => {
    setup(HANDLERS, [VIEW, EXPORT]);
    renderWithLocale(<ExecutiveReportsPage />);

    await screen.findByText(tg("executive.reports.slug.finance"));
    // `current_budget` дар `executive.field.*` ҳаст.
    expect(
      screen.getByText(new RegExp(tg("executive.field.current_budget")))
    ).toBeInTheDocument();
    // `kpi_code` тарҷума надорад ва ҳамчун коди мошинӣ мемонад — он айнан
    // сарлавҳаи файли CSV аст.
    expect(screen.getByText(/kpi_code/)).toBeInTheDocument();
  });

  it("матни «PDF нест» дар саҳифа ҳаст", async () => {
    setup(HANDLERS, [VIEW, EXPORT]);
    renderWithLocale(<ExecutiveReportsPage />);
    expect(await screen.findByText(tg("executive.reports.noPdf"))).toBeInTheDocument();
  });
});
