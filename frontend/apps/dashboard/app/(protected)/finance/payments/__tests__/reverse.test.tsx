// Тестҳои СТОРНОи пардохт.
//
// Сторно ҳуҷҷати НАВ месозад ва сатри кӯҳнаро тоза НАМЕКУНАД: ҷавоби сервер
// пардохти АСЛӢ бо `reversed_by`-и пуршуда аст. Такрори сторно 422
// `payment_already_reversed` мегирад.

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
const REVERSE = "/finance/payments/pay-1/reverse/";

function setup(handlers: Record<string, RouteHandler> = {}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [LIST]: () => paginated([makePayment()]),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["finance.view", "finance.record_payment", "finance.view_sensitive"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/payments");
  auth.state = null;
});

async function openReverse(): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: "PAY-2026-000001" }));
  await userEvent.click(
    await screen.findByRole("button", { name: t("finance.common.action.reverse") })
  );
}

describe("сторнои пардохт", () => {
  it("сабаб ҲАТМист — то он тасдиқ баста аст ва дархост намеравад", async () => {
    const http = setup();
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await openReverse();

    expect(screen.getByRole("heading", { name: t("finance.payments.reverseTitle") }))
      .toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("finance.common.confirm") })).toBeDisabled();
    expect(http.last(REVERSE)).toBeUndefined();
  });

  it("сабаб ва `expected_version` ба сервер мераванд; сатр `reversed` мешавад", async () => {
    const http = setup({
      [REVERSE]: () =>
        makePayment({ status: "reversed", reversed_by: "pay-2", row_version: 4 }),
    });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await openReverse();
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.common.field.reason"))),
      "пул хато рафт"
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    await waitFor(() => {
      expect(http.last(REVERSE)?.body).toMatchObject({
        reason: "пул хато рафт",
        expected_version: 3,
      });
    });

    // Сатри кӯҳна намемонад «postshuda» — ҳолати НАВи сервер меояд.
    expect(
      (await screen.findAllByText(t("finance.paymentStatus.reversed"))).length
    ).toBeGreaterThan(0);
    // Ҳуҷҷати сторно ба сатри аслӣ пайваст мешавад.
    expect(await screen.findByText(/pay-2/)).toBeInTheDocument();
  });

  it("пардохти сторношуда дигар ягон амал надорад", async () => {
    setup({
      [LIST]: () =>
        paginated([makePayment({ status: "reversed", reversed_by: "pay-2" })]),
    });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await userEvent.click(screen.getByRole("button", { name: "PAY-2026-000001" }));
    await screen.findByText(t("finance.paymentAllocations.rule"));

    expect(screen.queryByRole("button", { name: t("finance.common.action.reverse") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("finance.common.action.post") })).toBeNull();
  });

  it("такрори сторно 422 `payment_already_reversed` мегирад ва graceful нишон дода мешавад", async () => {
    setup({
      [REVERSE]: () => {
        throw apiError(422, "payment_already_reversed", { requestId: "req-422" });
      },
    });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await openReverse();
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.common.field.reason"))),
      "такрор"
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    expect(
      await screen.findByText(t("finance.errors.payment_already_reversed"))
    ).toBeInTheDocument();
    expect(screen.queryByText(t("finance.errors.stale_version"))).toBeNull();
  });

  it("409 `stale_version` диалоги «аз нав бор кардан»-ро мекушояд", async () => {
    setup({
      [REVERSE]: () => {
        throw apiError(409, "stale_version", { requestId: "req-409" });
      },
    });
    renderWithLocale(<PaymentsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.payments.title") });

    await openReverse();
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.common.field.reason"))),
      "сторно"
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    expect(await screen.findByText(t("finance.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText("req-409")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.common.reload") })
    ).toBeInTheDocument();
  });
});
