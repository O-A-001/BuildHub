// Thin API client. Parses the unified error envelope (06-api/errors.md),
// surfaces the request_id, and performs a one-shot refresh on 401.

import type {
  ApiError,
  Branch,
  LoginResponse,
  MeResponse,
  Membership,
  AuditEvent,
  Paginated,
  Project,
  Building,
  Unit,
  Chessboard,
  InventoryStats,
  ImportJob,
} from "@buildhub/types";

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

export function buildQuery(params?: QueryParams): string {
  if (!params) return "";
  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") usp.set(key, String(value));
  }
  const qs = usp.toString();
  return qs ? `?${qs}` : "";
}

const BASE =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE_URL) ||
  "http://localhost:8000/api/v1";

export class ApiClientError extends Error {
  code: string;
  status: number;
  requestId: string;
  details: ApiError["details"];
  constructor(status: number, error: ApiError) {
    super(error.message);
    this.code = error.code;
    this.status = status;
    this.requestId = error.request_id;
    this.details = error.details;
  }
}

export interface Tokens {
  access: string | null;
  refresh: string | null;
}

export interface ClientOptions {
  getTokens: () => Tokens;
  setTokens: (t: Tokens) => void;
  companyId?: () => string | null;
}

export class ApiClient {
  constructor(private opts: ClientOptions) {}

  /**
   * In-flight refresh, shared by every concurrent 401. The backend rotates and
   * blacklists refresh tokens, so parallel refreshes would invalidate each
   * other and log the user out spuriously.
   */
  private refreshInFlight: Promise<boolean> | null = null;

  private async raw(path: string, init: RequestInit, retry = true): Promise<Response> {
    const { access } = this.opts.getTokens();
    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    if (access) headers.set("Authorization", `Bearer ${access}`);
    const companyId = this.opts.companyId?.();
    if (companyId) headers.set("X-Company-ID", companyId);

    const res = await fetch(`${BASE}${path}`, { ...init, headers });
    if (res.status === 401 && retry && this.opts.getTokens().refresh) {
      const refreshed = await this.tryRefresh();
      if (refreshed) return this.raw(path, init, false);
    }
    return res;
  }

  private tryRefresh(): Promise<boolean> {
    // Single-flight: concurrent callers await the same refresh.
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = this.doRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  private async doRefresh(): Promise<boolean> {
    const { refresh } = this.opts.getTokens();
    if (!refresh) return false;
    const res = await fetch(`${BASE}/auth/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) {
      this.opts.setTokens({ access: null, refresh: null });
      return false;
    }
    const data = (await res.json()) as { access: string; refresh: string };
    this.opts.setTokens({ access: data.access, refresh: data.refresh });
    return true;
  }

  private async parse<T>(res: Response): Promise<T> {
    const text = await res.text();
    // A non-JSON body (proxy/gateway HTML, empty 502) must still surface as a
    // typed ApiClientError rather than an opaque SyntaxError.
    let body: any = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        if (!res.ok) {
          throw new ApiClientError(res.status, {
            code: "internal_error",
            message: res.statusText || "Unexpected non-JSON response",
            details: null,
            request_id: res.headers.get("X-Request-ID") ?? "",
          });
        }
        throw new ApiClientError(res.status, {
          code: "internal_error",
          message: "Malformed JSON response",
          details: null,
          request_id: res.headers.get("X-Request-ID") ?? "",
        });
      }
    }
    if (!res.ok) {
      const err: ApiError = body?.error ?? {
        code: "internal_error",
        message: res.statusText,
        details: null,
        request_id: res.headers.get("X-Request-ID") ?? "",
      };
      throw new ApiClientError(res.status, err);
    }
    return body as T;
  }

  private async json<T>(path: string, init: RequestInit = {}): Promise<T> {
    return this.parse<T>(await this.raw(path, init));
  }

  // Multipart upload — the browser sets the multipart boundary, so no JSON
  // Content-Type here. Used for file imports.
  private async upload<T>(path: string, form: FormData): Promise<T> {
    const { access } = this.opts.getTokens();
    const headers = new Headers();
    if (access) headers.set("Authorization", `Bearer ${access}`);
    const companyId = this.opts.companyId?.();
    if (companyId) headers.set("X-Company-ID", companyId);
    const res = await fetch(`${BASE}${path}`, { method: "POST", headers, body: form });
    return this.parse<T>(res);
  }

  // --- auth ---
  login(identifier: string, password: string, totp_code?: string): Promise<LoginResponse> {
    return this.json("/auth/login/", {
      method: "POST",
      body: JSON.stringify({ identifier, password, totp_code }),
    });
  }
  me(): Promise<MeResponse> {
    return this.json("/auth/me/");
  }
  selectCompany(company_id: string): Promise<{ access: string; company: { id: string; name: string } }> {
    return this.json("/auth/select-company/", {
      method: "POST",
      body: JSON.stringify({ company_id }),
    });
  }
  logout(): Promise<void> {
    return this.json("/auth/logout/", { method: "POST" });
  }

  // --- resources ---
  branches(): Promise<Paginated<Branch>> {
    return this.json("/branches/");
  }
  memberships(): Promise<Paginated<Membership>> {
    return this.json("/memberships/");
  }
  auditEvents(): Promise<Paginated<AuditEvent>> {
    return this.json("/audit-events/");
  }

  // --- property inventory ---
  projects(params?: QueryParams): Promise<Paginated<Project>> {
    return this.json(`/projects/${buildQuery(params)}`);
  }
  createProject(body: Partial<Project>): Promise<Project> {
    return this.json("/projects/", { method: "POST", body: JSON.stringify(body) });
  }
  buildings(params?: QueryParams): Promise<Paginated<Building>> {
    return this.json(`/buildings/${buildQuery(params)}`);
  }
  createBuilding(body: Partial<Building>): Promise<Building> {
    return this.json("/buildings/", { method: "POST", body: JSON.stringify(body) });
  }
  units(params?: QueryParams): Promise<Paginated<Unit>> {
    return this.json(`/units/${buildQuery(params)}`);
  }
  chessboard(buildingId: string, params?: QueryParams): Promise<Chessboard> {
    return this.json(`/buildings/${buildingId}/chessboard/${buildQuery(params)}`);
  }
  inventoryStats(params?: QueryParams): Promise<InventoryStats> {
    return this.json(`/inventory/stats/${buildQuery(params)}`);
  }
  changeUnitStatus(id: string, to_status: string, expected_version?: number): Promise<Unit> {
    return this.json(`/units/${id}/change-status/`, {
      method: "POST",
      body: JSON.stringify({ to_status, expected_version }),
    });
  }
  changeUnitPrice(
    id: string,
    body: { base_price?: string; discount_percent?: string; expected_version?: number }
  ): Promise<Unit> {
    return this.json(`/units/${id}/change-price/`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }
  importJobs(params?: QueryParams): Promise<Paginated<ImportJob>> {
    return this.json(`/unit-imports/${buildQuery(params)}`);
  }
  importJob(id: string): Promise<ImportJob> {
    return this.json(`/unit-imports/${id}/`);
  }
  uploadImport(buildingId: string, file: File): Promise<ImportJob> {
    const form = new FormData();
    form.set("building", buildingId);
    form.set("file", file);
    return this.upload("/unit-imports/", form);
  }
  confirmImport(id: string): Promise<ImportJob> {
    return this.json(`/unit-imports/${id}/confirm/`, { method: "POST" });
  }
}
