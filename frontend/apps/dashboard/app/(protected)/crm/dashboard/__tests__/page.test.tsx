// Тестҳои саҳифаи `/crm/dashboard` — мизи корӣ.
//
// ФАРҚИ АСОСӢ АЗ САҲИФАИ ТАҲЛИЛ: ин ҷо ДУ гейти иҷозати ҶУДОГОНА кор мекунад.
// Рақамҳо ба `crm_analytics.*` (`analytics_crm.SCOPE_PERMISSIONS`) вобастаанд,
// лентаи рӯйдодҳо — ба `crm_contact.view` Ё `crm_lead.view`
// (`timeline.VIEW_PERMISSIONS`). Агенти фурӯше, ки таҳлил надорад, бояд ба ҳар
// ҳол лентаи худро бинад — маҳз ин ҷудокунӣ санҷида мешавад.
//
// Ҳамчунин санҷида мешавад, ки филтрҳо БЕРУН аз гейтҳо мемонанд ва танҳо ДУ
// параметри мувофиқ (сана) ба лента мераванд: `TimelineQuerySerializer` `project`
// ва `sales_team` надорад ва онҳо 400 медоданд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError, createCrmApi } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  paginated,
  type ClientStub,
} from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import {
  analyticsRoutes,
  createTestCrmHttp,
  makeBuildingStub,
  makeProjectStub,
  makeSummary,
  makeTimelineEvent,
  page,
  respond,
  type RouteHandler,
  type TestCrmHttp,
} from "../../../../features/crm/analytics/__tests__/_support";
import DashboardRoute from "../page";

const ANALYTICS_PERMISSIONS = ["crm_analytics.view_company"];
const TIMELINE_PERMISSIONS = ["crm_contact.view", "crm_lead.view"];
const ALL_PERMISSIONS = [...ANALYTICS_PERMISSIONS, ...TIMELINE_PERMISSIONS];

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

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

function setup(
  routes: Readonly<Record<string, RouteHandler>> = {},
  permissions: readonly string[] = ALL_PERMISSIONS
): TestCrmHttp {
  const transport = createTestCrmHttp(analyticsRoutes(routes));
  const client: ClientStub = {
    crm: createCrmApi(transport.http),
    projects: vi.fn(() => Promise.resolve(paginated([makeProjectStub("p-1", "Tower A")]))),
    buildings: vi.fn(() => Promise.resolve(paginated([makeBuildingStub("b-1", "Block A", "p-1")]))),
  };
  auth.state = makeAuthState({ client, permissions });
  return transport;
}

beforeEach(() => {
  resetNavigation("/crm/dashboard");
  clearCrmDictionariesCache();
});

afterEach(() => {
  auth.state = null;
});

describe("CrmDashboardPage content", () => {
  it("groups the summary numbers into work, pipeline and reservations", async () => {
    setup();
    renderWithLocale(<DashboardRoute />);

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Мизи корӣ");
    expect(await screen.findByText("Кори имрӯза")).toBeInTheDocument();
    expect(screen.getByText("Қубур ва натиҷа")).toBeInTheDocument();
    expect(screen.getByText("Бандҳои объект")).toBeInTheDocument();

    // Рақамҳо маҳз аз сервер меоянд.
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
  });

  it("links to the full analytics page", async () => {
    setup();
    renderWithLocale(<DashboardRoute />);
    const link = await screen.findByRole("link", { name: "Ба таҳлили муфассал" });
    expect(link).toHaveAttribute("href", "/crm/analytics");
  });

  it("shows the effective period and the scope reported by the server", async () => {
    setup();
    renderWithLocale(<DashboardRoute />);
    await screen.findByText("120");

    expect(screen.getByText(/Тамоми ширкат/)).toBeInTheDocument();
    expect(screen.queryByText("company")).not.toBeInTheDocument();
  });

  it("renders the recent events feed from the real timeline endpoint", async () => {
    const transport = setup({
      "/crm/timeline/": respond(
        page([
          makeTimelineEvent({ summary: "Lead сохта шуд" }),
          makeTimelineEvent({
            event_type: "reservation.confirmed",
            subject: { type: "reservation", id: "r-1" },
            summary: "Банд тасдиқ шуд",
          }),
        ])
      ),
    });
    renderWithLocale(<DashboardRoute />);

    expect(await screen.findByText("Рӯйдодҳои охирин")).toBeInTheDocument();
    expect(transport.callCount("/crm/timeline/")).toBe(1);
    await waitFor(() => expect(screen.getByText(/Банд тасдиқ шуд/)).toBeInTheDocument());
  });

  it("explains an empty feed instead of showing a blank block", async () => {
    setup({ "/crm/timeline/": respond(page([])) });
    renderWithLocale(<DashboardRoute />);

    expect(await screen.findByText("Ҳанӯз рӯйдод нест")).toBeInTheDocument();
  });
});

