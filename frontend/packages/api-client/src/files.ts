// API-и файлҳо: presign -> PUT ба анбор -> complete.
//
// ЧАРО ФАЙЛИ АЛОҲИДА: `index.ts` ба агенти дигар тааллуқ дорад ва методҳои
// `/files/*` надорад. Ин ҷо мизоҷи хурди мустақил амалӣ мешавад, ки ҳамон
// модели амниятиро риоя мекунад (§17):
//   * `refresh` дар cookie-и HttpOnly аст — `credentials: "include"`;
//   * `csrf_token` аз cookie-и хондашавандаи `bh_csrf` гирифта мешавад;
//   * токени дастрасӣ танҳо дар ХОТИРА мемонад (ҳеҷ гоҳ дар localStorage);
//   * навсозии токен single-flight аст, то ротатсияи параллел рух надиҳад.
//
// Ҷараёни пурраи замима:
//   `presign-upload` -> `PUT` бо URL-и имзошуда -> `complete-upload`
//   -> `createProjectMedia` / `createBuildingDocument` ва ғайра.

import type { ApiError, UUID } from "@buildhub/types";
import { ApiClientError, type ClientOptions } from "./index";

const BASE =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE_URL) ||
  "http://localhost:8000/api/v1";

/** Ҳолати `FileObject` дар backend (`apps/files/models.py`). */
export type FileObjectStatus =
  | "pending"
  | "uploaded"
  | "ready"
  | "quarantined"
  | "failed"
  | "deleted";

/** Метамаълумоти файл (`FileObjectSerializer`). */
export interface FileObjectDto {
  id: UUID;
  category: string;
  original_filename: string;
  content_type: string;
  size: number;
  checksum: string;
  status: FileObjectStatus;
  is_private: boolean;
  created_at: string;
  completed_at: string | null;
}

/** Дастури боркунӣ, ки backend баъди `presign-upload` медиҳад. */
export interface PresignedUpload {
  method: string;
  url: string;
  headers: Record<string, string>;
  expires_in: number;
}

export interface PresignUploadResponse {
  file: FileObjectDto;
  upload: PresignedUpload;
}

export interface PresignUploadBody {
  filename: string;
  content_type: string;
  size: number;
  category?: string;
  is_private?: boolean;
}

export interface FileDownloadUrl {
  url: string;
  expires_in: number | null;
}

export interface UploadOptions {
  /** Категория дар калиди объект (масалан "project-media"). */
  category?: string;
  /** Файли хусусӣ (пешфарз) танҳо бо URL-и имзошуда дастрас мешавад. */
  isPrivate?: boolean;
}

/**
 * Сессия барои `FilesApi`.
 *
 * `@buildhub/auth` токени дастрасиро дар хотираи модули худ нигоҳ медорад ва
 * онро содир намекунад, бинобар ин пешфарз аз рӯи cookie-и refresh барқарор
 * карда мешавад. Вақте auth геттери токен содир кунад, кофист ҳамон ҷо
 * `FilesSession`-и худро дода шавад — рамзи саҳифаҳо тағйир намеёбад.
 */
export interface FilesSession {
  getAccessToken: () => string | null;
  setAccessToken: (token: string | null) => void;
  companyId: () => string | null;
  csrfToken: () => string | null;
}

function envelope(code: string, message: string, requestId = ""): ApiError {
  return { code, message, details: null, request_id: requestId };
}

/** Қимати cookie-и CSRF (он HttpOnly НЕСТ, бинобар ин хонда мешавад). */
export function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)bh_csrf=([^;]*)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

// Токени дастрасии муштарак барои ҳамаи `FilesApi`-ҳои браузер — танҳо дар
// хотира. Ҳамин тавр саҳифаҳои гуногун як маротиба refresh мекунанд.
let sharedAccessToken: string | null = null;

const COMPANY_KEY = "bh.company";

/** Сессияи пешфарз барои браузер. */
export function browserFilesSession(): FilesSession {
  return {
    getAccessToken: () => sharedAccessToken,
    setAccessToken: (token) => {
      sharedAccessToken = token;
    },
    companyId: () =>
      typeof window === "undefined" ? null : window.localStorage.getItem(COMPANY_KEY),
    csrfToken: () => readCsrfCookie(),
  };
}

/** Пул байни `ClientOptions`-и `ApiClient` ва `FilesSession`. */
export function sessionFromClientOptions(opts: ClientOptions): FilesSession {
  return {
    getAccessToken: () => opts.getTokens().access,
    setAccessToken: (token) => opts.setTokens({ access: token, refresh: null }),
    companyId: () => opts.companyId?.() ?? null,
    csrfToken: () => opts.csrfToken?.() ?? null,
  };
}

/** Мизоҷи `/files/*`. */
export class FilesApi {
  constructor(private session: FilesSession) {}

  /** Навсозии яквақта — дархостҳои параллел як ваъдаро интизор мешаванд. */
  private refreshInFlight: Promise<boolean> | null = null;

