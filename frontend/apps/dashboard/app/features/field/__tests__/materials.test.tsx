// Тестҳои экрани «Мавод».
//
// Даъвои марказӣ: тақсими нодурусти санҷиш (`пазируфта + рад + вайрон > омада`)
// ПЕШ аз дархост гирифта мешавад. Ин ҳамон қоидаи
// `services_receiving.inspect_receipt` аст ва мизоҷ онро такрор мекунад, то
// анбордор дар назди мошин ҷавоби серверро интизор нашавад.

import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import type { GoodsReceipt, GoodsReceiptLine } from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import type { ClientStub } from "../../../components/__tests__/_harness/stubs";
import {
  FieldMaterialsView,
  MATERIALS_RECEIVE_PERMISSION,
  MATERIALS_VIEW_PERMISSION,
  inspectBody,
  inspectDraftError,
  inspectLineError,
} from "../views/materials-view";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function makeLine(overrides: Partial<GoodsReceiptLine> = {}): GoodsReceiptLine {
  return {
    id: "grl-1",
    order_line: null,
    material: "11111111-2222-3333-4444-555555555555",
    quantity_received: "10.000",
    quantity_accepted: "0.000",
    quantity_rejected: "0.000",
    quantity_damaged: "0.000",
    batch: null,
    expiry_date: null,
    location: null,
    note: "",
    row_version: 1,
    ...overrides,
  };
}

function makeReceipt(overrides: Partial<GoodsReceipt> = {}): GoodsReceipt {
  return {
    id: "grn-1",
    number: "GRN-000001",
    order: null,
    supplier: null,
    warehouse: "wh-1",
    delivery: null,
    status: "received",
    received_at: "2026-08-15T05:00:00Z",
    posted_at: null,
    movement: null,
    lines: [makeLine()],
    created_at: "2026-08-15T05:00:00Z",
    updated_at: "2026-08-15T05:00:00Z",
    row_version: 4,
    ...overrides,
  } as GoodsReceipt;
}

interface Stubs {
  inspect: ReturnType<typeof vi.fn>;
  receive: ReturnType<typeof vi.fn>;
  post: ReturnType<typeof vi.fn>;
}

function mount(
  options: { permissions?: readonly string[]; receipts?: GoodsReceipt[] } = {}
): Stubs {
  const { permissions = [MATERIALS_VIEW_PERMISSION], receipts = [makeReceipt()] } = options;

  const stubs: Stubs = {
    inspect: vi.fn(async () => ({ id: "insp-1" })),
    receive: vi.fn(async () => makeReceipt()),
    post: vi.fn(async () => makeReceipt({ status: "posted" })),
  };

  const client = {
    procurement: {
      deliverySchedules: { list: vi.fn(async () => paginated([])) },
      supplierDeliveries: { list: vi.fn(async () => paginated([])) },
    },
    warehouse: {
      goodsReceipts: {
        list: vi.fn(async () => paginated(receipts)),
        inspect: stubs.inspect,
        receive: stubs.receive,
        post: stubs.post,
      },
    },
  };

  auth.state = makeAuthState({ client: client as unknown as ClientStub, permissions });
  renderWithLocale(<FieldMaterialsView />);
  return stubs;
}

// =============================================================================
// 1. Функсияҳои СОФ — ҳамон қоидаи backend
// =============================================================================

describe("маводи майдонӣ · қоидаи тақсим", () => {
  const line = makeLine({ quantity_received: "10" });

  it("ҷамъи баробар ба омада иҷозат аст", () => {
    expect(inspectLineError(line, { accepted: "7", rejected: "2", damaged: "1" })).toBeNull();
  });

  it("ҷамъи зиёдтар аз омада `tooBig` медиҳад", () => {
    expect(inspectLineError(line, { accepted: "8", rejected: "2", damaged: "3" })).toBe("tooBig");
  });

  it("миқдори манфӣ `negative` медиҳад", () => {
    expect(inspectLineError(line, { accepted: "-1", rejected: "0", damaged: "0" })).toBe(
      "negative"
    );
  });

  it("матни ғайрирақамӣ ҳамчун хато гирифта мешавад, на ҳамчун сифр", () => {
    expect(inspectLineError(line, { accepted: "аз", rejected: "", damaged: "" })).toBe("negative");
  });

  it("майдони холӣ сифр аст ва хато нест", () => {
    expect(inspectLineError(line, { accepted: "", rejected: "", damaged: "" })).toBeNull();
  });

  it("`inspectDraftError` аввалин сатри нодурустро бармегардонад", () => {
    const lines = [makeLine({ id: "a", quantity_received: "5" }), makeLine({ id: "b" })];
    expect(
      inspectDraftError(lines, {
        a: { accepted: "5", rejected: "0", damaged: "0" },
        b: { accepted: "99", rejected: "0", damaged: "0" },
      })
    ).toBe("tooBig");
  });

  it("бадан майдони холиро ба `\"0\"` табдил медиҳад, на ба `undefined`", () => {
    expect(inspectBody([makeLine()], { "grl-1": { accepted: "3", rejected: "", damaged: "" } })).toEqual(
      [
        {
          receipt_line_id: "grl-1",
          quantity_passed: "3",
          quantity_failed: "0",
          quantity_damaged: "0",
        },
      ]
    );
  });
});

