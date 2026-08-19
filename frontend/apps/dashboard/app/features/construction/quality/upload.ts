"use client";

// Боркунии далел бо presigned PUT.
//
// *** ЧАРО ИН ҶО `fetch`-И ХОМ ҲАСТ ВА ИН ИСТИСНОИ ҚОИДА НЕСТ ***
// Қоидаи «ҳеҷ `fetch`-и хом» ба API-и BuildHub тааллуқ дорад: он сарлавҳаи
// `Authorization`, `X-Company-ID`, refresh-и токен ва parse-и envelope-и хаторо
// талаб мекунад — ва ҳамаи он дар `ApiClient` аст.
//
// Боркунии presigned ба API-и мо УМУМАН намеравад: он ба STORAGE меравад
// (S3/MinIO), бо URL ва сарлавҳаҳое, ки худи СЕРВЕР дар ҷавоби presign дод.
// Фиристодани `Authorization`-и мо ба он суроға на танҳо бефоида, балки
// ЗАРАРНОК аст: S3 имзои дукаратаро рад мекунад ва токени мо ба хидмати бегона
// мерафт.
//
// *** ЧАРО НУСХАИ ХУДӢ, НА ВОРИДОТ АЗ `../work/upload` ***
// `features/construction/work` домени ҲАМСОЯ аст, на қабати муштарак. Қабати
// муштарак ҚАСДАН `shared/` аст ва вобастагии домен-ба-домен маҳз ҳамон
// чизест, ки `shared/index.ts` дар шарҳи худ рад мекунад: ҳар тағйири соҳиби
// ҳамсоя саҳифаҳои бегонаро мешиканад. Функсия 20 сатр аст ва қарордоди он
// (`presign_upload`-и `apps.files.storage`) устувор.
//
// Ҷараёни пурра (ҳамон барои нуқс, санҷиш ва пешрафт):
//   1. `POST …` -> сатри далел + `upload` (presigned);
//   2. `PUT upload.url` -> худи байтҳо, БЕВОСИТА ба storage;
//   3. `POST …/complete/` -> файл `ready` мешавад.
// Агар зина 2 афтад, зина 3 иҷро НАМЕШАВАД ва сатри далел дар ҳолати `pending`
// мемонад — маҳз барои ҳамин галерея `file_status`-ро нишон медиҳад.

/** Хатои зинаи БОРКУНӢ (на API) — то саҳифа онро аз хатои домен фарқ кунад. */
export class QualityUploadError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`presigned upload failed with status ${status}`);
    this.name = "QualityUploadError";
    this.status = status;
  }
}

/**
 * Ҷавоби presign пайванд надорад — зинаи 2 умуман иҷро шуда наметавонад.
 *
 * *** ЧАРО СИНФИ ҶУДО ***
 * Ин на хатои шабака аст ва на хатои домен: сервер ҷавоби нофаҳмо дод. Бе
 * синфи ҷудо саҳифа онро аз `QualityUploadError` (ки статуси HTTP дорад)
 * фарқ карда наметавонист.
 */
export class QualityUploadTicketError extends Error {
  constructor() {
    super("presigned upload is missing a url");
    this.name = "QualityUploadTicketError";
  }
}

/** Маълумоти presign — ҳамон қарордоди `apps.files.storage.presign_upload`. */
export interface PresignedTicket {
  url: string;
  method: string;
  headers: Record<string, string>;
}

/**
 * `upload`-и ХОМро ба шакли фаҳмо табдил медиҳад.
 *
 * *** ЧАРО ТАБДИЛИ ҲИМОЯВӢ ***
 * Дар домени нуқс ва пешрафт `upload` `DictField`-и бе схема аст
 * (`DefectEvidenceUploadResponseSerializer`, `ProgressEvidenceUploadResponseSerializer`),
 * ва танҳо дар домени санҷиш он `PresignedUploadSerializer`-и қатъӣ дорад.
 * Хондани `ticket.url`-и «боварибахш» дар ду домен аз се `undefined` медод ва
 * `fetch(undefined)` хатои норавшани браузер.
 */
