"use client";

// Акс аз КАМЕРА ва боркунии он — қабати медиаи BuildHub Field.
//
// =============================================================================
// *** 1. КАМЕРА ***
// =============================================================================
//
// `<input type="file" accept="image/*" capture="environment">` камераи ПАСИ
// телефонро мекушояд. `capture` дар iOS/Android интихоби «галерея ё камера»-ро
// мебандад ва рост ба камера меравад — маҳз он чи дар объект лозим аст.
//
// Ин ҷо як шарти БЕРУНӢ ҳаст, ки бе он ҳамаи ин код хомӯшона намекор буд:
// сарлавҳаи `Permissions-Policy`-и nginx. То ислоҳи ҳамин мавҷ он камераро дар
// тамоми origin мебаст (`camera=()`) ва браузер `capture`-ро НАДИДА мегирифт —
// input-и оддии файл кушода мешуд. Ҳоло он `camera=(self)` аст.
//
// =============================================================================
// *** 2. HEIC — ҳолати ВОҚЕИИ iPhone ***
// =============================================================================
//
// iPhone бо танзими пешфарз («High Efficiency») аксро дар `image/heic`
// мегирад. Дар `FILE_ALLOWED_CONTENT_TYPES`-и backend ин навъ НЕСТ ва ҳеҷ гоҳ
// набуд — сервер сатри замимаро бо 400 рад мекунад.
//
// Бе коркарди ошкор ин ҳолат чунин менамуд: корбари iPhone аксро мегирад,
// пешрафтро мебинад, ва дар охир хатои техникии «content type is not allowed»
// мегирад — ва ҳеҷ намедонад, ки чӣ кор кунад.
//
// ҲАЛ (ду зина, бо ҳамин тартиб):
//   * ЗИНАИ 1 — табдил дар МИЗОҶ. Safari HEIC-ро худаш кушода метавонад (ин
//     формати платформаи ӯст), бинобар ин `createImageBitmap` + `canvas` онро
//     ба JPEG табдил медиҳанд. Барои корбари iPhone ин ҳолати МАЪМУЛ аст ва ӯ
//     умуман ҳеҷ чиз намебинад ҷуз як лаҳзаи интизор.
//   * ЗИНАИ 2 — хатои ФАҲМО. Агар браузер HEIC-ро кушода натавонад (Chrome дар
//     Android чунин файлро аз мессенҷер гирифта метавонад), корбар паёмеро
//     мебинад, ки роҳи ВОҚЕИИ баромадро мегӯяд: формати камераро ба
//     «Мувофиқтарин» иваз кунед.
//
// Ҳеҷ гоҳ HEIC ба сервер фиристода намешавад ва ҳеҷ гоҳ хатои хоми backend ба
// корбар нишон дода намешавад.
//
// =============================================================================
// *** 3. ОФЛАЙН: АКС ДАР НАВБАТ НАМЕИСТАД ***
// =============================================================================
//
// Ин қарори ошкор аст ва сабаби пурраи он дар сарлавҳаи `outbox.ts` навишта
// шудааст (квотаи ~5 MB-и `localStorage` ва мӯҳлати кӯтоҳи URL-и presigned).
// Кӯтоҳ: метаданнаи амал дар навбат мемонад, худи БАЙТҲО не. Дар офлайн
// интихоби акс хатои фаҳмо медиҳад — на «сабт шуд»-и дурӯғ.
//
// =============================================================================
// *** 4. КАЛИДИ ХОМИ АНБОР ***
// =============================================================================
//
// На `object_key`, на `bucket` ва на `upload.url` ҳеҷ ҷо render намешаванд.
// URL-и presigned танҳо ба XHR дода мешавад ва дар ҳеҷ атрибути DOM намемонад.

