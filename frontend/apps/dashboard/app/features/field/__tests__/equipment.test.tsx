// Тестҳои экрани «Техника».
//
// Ду даъво:
//   1. «Техникаи ман» маҳз таъиноти ФАЪОЛи корбари ҶОРӢ аст — на рӯйхати
//      умумӣ, ки баъд дар мизоҷ филтр мешавад.
//   2. Иҷозатҳо аз namespace-и `warehouse.*` меоянд ва сабти истифода
//      (`warehouse.issue`) аз сабти шикаст (`warehouse.manage`) ҶУДОст.

import { afterEach, describe, expect, it, vi } from "vitest";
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
  /** Қадами 1-и занҷири акс — presign. */
  requestAttachmentUpload: ReturnType<typeof vi.fn>;
  /** Қадами 3-и занҷири акс — тасдиқи анҷом. */
  completeAttachment: ReturnType<typeof vi.fn>;
  container: HTMLElement;
}

function makeFile(name: string, type: string, size: number): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size, configurable: true });
  return file;
}

/**
 * XHR-и қалбакӣ барои қадами 2 (`PUT`-и мустақим ба анбор).
 *
 * Компонент `createRequest`-ро аз саҳифа НАМЕГИРАД, бинобар ин иваз кардани
 * `XMLHttpRequest`-и глобалӣ ягона роҳи санҷидани занҷири ВОҚЕИСТ.
 */
function stubUploadTransport(): { sent: { url: string; headers: Record<string, string> }[] } {
  const sent: { url: string; headers: Record<string, string> }[] = [];
  class FakeXhr {
    status = 200;
    withCredentials = true;
    upload: { onprogress?: (event: ProgressEvent) => void } = {};
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    private url = "";
    private headers: Record<string, string> = {};
    open(_method: string, url: string): void {
      this.url = url;
    }
    setRequestHeader(name: string, value: string): void {
      this.headers[name] = value;
    }
    send(): void {
      sent.push({ url: this.url, headers: this.headers });
      this.onload?.();
    }
  }
  vi.stubGlobal("XMLHttpRequest", FakeXhr as unknown as typeof XMLHttpRequest);
  return { sent };
}

