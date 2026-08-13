// Обунаҳо ва ҳисобномаҳо: филтрҳо дар URL ва — муҳимтар аз ҳама — ҲЕҶ
// тугмаи мутатсия дар DOM.
//
// *** ЧАРО НАБУДАНИ ТУГМА ТЕСТИ ОШКОР ДОРАД ***
// Дар сарҳади ПЛАТФОРМА ҳеҷ `change-plan`, `cancel`, `reactivate`,
// `mark-paid` ё `void` вуҷуд надорад: ҳамаи чор рӯйхат
// (`ReadOnlyPlatformPermission`) ҳар методи ғайри-SAFE-ро рад мекунанд.
// Тугмае, ки ҳатман 405 мегирад, оператори биллингро дар лаҳзаи фаврӣ ба
// ҳайрат мемонад. Тест ин қоидаро дар CI нигоҳ медорад, на дар ҳуҷҷат.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import InvoicesPage from "../../(platform)/invoices/page";
import PlatformLayout from "../../(platform)/layout";
import SubscriptionsPage from "../../(platform)/subscriptions/page";
import { currentUrl, resetNavigation, setTestLocation } from "./_harness/nextNavigation";
import { installFetch, page, platformSession, type InstalledFetch } from "./_harness/platformFetch";
import {
  fakeDashboard,
  fakeInvoiceRow,
  fakeSubscriptionRow,
  renderPlatform,
} from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

function mountSubscriptions(): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/subscriptions/": page([fakeSubscriptionRow()]),
  });
  renderPlatform(
    <PlatformLayout>
      <SubscriptionsPage />
    </PlatformLayout>
  );
  return fetchState;
}

function mountInvoices(): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/invoices/": page([fakeInvoiceRow()]),
  });
  renderPlatform(
    <PlatformLayout>
      <InvoicesPage />
    </PlatformLayout>
  );
  return fetchState;
}

describe("platform subscriptions list", () => {
  beforeEach(() => {
    resetNavigation("/subscriptions");
  });

  it("shows the row with server money and a translated status", async () => {
    mountSubscriptions();

    expect(await screen.findByText("Сохтмони Наврӯз")).toBeInTheDocument();
    // Ҳиссаи MRR АЙНАН ҳамон сатри `Decimal(16,2)`-и сервер.
    expect(screen.getByText("149.90")).toBeInTheDocument();
    // Дар доираи ҶАДВАЛ: ҳамон матн дар рӯйхати филтр низ ҳаст.
    const table = screen.getByRole("table");
    expect(
      within(table).getByText(tg("platform.subscriptionStatus.past_due"))
    ).toBeInTheDocument();
    // Коди ХОМ набояд дар DOM бошад.
    expect(screen.queryByText("past_due")).toBeNull();
  });

  it("reads the filters FROM the url and forwards them", async () => {
    setTestLocation("/subscriptions?status=grace_period&plan_code=professional&past_due=true&q=навр");
    const fetchState = mountSubscriptions();

    await waitFor(() => {
      expect(fetchState.matching("/platform/subscriptions/").length).toBeGreaterThan(0);
    });
    const url = fetchState.matching("/platform/subscriptions/")[0]?.url ?? "";
    expect(url).toContain("status=grace_period");
    expect(url).toContain("plan_code=professional");
    expect(url).toContain("past_due=true");
    expect(url).toContain("search=");
  });

  it("writes a filter change back into the url", async () => {
    mountSubscriptions();
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(screen.getByLabelText(tg("platform.subscriptions.filter.trial")));

    await waitFor(() => {
      expect(currentUrl()).toContain("trial=true");
    });
  });

  it("never sends `trial=false` — an unchecked box means «no filter»", async () => {
    const fetchState = mountSubscriptions();
    await screen.findByText("Сохтмони Наврӯз");

    const url = fetchState.matching("/platform/subscriptions/")[0]?.url ?? "";
    expect(url).not.toContain("trial=false");
    expect(url).not.toContain("past_due=false");
  });

  it("offers ONLY «open company» — no mutation control exists", async () => {
    mountSubscriptions();
    await screen.findByText("Сохтмони Наврӯз");

    const table = screen.getByRole("table");
    // Ҳеҷ тугма дар ҷадвал: ҳар амали обуна аз мизи кории ХУДИ ширкат
    // мегузарад.
    expect(within(table).queryAllByRole("button")).toEqual([]);
    expect(
      within(table).getAllByRole("link", { name: tg("platform.billing.openCompany") }).length
    ).toBeGreaterThan(0);
    // Огоҳии ошкор дар боло — оператор тугмаро бефоида намекобад.
    expect(screen.getByText(tg("platform.billing.readOnly"))).toBeInTheDocument();
  });
});

describe("platform invoices list", () => {
  beforeEach(() => {
    resetNavigation("/invoices");
  });

  it("shows the row with server money and a translated status", async () => {
    mountInvoices();

    expect(await screen.findByText("BINV-2026-000042")).toBeInTheDocument();
    expect(screen.getByText("176.88 TJS")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText(tg("platform.invoiceStatus.void"))).toBeInTheDocument();
    expect(screen.queryByText("void")).toBeNull();
  });

  it("reads the date range and the overdue flag FROM the url", async () => {
    setTestLocation("/invoices?status=past_due&issued_from=2026-07-01&issued_to=2026-08-01&overdue=true");
    const fetchState = mountInvoices();

    await waitFor(() => {
      expect(fetchState.matching("/platform/invoices/").length).toBeGreaterThan(0);
    });
    const url = fetchState.matching("/platform/invoices/")[0]?.url ?? "";
    expect(url).toContain("status=past_due");
    expect(url).toContain("issued_from=2026-07-01");
    expect(url).toContain("issued_to=2026-08-01");
    expect(url).toContain("overdue=true");
  });

  it("offers ONLY «open company» — no «mark paid» and no «void»", async () => {
    // Ин ду амал дар `apps/subscriptions/services_billing` мезиянд ва
    // сарҳади онҳо TENANT-ӣ аст. Дар панели платформа онҳо УМУМАН вуҷуд
    // надоранд.
    mountInvoices();
    await screen.findByText("BINV-2026-000042");

    const table = screen.getByRole("table");
    expect(within(table).queryAllByRole("button")).toEqual([]);
    expect(
      within(table).getAllByRole("link", { name: tg("platform.billing.openCompany") }).length
    ).toBeGreaterThan(0);
  });
});
