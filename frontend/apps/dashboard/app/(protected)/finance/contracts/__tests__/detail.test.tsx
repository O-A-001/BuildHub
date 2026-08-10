// Тестҳои `/finance/contracts/[contractId]`: ҷамъҳои СЕРВЕР, нигоҳдошт,
// марҳилаҳо ва тугмаҳои амал аз рӯи status + permission.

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

export function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestFinanceHttp {
  const handlers: Record<string, RouteHandler> = {
    [CONTRACT]: () => makeContract(),
    [SUMMARY]: () => makeContractSummary(),
    "/finance/contract-revisions/": () => paginated([makeContractRevision()]),
    "/finance/contract-milestones/": () => paginated([makeContractMilestone()]),
    "/finance/invoices/": () => paginated([]),
    "/finance/commitments/com-1/": () => makeCommitment(),
    ...options.handlers,
  };
  const { client, http } = makeFinanceClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["finance.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/finance/contracts/con-1");
  setTestParams({ contractId: "con-1" });
  auth.state = null;
});

describe("ҷамъҳои шартнома аз СЕРВЕР", () => {
  it("маблағи ҷорӣ, ҷамъи сатрҳо ва ӯҳдадории кушода айнан аз сервер меоянд", async () => {
    setup({});
    renderWithLocale(<ContractDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    // `current_value` = кэши сервер, на `original_value + Σdelta`-и клиент.
    expect(screen.getByText("132000.00 TJS")).toBeInTheDocument();
    expect(screen.getAllByText("120000.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("98000.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText(t("finance.common.serverCalculated")).length).toBeGreaterThan(0);
  });

  it("нигоҳдошт танҳо пайгирӣ аст ва инро ошкоро мегӯяд", async () => {
    setup({});
    renderWithLocale(<ContractDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });
    expect(screen.getByText(t("finance.contracts.retentionTitle"))).toBeInTheDocument();
    expect(screen.getAllByText(t("finance.contracts.retentionHint")).length).toBeGreaterThan(0);
    expect(screen.getByText("6000.00")).toBeInTheDocument();
  });

  it("марҳилаҳо ва ревизияҳои сервер render мешаванд", async () => {
    setup({});
    renderWithLocale(<ContractDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });
    expect(screen.getByText("Анҷоми таҳкурсӣ")).toBeInTheDocument();
    // Ревизия ҳам дар ҷадвал, ҳам дар таърихи ҳуҷҷат меояд.
    expect(screen.getAllByText("Илова кардани ошёнаи техникӣ").length).toBe(2);
    expect(screen.getAllByText("12000.00").length).toBeGreaterThan(0);
  });

  it("ҳангоми набудани ӯҳдадорӣ сабаби онро мефаҳмонад", async () => {
    setup({
      handlers: {
        [SUMMARY]: () => makeContractSummary({ commitment_id: null, commitment_open: null }),
        [CONTRACT]: () => makeContract({ status: "draft" }),
      },
    });
    renderWithLocale(<ContractDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });
    expect(screen.getByText(t("finance.contracts.commitmentPending"))).toBeInTheDocument();
  });
});

describe("амалҳо аз рӯи status + permission", () => {
  it("шартномаи фаъол бо `manage_contract` боздоштан/анҷом дорад, вале қатъ не", async () => {
    setup({ permissions: ["finance.view", "finance.manage_contract"] });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    expect(
      screen.getByRole("button", { name: t("finance.common.action.suspend") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.common.action.complete") })
    ).toBeInTheDocument();
    // `terminate` ва `revise` ваколати ТАСДИҚро мехоҳанд.
    expect(
      screen.queryByRole("button", { name: t("finance.common.action.terminate") })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: t("finance.common.action.revise") })).toBeNull();
  });

  it("бо `approve_contract` тағйири маблағ ва қатъ пайдо мешаванд", async () => {
    setup({ permissions: ["finance.view", "finance.approve_contract"] });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    expect(
      screen.getByRole("button", { name: t("finance.common.action.revise") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.common.action.terminate") })
    ).toBeInTheDocument();
  });

  it("шартномаи draft танҳо фиристодан ва бекор кардан дорад", async () => {
    setup({
      permissions: ["finance.view", "finance.manage_contract", "finance.approve_contract"],
      handlers: { [CONTRACT]: () => makeContract({ status: "draft" }) },
    });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    expect(
      screen.getByRole("button", { name: t("finance.common.action.submit") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("finance.common.action.cancelDocument") })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("finance.common.action.revise") })).toBeNull();
  });

  it("шартномаи иҷрошуда ягон амал надорад — ҳуҷҷати баста зинда намешавад", async () => {
    setup({
      permissions: ["finance.view", "finance.manage_contract", "finance.approve_contract"],
      handlers: { [CONTRACT]: () => makeContract({ status: "completed" }) },
    });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    for (const key of [
      "finance.common.action.submit",
      "finance.common.action.approve",
      "finance.common.action.activate",
      "finance.common.action.suspend",
      "finance.common.action.complete",
      "finance.common.action.terminate",
      "finance.common.action.revise",
      "finance.common.action.cancelDocument",
    ]) {
      expect(screen.queryByRole("button", { name: t(key) })).toBeNull();
    }
  });

  it("бе иҷозати навишт ягон тугмаи амал нест", async () => {
    setup({ permissions: ["finance.view"] });
    renderWithLocale(<ContractDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "CON-2026-000001" });

    expect(screen.queryByRole("button", { name: t("finance.common.action.suspend") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("finance.common.action.revise") })).toBeNull();
  });
});
