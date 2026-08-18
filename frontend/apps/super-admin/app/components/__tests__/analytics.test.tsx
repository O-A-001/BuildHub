// Саҳифаи «Аналитика» (Phase 17 — васли ЯТИМИ `GET /platform/analytics/`).
//
// *** ЧИ ИН ФАЙЛ ҚУЛФ МЕКУНАД ***
// 1. Саҳифа ВОҚЕАН ба `/platform/analytics/` мезанад — то ин мавҷ ҳеҷ файли
//    мизоҷ ин роҳро намедонист ва `grep analytics` дар апп сифр медод;
// 2. ҳар диаграмма ҶАДВАЛИ рақамӣ дорад (қоидаи лоиҳа: ҳеҷ китобхонаи
//    диаграмма, ҷадвал ҳатмист) — маҳз ҷадвал манбаи ҳақиқат аст;
// 3. `rate === null` («ҳанӯз ҳеҷ trial набуд») ҳеҷ гоҳ ҳамчун `0` чоп
//    намешавад;
// 4. `mrr`/`arr` АЙНАН сатри сервер мемонанд.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import AnalyticsPage from "../../(platform)/analytics/page";
import PlatformLayout from "../../(platform)/layout";
import { currentUrl, resetNavigation, setTestLocation } from "./_harness/nextNavigation";
import { installFetch, platformSession, type InstalledFetch } from "./_harness/platformFetch";
import { fakeAnalytics, fakeDashboard, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

function mount(body: unknown = fakeAnalytics()): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/analytics/": { status: 200, body },
  });
  renderPlatform(
    <PlatformLayout>
      <AnalyticsPage />
    </PlatformLayout>
  );
  return fetchState;
}

describe("platform analytics page", () => {
  beforeEach(() => {
    resetNavigation("/analytics");
  });

  it("actually calls the previously orphaned endpoint", async () => {
    const fetchState = mount();

    await waitFor(() => {
      expect(fetchState.matching("/platform/analytics/").length).toBeGreaterThan(0);
    });
    expect(fetchState.matching("/platform/analytics/")[0]?.method).toBe("GET");
  });

  it("prints server money EXACTLY — no client arithmetic", async () => {
    // `41250.10 × 12` дар `parseFloat` `495001.19999…` медод. Ҳарду рақам
    // АЙНАН ҳамон тавре чоп мешаванд, ки сервер фиристодааст.
    mount();

    expect(await screen.findByText("41250.10 TJS")).toBeInTheDocument();
    expect(screen.getByText("495001.20 TJS")).toBeInTheDocument();
  });

  it("gives EVERY chart a numeric table beside it", async () => {
    // Қоидаи лоиҳа: ҳеҷ китобхонаи диаграмма ва ҷадвали ҲАТМӢ. Се қатори
    // моҳона -> се ҷадвал (плюс тақсими планҳо ва истифода).
    mount();
    // Ҳар қатор ҷадвали НОМДОР дорад (`aria-label`) — маҳз ҳамин ҷуфти
    // «диаграмма + ҷадвал»-ро исбот мекунад.
    await screen.findByRole("table", { name: tg("platform.analytics.companies.title") });
    expect(
      screen.getByRole("table", { name: tg("platform.analytics.churn.title") })
    ).toBeInTheDocument();

    for (const key of [
      "platform.analytics.companies.column",
      "platform.analytics.subscriptions.column",
      "platform.analytics.churn.column",
    ]) {
      expect(screen.getByRole("columnheader", { name: tg(key) })).toBeInTheDocument();
    }
    // Ҳар қатори моҳона дар ҷадвал калиди `YYYY-MM`-и худро дорад.
    expect(screen.getAllByText("2026-08").length).toBeGreaterThan(0);
    expect(screen.getByText(tg("platform.analytics.chartHint"))).toBeInTheDocument();
  });

  it("separates «no trial yet» from «nobody converted»", async () => {
    // `rate === null` ва `rate === 0` ду ҳолати комилан гуногунанд ва як
    // матн барои ҳарду ба хулосаи нодурусти фурӯш мебурд.
    mount(
      fakeAnalytics({
        trial_conversion: {
          cohort: 0,
          converted: 0,
          rate: null,
          window_months: 12,
          window_start: "2025-09-01T00:00:00Z",
        },
      })
    );

    expect(await screen.findByText(tg("platform.analytics.conversion.empty"))).toBeInTheDocument();
    expect(screen.queryByText(tg("platform.analytics.conversion.zero"))).toBeNull();
    // `null` ҳамчун «—» чоп мешавад, на ҳамчун «0%».
    expect(screen.queryByText("0%")).toBeNull();
  });

  it("shows the «nobody converted» note when the rate really is zero", async () => {
    mount(
      fakeAnalytics({
        trial_conversion: {
          cohort: 18,
          converted: 0,
          rate: 0,
          window_months: 12,
          window_start: "2025-09-01T00:00:00Z",
        },
      })
    );

    expect(await screen.findByText(tg("platform.analytics.conversion.zero"))).toBeInTheDocument();
    expect(screen.queryByText(tg("platform.analytics.conversion.empty"))).toBeNull();
  });

  it("reads the window FROM the url and writes a change back", async () => {
    setTestLocation("/analytics?months=24");
    const fetchState = mount();

    await waitFor(() => {
      expect(fetchState.matching("/platform/analytics/").length).toBeGreaterThan(0);
    });
    expect(fetchState.matching("/platform/analytics/")[0]?.url ?? "").toContain("months=24");

    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText(tg("platform.analytics.window")), "6");
    await waitFor(() => {
      expect(currentUrl()).toContain("months=6");
    });
  });

  it("names the usage metrics from the saas registry, not from a copy", async () => {
    // Нусхаи дуюми номи ҳудуд маънои онро медошт, ки саҳифаи нархномаи
    // МУШТАРӢ ва панели ОПЕРАТОР як ҳудудро ду хел меноманд.
    mount();
    const table = await screen.findByRole("table", { name: "" }).catch(() => null);
    void table;

    expect(await screen.findByText(tg("saas.limits.users.name"))).toBeInTheDocument();
    expect(screen.getByText(tg("saas.limits.projects.name"))).toBeInTheDocument();
    // Ҷамъ ва миёна ҳамон тавре, ки сервер додааст.
    const usage = screen.getByText(tg("platform.analytics.usage.title")).parentElement;
    expect(within(usage as HTMLElement).getByText("2304")).toBeInTheDocument();
  });
});
