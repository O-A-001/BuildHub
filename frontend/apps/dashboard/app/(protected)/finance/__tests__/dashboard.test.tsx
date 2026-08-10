// Тестҳои `/finance`: рақамҳо АЙНАН аз сервер ва панели огоҳиҳо.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  makeAlert,
  makeAlerts,
  makeFinanceClient,
  makePortfolio,
  makeProjectRow,
  makeTotals,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../features/finance/insights/__tests__/_support";
import FinanceDashboardPage from "../page";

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
    [PATHS.portfolio]: () => makePortfolio(),
    [PATHS.alerts]: () => makeAlerts(),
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
  resetNavigation("/finance");
  auth.state = null;
});

describe("рақамҳои портфел", () => {
  it("ҷамъҳо АЙНАН аз сервер render мешаванд", async () => {
    setup();
    renderWithLocale(<FinanceDashboardPage />);

    await screen.findByRole("heading", { level: 1, name: t("finance.analytics.title") });

    // Ҳар рақам сатри серверист — ҳеҷ ҷамъбасти клиентӣ.
    expect(screen.getAllByText("1100000.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("600000.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("450000.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1150000.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("-50000.00").length).toBeGreaterThan(0);
  });

  it("ҳушдори «ҷамъи умумӣ нест» ҳамеша дида мешавад", async () => {
    setup();
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.analytics.title") });

    // Чор ченак ҳеҷ гоҳ ҷамъ намешаванд — паём ошкоро аст.
    expect(screen.getAllByText(t("finance.common.term.noGrandTotal")).length).toBeGreaterThan(0);
  });

  it("натиҷаи КЭШШУДА ошкоро эълон мешавад", async () => {
    setup({ handlers: { [PATHS.portfolio]: () => makePortfolio({ cached: true }) } });
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.analytics.title") });

    expect(screen.getByText(new RegExp(t("finance.common.cachedResult")))).toBeInTheDocument();
  });

  it("лаҳзаи ҳисоб нишон дода мешавад — рақам бе он исботнопазир аст", async () => {
    setup();
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.analytics.title") });

    expect(screen.getByText(/2026-08-09T12:00:00Z/)).toBeInTheDocument();
  });

  it("`at_risk`-и сервер нишонаи МАТНӢ мегирад, на танҳо ранг", async () => {
    setup();
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.analytics.title") });

    expect(screen.getAllByText(t("finance.common.term.atRisk")).length).toBeGreaterThan(0);
  });

  it("лоиҳаи бе хатар нишонаи «дар хатар» намегирад", async () => {
    setup({
      handlers: {
        [PATHS.portfolio]: () =>
          makePortfolio({
            projects: [makeProjectRow({ at_risk: false, vac: "10000.00" })],
            totals: makeTotals({ projects_at_risk: 0, vac: "10000.00" }),
          }),
      },
    });
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.analytics.title") });

    // Сарлавҳаи сутун ҳамон матнро дорад, бинобар ин худи НИШОНА ҷустуҷӯ
    // мешавад: танҳо он `title`-и шарҳро мегирад.
    const table = screen.getByRole("table", { name: t("finance.analytics.portfolio") });
    expect(within(table).queryByTitle(t("finance.common.term.atRiskHint"))).toBeNull();
  });

  it("лоиҳа ба саҳифаи пешбинии худаш истинод дорад", async () => {
    setup();
    renderWithLocale(<FinanceDashboardPage />);

    const link = await screen.findByRole("link", { name: "Бинои Сомон" });
    expect(link).toHaveAttribute("href", "/finance/projects/prj-1/forecast");
  });
});

describe("панели огоҳиҳо", () => {
  it("ҳамаи нӯҳ код ҳамеша дида мешаванд — сифр низ маълумот аст", async () => {
    setup();
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.alerts.title") });

    expect(screen.getByText(`${t("finance.alertCode.budget_overrun")}: 1`)).toBeInTheDocument();
    expect(screen.getByText(`${t("finance.alertCode.high_variance")}: 0`)).toBeInTheDocument();
    expect(
      screen.getByText(`${t("finance.alertCode.contract_nearing_limit")}: 0`)
    ).toBeInTheDocument();
  });

  it("огоҳӣ майдонҳои муҳимашро бо номи тарҷумашуда нишон медиҳад", async () => {
    setup();
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.alerts.title") });

    expect(screen.getByText("113.64%")).toBeInTheDocument();
    expect(screen.getAllByText(t("finance.alerts.usagePercent")).length).toBeGreaterThan(0);
  });

  it("ҳар огоҳӣ ба рӯйхати мувофиқ пайванд дорад", async () => {
    setup({
      handlers: {
        [PATHS.alerts]: () =>
          makeAlerts({
            alerts: [
              makeAlert({
                code: "overdue_invoice",
                severity: "critical",
                invoice_id: "inv-7",
                number: "INV-7",
                due_date: "2026-07-01",
                days_overdue: 39,
                outstanding: "1200.00",
              }),
            ],
          }),
      },
    });
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.alerts.title") });

    const link = screen.getByRole("link", { name: t("common.view") });
    expect(link).toHaveAttribute("href", "/finance/invoices/inv-7");
    expect(screen.getByText("39")).toBeInTheDocument();
  });

  it("бадтарин аввал: `critical` пеш аз `info` меистад", async () => {
    setup({
      handlers: {
        [PATHS.alerts]: () =>
          makeAlerts({
            alerts: [
              makeAlert({ code: "unallocated_cost", severity: "info", unallocated: "10.00" }),
              makeAlert({ code: "budget_overrun", severity: "critical" }),
            ],
          }),
      },
    });
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.alerts.title") });

    const rendered = screen.getAllByRole("listitem");
    const texts = rendered.map((node) => node.textContent ?? "");
    const criticalAt = texts.findIndex((text) =>
      text.includes(t("finance.alertCode.budget_overrun"))
    );
    const infoAt = texts.findIndex((text) =>
      text.includes(t("finance.alertCode.unallocated_cost"))
    );
    expect(criticalAt).toBeGreaterThanOrEqual(0);
    expect(criticalAt).toBeLessThan(infoAt);
  });

  it("набудани огоҳӣ ҳолати ХОЛӢ медиҳад, на ҷадвали холӣ", async () => {
    setup({ handlers: { [PATHS.alerts]: () => makeAlerts({ alerts: [], count: 0 }) } });
    renderWithLocale(<FinanceDashboardPage />);
    await screen.findByRole("heading", { level: 2, name: t("finance.alerts.title") });

    expect(screen.getByText(t("finance.alerts.emptyTitle"))).toBeInTheDocument();
  });
});
