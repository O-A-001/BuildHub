// P0-3: фармоиши харидро бояд МУСТАҚИМ сохтан мумкин бошад.
//
// Пеш аз ислоҳ дар `purchase-orders/` танҳо `page.tsx` ва `[poId]/` буданд —
// саҳифаи `new` умуман вуҷуд надошт. `purchaseOrders.create` дар api-client
// буд, вале ҳеҷ даъваткунанда надошт: ягона роҳи сохтани PO занҷири
// RFQ→award буд, ки барои хариди фаврӣ workaround-и вазнин аст.
//
// Ин ҷо санҷида мешавад, ки саҳифа мавҷуд аст, ҳамаи истинодҳо picker-анд ва
// submit бадани дурустро БЕ ҳеҷ майдони ҷамъ мефиристад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  CATALOG_ROUTES,
  makeMaterial,
  makeProcurementClient,
  makePurchaseOrder,
  makeSupplier,
  makeUnit,
  makeWarehouse,
  paginated,
  type RouteHandler,
  type TestProcurementHttp,
} from "../../../../features/procurement/__tests__/_support";
import OrderNewPage from "../new/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

// Нишонаи майдони ҳатмӣ пасванди ноаёни «*» + матни sr-only дорад — номи
// дастрас бо REGEX гирифта мешавад.
const label = (key: string): RegExp => new RegExp(`^${t(key)}`);

const ORDERS = "/procurement/purchase-orders/";

const SUPPLIER_ID = "c96fdfba-57f6-4a5d-a7bc-5984e6fd6687";
const WAREHOUSE_ID = "cbe6fe74-7ed3-43d1-98f8-67e13bdf45dd";
const MATERIAL_ID = "85c9308c-1e01-4cbc-b92a-256b3e4ee817";
const UNIT_ID = "969be6a1-4a89-48b2-a723-ca43852015f3";

function setup(): TestProcurementHttp {
  const handlers: Record<string, RouteHandler> = {
    [ORDERS]: () => makePurchaseOrder(),
    [CATALOG_ROUTES.suppliers]: () =>
      paginated([
        makeSupplier({ id: SUPPLIER_ID, display_name: "Ширкати «Семент»", legal_name: "ҶДММ" }),
      ]),
    [CATALOG_ROUTES.warehouses]: () =>
      paginated([makeWarehouse({ id: WAREHOUSE_ID, code: "WH-01", name: "Анбори марказӣ" })]),
    [CATALOG_ROUTES.materials]: () =>
      paginated([makeMaterial({ id: MATERIAL_ID, sku: "CEM-001", name: "Семент М400" })]),
    [CATALOG_ROUTES.units]: () => paginated([makeUnit({ id: UNIT_ID, code: "kg" })]),
  };
  const { client, http } = makeProcurementClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["procurement.view", "procurement.manage"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/procurement/purchase-orders/new");
  auth.state = null;
});

describe("саҳифаи фармоиши нав", () => {
  it("ҳамаи истинодҳо picker-анд — ҳеҷ майдони UUID нест", async () => {
    setup();
    renderWithLocale(<OrderNewPage />);

    for (const name of [
      label("procurement.orders.field.supplier"),
      label("procurement.orders.field.warehouse"),
      label("procurement.orders.line.material"),
      label("procurement.orders.line.unit"),
    ]) {
      const control = await screen.findByRole("combobox", { name });
      expect(control.tagName).toBe("SELECT");
    }
  });

  it("интихоб аз рӯи ном бадани дурустро БЕ ҷамъ мефиристад", async () => {
    const http = setup();
    const user = userEvent.setup();
    renderWithLocale(<OrderNewPage />);

    await user.selectOptions(
      await screen.findByRole("combobox", { name: label("procurement.orders.field.supplier") }),
      "Ширкати «Семент»"
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: label("procurement.orders.field.warehouse") }),
      "WH-01 — Анбори марказӣ"
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: label("procurement.orders.line.material") }),
      "CEM-001 — Семент М400"
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: label("procurement.orders.line.unit") }),
      "kg"
    );
    await user.type(
      screen.getByLabelText(label("procurement.orders.line.quantity")),
      "100"
    );
    await user.type(
      screen.getByLabelText(label("procurement.orders.line.unitPrice")),
      "4.0000"
    );

    await user.click(screen.getByRole("button", { name: t("procurement.common.create") }));

    const posted = http.last(ORDERS);
    expect(posted?.method).toBe("post");
    expect(posted?.body).toMatchObject({
      supplier: SUPPLIER_ID,
      warehouse: WAREHOUSE_ID,
      lines: [
        { material: MATERIAL_ID, quantity: "100", unit: UNIT_ID, unit_price: "4.0000" },
      ],
    });

    // Ҷамъҳоро СЕРВЕР мешуморад — фиристодани онҳо 422 мегирад.
    const body = posted?.body as Record<string, unknown>;
    for (const forbidden of ["subtotal", "tax_amount", "total_amount", "discount_amount"]) {
      expect(body).not.toHaveProperty(forbidden);
    }
  });

  it("то интихоби таъминкунанда ва анбор submit баста аст", async () => {
    setup();
    renderWithLocale(<OrderNewPage />);

    const submit = await screen.findByRole("button", { name: t("procurement.common.create") });
    expect(submit).toBeDisabled();
  });
});
