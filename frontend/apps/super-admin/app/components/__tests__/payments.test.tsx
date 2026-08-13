// Пардохтҳо: `external_id` маскшуда ва нишонаи «дастӣ» барои `manual`.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import PaymentsPage from "../../(platform)/payments/page";
import PlatformLayout from "../../(platform)/layout";
import { resetNavigation, setTestLocation } from "./_harness/nextNavigation";
import { installFetch, page, platformSession, type InstalledFetch } from "./_harness/platformFetch";
import { fakeDashboard, fakePaymentRow, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

const FULL_EXTERNAL_ID = "pay_9f8e7d6c5b4a3210";

function mount(): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/payments/": page([fakePaymentRow()]),
  });
  renderPlatform(
    <PlatformLayout>
      <PaymentsPage />
    </PlatformLayout>
  );
  return fetchState;
}

describe("platform payments ledger", () => {
  beforeEach(() => {
    resetNavigation("/payments");
  });

  it("masks `external_id` — the full provider reference never reaches the DOM", async () => {
    // Ҷадвали пардохтҳо дар экрани муштараки утоқи дастгирӣ кушода мемонад
    // ва зуд-зуд ба скриншот меафтад. Аломатҳои охир барои муқоиса бо
    // дафтари provider кофианд.
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    expect(screen.getByText("…4a3210")).toBeInTheDocument();
    expect(screen.queryByText(FULL_EXTERNAL_ID)).toBeNull();
    expect(document.body.textContent ?? "").not.toContain(FULL_EXTERNAL_ID);
  });

  it("keeps the full reference out of `title` as well", async () => {
    // Як ҳаракати муш набояд маскро бекор кунад.
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    const cell = screen.getByText("…4a3210");
    expect(cell.getAttribute("title") ?? "").not.toContain(FULL_EXTERNAL_ID);
    expect(cell).toHaveAttribute("title", tg("platform.payments.externalIdMasked"));
  });

  it("flags a `manual` payment as recorded by hand", async () => {
    // `ManualProvider` тасдиқи бонк НЕСТ — бе нишона оператор рақами дастӣ
    // воридшударо ҳамчун ҳуҷҷати расмӣ мехонд.
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    const table = screen.getByRole("table");
    expect(
      within(table).getByText(tg("platform.payments.manualBadge"))
    ).toBeInTheDocument();
  });

  it("shows a translated status, never the raw code", async () => {
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    // Дар доираи ҶАДВАЛ: ҳамон матн дар рӯйхати филтр низ ҳаст ва он ҷо
    // мавҷудияташ дуруст аст.
    const table = screen.getByRole("table");
    expect(within(table).getByText(tg("platform.paymentStatus.succeeded"))).toBeInTheDocument();
    expect(screen.queryByText("succeeded")).toBeNull();
    expect(screen.queryByText("manual")).toBeNull();
  });

  it("reads the provider and the date range FROM the url", async () => {
    setTestLocation("/payments?provider=manual&status=succeeded&received_from=2026-08-01");
    const fetchState = mount();

    await waitFor(() => {
      expect(fetchState.matching("/platform/payments/").length).toBeGreaterThan(0);
    });
    const url = fetchState.matching("/platform/payments/")[0]?.url ?? "";
    expect(url).toContain("provider=manual");
    expect(url).toContain("status=succeeded");
    expect(url).toContain("received_from=2026-08-01");
  });

  it("offers no mutation control — the ledger is read-only", async () => {
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    const table = screen.getByRole("table");
    expect(within(table).queryAllByRole("button")).toEqual([]);
  });
});