function mount(options: { permissions?: readonly string[] } = {}): Stubs {
  const { permissions = [EQUIPMENT_VIEW_PERMISSION] } = options;

  const requestAttachmentUpload = vi.fn(async () => ({
    attachment: {
      id: "att-9",
      downtime: "dt-1",
      // Версияи ХУДИ АКС — на версияи шикаст. Қадами сеюм маҳз ҳаминро мехоҳад.
      row_version: 3,
    },
    upload: {
      method: "PUT",
      url: "https://storage.local/bucket/att-9?sig=zzz",
      headers: { "Content-Type": "image/jpeg" },
      expires_in: 600,
    },
  }));
  const completeAttachment = vi.fn(async () => ({ id: "att-9", file_status: "ready" }));

  const stubs = {
    assignments: vi.fn(async () => paginated([makeAssignment()])),
    items: vi.fn(async () => paginated([makeEquipment()])),
    usage: vi.fn(async () => ({ id: "ul-1" })),
    // Ҷавоби воқеии сарҳад `equipment`-ро низ дорад: панели акс маҳз аз рӯи он
    // мефаҳмад, ки зери кадом корт истад.
    downtime: vi.fn(async () => ({ id: "dt-1", equipment: "eq-1", row_version: 1 })),
    maintenance: vi.fn(async () => paginated([])),
    requestAttachmentUpload,
    completeAttachment,
  };

  const client = {
    projects: vi.fn(async () => paginated([{ id: "p-1", name: "Tower A" } as Project])),
    equipment: {
      assignments: { list: stubs.assignments },
      items: { list: stubs.items },
      usageLogs: { create: stubs.usage },
      downtimes: {
        create: stubs.downtime,
        requestAttachmentUpload,
        completeAttachment,
      },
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

  const { container } = renderWithLocale(<FieldEquipmentView />);
  return { ...stubs, container };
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
  it("рӯйхати хизматрасонӣ ошкоро мегӯяд, ки сарҳади огоҳӣ нест", async () => {
    mount();
    expect(await screen.findByText(t("field.equipment.maintenanceHint"))).toBeInTheDocument();
  });
});

// =============================================================================
// 5. Занҷири ВОҚЕИИ акси шикаст
// =============================================================================
//
// То ин мавҷ ин ҷо матни узр («тугмаи акс сохта нашуд») тасдиқ мешуд — яъне
// холигӣ бо ТЕСТ қулф карда шуда буд. Ҳоло ҳамон ҷой занҷири ҳақиқиро месанҷад.

describe("техникаи майдонӣ · акси шикаст", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Формаи шикастро мекушояд ва як сабт мегузорад. */
  async function recordDowntime(user: ReturnType<typeof userEvent.setup>): Promise<void> {
    await screen.findByTestId("field-equipment-downtime-submit");
    await user.type(
      screen.getByLabelText(t("field.equipment.downtimeReason")),
      "Занҷир канда шуд"
    );
    await user.click(screen.getByTestId("field-equipment-downtime-submit"));
  }

  it("сабти шикаст `started_at`-ро МЕФИРИСТАД", async () => {
    // Ин санҷиш аз ЗИНДА санҷиш омад. `EquipmentDowntime.started_at`
    // `DateTimeField()`-и бе `null` ва бе `default` аст ва serializer онро на
    // read-only мекунад ва на пешфарз медиҳад. Баданаи бе он ҷавоби воқеии
    //     400 validation_error — {"field":"started_at","code":"required"}
    // мегирад, яъне сабти шикаст аз PWA ҲЕҶ ГОҲ кор накардааст. Ҳамаи тестҳои
    // пешина `create`-ро мок мекарданд ва маҳз аз ин рӯ инро надиданд.
    const user = userEvent.setup();
    const stubs = mount({
      permissions: [EQUIPMENT_VIEW_PERMISSION, EQUIPMENT_DOWNTIME_PERMISSION],
    });

    await recordDowntime(user);

    await waitFor(() => expect(stubs.downtime).toHaveBeenCalledTimes(1));
    const body = stubs.downtime.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body.equipment).toBe("eq-1");
    expect(body.severity).toBe("medium");
    expect(typeof body.started_at).toBe("string");
    // Лаҳза бояд БОЗХОНДАШАВАНДА ва бо минтақаи вақт бошад, вагарна сервер
    // онро дар минтақаи дигар мехонд.
    expect(Number.isNaN(Date.parse(body.started_at as string))).toBe(false);
    expect(body.started_at).toMatch(/Z$|[+-]\d{2}:\d{2}$/);
  });

  it("панели акс ПЕШ аз сабти шикаст умуман нест", async () => {
    // Замима `downtime`-и ҳатмӣ дорад. Тугмаи пеш аз сабт ба корбар ваъда
    // медод, ки сурат ҷое мемонад — ҳол он ки ҳеҷ сатре вуҷуд надорад.
    mount({ permissions: [EQUIPMENT_VIEW_PERMISSION, EQUIPMENT_DOWNTIME_PERMISSION] });
    await screen.findByTestId("field-equipment-downtime-submit");
    expect(screen.queryByTestId("field-equipment-photos")).toBeNull();
  });

  it("акс се қадамро мегузарад: presign -> PUT-и мустақим -> complete", async () => {
    const transport = stubUploadTransport();
    const user = userEvent.setup();
    const stubs = mount({
      permissions: [EQUIPMENT_VIEW_PERMISSION, EQUIPMENT_DOWNTIME_PERMISSION],
    });

    await recordDowntime(user);

    await screen.findByTestId("field-equipment-photos");
    const input = stubs.container.querySelector("input[type=file]") as HTMLInputElement;
    await user.upload(input, makeFile("chain.jpg", "image/jpeg", 90_000));

    await waitFor(() => {
      expect(stubs.completeAttachment).toHaveBeenCalled();
    });

    // Қадами 1 — ба ҳамон шикасти навакак сабтшуда.
    const [downtimeId, body] = stubs.requestAttachmentUpload.mock.calls[0] as unknown as [
      string,
      { filename: string; content_type: string; size: number; photo_kind: string },
    ];
    expect(downtimeId).toBe("dt-1");
    expect(body.filename).toBe("chain.jpg");
    expect(body.content_type).toBe("image/jpeg");
    expect(body.size).toBe(90_000);
    expect(body.photo_kind).toBe("breakdown");

    // Қадами 2 — байтҳо ба АНБОР, бе ягон сарлавҳаи худӣ.
    expect(transport.sent).toHaveLength(1);
    expect(transport.sent[0]!.url).toBe("https://storage.local/bucket/att-9?sig=zzz");
    expect(transport.sent[0]!.headers).toEqual({ "Content-Type": "image/jpeg" });

    // Қадами 3 — версияи ХУДИ АКС (3).
    const [doneDowntime, attachmentId, version] = stubs.completeAttachment.mock
      .calls[0] as unknown as [string, string, number];
    expect(doneDowntime).toBe("dt-1");
    expect(attachmentId).toBe("att-9");
    expect(version).toBe(3);
  });
});
