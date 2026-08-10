// Тестҳои ГЕЙТ ва ихтилофи версия дар саҳифаҳои insights.
//
// Ду саволи ҷудо:
//   1. оё саҳифа бе иҷозат дархости бемаъно мефиристад?
//   2. оё 409 `stale_version` ба диалоги ошкоро мебарад ё бесадо мегузарад?

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  apiError,
  makeAlerts,
  makeCostTransaction,
  makeFinanceClient,
  makePortfolio,
  makeTransfer,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../features/finance/insights/__tests__/_support";
import FinanceCostsPage from "../costs/page";
import FinanceDashboardPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function client(
  handlers: Record<string, RouteHandler>,
  permissions: readonly string[]
): TestFinanceHttp {
  const { client: stub, http } = makeFinanceClient(handlers);
  auth.state = makeAuthState({
    client: stub as unknown as ClientStub,
    permissions,
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance");
  auth.state = null;
});

describe("гейти `finance.view`", () => {
  it("бе иҷозат dashboard ҳеҷ дархост намефиристад", async () => {
    const http = client({ [PATHS.portfolio]: () => makePortfolio() }, []);
    renderWithLocale(<FinanceDashboardPage />);

    expect(await screen.findByText(t("finance.common.forbidden"))).toBeInTheDocument();
    // Гейт пеш аз ҳар дархост кор мекунад.
    expect(http.requests).toHaveLength(0);
  });

  it("гейт иҷозати ЛОЗИМИРО ном мебарад", async () => {
    client({}, []);
    renderWithLocale(<FinanceDashboardPage />);

    expect(await screen.findByText(t("finance.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("finance.view")).toBeInTheDocument();
    // Ном ва рамз дар ЯК параграфанд, бинобар ин мутобиқати қисман.
    expect(
      screen.getByText(new RegExp(t("finance.insights.requiredPermission")))
    ).toBeInTheDocument();
  });

  it("саҳифаи хароҷот низ ҳамон гейтро дорад", async () => {
    resetNavigation("/finance/costs");
    const http = client({ [PATHS.costTransactions]: () => paginated([]) }, []);
    renderWithLocale(<FinanceCostsPage />);

    expect(await screen.findByText(t("finance.common.forbidden"))).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});

describe("403-и СЕРВЕР (гейти UI кофӣ нест)", () => {
  it("иҷозати UI ҳаст, вале сервер рад мекунад — паём ва `request_id` меоянд", async () => {
    // Гейти UI қарори ниҳоӣ нест: сервер иҷозатро аз нав месанҷад.
    client(
      {
        [PATHS.portfolio]: () => {
          throw apiError(403, "permission_denied", { required_permission: "finance.view" });
        },
        [PATHS.alerts]: () => makeAlerts({ alerts: [] }),
      },
      ["finance.view"]
    );
    renderWithLocale(<FinanceDashboardPage />);

    await screen.findByRole("heading", { level: 1, name: t("finance.analytics.title") });
    expect(await screen.findByText(t("finance.errors.permission_denied"))).toBeInTheDocument();
    expect(screen.getByText(/req-test-1/)).toBeInTheDocument();
  });

  it("як бахши шикаста бахши дигарро намешиканад", async () => {
    client(
      {
        [PATHS.portfolio]: () => {
          throw apiError(500, "internal_error");
        },
        [PATHS.alerts]: () => makeAlerts(),
      },
      ["finance.view"]
    );
    renderWithLocale(<FinanceDashboardPage />);

    // Огоҳиҳо ҳамон тавр render мешаванд.
    expect(
      await screen.findByText(`${t("finance.alertCode.budget_overrun")}: 1`)
    ).toBeInTheDocument();
  });
});

describe("409 `stale_version`", () => {
  it("диалоги ихтилоф бо `request_id` кушода мешавад", async () => {
    resetNavigation("/finance/costs");
    client(
      {
        [PATHS.costTransactions]: () => paginated([makeCostTransaction({ status: "posted" })]),
        [PATHS.transfers]: () => paginated([]),
        [PATHS.costReverse("ctx-1")]: () => {
          throw apiError(409, "stale_version");
        },
      },
      ["finance.view", "finance.manage_cost"]
    );
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.reverse") }));
    fireEvent.change(await screen.findByLabelText(new RegExp(t("finance.common.field.reason"))), {
      target: { value: "Сатри такрорӣ" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("common.confirm") }));

    expect(await screen.findByText(t("finance.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText(/req-test-1/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.insights.reload") })
    ).toBeInTheDocument();
  });

  it("«нав кардан» маълумотро аз нав мехонад", async () => {
    resetNavigation("/finance/costs");
    const http = client(
      {
        [PATHS.costTransactions]: () => paginated([makeCostTransaction({ status: "posted" })]),
        [PATHS.transfers]: () => paginated([]),
        [PATHS.costReverse("ctx-1")]: () => {
          throw apiError(409, "stale_version");
        },
      },
      ["finance.view", "finance.manage_cost"]
    );
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    const before = http.countOf(PATHS.costTransactions);

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.reverse") }));
    fireEvent.change(await screen.findByLabelText(new RegExp(t("finance.common.field.reason"))), {
      target: { value: "Сатри такрорӣ" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("common.confirm") }));

    // Диалоги амал ҳангоми 409 худаш пӯшида мешавад — аввал интизори
    // паёми ихтилоф, баъд тугмаи «нав кардан».
    await screen.findByText(t("finance.errors.stale_version"));
    fireEvent.click(screen.getByRole("button", { name: t("finance.insights.reload") }));

    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });
    expect(http.countOf(PATHS.costTransactions)).toBeGreaterThan(before);
  });

  it("ихтилофи интиқол низ ҳамон диалогро мекушояд", async () => {
    resetNavigation("/finance/costs");
    client(
      {
        [PATHS.costTransactions]: () => paginated([]),
        [PATHS.transfers]: () => paginated([makeTransfer({ status: "approved" })]),
        [PATHS.transferApply("trf-1")]: () => {
          throw apiError(409, "stale_version");
        },
      },
      ["finance.view", "finance.manage_cost"]
    );
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.costTransfers.title") });

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.applyChange") }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: t("common.confirm") }));

    expect(await screen.findByText(t("finance.errors.stale_version"))).toBeInTheDocument();
  });
});
