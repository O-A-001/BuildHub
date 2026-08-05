// Тестҳои саҳифаи `/warehouse/analytics`: рақамҳо аз endpoint-ҳои ВОҚЕИИ
// analytics меоянд (`/warehouse/analytics/stock|consumption|movements/`) ва
// саҳифа онҳоро айнан нишон медиҳад; ҳаракатҳои постшудаи охирин рӯйхати
// оддӣ мемонанд.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  WarehouseConsumptionAnalytics,
  WarehouseMovementAnalytics,
  WarehouseStockAnalytics,
} from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  makeMovement,
  makeWarehouseClient,
  paginated,
  type TestWarehouseHttp,
} from "./_support";
import AnalyticsPage from "../../../(protected)/warehouse/analytics/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ENVELOPE = {
  date_from: null,
  date_to: null,
  generated_at: "2026-08-01T10:00:00Z",
  filters: { warehouse: null, project: null, material: null },
} as const;

function makeStockAnalytics(): WarehouseStockAnalytics {
  return {
    ...ENVELOPE,
    cached: false,
    low_stock_materials: 3,
    out_of_stock_materials: 2,
    on_hand_total: "1250.000",
    reserved_total: "21.500",
    in_transit_total: "5.250",
    expiring_batches: 4,
    quarantine_batches: 1,
    pending_stock_counts: 6,
  };
}

function makeMovementAnalytics(): WarehouseMovementAnalytics {
  return {
    ...ENVELOPE,
    window_from: "2026-07-03",
    window_to: "2026-08-01",
    total: 67,
    by_type: {
      receipt: 60,
      issue: 7,
      transfer_out: 0,
      transfer_in: 0,
      return_to_warehouse: 0,
      return_to_supplier: 0,
      adjustment_in: 0,
      adjustment_out: 0,
      reservation: 0,
      reservation_release: 0,
      consumption: 0,
      reversal: 0,
    },
    by_day: [{ day: "2026-08-01", movements: 67 }],
  };
}

function makeConsumptionAnalytics(): WarehouseConsumptionAnalytics {
  return {
    ...ENVELOPE,
    by_project: [{ project_id: "p-1", quantity: "12.500" }],
    by_material: [{ material_id: "mat-1", sku: "CEM-001", quantity: "12.500" }],
    by_month: [{ month: "2026-08-01", quantity: "12.500" }],
  };
}

function setup(): TestWarehouseHttp {
  const { client, http } = makeWarehouseClient({
    "/warehouse/analytics/stock/": () => makeStockAnalytics(),
    "/warehouse/analytics/movements/": () => makeMovementAnalytics(),
    "/warehouse/analytics/consumption/": () => makeConsumptionAnalytics(),
    // Ҷадвали «охиринҳо» рӯйхати оддии постшуда мемонад.
    "/warehouse/movements/": () =>
      paginated([makeMovement({ status: "posted", number: "MV-POSTED" })]),
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["warehouse.view"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/warehouse/analytics");
  auth.state = null;
});

describe("таҳлил", () => {
  it("рақамҳои захира аз `analytics/stock/` render мешаванд", async () => {
    const http = setup();
    renderWithLocale(<AnalyticsPage />);

    // Миқдорҳои Decimal АЙНАН ҳамчун сатр нишон дода мешаванд.
    expect(await screen.findByText("1250.000")).toBeInTheDocument();
    expect(screen.getByText("21.500")).toBeInTheDocument();
    expect(screen.getByText("5.250")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();

    // Дархост маҳз GET-и endpoint-и analytics аст (на count-и page_size=1).
    const stockRequest = http.last("/warehouse/analytics/stock/");
    expect(stockRequest?.method).toBe("get");
  });

  it("ҳаракатҳо аз рӯи навъ бо тиреза ва ҷамъи серверӣ меоянд", async () => {
    setup();
    renderWithLocale(<AnalyticsPage />);

    // Танҳо навъҳои ғайрисифр рӯйхат мешаванд.
    expect(await screen.findByText("60")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText(/67/)).toBeInTheDocument();
    expect(screen.getByText(/2026-07-03/)).toBeInTheDocument();
    expect(
      screen.getAllByText(t("warehouse.movementType.receipt")).length
    ).toBeGreaterThan(0);
  });

  it("истеъмол аз рӯи мавод бо SKU ва миқдори серверӣ render мешавад", async () => {
    setup();
    renderWithLocale(<AnalyticsPage />);

    expect(await screen.findByText("CEM-001")).toBeInTheDocument();
    expect(screen.getByText("12.500")).toBeInTheDocument();
  });

  it("ҳаракатҳои постшудаи охирин бо истинод рӯйхат мешаванд", async () => {
    setup();
    renderWithLocale(<AnalyticsPage />);

    const link = await screen.findByRole("link", { name: "MV-POSTED" });
    expect(link).toHaveAttribute("href", "/warehouse/movements/mov-1");
  });

  it("бе `warehouse.view` саҳифа дархост намефиристад", async () => {
    const http = setup();
    auth.state = makeAuthState({ client: {} as ClientStub, permissions: [] });
    renderWithLocale(<AnalyticsPage />);

    expect(await screen.findByText(t("warehouse.common.forbiddenTitle"))).toBeInTheDocument();
    expect(http.requests).toHaveLength(0);
  });
});
