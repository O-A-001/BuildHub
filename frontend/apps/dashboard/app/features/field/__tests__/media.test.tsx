// Тестҳои МЕДИА — камера, HEIC, ҳадди андоза ва боркунии presigned.
//
// Даъвои марказӣ: акси iPhone дар формати HEIC ҲЕҶ ГОҲ ба сервер намеравад ва
// корбар ҳеҷ гоҳ хатои хоми backend («content type is not allowed») намебинад.
// Ду роҳи имконпазир ҳастанд ва ҳарду санҷида мешаванд:
//   * браузер HEIC-ро кушода метавонад -> акс ба JPEG табдил меёбад;
//   * кушода наметавонад -> корбар паёми ФАҲМО бо роҳи баромад мегирад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  FIELD_MEDIA_ALLOWED_TYPES,
  FIELD_MEDIA_MAX_BYTES,
  FieldPhotoPicker,
  isAllowedImageType,
  isHeicFile,
  prepareFieldPhoto,
  putFieldPresigned,
  type FieldPhotoUploader,
} from "../shared/media";

const t = (key: string): string => translate("tg", key);

/** Файли сохта бо андозаи додашуда (мазмун аҳамият надорад). */
function makeFile(name: string, type: string, size: number): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size, configurable: true });
  return file;
}

/**
 * `createImageBitmap` + `canvas`-и корӣ.
 *
 * jsdom ҳеҷ кадоме надорад, бинобар ин ҳолати «браузер HEIC-ро мекушояд» бе
 * дубл умуман санҷида намешуд.
 */
function stubWorkingCanvas(outputSize = 1024): void {
  vi.stubGlobal("createImageBitmap", async () => ({ width: 3000, height: 2000 }));
  const original = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation(((tag: string) => {
    if (tag !== "canvas") return original(tag);
    return {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: () => undefined }),
      toBlob: (callback: (blob: Blob | null) => void) => {
        const blob = new Blob(["jpeg"], { type: "image/jpeg" });
        Object.defineProperty(blob, "size", { value: outputSize, configurable: true });
        callback(blob);
      },
    } as unknown as HTMLElement;
  }) as typeof document.createElement);
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// =============================================================================
// 1. Шинохтани HEIC
// =============================================================================

describe("медиа · шинохтани HEIC", () => {
  it("ҳам аз рӯи `type` ва ҳам аз рӯи ном шинохта мешавад", () => {
    expect(isHeicFile({ name: "IMG_0042.HEIC", type: "image/heic" })).toBe(true);
    // Дар Android `type` аксаран САТРИ ХОЛӢ аст — он ҷо танҳо ном мемонад.
    expect(isHeicFile({ name: "IMG_0042.heif", type: "" })).toBe(true);
    expect(isHeicFile({ name: "photo.jpg", type: "image/jpeg" })).toBe(false);
  });

  it("`image/heic` дар рӯйхати иҷозатдодаи backend НЕСТ", () => {
    // Ин тест қарордоди `FILE_ALLOWED_CONTENT_TYPES`-и сервeрро сабт мекунад:
    // маҳз аз ин рӯ табдил дар мизоҷ ҳатмист.
    expect(FIELD_MEDIA_ALLOWED_TYPES).toEqual(["image/jpeg", "image/png", "image/webp"]);
    expect(isAllowedImageType("image/heic")).toBe(false);
  });
});

// =============================================================================
// 2. Коркарди HEIC — ҳар ду роҳ
// =============================================================================

