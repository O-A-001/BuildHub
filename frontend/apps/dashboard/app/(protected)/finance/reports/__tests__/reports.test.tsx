// Тестҳои `/finance/reports`: каталог, интихоби формат ва иҷозати ҶУДОи
// `finance.export`.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  makeFinanceClient,
  makeReportCatalog,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/insights/__tests__/_support";
import FinanceReportsPage from "../page";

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
    [PATHS.reports]: () => makeReportCatalog(),
    ...options.handlers,
  };
  const { client, http } = makeFinanceClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view", "finance.export"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/reports");
  auth.state = null;
});

describe("иҷозати ҶУДОи содирот", () => {
  it("бе `finance.export` саҳифа гейт мешавад ва ҳатто дархост намеравад", async () => {
    // Худи КАТАЛОГ низ `finance.export`-ро талаб мекунад, на танҳо боркашӣ.
    const http = setup({ permissions: ["finance.view"] });
    renderWithLocale(<FinanceReportsPage />);

    expect(await screen.findByText(t("finance.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("finance.export")).toBeInTheDocument();
    expect(http.countOf(PATHS.reports)).toBe(0);
  });

  it("бо `finance.export` каталог бор мешавад", async () => {
    const http = setup();
    renderWithLocale(<FinanceReportsPage />);

    await screen.findByRole("heading", { level: 1, name: t("finance.reports.title") });
    expect(http.countOf(PATHS.reports)).toBe(1);
  });
});

describe("каталог", () => {
  it("ҳар ҳисобот бо номи ТАРҶУМАШУДА ва сутунҳояш меояд", async () => {
    setup();
    renderWithLocale(<FinanceReportsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.reports.title") });

    expect(
      screen.getByRole("heading", { level: 2, name: t("finance.reportSlug.project_budget") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: t("finance.reportSlug.cost_report") })
    ).toBeInTheDocument();
    expect(screen.getByText("date, cost_code, amount")).toBeInTheDocument();
  });

  it("огоҳиҳои иҷозат ва аудит ҳамеша дида мешаванд", async () => {
    setup();
    renderWithLocale(<FinanceReportsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.reports.title") });

    expect(screen.getByText(t("finance.reports.permissionHint"))).toBeInTheDocument();
    expect(screen.getByText(t("finance.reports.auditHint"))).toBeInTheDocument();
  });

  it("каталоги холӣ ҳолати ХОЛӢ медиҳад", async () => {
    setup({ handlers: { [PATHS.reports]: () => makeReportCatalog({ reports: [] }) } });
    renderWithLocale(<FinanceReportsPage />);

    expect(await screen.findByText(t("finance.reports.emptyTitle"))).toBeInTheDocument();
  });
});

/**
 * Танҳо истинодҳои БОРКАШӢ.
 *
 * Сарлавҳаи саҳифа истиноди «бозгашт» дорад ва он дар `getAllByRole("link")`
 * аввал меафтод — тест роҳи `/finance`-ро месанҷид, на файлро.
 */
function downloadLinks(): HTMLElement[] {
  return screen.getAllByRole("link", { name: new RegExp(t("common.download")) });
}

describe("истиноди боркашӣ", () => {
  it("роҳ аз api-client меояд ва формати интихобшударо дорад", async () => {
    setup();
    renderWithLocale(<FinanceReportsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.reports.title") });

    const link = downloadLinks()[0];
    expect(link?.getAttribute("href")).toContain("/finance/reports/project_budget/");
    expect(link?.getAttribute("href")).toContain("format=csv");
    expect(link).toHaveAttribute("download");
  });

  it("тағйири формат ҳамаи истинодҳоро нав мекунад", async () => {
    setup();
    renderWithLocale(<FinanceReportsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.reports.title") });

    fireEvent.change(screen.getByLabelText(t("finance.reports.format")), {
      target: { value: "xlsx" },
    });

    const links = downloadLinks();
    for (const link of links) {
      expect(link.getAttribute("href")).toContain("format=xlsx");
    }
  });

  it("филтрҳои таҳлил ба роҳи боркашӣ мераванд", async () => {
    resetNavigation("/finance/reports?project=prj-1&date_from=2026-01-01");
    setup();
    renderWithLocale(<FinanceReportsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.reports.title") });

    const href = downloadLinks()[0]?.getAttribute("href") ?? "";
    expect(href).toContain("project=prj-1");
    expect(href).toContain("date_from=2026-01-01");
  });

  it("филтри ХОЛӢ ба роҳ намеравад", async () => {
    setup();
    renderWithLocale(<FinanceReportsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.reports.title") });

    const href = downloadLinks()[0]?.getAttribute("href") ?? "";
    expect(href).not.toContain("project=");
    expect(href).not.toContain("date_from=");
  });
});
