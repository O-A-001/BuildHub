// Тестҳои саҳифаи `/crm/analytics`.
//
// ЧОР САМТИ АСОСӢ
// ---------------
// 1. **ДАСТРАСӢ** — бе иҷозати таҳлил саҳифа ҳолати фаҳмо медиҳад ва ЯГОН
//    дархости таҳлил намефиристад;
// 2. **ФИЛТРҲО** — ҳар филтр ба URL меафтад ва бо номи ДУРУСТи backend ба API
//    мерасад; доираи баръакси сана 400 намегирад;
// 3. **ДУРУСТИИ РАҚАМ** — маблағи калон дақиқиро гум намекунад, ҳиссаи 0..1 ба
//    фоиз табдил меёбад, тақсим ба сифр ҳеҷ гоҳ `NaN` намедиҳад, ва қимати
//    `null` «маълумот нест» мешавад, на «0»;
// 4. **ДАСТРАСИИ ДИАГРАММА** — ҳар диаграмма ҷадвали ҲАҚИҚИИ алтернативӣ бо
//    `<caption>` дорад, ва худи график аз дарахти дастрасӣ хориҷ аст.
//
// Дарзи иваз танҳо ШАБАКА аст (`CrmHttp`): худи `createCrmApi` ва ҳамаи
// компонентҳо коди ВОҚЕӢ мебошанд, бинобар ин роҳҳо (`/crm/analytics/summary/`)
// ва номи параметрҳо низ санҷида мешаванд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError, createCrmApi } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type { CrmAnalyticsSummary } from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  deferred,
  makeAuthState,
  paginated,
  type ClientStub,
} from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import {
  analyticsRoutes,
  createTestCrmHttp,
  makeAgentRow,
  makeAgents,
  makeBuildingStub,
  makeFunnel,
  makeFunnelStep,
  makeProjectStub,
  makeSources,
  makeSourceRow,
  makeSummary,
  makeUnknownSource,
  respond,
  type RouteHandler,
  type TestCrmHttp,
} from "../../../../features/crm/analytics/__tests__/_support";
import AnalyticsRoute from "../page";

const ANALYTICS_PERMISSIONS = [
  "crm_analytics.view_company",
  "crm_analytics.view_team",
  "crm_analytics.view",
];

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

/** Дубли `@buildhub/permissions` — `PermissionGate` ҳамон `hasPermission`-ро мебинад. */
vi.mock("@buildhub/permissions", () => ({
  PermissionGate: ({
    code,
    children,
    fallback,
  }: {
    code: string;
    children: React.ReactNode;
    fallback?: React.ReactNode;
  }) => {
    const state = auth.state;
    if (state === null) throw new Error("auth stub is not configured");
    return state.hasPermission(code) ? <>{children}</> : <>{fallback ?? null}</>;
  },
}));

interface Harness {
  transport: TestCrmHttp;
  projects: ReturnType<typeof vi.fn>;
  buildings: ReturnType<typeof vi.fn>;
}

function setup(
  routes: Readonly<Record<string, RouteHandler>> = {},
  permissions: readonly string[] = ANALYTICS_PERMISSIONS
): Harness {
  const transport = createTestCrmHttp(analyticsRoutes(routes));
  const projects = vi.fn(() =>
    Promise.resolve(paginated([makeProjectStub("p-1", "Tower A"), makeProjectStub("p-2", "Tower B")]))
  );
  const buildings = vi.fn(() =>
    Promise.resolve(paginated([makeBuildingStub("b-1", "Block A", "p-1")]))
  );

  const client: ClientStub = {
    crm: createCrmApi(transport.http),
    projects,
    buildings,
  };
  auth.state = makeAuthState({ client, permissions });
  return { transport, projects, buildings };
}

beforeEach(() => {
  resetNavigation("/crm/analytics");
  clearCrmDictionariesCache();
});

afterEach(() => {
  auth.state = null;
});

// --- дастрасӣ ----------------------------------------------------------------

describe("CrmAnalyticsPage permissions", () => {
  it("explains the missing permission and asks the server for nothing", async () => {
    const harness = setup({}, []);
    renderWithLocale(<AnalyticsRoute />);

    expect(await screen.findByText(/дастрасӣ/i)).toBeInTheDocument();
    // Гейт БЕРУН аз ҳар дархост аст: ҳеҷ ҳисобот сар нашуд.
    expect(harness.transport.callCount("/crm/analytics/summary/")).toBe(0);
    expect(harness.transport.callCount("/crm/analytics/agents/")).toBe(0);
    // Кодҳои лозимӣ ба маъмур нишон дода мешаванд.
    expect(screen.getByText(/crm_analytics\.view_company/)).toBeInTheDocument();
  });

  it("opens with any single one of the three analytics permissions", async () => {
    setup({}, ["crm_analytics.view"]);
    renderWithLocale(<AnalyticsRoute />);
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Таҳлили фурӯш");
    expect(await screen.findByText("Lead-ҳои нав")).toBeInTheDocument();
  });
});

