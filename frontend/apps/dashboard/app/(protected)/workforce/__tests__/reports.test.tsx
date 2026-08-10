// Тестҳои `/workforce/reports`: каталог + истиноди боркашӣ аз api-client.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  makeReportCatalog,
  makeWorkforceClient,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../features/workforce/insights/__tests__/_support";
import WorkforceReportsPage from "../reports/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(
  options: {
    permissions?: readonly string[];
    handlers?: Record<string, RouteHandler>;
  } = {}
): TestWorkforceHttp {
  const handlers: Record<string, RouteHandler> = {
    [PATHS.reports]: () => makeReportCatalog(),
    ...options.handlers,
  };
  const { client, http } = makeWorkforceClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view", "workforce.export"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/reports");
  auth.state = null;
});

describe("каталоги ҳисоботҳо", () => {
  it("ҳар ҳисобот бо номи тарҷумашуда ва сутунҳояш render мешавад", async () => {
    setup();
    renderWithLocale(<WorkforceReportsPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.reports.title") });

    expect(
      await screen.findByRole("heading", { name: t("workforce.reportSlug.workers") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: t("workforce.reportSlug.certification_expiry") })
    ).toBeInTheDocument();
    // Сутунҳо аз каталоги сервер.
    expect(screen.getByText("worker_number, full_name, status")).toBeInTheDocument();
  });

  it("истиноди боркашӣ роҳи api-client + формати интихобшударо дорад", async () => {
    setup();
    renderWithLocale(<WorkforceReportsPage />);
    await screen.findByRole("heading", { level: 1, name: t("workforce.reports.title") });

    const links = await screen.findAllByRole("link", {
      name: new RegExp(t("workforce.common.action.download")),
    });
    const workers = links.find((link) => link.getAttribute("data-slug") === "workers");
    expect(workers?.getAttribute("href")).toContain("/workforce/reports/workers/?format=csv");
    expect(workers).toHaveAttribute("download");
  });

  it("ивази формат ба xlsx истинодро нав мекунад", async () => {
    setup();
    renderWithLocale(<WorkforceReportsPage />);
    await screen.findByRole("heading", { level: 1, name: t("workforce.reports.title") });

    fireEvent.change(screen.getByLabelText(t("workforce.reports.format")), {
      target: { value: "xlsx" },
    });

    const links = await screen.findAllByRole("link", {
      name: new RegExp(t("workforce.reportFormat.xlsx")),
    });
    expect(links[0]?.getAttribute("href")).toContain("format=xlsx");
  });

  it("ҳушдорҳои иҷозат ва PII-и маскшуда доимо дида мешаванд", async () => {
    setup();
    renderWithLocale(<WorkforceReportsPage />);
    await screen.findByRole("heading", { level: 1, name: t("workforce.reports.title") });

    expect(screen.getByText(t("workforce.reports.exportPermission"))).toBeInTheDocument();
    expect(screen.getByText(t("workforce.reports.piiMasked"))).toBeInTheDocument();
  });
});
