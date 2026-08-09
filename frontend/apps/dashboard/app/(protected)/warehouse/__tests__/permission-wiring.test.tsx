// Тестҳои регрессионии гейти иҷозатҳо (аудити мухолифатии Phase 6).
//
// Ҳар тугмаи амал бояд МАҲЗ ҳамон иҷозатеро санҷад, ки backend барои худи
// endpoint мехоҳад — вагарна ё тугмаи намоён 403 медиҳад, ё корбари
// иҷозатдор тугмаро тамоман намебинад. Манбаъҳо:
//   * waste: `MaterialWasteViewSet` — create/approve/post ҳама `warehouse.adjust`;
//   * issues/consumption: approve — `warehouse.manage` (SoD, на прораб);
//   * returns: approve — `warehouse.manage`, receive — `warehouse.receive`;
//   * supplier-returns: approve — `warehouse.manage`, dispatch — `warehouse.issue`;
//   * GRN reverse: `warehouse.adjust` (receive кофӣ нест);
//   * movements: post/cancel аз рӯи НАВЪИ ҳаракат (`_MOVEMENT_TYPE_PERMISSION`).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  MaterialConsumption,
  MaterialReturn,
  MaterialWaste,
  SupplierReturn,
} from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  makeIssue,
  makeMovement,
  makeReceipt,
  makeWarehouseClient,
  paginated,
  type RouteHandler,
} from "../../../features/warehouse/__tests__/_support";
import WastePage from "../waste/page";
import IssueDetailPage from "../issues/[issueId]/page";
import ConsumptionPage from "../consumption/page";
import ReturnsPage from "../returns/page";
import SupplierReturnsPage from "../supplier-returns/page";
import ReceiptDetailPage from "../receipts/[receiptId]/page";
import MovementDetailPage from "../movements/[movementId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const TS = "2026-08-01T10:00:00Z";

function makeWaste(overrides: Partial<MaterialWaste> = {}): MaterialWaste {
  return {
    id: "waste-1",
    warehouse: "wh-1",
    project: null,
    material: "mat-1",
    quantity: "5.0000",
    reason: "шикаст",
    status: "draft",
    movement: null,
    created_at: TS,
    updated_at: TS,
    row_version: 1,
    ...overrides,
  };
}

function makeConsumption(overrides: Partial<MaterialConsumption> = {}): MaterialConsumption {
  return {
    id: "cons-1",
    issue: "iss-1",
    project: "p-1",
    task: null,
    consumed_at: TS,
    reported_by: null,
    approved_by: null,
    status: "submitted",
    movement: null,
    lines: [],
    created_at: TS,
    updated_at: TS,
    row_version: 1,
    ...overrides,
  };
}

function makeReturn(overrides: Partial<MaterialReturn> = {}): MaterialReturn {
  return {
    id: "ret-1",
    issue: "iss-1",
    warehouse: "wh-1",
    status: "draft",
    condition: "ok",
    movement: null,
    lines: [],
    created_at: TS,
    updated_at: TS,
    row_version: 1,
    ...overrides,
  };
}

function makeSupplierReturn(overrides: Partial<SupplierReturn> = {}): SupplierReturn {
  return {
    id: "sret-1",
    number: "SRT-01",
    receipt: "gr-1",
    supplier: "sup-1",
    status: "draft",
    reason: "нуқсон",
    movement: null,
    lines: [],
    created_at: TS,
    updated_at: TS,
    row_version: 1,
    ...overrides,
  };
}

function setup(permissions: readonly string[], handlers: Record<string, RouteHandler>): void {
  const { client } = makeWarehouseClient(handlers);
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions,
  });
}

beforeEach(() => {
  resetNavigation("/warehouse");
  auth.state = null;
});