import { useCallback, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type {
  ConstructionPresignedUpload,
  ConstructionTaskAttachmentKind,
} from "@buildhub/types";

import { IconPhoto } from "@buildhub/ui";

import { useLocale } from "../../../locale";
import { FieldBadge } from "./primitives";
import { fieldColors, useFieldSharedStyles, type FieldTone } from "./styles";

// =============================================================================
// 1. Ҳадҳо — оинаи backend
// =============================================================================

/**
 * 25 MiB — айнан `FILE_MAX_UPLOAD_BYTES`-и `config/settings/base.py`.
 *
 * Такрори ҳад дар мизоҷ ҳақиқати дуюм НАМЕСОЗАД: сервер ҳамоно месанҷад ва
 * қарори ниҳоӣ аз они ӯст. Ин ҷо он танҳо барои он ҳаст, ки корбар 25 MB-ро
 * тавассути интернети сайт БОР НАКУНАД, то дар охир 400 гирад.
 */
export const FIELD_MEDIA_MAX_BYTES = 26_214_400;

/**
 * Навъҳои РАСМ, ки backend қабул мекунад.
 *
 * Зермаҷмӯи `FILE_ALLOWED_CONTENT_TYPES` аст: он ҷо PDF ва Excel низ ҳастанд,
 * вале ин ҷо камера аст ва танҳо расм маъно дорад. `image/heic`/`image/heif`
 * дар рӯйхат НЕСТАНД — маҳз аз ин рӯ табдил лозим аст.
 */
export const FIELD_MEDIA_ALLOWED_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

/** Тарафи дарози акс пас аз фишурдан. */
export const FIELD_MEDIA_MAX_DIMENSION = 2048;

/** Сифати JPEG ҳангоми табдил/фишурдан. */
export const FIELD_MEDIA_JPEG_QUALITY = 0.82;

/**
 * Аз кадом андоза сар карда акс фишурда мешавад — 1.5 MiB.
 *
 * Дар шабакаи сайт ҳар мегабайт даҳҳо сония аст. Аксии 4 MB-и телефон пас аз
 * фишурдан ба ~400 KB меафтад ва барои далели кор аз ҳад кофист.
 */
export const FIELD_MEDIA_COMPRESS_ABOVE_BYTES = 1_572_864;

// =============================================================================
// 2. Таҳлили файл
// =============================================================================

/** Сабаби рад — коди устувор, то матн дар ЯК ҷо бошад. */
export type FieldMediaRejection =
  | "offline"
  | "too_large"
  | "unsupported_type"
  | "heic_unsupported"
  | "read_failed";

export interface FieldPreparedPhoto {
  ok: true;
  file: File;
  /** Аз HEIC табдил шуд. */
  converted: boolean;
  /** Андоза кам карда шуд. */
  compressed: boolean;
  originalSize: number;
}

export interface FieldRejectedPhoto {
  ok: false;
  reason: FieldMediaRejection;
}

export type FieldPhotoResult = FieldPreparedPhoto | FieldRejectedPhoto;

/**
 * Оё ин файл HEIC/HEIF аст?
 *
 * Ду роҳи санҷиш ҳатмист. Дар қисми дастгоҳҳо браузер `type`-ро дуруст медиҳад
 * (`image/heic`), вале дар Android ва дар файли аз мессенҷер омада он аксаран
 * САТРИ ХОЛӢ аст — он ҷо танҳо васеъшавии ном мемонад.
 */
export function isHeicFile(file: { name?: string; type?: string }): boolean {
  const type = (file.type ?? "").toLowerCase();
  if (type === "image/heic" || type === "image/heif") return true;
  if (type !== "") return false;
  return /\.(heic|heif)$/i.test(file.name ?? "");
}

/** Оё навъро backend қабул мекунад? */
export function isAllowedImageType(type: string): boolean {
  return FIELD_MEDIA_ALLOWED_TYPES.includes(type.toLowerCase());
}

interface CanvasLike {
  width: number;
  height: number;
  getContext(id: "2d"): { drawImage(image: CanvasImageSource, x: number, y: number, w: number, h: number): void } | null;
  toBlob(callback: (blob: Blob | null) => void, type?: string, quality?: number): void;
}

/**
 * Расмро мекушояд.
 *
 * `createImageBitmap` роҳи ЯКУМ аст, зеро он декодерро аз ҷараёни асосӣ берун
 * мебарад — дар телефони арзон декоди аксии 12 MP интерфейсро ним сония band
 * мекунад. `HTMLImageElement` роҳи захиравист.
 */
async function decodeImage(blob: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    return (await createImageBitmap(blob)) as CanvasImageSource & { width: number; height: number };
  }
  if (typeof document === "undefined" || typeof URL === "undefined") {
    throw new Error("no image decoder in this environment");
  }
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("image decode failed"));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Расмро ба JPEG-и то `maxDimension` табдил медиҳад. */
async function rasterizeToJpeg(
  blob: Blob,
  maxDimension: number,
  quality: number
): Promise<Blob> {
  const source = await decodeImage(blob);
  const width = source.width;
  const height = source.height;
  if (width === 0 || height === 0) throw new Error("image has no size");

  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  if (typeof document === "undefined") throw new Error("no canvas in this environment");
  const canvas = document.createElement("canvas") as unknown as CanvasLike;
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("no 2d context");
  context.drawImage(source, 0, 0, targetWidth, targetHeight);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result === null ? reject(new Error("canvas produced no blob")) : resolve(result)),
      "image/jpeg",
      quality
    );
  });
}

