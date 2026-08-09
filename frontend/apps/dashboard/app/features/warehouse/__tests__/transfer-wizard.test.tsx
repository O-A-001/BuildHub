// Тестҳои wizard-и интиқол (`/warehouse/transfers`).
//
// САМТҲО: қадамҳо (манбаъ/таъинот -> сатрҳо), бадани ДУРУСТи
// `POST /warehouse/transfers/`, намоиши ҳарду ҳуҷҷати ҷавоб ва 422-и
// `stock_insufficient` graceful.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  makeMaterial,
  makeMovement,
  makeUnit,
  makeWarehouse,
  makeWarehouseClient,
  paginated,
  type RouteHandler,
  type TestWarehouseHttp,
} from "./_support";
import TransfersPage from "../../../(protected)/warehouse/transfers/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const WAREHOUSES = "/warehouse/warehouses/";
const MATERIALS = "/warehouse/materials/";
const UNITS = "/warehouse/units/";
const MOVEMENTS = "/warehouse/movements/";
const TRANSFERS = "/warehouse/transfers/";

function setup(options: { handlers?: Record<string, RouteHandler> } = {}): TestWarehouseHttp {
  const handlers: Record<string, RouteHandler> = {
    [WAREHOUSES]: () =>
      paginated([
        makeWarehouse(),
        makeWarehouse({ id: "wh-2", code: "WH-02", name: "Анбори объект" }),
      ]),
    [MATERIALS]: () => paginated([makeMaterial()]),
    [UNITS]: () => paginated([makeUnit()]),
    [MOVEMENTS]: () => paginated([]),
    ...options.handlers,
  };
  const { client, http } = makeWarehouseClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["warehouse.view", "warehouse.transfer"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/warehouse/transfers");
  auth.state = null;
});

/** Wizard-ро то қадами сатрҳо пур мекунад. */
async function fillWizard(): Promise<void> {
  await userEvent.selectOptions(
    await screen.findByLabelText(new RegExp(t("warehouse.stock.transfer.source"))),
    "wh-1"
  );
  await userEvent.selectOptions(
    screen.getByLabelText(new RegExp(t("warehouse.stock.transfer.destination"))),
    "wh-2"
  );
  await userEvent.click(screen.getByRole("button", { name: t("warehouse.common.next") }));

  await userEvent.selectOptions(
    await screen.findByLabelText(new RegExp(t("warehouse.common.material"))),
    "mat-1"
  );
  await userEvent.type(
    screen.getByLabelText(new RegExp(`^${t("warehouse.common.quantity")}`)),
    "12.5"
  );
  await userEvent.selectOptions(
    screen.getByLabelText(new RegExp(`^${t("warehouse.common.unit")}`)),
    "unit-1"
  );
}

describe("wizard", () => {
  it("то интихоби ду анбори ГУНОГУН қадами дуюм баста аст", async () => {
    setup();
    renderWithLocale(<TransfersPage />);

    const next = await screen.findByRole("button", { name: t("warehouse.common.next") });
    expect(next).toBeDisabled();

    await userEvent.selectOptions(
      screen.getByLabelText(new RegExp(t("warehouse.stock.transfer.source"))),
      "wh-1"
    );
    expect(next).toBeDisabled();

    await userEvent.selectOptions(
      screen.getByLabelText(new RegExp(t("warehouse.stock.transfer.destination"))),
      "wh-2"
    );
    expect(next).toBeEnabled();
  });

  it("бадани дурустро мефиристад ва ҲАРДУ ҳуҷҷати ҷавобро нишон медиҳад", async () => {
    const http = setup({
      handlers: {
        [TRANSFERS]: () => [
          makeMovement({ id: "mov-out", number: "TR-OUT", movement_type: "transfer_out" }),
          makeMovement({ id: "mov-in", number: "TR-IN", movement_type: "transfer_in" }),
        ],
      },
    });
    renderWithLocale(<TransfersPage />);

    await fillWizard();
    await userEvent.click(
      screen.getByRole("button", { name: t("warehouse.stock.transfer.create") })
    );

    await waitFor(() => {
      expect(http.last(TRANSFERS)?.body).toEqual({
        source_warehouse: "wh-1",
        destination_warehouse: "wh-2",
        lines: [{ material: "mat-1", quantity: "12.5", unit: "unit-1" }],
      });
    });

    // Ҷуфти атомӣ: ҳарду ҳуҷҷат бо истинод намоён мешаванд.
    expect(await screen.findByRole("link", { name: /TR-OUT/ })).toHaveAttribute(
      "href",
      "/warehouse/transfers/mov-out"
    );
    expect(screen.getByRole("link", { name: /TR-IN/ })).toBeInTheDocument();
  });

  it("422 `stock_insufficient` graceful нишон дода мешавад", async () => {
    setup({
      handlers: {
        [TRANSFERS]: () => {
          throw new ApiClientError(422, {
            code: "stock_insufficient",
            message: "not enough",
            details: null,
            request_id: "req-tr",
          });
        },
      },
    });
    renderWithLocale(<TransfersPage />);

    await fillWizard();
    await userEvent.click(
      screen.getByRole("button", { name: t("warehouse.stock.transfer.create") })
    );

    expect(await screen.findByText(t("warehouse.common.ruleTitle"))).toBeInTheDocument();
    expect(screen.getByText(t("warehouse.errors.stock_insufficient"))).toBeInTheDocument();
  });
});