// =============================================================================
// Партов: ҳамааш warehouse.adjust
// =============================================================================
describe("waste: create/approve бо warehouse.adjust", () => {
  const handlers = (): Record<string, RouteHandler> => ({
    "/warehouse/material-wastes/": () => paginated([makeWaste()]),
    "/warehouse/warehouses/": () => paginated([]),
    "/warehouse/materials/": () => paginated([]),
  });

  it("бо warehouse.issue (бе adjust) на тугмаи сохтан ҳаст, на approve", async () => {
    setup(["warehouse.view", "warehouse.issue"], handlers());
    renderWithLocale(<WastePage />);

    // Сатр омад — код-и мавод намоён аст.
    expect(await screen.findByText("mat-1")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("warehouse.wastes.createTitle") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("warehouse.wastes.action.approve") })
    ).toBeNull();
  });

  it("бо warehouse.adjust ҳам сохтан, ҳам approve намоён аст", async () => {
    setup(["warehouse.view", "warehouse.adjust"], handlers());
    renderWithLocale(<WastePage />);

    expect(await screen.findByText("mat-1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("warehouse.wastes.createTitle") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("warehouse.wastes.action.approve") })
    ).toBeInTheDocument();
  });
});

// =============================================================================
// Додани мавод: approve = warehouse.manage
// =============================================================================
describe("issue detail: approve бо warehouse.manage", () => {
  const handlers = (): Record<string, RouteHandler> => ({
    "/warehouse/material-issues/iss-1/": () => makeIssue({ status: "requested" }),
  });

  beforeEach(() => {
    resetNavigation("/warehouse/issues/iss-1");
    setTestParams({ issueId: "iss-1" });
  });

  it("бо warehouse.issue (бе manage) тугмаи «Тасдиқ» НЕСТ", async () => {
    setup(["warehouse.view", "warehouse.issue"], handlers());
    renderWithLocale(<IssueDetailPage />);

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toContain("MI-0001");
    expect(
      screen.queryByRole("button", { name: t("warehouse.issues.action.approve") })
    ).toBeNull();
  });

  it("бо warehouse.manage тугмаи «Тасдиқ» намоён аст", async () => {
    setup(["warehouse.view", "warehouse.manage"], handlers());
    renderWithLocale(<IssueDetailPage />);

    expect(
      await screen.findByRole("button", { name: t("warehouse.issues.action.approve") })
    ).toBeInTheDocument();
  });
});

// =============================================================================
// Истеъмол: approve = warehouse.manage
// =============================================================================
describe("consumption: approve бо warehouse.manage", () => {
  const handlers = (): Record<string, RouteHandler> => ({
    "/warehouse/material-consumptions/": () => paginated([makeConsumption()]),
  });

  it("бо warehouse.issue (бе manage) тугмаи «Тасдиқ» НЕСТ", async () => {
    setup(["warehouse.view", "warehouse.issue"], handlers());
    renderWithLocale(<ConsumptionPage />);

    expect(await screen.findByText("iss-1")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("warehouse.consumptions.action.approve") })
    ).toBeNull();
  });

  it("бо warehouse.manage тугмаи «Тасдиқ» намоён аст", async () => {
    setup(["warehouse.view", "warehouse.manage"], handlers());
    renderWithLocale(<ConsumptionPage />);

    expect(
      await screen.findByRole("button", { name: t("warehouse.consumptions.action.approve") })
    ).toBeInTheDocument();
  });
});

// =============================================================================
// Баргардонӣ ба анбор: approve = manage, receive = warehouse.receive
// =============================================================================
describe("returns: approve/manage ва receive/receive", () => {
  it("бо warehouse.issue ҳеҷ тугмаи амал нест", async () => {
    setup(["warehouse.view", "warehouse.issue"], {
      "/warehouse/material-returns/": () =>
        paginated([makeReturn(), makeReturn({ id: "ret-2", status: "approved" })]),
    });
    renderWithLocale(<ReturnsPage />);

    expect((await screen.findAllByText("iss-1")).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: t("warehouse.returns.action.approve") })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: t("warehouse.returns.action.receive") })
    ).toBeNull();
  });

  it("manage танҳо approve-ро, receive танҳо receive-ро мекушояд", async () => {
    setup(["warehouse.view", "warehouse.manage", "warehouse.receive"], {
      "/warehouse/material-returns/": () =>
        paginated([makeReturn(), makeReturn({ id: "ret-2", status: "approved" })]),
    });
    renderWithLocale(<ReturnsPage />);

    expect(
      await screen.findByRole("button", { name: t("warehouse.returns.action.approve") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("warehouse.returns.action.receive") })
    ).toBeInTheDocument();
  });
});