function withJpegName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, "");
  return `${base === "" ? "photo" : base}.jpg`;
}

/**
 * Файлро барои боркунӣ ОМОДА мекунад.
 *
 * Тартиб маънодор аст:
 *   1. офлайн -> фавран рад (байтҳо ҳеҷ ҷо нигоҳ дошта намешаванд);
 *   2. HEIC -> кӯшиши табдил; нашуд -> хатои ФАҲМО;
 *   3. навъи ношинос -> рад;
 *   4. калон ё аз ҳад -> фишурдан;
 *   5. пас аз ҳама ҳамоно калон -> рад.
 *
 * `online` ошкоро дода мешавад, на аз `navigator` хонда: даъваткунанда аллакай
 * ҳақиқати ҳамон лаҳзаро дорад ва тест бе иваз кардани `navigator` кор мекунад.
 */
export async function prepareFieldPhoto(
  file: File,
  options: { online?: boolean } = {}
): Promise<FieldPhotoResult> {
  if (options.online === false) return { ok: false, reason: "offline" };

  const originalSize = file.size;
  const heic = isHeicFile(file);

  if (heic) {
    try {
      const jpeg = await rasterizeToJpeg(
        file,
        FIELD_MEDIA_MAX_DIMENSION,
        FIELD_MEDIA_JPEG_QUALITY
      );
      if (jpeg.size > FIELD_MEDIA_MAX_BYTES) return { ok: false, reason: "too_large" };
      return {
        ok: true,
        file: new File([jpeg], withJpegName(file.name), { type: "image/jpeg" }),
        converted: true,
        compressed: true,
        originalSize,
      };
    } catch {
      // Браузер HEIC-ро кушода натавонист. Ин ҳолати ВОҚЕИСТ ва матн бояд роҳи
      // баромадро гӯяд, на «формат дастгирӣ намешавад».
      return { ok: false, reason: "heic_unsupported" };
    }
  }

  if (!isAllowedImageType(file.type)) return { ok: false, reason: "unsupported_type" };

  const needsShrink =
    originalSize > FIELD_MEDIA_COMPRESS_ABOVE_BYTES || originalSize > FIELD_MEDIA_MAX_BYTES;
  if (needsShrink) {
    try {
      const jpeg = await rasterizeToJpeg(
        file,
        FIELD_MEDIA_MAX_DIMENSION,
        FIELD_MEDIA_JPEG_QUALITY
      );
      // Фишурдан метавонад андозаро ЗИЁД кунад (PNG-и хурди схематикӣ).
      // Он гоҳ аслӣ нигоҳ дошта мешавад — ҳадаф камтар кардани трафик аст.
      if (jpeg.size < originalSize) {
        if (jpeg.size > FIELD_MEDIA_MAX_BYTES) return { ok: false, reason: "too_large" };
        return {
          ok: true,
          file: new File([jpeg], withJpegName(file.name), { type: "image/jpeg" }),
          converted: false,
          compressed: true,
          originalSize,
        };
      }
    } catch {
      // Фишурдан ихтиёрист: файли аслӣ ҳамоно навъи иҷозатдодашуда дорад ва
      // агар ба ҳад дарояд, боркунӣ давом мекунад.
    }
  }

  if (originalSize > FIELD_MEDIA_MAX_BYTES) return { ok: false, reason: "too_large" };
  return { ok: true, file, converted: false, compressed: false, originalSize };
}

