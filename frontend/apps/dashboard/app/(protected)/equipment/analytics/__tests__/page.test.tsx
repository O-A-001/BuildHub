// Тести саҳифаи `/equipment/analytics`: рақамҳо аз ЯК ҷавоби
// `GET /equipment/analytics/` меоянд (`client.equipment.analytics.overview`)
// ва саҳифа онҳоро айнан нишон медиҳад; utilization таносуби СЕРВЕРИСТ, ки
// танҳо ба фоиз формат мешавад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  ANALYTICS_PATH,
  makeEquipmentAnalytics,
  makeEquipmentClient,
  type TestEquipmentHttp,
} from "../../../../features/equipment/__tests__/_support";
import EquipmentAnalyticsPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(): TestEquipmentHttp {
  const { client, http } = makeEquipmentClient({
    [ANALYTICS_PATH]: () => makeEquipmentAnalytics(),
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["warehouse.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/equipment/analytics");
  auth.state = null;
});

describe("analytics", () => {
  it("ҷамъбасти utilization, корношоямӣ ва хизматрасонии дермондаро меорад", async () => {
    const http = setup();
    renderWithLocale(<EquipmentAnalyticsPage />);

    // fleet_total = 10
    expect(await screen.findByText("10")).toBeInTheDocument();
    // utilization_rate = "0.5000" -> намоиши 50.0%
    expect(screen.getByText("50.0%")).toBeInTheDocument();
    // Таъинҳои фаъол = 5, мӯҳлатгузашта = 2.
    expect(screen.getByText(t("equipment.common.activeAssignments"))).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    // Корношоямии кушода = 3, шадид = 1, ҳалшуда = 7.
    expect(screen.getByText(t("equipment.common.openDowntimes"))).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    // Хизматрасонии кушода = maintenance_records_open = 4.
    expect(screen.getByText(t("equipment.common.openMaintenance"))).toBeInTheDocument();
    // Нақшаи дермонда = maintenance_plans_overdue = 1.
    expect(screen.getByText(t("equipment.common.overduePlans"))).toBeInTheDocument();
    // Тақсимот аз рӯи ҳолат бо матн меояд.
    expect(screen.getAllByText(t("equipment.status.available")).length).toBeGreaterThan(0);

    // ЯК дархост ба endpoint-и analytics — на даҳҳо count-и page_size=1.
    const analyticsRequests = http.requests.filter(
      (request) => request.path === ANALYTICS_PATH
    );
    expect(analyticsRequests).toHaveLength(1);
    expect(analyticsRequests[0]?.method).toBe("get");
  });

  it("парки холӣ utilization-ро «—» нишон медиҳад", async () => {
    const { client } = makeEquipmentClient({
      [ANALYTICS_PATH]: () =>
        makeEquipmentAnalytics({
          fleet_total: 0,
          utilization_rate: "0.0000",
          by_status: {
            available: 0,
            assigned: 0,
            in_use: 0,
            maintenance: 0,
            out_of_service: 0,
            retired: 0,
          },
        }),
    });
    auth.state = makeAuthState({
      client: client as unknown as ClientStub,
      permissions: ["warehouse.view"],
    });
    renderWithLocale(<EquipmentAnalyticsPage />);

    expect(await screen.findByText("—")).toBeInTheDocument();
  });

  it("бе `warehouse.view` саҳифа баста аст ва ҳеҷ дархост намеравад", async () => {
    const http = setup();
    auth.state = makeAuthState({ client: {} as ClientStub, permissions: [] });
    renderWithLocale(<EquipmentAnalyticsPage />);

    expect(await screen.findByText(t("equipment.common.forbiddenTitle"))).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});
