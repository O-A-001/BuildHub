// Тестҳои саҳифаи `/executive` (Phase 10.3).
//
// Чор гейти асосии ин мавҷ ин ҷо баста мешаванд:
//   1. иҷозат — бе `executive.view` саҳифа умуман кушода намешавад;
//   2. §107 — бе `executive.view_financial` ҳеҷ рақами молиявӣ дар DOM НЕСТ
//      (ҷавоби backend он калидҳоро УМУМАН надорад — санҷиши `key in obj`);
//   3. §25 — филтрҳо дар URL мемонанд ва пас аз «reload» барқарор мешаванд;
//   4. §26/§127 — `reason_key` тарҷума мешавад ва пайванди манбаъ дуруст аст.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  FINANCIAL_FIELDS,
  ROUTES,
  type RouteHandler,
  type TestExecutiveHttp,
  makeActionItem,
  makeActionRequired,
  makeDashboard,
  makeExecutiveClient,
  makePortfolio,
  makeProjectList,
  makeProjectRow,
  omitFields,
  paginated,
} from "../../../features/executive/overview/__tests__/_support";
import ExecutiveOverviewPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const ALL_PERMISSIONS = [
  "executive.view",
  "executive.view_financial",
  "executive.view_sales",
  "executive.view_operations",
  "executive.view_customers",
  "executive.view_portfolio",
];

const BASE_HANDLERS: Record<string, RouteHandler> = {
  [ROUTES.dashboard]: () => makeDashboard(),
  [ROUTES.actionRequired]: () => makeActionRequired(),
  [ROUTES.projects]: () => makeProjectList(),
  [ROUTES.portfolios]: () => paginated([makePortfolio()]),
};

function setup(
  options: { permissions?: readonly string[]; handlers?: Record<string, RouteHandler> } = {}
): TestExecutiveHttp {
  const { client, http } = makeExecutiveClient({ ...BASE_HANDLERS, ...options.handlers });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ALL_PERMISSIONS,
  });
  return http;
}

beforeEach(() => {
  auth.state = null;
  resetNavigation("/executive");
});

describe("гейти иҷозат", () => {
  it("бе `executive.view` саҳифа баста аст ва рамзи лозимиро мегӯяд", () => {
    setup({ permissions: [] });
    renderWithLocale(<ExecutiveOverviewPage />);

    expect(screen.getByRole("alert")).toHaveTextContent(tg("executive.common.forbidden"));
    expect(screen.getByText("executive.view")).toBeInTheDocument();
    // Ҳеҷ дархост фиристода намешавад — гейт ПЕШ аз компонент меистад.
    expect(screen.queryByTestId("executive-card-projects")).not.toBeInTheDocument();
  });

  it("бо `executive.view` мизи корӣ кушода мешавад", async () => {
    setup();
    renderWithLocale(<ExecutiveOverviewPage />);

    expect(
      await screen.findByRole("heading", { name: tg("executive.dashboard.title") })
    ).toBeInTheDocument();
  });
});

describe("§107 — майдони манъшуда НЕСТ, на `null`", () => {
  it("бе `executive.view_financial` ҳеҷ рақами молиявӣ дар DOM нест", async () => {
    // Ҷавоби backend АЙНАН ҳамон тавр сохта мешавад, ки `_mask_row` месозад:
    // калидҳои молиявӣ УМУМАН нестанд ва кортҳои онҳо низ.
    const dashboard = makeDashboard({
      cards: [{ code: "projects", value: "3", unit: "count" }],
      totals: { projects: 3, projects_at_risk: 0, units_total: 100 },
    });
    setup({
      permissions: ["executive.view", "executive.view_sales"],
      handlers: {
        [ROUTES.dashboard]: () => dashboard,
        [ROUTES.projects]: () =>
          makeProjectList([omitFields(makeProjectRow(), FINANCIAL_FIELDS)]),
      },
    });

    renderWithLocale(<ExecutiveOverviewPage />);
    await screen.findByTestId("executive-card-projects");

    expect(screen.queryByTestId("executive-card-budget")).not.toBeInTheDocument();
    expect(screen.queryByTestId("executive-card-actual")).not.toBeInTheDocument();
    expect(screen.queryByTestId("executive-total-current_budget")).not.toBeInTheDocument();
    expect(screen.queryByTestId("executive-total-margin_percent")).not.toBeInTheDocument();
    // Блоки фурӯш бошад намоён мемонад — маска ба ЯК домен дахл дорад.
    expect(screen.getByTestId("executive-total-units_total")).toBeInTheDocument();
  });

  it("бо `executive.view_financial` ҳамон кортҳо пайдо мешаванд", async () => {
    setup();
    renderWithLocale(<ExecutiveOverviewPage />);

    expect(await screen.findByTestId("executive-card-budget")).toBeInTheDocument();
    expect(screen.getByTestId("executive-total-current_budget")).toBeInTheDocument();
  });
});

describe("намоиши пул (§31 — ҳеҷ `parseFloat`)", () => {
  it("рақами калон бе гум шудани дақиқӣ нишон дода мешавад", async () => {
    // `Number.parseFloat("123456789012345678.99")` -> 123456789012345680
    // (охирин рақамҳо гум мешаванд). `formatDecimal` бо BigInt кор мекунад.
    setup({
      handlers: {
        [ROUTES.dashboard]: () =>
          makeDashboard({
            cards: [
              { code: "budget", value: "123456789012345678.99", unit: "currency" },
            ],
            totals: {
              projects: 1,
              projects_at_risk: 0,
              current_budget: "123456789012345678.99",
            },
          }),
      },
    });

    renderWithLocale(<ExecutiveOverviewPage />);
    const card = await screen.findByTestId("executive-card-budget");

    const digits = (card.textContent ?? "").replace(/\D/g, "");
    expect(digits).toBe("12345678901234567899");
  });
});

