// Тестҳои муҳаррири ТАҚСИМ.
//
// ИНВАРИАНТИ марказӣ (`services_cost.allocate`): `Σ allocations ≤
// transaction.amount`. Тақсими ҚИСМАН иҷозат аст; боқимонда дар
// `unallocated_amount` мемонад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  apiError,
  makeAllocation,
  makeCostTransaction,
  makeFinanceClient,
  paginated,
  type RouteHandler,
  type TestFinanceHttp,
} from "../../../../features/finance/insights/__tests__/_support";
import FinanceCostsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(options: { handlers?: Record<string, RouteHandler> } = {}): TestFinanceHttp {
  const handlers: Record<string, RouteHandler> = {
    [PATHS.costTransactions]: () => paginated([makeCostTransaction({ row_version: 4 })]),
    [PATHS.transfers]: () => paginated([]),
    ...options.handlers,
  };
  const { client, http } = makeFinanceClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["finance.view", "finance.manage_cost"],
  });
  return http;
}

async function openEditor(): Promise<void> {
  renderWithLocale(<FinanceCostsPage />);
  await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });
  fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.allocate") }));
  await screen.findByRole("heading", { level: 2, name: t("finance.costAllocations.createTitle") });
}

/**
 * Тугмаи тасдиқи ДИАЛОГ.
 *
 * Тугмаи «тақсим кардан»-и сатри ҷадвал ҳамон номро дорад, бинобар ин
 * ҷустуҷӯ ҳатман ба дохили `<dialog>` маҳдуд мешавад — вагарна тест ду
 * унсурро меёфт ва ҳамон нуқтаро месанҷид, ки намехост.
 */
function confirmButton(): HTMLElement {
  return within(screen.getByRole("dialog")).getByRole("button", {
    name: t("finance.common.action.allocate"),
  });
}

/**
 * Сатри `index`-и муҳаррирро пур мекунад.
 *
 * Ҷустуҷӯ ҳатман ба дохили `<dialog>` маҳдуд аст: панели филтрҳои саҳифа низ
 * майдони «Коди хароҷот» дорад ва берун аз диалог маҳз ӯ аввал меафтод —
 * сатр холӣ мемонд ва тугма бесабаб баста менамуд.
 */
function fillRow(index: number, code: string, amount: string): void {
  const dialog = within(screen.getByRole("dialog"));
  const codes = dialog.getAllByLabelText(new RegExp(t("finance.common.field.costCode")));
  const amounts = dialog.getAllByLabelText(new RegExp(t("finance.common.field.amount")));
  fireEvent.change(codes[index]!, { target: { value: code } });
  fireEvent.change(amounts[index]!, { target: { value: amount } });
}

beforeEach(() => {
  resetNavigation("/finance/costs");
  auth.state = null;
});

describe("маҳдудияти ҷамъ", () => {
  it("ҷамъи сатрҳо аз манбаъ гузарад — фиристодан баста мешавад", async () => {
    setup();
    await openEditor();

    fillRow(0, "cc-1", "1000.01");

    // Манбаъ 1000.00 — 1000.01 аз он мегузарад.
    expect(screen.getByText(t("finance.errors.cost_allocation_invalid"))).toBeInTheDocument();
    expect(confirmButton()).toBeDisabled();
  });

  it("ҷамъи БАРОБАР ба манбаъ иҷозат аст", async () => {
    setup();
    await openEditor();

    fillRow(0, "cc-1", "1000.00");

    expect(screen.queryByText(t("finance.errors.cost_allocation_invalid"))).toBeNull();
    expect(confirmButton()).toBeEnabled();
  });

  it("тақсими ҚИСМАН иҷозат аст", async () => {
    setup();
    await openEditor();

    fillRow(0, "cc-1", "250.00");

    expect(confirmButton()).toBeEnabled();
    expect(screen.getByText(t("finance.costAllocations.partialAllowed"))).toBeInTheDocument();
  });

  it("чанд сатр дар ҷамъ ҳисоб мешаванд (бе хатогии float)", async () => {
    setup();
    await openEditor();

    fillRow(0, "cc-1", "0.10");
    fireEvent.click(screen.getByRole("button", { name: t("common.add") }));
    fillRow(1, "cc-2", "0.20");

    // Маҳз `0.30`, на `0.30000000000000004`.
    expect(screen.getByText("0.30")).toBeInTheDocument();
  });

  it("ҷамъ ҳамчун ПЕШНАМОИШ эълон мешавад — манбаи ҳақиқат сервер аст", async () => {
    setup();
    await openEditor();
    expect(screen.getByText(t("finance.insights.allocationPreview"))).toBeInTheDocument();
  });
});

describe("фиристодан", () => {
  it("сатрҳо ва версия ба роҳи дурусти api-client мераванд", async () => {
    const http = setup({
      handlers: {
        [PATHS.costAllocate("ctx-1")]: () =>
          makeCostTransaction({
            allocations: [makeAllocation({ amount: "600.00" })],
            allocated_amount: "600.00",
            unallocated_amount: "400.00",
          }),
      },
    });
    await openEditor();

    fillRow(0, "cc-1", "600.00");
    fireEvent.click(confirmButton());

    await screen.findByText("400.00");
    expect(http.last(PATHS.costAllocate("ctx-1"))?.body).toEqual({
      allocations: [{ cost_code: "cc-1", amount: "600.00" }],
      expected_version: 4,
    });
  });

  it("сатри нопурра фиристода намешавад", async () => {
    setup();
    await openEditor();

    // Танҳо маблағ, бе коди хароҷот.
    fireEvent.change(
      within(screen.getByRole("dialog")).getAllByLabelText(
        new RegExp(t("finance.common.field.amount"))
      )[0]!,
      { target: { value: "100.00" } }
    );
    expect(confirmButton()).toBeDisabled();
  });

  it("хатои 422-и сервер graceful нишон дода мешавад", async () => {
    setup({
      handlers: {
        [PATHS.costAllocate("ctx-1")]: () => {
          throw apiError(422, "cost_allocation_invalid");
        },
      },
    });
    await openEditor();

    fillRow(0, "cc-1", "600.00");
    fireEvent.click(confirmButton());

    // Диалог кушода мемонад ва паёми домен дида мешавад.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("finance.errors.cost_allocation_invalid")
    );
  });
});
