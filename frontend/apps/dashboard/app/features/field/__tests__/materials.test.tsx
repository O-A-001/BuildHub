// Тестҳои экрани «Мавод».
//
// Даъвои марказӣ: тақсими нодурусти санҷиш (`пазируфта + рад + вайрон > омада`)
// ПЕШ аз дархост гирифта мешавад. Ин ҳамон қоидаи
// `services_receiving.inspect_receipt` аст ва мизоҷ онро такрор мекунад, то
// анбордор дар назди мошин ҷавоби серверро интизор нашавад.

import { afterEach, describe, expect, it, vi } from "vitest";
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

function mount(
  options: { permissions?: readonly string[]; receipts?: GoodsReceipt[] } = {}
): Stubs {
  const { permissions = [MATERIALS_VIEW_PERMISSION], receipts = [makeReceipt()] } = options;

  const requestAttachmentUpload = vi.fn(async () => ({
    attachment: {
      id: "att-77",
      receipt: "grn-1",
      // Версияи ХУДИ ЗАМИМА. Қадами сеюм маҳз ҳаминро мехоҳад, на
      // `row_version`-и ҳуҷҷат (дар `makeReceipt` — 4). Рақамҳо ҚАСДАН фарқ
      // мекунанд, вагарна тест иштибоҳи «версияи ҳуҷҷатро фиристодем»-ро
      // намедид.
      row_version: 9,
    },
    upload: {
      method: "PUT",
      url: "https://storage.local/bucket/att-77?sig=abc",
      headers: { "Content-Type": "image/jpeg" },
      expires_in: 600,
    },
  }));
  const completeAttachment = vi.fn(async () => ({ id: "att-77", file_status: "ready" }));

  const stubs = {
    inspect: vi.fn(async () => ({ id: "insp-1" })),
    receive: vi.fn(async () => makeReceipt()),
    post: vi.fn(async () => makeReceipt({ status: "posted" })),
    requestAttachmentUpload,
    completeAttachment,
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
        requestAttachmentUpload,
        completeAttachment,
      },
    },
  };

  auth.state = makeAuthState({ client: client as unknown as ClientStub, permissions });
  const { container } = renderWithLocale(<FieldMaterialsView />);
  return { ...stubs, container };
}

