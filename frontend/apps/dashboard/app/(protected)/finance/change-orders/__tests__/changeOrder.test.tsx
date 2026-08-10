// Тестҳои `/finance/change-orders/[changeOrderId]`: татбиқи ЯКДАФЪАИНА,
// реестри таъсир ва фарқи «тасдиқ ≠ татбиқ».

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  apiError,
  makeChangeOrder,
  makeChangeOrderSummary,
  makeFinanceClient,
  makeImpact,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/insights/__tests__/_support";
import FinanceChangeOrderDetailPage from "../[changeOrderId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const APPROVER = ["finance.view", "finance.approve_change_order"];

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
} = {}): TestFinanceHttp {
  const handlers: Record<string, RouteHandler> = {
    [PATHS.changeOrder("co-1")]: () => makeChangeOrder(),
    [PATHS.changeOrderSummary("co-1")]: () => makeChangeOrderSummary(),
    ...options.handlers,
  };
  const { client, http } = makeFinanceClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? APPROVER,
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/change-orders/co-1");
  setTestParams({ changeOrderId: "co-1" });
  auth.state = null;
});

describe("татбиқ ЯК БОР иҷро мешавад", () => {
  it("тугмаи татбиқ танҳо дар `approved` пайдо мешавад", async () => {
    setup();
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CO-0001" });

    expect(
      screen.getByRole("button", { name: t("finance.common.action.applyChange") })
    ).toBeInTheDocument();
  });

  it("пас аз татбиқ тугма НОПАДИД мешавад — такрор имконнопазир", async () => {
    const http = setup({
      handlers: {
        [PATHS.changeOrderApply("co-1")]: () =>
          makeChangeOrder({
            status: "implemented",
            is_applied: true,
            applied_at: "2026-08-09T13:00:00Z",
            impacts: [makeImpact()],
          }),
      },
    });
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CO-0001" });

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.applyChange") }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: t("common.confirm") }));

    await screen.findByText(t("finance.changeOrderStatus.implemented"));

    // `implemented` ҳеҷ гузариш надорад — дархости дуюм умуман имконнопазир.
    expect(
      screen.queryByRole("button", { name: t("finance.common.action.applyChange") })
    ).toBeNull();
    expect(http.countOf(PATHS.changeOrderApply("co-1"))).toBe(1);
  });

  it("диалоги татбиқ таъсири пулӣ ва мӯҳлатро ОШКОРО мегӯяд", async () => {
    setup();
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CO-0001" });

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.applyChange") }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText(t("finance.changeOrders.approveNotApply"))).toBeInTheDocument();
    expect(within(dialog).getByText(t("finance.common.confirmIrreversible"))).toBeInTheDocument();
    expect(
      within(dialog).getByText(`${t("finance.changeOrders.costImpact")}: 2500.00 TJS`)
    ).toBeInTheDocument();
  });

  it("татбиқ версияро ҳамроҳ мефиристад", async () => {
    const http = setup({
      handlers: {
        [PATHS.changeOrder("co-1")]: () => makeChangeOrder({ row_version: 9 }),
        [PATHS.changeOrderApply("co-1")]: () =>
          makeChangeOrder({ status: "implemented", is_applied: true }),
      },
    });
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CO-0001" });

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.applyChange") }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: t("common.confirm") }));

    await waitFor(() => {
      expect(http.last(PATHS.changeOrderApply("co-1"))?.body).toEqual({ expected_version: 9 });
    });
  });

  it("татбиқи такрорӣ 409 мегирад ва он graceful нишон дода мешавад", async () => {
    setup({
      handlers: {
        [PATHS.changeOrderApply("co-1")]: () => {
          throw apiError(409, "change_order_already_applied");
        },
      },
    });
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CO-0001" });

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.applyChange") }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: t("common.confirm") }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      t("finance.errors.change_order_already_applied")
    );
  });

  it("бо `manage_change_order` танҳо тугмаи татбиқ НЕСТ", async () => {
    // `apply` пулро ҳаракат медиҳад — ваколати ТАСДИҚ мехоҳад.
    setup({ permissions: ["finance.view", "finance.manage_change_order"] });
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CO-0001" });

    expect(
      screen.queryByRole("button", { name: t("finance.common.action.applyChange") })
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: t("finance.common.action.cancelDocument") })
    ).toBeInTheDocument();
  });
});