describe("медиа · HEIC коркард мешавад", () => {
  it("браузер HEIC-ро кушода метавонад -> акс ба JPEG табдил меёбад", async () => {
    stubWorkingCanvas();
    const result = await prepareFieldPhoto(
      makeFile("IMG_0042.HEIC", "image/heic", 4_000_000),
      { online: true }
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.converted).toBe(true);
    expect(result.file.type).toBe("image/jpeg");
    expect(result.file.name).toBe("IMG_0042.jpg");
    // HEIC ҳеҷ гоҳ ба сервер намеравад.
    expect(isAllowedImageType(result.file.type)).toBe(true);
  });

  it("браузер HEIC-ро кушода наметавонад -> хатои ФАҲМО, на хатои хоми сервер", async () => {
    // jsdom `createImageBitmap` ва canvas надорад — маҳз ҳолати Chrome дар
    // Android бо файли аз мессенҷер омада.
    const result = await prepareFieldPhoto(
      makeFile("IMG_0042.HEIC", "image/heic", 400_000),
      { online: true }
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("heic_unsupported");

    // Матн роҳи ВОҚЕИИ баромадро мегӯяд, на «формат дастгирӣ намешавад».
    const message = t("field.common.media.heic");
    expect(message).toContain("HEIC");
    expect(message.length).toBeGreaterThan(40);
  });
});

// =============================================================================
// 3. Ҳадҳо ва офлайн
// =============================================================================

describe("медиа · ҳадҳо", () => {
  it("файли аз 25 MiB калон рад мешавад", async () => {
    const result = await prepareFieldPhoto(
      makeFile("huge.jpg", "image/jpeg", FIELD_MEDIA_MAX_BYTES + 1),
      { online: true }
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("too_large");
  });

  it("навъи ношинос рад мешавад", async () => {
    const result = await prepareFieldPhoto(makeFile("plan.pdf", "application/pdf", 1000), {
      online: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("unsupported_type");
  });

  it("акси калон фишурда мешавад", async () => {
    stubWorkingCanvas(300_000);
    const result = await prepareFieldPhoto(makeFile("site.jpg", "image/jpeg", 4_000_000), {
      online: true,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.compressed).toBe(true);
    expect(result.file.size).toBeLessThan(result.originalSize);
  });

  it("акси хурд бетағйир мемонад", async () => {
    const original = makeFile("small.jpg", "image/jpeg", 120_000);
    const result = await prepareFieldPhoto(original, { online: true });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.compressed).toBe(false);
    expect(result.file).toBe(original);
  });

  it("дар ОФЛАЙН акс қабул намешавад ва ҳеҷ ҷо нигоҳ дошта намешавад", async () => {
    // Қарори ошкори мавҷ: blob дар ҳеҷ анбор нигоҳ дошта намешавад (сабаб дар
    // сарлавҳаи `shared/outbox.ts`). Ба ҷои ваъдаи бардурӯғ — хатои ростқавлона.
    const result = await prepareFieldPhoto(makeFile("site.jpg", "image/jpeg", 100_000), {
      online: false,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("offline");
    expect(window.localStorage.length).toBe(0);
  });
});

// =============================================================================
// 4. Боркунии presigned
// =============================================================================

describe("медиа · боркунӣ", () => {
  it("танҳо сарлавҳаҳои ХУДИ сервер мераванд ва пешрафт хабар дода мешавад", async () => {
    const headers: Record<string, string> = {};
    const percents: number[] = [];
    let handlers: { load?: () => void } = {};

    const fake = {
      withCredentials: true,
      status: 200,
      upload: {} as { onprogress?: (event: ProgressEvent) => void },
      open: vi.fn(),
      setRequestHeader: vi.fn((name: string, value: string) => {
        headers[name] = value;
      }),
      send: vi.fn(),
      set onload(fn: () => void) {
        handlers.load = fn;
      },
      set onerror(_fn: () => void) {
        // сарфи назар
      },
      set onabort(_fn: () => void) {
        // сарфи назар
      },
    };

    const promise = putFieldPresigned({
      upload: {
        method: "PUT",
        url: "https://storage.local/bucket/object?sig=abc",
        headers: { "Content-Type": "image/jpeg" },
        expires_in: 600,
      },
      blob: new Blob(["x"]),
      onProgress: (value) => percents.push(value),
      createRequest: () => fake as unknown as XMLHttpRequest,
    });

    fake.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 } as ProgressEvent);
    handlers.load?.();
    await promise;

    // Имзои SigV4 ба маҷмӯи МУАЙЯНи сарлавҳаҳо баста аст — ҳар иловаи худӣ онро
    // мешиканад ва MinIO 403 медиҳад.
    expect(headers).toEqual({ "Content-Type": "image/jpeg" });
    expect(headers.Authorization).toBeUndefined();
    expect(headers["X-Company-ID"]).toBeUndefined();
    // Cookie-и сессия ба анбори бегона намеравад.
    expect(fake.withCredentials).toBe(false);
    expect(percents).toEqual([50, 100]);
  });
});

// =============================================================================
// 5. Компонент
// =============================================================================

describe("медиа · компонент", () => {
  const uploader: FieldPhotoUploader = {
    begin: async () => ({
      attachmentId: "att-1",
      upload: { method: "PUT", url: "https://storage.local/x", headers: {}, expires_in: 600 },
    }),
    complete: async () => undefined,
  };

  it("камераи ПАСИ телефонро мекушояд", () => {
    const { container } = renderWithLocale(
      <FieldPhotoPicker uploader={uploader} online={true} />
    );
    const input = container.querySelector("input[type=file]");
    expect(input).not.toBeNull();
    // Бе `capture` браузер интихоби «галерея ё камера»-ро мекушояд; дар объект
    // ин як зарбаи иловагист.
    expect(input?.getAttribute("capture")).toBe("environment");
    expect(input?.getAttribute("accept")).toBe("image/*");
  });

  it("дар офлайн интихоби акс хатои фаҳмо медиҳад", async () => {
    const user = userEvent.setup();
    const { container } = renderWithLocale(
      <FieldPhotoPicker uploader={uploader} online={false} />
    );
    const input = container.querySelector("input[type=file]") as HTMLInputElement;

    await user.upload(input, makeFile("site.jpg", "image/jpeg", 100_000));

    expect(await screen.findByTestId("field-photo-rejection")).toHaveTextContent(
      t("field.common.media.offline")
    );
    // Ва ҳеҷ сатр дар рӯйхат пайдо намешавад — «дар навбат»-и дурӯғ нест.
    expect(screen.queryAllByTestId("field-photo-item")).toHaveLength(0);
  });

  it("URL-и хоми анбор дар DOM намемонад", async () => {
    const user = userEvent.setup();
    const { container } = renderWithLocale(
      <FieldPhotoPicker uploader={uploader} online={true} />
    );
    const input = container.querySelector("input[type=file]") as HTMLInputElement;

    await user.upload(input, makeFile("site.jpg", "image/jpeg", 100_000));
    await screen.findByTestId("field-photo-item");

    expect(container.innerHTML).not.toContain("storage.local");
    expect(container.innerHTML).not.toContain("object_key");
  });
});