// =============================================================================
// 2. Экран: хато ПЕШ аз дархост
// =============================================================================

describe("маводи майдонӣ · санҷиши қабул", () => {
  it("ҷамъи зиёд хатои МИЗОҶӢ медиҳад ва дархост УМУМАН намеравад", async () => {
    const stubs = mount({
      permissions: [MATERIALS_VIEW_PERMISSION, MATERIALS_RECEIVE_PERMISSION],
    });

    await userEvent.click(
      await screen.findByRole("button", { name: t("field.materials.actionInspect") })
    );

    const form = await screen.findByTestId("field-materials-inspect");
    const inputs = form.querySelectorAll("input");
    expect(inputs).toHaveLength(3);

    await userEvent.type(inputs[0] as HTMLInputElement, "8");
    await userEvent.type(inputs[1] as HTMLInputElement, "2");
    await userEvent.type(inputs[2] as HTMLInputElement, "3");

    // Хато ФАВРӢ дар назди худи сатр аст.
    expect(await screen.findByRole("alert")).toHaveTextContent(t("field.materials.sumTooBig"));

    const submit = screen.getByTestId("field-materials-inspect-submit");
    expect(submit).toBeDisabled();

    await userEvent.click(submit);
    expect(stubs.inspect).not.toHaveBeenCalled();
  });

  it("тақсими дуруст дархостро бо `expected_version` мефиристад", async () => {
    const stubs = mount({
      permissions: [MATERIALS_VIEW_PERMISSION, MATERIALS_RECEIVE_PERMISSION],
    });

    await userEvent.click(
      await screen.findByRole("button", { name: t("field.materials.actionInspect") })
    );

    const form = await screen.findByTestId("field-materials-inspect");
    const inputs = form.querySelectorAll("input");
    await userEvent.type(inputs[0] as HTMLInputElement, "7");
    await userEvent.type(inputs[1] as HTMLInputElement, "2");
    await userEvent.type(inputs[2] as HTMLInputElement, "1");

    expect(screen.queryByRole("alert")).toBeNull();

    await userEvent.click(screen.getByTestId("field-materials-inspect-submit"));

    await waitFor(() => expect(stubs.inspect).toHaveBeenCalledTimes(1));
    const [id, body, version] = stubs.inspect.mock.calls[0] as [string, unknown, number];
    expect(id).toBe("grn-1");
    expect(version).toBe(4);
    expect(body).toEqual({
      lines: [
        {
          receipt_line_id: "grl-1",
          quantity_passed: "7",
          quantity_failed: "2",
          quantity_damaged: "1",
        },
      ],
    });
  });
});

// =============================================================================
// 3. Иҷозат ва ҳолати ҳуҷҷат
// =============================================================================

describe("маводи майдонӣ · иҷозат ва ҳолат", () => {
  it("бе `warehouse.receive` ҳеҷ тугмаи амал нест", async () => {
    mount({ permissions: [MATERIALS_VIEW_PERMISSION] });

    await waitFor(() => {
      expect(screen.getByTestId("field-materials-read-only")).toBeInTheDocument();
    });
    for (const key of [
      "field.materials.actionReceive",
      "field.materials.actionInspect",
      "field.materials.actionPost",
    ]) {
      expect(screen.queryByRole("button", { name: t(key) })).toBeNull();
    }
    expect(screen.getByText(MATERIALS_RECEIVE_PERMISSION)).toBeInTheDocument();
  });

  it("ҳуҷҷати `posted` ҳеҷ тугмаи гузариш надорад", async () => {
    mount({
      permissions: [MATERIALS_VIEW_PERMISSION, MATERIALS_RECEIVE_PERMISSION],
      receipts: [makeReceipt({ status: "posted" })],
    });

    await waitFor(() => {
      expect(screen.getByTestId("field-materials-receipts")).toBeInTheDocument();
    });
    for (const key of [
      "field.materials.actionReceive",
      "field.materials.actionInspect",
      "field.materials.actionPost",
    ]) {
      expect(screen.queryByRole("button", { name: t(key) })).toBeNull();
    }
  });

  it("ҳуҷҷати `draft` танҳо «қабул кардан»-ро медиҳад", async () => {
    mount({
      permissions: [MATERIALS_VIEW_PERMISSION, MATERIALS_RECEIVE_PERMISSION],
      receipts: [makeReceipt({ status: "draft" })],
    });

    expect(
      await screen.findByRole("button", { name: t("field.materials.actionReceive") })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("field.materials.actionInspect") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("field.materials.actionPost") })).toBeNull();
  });

  it("тугмаи акс сохта нашуд ва сабаб ошкоро навишта шудааст", async () => {
    mount({ permissions: [MATERIALS_VIEW_PERMISSION, MATERIALS_RECEIVE_PERMISSION] });
    const panel = await screen.findByTestId("field-materials-no-photo");
    expect(panel).toHaveTextContent(t("field.materials.noPhotoHint"));
  });
});
