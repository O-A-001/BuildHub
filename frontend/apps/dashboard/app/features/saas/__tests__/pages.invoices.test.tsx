// P0-1 — муштарӣ ҳисобномаи SaaS-и худро ПАРДОХТ мекунад.
//
// *** ЧАРО ИН ФАЙЛ УМУМАН ЛОЗИМ ШУД ***
// `checkout` ва `declare-payment` ду ЯГОНА сарҳади пули муштариянд. Ҳарду дар
// backend кор мекарданд ва тести backend онҳоро месанҷид — вале дар тамоми
// frontend ҳатто ЯК ишора ба онҳо набуд:
//
//     grep -rn "checkout|declare-payment|declarePayment" frontend/  ->  0
//
// Яъне саҳифаи ҳисобномаҳо ЯГОНА тугма дошт — «Боргирии PDF». Дар як вақт
// занҷири dunning (`past_due -> grace_period -> suspended`) кор мекард, яъне
// муштарӣ метавонист БОЗДОШТА шавад бе ҳеҷ роҳи пардохт.
//
// *** ЧАРО ТЕСТ МАҲЗ АЗ САҲИФА МЕДАРОЯД, НА АЗ `api-client` ***
// Илова кардани методи `declarePayment` ба мизоҷ масъаларо ҲАЛ НАМЕКУНАД,
// агар ҳеҷ тугма онро даъват накунад — маҳз ҳамин фарқ камбудии аслӣ буд.
// Аз ин рӯ ҳар тести поён саҳифаро render мекунад ва бо тугмаҳо кор мебарад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import InvoicesPage from "../../../(protected)/settings/billing/invoices/page";
import {
  apiError,
  makeCheckout,
  makeDeclaredPayment,
  makeInvoice,
  makeSaasAuth,
  paginated,
} from "./_pageSupport";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

beforeEach(() => {
  resetNavigation("/settings/billing/invoices");
});

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

// =============================================================================
// Ёридиҳанда
// =============================================================================
function mountInvoices(options: {
  invoices?: ReturnType<typeof makeInvoice>[];
  checkout?: ReturnType<typeof vi.fn>;
  declarePayment?: ReturnType<typeof vi.fn>;
} = {}) {
  const invoices = options.invoices ?? [makeInvoice()];
  const checkout = options.checkout ?? vi.fn(async () => makeCheckout());
  const declarePayment = options.declarePayment ?? vi.fn(async () => makeDeclaredPayment());
  auth.state = makeSaasAuth({
    // `billing.manage` — маҳз ҳамон иҷозате, ки backend барои ҳарду
    // сарҳади пул талаб мекунад (`views_billing.required_permissions`).
    permissions: ["billing.view", "billing.manage"],
    saas: {
      billing: {
        invoices: async () => paginated(invoices),
        checkout: checkout as never,
        declarePayment: declarePayment as never,
      },
    },
  });
  renderWithLocale(<InvoicesPage />);
  return { checkout, declarePayment };
}

async function openPayDialog(user: ReturnType<typeof userEvent.setup>) {
  const payButton = await screen.findByTestId("invoice-pay-inv-1");
  await user.click(payButton);
}

