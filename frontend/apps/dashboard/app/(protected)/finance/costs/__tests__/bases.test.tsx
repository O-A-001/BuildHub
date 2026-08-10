// Тестҳои `/finance/costs`: СЕ ЧЕНАКИ ҶУДО ва ҷамъбасти чоргона.
//
// Саволи марказӣ: оё саҳифа метавонад корбарро ба ҳисоби дукарата барад?

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  PATHS,
  makeCostSummary,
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

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
} = {}): TestFinanceHttp {
  const handlers: Record<string, RouteHandler> = {
    [PATHS.costTransactions]: () => paginated([makeCostTransaction()]),
    [PATHS.costSummary]: () => makeCostSummary(),
    [PATHS.transfers]: () => paginated([]),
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
  resetNavigation("/finance/costs");
  auth.state = null;
});

describe("филтри ЧЕНАК", () => {
  it("дархости аввал ЯК ченаки ошкоро дорад — ҳеҷ гоҳ холӣ", async () => {
    const http = setup();
    renderWithLocale(<FinanceCostsPage />);

    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    const request = http.last(PATHS.costTransactions);
    expect(request?.params?.basis).toBe("actual");
  });

  it("иваз кардани ченак дархости НАВ бо ҳамон як ченак мефиристад", async () => {
    const http = setup();
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    fireEvent.change(screen.getByLabelText(t("finance.costTransactions.basis")), {
      target: { value: "cash" },
    });

    await screen.findByRole("heading", { level: 2, name: t("finance.costBasis.cash") });
    const request = http.last(PATHS.costTransactions);
    expect(request?.params?.basis).toBe("cash");
  });

  it("рӯйхати «ҳамаи ченакҳо» умуман вуҷуд надорад", async () => {
    setup();
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    const select = screen.getByLabelText(t("finance.costTransactions.basis"));
    const values = [...select.querySelectorAll("option")].map((option) => option.value);
    // Танҳо се ченаки воқеӣ; ҳеҷ варианти «холӣ»/«ҳама».
    expect(values).toEqual(["accrual", "actual", "cash"]);
  });

  it("сарлавҳаи ҷадвал ҳамеша мегӯяд, ки кадом ченак нишон дода мешавад", async () => {
    setup();
    renderWithLocale(<FinanceCostsPage />);

    expect(
      await screen.findByRole("heading", { level: 2, name: t("finance.costBasis.actual") })
    ).toBeInTheDocument();
    expect(screen.getByText(t("finance.insights.basisSwitchHint"))).toBeInTheDocument();
  });
});

describe("ҷамъбасти ЧОР ченаки ҶУДО", () => {
  it("бе интихоби лоиҳа дархости `summary` умуман намеравад", async () => {
    const http = setup();
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    // `project` ҲАТМист — дархости бе он 400 мегирифт.
    expect(http.countOf(PATHS.costSummary)).toBe(0);
  });

  it("бо лоиҳа чор рақами ҶУДО меояд ва ҳеҷ «ҷамъи умумӣ» нест", async () => {
    resetNavigation("/finance/costs?project=prj-1");
    const http = setup();
    renderWithLocale(<FinanceCostsPage />);

    await screen.findByRole("heading", { level: 2, name: t("finance.costTransactions.summaryTitle") });

    expect(http.last(PATHS.costSummary)?.params?.project).toBe("prj-1");
    expect(screen.getAllByText("600000.00").length).toBeGreaterThan(0); // committed
    expect(screen.getAllByText("120000.00").length).toBeGreaterThan(0); // accrual
    expect(screen.getAllByText("450000.00").length).toBeGreaterThan(0); // actual
    expect(screen.getAllByText("400000.00").length).toBeGreaterThan(0); // cash
    expect(screen.getAllByText("25000.00").length).toBeGreaterThan(0); // unallocated

    // Ҳушдор ҳамеша ҳаст ва ҳеҷ рақами ҷамъи чоргона render намешавад.
    expect(screen.getAllByText(t("finance.common.term.noGrandTotal")).length).toBeGreaterThan(0);
    expect(screen.queryByText("1570000.00")).toBeNull();
  });
});

describe("сатрҳои ҷадвал", () => {
  it("ҳар сатр ченаки худро нишон медиҳад, ҳатто вақте филтр як ченак аст", async () => {
    setup();
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    const table = screen.getByRole("table", { name: t("finance.costTransactions.title") });
    expect(table.textContent).toContain(t("finance.costBasis.actual"));
  });

  it("маблағи тақсимнашуда дида мешавад", async () => {
    setup();
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    expect(screen.getAllByText("1000.00").length).toBeGreaterThan(0);
  });

  it("бе `manage_cost` ҳеҷ тугмаи post/reverse/тақсим нест", async () => {
    setup({ permissions: ["finance.view"] });
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    expect(screen.queryByRole("button", { name: t("finance.common.action.post") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("finance.common.action.allocate") })).toBeNull();
  });

  it("бо `manage_cost` сатри `pending` танҳо post дорад, на reverse", async () => {
    setup({ permissions: ["finance.view", "finance.manage_cost"] });
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    expect(screen.getByRole("button", { name: t("finance.common.action.post") })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("finance.common.action.reverse") })).toBeNull();
  });

  it("сатри `posted` reverse дорад ва он сабабро ҲАТМӢ мекунад", async () => {
    setup({
      permissions: ["finance.view", "finance.manage_cost"],
      handlers: {
        [PATHS.costTransactions]: () =>
          paginated([makeCostTransaction({ status: "posted", posted_at: "2026-08-06T09:00:00Z" })]),
      },
    });
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.reverse") }));

    expect(await screen.findByText(t("finance.costTransactions.reverseHint"))).toBeInTheDocument();
    // Тугмаи тасдиқ то навиштани сабаб баста аст.
    expect(screen.getByRole("button", { name: t("common.confirm") })).toBeDisabled();

    fireEvent.change(screen.getByLabelText(new RegExp(t("finance.common.field.reason"))), {
      target: { value: "Сатри такрорӣ" },
    });
    expect(screen.getByRole("button", { name: t("common.confirm") })).toBeEnabled();
  });

  it("сторно сабабро ба сервер мефиристад ва версияро ҳамроҳ мекунад", async () => {
    const http = setup({
      permissions: ["finance.view", "finance.manage_cost"],
      handlers: {
        [PATHS.costTransactions]: () =>
          paginated([makeCostTransaction({ status: "posted", row_version: 7 })]),
        [PATHS.costReverse("ctx-1")]: () => makeCostTransaction({ status: "reversed" }),
      },
    });
    renderWithLocale(<FinanceCostsPage />);
    await screen.findByRole("heading", { level: 1, name: t("finance.costTransactions.title") });

    fireEvent.click(screen.getByRole("button", { name: t("finance.common.action.reverse") }));
    fireEvent.change(await screen.findByLabelText(new RegExp(t("finance.common.field.reason"))), {
      target: { value: "Сатри такрорӣ" },
    });
    fireEvent.click(screen.getByRole("button", { name: t("common.confirm") }));

    await screen.findByText(t("finance.costStatus.reversed"));
    expect(http.last(PATHS.costReverse("ctx-1"))?.body).toEqual({
      reason: "Сатри такрорӣ",
      expected_version: 7,
    });
  });
});
