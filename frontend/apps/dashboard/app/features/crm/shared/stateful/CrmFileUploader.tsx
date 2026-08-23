"use client";

// Боркунии файл ба MinIO бо URL-и presigned — ҷараёни ПУРРАИ сеқадама.
//
//   1. `POST /crm/attachments/request-upload/`
//        -> `{attachment, upload: {method, url, headers, expires_in}}`
//   2. `PUT` МУСТАҚИМ ба `upload.url` (файл ба сервери мо намеояд)
//   3. `POST /crm/attachments/{id}/complete/` бо `expected_version`
//
// *** ЧАРО ҲЕҶ САРЛАВҲАИ ИЛОВАГӢ ДАР ҚАДАМИ 2 ***
// URL-и presigned бо SigV4 имзо шудааст ва имзо ба маҷмӯи муайяни сарлавҳаҳо
// баста аст (`generate_presigned_url` дар `apps/files/storage.py` бо
// `ContentType` имзо мекунад). Ҳар сарлавҳаи ИЛОВАГӢ — `Authorization`,
// `X-Company-ID`, cookie-и сессия — имзоро мешиканад ва MinIO 403 медиҳад. Ин
// камбудии воқеан рухдода аст, барои ҳамин қадами 2 аз `ApiClient` НАМЕГУЗАРАД
// ва фақат сарлавҳаҳои ХУДИ ҷавоби сервер (`upload.headers`) фиристода
// мешаванд. `withCredentials` низ хомӯш аст — cookie ба MinIO нарасад.
//
// *** ЧАРО XMLHttpRequest, НА fetch ***
// `fetch` пешрафти БОРКУНӢ (upload progress) намедиҳад — `ReadableStream`-и
// дуҷониба дар браузерҳо ҳанӯз дастрас нест. Барои файли 25 МБ панели бе
// пешрафт ба корбар «овезон шуд»-ро нишон медиҳад. `XMLHttpRequest.upload`
// рӯйдоди `progress` дорад ва `abort()` низ воқеан пайвастро мебандад.
//
// *** КАЛИДИ ХОМИ ОБЪЕКТ ***
// На `object_key`, на `bucket` ва на худи `upload.url` ҳеҷ гоҳ ба корбар
// нишон дода намешаванд (serializer-и backend ҳам онҳоро намедиҳад). Дар ин
// файл ҳеҷ ҷо `upload.url` render намешавад — танҳо ба XHR дода мешавад.
//
// *** РЕЕСТРИ TRANSPORT ***
// Метод-ҳои `apiClient.crm.attachments` ҳоло холианд (онҳоро agent-и
// attachments пур мекунад), ва `ApiClient` метод-и УМУМИИ `post` надорад.
// Ҳамон ҳалли санҷидашудаи `useAllowedActions` истифода мешавад: transport як
// бор ба реестр баста мешавад (`registerCrmUploadTransport`) ё мустақиман
// ҳамчун prop дода мешавад. То он вақт компонент ХОМӮШОНА кор намекунад —
// он паёми ошкорои хато нишон медиҳад.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { ApiClient } from "@buildhub/api-client";
import { useAuth } from "@buildhub/auth";
import type { UUID } from "@buildhub/types";
import { IconSuccess, IconUpload } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { crmColors, useCrmSharedStyles } from "../components/styles";
import { intlLocale } from "../format";
import { isAbortError, useCrmError } from "../errors";

// --- қарордоди backend (`serializers_attachments.py`) -------------------------
//
// Ин типҳо МУВАҚҚАТАН ин ҷоянд: `packages/types/src/crm/attachments.ts` ҳанӯз
// холист ва ба он agent-и attachments даст мерасонад. Вақте он файл пур шуд,
// эълонҳои поён бо `import type` иваз мешаванд — майдонҳо айнан ҳамонанд.

