// Тести диалоги 409 `stale_version`: mutation бо версияи кӯҳна диалоги
// «саҳифаро нав кунед»-ро мекушояд, на паёми хатои оддӣ.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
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
const CANCEL = "/procurement/purchase-orders/po-1/cancel/";

function setup(handlers: Record<string, RouteHandler>): TestProcurementHttp {
  const { client, http } = makeProcurementClient({
    [ORDER]: () => makePurchaseOrder({ status: "approved", amendments: [] }),
    "/procurement/supplier-deliveries/": () => paginated([]),
    "/procurement/delivery-schedules/": () => paginated([]),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["procurement.view", "procurement.cancel"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/procurement/purchase-orders/po-1");
  setTestParams({ poId: "po-1" });
  auth.state = null;
});

describe("409 stale_version", () => {
  it("диалоги ихтилофи версия бо `request_id` кушода мешавад", async () => {
    const http = setup({
      [CANCEL]: () => {
        throw new ApiClientError(409, {
          code: "stale_version",
          message: "stale",
          details: null,
          request_id: "req-409",
        });
      },
    });
    renderWithLocale(<OrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PO-0001" });

    // cancel сабаби ҲАТМӢ дорад — то навиштани сабаб тасдиқ баста аст.
    await userEvent.click(
      screen.getByRole("button", { name: t("procurement.orders.action.cancel") })
    );
    const confirm = screen.getByRole("button", { name: t("procurement.common.confirm") });
    expect(confirm).toBeDisabled();

    await userEvent.type(
      screen.getByLabelText(new RegExp(t("procurement.common.reason"))),
      "фармоиш дигар лозим нест"
    );
    await userEvent.click(screen.getByRole("button", { name: t("procurement.common.confirm") }));

    // Дархост воқеан рафт ва версияи интизорӣ дошт.
    await waitFor(() => {
      expect(http.last(CANCEL)?.body).toMatchObject({ expected_version: 3 });
    });

    // Диалоги stale бо матни «нав кунед» ва request_id.
    expect(
      await screen.findByText(t("procurement.errors.stale_version"))
    ).toBeInTheDocument();
    expect(screen.getByText("req-409")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("procurement.common.reload") })
    ).toBeInTheDocument();
  });

  it("хатои 422 диалоги stale-ро НАМЕКУШОЯД", async () => {
    setup({
      [CANCEL]: () => {
        throw new ApiClientError(422, {
          code: "purchase_order_transition_invalid",
          message: "no",
          details: null,
          request_id: "req-422",
        });
      },
    });
    renderWithLocale(<OrderDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "PO-0001" });

    await userEvent.click(
      screen.getByRole("button", { name: t("procurement.orders.action.cancel") })
    );
    await userEvent.type(
      screen.getByLabelText(new RegExp(t("procurement.common.reason"))),
      "сабаб"
    );
    await userEvent.click(screen.getByRole("button", { name: t("procurement.common.confirm") }));

    // Паёми маҳаллисозишудаи 422 дар ҲАМОН диалог; диалоги stale нест.
    expect(
      await screen.findByText(t("procurement.errors.purchase_order_transition_invalid"))
    ).toBeInTheDocument();
    expect(screen.queryByText(t("procurement.errors.stale_version"))).toBeNull();
  });
});