export function readTicket(raw: unknown): PresignedTicket | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const url = record.url;
  if (typeof url !== "string" || url === "") return null;
  const method = typeof record.method === "string" && record.method !== "" ? record.method : "PUT";
  const headers: Record<string, string> = {};
  if (typeof record.headers === "object" && record.headers !== null) {
    for (const [key, value] of Object.entries(record.headers as Record<string, unknown>)) {
      if (typeof value === "string") headers[key] = value;
    }
  }
  return { url, method, headers };
}

/**
 * Ҳамон `readTicket`, вале набудани пайванд хатои ОШКОР медиҳад.
 *
 * *** ЧАРО ИН ЛОЗИМ ШУД ***
 * Ҳарду саҳифаи dashboard (нуқс ва санҷиш) `readTicket`-ро танҳо барои
 * `PUT` истифода мебурданд (`if (ticket !== null) await putPresigned(…)`),
 * вале `complete/`-ро БЕШАРТ иҷро мекарданд. Дар натиҷа ҳангоми ҷавоби
 * нофаҳмо сатри далел ҳамчун ПУРРА эълон мешуд, дар ҳоле ки ягон байт
 * нарафта буд — гум шудани ХОМӮШИ маълумот. Field PWA ҳамон ҷоро дуруст
 * мебандад (`features/field/views/defects-view.tsx`), ва шарҳи ҳамин файл
 * низ мегӯяд: «Агар зина 2 афтад, зина 3 иҷро НАМЕШАВАД».
 *
 * Ҳоло далел дар ҳолати `pending` мемонад — маҳз он чизе, ки галерея
 * тавассути `file_status` нишон медиҳад.
 */
export function requireTicket(raw: unknown): PresignedTicket {
  const ticket = readTicket(raw);
  if (ticket === null) throw new QualityUploadTicketError();
  return ticket;
}

/**
 * Байтҳоро ба storage мефиристад.
 *
 * `headers` МАҲЗ ҳамонҳое мераванд, ки сервер дод. Илова кардани сарлавҳаи
 * худӣ имзоро мешиканад.
 */
export async function putPresigned(ticket: PresignedTicket, file: Blob): Promise<void> {
  const response = await fetch(ticket.url, {
    method: ticket.method,
    headers: ticket.headers,
    body: file,
  });
  if (!response.ok) throw new QualityUploadError(response.status);
}

/**
 * Навъи далели пешрафт аз рӯи MIME.
 *
 * Сервер `kind`-ро ҳисоб НАМЕКУНАД — он аз клиент меояд
 * (`ProgressEvidenceUploadSerializer.kind`). Бе ин ёвар ҳар сурати телефон
 * ҳамчун `other` сабт мешуд ва галереяи «суратҳо» холӣ менамуд.
 */
export function progressEvidenceKindFor(
  contentType: string
): "photo" | "document" | "measurement_sheet" | "other" {
  if (contentType.startsWith("image/")) return "photo";
  if (
    contentType === "application/pdf" ||
    contentType.startsWith("text/") ||
    contentType.includes("word") ||
    contentType.includes("spreadsheet") ||
    contentType.includes("excel")
  ) {
    return "document";
  }
  return "other";
}

/**
 * Навъи файлро аз худи файл мегирад.
 *
 * Баъзе браузерҳо барои HEIC-и iPhone `type`-и ХОЛӢ медиҳанд, ва
 * `content_type: ""` дар serializer 400 мегирад (`CharField` бе `allow_blank`).
 * Фолбэк ба `application/octet-stream` — ҳамон чизе, ки худи HTTP пешниҳод
 * мекунад.
 */
export function contentTypeOf(file: File): string {
  return file.type === "" ? "application/octet-stream" : file.type;
}