/** Қисмати presigned PUT-и ҷавоби `request-upload` (`PresignedUpload`). */
export interface CrmPresignedUpload {
  method: string;
  url: string;
  headers: Record<string, string>;
  /** Мӯҳлати эътибори имзо (сония). */
  expires_in: number;
}

/** Майдонҳои замима, ки ин компонент лозим дорад (`CRMAttachmentSerializer`). */
export interface CrmAttachmentSummary {
  id: UUID;
  attachment_type: string;
  is_confidential: boolean;
  original_filename: string;
  content_type: string;
  size: number;
  /** `pending` -> `ready` баъди қадами 3. */
  file_status: string;
  row_version: number;
}

/** Ҷавоби `request-upload` (`CRMAttachmentCreatedSerializer`). */
export interface CrmRequestUploadResponse {
  attachment: CrmAttachmentSummary;
  upload: CrmPresignedUpload;
}

/**
 * Пайванди замима — МАҲЗ ЯК майдон пур мешавад.
 *
 * «Маҳз як»-ро сервер месанҷад (`services_attachments.resolve_entity_link`),
 * бинобар ин ин ҷо он такрор намешавад: такрори қоида ду сарчашмаи ҳақиқат
 * месозад ва зуд ё дер онҳо аз ҳам фарқ мекунанд.
 */
export interface CrmUploadTarget {
  contact?: UUID;
  lead?: UUID;
  opportunity?: UUID;
  activity?: UUID;
  showing?: UUID;
  reservation_id?: UUID;
}

/** Бадани `request-upload` (`CRMAttachmentRequestUploadSerializer`). */
export type CrmRequestUploadBody = CrmUploadTarget & {
  attachment_type: string;
  filename: string;
  content_type: string;
  size: number;
  is_confidential?: boolean;
  title?: string;
  note?: string;
};

/** Бадани `complete` (`CRMAttachmentCompleteSerializer`). */
export interface CrmCompleteUploadBody {
  expected_version: number;
  checksum?: string;
}

/** Ду даъвати API, ки ҷараён лозим дорад. */
export interface CrmUploadTransport {
  requestUpload(client: ApiClient, body: CrmRequestUploadBody): Promise<CrmRequestUploadResponse>;
  complete(
    client: ApiClient,
    id: UUID,
    body: CrmCompleteUploadBody
  ): Promise<CrmAttachmentSummary>;
}

let transportRef: CrmUploadTransport | null = null;

/**
 * Transport-и ҷараёни боркуниро мебандад.
 *
 * Даъвати такрорӣ қимати пешинаро иваз мекунад — ҳамин тавр hot-reload
 * реестрро вайрон намекунад.
 */
export function registerCrmUploadTransport(transport: CrmUploadTransport): void {
  transportRef = transport;
}

/** Transport-и басташуда ё `null`. */
export function getCrmUploadTransport(): CrmUploadTransport | null {
  return transportRef;
}

/** Танҳо барои тест: реестрро тоза мекунад. */
export function resetCrmUploadTransport(): void {
  transportRef = null;
}

// --- хатоҳои қадами 2 --------------------------------------------------------

