// Амалҳои сатри пардохт: тасдиқ, рад ва баргардонидани пул (P0-2).
//
// *** ЧАРО ИН ТЕСТ ҶУДО АЗ `payments.test.tsx` АСТ ***
// Он файл дар бораи ХОНИШИ дафтар аст (маскаи `external_id`, нишонаи
// «дастӣ», филтрҳо аз URL) ва он ҷо як тест ҳаст, ки ошкоро талаб мекунад
// сатрҳо ҳеҷ мутатсия НАДОШТА БОШАНД. Ҳамон тест дар ин мавҷ иваз шуд, зеро
// қоида худаш иваз шуд. Гузоштани амалҳои нав ба ҳамон файл ду мавзӯъро дар
// як ҷо мепечонд; ин ҷо ҳар тест ба ЯК савол ҷавоб медиҳад: «оё оператор
// метавонад боҷи бонкии эъломшударо тасдиқ ё рад кунад».
//
// *** ЧАРО ҲОЛАТИ САТР ДАР ФИКСТУРА ОШКОРО ГУЗОШТА МЕШАВАД ***
// `fakePaymentRow()` пешфарз `succeeded` медиҳад ва маҳз ҳамин пешфарз
// метавонад тестро дурӯғ сабз кунад: агар саҳифа рӯзе тугмаро БЕ санҷиши
// ҳолат чоп кунад, тести «pending ду тугма дорад» ҳамоно мегузашт. Аз ин рӯ
// ҳар тест ҳарду сатрро якҷоя мебинад ва аз ҲАР ДУ тараф даъво мекунад:
// чӣ ҲАСТ ва чӣ НЕСТ.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import PaymentsPage from "../../(platform)/payments/page";
import PlatformLayout from "../../(platform)/layout";
import { resetNavigation } from "./_harness/nextNavigation";
import {
  installFetch,
  page,
  platformSession,
  type FakeRoutes,
  type InstalledFetch,
} from "./_harness/platformFetch";
import { fakeDashboard, fakePaymentRow, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

/** Сатри `pending` — ҳамон эъломияи боҷи бонкӣ, ки ҳанӯз тасдиқ нашуд. */
const PENDING_ID = "55555555-aaaa-bbbb-cccc-666666666666";
/** Сатри `succeeded` — пули гирифташуда, ки танҳо баргардонида мешавад. */
const SETTLED_ID = "66666666-aaaa-bbbb-cccc-777777777777";

function mount(extraRoutes: FakeRoutes = {}): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() } }),
    "/platform/payments/": page([
      fakePaymentRow({
        id: PENDING_ID,
        status: "pending",
        company_name: "Сохтмони Наврӯз",
        received_at: null,
      }),
      fakePaymentRow({
        id: SETTLED_ID,
        status: "succeeded",
        company_name: "Биноми Душанбе",
      }),
    ]),
    ...extraRoutes,
  });
  renderPlatform(
    <PlatformLayout>
      <PaymentsPage />
    </PlatformLayout>
  );
  return fetchState;
}

/** Шумораи хонишҳои рӯйхат — «оё саҳифа пас аз амал аз нав бор шуд». */
function listReads(fetchState: InstalledFetch): number {
  return fetchState.calls.filter(
    (call) => call.method === "GET" && call.url.includes("/platform/payments/")
  ).length;
}

