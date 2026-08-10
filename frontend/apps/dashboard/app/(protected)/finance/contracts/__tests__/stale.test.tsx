// Тести диалоги 409 `stale_version` дар молия.
//
// Дар молия ин ҳолати ХАТАРНОК аст: ҳамон шартномаро ду нафар ҳамзамон
// тағйир дода метавонанд. Роҳи «хомӯшона аз нав фиристодан» набояд вуҷуд
// дошта бошад — корбар бояд рақами НАВро бинад.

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
const SUSPEND = "/finance/contracts/con-1/suspend/";

function setup(handlers: Record<string, RouteHandler> = {}): TestFinanceHttp {
  const { client, http } = makeFinanceClient({
    [CONTRACT]: () => makeContract(),
    [SUMMARY]: () => makeContractSummary(),
    "/finance/contract-revisions/": () => paginated([]),
    "/finance/contract-milestones/": () => paginated([]),
    "/finance/invoices/": () => paginated([]),
    "/finance/commitments/com-1/": () => makeCommitment(),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["finance.view", "finance.manage_contract"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/contracts/con-1");
  setTestParams({ contractId: "con-1" });
  auth.state = null;
});

async function openSuspendAndConfirm(): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", { name: t("finance.common.action.suspend") })
  );
  // `suspend` сабаби ҲАТМӢ дорад (`_require_reason`-и backend).
  expect(screen.getByRole("button", { name: t("finance.common.confirm") })).toBeDisabled();
  await userEvent.type(
    screen.getByLabelText(new RegExp(t("finance.common.field.reason"))),
    "корҳо истода шуданд"
  );
  await userEvent.click(screen.getByRole("button", { name: t("finance.common.confirm") }));
}

describe("409 stale_version", () => {
  it("диалоги ихтилофи версия бо `request_id` ва тугмаи «аз нав бор кардан»", async () => {
    const http = setup({
      [SUSPEND]: () => {
        throw apiError(409, "stale_version", { requestId: "req-409" });
      },
    });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    await openSuspendAndConfirm();

    await waitFor(() => {
      expect(http.last(SUSPEND)?.body).toMatchObject({ expected_version: 3 });
    });

    expect(await screen.findByText(t("finance.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText("req-409")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.common.reload") })
    ).toBeInTheDocument();
  });

  it("«аз нав бор кардан» маълумоти тозаро мегирад ва диалогро мебандад", async () => {
    let staleOnce = true;
    let version = 3;
    setup({
      [SUSPEND]: () => {
        if (staleOnce) {
          staleOnce = false;
          version = 7;
          throw apiError(409, "stale_version", { requestId: "req-409" });
        }
        return makeContract({ status: "suspended", row_version: version + 1 });
      },
      [CONTRACT]: () => makeContract({ row_version: version }),
    });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    await openSuspendAndConfirm();
    await screen.findByText(t("finance.errors.stale_version"));

    await userEvent.click(screen.getByRole("button", { name: t("finance.common.reload") }));

    await waitFor(() => {
      expect(screen.queryByText(t("finance.errors.stale_version"))).toBeNull();
    });
  });

  it("хатои 403 диалоги stale-ро НАМЕКУШОЯД — паём дар ҳамон диалог мемонад", async () => {
    setup({
      [SUSPEND]: () => {
        throw apiError(403, "permission_denied", {
          requestId: "req-403",
          details: { required_permission: "finance.manage_contract" },
        });
      },
    });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    await openSuspendAndConfirm();

    expect(await screen.findByText(t("finance.errors.permission_denied"))).toBeInTheDocument();
    expect(screen.queryByText(t("finance.errors.stale_version"))).toBeNull();
  });
});
