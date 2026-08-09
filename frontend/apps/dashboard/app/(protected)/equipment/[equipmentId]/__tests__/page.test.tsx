// Тестҳои саҳифаи тафсилоти таҷҳизот: render-и мета ва тугмаҳои амал
// аз рӯи ҲОЛАТ + ИҶОЗАТ.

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
  ASSIGNMENTS_PATH,
  DOCUMENTS_PATH,
  DOWNTIMES_PATH,
  ITEMS_PATH,
  MAINTENANCE_PLANS_PATH,
  USAGE_LOGS_PATH,
  makeAssignment,
  makeEquipment,
  makeEquipmentClient,
  makeMembership,
  makeProject,
  makeUsageLog,
  paginated,
  type RouteHandler,
  type TestEquipmentHttp,
} from "../../../../features/equipment/__tests__/_support";
import EquipmentDetailPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ITEM_PATH = `${ITEMS_PATH}e-1/`;

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
}): TestEquipmentHttp {
  const handlers: Record<string, RouteHandler> = {
    [ITEM_PATH]: () => makeEquipment(),
    [ASSIGNMENTS_PATH]: () => paginated([makeAssignment()]),
    [USAGE_LOGS_PATH]: () => paginated([makeUsageLog()]),
    [DOCUMENTS_PATH]: () => paginated([]),
    [DOWNTIMES_PATH]: () => paginated([]),
    [MAINTENANCE_PLANS_PATH]: () => paginated([]),
    ...options.handlers,
  };
  const { client, http } = makeEquipmentClient(handlers, {
    projects: [makeProject()],
    memberships: [makeMembership()],
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["warehouse.view", "warehouse.issue", "warehouse.manage"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/equipment/e-1");
  setTestParams({ equipmentId: "e-1" });
  auth.state = null;
});

describe("render-и тафсилот", () => {
  it("мета, ҳолат ва бахшҳоро меорад", async () => {
    setup({});
    renderWithLocale(<EquipmentDetailPage />);

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("EXC-01");
    // Ҳолат ҳамчун МАТН (на танҳо ранг).
    expect(screen.getByText(t("equipment.status.available"))).toBeInTheDocument();
    // Decimal ҳамчун сатр — айнан аз сервер.
    expect(screen.getByText("1250.50")).toBeInTheDocument();
    // Бахши таъинот сарлавҳаи худро дорад (caption-и ҷадвал ҳам ҳамин матн
    // аст, бинобар ин маҳз heading пурсида мешавад).
    expect(
      screen.getByRole("heading", { name: t("equipment.assignments.title") })
    ).toBeInTheDocument();
    // Сабти истифода намоён аст.
    expect(screen.getByText("Раҳимов")).toBeInTheDocument();
  });

  it("404-и сервер ҳолати «ёфт нашуд» медиҳад", async () => {
    const { ApiClientError } = await import("@buildhub/api-client");
    setup({
      handlers: {
        [ITEM_PATH]: () => {
          throw new ApiClientError(404, {
            code: "not_found",
            message: "нест",
            details: null,
            request_id: "req-404",
          });
        },
      },
    });
    renderWithLocale(<EquipmentDetailPage />);

    expect(await screen.findByText(t("equipment.common.notFoundTitle"))).toBeInTheDocument();
    expect(screen.getByText("req-404")).toBeInTheDocument();
  });
});

describe("амалҳо аз рӯи ҳолат", () => {
  it("`available` -> танҳо assign ва start-maintenance", async () => {
    setup({});
    renderWithLocale(<EquipmentDetailPage />);
    await screen.findByRole("heading", { level: 1 });

    expect(
      screen.getByRole("button", { name: t("equipment.items.action.assign") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("equipment.items.action.startMaintenance") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("equipment.items.action.return") })
    ).toBeNull();
  });

  it("`assigned` -> return ҳаст, assign нест", async () => {
    setup({ handlers: { [ITEM_PATH]: () => makeEquipment({ status: "assigned" }) } });
    renderWithLocale(<EquipmentDetailPage />);
    await screen.findByRole("heading", { level: 1 });

    expect(
      screen.getByRole("button", { name: t("equipment.items.action.return") })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("equipment.items.action.assign") })
    ).toBeNull();
  });

  it("`maintenance` -> ҳеҷ тугмаи амал нест", async () => {
    setup({ handlers: { [ITEM_PATH]: () => makeEquipment({ status: "maintenance" }) } });
    renderWithLocale(<EquipmentDetailPage />);
    await screen.findByRole("heading", { level: 1 });

    expect(
      screen.queryByRole("button", { name: t("equipment.items.action.assign") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("equipment.items.action.return") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("equipment.items.action.startMaintenance") })
    ).toBeNull();
  });

  it("бе `warehouse.issue` тугмаи assign нест, ҳатто барои `available`", async () => {
    setup({ permissions: ["warehouse.view"] });
    renderWithLocale(<EquipmentDetailPage />);
    await screen.findByRole("heading", { level: 1 });

    expect(
      screen.queryByRole("button", { name: t("equipment.items.action.assign") })
    ).toBeNull();
    // Формаи сабти истифода низ `warehouse.issue` мехоҳад.
    expect(screen.queryByLabelText(t("equipment.usage.field.date"))).toBeNull();
  });
});