describe("CrmDashboardPage permission split", () => {
  it("keeps the event feed usable for a user without analytics", async () => {
    const transport = setup({}, TIMELINE_PERMISSIONS);
    renderWithLocale(<DashboardRoute />);

    // Рақамҳо баста, вале сабаб гуфта мешавад.
    expect(await screen.findByText(/иҷозати таҳлил лозим аст/)).toBeInTheDocument();
    expect(transport.callCount("/crm/analytics/summary/")).toBe(0);

    // Лента ба ҳар ҳол кор мекунад.
    expect(await screen.findByText("Рӯйдодҳои охирин")).toBeInTheDocument();
    expect(transport.callCount("/crm/timeline/")).toBe(1);
  });

  it("keeps the numbers usable for a user without the timeline permission", async () => {
    const transport = setup({}, ANALYTICS_PERMISSIONS);
    renderWithLocale(<DashboardRoute />);

    expect(await screen.findByText("120")).toBeInTheDocument();
    expect(
      screen.getByText(/иҷозати дидани контакт ё lead лозим аст/)
    ).toBeInTheDocument();
    expect(transport.callCount("/crm/timeline/")).toBe(0);
  });

  it("still shows the filters when both blocks are closed", async () => {
    setup({}, []);
    renderWithLocale(<DashboardRoute />);

    expect(await screen.findByLabelText("Сана аз")).toBeInTheDocument();
    expect(screen.getByLabelText("Лоиҳа")).toBeInTheDocument();
  });
});

describe("CrmDashboardPage filters", () => {
  it("applies a project filter to the numbers and keeps it in the URL", async () => {
    const user = userEvent.setup();
    const transport = setup();
    renderWithLocale(<DashboardRoute />);
    await screen.findByText("120");

    await user.selectOptions(screen.getByLabelText("Лоиҳа"), "p-1");

    await waitFor(() => expect(currentUrl()).toContain("project=p-1"));
    await waitFor(() =>
      expect(transport.lastParams("/crm/analytics/summary/")).toMatchObject({ project: "p-1" })
    );
  });

  it("sends only the date window to the timeline — it has no project filter", async () => {
    const user = userEvent.setup();
    const transport = setup();
    renderWithLocale(<DashboardRoute />);
    await screen.findByText("120");

    await user.selectOptions(screen.getByLabelText("Лоиҳа"), "p-1");
    fireEvent.change(screen.getByLabelText("Сана аз"), { target: { value: "2026-06-01" } });

    await waitFor(() => {
      const params = transport.lastParams("/crm/timeline/");
      expect(params?.date_from).toBe(new Date(2026, 5, 1, 0, 0, 0, 0).toISOString());
      expect(params?.project).toBeUndefined();
      expect(params?.sales_team).toBeUndefined();
    });
  });
});

