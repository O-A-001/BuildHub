// Пардохтҳо: `external_id` маскшуда ва нишонаи «дастӣ» барои `manual`.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("keeps the ROW immutable — status transitions only, never an edit", async () => {
    // *** ЧАРО ИН ТЕСТ ДУ БОР ТАНГ КАРДА ШУД ***
    // Аввал (то Phase 17.2) он «ҳеҷ мутатсия дар тамоми саҳифа»-ро талаб
    // мекард; сипас «ҳеҷ тугма дар ҷадвал». Ҳоло сатр тугмаҳои ГУЗАРИШИ
    // ҳолат дорад (тасдиқ/рад/баргардонидан — ниг. `paymentActions.test.tsx`)
    // ва даъвои кӯҳна саҳифаи дурустро сурх мекард.
    //
    // Чизе, ки НАМЕТАВОНАД тағйир ёбад, ҳамоно ҳамон аст: рақами амалиёт,
    // маблағ ва ширкат. Пардохти сабтшуда ҳуҷҷати молиявист ва «таҳрир»-и он
    // дар backend УМУМАН вуҷуд надорад — аз ин рӯ тест акнун набудани
    // майдонҳои воридотиро дар сатр талаб мекунад, на набудани тугмаро.
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    const table = screen.getByRole("table");
    expect(within(table).queryAllByRole("textbox")).toEqual([]);
    expect(within(table).queryAllByRole("combobox")).toEqual([]);
    // Сатри `succeeded`-и фикстура ТАНҲО як гузариш дорад — баргардонидани
    // пул. Ҳеҷ «таҳрири маблағ» ва ҳеҷ «ҳазф».
    const buttons = within(table).queryAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveTextContent(tg("platform.payments.action.refund"));
  });

  it("records a manual bank payment with a string amount and an idempotency key", async () => {
    // Пардохти ДАСТӢ ягона модели пардохти ВОҚЕИИ система аст ва то Phase
    // 17.2 оператор ҳеҷ роҳи сабти он надошт — пул ба ҳисоб меомад ва
    // ҳисобномаи муштарӣ то абад `open` мемонад.
    const fetchState = mount();
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.payments.action.record") }));
    const dialog = await screen.findByRole("dialog");
    await user.type(
      within(dialog).getByLabelText(tg("platform.payments.field.companyId")),
      "aaaaaaaa-1111-2222-3333-444444444444"
    );
    await user.type(within(dialog).getByLabelText(tg("platform.payments.field.amount")), "176.88");
    await user.type(
      within(dialog).getByLabelText(tg("platform.payments.field.externalId")),
      "TRX-99001"
    );
    await user.click(within(dialog).getByRole("button", { name: tg("platform.billing.action.submit") }));

    await waitFor(() => {
      expect(
        fetchState.calls.filter(
          (call) => call.method === "POST" && call.url.includes("/platform/payments/")
        ).length
      ).toBeGreaterThan(0);
    });
    const call = fetchState.calls.find(
      (item) => item.method === "POST" && item.url.includes("/platform/payments/")
    );
    const body = call?.body as Record<string, unknown>;
    // Маблағ САТР аст — ҳеҷ `float` дар роҳи пул.
    expect(body.amount).toBe("176.88");
    expect(body.external_id).toBe("TRX-99001");
    // Ҳисобномаи холӣ `null` мешавад, на сатри холӣ: сервер онро ҳамчун
    // пешпардохти бе ҳисобнома мехонад.
    expect(body.invoice_id).toBeNull();
  });

  it("asks for a failure reason ONLY when the recorded payment failed", async () => {
    // Майдони доимӣ операторро ба пур кардани хонаи бемаъно даъват мекард:
    // сервер `failure_reason`-ро барои `succeeded` умуман нодида мегирад.
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: tg("platform.payments.action.record") }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).queryByLabelText(tg("platform.payments.field.failureReason"))
    ).toBeNull();

    await user.selectOptions(
      within(dialog).getByLabelText(tg("platform.payments.field.status")),
      "failed"
    );
    expect(
      within(dialog).getByLabelText(tg("platform.payments.field.failureReason"))
    ).toBeInTheDocument();
  });
});
