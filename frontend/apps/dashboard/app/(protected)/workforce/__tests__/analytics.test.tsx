// Тестҳои `/workforce/analytics`: ҳар 9 endpoint даъват мешавад ва рақамҳо
// АЙНАН аз сервер render мешаванд.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  ANALYTICS_PATHS,
  PATHS,
  apiError,
  makeAttendanceAnalytics,
  makeCompliance,
  makeContractorsAnalytics,
  makeHours,
  makeLeave,
  makeProductivity,
  makeProjectsAnalytics,
  makeSummary,
  makeTrades,
  makeWorkforceClient,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../features/workforce/insights/__tests__/_support";
import WorkforceAnalyticsPage from "../analytics/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function defaultHandlers(): Record<string, RouteHandler> {
  return {
    [PATHS.summary]: () => makeSummary(),
    [PATHS.attendance]: () => makeAttendanceAnalytics(),
    [PATHS.hours]: () => makeHours(),
    [PATHS.projects]: () => makeProjectsAnalytics(),
    [PATHS.trades]: () => makeTrades(),
    [PATHS.contractors]: () => makeContractorsAnalytics(),
    [PATHS.compliance]: () => makeCompliance(),
    [PATHS.productivity]: () => makeProductivity(),
    [PATHS.leave]: () => makeLeave(),
  };
}

function setup(overrides: Record<string, RouteHandler> = {}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({ ...defaultHandlers(), ...overrides });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["workforce.view", "workforce.view_analytics", "workforce.export"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/analytics");
  auth.state = null;
});

describe("нӯҳ endpoint-и analytics", () => {
  it("ҳар 9 роҳ маҳз як маротиба даъват мешавад", async () => {
    const http = setup();
    renderWithLocale(<WorkforceAnalyticsPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.analytics.title") });
    await screen.findByRole("heading", { level: 2, name: t("workforce.analytics.leave") });
    await screen.findByText("Пудратчии Ватан");

    for (const path of ANALYTICS_PATHS) {
      expect(http.countOf(path)).toBe(1);
    }
  });

  it("ҷадвали лоиҳаҳо рақамҳои серверро айнан нишон медиҳад", async () => {
    setup();
    renderWithLocale(<WorkforceAnalyticsPage />);

    const table = await screen.findByRole("table", { name: t("workforce.analytics.projects") });
    expect(table).toBeInTheDocument();
    // roster=25, worked_minutes=54000 — ҳеҷ ҷамъбасти клиентӣ.
    expect(screen.getAllByText("25").length).toBeGreaterThan(0);
    expect(screen.getAllByText("54000").length).toBeGreaterThan(0);
  });

  it("маҳсулнокӣ: воҳидҳои омехта сабаби ошкоро мегиранд, на сифри бардурӯғ", async () => {
    setup();
    renderWithLocale(<WorkforceAnalyticsPage />);

    await screen.findByRole("heading", { level: 2, name: t("workforce.analytics.productivity") });

    // Сатри Decimal АЙНАН аз сервер.
    expect(await screen.findByText("448.13")).toBeInTheDocument();
    expect(screen.getByText(t("workforce.analytics.mixedUnits"))).toBeInTheDocument();
    // Ҳушдори «рейтинги фардӣ нест» доимист.
    expect(screen.getByText(t("workforce.analytics.noIndividualRating"))).toBeInTheDocument();
  });

  it("хатои як бахш бахшҳои дигарро намешиканад", async () => {
    setup({
      [PATHS.trades]: () => {
        throw apiError(500, "internal_error");
      },
    });
    renderWithLocale(<WorkforceAnalyticsPage />);

    // Бахши вайроншуда паём ва request_id медиҳад…
    expect(await screen.findByText(t("workforce.errors.internal_error"))).toBeInTheDocument();
    expect(screen.getByText(/req-test-1/)).toBeInTheDocument();
    // …вале пудратчиён ҳамоно render мешаванд.
    expect(await screen.findByText("Пудратчии Ватан")).toBeInTheDocument();
  });

  it("буриши ҳозирӣ ҳар статусро бо нишонаи тарҷумашуда медиҳад", async () => {
    setup();
    renderWithLocale(<WorkforceAnalyticsPage />);

    await screen.findByRole("heading", { level: 2, name: t("workforce.analytics.attendance") });
    expect(
      await screen.findByText(`${t("workforce.attendanceStatus.missing_checkout")}: 6`)
    ).toBeInTheDocument();
  });
});
