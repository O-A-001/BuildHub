// Бахши «Биллинг» дар саҳифаи асосӣ — `GET /platform/billing/summary/`.
//
// Ду қоидаи ҳалкунанда:
//   1. рақамҳо АЙНАН чоп мешаванд (`arr = mrr × 12` дар СЕРВЕР ҳисоб шуда);
//   2. нақши бе `platform.billing_manage` бахшро УМУМАН намебинад ва саҳифаи
//      асосии ӯ бетағйир мемонад — на 403-и сурх дар мобайни экран.

import React from "react";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import DashboardPage from "../../(platform)/dashboard/page";
import PlatformLayout from "../../(platform)/layout";
import { resetNavigation } from "./_harness/nextNavigation";
import { apiError, installFetch, platformSession } from "./_harness/platformFetch";
import { fakeBillingSummary, fakeDashboard, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

function mount(role: "super_admin" | "support", summaryAvailable = true): void {
  installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() }, role }),
    "/platform/billing/summary/": summaryAvailable
      ? {
          status: 200,
          // Рақамҳои ҶУДО аз снапшоти `dashboard`, то тест бидонад, ки
          // маҳз ҷамъбаст чоп мешавад.
          body: fakeBillingSummary({ mrr: "38000.55", arr: "456006.60" }),
        }
      : apiError(403, "platform_access_denied"),
  });
  renderPlatform(
    <PlatformLayout>
      <DashboardPage />
    </PlatformLayout>
  );
}

describe("platform dashboard billing section", () => {
  beforeEach(() => {
    resetNavigation("/dashboard");
  });

  it("shows the server-computed money verbatim", async () => {
    mount("super_admin");

    expect(await screen.findByText(tg("platform.billing.title"))).toBeInTheDocument();
    // Ҳеҷ гирдкунӣ, ҳеҷ `parseFloat`: `38000.55 × 12` дар мизоҷ рақами
    // дигар медод.
    expect(screen.getByText(/38000\.55/)).toBeInTheDocument();
    expect(screen.getByText(/456006\.60/)).toBeInTheDocument();
  });

  it("shows the overdue and trial buckets with their counts and amounts", async () => {
    mount("super_admin");
    await screen.findByText(tg("platform.billing.title"));

    expect(screen.getByText(tg("platform.billing.summary.overdueInvoices"))).toBeInTheDocument();
    expect(screen.getByText(/530\.64/)).toBeInTheDocument();
    expect(screen.getByText(tg("platform.billing.summary.trialsEnding"))).toBeInTheDocument();
    // Тиреза аз СЕРВЕР меояд — сахткод набояд бошад.
    expect(screen.getByText(/7 /)).toBeInTheDocument();
  });

  it("stays invisible for a role without `platform.billing_manage`", async () => {
    // Нақши `support` ҳатто дархостро намефиристад: `billing/summary/`
    // барои ӯ ҳатман 403 медиҳад ва он ба scope-и `platform_read` зарба
    // мезад.
    mount("support");
    await screen.findByText(tg("platform.dashboard.title"));

    expect(screen.queryByText(tg("platform.billing.title"))).toBeNull();
  });

  it("hides itself instead of breaking the page when the summary fails", async () => {
    // Ҷамъбаст маълумоти ЁРИРАСОН аст: хатои он набояд ҳамаи метрикаҳои
    // дигари саҳифаро бо огоҳиномаи сурх пӯшонад.
    mount("super_admin", false);
    await screen.findByText(tg("platform.dashboard.title"));

    expect(screen.queryByText(tg("platform.billing.title"))).toBeNull();
    // Метрикаҳои асосӣ ҳамоно дар ҷои худанд.
    expect(screen.getByText(tg("platform.dashboard.revenue.title"))).toBeInTheDocument();
  });
});
