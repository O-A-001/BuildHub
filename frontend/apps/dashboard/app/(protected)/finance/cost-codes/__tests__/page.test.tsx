// Тестҳои `/finance/cost-codes`: дастрасӣ, дарахти сервер, кӯчонидан бе давра
// ва бойгонӣ ба ҷои ҳазф.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  ROUTES,
  makeCostCategory,
  makeCostCodeNode,
  makeFinanceClient,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/planning/__tests__/_support";
import CostCodesPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const TREE = [
  makeCostCodeNode({
    id: "cc-1",
    code: "01",
    name: "Корҳои сохтмонӣ",
    children: [
      makeCostCodeNode({
        id: "cc-1-1",
        code: "01.01",
        name: "Корҳои замин",
        parent: "cc-1",
        depth: 1,
        row_version: 4,
      }),
    ],
  }),
];

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const handlers: Record<string, RouteHandler> = {
    [ROUTES.costCodeTree]: () => TREE,
    [ROUTES.costCategories]: () => paginated([makeCostCategory()]),
    [ROUTES.costCenters]: () => paginated([]),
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
  resetNavigation("/finance/cost-codes");
  auth.state = null;
});

describe("дастрасӣ", () => {
  it("бе `finance.view` ҳолати «дастрасӣ нест» медиҳад ва дархост намефиристад", async () => {
    const http = setup({ permissions: [] });
    renderWithLocale(<CostCodesPage />);

    expect(await screen.findByText(t("finance.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("finance.view")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });

  it("бо `finance.view`-и танҳо тугмаҳои таҳрир нишон дода намешаванд", async () => {
    setup({});
    renderWithLocale(<CostCodesPage />);

    expect(await screen.findByText("01.01")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.costCodes.createTitle") })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("finance.common.action.archive") })
    ).not.toBeInTheDocument();
  });
});

describe("дарахт", () => {
  it("дарахтро аз `cost-codes/tree/` мегирад ва зеркодҳоро дар дохили волид render мекунад", async () => {
    const http = setup({});
    renderWithLocale(<CostCodesPage />);

    expect(await screen.findByText("Корҳои сохтмонӣ")).toBeInTheDocument();
    expect(http.last(ROUTES.costCodeTree)?.method).toBe("get");

    // Гиреҳи фарзанд дар дохили `<li>`-и волид меистад — сохтори иерархӣ.
    const parentItem = screen.getByText("Корҳои сохтмонӣ").closest("li");
    expect(parentItem).not.toBeNull();
    expect(within(parentItem as HTMLElement).getByText("01.01")).toBeInTheDocument();
  });

  it("шумораи зеркодҳоро аз худи гиреҳ мегирад", async () => {
    setup({});
    renderWithLocale(<CostCodesPage />);
    expect(await screen.findByText(`${t("finance.costCodes.children")}: 1`)).toBeInTheDocument();
  });
});

describe("амалҳо бо `finance.manage_budget`", () => {
  it("кӯчонидан худи гиреҳ ва наслони онро ҳамчун волид ПЕШНИҲОД НАМЕКУНАД", async () => {
    setup({ permissions: ["finance.view", "finance.manage_budget"] });
    renderWithLocale(<CostCodesPage />);

    await screen.findByText("Корҳои сохтмонӣ");
    const parentItem = screen.getByText("Корҳои сохтмонӣ").closest("li") as HTMLElement;
    const moveButton = within(parentItem).getAllByRole("button", {
      name: t("finance.common.action.move"),
    })[0] as HTMLElement;
    await userEvent.click(moveButton);

    const select = await screen.findByLabelText(t("finance.costCodes.parent"));
    const options = within(select as HTMLElement).getAllByRole("option");
    const values = options.map((option) => (option as HTMLOptionElement).value);
    expect(values).toContain("");
    expect(values).not.toContain("cc-1");
    expect(values).not.toContain("cc-1-1");
  });

  it("бойгонӣ `POST archive/`-ро бо `expected_version`-и худи гиреҳ мефиристад", async () => {
    const http = setup({
      permissions: ["finance.view", "finance.manage_budget"],
      handlers: {
        "/finance/cost-codes/cc-1/archive/": () => makeCostCodeNode({ archived_at: "2026-08-09T00:00:00Z" }),
      },
    });
    renderWithLocale(<CostCodesPage />);

    await screen.findByText("Корҳои сохтмонӣ");
    const parentItem = screen.getByText("Корҳои сохтмонӣ").closest("li") as HTMLElement;
    await userEvent.click(
      within(parentItem).getAllByRole("button", {
        name: t("finance.common.action.archive"),
      })[0] as HTMLElement
    );

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(t("finance.costCodes.archiveHint"))).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("finance.common.action.save") })
    );

    await waitFor(() => {
      expect(http.last("/finance/cost-codes/cc-1/archive/")).toBeDefined();
    });
    expect(http.last("/finance/cost-codes/cc-1/archive/")?.body).toMatchObject({
      expected_version: 3,
    });
  });
});
