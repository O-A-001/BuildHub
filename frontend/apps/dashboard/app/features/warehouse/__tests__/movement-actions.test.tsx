// Тестҳои тафсилоти ҳаракат: post / reverse / cancel + 409 + 422.
//
// САМТҲОИ АСОСӢ:
//   * тугмаҳо аз рӯи status + permission пайдо мешаванд;
//   * `post` бо `expected_version` меравад ва ҷавоб ҳолатро иваз мекунад;
//   * 409 `stale_version` ДИАЛОГИ ихтилофи версияро мекушояд;
//   * reverse сабабро ҲАТМӢ талаб мекунад ва бо reason меравад;
//   * 422 graceful нишон дода мешавад (варианти businessRule).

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
  makeMovement,
  makeWarehouseClient,
  type RouteHandler,
  type TestWarehouseHttp,
} from "./_support";
import MovementDetailPage from "../../../(protected)/warehouse/movements/[movementId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const MOVEMENT = "/warehouse/movements/mov-1/";
const POST = "/warehouse/movements/mov-1/post/";
const REVERSE = "/warehouse/movements/mov-1/reverse/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestWarehouseHttp {
  const handlers: Record<string, RouteHandler> = {
    [MOVEMENT]: () => makeMovement(),
    ...options.handlers,
  };
  const { client, http } = makeWarehouseClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    // Ҳаракати пешфарзи тест навъи `receipt` аст: post/cancel-и он дар backend
    // `warehouse.receive` мехоҳанд, reverse бошад `warehouse.adjust`.
    permissions: options.permissions ?? ["warehouse.view", "warehouse.receive", "warehouse.adjust"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/warehouse/movements/mov-1");
  setTestParams({ movementId: "mov-1" });
  auth.state = null;
});

describe("тугмаҳо аз рӯи status + permission", () => {
  it("барои draft тугмаҳои post/cancel ҳастанд, reverse НЕСТ", async () => {
    setup({});
    renderWithLocale(<MovementDetailPage />);

    expect(
      await screen.findByRole("button", { name: t("warehouse.stock.movement.action.post") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("warehouse.stock.movement.action.cancel") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("warehouse.stock.movement.action.reverse") })
    ).toBeNull();
  });

  it("танҳо бо `warehouse.view` ҳеҷ тугмаи амал нест", async () => {
    setup({ permissions: ["warehouse.view"] });
    renderWithLocale(<MovementDetailPage />);

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toContain("MV-0001");
    expect(
      screen.queryByRole("button", { name: t("warehouse.stock.movement.action.post") })
    ).toBeNull();
  });
});

describe("post", () => {
  it("бо `expected_version` меравад ва ҳолати навро нишон медиҳад", async () => {
    const http = setup({
      handlers: {
        [POST]: () => makeMovement({ status: "posted", row_version: 3 }),
      },
    });
    renderWithLocale(<MovementDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("warehouse.stock.movement.action.post") })
    );

    await waitFor(() => {
      expect(http.last(POST)?.body).toMatchObject({ expected_version: 2 });
    });
    expect(await screen.findByText(t("warehouse.movementStatus.posted"))).toBeInTheDocument();
  });

  it("409 `stale_version` диалоги ихтилофи версияро мекушояд", async () => {
    setup({
      handlers: {
        [POST]: () => {
          throw new ApiClientError(409, {
            code: "stale_version",
            message: "stale",
            details: null,
            request_id: "req-409",
          });
        },
      },
    });
    renderWithLocale(<MovementDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("warehouse.stock.movement.action.post") })
    );

    expect(await screen.findByText(t("warehouse.errors.stale_version"))).toBeInTheDocument();
    expect(screen.getByText("req-409")).toBeInTheDocument();
  });

  it("422 graceful нишон дода мешавад — варианти қоидаи домен, БЕ диалог", async () => {
    setup({
      handlers: {
        [POST]: () => {
          throw new ApiClientError(422, {
            code: "stock_insufficient",
            message: "no stock",
            details: null,
            request_id: "req-422",
          });
        },
      },
    });
    renderWithLocale(<MovementDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("warehouse.stock.movement.action.post") })
    );

    expect(await screen.findByText(t("warehouse.common.ruleTitle"))).toBeInTheDocument();
    expect(screen.getByText(t("warehouse.errors.stock_insufficient"))).toBeInTheDocument();
    // Диалоги «нав кунед» НАБОЯД кушода шавад — ин ихтилофи версия нест.
    expect(screen.queryByText(t("warehouse.errors.stale_version"))).toBeNull();
  });
});

describe("reverse", () => {
  it("сабаб ҳатмист ва бо `reason` + `expected_version` меравад", async () => {
    const reversal = makeMovement({
      id: "mov-2",
      number: "MV-0002",
      movement_type: "reversal",
      status: "posted",
    });
    const http = setup({
      handlers: {
        [MOVEMENT]: () => makeMovement({ status: "posted", row_version: 7 }),
        [REVERSE]: () => reversal,
      },
    });
    renderWithLocale(<MovementDetailPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: t("warehouse.stock.movement.action.reverse") })
    );

    // То ворид кардани сабаб тасдиқ баста аст.
    const confirm = screen.getByRole("button", { name: t("warehouse.common.confirm") });
    expect(confirm).toBeDisabled();

    await userEvent.type(screen.getByLabelText(new RegExp(t("warehouse.common.reason"))), "вайрон");
    await userEvent.click(screen.getByRole("button", { name: t("warehouse.common.confirm") }));

    await waitFor(() => {
      expect(http.last(REVERSE)?.body).toMatchObject({
        reason: "вайрон",
        expected_version: 7,
      });
    });
  });
});
