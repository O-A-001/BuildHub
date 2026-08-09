// Давраи ҳаёти сабти хизматрасонӣ: тугмаҳо аз рӯи ҳолат, `start` бо
// `expected_version`, ва 422-и гузариши манъшуда graceful.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../../components/__tests__/_harness/stubs";
import {
  MAINTENANCE_RECORDS_PATH,
  makeEquipmentClient,
  makeMaintenanceRecord,
  type RouteHandler,
  type TestEquipmentHttp,
} from "../../../../../features/equipment/__tests__/_support";
import MaintenanceRecordPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const RECORD_PATH = `${MAINTENANCE_RECORDS_PATH}m-1/`;
const START_PATH = `${MAINTENANCE_RECORDS_PATH}m-1/start/`;

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestEquipmentHttp {
  const handlers: Record<string, RouteHandler> = {
    [RECORD_PATH]: () => makeMaintenanceRecord(),
    ...options.handlers,
  };
  const { client, http } = makeEquipmentClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["warehouse.view", "warehouse.manage"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/equipment/maintenance/m-1");
  setTestParams({ maintenanceId: "m-1" });
  auth.state = null;
});

describe("тугмаҳо аз рӯи ҳолат", () => {
  it("`planned` -> schedule/start/cancel ҳастанд, complete нест", async () => {
    setup({});
    renderWithLocale(<MaintenanceRecordPage />);
    await screen.findByText(t("equipment.maintenanceStatus.planned"));

    expect(
      screen.getByRole("button", { name: t("equipment.maintenance.action.schedule") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("equipment.maintenance.action.start") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("equipment.maintenance.action.cancel") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("equipment.maintenance.action.complete") })
    ).toBeNull();
  });

  it("`in_progress` -> танҳо complete ва cancel", async () => {
    setup({
      handlers: { [RECORD_PATH]: () => makeMaintenanceRecord({ status: "in_progress" }) },
    });
    renderWithLocale(<MaintenanceRecordPage />);
    await screen.findByText(t("equipment.maintenanceStatus.in_progress"));

    expect(
      screen.getByRole("button", { name: t("equipment.maintenance.action.complete") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("equipment.maintenance.action.cancel") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("equipment.maintenance.action.schedule") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("equipment.maintenance.action.start") })
    ).toBeNull();
  });

  it("`completed` -> ҳеҷ тугмаи амал нест", async () => {
    setup({
      handlers: { [RECORD_PATH]: () => makeMaintenanceRecord({ status: "completed" }) },
    });
    renderWithLocale(<MaintenanceRecordPage />);
    await screen.findByText(t("equipment.maintenanceStatus.completed"));

    for (const key of ["schedule", "start", "complete", "cancel"] as const) {
      expect(
        screen.queryByRole("button", { name: t(`equipment.maintenance.action.${key}`) })
      ).toBeNull();
    }
  });

  it("бе `warehouse.manage` тугмаҳо тамоман нестанд", async () => {
    setup({ permissions: ["warehouse.view"] });
    renderWithLocale(<MaintenanceRecordPage />);
    await screen.findByText(t("equipment.maintenanceStatus.planned"));

    expect(
      screen.queryByRole("button", { name: t("equipment.maintenance.action.start") })
    ).toBeNull();
  });
});

describe("гузаришҳо", () => {
  it("`start` бо `expected_version` меравад ва ҳолати навро БЕ дархости иловагӣ нишон медиҳад", async () => {
    const http = setup({
      handlers: {
        [START_PATH]: () =>
          makeMaintenanceRecord({
            status: "in_progress",
            started_at: "2026-08-05T09:00:00Z",
            row_version: 3,
          }),
      },
    });
    renderWithLocale(<MaintenanceRecordPage />);
    await screen.findByText(t("equipment.maintenanceStatus.planned"));

    await userEvent.click(
      screen.getByRole("button", { name: t("equipment.maintenance.action.start") })
    );

    await waitFor(() => {
      expect(http.last(START_PATH)?.body).toMatchObject({ expected_version: 2 });
    });
    // Ҷавоби mutation мустақиман ба state менишинад.
    expect(
      await screen.findByText(t("equipment.maintenanceStatus.in_progress"))
    ).toBeInTheDocument();
  });

  it("422-и гузариши манъшуда бо паёми луғат graceful нишон дода мешавад", async () => {
    setup({
      handlers: {
        [START_PATH]: () => {
          throw new ApiClientError(422, {
            code: "invalid_state_transition",
            message: "хом",
            details: null,
            request_id: "req-mt-422",
          });
        },
      },
    });
    renderWithLocale(<MaintenanceRecordPage />);
    await screen.findByText(t("equipment.maintenanceStatus.planned"));

    await userEvent.click(
      screen.getByRole("button", { name: t("equipment.maintenance.action.start") })
    );

    // Сарлавҳаи «қоидаи домен» + request_id; матни хоми сервер нест.
    expect(await screen.findByText(t("equipment.common.ruleTitle"))).toBeInTheDocument();
    expect(screen.getByText("req-mt-422")).toBeInTheDocument();
    expect(screen.queryByText("хом")).toBeNull();
  });
});
