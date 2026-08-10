// Тестҳои `/finance/projects/[projectId]/cash-flow`: се рақами моҳона,
// пардохти МАНФӢ ва ҳадди сахти моҳҳо.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { MAX_CASH_FLOW_MONTHS } from "@buildhub/types/src/finance";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  apiError,
  makeCashFlow,
  makeFinanceClient,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/insights/__tests__/_support";
import FinanceCashFlowPage from "../[projectId]/cash-flow/page";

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
} = {}): TestFinanceHttp {
  const handlers: Record<string, RouteHandler> = {
    [PATHS.cashFlow("prj-1")]: () => makeCashFlow(),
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
  resetNavigation("/finance/projects/prj-1/cash-flow");
  setTestParams({ projectId: "prj-1" });
  auth.state = null;
});

describe("ҷадвали моҳона", () => {
  it("се рақами ҶУДОи ҳар моҳ render мешаванд", async () => {
    setup();
    renderWithLocale(<FinanceCashFlowPage />);

    await screen.findByRole("heading", { level: 1, name: t("finance.cashFlow.title") });
    const table = screen.getByRole("table", { name: t("finance.cashFlow.title") });

    // Ҳарду моҳ ҳамон нақша доранд, бинобар ин `getAllByText`.
    expect(within(table).getAllByText("120000.00").length).toBe(2); // planned
    expect(within(table).getByText("95000.00")).toBeInTheDocument(); // actual paid
    expect(within(table).getAllByText("110000.00").length).toBe(2); // forecast
  });

  it("пардохти МАНФӢ ҳамон тавр нишон дода мешавад (сторно)", async () => {
    setup();
    renderWithLocale(<FinanceCashFlowPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.cashFlow.title") });

    const table = screen.getByRole("table", { name: t("finance.cashFlow.title") });
    expect(within(table).getByText("-5000.00")).toBeInTheDocument();
    expect(screen.getByText(t("finance.cashFlow.actualPaidHint"))).toBeInTheDocument();
  });

  it("саҳифа ошкоро мегӯяд, ки ТАНҲО хониш аст", async () => {
    setup();
    renderWithLocale(<FinanceCashFlowPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.cashFlow.title") });

    expect(screen.getByText(t("finance.cashFlow.readOnlyHint"))).toBeInTheDocument();
  });

  it("ҷадвали холӣ ҳолати ХОЛӢ медиҳад", async () => {
    setup({ handlers: { [PATHS.cashFlow("prj-1")]: () => makeCashFlow({ rows: [] }) } });
    renderWithLocale(<FinanceCashFlowPage />);

    expect(await screen.findByText(t("finance.cashFlow.emptyTitle"))).toBeInTheDocument();
  });
});

describe("шумораи моҳҳо", () => {
  it("дархости аввал бо ҳадди пешфарз меравад", async () => {
    const http = setup();
    renderWithLocale(<FinanceCashFlowPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.cashFlow.title") });

    expect(http.last(PATHS.cashFlow("prj-1"))?.params?.months).toBe(12);
  });

  it("тағйири шумора дархости НАВ мефиристад", async () => {
    const http = setup();
    renderWithLocale(<FinanceCashFlowPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.cashFlow.title") });

    fireEvent.change(screen.getByLabelText(t("finance.cashFlow.months")), {
      target: { value: "6" },
    });

    await waitFor(() => {
      expect(http.last(PATHS.cashFlow("prj-1"))?.params?.months).toBe(6);
    });
  });

  it("аз ҳадди САХТ гузаштан имконнопазир аст — сервер 400 медод", async () => {
    const http = setup();
    renderWithLocale(<FinanceCashFlowPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.cashFlow.title") });

    fireEvent.change(screen.getByLabelText(t("finance.cashFlow.months")), {
      target: { value: "999" },
    });

    await waitFor(() => {
      expect(http.last(PATHS.cashFlow("prj-1"))?.params?.months).toBe(MAX_CASH_FLOW_MONTHS);
    });
  });
});

describe("диаграмма", () => {
  it("диаграмма аз дарахти дастрасӣ хориҷ аст — ҷадвал манбаи РАСМӢ мемонад", async () => {
    setup();
    renderWithLocale(<FinanceCashFlowPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.cashFlow.title") });

    const charts = document.querySelectorAll("svg[aria-hidden='true']");
    expect(charts.length).toBeGreaterThan(0);
    for (const chart of charts) {
      expect(chart.getAttribute("aria-hidden")).toBe("true");
    }
  });
});

describe("ҳолатҳои хато", () => {
  it("403 ҳолати «дастрасӣ манъ»-ро бо иҷозати лозимӣ медиҳад", async () => {
    setup({
      handlers: {
        [PATHS.cashFlow("prj-1")]: () => {
          throw apiError(403, "permission_denied", { required_permission: "finance.view" });
        },
      },
    });
    renderWithLocale(<FinanceCashFlowPage />);

    expect(await screen.findByText(t("finance.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("finance.view")).toBeInTheDocument();
    expect(screen.getByText(/req-test-1/)).toBeInTheDocument();
  });
});
