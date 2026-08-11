// Шартномаҳо: рӯйхат ва тафсилот (Phase 9.3).
//
// Ду хатари ин экран:
//   * коди ҳолат (`awaiting_signature`) ба ҷои ҷумла (§96);
//   * тугмаи «Боргирӣ» ҳатто вақте ки ҳуҷҷат НЕСТ — он ҳамеша ба хато мебурд.
// Ҳарду ин ҷо ошкоро санҷида мешаванд.

import React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { translate } from "@buildhub/i18n";
import ContractDetailPage from "../../(portal)/contracts/[contractId]/page";
import ContractsPage from "../../(portal)/contracts/page";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import {
  FAKE_CONTRACT_ID,
  FAKE_DOCUMENT_ID,
  fakeContractDetail,
  fakeContractListItem,
  fakeDocument,
  fakeMe,
  moneyText,
  page,
  renderPortal,
} from "./_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

const LIST_PATH = "/portal/contracts/";
const DETAIL_PATH = `/portal/contracts/${FAKE_CONTRACT_ID}/`;
// Саҳифаи тафсилот ҳуҷҷатҳоро бо ФИЛТРи `contract` мепурсад, бинобар ин
// калиди дубл бояд query-и ҳамонро дар бар гирад: `installFetch` аз рӯи
// ОХИРИ URL мутобиқат мекунад ва `/portal/documents/`-и холӣ ба ин дархост
// намерасад.
const DOCUMENTS_PATH = `/portal/documents/?contract=${FAKE_CONTRACT_ID}`;
const DOWNLOAD_PATH = `/portal/documents/${FAKE_DOCUMENT_ID}/download/`;

/** UUID дар ҳар шакл (регистр фарқ надорад). */
const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe("contracts list page", () => {
  beforeEach(() => {
    resetNavigation("/contracts");
  });

  it("writes the state as a sentence, never as a code", async () => {
    installFetch({ ...SESSION, [LIST_PATH]: { status: 200, body: page([fakeContractListItem()]) } });
    renderPortal(<ContractsPage />);

    expect(
      await screen.findByText(t("customerPortal.contracts.status.awaiting_signature"))
    ).toBeInTheDocument();
    expect(
      screen.getByText(t("customerPortal.contracts.type.sale_contract"))
    ).toBeInTheDocument();

    const text = document.body.textContent ?? "";
    for (const raw of ["awaiting_signature", "sale_contract", "customerPortal."]) {
      expect(text, raw).not.toContain(raw);
    }
  });

  it("formats the contract amount from the Decimal string", async () => {
    installFetch({ ...SESSION, [LIST_PATH]: { status: 200, body: page([fakeContractListItem()]) } });
    renderPortal(<ContractsPage />);

    expect(await screen.findByText(moneyText("tg", "250000.00", "TJS"))).toBeInTheDocument();
  });

  it("says the list is empty instead of showing an error", async () => {
    installFetch({ ...SESSION, [LIST_PATH]: { status: 200, body: page([]) } });
    renderPortal(<ContractsPage />);

    expect(await screen.findByText(t("customerPortal.contracts.empty"))).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("turns a network failure into a sentence with a retry button", async () => {
    installFetch({ ...SESSION });
    renderPortal(<ContractsPage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("customerPortal.common.action.retry") })
    ).toBeInTheDocument();
  });
});

describe("contract detail page", () => {
  beforeEach(() => {
    resetNavigation(`/contracts/${FAKE_CONTRACT_ID}`);
    setTestParams({ contractId: FAKE_CONTRACT_ID });
  });

  it("shows the parties and the related documents", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakeContractDetail() },
      [DOCUMENTS_PATH]: {
        status: 200,
        // Ном ҚАСДАН аз матни `contracts.type.sale_contract` фарқ мекунад:
        // вагарна тест метавонист бо ҳамон ҷумлаи навъи шартнома «сабз»
        // шавад ва набудани рӯйхати ҳуҷҷатҳоро пинҳон кунад.
        body: page([fakeDocument({ title: "Замимаи №1" })]),
      },
    });
    renderPortal(<ContractDetailPage />);

    expect(await screen.findByRole("heading", { name: "CT-000012" })).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.contracts.party.buyer"))).toBeInTheDocument();
    expect(screen.getByText("Азиз Раҳимов")).toBeInTheDocument();
    expect(await screen.findByText("Замимаи №1")).toBeInTheDocument();
  });

  it("leaks no UUID into the DOM", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakeContractDetail() },
      [DOCUMENTS_PATH]: { status: 200, body: page([fakeDocument()]) },
    });
    renderPortal(<ContractDetailPage />);

    await screen.findByRole("heading", { name: "CT-000012" });
    expect(document.body.textContent ?? "").not.toMatch(UUID_PATTERN);
  });

  it("offers a download button only when a document exists", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakeContractDetail({ documents_count: 0 }) },
      [DOCUMENTS_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<ContractDetailPage />);

    expect(
      await screen.findByText(t("customerPortal.contracts.documents.empty"))
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("customerPortal.documents.download") })
    ).not.toBeInTheDocument();
  });

  it("asks the server for a fresh signed URL on every download click", async () => {
    const opened = vi.fn();
    // `window.open` дар jsdom амалӣ нашудааст — онро иваз мекунем, то тест
    // худи ҶАРАЁНро санҷад: дархости нав + кушодани ҳамон URL.
    Object.defineProperty(window, "open", { value: opened, writable: true });

    const fetched = installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: fakeContractDetail() },
      [DOCUMENTS_PATH]: { status: 200, body: page([fakeDocument()]) },
      [DOWNLOAD_PATH]: {
        status: 200,
        body: { url: "https://s3.example.com/signed", expires_in: 300, filename: "ct.pdf" },
      },
    });
    renderPortal(<ContractDetailPage />);

    const button = await screen.findByRole("button", {
      name: t("customerPortal.documents.download"),
    });
    await userEvent.click(button);

    expect(fetched.calls.some((call) => call.url.endsWith(DOWNLOAD_PATH))).toBe(true);
    expect(opened).toHaveBeenCalledWith(
      "https://s3.example.com/signed",
      "_blank",
      "noopener,noreferrer"
    );
  });

  it("translates a 404 and keeps a way back", async () => {
    installFetch({ ...SESSION, [DETAIL_PATH]: apiError(404, "customer_contract_not_found") });
    renderPortal(<ContractDetailPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.errors.customer_contract_not_found"));
    expect(alert.textContent).not.toContain("customer_contract_not_found");
    expect(
      screen.getByRole("link", { name: t("customerPortal.common.action.back") })
    ).toHaveAttribute("href", "/contracts");
  });
});
