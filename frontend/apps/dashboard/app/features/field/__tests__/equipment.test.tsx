// Тестҳои экрани «Техника».
//
// Ду даъво:
//   1. «Техникаи ман» маҳз таъиноти ФАЪОЛи корбари ҶОРӢ аст — на рӯйхати
//      умумӣ, ки баъд дар мизоҷ филтр мешавад.
//   2. Иҷозатҳо аз namespace-и `warehouse.*` меоянд ва сабти истифода
//      (`warehouse.issue`) аз сабти шикаст (`warehouse.manage`) ҶУДОст.

import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import type { Equipment, EquipmentAssignment, Project } from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import type { ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  EQUIPMENT_DOWNTIME_PERMISSION,
  EQUIPMENT_USAGE_PERMISSION,
  EQUIPMENT_VIEW_PERMISSION,
  FieldEquipmentView,
} from "../views/equipment-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const USER_ID = "u-42";

function makeEquipment(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: "eq-1",
    code: "EXC-01",
    name: "Экскаватор",
    category: null,
    manufacturer: "",
    model_name: "",
    serial_number: "",
    year: null,
    ownership: "owned",
    status: "assigned",
    warehouse: null,
    current_project: "p-1",
    meter_type: "hours",
    meter_value: "1200.00",
    maintenance_interval_value: null,
    maintenance_interval_days: null,
    last_maintenance_at: null,
    notes: "",
    archived_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: 1,
    ...overrides,
  } as Equipment;
}

function makeAssignment(overrides: Partial<EquipmentAssignment> = {}): EquipmentAssignment {
  return {
    id: "ea-1",
    equipment: "eq-1",
    project: "p-1",
    task: null,
    responsible: USER_ID,
    started_at: "2026-08-01T06:00:00Z",
    expected_return_at: null,
    returned_at: null,
    condition_out: "",
    condition_in: "",
    status: "active",
    created_at: "2026-08-01T06:00:00Z",
    updated_at: "2026-08-01T06:00:00Z",
    row_version: 1,
    ...overrides,
  } as EquipmentAssignment;
}

interface Stubs {
  assignments: ReturnType<typeof vi.fn>;
  items: ReturnType<typeof vi.fn>;
  usage: ReturnType<typeof vi.fn>;
  downtime: ReturnType<typeof vi.fn>;
  maintenance: ReturnType<typeof vi.fn>;
}

function mount(options: { permissions?: readonly string[] } = {}): Stubs {
  const { permissions = [EQUIPMENT_VIEW_PERMISSION] } = options;

  const stubs: Stubs = {
    assignments: vi.fn(async () => paginated([makeAssignment()])),
    items: vi.fn(async () => paginated([makeEquipment()])),
    usage: vi.fn(async () => ({ id: "ul-1" })),
    downtime: vi.fn(async () => ({ id: "dt-1" })),
    maintenance: vi.fn(async () => paginated([])),
  };

  const client = {
    projects: vi.fn(async () => paginated([{ id: "p-1", name: "Tower A" } as Project])),
    equipment: {
      assignments: { list: stubs.assignments },
      items: { list: stubs.items },
      usageLogs: { create: stubs.usage },
      downtimes: { create: stubs.downtime },
      maintenanceRecords: { list: stubs.maintenance },
    },
  };

  auth.state = {
    ...makeAuthState({ client: client as unknown as ClientStub, permissions }),
    me: {
      user: { id: USER_ID, full_name: "Оператор" },
      companies: [],
      permissions: [...permissions],
      current_company_id: "company-1",
    } as unknown as AuthState["me"],
  };

  renderWithLocale(<FieldEquipmentView />);
  return stubs;
}

// =============================================================================
// 1. «Техникаи ман»
// =============================================================================

describe("техникаи майдонӣ · техникаи ман", () => {
  it("маҳз таъиноти ФАЪОЛи корбари ҷориро дархост мекунад", async () => {
    const stubs = mount();

    await waitFor(() => expect(stubs.assignments).toHaveBeenCalledTimes(1));
    expect(stubs.assignments).toHaveBeenCalledWith({
      responsible: USER_ID,
      status: "active",
    });
  });

  it("номи техникаро аз рӯйхат мегирад, на UUID-и хомро нишон медиҳад", async () => {
    mount();
    const list = await screen.findByTestId("field-equipment-mine");
    await waitFor(() => expect(list).toHaveTextContent("EXC-01"));
    expect(list).toHaveTextContent("Экскаватор");
    expect(list).not.toHaveTextContent("eq-1");
  });

  it("рӯйхати «дастрас» филтри лоиҳаро ба СЕРВЕР медиҳад, на ба мизоҷ", async () => {
    const stubs = mount();
    await waitFor(() => expect(stubs.items).toHaveBeenCalled());

    // Даъвати аввал — харитаи номҳо (бе филтри ҳолат); дуюм — худи рӯйхати
    // дастрас.
    const availableCall = stubs.items.mock.calls
      .map(([params]) => params as Record<string, unknown>)
      .find((params) => params.status === "available");
    expect(availableCall).toBeDefined();
    expect(availableCall).not.toHaveProperty("current_project");

    await userEvent.selectOptions(await screen.findByTestId("field-project-picker"), "p-1");

    await waitFor(() => {
      const filtered = stubs.items.mock.calls
        .map(([params]) => params as Record<string, unknown>)
        .find((params) => params.current_project === "p-1");
      expect(filtered).toBeDefined();
    });
  });
});