// =============================================================================
// 3. Боркунӣ ба анбор
// =============================================================================

export class FieldUploadError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`presigned upload failed with status ${status}`);
    this.name = "FieldUploadError";
    this.status = status;
  }
}

export interface FieldPresignedPutOptions {
  upload: ConstructionPresignedUpload;
  blob: Blob;
  onProgress?: (percent: number) => void;
  /** Фабрикаи XHR — иваз кардани он ТАНҲО дар тест лозим мешавад. */
  createRequest?: () => XMLHttpRequest;
  onRequest?: (request: XMLHttpRequest) => void;
}

/**
 * Қадами 2-и ҷараён: `PUT`-и мустақим ба URL-и имзошуда.
 *
 * *** ЧАРО XHR, НА `fetch` ***
 * `fetch` пешрафти БОРКУНӢ намедиҳад. Дар шабакаи сайт аксии 3 MB даҳҳо сония
 * меравад ва панели бе пешрафт «овезон шуд» менамояд — корбар барномаро
 * мебандад ва кор гум мешавад.
 *
 * *** ЧАРО ҲЕҶ САРЛАВҲАИ ХУДӢ ***
 * URL бо SigV4 имзо шудааст ва имзо ба маҷмӯи МУАЙЯНИ сарлавҳаҳо баста аст.
 * `Authorization`-и BuildHub, `X-Company-ID` ё cookie имзоро мешикананд ва
 * MinIO 403 медиҳад. Танҳо `upload.headers`-и ХУДИ сервер фиристода мешаванд.
 */
export function putFieldPresigned(options: FieldPresignedPutOptions): Promise<void> {
  const { upload, blob, onProgress, createRequest, onRequest } = options;

  return new Promise<void>((resolve, reject) => {
    const request = (createRequest ?? (() => new XMLHttpRequest()))();
    request.withCredentials = false;
    request.open(upload.method || "PUT", upload.url, true);
    for (const [name, value] of Object.entries(upload.headers ?? {})) {
      request.setRequestHeader(name, value);
    }
    if (request.upload) {
      request.upload.onprogress = (event: ProgressEvent) => {
        if (!event.lengthComputable || event.total === 0) return;
        onProgress?.(Math.round((event.loaded / event.total) * 100));
      };
    }
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress?.(100);
        resolve();
        return;
      }
      reject(new FieldUploadError(request.status));
    };
    request.onerror = () => reject(new FieldUploadError(0));
    request.onabort = () => reject(new FieldUploadError(0));
    onRequest?.(request);
    request.send(blob);
  });
}

// =============================================================================
// 4. Компоненти интихоб ва боркунӣ
// =============================================================================

/** Як акс дар рӯйхати компонент. */
export interface FieldPhotoItem {
  /** Калиди МАҲАЛЛӢ — на `id`-и сервер ва на `object_key`. */
  key: string;
  name: string;
  size: number;
  /** `blob:` URL-и пешнамоиш; пас аз ҳазф озод мешавад. */
  previewUrl: string | null;
  file: File;
  status: "ready" | "uploading" | "done" | "failed";
  percent: number;
  /** Коди хато (`field.common.media.*`) ё `null`. */
  error: string | null;
  converted: boolean;
  compressed: boolean;
}

/** Ҷараёни сеқадамаи боркунӣ — даъваткунанда онро медиҳад. */
export interface FieldPhotoUploader {
  /** Қадами 1: сатри замима + URL-и имзошуда. */
  begin(input: {
    filename: string;
    contentType: string;
    size: number;
    kind: ConstructionTaskAttachmentKind;
  }): Promise<{ attachmentId: string; upload: ConstructionPresignedUpload }>;
  /** Қадами 3: файл `ready` мешавад (идемпотент дар backend). */
  complete(attachmentId: string): Promise<void>;
}

