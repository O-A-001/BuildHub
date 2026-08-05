// Тестҳои барӯйхатгирӣ: variance аз СЕРВЕР, воридоти шумориш ва submit.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  makeCountLine,
  makeStockCount,
  makeWarehouseClient,
  type RouteHandler,
  type TestWarehouseHttp,
} from "./_support";
import StockCountDetailPage from "../../../(protected)/warehouse/stock-counts/[countId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const COUNT = "/warehouse/stock-counts/sc-1/";
const SUBMIT = "/warehouse/stock-counts/sc-1/submit/";
const START = "/warehouse/stock-counts/sc-1/start/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWarehouseHttp {
  const handlers: Record<string, RouteHandler> = {
    [COUNT]: () => makeStockCount(),
    ...options.handlers,
  };
  const { client, http } = makeWarehouseClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["warehouse.view", "warehouse.audit"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/warehouse/stock-counts/sc-1");
  setTestParams({ countId: "sc-1" });
  auth.state = null;
});

describe("variance", () => {
  it("фарқияти СЕРВЕРро нишон медиҳад (бе ҳисоби клиентӣ)", async () => {
    setup({
      handlers: {
        [COUNT]: () =>
          makeStockCount({
            lines: [
              // variance қасдан бо ҳисоби «snapshot - counted» МУВОФИҚ НЕСТ:
              // агар UI худаш ҳисоб мекард, «-10» медид, на «-7».
              makeCountLine({ snapshot_quantity: "100.0000", counted_quantity: "90.0000", variance: "-7.0000" }),
            ],
          }),
      },
    });
    renderWithLocale(<StockCountDetailPage />);

    expect(await screen.findByText("-7")).toBeInTheDocument();
    expect(screen.queryByText("-10")).toBeNull();
  });

  it("барои submitted тугмаи approve ҳаст, post нест", async () => {
    setup({});
    renderWithLocale(<StockCountDetailPage />);

    expect(
      await screen.findByRole("button", { name: t("warehouse.stock.count.action.approve") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("warehouse.stock.count.action.post") })
    ).toBeNull();
  });
});

describe("шумориш (in_progress)", () => {
  it("воридоти counted_quantity ба бадани submit меравад", async () => {
    const http = setup({
      handlers: {
        [COUNT]: () =>
          makeStockCount({
            status: "in_progress",
            row_version: 9,
            lines: [makeCountLine({ counted_quantity: null, variance: "0.0000" })],
          }),
        [SUBMIT]: () => makeStockCount({ status: "submitted", row_version: 10 }),
      },
    });
    renderWithLocale(<StockCountDetailPage />);

    // То пур шудани ҳамаи сатрҳо submit баста аст.
    const submitButton = await screen.findByRole("button", {
      name: t("warehouse.stock.count.action.submit"),
    });
    expect(submitButton).toBeDisabled();

    const input = screen.getByLabelText(
      new RegExp(`^${t("warehouse.stock.count.countedQuantity")}`)
    );
    await userEvent.type(input, "85.5");
    expect(submitButton).toBeEnabled();

    await userEvent.click(submitButton);

    await waitFor(() => {
      expect(http.last(SUBMIT)?.body).toEqual({
        lines: [{ line_id: "scl-1", counted_quantity: "85.5" }],
        expected_version: 9,
      });
    });
  });

  it("барои draft тугмаи start (freeze) бо версия меравад", async () => {
    const http = setup({
      handlers: {
        [COUNT]: () => makeStockCount({ status: "draft", row_version: 1 }),
        [START]: () => makeStockCount({ status: "in_progress", row_version: 2 }),
      },
    });
    renderWithLocale(<StockCountDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("warehouse.stock.count.action.start") })
    );

    await waitFor(() => {
      expect(http.last(START)?.body).toEqual({ expected_version: 1 });
    });
  });
});