// =============================================================================
// 2. Иҷозатҳои ҶУДО
// =============================================================================

describe("техникаи майдонӣ · иҷозатҳо", () => {
  it("иҷозатҳо аз namespace-и анбор меоянд, на аз `equipment.*`", () => {
    expect(EQUIPMENT_VIEW_PERMISSION).toBe("warehouse.view");
    expect(EQUIPMENT_USAGE_PERMISSION).toBe("warehouse.issue");
    expect(EQUIPMENT_DOWNTIME_PERMISSION).toBe("warehouse.manage");
  });

  it("бе `warehouse.issue` формаи истифода нест ва сабаб навишта шудааст", async () => {
    mount({ permissions: [EQUIPMENT_VIEW_PERMISSION] });
    const list = await screen.findByTestId("field-equipment-mine");

    await waitFor(() => expect(list).toHaveTextContent(t("field.equipment.noUsagePermission")));
    expect(screen.queryByTestId("field-equipment-usage-submit")).toBeNull();
  });

  it("бе `warehouse.manage` формаи шикаст нест", async () => {
    mount({ permissions: [EQUIPMENT_VIEW_PERMISSION, EQUIPMENT_USAGE_PERMISSION] });
    const list = await screen.findByTestId("field-equipment-mine");

    await waitFor(() => expect(list).toHaveTextContent(t("field.equipment.noDowntimePermission")));
    expect(screen.queryByTestId("field-equipment-downtime-submit")).toBeNull();
    // …вале формаи истифода ҳаст: ду код ҶУДОянд.
    expect(screen.getByText(t("field.equipment.usage"))).toBeInTheDocument();
  });
});

// =============================================================================
// 3. Сабти истифода
// =============================================================================

describe("техникаи майдонӣ · сабти истифода", () => {
  it("бе соат ва бе ҳисобкунак тугма баста мемонад", async () => {
    const stubs = mount({
      permissions: [EQUIPMENT_VIEW_PERMISSION, EQUIPMENT_USAGE_PERMISSION],
    });

    await userEvent.click(await screen.findByText(t("field.equipment.usage")));
    const submit = await screen.findByTestId("field-equipment-usage-submit");
    expect(submit).toBeDisabled();

    await userEvent.click(submit);
    expect(stubs.usage).not.toHaveBeenCalled();
  });

  it("бо соат сабт мераваду лоиҳа аз ТАЪИНОТ гирифта мешавад", async () => {
    const stubs = mount({
      permissions: [EQUIPMENT_VIEW_PERMISSION, EQUIPMENT_USAGE_PERMISSION],
    });

    await userEvent.click(await screen.findByText(t("field.equipment.usage")));
    const hours = screen.getByLabelText(t("field.equipment.usageHours"));
    await userEvent.type(hours, "7.5");

    await userEvent.click(screen.getByTestId("field-equipment-usage-submit"));

    await waitFor(() => expect(stubs.usage).toHaveBeenCalledTimes(1));
    const body = stubs.usage.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body.equipment).toBe("eq-1");
    expect(body.hours).toBe("7.5");
    expect(body.meter_reading).toBeNull();
    expect(body.project).toBe("p-1");
  });
});

// =============================================================================
// 4. Холигоҳи ошкор
// =============================================================================

describe("техникаи майдонӣ · холигоҳ", () => {
  it("тугмаи акси шикаст сохта нашуд ва сабаб ошкоро навишта шудааст", async () => {
    mount();
    const panel = await screen.findByTestId("field-equipment-no-photo");
    expect(panel).toHaveTextContent(t("field.equipment.noPhotoHint"));
  });

  it("рӯйхати хизматрасонӣ ошкоро мегӯяд, ки сарҳади огоҳӣ нест", async () => {
    mount();
    expect(await screen.findByText(t("field.equipment.maintenanceHint"))).toBeInTheDocument();
  });
});
