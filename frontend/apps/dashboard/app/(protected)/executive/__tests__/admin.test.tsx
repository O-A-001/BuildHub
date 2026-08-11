// Тестҳои саҳифаҳои ИДОРАВӢ: портфел, ҳадафҳо ва танзимот (Phase 10.2/W0).
//
// Мавзӯи ягонаи ин файл — ФАРҚИ хониш ва навиштан. Дар ин домен ҳар як аз
// онҳо коди ҶУДО дорад (`view_portfolio`/`manage_portfolio`,
// `view`/`manage_targets`), ва гейти UI бояд маҳз ҳамон марзро такрор кунад:
// корбари бе коди навиштан рӯйхатро мебинад, вале тугмаро НЕ.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  ROUTES,
  type RouteHandler,
  type TestExecutiveHttp,
  makeExecutiveClient,
  makeKpiDefinition,
  makeKpiValueList,
  makePortfolio,
  makePreference,
  makeProjectList,
  makeProjectRow,
  makeSavedView,
  makeTarget,
  paginated,
} from "../../../features/executive/overview/__tests__/_support";
import ExecutivePortfolioPage from "../portfolio/page";
import ExecutivePortfolioDetailPage from "../portfolio/[portfolioId]/page";
import ExecutiveTargetsPage from "../targets/page";
import ExecutiveSettingsPage from "../settings/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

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
});

// =============================================================================
describe("портфели лоиҳаҳо (§18)", () => {
  beforeEach(() => resetNavigation("/executive/portfolio"));

  it("бе `executive.view_portfolio` саҳифа баста аст", () => {
    setup({}, ["executive.view"]);
    renderWithLocale(<ExecutivePortfolioPage />);

    expect(screen.getByRole("alert")).toHaveTextContent(tg("executive.common.forbidden"));
    expect(screen.getByText("executive.view_portfolio")).toBeInTheDocument();
  });

  it("бе `executive.manage_portfolio` формаи сохтан дар DOM нест", async () => {
    setup({ [ROUTES.portfolios]: () => paginated([makePortfolio()]) }, [
      "executive.view",
      "executive.view_portfolio",
    ]);

    renderWithLocale(<ExecutivePortfolioPage />);
    await screen.findByRole("link", { name: "NORTH" });

    expect(
      screen.queryByRole("heading", { name: tg("executive.portfolio.create") })
    ).not.toBeInTheDocument();
  });

  it("бо `executive.manage_portfolio` портфели нав сохта мешавад", async () => {
    const http = setup(
      {
        [ROUTES.portfolios]: (request) =>
          request.method === "post" ? makePortfolio() : paginated([makePortfolio()]),
      },
      ["executive.view", "executive.view_portfolio", "executive.manage_portfolio"]
    );

    renderWithLocale(<ExecutivePortfolioPage />);
    await screen.findByRole("heading", { name: tg("executive.portfolio.create") });

    await userEvent.type(screen.getByLabelText(tg("executive.portfolio.name")), "Ҷануб");
    await userEvent.type(screen.getByLabelText(tg("executive.portfolio.code")), "SOUTH");
    await userEvent.click(screen.getByRole("button", { name: tg("executive.common.action.save") }));

    const posted = http.requests.find((request) => request.method === "post");
    expect(posted?.body).toEqual({ name: "Ҷануб", code: "SOUTH" });
  });
});

describe("таркиби портфел", () => {
  beforeEach(() => {
    resetNavigation("/executive/portfolio/pf-1");
    setTestParams({ portfolioId: "pf-1" });
  });

  const HANDLERS: Record<string, RouteHandler> = {
    [ROUTES.portfolio("pf-1")]: () => makePortfolio(),
    [ROUTES.projects]: () =>
      makeProjectList([makeProjectRow(), makeProjectRow({ project_id: "prj-2", project_code: "P-002", project_name: "Tower B" })]),
    [ROUTES.portfolioKpis("pf-1")]: () => makeKpiValueList(),
  };

  it("бе `executive.manage_portfolio` тугмаҳои илова ва хориҷ нестанд", async () => {
    setup(HANDLERS, ["executive.view", "executive.view_portfolio"]);
    renderWithLocale(<ExecutivePortfolioDetailPage />);

    await screen.findByRole("link", { name: "P-001 — Tower A" });
    expect(
      screen.queryByRole("button", { name: tg("executive.portfolio.addProject") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: tg("executive.portfolio.removeProject") })
    ).not.toBeInTheDocument();
  });

  it("бо иҷозат лоиҳаи НАВ ба ҳамон роҳи backend илова мешавад", async () => {
    const http = setup(
      { ...HANDLERS, [ROUTES.portfolioProjects("pf-1")]: () => makePortfolio() },
      ["executive.view", "executive.view_portfolio", "executive.manage_portfolio"]
    );

    renderWithLocale(<ExecutivePortfolioDetailPage />);
    await screen.findByRole("link", { name: "P-001 — Tower A" });

    // Танҳо лоиҳаи БЕРУН аз портфел дар рӯйхати интихоб мемонад.
    await userEvent.selectOptions(
      screen.getByLabelText(tg("executive.portfolio.selectProject")),
      "prj-2"
    );
    await userEvent.click(
      screen.getByRole("button", { name: tg("executive.portfolio.addProject") })
    );

    expect(http.last(ROUTES.portfolioProjects("pf-1"))?.body).toEqual({ project: "prj-2" });
  });
});

