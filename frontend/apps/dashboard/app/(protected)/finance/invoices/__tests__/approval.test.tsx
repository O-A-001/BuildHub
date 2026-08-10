// Тестҳои тасдиқи ҳисобнома — ДАРВОЗАИ ПУЛ.
//
// Тасдиқ иҷозати ҶУДО (`finance.approve_invoice`) мехоҳад: агар он бо
// `manage_invoice` мегузашт, ҳамон як муҳосиб ҳам ҳуҷҷат месохт, ҳам онро
// тасдиқ мекард ва тақсими вазифаҳо нест мешуд. Гейти UI қарори ниҳоӣ нест —
// ҷавоби 403-и сервер бояд graceful нишон дода шавад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  apiError,
  makeFinanceClient,
  makeInvoice,
  makeInvoiceSummary,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/payables/__tests__/_support";
import InvoiceDetailPage from "../[invoiceId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const INVOICE = "/finance/invoices/inv-1/";
const SUMMARY = "/finance/invoices/inv-1/summary/";
const APPROVE = "/finance/invoices/inv-1/approve/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [INVOICE]: () => makeInvoice({ status: "submitted", paid_amount: "0.00" }),
    [SUMMARY]: () => makeInvoiceSummary({ paid_amount: "0.00" }),
    "/finance/payment-allocations/": () => paginated([]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/invoices/inv-1");
  setTestParams({ invoiceId: "inv-1" });
  auth.state = null;
});

describe("гейти UI-и тасдиқ", () => {
  it("бо `manage_invoice` танҳо фиристодан/бекор кардан ҳаст, тасдиқ НЕ", async () => {
    setup({ permissions: ["finance.view", "finance.manage_invoice"] });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    expect(
      screen.getByRole("button", { name: t("finance.common.action.reopen") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.common.action.cancelDocument") })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("finance.common.action.approve") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("finance.common.action.reject") })).toBeNull();
  });

  it("бо `approve_invoice` тугмаҳои тасдиқ ва рад пайдо мешаванд", async () => {
    setup({ permissions: ["finance.view", "finance.approve_invoice"] });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    expect(
      screen.getByRole("button", { name: t("finance.common.action.approve") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.common.action.reject") })
    ).toBeInTheDocument();
  });

  it("ҳисобномаи баҳсӣ то ҳалли баҳс пардохт намешавад ва инро мегӯяд", async () => {
    setup({
      permissions: ["finance.view", "finance.approve_invoice"],
      handlers: {
        [INVOICE]: () => makeInvoice({ status: "approved" }),
      },
    });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.invoices.action.dispute") })
    );
    expect(screen.getByText(t("finance.invoices.disputeHint"))).toBeInTheDocument();
  });

  it("рад бе сабаб фиристода намешавад", async () => {
    const http = setup({ permissions: ["finance.view", "finance.approve_invoice"] });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.reject") })
    );
    expect(screen.getByRole("button", { name: t("finance.common.confirm") })).toBeDisabled();
    expect(http.last("/finance/invoices/inv-1/reject/")).toBeUndefined();
  });
});

describe("403-и СЕРВЕР ҳангоми тасдиқ", () => {
  it("паём ва иҷозати лозимӣ дар ҳамон диалог graceful меоянд", async () => {
    // Гейти UI кушода аст (иҷозат дар токен ҳаст), вале сервер рад мекунад —
    // маҳз ҳамин ҳолат вақте рух медиҳад, ки нақши корбар нав иваз шудааст.
    const http = setup({
      permissions: ["finance.view", "finance.approve_invoice"],
      handlers: {
        [APPROVE]: () => {
          throw apiError(403, "permission_denied", {
            requestId: "req-403",
            details: { required_permission: "finance.approve_invoice" },
          });
        },
      },
    });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.approve") })
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    await waitFor(() => {
      expect(http.last(APPROVE)?.body).toMatchObject({ expected_version: 3 });
    });
    expect(await screen.findByText(t("finance.errors.permission_denied"))).toBeInTheDocument();
    // Ҳуҷҷат дар ҳолати кӯҳна мемонад — ҳеҷ «тасдиқи хаёлӣ» нест.
    expect(screen.getAllByText(t("finance.invoiceStatus.submitted")).length).toBeGreaterThan(0);
  });

  it("тасдиқи муваффақ ҳолати НАВи серверро мегузорад", async () => {
    setup({
      permissions: ["finance.view", "finance.approve_invoice"],
      handlers: {
        [APPROVE]: () => makeInvoice({ status: "approved", row_version: 4 }),
      },
    });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.approve") })
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    expect(
      (await screen.findAllByText(t("finance.invoiceStatus.approved"))).length
    ).toBeGreaterThan(0);
  });
});