// =============================================================================
// 1. Тугмаи пардохт умуман ВУҶУД дорад
// =============================================================================
describe("saas · пардохти ҳисобнома", () => {
  it("ҳисобномаи кушода тугмаи ПАРДОХТ дорад", async () => {
    mountInvoices();

    // Ин даъвои асосист: то ин мавҷ ягона тугмаи сатр «Боргирии PDF» буд.
    expect(await screen.findByTestId("invoice-pay-inv-1")).toBeInTheDocument();
  });

  it("ҳисобномаи ПАРДОХТШУДА тугмаи пардохт НАДОРАД", async () => {
    // Тугмаи пардохт дар ҳуҷҷати баста фиреб мебуд: backend онро 422 мекунад
    // (`billing_invoice_not_payable`) ва корбар сабабро намефаҳмид.
    mountInvoices({
      invoices: [makeInvoice({ status: "paid", amount_paid: "1490.10", amount_due: "0.00" })],
    });

    await screen.findByTestId("invoice-open-inv-1");
    expect(screen.queryByTestId("invoice-pay-inv-1")).not.toBeInTheDocument();
  });

  // ===========================================================================
  // 2. Диалог дастури ВОҚЕИИ provider-ро аз сервер мегирад
  // ===========================================================================
  it("кушодани диалог `checkout`-ро даъват мекунад ва дастурро нишон медиҳад", async () => {
    const user = userEvent.setup();
    const { checkout } = mountInvoices();

    await openPayDialog(user);

    await waitFor(() => expect(checkout).toHaveBeenCalledWith("inv-1"));
    // Дастури provider МАТНИ СЕРВЕР аст — мизоҷ онро ихтироъ намекунад.
    expect(
      await screen.findByText("Боҷро ба ҳисоби 20402972... гузаронед.")
    ).toBeInTheDocument();
  });

  it("сандуқи НАМОИШӢ ошкоро эълон мешавад", async () => {
    // §11.9: бе ин огоҳӣ муштарӣ фикр мекард, ки пули ҳақиқӣ гузашт.
    const user = userEvent.setup();
    mountInvoices({ checkout: vi.fn(async () => makeCheckout({ is_demo: true })) });

    await openPayDialog(user);

    expect(await screen.findByText(t("saas.billing.demoProvider"))).toBeInTheDocument();
  });

  // ===========================================================================
  // 3. Эъломия — ядрои P0-1
  // ===========================================================================
  it("маблағ аз `amount_due` пеш пур мешавад — бе ҳеҷ `parseFloat`", async () => {
    const user = userEvent.setup();
    mountInvoices();

    await openPayDialog(user);

    const amount = await screen.findByTestId("declare-amount");
    // Сатри ХОМ: `1490.10`, на `1490.1`.
    expect((amount as HTMLInputElement).value).toBe("1490.10");
  });

  it("бе рақами боҷ тугмаи фиристодан БАСТА аст", async () => {
    // `reference` дар backend ҲАТМИСТ. Фиристодани дархости пешакӣ маҳкум
    // танҳо 400-и беҳуда медод.
    const user = userEvent.setup();
    const { declarePayment } = mountInvoices();

    await openPayDialog(user);
    await screen.findByTestId("declare-reference");

    expect(await screen.findByTestId("declare-submit")).toBeDisabled();
    expect(declarePayment).not.toHaveBeenCalled();
  });

  it("эъломияро бо маблағ, рақами боҷ ва `Idempotency-Key` мефиристад", async () => {
    const user = userEvent.setup();
    const { declarePayment } = mountInvoices();

    await openPayDialog(user);
    await user.type(await screen.findByTestId("declare-reference"), "БП-77");
    await user.click(await screen.findByTestId("declare-submit"));

    await waitFor(() => expect(declarePayment).toHaveBeenCalledTimes(1));
    const [id, body, key] = declarePayment.mock.calls[0] as [string, Record<string, string>, string];
    expect(id).toBe("inv-1");
    expect(body).toEqual({ amount: "1490.10", reference: "БП-77" });
    // Калид бояд ВУҶУД дошта бошад: view `@idempotent(scope="billing_declare_payment")`
    // дорад ва зеркунии дукарата набояд ду эъломияи ҳамон боҷ созад.
    expect(typeof key).toBe("string");
    expect(key.length).toBeGreaterThan(0);
  });

  it("пас аз эъломия ошкоро мегӯяд, ки ҳисобнома ҲАНӮЗ пардохта НАШУД", async () => {
    // Ин сарҳади маъноист: эъломия ≠ тасдиқ. Агар UI «пардохт шуд» менавишт,
    // муштарӣ ҳисобномаро баста мешумурд ва боздошти минбаъда ғайричашмдошт
    // мешуд.
    const user = userEvent.setup();
    mountInvoices();

    await openPayDialog(user);
    await user.type(await screen.findByTestId("declare-reference"), "БП-77");
    await user.click(await screen.findByTestId("declare-submit"));

    expect(await screen.findByText(t("saas.billing.declarePending"))).toBeInTheDocument();
  });

  // ===========================================================================
  // 4. Хатоҳо
  // ===========================================================================
  it("эъломияи ТАКРОРӢ хатои сервериро нишон медиҳад, на муваффақият", async () => {
    // `external_id` детерминистӣ аст, бинобар ин ҳамон рақами боҷ 409
    // `billing_payment_already_processed` мегирад.
    const user = userEvent.setup();
    mountInvoices({
      declarePayment: vi.fn(async () => {
        throw apiError(409, "billing_payment_already_processed");
      }),
    });

    await openPayDialog(user);
    await user.type(await screen.findByTestId("declare-reference"), "БП-77");
    await user.click(await screen.findByTestId("declare-submit"));

    await waitFor(() =>
      expect(screen.queryByText(t("saas.billing.declarePending"))).not.toBeInTheDocument()
    );
    expect(await screen.findByTestId("declare-error")).toBeInTheDocument();
  });

  it("нокомии `checkout` диалогро намебандад — форма боқӣ мемонад", async () => {
    // Provider метавонад хомӯш бошад, вале роҳи ДАСТӢ ҳамоно кор мекунад:
    // бастани форма муштариро бе ҳеҷ роҳи пардохт мемонд.
    const user = userEvent.setup();
    mountInvoices({
      checkout: vi.fn(async () => {
        throw apiError(422, "billing_payment_provider_unknown");
      }),
    });

    await openPayDialog(user);

    expect(await screen.findByTestId("declare-reference")).toBeInTheDocument();
  });
});