/** MinIO бо статуси хато ҷавоб дод (ё пайваст канда шуд — статус `0`). */
export class CrmUploadHttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Presigned PUT failed with status ${status}.`);
    this.name = "CrmUploadHttpError";
    this.status = status;
  }
}

/**
 * Боркуниро худи корбар бекор кард.
 *
 * Ном маҳз `AbortError` аст, то `isAbortError`-и муштарак онро шиносад ва
 * бекоркунӣ ҳеҷ гоҳ ҳамчун хатои сурх нишон дода нашавад.
 */
export class CrmUploadAbortedError extends Error {
  constructor() {
    super("Upload aborted by the user.");
    this.name = "AbortError";
  }
}

export interface PresignedPutOptions {
  upload: CrmPresignedUpload;
  file: File;
  /** Пешрафт ҳамчун ҳиссаи 0..1. */
  onProgress?: (fraction: number) => void;
  /** Дархости тайёрро ба волид медиҳад, то он `abort()` карда тавонад. */
  onRequest?: (request: XMLHttpRequest) => void;
  /** Фабрикаи XHR — иваз кардани он танҳо дар тест лозим мешавад. */
  createRequest?: () => XMLHttpRequest;
}

/**
 * Қадами 2: PUT-и мустақим ба URL-и presigned.
 *
 * Функсия аз React вобаста НЕСТ ва ҷудо содир мешавад, то ҷараёни шабака бе
 * render санҷида шавад.
 */
export function putPresigned(options: PresignedPutOptions): Promise<void> {
  const { upload, file, onProgress, onRequest, createRequest } = options;

  return new Promise<void>((resolve, reject) => {
    const request = (createRequest ?? (() => new XMLHttpRequest()))();
    // Cookie-и сессия ба MinIO НАРАСАД: он ҳам зиёдатист ва ҳам метавонад
    // имзоро вайрон кунад.
    request.withCredentials = false;
    request.open(upload.method, upload.url, true);

    // ТАНҲО сарлавҳаҳои ҷавоби сервер — ниг. эзоҳи болоӣ.
    for (const [name, value] of Object.entries(upload.headers)) {
      request.setRequestHeader(name, value);
    }

    request.upload.onprogress = (event: ProgressEvent) => {
      if (!event.lengthComputable || event.total === 0) return;
      onProgress?.(event.loaded / event.total);
    };
    request.onload = () => {
      // S3/MinIO ба PUT-и муваффақ 200 медиҳад; 2xx-и дигарро низ қабул
      // мекунем, вале 3xx аллакай хатост (redirect маънои имзои дигар дорад).
      if (request.status >= 200 && request.status < 300) {
        onProgress?.(1);
        resolve();
        return;
      }
      reject(new CrmUploadHttpError(request.status));
    };
    // `status === 0` — пайваст канда шуд ё CORS иҷозат надод.
    request.onerror = () => reject(new CrmUploadHttpError(request.status));
    request.ontimeout = () => reject(new CrmUploadHttpError(request.status));
    request.onabort = () => reject(new CrmUploadAbortedError());

    onRequest?.(request);
    request.send(file);
  });
}

// --- компонент ---------------------------------------------------------------

/** Марҳилаи ҷараён — ҳар яке матни худро дорад. */
export type CrmUploadPhase =
  | "idle"
  | "requesting"
  | "uploading"
  | "completing"
  | "done"
  | "error";

export interface CrmFileUploaderProps {
  /** Пайванди замима — маҳз ЯК майдон. */
  target: CrmUploadTarget;
  /** Коди навъи замима (`CRMAttachmentType`) — аз луғати домен меояд. */
  attachmentType: string;
  /** Замимаи тайёр (`file_status: "ready"`). */
  onUploaded: (attachment: CrmAttachmentSummary) => void;
  /** Transport-и ошкоро — аз реестр авлотар аст. */
  transport?: CrmUploadTransport;
  /**
   * Навъҳои MIME-и иҷозатдодашуда барои `accept`.
   *
   * Рӯйхат аз СЕРВЕР меояд (`services_attachments.ALLOWED_BY_ATTACHMENT_TYPE`
   * дар `details.allowed`-и хатои 415 ё аз луғати домен). Ин ҷо ҳеҷ рӯйхати
   * сахткодшуда НЕСТ: такрори он дар frontend маънои он мебуд, ки ҳар тағйири
   * backend ду ҷойро талаб мекунад.
   */
  accept?: readonly string[];
  /**
   * Ҳадди ҳаҷм (байт) аз танзимоти сервер (`CRM_ATTACHMENT_MAX_MB`).
   *
   * Агар дода нашавад, санҷиш комилан ба сервер мемонад (413 `file_too_large`)
   * — беҳтар аз рақами кӯҳнаи сахткодшуда.
   */
  maxBytes?: number;
  /** Тугмаи «махфӣ» нишон дода шавад. */
  allowConfidential?: boolean;
  /** Қимати ибтидоии «махфӣ». */
  defaultConfidential?: boolean;
  disabled?: boolean;
  /** Сарлавҳаи блок; пешфарз — `crm.files.upload`. */
  label?: string;
  style?: CSSProperties;
}

export function CrmFileUploader({
  target,
  attachmentType,
  onUploaded,
  transport,
  accept,
  maxBytes,
  allowConfidential = false,
  defaultConfidential = false,
  disabled = false,
  label,
  style,
}: CrmFileUploaderProps) {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();
  useCrmSharedStyles();

  const inputId = useId();
  const requestRef = useRef<XMLHttpRequest | null>(null);
  const cancelledRef = useRef(false);
  const mountedRef = useRef(true);

  const [file, setFile] = useState<File | null>(null);
  const [confidential, setConfidential] = useState(defaultConfidential);
  const [phase, setPhase] = useState<CrmUploadPhase>("idle");
  const [progress, setProgress] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // Ҳангоми пӯшидани саҳифа дархости нимкора трафикро беҳуда мехӯрад.
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, []);

  const busy = phase === "requesting" || phase === "uploading" || phase === "completing";

  const reset = useCallback(() => {
    setPhase("idle");
    setProgress(0);
    setErrorText(null);
  }, []);

  const pickFile = useCallback(
    (chosen: File | null) => {
      setFile(chosen);
      reset();
    },
    [reset]
  );

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    requestRef.current?.abort();
    requestRef.current = null;
    setPhase("idle");
    setProgress(0);
    setErrorText(null);
  }, []);

  /**
   * Ҷараёни пурра. Ҳар қадам пеш аз идома «оё бекор карда шуд?» месанҷад:
   * `abort()` танҳо қадами 2-ро мебандад, вале қадами 3 набояд баъд аз
   * бекоркунӣ ба ҳар ҳол иҷро шавад.
   */
  const start = useCallback(async () => {
    if (file === null || busy) return;

    const active = transport ?? getCrmUploadTransport();
    if (active === null) {
      setPhase("error");
      setErrorText(t("crm.files.uploadFailed"));
      return;
    }

    // --- санҷишҳои маҳаллӣ (танҳо инвариантҳои қарордод, на такрори лимитҳо) ---
    if (file.size === 0) {
      // `size` дар serializer `min_value=1` аст — файли холӣ ҳеҷ гоҳ намегузарад.
      setPhase("error");
      setErrorText(t("crm.files.emptyFile"));
      return;
    }
    if (file.type === "") {
      // Браузер навъро нашинохт; MIME-и холӣ дар ҳеҷ ҷадвали иҷозат нест.
      setPhase("error");
      setErrorText(t("crm.files.typeNotAllowed"));
      return;
    }
    if (maxBytes !== undefined && file.size > maxBytes) {
      setPhase("error");
      setErrorText(t("crm.files.tooLarge"));
      return;
    }

    cancelledRef.current = false;
    setErrorText(null);
    setProgress(0);
    setPhase("requesting");

    try {
      // --- қадами 1 ---
      const created = await active.requestUpload(client, {
        ...target,
        attachment_type: attachmentType,
        filename: file.name,
        content_type: file.type,
        size: file.size,
        is_confidential: confidential,
      });
      if (cancelledRef.current || !mountedRef.current) return;

      // --- қадами 2 ---
      const startedAt = Date.now();
      setPhase("uploading");
      try {
        await putPresigned({
          upload: created.upload,
          file,
          onProgress: (fraction) => {
            if (mountedRef.current) setProgress(fraction);
          },
          onRequest: (request) => {
            requestRef.current = request;
          },
        });
      } catch (raised: unknown) {
        requestRef.current = null;
        if (isAbortError(raised)) return;
        if (!mountedRef.current) return;
        setPhase("error");
        setErrorText(presignedFailureText(raised, created.upload, startedAt, t));
        return;
      }
      requestRef.current = null;
      if (cancelledRef.current || !mountedRef.current) return;

      // --- қадами 3 ---
      setPhase("completing");
      const ready = await active.complete(client, created.attachment.id, {
        expected_version: created.attachment.row_version,
      });
      if (cancelledRef.current || !mountedRef.current) return;

      setPhase("done");
      setProgress(1);
      onUploaded(ready);
    } catch (raised: unknown) {
      requestRef.current = null;
      if (isAbortError(raised) || cancelledRef.current || !mountedRef.current) return;
      setPhase("error");
      setErrorText(message(raised));
    }
  }, [
    attachmentType,
    busy,
    client,
    confidential,
    file,
    maxBytes,
    message,
    onUploaded,
    t,
    target,
    transport,
  ]);

  const percent = Math.round(progress * 100);
  const acceptAttribute = accept !== undefined && accept.length > 0 ? accept.join(",") : undefined;

  return (
    <div
      className="stack"
      style={{
        gap: 10,
        border: `1px solid ${crmColors.border}`,
        borderRadius: 8,
        background: crmColors.surface,
        padding: 20,
        ...style,
      }}
    >
      <strong style={{ fontSize: 15, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
        <IconUpload size={18} style={{ color: crmColors.textMuted }} />
        {label ?? t("crm.files.upload")}
      </strong>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t("crm.files.uploadHint")}
      </p>

      <label htmlFor={inputId} style={{ fontSize: 13, fontWeight: 600 }}>
        {t("crm.files.chooseFile")}
      </label>
      <input
        id={inputId}
        type="file"
        accept={acceptAttribute}
        disabled={disabled || busy}
        onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
      />

      {maxBytes !== undefined ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.files.maxSize")}: {formatFileSize(maxBytes, intlLocale(locale))}
        </p>
      ) : null}
      {acceptAttribute !== undefined ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.files.allowedTypes")}: {acceptAttribute}
        </p>
      ) : null}

      {file !== null ? (
        <p style={{ margin: 0, fontSize: 13 }}>
          <span>{file.name}</span>{" "}
          <span className="muted">({formatFileSize(file.size, intlLocale(locale))})</span>
        </p>
      ) : null}

      {allowConfidential ? (
        <label className="row" style={{ gap: 8, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={confidential}
            disabled={disabled || busy}
            onChange={(event) => setConfidential(event.target.checked)}
            style={{ padding: 0, margin: 0 }}
          />
          <span>{t("crm.files.markConfidential")}</span>
        </label>
      ) : null}
      {allowConfidential && confidential ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.files.confidentialHint")}
        </p>
      ) : null}

      {busy ? (
        <div className="stack" style={{ gap: 6 }}>
          <label htmlFor={`${inputId}-progress`} style={{ fontSize: 12 }}>
            {t("crm.files.uploadProgress")}
          </label>
          <progress
            id={`${inputId}-progress`}
            max={100}
            value={percent}
            style={{ width: "100%" }}
          />
          <span role="status" aria-live="polite" style={{ fontSize: 12 }}>
            {t("crm.files.uploading")} {formatPercent(progress, intlLocale(locale))}
          </span>
        </div>
      ) : null}

      {phase === "done" ? (
        <p
          role="status"
          style={{
            margin: 0,
            display: "flex",
            alignItems: "center",
            gap: 6,
            color: crmColors.positive,
            fontWeight: 600,
          }}
        >
          <IconSuccess size={16} style={{ flex: "0 0 auto" }} />
          <span>{t("crm.files.uploadSucceeded")}</span>
        </p>
      ) : null}

      {errorText !== null ? (
        <p role="alert" className="error" style={{ margin: 0, fontWeight: 600 }}>
          {errorText}
        </p>
      ) : null}

      <div className="row" style={{ gap: 8 }}>
        <button
          type="button"
          className="bh-btn crm-focusable"
          data-variant="primary"
          // Баъди муваффақият тугма баста мешавад: пахши такрорӣ замимаи
          // ДУЮМИ ҳамон файлро месохт ва корбар инро танҳо дар рӯйхат мефаҳмид.
          // Барои боркунии нав файли нав интихоб карда мешавад.
          disabled={disabled || busy || file === null || phase === "done"}
          onClick={() => void start()}
        >
          <IconUpload size={16} />
          {phase === "error" ? t("crm.files.retryUpload") : t("crm.common.upload")}
        </button>
        {/*
          Бекоркунӣ танҳо то қадами 3. Дар қадами 3 дархост аллакай рафтааст ва
          сервер файлро `ready` мекунад — «бекор кардан»-и он танҳо натиҷаи
          муваффақро аз корбар пинҳон мекард, на воқеан бекор мекард.
        */}
        {phase === "requesting" || phase === "uploading" ? (
          <button type="button" className="bh-btn crm-focusable" data-variant="secondary" onClick={cancel}>
            {t("crm.files.cancelUpload")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Матни хатои қадами 2.
 *
 * Мӯҳлати имзо аз рӯи ВАҚТИ ВОҚЕӢ санҷида мешавад: файли калон метавонад
 * дарозтар аз `expires_in` бор шавад ва он гоҳ MinIO маҳз дар ОХИР 403
 * медиҳад. Дар ин ҳолат «истинод кӯҳна шуд» ҷавоби дуруст аст, на «хатои
 * номаълум» — корбар бояд танҳо такрор кунад.
 */
function presignedFailureText(
  raised: unknown,
  upload: CrmPresignedUpload,
  startedAt: number,
  t: (key: string) => string
): string {
  if (raised instanceof CrmUploadHttpError) {
    const elapsedSeconds = (Date.now() - startedAt) / 1000;
    if (raised.status === 403 && elapsedSeconds >= upload.expires_in) {
      return `${t("crm.files.linkExpired")} ${t("crm.files.linkExpiredHint")}`;
    }
    if (raised.status === 413) return t("crm.files.tooLarge");
    if (raised.status === 0) return t("crm.errors.network");
  }
  return t("crm.files.uploadFailed");
}

/**
 * Ҳаҷм ба шакли хондашаванда.
 *
 * `Intl.NumberFormat` бо `style: "unit"` номи воҳидро ХУДАШ маҳаллӣ мекунад
 * («МБ» / «MB»), бинобар ин ҳеҷ матни сахткодшуда лозим нест.
 */
export function formatFileSize(bytes: number, intl: string): string {
  const steps: readonly { unit: "byte" | "kilobyte" | "megabyte" | "gigabyte"; factor: number }[] =
    [
      { unit: "gigabyte", factor: 1024 ** 3 },
      { unit: "megabyte", factor: 1024 ** 2 },
      { unit: "kilobyte", factor: 1024 },
      { unit: "byte", factor: 1 },
    ];
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const step = steps.find((candidate) => safe >= candidate.factor) ?? {
    unit: "byte" as const,
    factor: 1,
  };
  return new Intl.NumberFormat(intl, {
    style: "unit",
    unit: step.unit,
    unitDisplay: "short",
    maximumFractionDigits: step.unit === "byte" ? 0 : 1,
  }).format(safe / step.factor);
}

/** Фоиз бо форматкунии маҳаллӣ (ҷудокунандаи касрӣ ва аломати «%»). */
function formatPercent(fraction: number, intl: string): string {
  const safe = Number.isFinite(fraction) ? Math.min(Math.max(fraction, 0), 1) : 0;
  return new Intl.NumberFormat(intl, { style: "percent", maximumFractionDigits: 0 }).format(safe);
}

export default CrmFileUploader;
