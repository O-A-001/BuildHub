// Пардохтҳо, расид ва ҳуҷҷатҳо (Phase 9.3/9.5).
//
// Даъвоҳои муҳим:
//   * `pending` ҳамчун «Дар интизори тасдиқ» навишта мешавад, на «пардохт
//     шуд» ва на ҳамчун код (§96);
//   * тугмаи «Расид» ТАНҲО ҳангоми `has_receipt === true` вуҷуд дорад —
//     вагарна ҳар пахш ба 404 мебурд;
//   * расид ошкоро мегӯяд, ки ФИСКАЛӢ НЕСТ;
//   * рӯйхати ҳуҷҷатҳо бе ҳуҷҷат тугмаи боргирӣ намесозад.

import React from "react";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import DocumentsPage from "../../(portal)/documents/page";
import ReceiptPage from "../../(portal)/payments/[paymentId]/receipt/page";
import PaymentsPage from "../../(portal)/payments/page";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import {
  FAKE_PAYMENT_ID,
  fakeDocument,
  fakeMe,
  fakePayment,
  fakePaymentProof,
  fakeReceipt,
  moneyText,
  page,
  renderPortal,
} from "./_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

const PAYMENTS_PATH = "/portal/payments/";
const PROOFS_PATH = "/portal/payment-proofs/";
const RECEIPT_PATH = `/portal/payments/${FAKE_PAYMENT_ID}/receipt/`;
const DOCUMENTS_PATH = "/portal/documents/";

describe("payments page", () => {
  beforeEach(() => {
    resetNavigation("/payments");
  });

  it("says «awaiting confirmation» for a pending payment, never the raw code", async () => {
    installFetch({
      ...SESSION,
      [PAYMENTS_PATH]: { status: 200, body: page([fakePayment({ status: "pending" })]) },
      [PROOFS_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<PaymentsPage />);

    expect(
      await screen.findByText(t("customerPortal.payments.status.pending"))
    ).toBeInTheDocument();
    expect(
      screen.getByText(t("customerPortal.payments.method.bank_transfer"))
    ).toBeInTheDocument();

    const text = document.body.textContent ?? "";
    for (const raw of ["pending", "bank_transfer", "customerPortal."]) {
      expect(text, raw).not.toContain(raw);
    }
  });

  it("shows the receipt link only when the server issued a receipt", async () => {
    installFetch({
      ...SESSION,
      [PAYMENTS_PATH]: {
        status: 200,
        body: page([fakePayment({ has_receipt: false, status: "pending" })]),
      },
      [PROOFS_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<PaymentsPage />);

    await screen.findByText(t("customerPortal.payments.status.pending"));
    expect(
      screen.queryByRole("link", { name: t("customerPortal.receipts.action") })
    ).not.toBeInTheDocument();
  });

  it("links to the printable receipt when one exists", async () => {
    installFetch({
      ...SESSION,
      [PAYMENTS_PATH]: { status: 200, body: page([fakePayment()]) },
      [PROOFS_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<PaymentsPage />);

    expect(
      await screen.findByRole("link", { name: t("customerPortal.receipts.action") })
    ).toHaveAttribute("href", `/payments/${FAKE_PAYMENT_ID}/receipt`);
  });

  it("offers the proof upload form with all three fields", async () => {
    installFetch({
      ...SESSION,
      [PAYMENTS_PATH]: { status: 200, body: page([fakePayment()]) },
      [PROOFS_PATH]: { status: 200, body: page([fakePaymentProof()]) },
    });
    renderPortal(<PaymentsPage />);

    expect(
      await screen.findByLabelText(t("customerPortal.proofs.field.file"))
    ).toBeInTheDocument();
    expect(screen.getByLabelText(t("customerPortal.proofs.field.amount"))).toBeInTheDocument();
    expect(screen.getByLabelText(t("customerPortal.proofs.field.paidAt"))).toBeInTheDocument();
    // Ҳолати далел низ ҳамчун ҷумла меояд.
    expect(screen.getByText(t("customerPortal.proofs.status.submitted"))).toBeInTheDocument();
  });

  it("turns a 403 into a readable sentence", async () => {
    installFetch({
      ...SESSION,
      [PAYMENTS_PATH]: apiError(403, "customer_access_denied"),
      [PROOFS_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<PaymentsPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.errors.customer_access_denied"));
    expect(document.body.textContent).not.toContain("customer_access_denied");
  });
});

describe("receipt page", () => {
  beforeEach(() => {
    resetNavigation(`/payments/${FAKE_PAYMENT_ID}/receipt`);
    setTestParams({ paymentId: FAKE_PAYMENT_ID });
  });

  it("prints the frozen snapshot and states that it is not a fiscal document", async () => {
    installFetch({ ...SESSION, [RECEIPT_PATH]: { status: 200, body: fakeReceipt() } });
    renderPortal(<ReceiptPage />);

    expect(await screen.findByText("RC-000005")).toBeInTheDocument();
    // Маблағ ду бор меояд: дар худи расид ва дар сатри тақсимот — ҳарду
    // ҳамон рақами snapshot-и ЯХКАРДАанд.
    expect(screen.getAllByText(moneyText("tg", "10000.00", "TJS"))).toHaveLength(2);
    expect(screen.getByText(t("customerPortal.receipts.notFiscal"))).toBeInTheDocument();
    // Усул низ ҷумла аст, на код.
    expect(
      screen.getByText(t("customerPortal.payments.method.bank_transfer"))
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("bank_transfer");
  });

  it("keeps the print button outside the printed area", async () => {
    installFetch({ ...SESSION, [RECEIPT_PATH]: { status: 200, body: fakeReceipt() } });
    renderPortal(<ReceiptPage />);

    const button = await screen.findByRole("button", {
      name: t("customerPortal.receipts.print"),
    });
    // `.no-print` дар `@media print` пинҳон мешавад — тугма дар коғаз
    // ҳамчун росткунҷаи сиёҳ намебарояд.
    expect(button.parentElement?.className).toContain("no-print");
  });

  it("explains a missing receipt instead of showing an empty page", async () => {
    installFetch({ ...SESSION, [RECEIPT_PATH]: apiError(404, "customer_document_not_found") });
    renderPortal(<ReceiptPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.errors.customer_document_not_found"));
    expect(
      screen.getByRole("link", { name: t("customerPortal.common.action.back") })
    ).toHaveAttribute("href", "/payments");
  });
});

describe("documents page", () => {
  beforeEach(() => {
    resetNavigation("/documents");
  });

  it("shows no download button when there is no document", async () => {
    installFetch({ ...SESSION, [DOCUMENTS_PATH]: { status: 200, body: page([]) } });
    renderPortal(<DocumentsPage />);

    expect(await screen.findByText(t("customerPortal.documents.empty"))).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("customerPortal.documents.download") })
    ).not.toBeInTheDocument();
  });

  it("shows the document type as a sentence and a download button", async () => {
    installFetch({ ...SESSION, [DOCUMENTS_PATH]: { status: 200, body: page([fakeDocument()]) } });
    renderPortal(<DocumentsPage />);

    expect(
      await screen.findByRole("button", { name: t("customerPortal.documents.download") })
    ).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.documents.type.contract"))).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("customer_visible");
  });
});