describe("CrmDashboardPage failures", () => {
  it("shows the request id when the summary fails and lets the user retry", async () => {
    const user = userEvent.setup();
    let call = 0;
    setup({
      "/crm/analytics/summary/": () => {
        call += 1;
        if (call === 1) {
          return Promise.reject(
            new ApiClientError(500, {
              code: "internal_error",
              message: "boom",
              details: null,
              request_id: "req-9",
            })
          );
        }
        // Рақами беназир: фикстураи пешфарз рақамҳои хурдро такрор мекунад.
        return Promise.resolve(makeSummary({ new_leads: 4242 }));
      },
    });
    renderWithLocale(<DashboardRoute />);

    expect(await screen.findByText("req-9")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Аз нав кӯшиш кардан" })[0] as HTMLElement);
    expect(await screen.findByText(/4[\s ]?242/)).toBeInTheDocument();
  });

  it("keeps the numbers when only the timeline fails", async () => {
    setup({
      "/crm/timeline/": () =>
        Promise.reject(
          new ApiClientError(500, {
            code: "internal_error",
            message: "boom",
            details: null,
            request_id: "req-10",
          })
        ),
    });
    renderWithLocale(<DashboardRoute />);

    expect(await screen.findByText("120")).toBeInTheDocument();
    expect(await screen.findByText("req-10")).toBeInTheDocument();
  });
});

// --- пайвастагии мизи корӣ бо бахшҳо -----------------------------------------
//
// Мизи корӣ саҳифаи ОҒОЗ аст: рақам ва рӯйдод бе роҳи давомдиҳӣ нимкора мемонанд.
// Ҳарду навъи истинод гейти ҲАМОН менюро мегузаранд — истиноди ба саҳифаи
// «дастрасӣ нест» баранда аз набудани истинод бадтар аст.

describe("CrmDashboardPage navigation", () => {
  it("ҳар рақам ба бахши мувофиқи худ истинод дорад", async () => {
    setup({}, [...ALL_PERMISSIONS, "crm_lead.view", "crm_opportunity.view", "reservation.view"]);
    renderWithLocale(<DashboardRoute />);

    await screen.findByText("Кори имрӯза");

    const hrefs = screen
      .getAllByRole("link")
      .map((node) => node.getAttribute("href"))
      .filter((href): href is string => href !== null);

    expect(hrefs).toContain("/crm/leads");
    expect(hrefs).toContain("/crm/opportunities");
    expect(hrefs).toContain("/crm/pipeline");
    expect(hrefs).toContain("/crm/reservations");
  });

  it("бахши бе иҷозат истинод намегирад", async () => {
    // Танҳо таҳлил ва лента: рақамҳо намоёнанд (онҳо аз `crm_analytics.*` меоянд),
    // вале ба рӯйхати deal-ҳо ва бандҳо роҳ нест.
    setup({}, ALL_PERMISSIONS);
    renderWithLocale(<DashboardRoute />);

    await screen.findByText("Кори имрӯза");

    const hrefs = screen
      .getAllByRole("link")
      .map((node) => node.getAttribute("href"))
      .filter((href): href is string => href !== null);

    // `crm_lead.view` дар маҷмӯи лента ҳаст — истиноди lead мемонад.
    expect(hrefs).toContain("/crm/leads");
    expect(hrefs).not.toContain("/crm/opportunities");
    expect(hrefs).not.toContain("/crm/pipeline");
    expect(hrefs).not.toContain("/crm/reservations");
  });

  it("сатри лента ба саҳифаи объекти рӯйдод мебарад", async () => {
    setup({
      "/crm/timeline/": respond(
        page([makeTimelineEvent({ subject: { type: "lead", id: "lead-42" } })])
      ),
    });
    renderWithLocale(<DashboardRoute />);

    // Матни истинод сарлавҳаи РӮЙДОД аст ().
    expect(await screen.findByRole("link", { name: "Lead сохта шуд" })).toHaveAttribute(
      "href",
      "/crm/leads/lead-42"
    );
  });

  it("объекти бе саҳифаи худ истинод НАМЕГИРАД", async () => {
    setup({
      "/crm/timeline/": respond(
        page([
          makeTimelineEvent({
            event_type: "note.created",
            subject: { type: "note", id: "note-1" },
          }),
        ])
      ),
    });
    renderWithLocale(<DashboardRoute />);

    // Матни навъи объект мемонад, вале ҳамчун истинод не — `/crm/notes/<id>`
    // вуҷуд надорад ва истиноди мурда 404 медод.
    expect(await screen.findByText("Ёддошт сохта шуд")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ёддошт сохта шуд" })).toBeNull();
  });
});
