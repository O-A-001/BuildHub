// Тестҳои `/finance/invoices/[invoiceId]`: сатрҳо, ҷамъҳои СЕРВЕР ва қарзи
// боқимонда пас аз пардохти ҚИСМАН.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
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
  makePaymentAllocation,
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
const ALLOCATIONS = "/finance/payment-allocations/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [INVOICE]: () => makeInvoice(),
    [SUMMARY]: () => makeInvoiceSummary(),
    [ALLOCATIONS]: () => paginated([makePaymentAllocation()]),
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

describe("сатрҳо ва ҷамъҳои сервер", () => {
  it("сатри ҳисобнома бо миқдор, нарх ва маблағи СЕРВЕР render мешавад", async () => {
    setup({});
    renderWithLocale(<InvoiceDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    expect(screen.getByText("Семент М400")).toBeInTheDocument();
    expect(screen.getByText("120.000")).toBeInTheDocument();
    expect(screen.getByText("250.0000")).toBeInTheDocument();
    // `amount` -и сатр ва `subtotal`-и сарлавҳа ҳарду 30000.00-и серверанд.
    expect(screen.getAllByText("30000.00").length).toBeGreaterThan(1);
  });

  it("ҷамъи умумӣ, андоз ва тахфиф айнан аз сервер меоянд", async () => {
    setup({});
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    expect(screen.getByText("4500.00")).toBeInTheDocument();
    expect(screen.getByText("34500.00 TJS")).toBeInTheDocument();
    expect(screen.getAllByText(t("finance.common.serverCalculated")).length).toBeGreaterThan(0);
  });

  it("пардохти ҚИСМАН қарзи боқимондаи серверро нишон медиҳад", async () => {
    setup({});
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    // 34500.00 − 10000.00 = 24500.00, вале рақамро СЕРВЕР дод.
    expect(
      screen.getAllByText(t("finance.invoiceStatus.partially_paid")).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("10000.00").length).toBeGreaterThan(0);
    expect(screen.getByText("24500.00 TJS")).toBeInTheDocument();
    expect(screen.getAllByText(t("finance.common.term.outstanding")).length).toBeGreaterThan(0);
  });

  it("ҳисобномаи пурра пардохтшуда қарзи сифр дорад", async () => {
    setup({
      handlers: {
        [INVOICE]: () =>
          makeInvoice({
            status: "paid",
            paid_amount: "34500.00",
            outstanding_amount: "0.00",
          }),
        [SUMMARY]: () =>
          makeInvoiceSummary({ paid_amount: "34500.00", outstanding_amount: "0.00" }),
      },
    });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    expect(screen.getByText("0.00 TJS")).toBeInTheDocument();
    expect(screen.getAllByText(t("finance.invoiceStatus.paid")).length).toBeGreaterThan(0);
  });

  it("пардохтҳо аз РЕЕСТРИ ТАҚСИМ меоянд, на аз `payments?invoice=`", async () => {
    const http = setup({});
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    expect(http.last(ALLOCATIONS)?.params).toMatchObject({ invoice: "inv-1" });
    expect(
      screen.getByRole("heading", { level: 2, name: t("finance.invoices.paymentsTitle") })
    ).toBeInTheDocument();
  });

  it("ҳисобномаи набуда ҳолати 404-и ошкоро бо `request_id` медиҳад", async () => {
    setup({
      handlers: {
        [INVOICE]: () => {
          throw apiError(404, "invoice_not_found", { requestId: "req-404" });
        },
      },
    });
    renderWithLocale(<InvoiceDetailPage />);

    expect(await screen.findByText(t("finance.common.notFound"))).toBeInTheDocument();
    expect(screen.getByText(t("finance.errors.invoice_not_found"))).toBeInTheDocument();
    expect(screen.getByText("req-404")).toBeInTheDocument();
    // 404 такрор кардан бемаъно аст — тугмаи «Такрор» набояд бошад.
    expect(screen.queryByRole("button", { name: t("finance.common.retry") })).toBeNull();
  });
});
