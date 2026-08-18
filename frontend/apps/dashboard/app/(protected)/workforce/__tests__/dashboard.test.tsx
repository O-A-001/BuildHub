// Тестҳои `/workforce`: рақамҳо АЙНАН аз сервер ва ҳар корт бо ПАЙВАНД.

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
  makeAttendanceAnalytics,
  makeCompliance,
  makeHours,
  makeLeave,
  makeSummary,
  makeWorkforceClient,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../features/workforce/insights/__tests__/_support";
import WorkforceDashboardPage from "../page";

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
    [PATHS.summary]: () => makeSummary(),
    [PATHS.attendance]: () => makeAttendanceAnalytics(),
    [PATHS.hours]: () => makeHours(),
    [PATHS.compliance]: () => makeCompliance(),
    [PATHS.leave]: () => makeLeave(),
    ...options.handlers,
  };
  const { client, http } = makeWorkforceClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view", "workforce.view_analytics"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce");
  auth.state = null;
});

describe("рақамҳои dashboard", () => {
  it("ҷамъбаст АЙНАН аз сервер render мешавад", async () => {
    setup();
    renderWithLocale(<WorkforceDashboardPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.common.moduleName") });

    // on_site_now=17, active_workers=42, active_teams=5, active_contractors=4.
    expect(await screen.findByText("17")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getAllByText("5").length).toBeGreaterThan(0);
    expect(screen.getAllByText("4").length).toBeGreaterThan(0);
  });

  it("натиҷаи КЭШШУДА ошкоро эълон мешавад", async () => {
    setup({ handlers: { [PATHS.summary]: () => makeSummary({ cached: true }) } });
    renderWithLocale(<WorkforceDashboardPage />);

    // Матн қавс дорад — ба ҷои RegExp мутобиқати substring.
    expect(
      await screen.findByText((content) => content.includes(t("workforce.analytics.cached")))
    ).toBeInTheDocument();
  });

  it("кортҳои ҷамъбаст ба рӯйхатҳои мувофиқ пайванд доранд", async () => {
    setup();
    renderWithLocale(<WorkforceDashboardPage />);

    const workers = await screen.findByRole("link", {
      name: new RegExp(t("workforce.analytics.activeWorkers")),
    });
    expect(workers).toHaveAttribute("href", "/workforce/workers");

    const onSite = screen.getByRole("link", {
      name: new RegExp(t("workforce.analytics.onSiteNow")),
    });
    expect(onSite).toHaveAttribute("href", "/workforce/attendance");
  });

  it("ҳозирии имрӯз бо ҳамаи буришҳо ва пайвандҳо меояд", async () => {
    setup();
    renderWithLocale(<WorkforceDashboardPage />);

    await screen.findByRole("heading", { level: 2, name: t("workforce.attendance.today") });

    // scheduled=40, present=31, late=4, absent=2, missing_checkout=6.
    expect(await screen.findByText("40")).toBeInTheDocument();
    expect(screen.getByText("31")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();

    const late = screen.getByRole("link", {
      name: new RegExp(t("workforce.attendanceStatus.late")),
    });
    expect(late).toHaveAttribute("href", "/workforce/attendance");
  });

  it("огоҳии «ду манбаи соат ҷамъ намешаванд» доимо дида мешавад", async () => {
    setup();
    renderWithLocale(<WorkforceDashboardPage />);

    expect(await screen.findByText(t("workforce.analytics.neverSum"))).toBeInTheDocument();
  });

  it("мутобиқат: сертификатҳои мӯҳлаташон гузашта бо пайванд ба тахассус", async () => {
    setup();
    renderWithLocale(<WorkforceDashboardPage />);

    await screen.findByRole("heading", { level: 2, name: t("workforce.analytics.compliance") });

    const expired = await screen.findAllByRole("link", {
      name: new RegExp(t("workforce.certificationStatus.expired")),
    });
    // Роҳ АЙНАН навишта шудааст, на аз `workforceRoutes` хонда мешавад: агар
    // тест ҳамон доимиро мехонд, вай тавтология мешуд ва тағйири нодурусти
    // доимӣ сабз мемонд. Худи МАВҶУДИЯТИ саҳифа дар
    // `features/__tests__/route-constants.test.ts` санҷида мешавад.
    expect(expired[0]).toHaveAttribute("href", "/workforce/certifications");

    // Корти «ба қарибӣ мегузарад» буриши ХУДРО мекушояд, на рӯйхати пурра.
    const expiring = await screen.findAllByRole("link", {
      name: new RegExp(t("workforce.certificationStatus.expiring_soon")),
    });
    expect(expiring[0]).toHaveAttribute("href", "/workforce/certifications/expiring");
  });

  it("рухсатиҳои дар интизори тасдиқ ба /workforce/leave пайванд доранд", async () => {
    setup();
    renderWithLocale(<WorkforceDashboardPage />);

    const pending = await screen.findByRole("link", {
      name: new RegExp(t("workforce.analytics.leavePending")),
    });
    expect(pending).toHaveAttribute("href", "/workforce/leave");
  });

  it("пайвандҳои бахшҳои insights дар сарлавҳа ҳастанд", async () => {
    setup();
    renderWithLocale(<WorkforceDashboardPage />);

    await screen.findByRole("heading", { level: 1, name: t("workforce.common.moduleName") });

    expect(
      screen.getByRole("link", { name: t("workforce.common.nav.analytics") })
    ).toHaveAttribute("href", "/workforce/analytics");
    expect(screen.getByRole("link", { name: t("workforce.common.nav.reports") })).toHaveAttribute(
      "href",
      "/workforce/reports"
    );
    expect(screen.getByRole("link", { name: t("workforce.siteAccess.title") })).toHaveAttribute(
      "href",
      "/workforce/access"
    );
    expect(screen.getByRole("link", { name: t("nav.settings") })).toHaveAttribute(
      "href",
      "/workforce/settings"
    );
  });
});