describe("platform payment row actions", () => {
  beforeEach(() => {
    resetNavigation("/payments");
  });

  it("offers confirm and reject on a PENDING row only", async () => {
    // То ин мавҷ `confirm_payment` дар сервис тайёр буд, вале ҳеҷ сарҳад
    // надошт — муштарӣ боҷи бонкиро эълон мекард ва ҳеҷ кас онро аз панел
    // тасдиқ карда наметавонист, дар ҳоле ки занҷири dunning ҳамон муштариро
    // ба `suspended` мебурд.
    mount();
    await screen.findByText("Сохтмони Наврӯз");

    expect(screen.getByTestId(`platform-payment-confirm-${PENDING_ID}`)).toBeInTheDocument();
    expect(screen.getByTestId(`platform-payment-reject-${PENDING_ID}`)).toBeInTheDocument();
    // Пардохти ҳанӯз нагирифташуда баргардонида НАМЕШАВАД.
    expect(screen.queryByTestId(`platform-payment-refund-${PENDING_ID}`)).toBeNull();
  });

  it("offers refund — and nothing else — on a SUCCEEDED row", async () => {
    mount();
    await screen.findByText("Биноми Душанбе");

    expect(screen.getByTestId(`platform-payment-refund-${SETTLED_ID}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`platform-payment-confirm-${SETTLED_ID}`)).toBeNull();
    expect(screen.queryByTestId(`platform-payment-reject-${SETTLED_ID}`)).toBeNull();
  });

  it("confirms a pending payment and reloads the ledger", async () => {
    const fetchState = mount({
      [`/platform/payments/${PENDING_ID}/confirm/`]: {
        status: 200,
        body: fakePaymentRow({ id: PENDING_ID, status: "succeeded" }),
      },
    });
    await screen.findByText("Сохтмони Наврӯз");
    const before = listReads(fetchState);

    const user = userEvent.setup();
    await user.click(screen.getByTestId(`platform-payment-confirm-${PENDING_ID}`));
    // Диалоги тасдиқ ОШКОРО мегӯяд, ки ҳисобнома пардохтшуда мешавад —
    // ин амали пулист, на «ОК»-и бемаъно.
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByTestId("platform-payment-confirm-submit"));

    await waitFor(() => {
      expect(
        fetchState.calls.filter(
          (call) =>
            call.method === "POST" && call.url.includes(`/platform/payments/${PENDING_ID}/confirm/`)
        ).length
      ).toBe(1);
    });
    // Пас аз амал ҳолати НАВи сатр бояд дида шавад — вагарна оператор ҳамон
    // тугмаро дубора мезад.
    await waitFor(() => {
      expect(listReads(fetchState)).toBeGreaterThan(before);
    });
  });

  it("blocks reject while the reason is blank and sends it once filled", async () => {
    // Сервер сабаби холиро 400 мекунад. Тугмаи ҳатман 400-гиранда аз тугмаи
    // қулф бадтар аст: оператор хатои гирифтанашро мебинад ва намедонад чаро.
    const fetchState = mount({
      [`/platform/payments/${PENDING_ID}/reject/`]: {
        status: 200,
        body: fakePaymentRow({ id: PENDING_ID, status: "failed" }),
      },
    });
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(screen.getByTestId(`platform-payment-reject-${PENDING_ID}`));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByTestId("platform-payment-reject-submit");
    expect(submit).toBeDisabled();

    await user.type(
      within(dialog).getByLabelText(tg("platform.billing.field.reason")),
      "Варақаи бонкӣ тасдиқ нашуд"
    );
    expect(submit).toBeEnabled();
    await user.click(submit);

    await waitFor(() => {
      expect(fetchState.matching(`/platform/payments/${PENDING_ID}/reject/`).length).toBe(1);
    });
    const call = fetchState.matching(`/platform/payments/${PENDING_ID}/reject/`)[0];
    expect(call?.method).toBe("POST");
    expect((call?.body as Record<string, unknown>).reason).toBe("Варақаи бонкӣ тасдиқ нашуд");
  });

  it("blocks refund while the reason is blank and sends it once filled", async () => {
    const fetchState = mount({
      [`/platform/payments/${SETTLED_ID}/refund/`]: {
        status: 200,
        body: fakePaymentRow({ id: SETTLED_ID, status: "refunded" }),
      },
    });
    await screen.findByText("Биноми Душанбе");

    const user = userEvent.setup();
    await user.click(screen.getByTestId(`platform-payment-refund-${SETTLED_ID}`));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByTestId("platform-payment-refund-submit");
    expect(submit).toBeDisabled();

    await user.type(
      within(dialog).getByLabelText(tg("platform.billing.field.reason")),
      "Хатои оператор"
    );
    await user.click(submit);

    await waitFor(() => {
      expect(fetchState.matching(`/platform/payments/${SETTLED_ID}/refund/`).length).toBe(1);
    });
    const call = fetchState.matching(`/platform/payments/${SETTLED_ID}/refund/`)[0];
    expect((call?.body as Record<string, unknown>).reason).toBe("Хатои оператор");
  });

  it("shows the API error WITH its request id instead of swallowing it", async () => {
    // Хато бояд аз ҳамон сатҳи ягонаи хатои консол гузарад: бе `request_id`
    // муроҷиат ба дастгирӣ ба «ягон ҷо хато шуд» табдил меёфт.
    mount({
      [`/platform/payments/${PENDING_ID}/confirm/`]: {
        status: 422,
        body: {
          error: {
            code: "billing_invoice_already_paid",
            message: "already paid",
            details: null,
            request_id: "req-confirm-1",
          },
        },
      },
    });
    await screen.findByText("Сохтмони Наврӯз");

    const user = userEvent.setup();
    await user.click(screen.getByTestId(`platform-payment-confirm-${PENDING_ID}`));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByTestId("platform-payment-confirm-submit"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(tg("platform.errors.billing_invoice_already_paid"));
    expect(alert).toHaveTextContent("req-confirm-1");
  });
});
