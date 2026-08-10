// Тестҳои `/finance/projects/[projectId]/budget`:
// сатрҳо, ҶАМЪИ СЕРВЕР, гурӯҳбандӣ ва тугмаҳои гузариш аз рӯи иҷозат.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../../../components/__tests__/_harness/stubs";
import {
  ROUTES,
  makeBudget,
  makeBudgetLine,
  makeCostCategory,
  makeCostCodeNode,
  makeFinanceClient,
  makeProjectAnalytics,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../../../features/finance/planning/__tests__/_support";
import BudgetPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const handlers: Record<string, RouteHandler> = {
    [ROUTES.budgets]: () => paginated([makeBudget()]),
    [ROUTES.budgetLines]: () => paginated([makeBudgetLine()]),
    [ROUTES.projectAnalytics]: () => makeProjectAnalytics(),
    [ROUTES.costCodeTree]: () => [makeCostCodeNode()],
    [ROUTES.costCategories]: () => paginated([makeCostCategory()]),
    ...options.handlers,
  };
  const { client, http } = makeFinanceClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/projects/prj-1/budget");
  setTestParams({ projectId: "prj-1" });
  auth.state = null;
});

describe("сатрҳо ва ҷамъ", () => {
  it("сатрҳоро танҳо барои буҷети ҷорӣ мепурсад", async () => {
    const http = setup({});
    renderWithLocale(<BudgetPage />);

    expect(await screen.findByText("Бетон М300")).toBeInTheDocument();
    expect(http.last(ROUTES.budgetLines)?.params).toMatchObject({
      budget: "bud-1",
      page: 1,
      page_size: 25,
    });
    expect(http.last(ROUTES.budgets)?.params).toMatchObject({ project: "prj-1" });
  });

  it("ҷамъро аз САРЛАВҲАи сервер мегирад, на аз ҷамъи сатрҳо", async () => {
    // Сатр 85 000 аст, вале сарлавҳа қасдан 99 999.99 медиҳад: агар саҳифа
    // рақамро худаш ҳисоб мекард, тест ҳамин ҷо мешикаст.
    setup({
      handlers: {
        [ROUTES.budgets]: () =>
          paginated([makeBudget({ total_budget: "99999.99", grand_total: "104999.99" })]),
      },
    });
    renderWithLocale(<BudgetPage />);

    const total = await screen.findByText(t("finance.budgets.totalBudget"));
    const card = total.closest("div") as HTMLElement;
    expect(within(card).getByText(/99 999,99/)).toBeInTheDocument();
  });

  it("сатрҳоро аз рӯи коди хароҷот гурӯҳ мекунад ва variance-и серверро нишон медиҳад", async () => {
    setup({});
    renderWithLocale(<BudgetPage />);

    // Нишонаи гурӯҳ — «код — ном» аз дарахти сервер (сарлавҳаи `<h2>`).
    expect(
      await screen.findByRole("heading", { name: "01 — Корҳои сохтмонӣ", level: 2 })
    ).toBeInTheDocument();
    expect(screen.getByText(`${t("finance.budgetLines.groupLines")}: 1`)).toBeInTheDocument();

    // Рақами «Факт» аз `analytics/project/` меояд ва дар `data-raw` сатри ХОМи
    // сервер мемонад — ҳамин ҷо исбот мешавад, ки он ҳисоби браузер нест.
    expect(document.querySelector('[data-raw="30000.00"]')).not.toBeNull();
  });

  it("ҳолати ХОЛӢ матни худи буҷетро медиҳад, на «натиҷа нест»", async () => {
    setup({ handlers: { [ROUTES.budgetLines]: () => paginated([]) } });
    renderWithLocale(<BudgetPage />);

    // `waitFor` бо `getByText` — на `findByText`: то ба охир расидани боркунӣ
    // ҳолати холӣ як бор пайдо ва боз иваз мешавад, ва гиреҳи кӯҳна аз DOM
    // ҷудо мемонад.
    await waitFor(() => {
      expect(screen.getByText(t("finance.budgetLines.emptyTitle"))).toBeInTheDocument();
    });
  });
});

describe("тугмаҳо аз рӯи ҳолат ва иҷозат", () => {
  it("бе иҷозати идора ҳеҷ тугмаи гузариш ва таҳрир нест", async () => {
    setup({});
    renderWithLocale(<BudgetPage />);

    await screen.findByText("Бетон М300");
    expect(
      screen.queryByRole("button", { name: t("finance.common.action.submit") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.budgetLines.createTitle") })
    ).not.toBeInTheDocument();
  });

  it("бо `manage_budget` дар ҳолати draft «submit» ҳаст, вале «approve» НЕСТ", async () => {
    setup({ permissions: ["finance.view", "finance.manage_budget"] });
    renderWithLocale(<BudgetPage />);

    await screen.findByText("Бетон М300");
    expect(
      screen.getByRole("button", { name: t("finance.common.action.submit") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.common.action.approve") })
    ).not.toBeInTheDocument();
  });

  it("бо `approve_budget` дар ҳолати submitted «approve» дархости дурустро мефиристад", async () => {
    const http = setup({
      permissions: ["finance.view", "finance.approve_budget"],
      handlers: {
        [ROUTES.budgets]: () => paginated([makeBudget({ status: "submitted" })]),
        "/finance/budgets/bud-1/approve/": () => makeBudget({ status: "approved" }),
      },
    });
    renderWithLocale(<BudgetPage />);

    await screen.findByText("Бетон М300");
    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.approve") })
    );

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(t("finance.budgets.approveHint"))).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("finance.common.action.approve") })
    );

    await waitFor(() => {
      expect(http.last("/finance/budgets/bud-1/approve/")).toBeDefined();
    });
    expect(http.last("/finance/budgets/bud-1/approve/")?.body).toMatchObject({
      expected_version: 7,
    });
  });

  it("буҷети тасдиқшуда таҳрир намешавад — танҳо ревизия", async () => {
    setup({
      permissions: ["finance.view", "finance.manage_budget"],
      handlers: { [ROUTES.budgets]: () => paginated([makeBudget({ status: "approved" })]) },
    });
    renderWithLocale(<BudgetPage />);

    await screen.findByText("Бетон М300");
    expect(
      screen.getByRole("button", { name: t("finance.common.action.revise") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.budgetLines.createTitle") })
    ).not.toBeInTheDocument();
  });
});