// =============================================================================
describe("ҳадафҳои KPI", () => {
  beforeEach(() => resetNavigation("/executive/targets"));

  const HANDLERS: Record<string, RouteHandler> = {
    [ROUTES.kpiRegistry]: () => [
      makeKpiDefinition(),
      makeKpiDefinition({
        code: "warehouse.stock_value",
        name_key: "executive.kpi.warehouse.stock_value.name",
        domain: "warehouse",
        direction: "informational",
        accepts_target: false,
      }),
    ],
    [ROUTES.targets]: () => paginated([makeTarget()]),
  };

  it("бе `executive.manage_targets` рӯйхат намоён аст, вале форма НЕ", async () => {
    setup(HANDLERS, ["executive.view"]);
    renderWithLocale(<ExecutiveTargetsPage />);

    expect(
      await screen.findByText(tg("executive.kpi.sales.win_rate.name"))
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: tg("executive.targets.create") })
    ).not.toBeInTheDocument();
  });

  it("KPI-и МАЪЛУМОТӢ дар рӯйхати интихоби ҳадаф нест", async () => {
    setup(HANDLERS, ["executive.view", "executive.manage_targets"]);
    renderWithLocale(<ExecutiveTargetsPage />);

    await screen.findByRole("heading", { name: tg("executive.targets.create") });
    const select = screen.getByLabelText(tg("executive.targets.field.kpiCode"));

    // `accepts_target=false` -> backend 422 `kpi_target_invalid` медиҳад,
    // бинобар ин чунин KPI умуман пешниҳод намешавад.
    expect(select).toHaveTextContent(tg("executive.kpi.sales.win_rate.name"));
    expect(select).not.toHaveTextContent(tg("executive.kpi.warehouse.stock_value.name"));
  });

  it("ҳадаф ҳамчун САТР фиристода мешавад (ҳеҷ `parseFloat`)", async () => {
    const http = setup(
      {
        ...HANDLERS,
        [ROUTES.targets]: (request) =>
          request.method === "post" ? makeTarget() : paginated([makeTarget()]),
      },
      ["executive.view", "executive.manage_targets"]
    );

    renderWithLocale(<ExecutiveTargetsPage />);
    await screen.findByRole("heading", { name: tg("executive.targets.create") });

    await userEvent.selectOptions(
      screen.getByLabelText(tg("executive.targets.field.kpiCode")),
      "sales.win_rate"
    );
    await userEvent.type(
      screen.getByLabelText(tg("executive.targets.field.targetValue")),
      "40.1234"
    );
    await userEvent.type(
      screen.getByLabelText(tg("executive.targets.field.effectiveFrom")),
      "2026-01-01"
    );
    await userEvent.click(screen.getByRole("button", { name: tg("executive.common.action.save") }));

    const posted = http.requests.find((request) => request.method === "post");
    expect(posted?.body).toEqual({
      kpi_code: "sales.win_rate",
      target_value: "40.1234",
      effective_from: "2026-01-01",
    });
  });
});

// =============================================================================
describe("танзимоти шахсӣ ва намудҳо", () => {
  beforeEach(() => resetNavigation("/executive/settings"));

  const HANDLERS: Record<string, RouteHandler> = {
    [ROUTES.preferences]: () => makePreference(),
    [ROUTES.savedViews]: () =>
      paginated([makeSavedView(), makeSavedView({ id: "sv-2", slug: "shared", is_owner: false })]),
  };

  it("танзимот бо `PUT` нигоҳ дошта мешавад (backend `PATCH` надорад)", async () => {
    const http = setup(HANDLERS, ["executive.view"]);
    renderWithLocale(<ExecutiveSettingsPage />);

    await screen.findByLabelText(tg("executive.settings.compact"));
    await userEvent.click(screen.getByLabelText(tg("executive.settings.compact")));
    await userEvent.click(screen.getByRole("button", { name: tg("executive.common.action.save") }));

    const saved = http.last(ROUTES.preferences);
    expect(saved?.method).toBe("put");
    expect(saved?.body).toEqual({ date_range_code: "last_30_days", compact: true });
  });

  it("намуди КАСИ ДИГАР тугмаи ҳазф надорад", async () => {
    setup(HANDLERS, ["executive.view"]);
    renderWithLocale(<ExecutiveSettingsPage />);

    await screen.findByText("my-projects");
    // Ду сатр, вале як тугмаи ҳазф: намуди умумии каси дигар танҳо ХОНДА
    // мешавад (backend барои таҳрири он 404 медиҳад).
    expect(screen.getAllByRole("button", { name: tg("executive.savedView.delete") })).toHaveLength(
      1
    );
  });
});