  private async raw(path: string, init: RequestInit, retry = true): Promise<Response> {
    // Агар токен тамоман набошад, аввал онро аз cookie-и refresh мегирем —
    // ин як рафту омади 401-и ҳатмиро сарфа мекунад.
    if (this.session.getAccessToken() === null && retry) await this.tryRefresh();

    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    const access = this.session.getAccessToken();
    if (access) headers.set("Authorization", `Bearer ${access}`);
    const companyId = this.session.companyId();
    if (companyId) headers.set("X-Company-ID", companyId);
    const csrf = this.session.csrfToken();
    if (csrf) headers.set("X-CSRF-Token", csrf);

    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, { ...init, headers, credentials: "include" });
    } catch {
      throw new ApiClientError(0, envelope("network_error", "Network request failed"));
    }
    if (res.status === 401 && retry) {
      const refreshed = await this.tryRefresh();
      if (refreshed) return this.raw(path, init, false);
    }
    return res;
  }

  private tryRefresh(): Promise<boolean> {
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = this.doRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  private async doRefresh(): Promise<boolean> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const csrf = this.session.csrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
    let res: Response;
    try {
      res = await fetch(`${BASE}/auth/refresh/`, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({}),
      });
    } catch {
      return false;
    }
    if (!res.ok) {
      this.session.setAccessToken(null);
      return false;
    }
    const data = (await res.json()) as { access?: string };
    if (!data.access) return false;
    this.session.setAccessToken(data.access);
    return true;
  }

  private async parse<T>(res: Response): Promise<T> {
    const text = await res.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        throw new ApiClientError(
          res.status,
          envelope(
            "internal_error",
            res.statusText || "Unexpected non-JSON response",
            res.headers.get("X-Request-ID") ?? ""
          )
        );
      }
    }
    if (!res.ok) {
      const wrapped = body as { error?: ApiError } | null;
      throw new ApiClientError(
        res.status,
        wrapped?.error ??
          envelope("internal_error", res.statusText, res.headers.get("X-Request-ID") ?? "")
      );
    }
    return body as T;
  }

  private async json<T>(path: string, init: RequestInit = {}): Promise<T> {
    return this.parse<T>(await this.raw(path, init));
  }

  /** Қадами 1 — иҷозати боркунӣ (иҷозати `file.upload`). */
  presignUpload(body: PresignUploadBody): Promise<PresignUploadResponse> {
    return this.json<PresignUploadResponse>("/files/presign-upload/", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  /**
   * Қадами 2 — худи файл бевосита ба анбор меравад.
   * ДИҚҚАТ: ин ҷо `Authorization` илова НАМЕШАВАД — имзо дар худи URL аст.
   */
  async putObject(upload: PresignedUpload, body: Blob): Promise<void> {
    let res: Response;
    try {
      res = await fetch(upload.url, {
        method: upload.method || "PUT",
        headers: upload.headers,
        body,
      });
    } catch {
      throw new ApiClientError(0, envelope("network_error", "Upload request failed"));
    }
    if (!res.ok) {
      throw new ApiClientError(
        res.status,
        envelope("media_upload_invalid", res.statusText || "Upload failed")
      );
    }
  }

  /** Қадами 3 — файл ҳамчун `ready` қайд мешавад. */
  completeUpload(fileId: UUID, checksum = ""): Promise<FileObjectDto> {
    return this.json<FileObjectDto>("/files/complete-upload/", {
      method: "POST",
      body: JSON.stringify({ file_id: fileId, checksum }),
    });
  }

  /** URL-и имзошудаи боргирӣ барои худи файл. */
  fileDownloadUrl(fileId: UUID): Promise<FileDownloadUrl> {
    return this.json<FileDownloadUrl>(`/files/${fileId}/download-url/`);
  }

  file(fileId: UUID): Promise<FileObjectDto> {
    return this.json<FileObjectDto>(`/files/${fileId}/`);
  }

  deleteFile(fileId: UUID): Promise<void> {
    return this.json<void>(`/files/${fileId}/`, { method: "DELETE" });
  }

  /**
   * Ҳар се қадам якҷоя. Натиҷа — файли `ready`, ки `id`-и онро ба endpoint-и
   * медиа/ҳуҷҷат додан мумкин аст.
   */
  async uploadFile(file: File, options: UploadOptions = {}): Promise<FileObjectDto> {
    const presigned = await this.presignUpload({
      filename: file.name,
      content_type: file.type || "application/octet-stream",
      size: file.size,
      category: options.category,
      is_private: options.isPrivate,
    });
    await this.putObject(presigned.upload, file);
    return this.completeUpload(presigned.file.id);
  }
}

/** `FilesApi` барои браузер (сессияи пешфарз аз cookie). */
export function createFilesApi(session?: FilesSession): FilesApi {
  return new FilesApi(session ?? browserFilesSession());
}
