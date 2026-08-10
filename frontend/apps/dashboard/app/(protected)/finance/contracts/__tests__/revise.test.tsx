// Тести ревизияи шартнома: маблағи шартномаи ТАСДИҚШУДА танҳо тавассути
// `revise/` иваз мешавад ва ҷавоб ҳам сабти ревизия, ҳам шартномаи навшударо
// дорад — саҳифа бояд фавран `current_value`-и НАВи серверро нишон диҳад.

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
  makeCommitment,
  makeContract,
  makeContractMilestone,
  makeContractRevision,
  makeContractSummary,
  makeFinanceClient,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/payables/__tests__/_support";
import ContractDetailPage from "../[contractId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const CONTRACT = "/finance/contracts/con-1/";
const SUMMARY = "/finance/contracts/con-1/summary/";
const REVISE = "/finance/contracts/con-1/revise/";

function setup(handlers: Record<string, RouteHandler> = {}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [CONTRACT]: () => makeContract(),
    [SUMMARY]: () => makeContractSummary(),
    "/finance/contract-revisions/": () => paginated([makeContractRevision()]),
    "/finance/contract-milestones/": () => paginated([makeContractMilestone()]),
    "/finance/invoices/": () => paginated([]),
    "/finance/commitments/com-1/": () => makeCommitment(),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["finance.view", "finance.approve_contract"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/contracts/con-1");
  setTestParams({ contractId: "con-1" });
  auth.state = null;
});

describe("ревизияи маблағи шартнома", () => {
  it("бе `value_delta` тасдиқ баста аст ва дархост намеравад", async () => {
    const http = setup();
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.revise") })
    );
    expect(screen.getByRole("button", { name: t("finance.common.confirm") })).toBeDisabled();
    expect(http.last(REVISE)).toBeUndefined();
  });

  it("`value_delta`, сабаб ва `expected_version` ба сервер мераванд", async () => {
    const http = setup({
      [REVISE]: () => ({
        revision: makeContractRevision({ id: "rev-2", sequence: 2, value_delta: "8000.00" }),
        contract: makeContract({ current_value: "140000.00", row_version: 4 }),
      }),
    });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.revise") })
    );
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.contractRevisions.valueDelta"))),
      "8000.00"
    );
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.common.field.reason"))),
      "иловаи ҳаҷм"
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    await waitFor(() => {
      expect(http.last(REVISE)?.body).toMatchObject({
        value_delta: "8000.00",
        reason: "иловаи ҳаҷм",
        expected_version: 3,
      });
    });

    // Маблағи НАВи сервер, на ҳисоби клиент.
    expect(await screen.findByText("140000.00 TJS")).toBeInTheDocument();
  });

  it("маблағи манфӣ (камкунии ҳаҷм) ҳамон роҳро мегузарад", async () => {
    const http = setup({
      [REVISE]: () => ({
        revision: makeContractRevision({ id: "rev-3", sequence: 3, value_delta: "-5000.00" }),
        contract: makeContract({ current_value: "127000.00", row_version: 4 }),
      }),
    });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.revise") })
    );
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.contractRevisions.valueDelta"))),
      "-5000.00"
    );
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.common.field.reason"))),
      "камкунии ҳаҷм"
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    await waitFor(() => {
      expect(http.last(REVISE)?.body).toMatchObject({ value_delta: "-5000.00" });
    });
    expect(await screen.findByText("127000.00 TJS")).toBeInTheDocument();
  });

  it("хатои 422-и қоидаи домен дар ҲАМОН диалог graceful нишон дода мешавад", async () => {
    setup({
      [REVISE]: () => {
        throw apiError(422, "contract_value_invalid", { requestId: "req-422" });
      },
    });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("finance.common.action.revise") })
    );
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.contractRevisions.valueDelta"))),
      "999999.00"
    );
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("finance.common.field.reason"))),
      "хато"
    );
    await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));

    expect(
      await screen.findByText(t("finance.errors.contract_value_invalid"))
    ).toBeInTheDocument();
    // Ин ихтилофи версия НЕСТ — диалоги «нав кунед» набояд кушода шавад.
    expect(screen.queryByText(t("finance.errors.stale_version"))).toBeNull();
  });
});