// --- ҳолатҳои асосӣ ----------------------------------------------------------

describe("CrmAnalyticsPage summary", () => {
  it("renders the server numbers together with scope, period and time-zone notice", async () => {
    setup();
    renderWithLocale(<AnalyticsRoute />);

    expect(await screen.findByText("120")).toBeInTheDocument();
    // Доираро сервер мегӯяд — саҳифа онро аз i18n тарҷума мекунад, на коди хом.
    expect(screen.getByText(/Тамоми ширкат/)).toBeInTheDocument();
    expect(screen.queryByText("company")).not.toBeInTheDocument();
    // Огоҳии минтақаи вақт: он ҳам дар блоки давра ва ҳам дар таърифи
    // метрикаҳои «имрӯз» такрор мешавад — ҳар ду ҷо қасдан аст.
    expect(screen.getAllByText(/минтақаи вақти/i).length).toBeGreaterThan(0);
  });

  it("keeps a large decimal exact and converts the 0..1 share into a percent", async () => {
    setup();
    renderWithLocale(<AnalyticsRoute />);

    // "1234567.89" — ҳамаи рақамҳо дар ҷои худ, бе гум шудани дақиқӣ.
    expect(await screen.findByText(/1[\s ]?234[\s ]?567,89/)).toBeInTheDocument();
    // "0.1250" -> 12,50 %, на 0,13 % ва на 0,12 %.
    expect(screen.getByText(/12,50\s*%/)).toBeInTheDocument();
    expect(screen.queryByText(/0,13\s*%/)).not.toBeInTheDocument();
  });

  it("marks period metrics and snapshot metrics differently", async () => {
    setup();
    const { container } = renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    expect(container.querySelectorAll('[data-metric-kind="snapshot"]').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[data-metric-kind="period"]').length).toBeGreaterThan(0);
  });

  it("shows a retryable error and recovers on retry", async () => {
    const user = userEvent.setup();
    let call = 0;
    const summary: RouteHandler = () => {
      call += 1;
      if (call === 1) {
        return Promise.reject(
          new ApiClientError(500, {
            code: "internal_error",
            message: "boom",
            details: null,
            request_id: "req-77",
          })
        );
      }
      return Promise.resolve(makeSummary({ new_leads: 42 }));
    };
    setup({ "/crm/analytics/summary/": summary });
    renderWithLocale(<AnalyticsRoute />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    // `request_id` ҳатман нишон дода мешавад — бе он дастгирӣ логро намеёбад.
    expect(screen.getByText("req-77")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Аз нав кӯшиш кардан" }));
    expect(await screen.findByText("42")).toBeInTheDocument();
  });

  it("shows the forbidden variant when one report is denied but the page is not", async () => {
    setup({
      "/crm/analytics/summary/": () =>
        Promise.reject(
          new ApiClientError(403, {
            code: "permission_denied",
            message: "нест",
            details: null,
            request_id: "req-3",
          })
        ),
    });
    renderWithLocale(<AnalyticsRoute />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-variant", "forbidden");
  });
});

// --- филтрҳо -----------------------------------------------------------------

describe("CrmAnalyticsPage filters", () => {
  it("puts a chosen project in the URL and sends it under the backend name", async () => {
    const user = userEvent.setup();
    const harness = setup();
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    await user.selectOptions(screen.getByLabelText("Лоиҳа"), "p-1");

    await waitFor(() => expect(currentUrl()).toContain("project=p-1"));
    await waitFor(() =>
      expect(harness.transport.lastParams("/crm/analytics/summary/")).toMatchObject({
        project: "p-1",
      })
    );
  });

  it("clears the building when the project changes — a foreign building would 404", async () => {
    const user = userEvent.setup();
    const harness = setup();
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    await user.selectOptions(screen.getByLabelText("Лоиҳа"), "p-1");
    await waitFor(() => expect(currentUrl()).toContain("project=p-1"));
    await user.selectOptions(await screen.findByLabelText("Бино"), "b-1");
    await waitFor(() => expect(currentUrl()).toContain("building=b-1"));

    await user.selectOptions(screen.getByLabelText("Лоиҳа"), "p-2");

    await waitFor(() => expect(currentUrl()).toContain("project=p-2"));
    expect(currentUrl()).not.toContain("building=");
    await waitFor(() => {
      const params = harness.transport.lastParams("/crm/analytics/summary/");
      expect(params?.building).toBeUndefined();
    });
  });

  it("never sends a backwards date range and says so out loud", async () => {
    const harness = setup();
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    fireEvent.change(screen.getByLabelText("Сана аз"), { target: { value: "2026-06-30" } });
    fireEvent.change(screen.getByLabelText("Сана то"), { target: { value: "2026-06-01" } });

    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((node) => /дертар буда наметавонад/.test(node.textContent ?? ""))).toBe(
      true
    );
    await waitFor(() => {
      const params = harness.transport.lastParams("/crm/analytics/summary/");
      expect(params?.date_from).toBeUndefined();
      expect(params?.date_to).toBeUndefined();
    });
  });

  it("sends an inclusive window for a valid day range", async () => {
    const harness = setup();
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    fireEvent.change(screen.getByLabelText("Сана аз"), { target: { value: "2026-06-01" } });
    fireEvent.change(screen.getByLabelText("Сана то"), { target: { value: "2026-06-30" } });

    await waitFor(() => {
      const params = harness.transport.lastParams("/crm/analytics/summary/");
      expect(params?.date_from).toBe(new Date(2026, 5, 1, 0, 0, 0, 0).toISOString());
      expect(params?.date_to).toBe(new Date(2026, 5, 30, 23, 59, 59, 999).toISOString());
    });
  });

  it("restores every filter from the URL on a cold load", async () => {
    resetNavigation("/crm/analytics?project=p-1&sales_team=t-9");
    const harness = setup();
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    expect(harness.transport.lastParams("/crm/analytics/summary/")).toMatchObject({
      project: "p-1",
      sales_team: "t-9",
    });
  });

  it("clears all filters at once", async () => {
    const user = userEvent.setup();
    resetNavigation("/crm/analytics?project=p-1");
    setup();
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    await user.click(screen.getByRole("button", { name: "Филтрҳоро тоза кардан" }));
    await waitFor(() => expect(currentUrl()).not.toContain("project="));
  });
});

// --- бахшҳо ------------------------------------------------------------------

describe("CrmAnalyticsPage tabs", () => {
  it("loads only the active report and remembers the choice in the URL", async () => {
    const user = userEvent.setup();
    const harness = setup();
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    expect(harness.transport.callCount("/crm/analytics/funnel/")).toBe(0);

    await user.click(screen.getByRole("tab", { name: "Воронка" }));

    await waitFor(() => expect(harness.transport.callCount("/crm/analytics/funnel/")).toBe(1));
    expect(currentUrl()).toContain("tab=funnel");
    expect(harness.transport.callCount("/crm/analytics/summary/")).toBe(1);
  });

  it("moves between tabs with the arrow keys", async () => {
    const user = userEvent.setup();
    setup();
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    const first = screen.getByRole("tab", { name: "Ҷамъбаст" });
    first.focus();
    await user.keyboard("{ArrowRight}");

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Воронка" })).toHaveAttribute("aria-selected", "true")
    );
    expect(first).toHaveAttribute("aria-selected", "false");
  });

  it("falls back to the first tab when the URL carries an unknown section", async () => {
    resetNavigation("/crm/analytics?tab=totally-unknown");
    setup();
    renderWithLocale(<AnalyticsRoute />);

    expect(await screen.findByText("120")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Ҷамъбаст" })).toHaveAttribute("aria-selected", "true");
  });
});

// --- дастрасии диаграмма -----------------------------------------------------

describe("CrmAnalyticsPage chart accessibility", () => {
  it("gives every chart a real table with a caption and hides the graphic itself", async () => {
    const user = userEvent.setup();
    setup({
      "/crm/analytics/funnel/": respond(
        makeFunnel([
          makeFunnelStep("lead_created", { count: 10, conversion_from_start: "1.0000" }),
          makeFunnelStep("contacted", {
            count: 4,
            conversion_from_previous: "0.4000",
            conversion_from_start: "0.4000",
            drop_off: 6,
            avg_transition_days: "2.50",
          }),
        ])
      ),
    });
    const { container } = renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    await user.click(screen.getByRole("tab", { name: "Воронка" }));

    const table = await screen.findByRole("table");
    expect(within(table).getByText(/Қадамҳои воронка/)).toBeInTheDocument();
    expect(within(table).getByRole("rowheader", { name: /Lead сохта шуд/ })).toBeInTheDocument();
    expect(within(table).getByRole("rowheader", { name: /Тамос гирифта шуд/ })).toBeInTheDocument();
    // 0.4000 -> 40,00 % ҳам дар «аз қадами пешина» ва ҳам дар «аз қадами якум».
    expect(within(table).getAllByText(/40,00\s*%/).length).toBe(2);

    // Графики SVG маълумоти дубора нест — он аз дарахти дастрасӣ хориҷ аст.
    for (const svg of container.querySelectorAll("svg")) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("describes an unknown funnel step instead of printing the raw code", async () => {
    const user = userEvent.setup();
    setup({
      "/crm/analytics/funnel/": respond(
        makeFunnel([makeFunnelStep("brand_new_backend_step", { count: 3 })])
      ),
    });
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");
    await user.click(screen.getByRole("tab", { name: "Воронка" }));

    expect(await screen.findByRole("rowheader", { name: "Қадами номаълум" })).toBeInTheDocument();
    expect(screen.queryByText("brand_new_backend_step")).not.toBeInTheDocument();
  });

  it("explains an empty funnel instead of drawing an empty chart", async () => {
    const user = userEvent.setup();
    setup({
      "/crm/analytics/funnel/": respond(
        makeFunnel([makeFunnelStep("lead_created"), makeFunnelStep("contacted")])
      ),
    });
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");
    await user.click(screen.getByRole("tab", { name: "Воронка" }));

    expect(await screen.findByText("Воронка холӣ аст")).toBeInTheDocument();
    expect(screen.getByText(/таърихи ҳолат/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

// --- тақсимот, сифр ва қимати номаълум ---------------------------------------

describe("CrmAnalyticsPage distributions", () => {
  it("labels statuses from the dictionary and never divides by zero", async () => {
    const user = userEvent.setup();
    setup();
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");

    await user.click(screen.getByRole("tab", { name: "Фаъолиятҳо" }));

    const table = await screen.findByRole("table");
    // Ҳолат аз реестри `/crm/meta/enums/` ном мегирад, на аз коди хом.
    expect(within(table).getByRole("rowheader", { name: "Completed" })).toBeInTheDocument();
    expect(within(table).queryByText("in_progress")).not.toBeInTheDocument();
    // 4 аз 10 -> 40,00 %; 0 аз 10 -> 0,00 %. Ҳеҷ `NaN`.
    expect(within(table).getByText(/60,00\s*%/)).toBeInTheDocument();
    expect(within(table).getAllByText(/0,00\s*%/).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  });

  it("shows «no data» for a null average instead of a misleading zero", async () => {
    const user = userEvent.setup();
    setup({
      "/crm/analytics/agents/": respond(
        makeAgents([makeAgentRow("u-1", "Karim S.", { avg_first_response_hours: null })])
      ),
    });
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");
    await user.click(screen.getByRole("tab", { name: "Агентҳо" }));

    const table = await screen.findByRole("table");
    expect(within(table).getByText("маълумот нест")).toBeInTheDocument();
  });

  it("renames the backend «unknown» source row through i18n", async () => {
    const user = userEvent.setup();
    setup({
      "/crm/analytics/sources/": respond(
        makeSources([
          makeSourceRow("instagram", { lead_count: 12, name: "Instagram" }),
          makeUnknownSource({ lead_count: 5 }),
        ])
      ),
    });
    renderWithLocale(<AnalyticsRoute />);
    await screen.findByText("120");
    await user.click(screen.getByRole("tab", { name: "Манбаъҳо" }));

    const table = await screen.findByRole("table");
    expect(within(table).getByRole("rowheader", { name: /Бе манбаъ/ })).toBeInTheDocument();
    // Матни тоҷикии сервер ба корбари ҳар забон намерасад.
    expect(within(table).queryByText("Номаълум")).not.toBeInTheDocument();
    // Номи ШИРКАТ бетағйир мемонад — онро тарҷума кардан мумкин нест.
    expect(within(table).getByRole("rowheader", { name: /Instagram/ })).toBeInTheDocument();
  });
});

// --- муҳофизат аз ҷавоби кӯҳна -----------------------------------------------

describe("CrmAnalyticsPage stale responses", () => {
  it("never lets a slower earlier request overwrite the newer numbers", async () => {
    const user = userEvent.setup();
    const first = deferred<CrmAnalyticsSummary>();
    const second = deferred<CrmAnalyticsSummary>();
    let call = 0;
    setup({
      "/crm/analytics/summary/": () => {
        call += 1;
        return call === 1 ? first.promise : second.promise;
      },
    });
    renderWithLocale(<AnalyticsRoute />);

    // Дархости дуюм: филтри лоиҳа иваз мешавад.
    await screen.findByLabelText("Лоиҳа");
    await user.selectOptions(screen.getByLabelText("Лоиҳа"), "p-1");
    await waitFor(() => expect(call).toBe(2));

    // Ҷавоби НАВ аввал меояд.
    second.resolve(makeSummary({ new_leads: 999 }));
    expect(await screen.findByText("999")).toBeInTheDocument();

    // Ҷавоби КӮҲНА дертар меояд ва бояд партофта шавад.
    first.resolve(makeSummary({ new_leads: 111 }));
    await waitFor(() => expect(screen.getByText("999")).toBeInTheDocument());
    expect(screen.queryByText("111")).not.toBeInTheDocument();
  });
});
