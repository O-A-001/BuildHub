// Тестҳои саҳифаи `/warehouse/stock`: render + филтр.
//
// СЕ САМТ: (1) дастрасӣ — бе `warehouse.view` дархост НАМЕРАВАД; (2) рақамҳо
// аз СЕРВЕР, аз ҷумла `quantity_available`; (3) филтр ба URL меафтад ва бо
// номи ДУРУСТи backend ба API мерасад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  makeStockItem,
  makeWarehouse,
  makeWarehouseClient,
  paginated,
  type RouteHandler,
  type TestWarehouseHttp,
} from "./_support";
import StockPage from "../../../(protected)/warehouse/stock/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const STOCK_ITEMS = "/warehouse/stock-items/";
const WAREHOUSES = "/warehouse/warehouses/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWarehouseHttp {
  const handlers: Record<string, RouteHandler> = {
    [STOCK_ITEMS]: () => paginated([makeStockItem()]),
    [WAREHOUSES]: () => paginated([makeWarehouse()]),
    ...options.handlers,
  };
  const { client, http } = makeWarehouseClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["warehouse.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/warehouse/stock");
  auth.state = null;
});

describe("дастрасӣ", () => {
  it("бе `warehouse.view` ҳолати «дастрасӣ нест» медиҳад ва дархост НАМЕФИРИСТАД", async () => {
    const http = setup({ permissions: [] });
    renderWithLocale(<StockPage />);

    expect(await screen.findByText(t("warehouse.common.forbiddenTitle"))).toBeInTheDocument();
    expect(screen.getByText("warehouse.view")).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});

describe("рӯйхат", () => {
  it("балансро бо роҳи ДУРУСТ меорад ва `available`-и серверро нишон медиҳад", async () => {
    const http = setup({});
    renderWithLocale(<StockPage />);

    // 100.0000 -> «100» — рақам аз сервер, на ҳисоби клиент (120-20 ҳам 100
    // мебуд, вале манбаъ ҳамеша `quantity_available`-и ҷавоб аст).
    expect(await screen.findByText("100")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();

    const request = http.last(STOCK_ITEMS);
    expect(request?.method).toBe("getList");
    expect(request?.params).toMatchObject({ page: 1, page_size: 25, ordering: "-created_at" });
    // Филтри холӣ НАБОЯД равад.
    expect(request?.params?.warehouse).toBeUndefined();
    expect(request?.params?.batch).toBeUndefined();
  });

  it("рӯйхати холӣ бе филтр матни «холӣ»-и худи захираро мегирад", async () => {
    setup({ handlers: { [STOCK_ITEMS]: () => paginated([]) } });
    renderWithLocale(<StockPage />);

    expect(await screen.findByText(t("warehouse.stock.itemsEmpty"))).toBeInTheDocument();
  });

  it("хатои сервер бо `request_id` ва тугмаи такрор нишон дода мешавад", async () => {
    setup({
      handlers: {
        [STOCK_ITEMS]: () => {
          throw new ApiClientError(500, {
            code: "internal_error",
            message: "boom",
            details: null,
            request_id: "req-77",
          });
        },
      },
    });
    renderWithLocale(<StockPage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("req-77")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("warehouse.common.retry") })
    ).toBeInTheDocument();
  });
});

describe("филтрҳо", () => {
  it("филтри анбор ба URL меафтад ва бо номи `warehouse` ба API мерасад", async () => {
    const http = setup({});
    renderWithLocale(<StockPage />);
    await screen.findByText("100");

    await userEvent.selectOptions(
      screen.getByLabelText(t("warehouse.common.warehouse")),
      "wh-1"
    );

    await waitFor(() => {
      expect(currentUrl()).toContain("warehouse=wh-1");
    });
    await waitFor(() => {
      expect(http.last(STOCK_ITEMS)?.params?.warehouse).toBe("wh-1");
    });
  });

  it("ҳангоми филтри фаъол ва натиҷаи холӣ матни «натиҷа нест» медиҳад", async () => {
    let first = true;
    setup({
      handlers: {
        [STOCK_ITEMS]: () => {
          if (first) {
            first = false;
            return paginated([makeStockItem()]);
          }
          return paginated([]);
        },
      },
    });
    renderWithLocale(<StockPage />);
    await screen.findByText("100");

    await userEvent.selectOptions(
      screen.getByLabelText(t("warehouse.common.warehouse")),
      "wh-1"
    );

    expect(await screen.findByText(t("warehouse.common.noResults"))).toBeInTheDocument();
  });
});
