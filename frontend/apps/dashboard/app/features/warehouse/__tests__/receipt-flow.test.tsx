// Тестҳои флоуи қабули мол (`/warehouse/receipts/[receiptId]`).
//
// САМТҲО: receive (бо `require_inspection`), огоҳии over-receipt дар 422,
// намоиши карантин дар сатрҳои санҷиш ва тугмаҳо аз рӯи status.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  makeReceipt,
  makeWarehouseClient,
  paginated,
  type RouteHandler,
  type TestWarehouseHttp,
} from "./_support";
import ReceiptDetailPage from "../../../(protected)/warehouse/receipts/[receiptId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const RECEIPT = "/warehouse/goods-receipts/gr-1/";
const RECEIVE = "/warehouse/goods-receipts/gr-1/receive/";
const POST = "/warehouse/goods-receipts/gr-1/post/";
const INSPECTIONS = "/warehouse/receiving-inspections/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWarehouseHttp {
  const handlers: Record<string, RouteHandler> = {
    [RECEIPT]: () => makeReceipt(),
    [INSPECTIONS]: () => paginated([]),
    ...options.handlers,
  };
  const { client, http } = makeWarehouseClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["warehouse.view", "warehouse.receive"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/warehouse/receipts/gr-1");
  setTestParams({ receiptId: "gr-1" });
  auth.state = null;
});

describe("receive", () => {
  it("бе интихоби санҷиш бадани холӣ бо `expected_version` меравад", async () => {
    const http = setup({
      handlers: { [RECEIVE]: () => makeReceipt({ status: "received", row_version: 5 }) },
    });
    renderWithLocale(<ReceiptDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("warehouse.receiving.action.receive") })
    );

    await waitFor(() => {
      expect(http.last(RECEIVE)?.body).toEqual({ expected_version: 4 });
    });
    // Нишонаи ҳолат маҳз бо `data-code` ҷуста мешавад: матни «Қабулшуда» дар
    // сарлавҳаи сутун ҳам ҳаст.
    await waitFor(() => {
      const badge = document.querySelector('[data-code="received"]');
      expect(badge).not.toBeNull();
    });
  });

  it("бо `require_inspection` флаг ба бадан меравад ва пост то санҷиш баста мешавад", async () => {
    const http = setup({
      handlers: {
        [RECEIVE]: () => makeReceipt({ status: "inspection_pending", row_version: 5 }),
      },
    });
    renderWithLocale(<ReceiptDetailPage />);

    await userEvent.click(
      await screen.findByLabelText(new RegExp(t("warehouse.receiving.requireInspection")))
    );
    await userEvent.click(
      screen.getByRole("button", { name: t("warehouse.receiving.action.receive") })
    );

    await waitFor(() => {
      expect(http.last(RECEIVE)?.body).toEqual({
        require_inspection: true,
        expected_version: 4,
      });
    });

    // Пас аз receive бо санҷиш: тугмаи inspect ҳаст, тугмаи post НЕСТ.
    expect(
      await screen.findByRole("button", { name: t("warehouse.receiving.action.inspect") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("warehouse.receiving.action.post") })
    ).toBeNull();
  });
});

describe("over-receipt", () => {
  it("422 `goods_receipt_over_receipt` бо огоҳии мушаххас нишон дода мешавад", async () => {
    setup({
      handlers: {
        [RECEIPT]: () => makeReceipt({ status: "received" }),
        [POST]: () => {
          throw new ApiClientError(422, {
            code: "goods_receipt_over_receipt",
            message: "over",
            details: null,
            request_id: "req-over",
          });
        },
      },
    });
    renderWithLocale(<ReceiptDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("warehouse.receiving.action.post") })
    );

    expect(
      await screen.findByText(t("warehouse.errors.goods_receipt_over_receipt"))
    ).toBeInTheDocument();
    // Огоҳии мушаххаси over-receipt — на танҳо матни умумии хато.
    expect(screen.getByText(t("warehouse.receiving.overReceiptWarning"))).toBeInTheDocument();
    expect(screen.getByText(t("warehouse.common.ruleTitle"))).toBeInTheDocument();
  });
});

describe("карантин", () => {
  it("сатри санҷиши карантиншуда нишонаи худро мегирад", async () => {
    setup({
      handlers: {
        [RECEIPT]: () => makeReceipt({ status: "partially_accepted" }),
        [INSPECTIONS]: () =>
          paginated([
            {
              id: "ri-1",
              receipt: "gr-1",
              inspector: null,
              status: "partial" as const,
              notes: "",
              lines: [
                {
                  id: "ril-1",
                  receipt_line: "grl-1",
                  quantity_passed: "40.0000",
                  quantity_failed: "10.0000",
                  reason: "шикаст",
                  quarantine: true,
                  row_version: 1,
                },
              ],
              created_at: "2026-08-01T10:00:00Z",
              updated_at: "2026-08-01T10:00:00Z",
              row_version: 1,
            },
          ]),
      },
    });
    renderWithLocale(<ReceiptDetailPage />);

    expect(
      await screen.findByText(t("warehouse.receiving.inspection.quarantine"))
    ).toBeInTheDocument();
    expect(
      screen.getByText(t("warehouse.receivingInspectionStatus.partial"))
    ).toBeInTheDocument();
  });
});