export interface FieldPhotoPickerProps {
  uploader: FieldPhotoUploader;
  /** Ҳолати ЛАҲЗАВИИ шабака — даъваткунанда `useOnline()`-ро медиҳад. */
  online: boolean;
  disabled?: boolean;
  /** Пас аз боркунии муваффақ — экран рӯйхати замимаҳоро аз нав мекашад. */
  onUploaded?: (attachmentId: string) => void;
  createRequest?: () => XMLHttpRequest;
  style?: CSSProperties;
}

const REJECTION_KEYS: Readonly<Record<FieldMediaRejection, string>> = {
  offline: "field.common.media.offline",
  too_large: "field.common.media.tooLarge",
  unsupported_type: "field.common.media.unsupported",
  heic_unsupported: "field.common.media.heic",
  read_failed: "field.common.media.readFailed",
};

/**
 * Интихоби акс аз камера, пешнамоиш, ҳазф, такрор ва пешрафт.
 *
 * Компонент ҳолати ХУДРО дорад ва ҳеҷ чиз ба навбати офлайн намегузорад — ниг.
 * банди 3-и сарлавҳа.
 */
/** Оҳанги плейти ҳолати акс — танҳо ранг; матн аз `photoStatusLabel` меояд. */
const PHOTO_STATUS_TONES: Readonly<Record<FieldPhotoItem["status"], FieldTone>> = {
  ready: "neutral",
  uploading: "info",
  done: "success",
  failed: "danger",
};

