// Саҳифаи «Асосӣ» — ЯК дархост ва ҳеҷ калиди дохилӣ (Phase 9.9).
//
// Даъвоҳои муҳим:
//   * саҳифа МАҲЗ ЯК дархост мекунад (`GET /portal/dashboard/`) — на ҳафттоӣ
//     ва на се дархости шумориши муроҷиатҳо;
//   * ҳеҷ калиди ДОХИЛӢ (`margin`, `budget`, `cost`, `supplier`,
//     `contractor`, `worker`, `internal_note`, `lead_score`) дар DOM нест —
//     ҳамон рӯйхати `FORBIDDEN_DASHBOARD_KEYS`-и backend (§75);
//   * ҳолати ХОМи қабул (`ready_for_acceptance`) ба экран намебарояд (§96);
//   * ҳамаи рақамҳо аз СЕРВЕР меоянд — саҳифа ҳеҷ ҷамъро худаш намебарорад.

import React from "react";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import DashboardPage from "../../(portal)/dashboard/page";
import { resetNavigation } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import { fakeDashboard, fakeMe, moneyText, renderPortal } from "./_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

const DASHBOARD_PATH = "/portal/dashboard/";

/** Калидҳои ДОХИЛӢ — рӯйхати `FORBIDDEN_DASHBOARD_KEYS`-и backend. */
const FORBIDDEN_KEYS = [
  "margin",
  "budget",
  "cost",
  "supplier",
  "contractor",
  "worker",
  "internal_note",
  "lead_score",
];

/** Ҳолатҳои ХОМи домен, ки ҳеҷ гоҳ ба экран намебароянд. */
const RAW_CODES = ["ready_for_acceptance", "handover_pending", "buyer", "contract"];

describe("dashboard page", () => {
  beforeEach(() => {
    resetNavigation("/dashboard");
  });

  it("loads the whole page with a single request", async () => {
    const installed = installFetch({
      ...SESSION,
      [DASHBOARD_PATH]: { status: 200, body: fakeDashboard() },
    });
    renderPortal(<DashboardPage />);

    await screen.findByRole("heading", { name: t("customerPortal.dashboard.card.units") });

    const dashboardCalls = installed.calls.filter((row) => row.url.includes(DASHBOARD_PATH));
    expect(dashboardCalls).toHaveLength(1);
    // Роҳҳои мавҷи пешин дигар даъват НАМЕШАВАНД.
    for (const legacy of [
      "/portal/balance/",
      "/portal/contracts/",
      "/portal/documents/",
      "/portal/progress/",
      "/portal/requests/",
    ]) {
      expect(installed.calls.some((row) => row.url.includes(legacy)), legacy).toBe(false);
    }
  });

  it("shows every §93 card with the numbers the server sent", async () => {
    installFetch({ ...SESSION, [DASHBOARD_PATH]: { status: 200, body: fakeDashboard() } });
    renderPortal(<DashboardPage />);

    // Квартираи ман
    expect(
      await screen.findByRole("heading", { name: t("customerPortal.dashboard.card.units") })
    ).toBeInTheDocument();
    expect(screen.getByText("Сафед Дара — 12")).toBeInTheDocument();

    // Пардохтшуда / Боқимонда / Мӯҳлат гузашт — айнан сатрҳои сервер.
    expect(screen.getByText(moneyText("tg", "70000.00", "TJS"))).toBeInTheDocument();
    expect(screen.getByText(moneyText("tg", "180000.00", "TJS"))).toBeInTheDocument();
    expect(screen.getByText(moneyText("tg", "5000.00", "TJS"))).toBeInTheDocument();

    // Рафти сохтмон
    expect(screen.getByText("Августи 2026")).toBeInTheDocument();
    // Ҳуҷҷати нав
    expect(screen.getByText("Шартномаи хариду фурӯш")).toBeInTheDocument();
    // Дархостҳои кушода — рақами СЕРВЕР
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(
      screen.getByText(`${t("customerPortal.dashboard.requests.unread")}: 1`)
    ).toBeInTheDocument();
    // Ҳолати қабул
    expect(screen.getByText(t("customerPortal.dashboard.acceptance.ready"))).toBeInTheDocument();
  });

  it("leaks no internal key and no raw enum into the DOM", async () => {
    installFetch({ ...SESSION, [DASHBOARD_PATH]: { status: 200, body: fakeDashboard() } });
    renderPortal(<DashboardPage />);

    await screen.findByRole("heading", { name: t("customerPortal.dashboard.card.units") });

    const text = document.body.textContent ?? "";
    for (const key of FORBIDDEN_KEYS) {
      expect(text, key).not.toContain(key);
    }
    for (const raw of RAW_CODES) {
      expect(text, raw).not.toContain(raw);
    }
    expect(text).not.toContain("customerPortal.");
  });

  it("says the handover has not started instead of inventing a status", async () => {
    installFetch({
      ...SESSION,
      [DASHBOARD_PATH]: {
        status: 200,
        body: fakeDashboard({
          handover: {
            id: null,
            status: null,
            readiness: false,
            appointment: null,
            blockers_count: 0,
          },
        }),
      },
    });
    renderPortal(<DashboardPage />);

    expect(
      await screen.findByText(t("customerPortal.dashboard.acceptance.empty"))
    ).toBeInTheDocument();
    expect(
      screen.queryByText(t("customerPortal.dashboard.acceptance.notReady"))
    ).not.toBeInTheDocument();
  });

  it("writes a sentence when the whole page fails, not seven empty cards", async () => {
    installFetch({ ...SESSION, [DASHBOARD_PATH]: apiError(403, "customer_portal_disabled") });
    renderPortal(<DashboardPage />);

    expect(
      await screen.findByText(t("customerPortal.errors.customer_portal_disabled"))
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("customerPortal.common.action.retry") })
    ).toBeInTheDocument();
    // Ҳеҷ корти нимхолӣ намемонад.
    expect(
      screen.queryByRole("heading", { name: t("customerPortal.dashboard.card.units") })
    ).not.toBeInTheDocument();
  });

  it("explains an empty case without printing a zero", async () => {
    installFetch({
      ...SESSION,
      [DASHBOARD_PATH]: {
        status: 200,
        body: fakeDashboard({
          property: { primary: null, items: [], count: 0 },
          requests: { open_count: 0, unread_count: 0 },
          progress: { overall_percent: null, latest_update: null },
          documents: { recent: [], requires_action_count: 0 },
        }),
      },
    });
    renderPortal(<DashboardPage />);

    expect(await screen.findByText(t("customerPortal.dashboard.units.empty"))).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.dashboard.requests.empty"))).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.dashboard.progress.empty"))).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.dashboard.documents.empty"))).toBeInTheDocument();
    // «Ҷавобҳои нахондашуда: 0» умуман навишта намешавад.
    expect(
      screen.queryByText(`${t("customerPortal.dashboard.requests.unread")}: 0`)
    ).not.toBeInTheDocument();
  });

  it("links to the handover section, not to the removed /acceptance route", async () => {
    installFetch({ ...SESSION, [DASHBOARD_PATH]: { status: 200, body: fakeDashboard() } });
    renderPortal(<DashboardPage />);

    expect(
      await screen.findByRole("link", { name: t("customerPortal.dashboard.acceptance.link") })
    ).toHaveAttribute("href", "/handover");
  });
});
