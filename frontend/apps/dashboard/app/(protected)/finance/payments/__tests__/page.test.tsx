// Тестҳои `/finance/payments`: маскаи маълумоти МАХФӢ, тақсим ва «пардохт
// таҳрир намешавад».
//
// Маскаро СЕРВЕР мегузорад (`_SensitivePaymentMixin`) — клиент қимати пурраро
// ҳеҷ гоҳ надорад. Вазифаи UI пинҳон кардан НЕСТ, балки ФАҲМОНДАН аст.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  apiError,
  makeFinanceClient,
  makePayment,
  makePaymentAllocation,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/payables/__tests__/_support";
import PaymentsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const LIST = "/finance/payments/";
const ALLOCATE = "/finance/payments/pay-1/allocations/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [LIST]: () => paginated([makePayment()]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/payments");
  auth.state = null;
});

describe("маскаи `payment_reference`", () => {
  it("бе `finance.view_sensitive` қимати маскшуда + шарҳи сабаб меояд", async () => {
    setup({ permissions: ["finance.view"] });
    renderWithLocale(<PaymentsPage />);

    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    // Худи қимати маскшудаи СЕРВЕР.
    expect(screen.getByText("****4321")).toBeInTheDocument();
    // Нишонаи «Пинҳон» — то корбар маскаро ҳамчун маълумоти вайрон нафаҳмад.
    expect(screen.getAllByText(t("finance.common.masked")).length).toBeGreaterThan(0);
    // ва шарҳи ошкорои сабаб.
    expect(
      screen.getAllByText(t("finance.payments.referenceMasked")).length
    ).toBeGreaterThan(0);
  });

  it("бо `finance.view_sensitive` нишонаи «Пинҳон» ва шарҳ намеоянд", async () => {
    setup({ permissions: ["finance.view", "finance.view_sensitive"] });
    renderWithLocale(<PaymentsPage />);

    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    expect(screen.getByText("****4321")).toBeInTheDocument();
    expect(screen.queryByText(t("finance.common.masked"))).toBeNull();
    expect(screen.queryByText(t("finance.payments.referenceMasked"))).toBeNull();
  });

  it("эзоҳи махфӣ низ ҳамон қоидаро мегирад", async () => {
    setup({
      permissions: ["finance.view"],
      handlers: { [LIST]: () => paginated([makePayment({ notes: "****шарҳ" })]) },
    });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await userEvent.click(screen.getByRole("button", { name: "PAY-2026-000001" }));

    expect(await screen.findByText("****шарҳ")).toBeInTheDocument();
  });
});

describe("панели тафсилот ва тақсим", () => {
  it("тақсими пардохт бо истиноди ҳисобнома ва қоидаи оҳанин render мешавад", async () => {
    setup({ permissions: ["finance.view"] });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await userEvent.click(screen.getByRole("button", { name: "PAY-2026-000001" }));

    expect(await screen.findByText(t("finance.paymentAllocations.rule"))).toBeInTheDocument();
    expect(screen.getAllByText("10000.00").length).toBeGreaterThan(0);
  });

  it("пардохти постшуда таҳрир намешавад — танҳо сторно", async () => {
    setup({ permissions: ["finance.view", "finance.record_payment"] });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await userEvent.click(screen.getByRole("button", { name: "PAY-2026-000001" }));

    expect(
      await screen.findByRole("button", { name: t("finance.common.action.reverse") })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("finance.common.action.post") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("finance.common.action.allocate") })).toBeNull();
    expect(screen.getByText(t("finance.payments.reverseHint"))).toBeInTheDocument();
  });

  it("пардохти draft пост, тақсим ва бекоркуниро мегирад", async () => {
    setup({
      permissions: ["finance.view", "finance.record_payment"],
      handlers: { [LIST]: () => paginated([makePayment({ status: "draft" })]) },
    });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await userEvent.click(screen.getByRole("button", { name: "PAY-2026-000001" }));

    expect(
      await screen.findByRole("button", { name: t("finance.common.action.post") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.common.action.allocate") })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("finance.common.action.reverse") })).toBeNull();
  });

  it("тақсим ба сервер бо `expected_version` меравад", async () => {
    const http = setup({
      permissions: ["finance.view", "finance.record_payment"],
      handlers: {
        [LIST]: () => paginated([makePayment({ status: "draft" })]),
        [ALLOCATE]: () => [makePaymentAllocation({ amount: "10000.00" })],
      },
    });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await userEvent.click(screen.getByRole("button", { name: "PAY-2026-000001" }));
    await userEvent.click(
      await screen.findByRole("button", { name: t("finance.common.action.allocate") })
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    await waitFor(() => {
      expect(http.last(ALLOCATE)?.body).toMatchObject({
        expected_version: 3,
        allocations: [{ invoice: "inv-1", amount: "10000.00" }],
      });
    });
  });

  it("бе `record_payment` ягон амали пардохт нест", async () => {
    setup({ permissions: ["finance.view"] });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await userEvent.click(screen.getByRole("button", { name: "PAY-2026-000001" }));

    await screen.findByText(t("finance.paymentAllocations.rule"));
    for (const key of [
      "finance.common.action.post",
      "finance.common.action.reverse",
      "finance.common.action.allocate",
      "finance.common.action.cancelDocument",
    ]) {
      expect(screen.queryByRole("button", { name: t(key) })).toBeNull();
    }
  });

  it("хатои реестр бо `request_id` ва тугмаи такрор меояд", async () => {
    setup({
      handlers: {
        [LIST]: () => {
          throw apiError(500, "internal_error", { requestId: "req-500" });
        },
      },
    });
    renderWithLocale(<PaymentsPage />);

    expect(await screen.findByText("req-500")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.common.retry") })
    ).toBeInTheDocument();
  });
});