export function FieldPhotoPicker({
  uploader,
  online,
  disabled = false,
  onUploaded,
  createRequest,
  style,
}: FieldPhotoPickerProps) {
  const { t } = useLocale();
  useFieldSharedStyles();

  /** Матни ҳолат — ҳеҷ гоҳ аз ҳақиқат пеш намеравад («бор шуд» танҳо пас аз `complete`). */
  const photoStatusLabel = (item: FieldPhotoItem): string => {
    switch (item.status) {
      case "uploading":
        return `${t("field.common.media.uploading")} ${item.percent}%`;
      case "done":
        return t("field.common.media.done");
      case "failed":
        return item.error === null ? t("field.common.media.uploadFailed") : t(item.error);
      default:
        return t("field.common.media.queued");
    }
  };
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<readonly FieldPhotoItem[]>([]);
  const [rejection, setRejection] = useState<FieldMediaRejection | null>(null);

  const patch = useCallback((key: string, change: Partial<FieldPhotoItem>) => {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...change } : item))
    );
  }, []);

  const send = useCallback(
    async (item: FieldPhotoItem) => {
      patch(item.key, { status: "uploading", percent: 0, error: null });
      try {
        const started = await uploader.begin({
          filename: item.file.name,
          contentType: item.file.type,
          size: item.file.size,
          kind: "photo",
        });
        await putFieldPresigned({
          upload: started.upload,
          blob: item.file,
          onProgress: (percent) => patch(item.key, { percent }),
          createRequest,
        });
        // Қадами 3 ТАНҲО пас аз муваффақияти қадами 2. Агар байтҳо нарасида
        // бошанд, сатр дар ҳолати `pending` мемонад ва сервер онро худаш тоза
        // мекунад (`cleanup_pending_uploads`).
        await uploader.complete(started.attachmentId);
        patch(item.key, { status: "done", percent: 100 });
        onUploaded?.(started.attachmentId);
      } catch {
        patch(item.key, { status: "failed", error: "field.common.media.uploadFailed" });
      }
    },
    [uploader, patch, createRequest, onUploaded]
  );

  const onPick = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const picked = Array.from(event.target.files ?? []);
      // Input тоза мешавад, то интихоби ҲАМОН файл дубора рӯйдод диҳад.
      event.target.value = "";
      setRejection(null);

      for (const file of picked) {
        const prepared = await prepareFieldPhoto(file, { online });
        if (!prepared.ok) {
          setRejection(prepared.reason);
          continue;
        }
        const item: FieldPhotoItem = {
          key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: prepared.file.name,
          size: prepared.file.size,
          previewUrl:
            typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
              ? URL.createObjectURL(prepared.file)
              : null,
          file: prepared.file,
          status: "ready",
          percent: 0,
          error: null,
          converted: prepared.converted,
          compressed: prepared.compressed,
        };
        setItems((current) => [...current, item]);
        void send(item);
      }
    },
    [online, send]
  );

  const remove = useCallback((key: string) => {
    setItems((current) => {
      const item = current.find((entry) => entry.key === key);
      if (item?.previewUrl && typeof URL !== "undefined") URL.revokeObjectURL(item.previewUrl);
      return current.filter((entry) => entry.key !== key);
    });
  }, []);

  return (
    <section style={{ display: "grid", gap: 12, ...style }} data-testid="field-photo-picker">
      <label htmlFor={inputId} className="bhfl-btn bhfl-touch">
        <IconPhoto size={18} />
        <span>{t("field.common.media.add")}</span>
      </label>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        // Танҳо расм: камераи телефон ҳамоно акс медиҳад, вале дар галерея
        // корбар набояд видеои 200 MB интихоб карда тавонад.
        accept="image/*"
        // Камераи ПАСИ телефон — ҳамон камерае, ки ба девор нигаронида мешавад.
        capture="environment"
        multiple
        disabled={disabled}
        onChange={onPick}
        // Худи input ноаён аст ва тугмаи намоён `<label>` мебошад (ҳадафи
        // ламси 48px аз `bhfl-btn`). `pointer-events: none` ин ҷо ҚАСДАН нест:
        // он на танҳо тестро мебандад, балки дар браузер низ ҳар роҳи алтернативии
        // фокус ва ламсро мекушт. Андозаи 1×1 ва `opacity: 0` кофист.
        style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
      />

      {rejection === null ? null : (
        <p
          role="alert"
          data-testid="field-photo-rejection"
          style={{ margin: 0, fontSize: 14, fontWeight: 600, color: fieldColors.danger }}
        >
          {t(REJECTION_KEYS[rejection])}
        </p>
      )}

      {items.length === 0 ? null : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
          {items.map((item) => (
            <li
              key={item.key}
              data-testid="field-photo-item"
              data-status={item.status}
              style={{
                display: "grid",
                gridTemplateColumns: "auto 1fr",
                gap: 12,
                alignItems: "center",
                border: `1px solid ${fieldColors.border}`,
                borderRadius: 8,
                background: fieldColors.surface,
                padding: 8,
              }}
            >
              {item.previewUrl === null ? (
                <span
                  aria-hidden="true"
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 6,
                    display: "grid",
                    placeItems: "center",
                    background: fieldColors.surfaceSunken,
                    color: fieldColors.textMuted,
                  }}
                >
                  <IconPhoto size={24} />
                </span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.previewUrl}
                  alt=""
                  width={64}
                  height={64}
                  style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 6 }}
                />
              )}
              <div style={{ minWidth: 0, display: "grid", gap: 6 }}>
                <span className="bhfl-clamp-2" style={{ fontSize: 14, fontWeight: 600 }}>
                  {item.name}
                </span>
                <span style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                  <FieldBadge tone={PHOTO_STATUS_TONES[item.status]} label={photoStatusLabel(item)} withDot={false} />
                  {item.converted ? (
                    <FieldBadge tone="neutral" label={t("field.common.media.converted")} withDot={false} />
                  ) : null}
                </span>
              </div>

              <div
                style={{
                  gridColumn: "1 / -1",
                  display: "flex",
                  gap: 8,
                  justifyContent: "flex-end",
                  flexWrap: "wrap",
                }}
              >
                {item.status === "failed" ? (
                  <button
                    type="button"
                    className="bhfl-btn bhfl-btn-inline"
                    onClick={() => void send(item)}
                  >
                    {t("field.common.action.retry")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="bhfl-btn bhfl-btn-inline"
                  onClick={() => remove(item.key)}
                >
                  {t("field.common.media.remove")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
