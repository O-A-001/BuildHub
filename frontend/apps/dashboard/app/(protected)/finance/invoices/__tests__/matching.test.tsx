// Тестҳои ПАНЕЛИ МУТОБИҚАТИ СЕҶОНИБА: фармоиш ↔ қабули мол ↔ ҳисобнома.
//
// Ҳар шаш flag-и `INVOICE_MATCH_FLAGS` бояд матни худро дошта бошад — рамзи
// хом (`quantity_variance`) ҳеҷ гоҳ ба корбар нарасад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { INVOICE_MATCH_FLAGS } from "@buildhub/types/src/finance";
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
  makeMatchLine,
  makeMatchResult,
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
const MATCH = "/finance/invoices/inv-1/match/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [INVOICE]: () => makeInvoice({ match_status: "not_required", match_flags: [] }),
    [SUMMARY]: () => makeInvoiceSummary(),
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

describe("ҳолати захирашудаи мутобиқат", () => {
  it("то даъвати ошкоро тафсилот нест ва инро ошкоро мегӯяд", async () => {
    setup({});
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    expect(screen.getByText(t("finance.invoices.matchNotRun"))).toBeInTheDocument();
    expect(screen.getAllByText(t("finance.matchStatus.not_required")).length).toBeGreaterThan(0);
    expect(screen.getByText(t("finance.invoices.matchNoFlags"))).toBeInTheDocument();
  });

  it("flag-ҳои захирашудаи ҳуҷҷат бо МАТН, на бо рамзи хом render мешаванд", async () => {
    setup({
      handlers: {
        [INVOICE]: () =>
          makeInvoice({
            match_status: "variance",
            match_flags: ["over_invoice", "missing_receipt"],
          }),
      },
    });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    expect(screen.getAllByText(t("finance.matchFlag.over_invoice")).length).toBeGreaterThan(0);
    expect(screen.getAllByText(t("finance.matchFlag.missing_receipt")).length).toBeGreaterThan(0);
    expect(screen.queryByText("over_invoice")).toBeNull();
    expect(screen.queryByText("missing_receipt")).toBeNull();
  });
});

describe("даъвати `match/`", () => {
  it("се тараф (фармоиш/қабул/ҳисобнома), таҳаммул ва лаҳзаи санҷиш меоянд", async () => {
    const http = setup({ handlers: { [MATCH]: () => makeMatchResult() } });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.match") })
    );

    // `match/` маҳз `POST` аст — он `match_status`-и ҳуҷҷатро МЕНАВИСАД.
    await waitFor(() => {
      expect(http.last(MATCH)?.method).toBe("post");
    });

    expect(await screen.findByText("100.000")).toBeInTheDocument(); // ordered
    expect(screen.getByText("90.000")).toBeInTheDocument(); // received
    expect(screen.getAllByText("120.000").length).toBeGreaterThan(0); // invoiced
    expect(screen.getByText("240.0000")).toBeInTheDocument(); // po_price
    expect(
      screen.getByText(`${t("finance.invoices.matchTolerance")}: 2.00`)
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${t("finance.invoices.matchCheckedAt")}: 2026-08-09T08:05:00Z`)
    ).toBeInTheDocument();
  });

  it("натиҷа ҳолати мутобиқати сарлавҳаро ҳамон лаҳза нав мекунад", async () => {
    setup({ handlers: { [MATCH]: () => makeMatchResult() } });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    expect(screen.getAllByText(t("finance.matchStatus.not_required")).length).toBeGreaterThan(0);

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.match") })
    );

    expect(
      (await screen.findAllByText(t("finance.matchStatus.variance"))).length
    ).toBeGreaterThan(0);
  });

  it.each(INVOICE_MATCH_FLAGS)("flag-и `%s` матни маҳаллисозишудаи худро дорад", async (flag) => {
    setup({
      handlers: {
        [MATCH]: () =>
          makeMatchResult({
            match_status: "variance",
            match_flags: [flag],
            lines: [makeMatchLine({ flags: [flag] })],
          }),
      },
    });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.match") })
    );

    const label = t(`finance.matchFlag.${flag}`);
    expect((await screen.findAllByText(label)).length).toBeGreaterThan(0);
    expect(screen.queryByText(flag)).toBeNull();
  });

  it("натиҷаи БЕ тафовут сатри тафсилот надорад", async () => {
    setup({
      handlers: {
        [MATCH]: () =>
          makeMatchResult({ match_status: "matched", match_flags: [], lines: [] }),
      },
    });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.match") })
    );

    expect(
      (await screen.findAllByText(t("finance.invoices.matchNoFlags"))).length
    ).toBeGreaterThan(0);
  });

  it("хатои `invoice_match_failed` graceful нишон дода мешавад", async () => {
    setup({
      handlers: {
        [MATCH]: () => {
          throw apiError(422, "invoice_match_failed", { requestId: "req-match" });
        },
      },
    });
    renderWithLocale(<InvoiceDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "INV-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.match") })
    );

    expect(
      await screen.findByText(t("finance.errors.invoice_match_failed"))
    ).toBeInTheDocument();
    expect(screen.getByText("req-match")).toBeInTheDocument();
  });
});
