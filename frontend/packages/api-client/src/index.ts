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
} from "@buildhub/types";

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

  private async tryRefresh(): Promise<boolean> {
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

  private async json<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.raw(path, init);
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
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
}