/**
 * XHR-и қалбакӣ барои қадами 2 (`PUT`-и мустақим ба анбор).
 *
 * Компонент `createRequest`-ро аз саҳифа НАМЕГИРАД (ва набояд гирад: он дарзи
 * тест аст, на танзими маҳсулот), бинобар ин иваз кардани `XMLHttpRequest`-и
 * глобалӣ ягона роҳи санҷидани занҷири ВОҚЕИСТ — маҳз ҳамон роҳе, ки браузер
 * мегузарад.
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

  it("нозири танҳо-хониш панели аксро УМУМАН намебинад", async () => {
    // `attachments` дар `views_receiving.py` `warehouse.receive` мехоҳад.
    // Панели намоён ба чунин корбар 403-и ногаҳонӣ медод.
    mount({ permissions: [MATERIALS_VIEW_PERMISSION] });
    await screen.findByTestId("field-materials-receipts");
    expect(screen.queryByTestId("field-materials-photos")).toBeNull();
  });
});

// =============================================================================
// 4. Занҷири ВОҚЕИИ акси қабул
// =============================================================================
//
// То ин мавҷ ин ҷо матни узр («тугмаи акс сохта нашуд») тасдиқ мешуд — яъне
// холигӣ бо ТЕСТ қулф карда шуда буд. Ҳоло ҳамон ҷой занҷири ҳақиқиро месанҷад.

describe("маводи майдонӣ · акси қабул", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ҳуҷҷати СТОРНОШУДА панели аксро намедиҳад", async () => {
    // Ин санҷиш аз ЗИНДА санҷиш омад, на аз хондани код: панели акс дар ҳар
    // корт менамуд ва сервер дар ҳуҷҷати `reversed`
    //     409 immutable_record — «Ба ҳуҷҷати сторношуда замима илова намешавад»
    // медод. Анбордор аксро мегирифт ва танҳо БАЪД «нашуд»-ро мехонд.
    mount({
      permissions: [MATERIALS_VIEW_PERMISSION, MATERIALS_RECEIVE_PERMISSION],
      receipts: [makeReceipt({ status: "reversed" })],
    });
    await screen.findByTestId("field-materials-receipts");
    expect(screen.queryByTestId("field-materials-photos")).toBeNull();
  });

  it("ҳуҷҷати ПОСТШУДА панели аксро ҲАМОНО медиҳад", async () => {
    // `posted` қасдан кушода мемонад: баргардонӣ ба таъминкунанда маҳз пас аз
    // пост сохта мешавад ва аксҳои вайронӣ далели ҳамон баҳсанд.
    mount({
      permissions: [MATERIALS_VIEW_PERMISSION, MATERIALS_RECEIVE_PERMISSION],
      receipts: [makeReceipt({ status: "posted" })],
    });
    expect(await screen.findByTestId("field-materials-photos")).toBeInTheDocument();
  });

  it("акс се қадамро мегузарад: presign -> PUT-и мустақим -> complete", async () => {
    const transport = stubUploadTransport();
    const user = userEvent.setup();
    const stubs = mount({
      permissions: [MATERIALS_VIEW_PERMISSION, MATERIALS_RECEIVE_PERMISSION],
    });

    await screen.findByTestId("field-materials-photos");
    const input = stubs.container.querySelector("input[type=file]") as HTMLInputElement;
    await user.upload(input, makeFile("truck.jpg", "image/jpeg", 120_000));

    await waitFor(() => {
      expect(stubs.completeAttachment).toHaveBeenCalled();
    });

    // Қадами 1 — ба ҲАМОН ҳуҷҷат ва бо метадоннаи ҳамон файл.
    expect(stubs.requestAttachmentUpload).toHaveBeenCalledTimes(1);
    const [receiptId, body] = stubs.requestAttachmentUpload.mock.calls[0] as unknown as [
      string,
      { filename: string; content_type: string; size: number; attachment_kind: string },
    ];
    expect(receiptId).toBe("grn-1");
    expect(body.filename).toBe("truck.jpg");
    expect(body.content_type).toBe("image/jpeg");
    expect(body.size).toBe(120_000);
    expect(body.attachment_kind).toBe("goods");

    // Қадами 2 — байтҳо ба АНБОР рафтанд, на ба API-и мо, ва имзо тоза монд.
    expect(transport.sent).toHaveLength(1);
    expect(transport.sent[0]!.url).toBe("https://storage.local/bucket/att-77?sig=abc");
    expect(transport.sent[0]!.headers).toEqual({ "Content-Type": "image/jpeg" });

    // Қадами 3 — версияи ХУДИ ЗАМИМА (9), на версияи ҳуҷҷат (4).
    const [doneReceipt, attachmentId, version] = stubs.completeAttachment.mock
      .calls[0] as unknown as [string, string, number];
    expect(doneReceipt).toBe("grn-1");
    expect(attachmentId).toBe("att-77");
    expect(version).toBe(9);
  });

  it("агар PUT афтад, қадами `complete` УМУМАН намеравад", async () => {
    // Сатри замима он гоҳ дар ҳолати `pending` мемонад ва сервер онро худаш
    // тоза мекунад. Даъвати `complete`-и «умедворона» файли НОРАСИДАро `ready`
    // эълон мекард — далели қабули холӣ.
    const opened: string[] = [];
    class FailingXhr {
      status = 403;
      withCredentials = true;
      upload = {};
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;
      open(_method: string, url: string): void {
        opened.push(url);
      }
      setRequestHeader(): void {}
      send(): void {
        this.onload?.();
      }
    }
    vi.stubGlobal("XMLHttpRequest", FailingXhr as unknown as typeof XMLHttpRequest);

    const user = userEvent.setup();
    const stubs = mount({
      permissions: [MATERIALS_VIEW_PERMISSION, MATERIALS_RECEIVE_PERMISSION],
    });

    await screen.findByTestId("field-materials-photos");
    const input = stubs.container.querySelector("input[type=file]") as HTMLInputElement;
    await user.upload(input, makeFile("truck.jpg", "image/jpeg", 120_000));

    const item = await screen.findByTestId("field-photo-item");
    await waitFor(() => {
      expect(item.getAttribute("data-status")).toBe("failed");
    });
    expect(opened).toHaveLength(1);
    expect(stubs.completeAttachment).not.toHaveBeenCalled();
    // Ва такрор дастрас аст — дасти дастпӯшакдор набояд аз нав акс гирад.
    expect(
      screen.getByRole("button", { name: t("field.common.action.retry") })
    ).toBeInTheDocument();
  });
});