describe("§25 — филтрҳо дар URL", () => {
  it("тағйири давра ба URL менависад ва ҳамон давра ба дархост меравад", async () => {
    const http = setup();
    renderWithLocale(<ExecutiveOverviewPage />);
    await screen.findByTestId("executive-card-projects");

    await userEvent.selectOptions(screen.getByLabelText(tg("executive.common.field.period")), "year");

    await waitFor(() => expect(currentUrl()).toContain("period=year"));
    await waitFor(() =>
      expect(http.paramsFor(ROUTES.dashboard)).toMatchObject({ period: "year" })
    );
  });

  it("пас аз reload филтр аз URL барқарор мешавад", async () => {
    // «Reload» = ҳамон суроға + render-и НАВ. Агар ҳолат дар `useState`
    // мемонд, ин ҷо пешфарзи `30d` бармегашт.
    resetNavigation("/executive?period=quarter&project=prj-9");
    const http = setup({
      handlers: { [ROUTES.projects]: () => makeProjectList([]) },
    });

    renderWithLocale(<ExecutiveOverviewPage />);
    await screen.findByTestId("executive-card-projects");

    expect(screen.getByLabelText(tg("executive.common.field.period"))).toHaveValue("quarter");
    expect(http.paramsFor(ROUTES.dashboard)).toMatchObject({
      period: "quarter",
      project: "prj-9",
    });
  });

  it("давраи пешфарз дар URL нишон дода намешавад", async () => {
    setup();
    renderWithLocale(<ExecutiveOverviewPage />);
    await screen.findByTestId("executive-card-projects");

    await userEvent.selectOptions(screen.getByLabelText(tg("executive.common.field.period")), "year");
    await waitFor(() => expect(currentUrl()).toContain("period=year"));

    await userEvent.selectOptions(screen.getByLabelText(tg("executive.common.field.period")), "30d");
    await waitFor(() => expect(currentUrl()).not.toContain("period="));
  });
});

describe("§26 — «Имрӯз диққати шумо лозим»", () => {
  it("`reason_key` тарҷума мешавад ва коди хом дар DOM нест", async () => {
    setup();
    renderWithLocale(<ExecutiveOverviewPage />);

    const item = await screen.findByTestId("executive-action-schedule.delay");
    expect(item).toHaveTextContent(tg("executive.action.schedule.delay"));
    expect(document.body.textContent ?? "").not.toContain("executive.action.schedule.delay");
    expect(document.body.textContent ?? "").not.toContain("reason_key");
  });

  it("пайванди манбаъ ба саҳифаи ҳамон лоиҳа мебарад", async () => {
    setup();
    renderWithLocale(<ExecutiveOverviewPage />);
    // `within` ҳатмист: ҳамон лоиҳа дар корти саломатии поён низ истиноди
    // худро дорад ва ҷустуҷӯи глобалӣ ду натиҷа медиҳад.
    const item = await screen.findByTestId("executive-action-schedule.delay");
    const link = within(item).getByRole("link", { name: "P-001 — Tower A" });
    expect(link).toHaveAttribute("href", "/executive/projects/prj-1");
  });

  it("формулаи афзалият бо ҳар се зарбкунанда ошкор аст (§27)", async () => {
    setup();
    renderWithLocale(<ExecutiveOverviewPage />);
    const item = await screen.findByTestId("executive-action-schedule.delay");

    expect(item).toHaveTextContent(tg("executive.dashboard.severityWeight"));
    expect(item).toHaveTextContent(tg("executive.dashboard.impactWeight"));
    expect(item).toHaveTextContent(tg("executive.dashboard.ageFactor"));
  });

  it("рӯйхати холӣ паёми фаҳмо медиҳад, на ҷадвали холӣ", async () => {
    setup({ handlers: { [ROUTES.actionRequired]: () => makeActionRequired([]) } });
    renderWithLocale(<ExecutiveOverviewPage />);

    expect(
      await screen.findByText(tg("executive.dashboard.actionRequiredEmpty"))
    ).toBeInTheDocument();
  });

  it("банди коди НОШИНОС матни техникиро ба экран намебарорад", async () => {
    setup({
      handlers: {
        [ROUTES.actionRequired]: () =>
          makeActionRequired([
            makeActionItem({
              code: "brand.new_rule",
              reason_key: "executive.action.brand.new_rule",
            }),
          ]),
      },
    });
    renderWithLocale(<ExecutiveOverviewPage />);

    const item = await screen.findByTestId("executive-action-brand.new_rule");
    expect(item).toHaveTextContent(tg("executive.common.unknown"));
    expect(document.body.textContent ?? "").not.toContain("executive.action.brand.new_rule");
  });
});

describe("тақсими саломатӣ ва §98", () => {
  it("ҳар чор ҳолат бо шумора нишон дода мешавад", async () => {
    setup();
    renderWithLocale(<ExecutiveOverviewPage />);

    expect(await screen.findByTestId("executive-health-count-healthy")).toHaveTextContent("1");
    expect(screen.getByTestId("executive-health-count-critical")).toHaveTextContent("1");
    expect(screen.getByTestId("executive-health-count-at_risk")).toHaveTextContent("0");
  });

  it("нишонаи «навсозии охирин» ва ҳолати кэш нишон дода мешаванд", async () => {
    setup({ handlers: { [ROUTES.dashboard]: () => makeDashboard({ cached: true }) } });
    renderWithLocale(<ExecutiveOverviewPage />);

    expect(await screen.findByTestId("executive-last-updated")).toBeInTheDocument();
    expect(screen.getByTestId("executive-cached")).toHaveTextContent(
      tg("executive.dashboard.cachedData")
    );
  });
});
