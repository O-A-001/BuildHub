"use client";

// Боркунии файл бо presigned PUT.
//
// *** ЧАРО ИН ҶО `fetch`-И ХОМ ҲАСТ ВА ИН ИСТИСНОИ ҚОИДА НЕСТ ***
// Қоидаи «ҳеҷ `fetch`-и хом» ба API-и BuildHub тааллуқ дорад: он сарлавҳаи
// `Authorization`, `X-Company-ID`, refresh-и токен ва parse-и envelope-и хаторо
// талаб мекунад — ва ҳамаи он дар `ApiClient` аст.
//
// Боркунии presigned ба API-и мо УМУМАН намеравад: он ба STORAGE меравад
// (S3/MinIO ё local endpoint), бо URL ва сарлавҳаҳое, ки худи СЕРВЕР дар
// ҷавоби `POST …/attachments/` дод. Фиристодани `Authorization`-и BuildHub ба
// он суроға на танҳо бефоида, балки ЗАРАРНОК аст: S3 имзои дукаратаро рад
// мекунад ва токени мо ба хидмати бегона мерафт. Барои ҳамин ин ҷо `fetch`-и
// тоза бе ягон сарлавҳаи худӣ истифода мешавад.
//
// Ҷараёни пурра (ҳамон барои вазифа ва барои ҳисоботи рӯзона):
//   1. `POST …/attachments/`  -> сатри замима + `upload` (presigned);
//   2. `PUT upload.url`       -> худи байтҳо, БЕВОСИТА ба storage;
//   3. `POST …/complete/`     -> файл `ready` мешавад (идемпотент).
// Агар зина 2 афтад, зина 3 иҷро НАМЕШАВАД ва сатри замима дар ҳолати
// `pending` мемонад — маҳз барои ҳамин галерея `file_status`-ро нишон медиҳад.

import type { ConstructionPresignedUpload } from "@buildhub/types";

/** Хатои зинаи БОРКУНӢ (на API) — то саҳифа онро аз хатои домен фарқ кунад. */
export class PresignedUploadError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`presigned upload failed with status ${status}`);
    this.name = "PresignedUploadError";
    this.status = status;
  }
}

/**
 * Байтҳоро ба storage мефиристад.
 *
 * `headers` МАҲЗ ҳамонҳое мераванд, ки сервер дод (одатан `Content-Type` ва
 * барои S3 — қисми имзо). Илова кардани сарлавҳаи худӣ имзоро мешиканад.
 */
export async function putPresigned(
  upload: ConstructionPresignedUpload,
  file: Blob
): Promise<void> {
  const response = await fetch(upload.url, {
    method: upload.method || "PUT",
    headers: upload.headers ?? {},
    body: file,
  });
  if (!response.ok) throw new PresignedUploadError(response.status);
}

/**
 * Навъи файлро аз рӯи MIME муайян мекунад.
 *
 * Сервер `kind`-ро худаш ҳисоб НАМЕКУНАД: он аз клиент меояд
 * (`TaskAttachmentCreateSerializer.kind`). Бе ин ёвар ҳар сурати телефон
 * ҳамчун `other` сабт мешуд ва галереяи «суратҳо» холӣ менамуд.
 */
export function attachmentKindFor(contentType: string): "photo" | "document" | "other" {
  if (contentType.startsWith("image/")) return "photo";
  if (
    contentType === "application/pdf" ||
    contentType.startsWith("text/") ||
    contentType.includes("word") ||
    contentType.includes("excel") ||
    contentType.includes("spreadsheet")
  ) {
    return "document";
  }
  return "other";
}

/**
 * URL-и кӯтоҳумрро дар tab-и нав мекушояд.
 *
 * `noopener` ҳатмист: бе он саҳифаи кушодашуда ба `window.opener` дастрасӣ
 * мегирад. `null` ҳамчун натиҷа маънои «браузер равзанаро баст»-ро дорад —
 * саҳифа он гоҳ пайванди оддиро нишон медиҳад.
 */
export function openDownload(url: string): boolean {
  if (typeof window === "undefined") return false;
  const opened = window.open(url, "_blank", "noopener,noreferrer");
  return opened !== null;
}