// =============================================================================
// Баргардонӣ ба таъминкунанда: approve = manage, dispatch = issue
// =============================================================================
describe("supplier-returns: approve/manage ва dispatch/issue", () => {
  const rows = (): Record<string, RouteHandler> => ({
    "/warehouse/supplier-returns/": () =>
      paginated([makeSupplierReturn(), makeSupplierReturn({ id: "sret-2", status: "approved" })]),
  });

  it("бо warehouse.receive ҳеҷ тугмаи амал нест (backend receive-ро намепазирад)", async () => {
    setup(["warehouse.view", "warehouse.receive"], rows());
    renderWithLocale(<SupplierReturnsPage />);

    expect((await screen.findAllByText("SRT-01")).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", {
        name: t("warehouse.receiving.supplierReturn.action.approve"),
      })
    ).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: t("warehouse.receiving.supplierReturn.action.dispatch"),
      })
    ).toBeNull();
  });

  it("manage approve-ро мекушояд, issue dispatch-ро", async () => {
    setup(["warehouse.view", "warehouse.manage", "warehouse.issue"], rows());
    renderWithLocale(<SupplierReturnsPage />);

    expect(
      await screen.findByRole("button", {
        name: t("warehouse.receiving.supplierReturn.action.approve"),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: t("warehouse.receiving.supplierReturn.action.dispatch"),
      })
    ).toBeInTheDocument();
  });
});

// =============================================================================
// GRN reverse: warehouse.adjust
// =============================================================================
describe("receipt detail: reverse бо warehouse.adjust", () => {
  const handlers = (): Record<string, RouteHandler> => ({
    "/warehouse/goods-receipts/gr-1/": () => makeReceipt({ status: "posted" }),
    "/warehouse/receiving-inspections/": () => paginated([]),
  });

  beforeEach(() => {
    resetNavigation("/warehouse/receipts/gr-1");
    setTestParams({ receiptId: "gr-1" });
  });

  it("бо warehouse.receive (бе adjust) тугмаи «Reverse» НЕСТ", async () => {
    setup(["warehouse.view", "warehouse.receive"], handlers());
    renderWithLocale(<ReceiptDetailPage />);

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toContain("GRN-0001");
    expect(
      screen.queryByRole("button", { name: t("warehouse.receiving.action.reverse") })
    ).toBeNull();
  });

  it("бо warehouse.adjust тугмаи «Reverse» намоён аст", async () => {
    setup(["warehouse.view", "warehouse.adjust"], handlers());
    renderWithLocale(<ReceiptDetailPage />);

    expect(
      await screen.findByRole("button", { name: t("warehouse.receiving.action.reverse") })
    ).toBeInTheDocument();
  });
});

// =============================================================================
// Ҳаракатҳо: post/cancel аз рӯи навъи ҳаракат
// =============================================================================
describe("movement detail: post/cancel аз рӯи навъи ҳаракат", () => {
  beforeEach(() => {
    resetNavigation("/warehouse/movements/mov-1");
    setTestParams({ movementId: "mov-1" });
  });

  it("ҳаракати receipt: танҳо-adjust post-ро НАМЕБИНАД (backend receive мехоҳад)", async () => {
    setup(["warehouse.view", "warehouse.adjust"], {
      "/warehouse/movements/mov-1/": () => makeMovement({ movement_type: "receipt" }),
    });
    renderWithLocale(<MovementDetailPage />);

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toContain("MV-0001");
    expect(
      screen.queryByRole("button", { name: t("warehouse.stock.movement.action.post") })
    ).toBeNull();
  });

  it("ҳаракати receipt: корбари receive post/cancel-ро мебинад", async () => {
    setup(["warehouse.view", "warehouse.receive"], {
      "/warehouse/movements/mov-1/": () => makeMovement({ movement_type: "receipt" }),
    });
    renderWithLocale(<MovementDetailPage />);

    expect(
      await screen.findByRole("button", { name: t("warehouse.stock.movement.action.post") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("warehouse.stock.movement.action.cancel") })
    ).toBeInTheDocument();
  });

  it("ҳаракати adjustment_in: танҳо-adjust post-ро мебинад", async () => {
    setup(["warehouse.view", "warehouse.adjust"], {
      "/warehouse/movements/mov-1/": () => makeMovement({ movement_type: "adjustment_in" }),
    });
    renderWithLocale(<MovementDetailPage />);

    expect(
      await screen.findByRole("button", { name: t("warehouse.stock.movement.action.post") })
    ).toBeInTheDocument();
  });
});
