// 409 `stale_version` дар буҷет: диалоги ошкоро, `request_id` ва хониши нав.
//
// Ин ҳолати аз ҳама хатарноки молия аст: агар UI хатои 409-ро хомӯшона нодида
// мегирифт, корбар рақами шахси дигарро бесадо мекушт.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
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

function staleError(): never {
  throw new ApiClientError(409, {
    code: "stale_version",
    message: "conflict",
    details: null,
    request_id: "req-409",
  });
}

function setup(handlers: Record<string, RouteHandler>): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [ROUTES.budgets]: () => paginated([makeBudget({ status: "submitted" })]),
    [ROUTES.budgetLines]: () => paginated([makeBudgetLine()]),
    [ROUTES.projectAnalytics]: () => makeProjectAnalytics(),
    [ROUTES.costCodeTree]: () => [makeCostCodeNode()],
    [ROUTES.costCategories]: () => paginated([makeCostCategory()]),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["finance.view", "finance.manage_budget", "finance.approve_budget"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/projects/prj-1/budget");
  setTestParams({ projectId: "prj-1" });
  auth.state = null;
});

describe("409 stale_version", () => {
  it("диалоги ихтилофи версияро бо `request_id` мекушояд ва «нав кардан» пешниҳод мекунад", async () => {
    const http = setup({ "/finance/budgets/bud-1/approve/": staleError });
    renderWithLocale(<BudgetPage />);

    await screen.findByText("Бетон М300");
    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.approve") })
    );

    const confirmDialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(confirmDialog).getByRole("button", { name: t("finance.common.action.approve") })
    );

    // Диалоги гузариш бо диалоги ихтилоф иваз мешавад.
    await waitFor(() => {
      expect(screen.getByText(t("finance.common.conflictTitle"))).toBeInTheDocument();
    });
    expect(screen.getByText(t("finance.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText("req-409")).toBeInTheDocument();

    const requestsBefore = http.requests.length;
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.reload") }));

    // «Нав кардан» маълумоти тозаро мепурсад — ҳеҷ навишти маҷбурӣ вуҷуд надорад.
    await waitFor(() => {
      expect(http.requests.length).toBeGreaterThan(requestsBefore);
    });
    expect(
      http.requests.slice(requestsBefore).every((request) => request.method !== "post")
    ).toBe(true);
  });

  it("хатои 422-и гузариш диалогро кушода мемонад ва паёми доменро нишон медиҳад", async () => {
    setup({
      "/finance/budgets/bud-1/approve/": () => {
        throw new ApiClientError(422, {
          code: "budget_total_invalid",
          message: "bad total",
          details: null,
          request_id: "req-422",
        });
      },
    });
    renderWithLocale(<BudgetPage />);

    await screen.findByText("Бетон М300");
    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.approve") })
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("finance.common.action.approve") })
    );

    await waitFor(() => {
      expect(screen.getAllByText(t("finance.errors.budget_total_invalid")).length).toBeGreaterThan(
        0
      );
    });
    // Диалоги ихтилоф барои 422 кушода НАМЕШАВАД.
    expect(screen.queryByText(t("finance.common.conflictTitle"))).not.toBeInTheDocument();
  });
});
