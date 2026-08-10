// Тестҳои ГЕЙТ: оё саҳифа бе иҷозат дархости бемаъно мефиристад?

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  apiError,
  makeAttendanceAnalytics,
  makeCompliance,
  makeHours,
  makeLeave,
  makeReportCatalog,
  makeSummary,
  makeWorkforceClient,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../features/workforce/insights/__tests__/_support";
import WorkforceDashboardPage from "../page";
import WorkforceReportsPage from "../reports/page";
import WorkforceAnalyticsPage from "../analytics/page";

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
): TestWorkforceHttp {
  const { client: stub, http } = makeWorkforceClient(handlers);
  auth.state = makeAuthState({
    client: stub as unknown as ClientStub,
    permissions,
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce");
  auth.state = null;
});

describe("гейти `workforce.view`", () => {
  it("бе иҷозат dashboard ҳеҷ дархост намефиристад ва сабабро ном мебарад", async () => {
    const http = client({ [PATHS.summary]: () => makeSummary() }, []);
    renderWithLocale(<WorkforceDashboardPage />);

    expect(await screen.findByText(t("workforce.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("workforce.view")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });

  it("бо `view`, вале бе `view_analytics` бахшҳои рақамӣ дархост намефиристанд", async () => {
    const http = client({ [PATHS.summary]: () => makeSummary() }, ["workforce.view"]);
    renderWithLocale(<WorkforceDashboardPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.common.moduleName") });
    // Иҷозати лозима ошкоро номбар мешавад…
    expect(await screen.findByText("workforce.view_analytics")).toBeInTheDocument();
    // …ва ҳатто як дархости analytics ҳам нарафтааст.
    expect(http.requests).toHaveLength(0);
  });
});

describe("гейти `workforce.view_analytics` (саҳифаи analytics)", () => {
  it("бе иҷозат ҳеҷ дархост намеравад", async () => {
    resetNavigation("/workforce/analytics");
    const http = client({ [PATHS.summary]: () => makeSummary() }, ["workforce.view"]);
    renderWithLocale(<WorkforceAnalyticsPage />);

    expect(await screen.findByText(t("workforce.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("workforce.view_analytics")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});

describe("гейти `workforce.export` (каталог ҳам ҳамон иҷозатро мехоҳад)", () => {
  it("бе иҷозат ҳатто дархости каталог намеравад", async () => {
    resetNavigation("/workforce/reports");
    const http = client({ [PATHS.reports]: () => makeReportCatalog() }, ["workforce.view"]);
    renderWithLocale(<WorkforceReportsPage />);

    expect(await screen.findByText(t("workforce.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText("workforce.export")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});

describe("403-и СЕРВЕР (гейти UI кофӣ нест)", () => {
  it("иҷозати UI ҳаст, вале сервер рад мекунад — паём ва request_id меоянд", async () => {
    client(
      {
        [PATHS.summary]: () => {
          throw apiError(403, "permission_denied", {
            required_permission: "workforce.view_analytics",
          });
        },
        [PATHS.attendance]: () => makeAttendanceAnalytics(),
        [PATHS.hours]: () => makeHours(),
        [PATHS.compliance]: () => makeCompliance(),
        [PATHS.leave]: () => makeLeave(),
      },
      ["workforce.view", "workforce.view_analytics"]
    );
    renderWithLocale(<WorkforceDashboardPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.common.moduleName") });
    expect(await screen.findByText(t("workforce.errors.permission_denied"))).toBeInTheDocument();
    expect(screen.getByText(/req-test-1/)).toBeInTheDocument();
    // Бахши шикаста бахши дигарро намешиканад.
    expect(
      await screen.findByRole("heading", { level: 2, name: t("workforce.attendance.today") })
    ).toBeInTheDocument();
  });
});
