// P0-2: `/warehouse/stock` бояд НОМи мавод ва анборро нишон диҳад, на порчаи
// 8-рақамаи UUID.
//
// Пеш аз ислоҳ саҳифа `shortId(row.material)` render мекард ва дар экрани
// хурд сатре мебаромад, ки танҳо аз hex иборат буд:
//   «Мавод b486f488 · Анбор 39a69936»
// Ин барои корбар маънои сифр дошт.
//
// `StockItemSerializer` то ҳол ТАНҲО ID медиҳад (майдони `material_name` дар
// backend нест), бинобар ин ном аз феҳристе ҳал мешавад, ки саҳифа аллакай
// барои филтрҳо бор мекунад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  makeMaterial,
  makeStockItem,
  makeWarehouse,
  makeWarehouseClient,
  paginated,
  type RouteHandler,
} from "./_support";
import StockPage from "../../../(protected)/warehouse/stock/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const STOCK_ITEMS = "/warehouse/stock-items/";

// ID-ҳои дарозе, ки `shortId()` мебурид — маҳз онҳо набояд дар экран бошанд.
const MATERIAL_ID = "b486f488-1f2a-4c77-9a10-0f0d2e0b7a51";
const WAREHOUSE_ID = "39a69936-7c4e-4f5b-8d2a-2c1b6e9f0d33";

function setup(options: { handlers?: Record<string, RouteHandler> } = {}) {
  const handlers: Record<string, RouteHandler> = {
    [STOCK_ITEMS]: () =>
      paginated([makeStockItem({ material: MATERIAL_ID, warehouse: WAREHOUSE_ID })]),
    "/warehouse/materials/": () =>
      paginated([makeMaterial({ id: MATERIAL_ID, sku: "CEM-001", name: "Семент М400" })]),
    "/warehouse/warehouses/": () =>
      paginated([makeWarehouse({ id: WAREHOUSE_ID, code: "WH-01", name: "Анбори марказӣ" })]),
    ...options.handlers,
  };
  const { client, http } = makeWarehouseClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["warehouse.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/warehouse/stock");
  auth.state = null;
});

describe("номи мавод ва анбор дар ҷадвали захира", () => {
  it("ҷадвал НОМи мавод ва анборро нишон медиҳад", async () => {
    setup();
    renderWithLocale(<StockPage />);

    // Маҳз дар ҶАДВАЛ: ҳамон номи анбор дар `<select>`-и филтр низ ҳаст,
    // бинобар ин ҷустуҷӯи умумӣ ду мувофиқат медод.
    const table = await screen.findByRole("table");
    expect(within(table).getByText("CEM-001 — Семент М400")).toBeInTheDocument();
    expect(within(table).getByText("WH-01 — Анбори марказӣ")).toBeInTheDocument();
  });

  it("порчаи hex-и UUID дар экран НЕСТ", async () => {
    setup();
    renderWithLocale(<StockPage />);
    const table = await screen.findByRole("table");

    // Маҳз ҳамон чизе, ки корбар пеш медид.
    expect(within(table).queryByText("b486f488")).toBeNull();
    expect(within(table).queryByText("39a69936")).toBeNull();
  });

  it("агар сабт дар феҳрист набошад, `shortId` ҳамчун fallback мемонад", async () => {
    // Феҳристи ХОЛӢ: ном ҳал намешавад — корбар набояд сатри холӣ бинад.
    setup({
      handlers: {
        "/warehouse/materials/": () => paginated([]),
        "/warehouse/warehouses/": () => paginated([]),
      },
    });
    renderWithLocale(<StockPage />);

    const table = await screen.findByRole("table");
    expect(within(table).getByText("b486f488")).toBeInTheDocument();
    expect(within(table).getByText("39a69936")).toBeInTheDocument();
  });
});
