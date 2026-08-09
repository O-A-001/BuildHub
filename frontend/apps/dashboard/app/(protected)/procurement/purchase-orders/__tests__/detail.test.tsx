// Тестҳои `/procurement/purchase-orders/[poId]`: render-и amendments,
// ҷамъҳои СЕРВЕР ва тугмаҳои амал аз рӯи status + permission.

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
  makeAmendment,
  makeProcurementClient,
  makePurchaseOrder,
  paginated,
  type RouteHandler,
  type TestProcurementHttp,
} from "../../../../features/procurement/__tests__/_support";
import OrderDetailPage from "../[poId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ORDER = "/procurement/purchase-orders/po-1/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestProcurementHttp {
  const handlers: Record<string, RouteHandler> = {
    [ORDER]: () => makePurchaseOrder(),
    "/procurement/supplier-deliveries/": () => paginated([]),
    "/procurement/delivery-schedules/": () => paginated([]),
    ...options.handlers,
  };
  const { client, http } = makeProcurementClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["procurement.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/procurement/purchase-orders/po-1");
  setTestParams({ poId: "po-1" });
  auth.state = null;
});

describe("amendments ва ҷамъҳо", () => {
  it("таърихи тағйирот бо сабаб ва рақами тағйир render мешавад", async () => {
    setup({});
    renderWithLocale(<OrderDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "PO-0001" });
    expect(screen.getByText(t("procurement.orders.amendments.title"))).toBeInTheDocument();
    expect(screen.getByText("Тағйири шартҳои пардохт")).toBeInTheDocument();
    expect(
      screen.getByText(`${t("procurement.orders.amendments.sequence")}: 1`)
    ).toBeInTheDocument();
  });

  it("ҳангоми набудани amendment матни «нест» меояд", async () => {
    setup({ handlers: { [ORDER]: () => makePurchaseOrder({ amendments: [] }) } });
    renderWithLocale(<OrderDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "PO-0001" });
    expect(screen.getByText(t("procurement.orders.amendments.empty"))).toBeInTheDocument();
  });

  it("ҷамъҳо АЙНАН аз сервер render мешаванд", async () => {
    setup({});
    renderWithLocale(<OrderDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "PO-0001" });
    // subtotal ва line_total ҳарду 2400.00-и серверанд.
    expect(screen.getAllByText("2400.00").length).toBeGreaterThan(0);
    expect(screen.getByText("360.00")).toBeInTheDocument(); // tax_amount
    expect(screen.getByText("2760.00 TJS")).toBeInTheDocument(); // total_amount
    expect(screen.getByText(t("procurement.common.serverTotalsHint"))).toBeInTheDocument();
  });
});

describe("амалҳо аз рӯи status + permission", () => {
  it("PO-и issued бо `procurement.manage` тугмаи amend дорад, вале cancel не", async () => {
    setup({ permissions: ["procurement.view", "procurement.manage"] });
    renderWithLocale(<OrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PO-0001" });

    expect(
      screen.getByRole("button", { name: t("procurement.orders.action.amend") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("procurement.orders.action.cancel") })
    ).toBeNull();
  });

  it("PO-и draft бо `procurement.manage` танҳо submit дорад", async () => {
    setup({
      permissions: ["procurement.view", "procurement.manage"],
      handlers: {
        [ORDER]: () => makePurchaseOrder({ status: "draft", amendments: [makeAmendment()] }),
      },
    });
    renderWithLocale(<OrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PO-0001" });

    expect(
      screen.getByRole("button", { name: t("procurement.orders.action.submit") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("procurement.orders.action.amend") })
    ).toBeNull();
  });

  it("бе иҷозати навишт ягон тугмаи амал нест", async () => {
    setup({ permissions: ["procurement.view"] });
    renderWithLocale(<OrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PO-0001" });

    for (const key of [
      "procurement.orders.action.submit",
      "procurement.orders.action.approve",
      "procurement.orders.action.issue",
      "procurement.orders.action.cancel",
      "procurement.orders.action.amend",
    ]) {
      expect(screen.queryByRole("button", { name: t(key) })).toBeNull();
    }
  });
});