describe("реестри таъсир", () => {
  it("то татбиқ реестр ХОЛӢ аст", async () => {
    setup();
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.changeOrderImpacts.title") });

    expect(screen.getByText(t("finance.changeOrderImpacts.emptyTitle"))).toBeInTheDocument();
  });

  it("пеш/баъд/фарқ АЙНАН аз сервер меоянд", async () => {
    setup({
      handlers: {
        [PATHS.changeOrder("co-1")]: () =>
          makeChangeOrder({
            status: "implemented",
            is_applied: true,
            impacts: [makeImpact()],
          }),
      },
    });
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.changeOrderImpacts.title") });

    const table = screen.getByRole("table", { name: t("finance.changeOrderImpacts.title") });
    expect(within(table).getByText("1000000.00")).toBeInTheDocument(); // before
    expect(within(table).getByText("1002500.00")).toBeInTheDocument(); // after
    expect(within(table).getAllByText("2500.00").length).toBeGreaterThan(0); // delta
    expect(within(table).getByText(t("finance.impactTarget.budget"))).toBeInTheDocument();
  });

  it("реестр ҳамчун ТАҒЙИРНОПАЗИР эълон мешавад", async () => {
    setup();
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.changeOrderImpacts.title") });

    expect(screen.getByText(t("finance.changeOrderImpacts.immutable"))).toBeInTheDocument();
  });
});

describe("ҷамъбаст", () => {
  it("се рақами буҷет ОШКОРО ҷудо render мешаванд", async () => {
    setup();
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.changeOrders.summaryTitle") });

    expect(screen.getAllByText("1000000.00").length).toBeGreaterThan(0); // аслӣ
    expect(screen.getAllByText("100000.00").length).toBeGreaterThan(0); // тағйирот
    expect(screen.getAllByText("1100000.00").length).toBeGreaterThan(0); // ҷорӣ
  });

  it("лоиҳаи бе буҷети тасдиқшуда `null`-ро ҳамчун «нест» нишон медиҳад", async () => {
    setup({
      handlers: {
        [PATHS.changeOrderSummary("co-1")]: () =>
          makeChangeOrderSummary({
            budget_id: null,
            budget_original_total: null,
            budget_approved_changes_total: null,
            budget_current_total: null,
          }),
      },
    });
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.changeOrders.summaryTitle") });

    expect(screen.getAllByText(t("common.none")).length).toBeGreaterThanOrEqual(3);
  });
});

describe("гузаришҳои дигар", () => {
  it("рад кардан сабабро ҲАТМӢ мекунад", async () => {
    setup({ handlers: { [PATHS.changeOrder("co-1")]: () => makeChangeOrder({ status: "submitted" }) } });
    renderWithLocale(<FinanceChangeOrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CO-0001" });

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.reject") }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByRole("button", { name: t("common.confirm") })).toBeDisabled();
    fireEvent.change(
      within(dialog).getByLabelText(new RegExp(t("finance.common.field.reason"))),
      { target: { value: "Аз буҷет мегузарад" } }
    );
    expect(within(dialog).getByRole("button", { name: t("common.confirm") })).toBeEnabled();
  });

  it("404 ба рӯйхат бармегардонад", async () => {
    setup({
      handlers: {
        [PATHS.changeOrder("co-1")]: () => {
          throw apiError(404, "change_order_not_found");
        },
        [PATHS.changeOrderSummary("co-1")]: () => {
          throw apiError(404, "change_order_not_found");
        },
      },
    });
    renderWithLocale(<FinanceChangeOrderDetailPage />);

    expect(await screen.findByText(t("finance.common.notFound"))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("finance.changeOrders.title") })).toHaveAttribute(
      "href",
      "/finance/change-orders"
    );
  });
});
