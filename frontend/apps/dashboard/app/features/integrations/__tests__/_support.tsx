// Ёварони муштараки тестҳои МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12).
//
// Дубли `client.integrations.*` маҳз ҳамон шаклро дорад, ки
// `createIntegrationsApi` месозад — методи фаромӯшшуда хатои возеҳ медиҳад, на
// `undefined is not a function` дар мобайни тест.
//
// Дубли `useEntitlements` низ ин ҷост: гейти саҳифа ва банди меню ба он такя
// мекунанд ва ҳар тест бояд битавонад «план ҳаст» ва «план нест»-ро идора
// кунад.

import type { AuthState } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import type {
  ApiError,
  CompanyIntegration,
  ProviderDefinition,
  ApiKey,
  ApiKeyCreated,
  IntegrationOverview,
  IntegrationScopeDefinition,
  Paginated,
  WebhookDelivery,
  WebhookEndpoint,
  WebhookEndpointCreated,
  WebhookEventDefinition,
} from "@buildhub/types";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";

// =============================================================================
// 1. Хато
// =============================================================================

export function apiError(
  status: number,
  code: string,
  options: { message?: string; requestId?: string; details?: ApiError["details"] } = {}
): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: options.message ?? code,
    details: options.details ?? null,
    request_id: options.requestId ?? "req-test-1",
  });
}

/** `422 webhook_url_forbidden` бо сабаби мушаххас — ҳамон сохти `ssrf._forbid`. */
export function urlForbiddenError(reason: string): ApiClientError {
  return apiError(422, "webhook_url_forbidden", {
    details: { field: "url", reason },
  });
}

/** `422 business_rule_violation` бо `reason: "secret_like_key"`. */
export function secretLikeSettingsError(keys: string[]): ApiClientError {
  return apiError(422, "business_rule_violation", {
    details: { field: "settings", reason: "secret_like_key", keys },
  });
}

/** `409` бо `reason: "duplicate"` — provider аллакай пайваст шудааст. */
export function duplicateConnectionError(): ApiClientError {
  return apiError(409, "conflict", {
    details: { field: "provider_code", reason: "duplicate", provider_code: "generic_webhook" },
  });
}

/** `409` бо коди домении интегратсия. */
export function conflictError(): ApiClientError {
  return apiError(409, "integration_stale_version");
}

export function paginated<T>(results: T[]): Paginated<T> {
  return { count: results.length, next: null, previous: null, results };
}

// =============================================================================
// 2. Фабрикаҳо — ҳамаи майдонҳо аз serializer-и ВОҚЕӢ
// =============================================================================

export function makeScope(
  overrides: Partial<IntegrationScopeDefinition> = {}
): IntegrationScopeDefinition {
  const code = overrides.code ?? "crm.read";
  return {
    code,
    name_key: `integrations.scopes.${code}.name`,
    description_key: `integrations.scopes.${code}.description`,
    module: "crm",
    write: false,
    // §W2-C: се майдони дарвозаи иҷозат. Пешфарз «додашаванда» аст — тест
    // ҳолати баръаксро ОШКОРО эълон мекунад.
    required_permissions: ["crm.view"],
    grantable: true,
    missing_permissions: [],
    ...overrides,
  };
}

/**
 * Каталоги хурди доираҳо — се модул, ду доираи `write` ва ЯК доираи
 * додашаванда НАБУДА (`webhooks.manage`).
 *
 * Доираи `grantable: false` қасдан дар каталоги пешфарз аст: ҳар тесте, ки
 * формаи сохтани калидро мекушояд, бесадо ҳамон ҳолатро низ render мекунад ва
 * регрессияи «checkbox-и кушода» дар ҳамон ҷо ошкор мешавад.
 */
export function makeScopeCatalog(): IntegrationScopeDefinition[] {
  return [
    makeScope({ code: "projects.read", module: "projects", required_permissions: ["project.view"] }),
    makeScope({ code: "crm.read", module: "crm" }),
    makeScope({ code: "crm.write", module: "crm", write: true, required_permissions: ["crm.manage"] }),
    makeScope({
      code: "webhooks.manage",
      module: "webhooks",
      write: true,
      required_permissions: ["integration.manage_webhooks"],
      grantable: false,
      missing_permissions: ["integration.manage_webhooks"],
    }),
  ];
}

export function makeApiKey(overrides: Partial<ApiKey> = {}): ApiKey {
  return {
    id: "key-1",
    name: "Интегратсияи муҳосибӣ",
    prefix: "ab12cd34",
    scopes: ["crm.read"],
    status: "active",
    is_usable: true,
    expires_at: null,
    last_used_at: null,
    last_used_ip: null,
    membership_id: "mem-1",
    created_by_id: "user-1",
    rotated_from_id: null,
    revoked_at: null,
    revoke_reason: "",
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T10:00:00Z",
    ...overrides,
  };
}

/** Сатри ХОМИ калид — ҳамон шакли `services_api_key.build_raw_key`. */
export const RAW_KEY = "bh_live_ab12cd34.SECRETVALUE0123456789";

export function makeApiKeyCreated(overrides: Partial<ApiKeyCreated> = {}): ApiKeyCreated {
  return { ...makeApiKey(), key: RAW_KEY, ...overrides };
}

export function makeEndpoint(overrides: Partial<WebhookEndpoint> = {}): WebhookEndpoint {
  return {
    id: "hook-1",
    name: "Системаи муҳосибӣ",
    url: "https://example.com/hook",
    secret_prefix: "whs_",
    events: ["crm.note.created"],
    status: "active",
    description: "",
    headers_extra: {},
    consecutive_failures: 0,
    disabled_at: null,
    last_success_at: "2026-08-13T08:00:00Z",
    last_failure_at: null,
    created_by_id: "user-1",
    row_version: 3,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-12T10:00:00Z",
    ...overrides,
  };
}

export const RAW_SECRET = "whs_SECRETSIGNINGVALUE0123456789";

export function makeEndpointCreated(
  overrides: Partial<WebhookEndpointCreated> = {}
): WebhookEndpointCreated {
  return { ...makeEndpoint(), secret: RAW_SECRET, ...overrides };
}

export function makeDelivery(overrides: Partial<WebhookDelivery> = {}): WebhookDelivery {
  return {
    id: "del-1",
    endpoint_id: "hook-1",
    event_code: "crm.note.created",
    event_id: "evt-1",
    payload: { id: "note-1", company: "company-1" },
    status: "succeeded",
    attempt_count: 1,
    next_attempt_at: null,
    response_status: 200,
    response_snippet: "{\"ok\":true}",
    error_message: "",
    duration_ms: 142,
    replay_of_id: null,
    created_at: "2026-08-13T09:00:00Z",
    completed_at: "2026-08-13T09:00:01Z",
    ...overrides,
  };
}

/** Каталоги рӯйдод бо ду домен — барои тести интихобкунанда. */
export function makeEventCatalog(): WebhookEventDefinition[] {
  const build = (code: string, domain: string): WebhookEventDefinition => ({
    code,
    domain,
    name_key: `integrations.events.${code}.name`,
    description_key: `integrations.events.${code}.description`,
  });
  return [
    build("crm.note.created", "crm"),
    build("crm.note.revised", "crm"),
    build("crm.showing.scheduled", "crm"),
    build("finance.invoice.approved", "finance"),
    build("finance.invoice.overdue", "finance"),
  ];
}

/** Каталоги provider — АЙНАН ду сатри реестри Phase 12. */
export function makeProviderCatalog(): ProviderDefinition[] {
  return [
    {
      code: "generic_webhook",
      name_key: "integrations.provider.generic_webhook.name",
      description_key: "integrations.provider.generic_webhook.description",
      kind: "outbound_webhook",
      capabilities: ["event_push", "signed_payload", "delivery_log", "replay"],
      is_demo: false,
    },
    {
      code: "rest_api_key",
      name_key: "integrations.provider.rest_api_key.name",
      description_key: "integrations.provider.rest_api_key.description",
      kind: "inbound_api_key",
      capabilities: ["read_api", "write_api", "scoped_access", "key_rotation"],
      is_demo: false,
    },
  ];
}

/**
 * Пайванди ширкат.
 *
 * Пешфарз ҳолати «солим» аст: `status === requested_status === "connected"`.
 * Тестҳо ҳолати ихтилофро ОШКОРО эълон мекунанд.
 */
export function makeConnection(overrides: Partial<CompanyIntegration> = {}): CompanyIntegration {
  return {
    id: "conn-1",
    provider_code: "generic_webhook",
    provider: makeProviderCatalog()[0] ?? null,
    status: "connected",
    status_reason: "",
    requested_status: "connected",
    connected_at: "2026-08-01T10:00:00Z",
    last_sync_at: null,
    settings: {},
    is_demo: false,
    created_by_id: "user-1",
    row_version: 5,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T10:00:00Z",
    ...overrides,
  };
}

// =============================================================================
// 3. `AuthState` бо домени `integrations`
// =============================================================================

/** Танҳо ҳамон қисми `client.integrations`, ки саҳифаҳо даъват мекунанд. */
export interface IntegrationsClientStub {
  overview?: {
    get?: () => Promise<IntegrationOverview>;
  };
  connections?: {
    providers?: () => Promise<ProviderDefinition[]>;
    list?: (params?: unknown) => Promise<Paginated<CompanyIntegration>>;
    get?: (id: string) => Promise<CompanyIntegration>;
    create?: (body: unknown, key: string) => Promise<CompanyIntegration>;
    update?: (id: string, body: unknown) => Promise<CompanyIntegration>;
    remove?: (id: string) => Promise<void>;
  };
  apiKeys?: {
    scopes?: () => Promise<IntegrationScopeDefinition[]>;
    list?: (params?: unknown) => Promise<Paginated<ApiKey>>;
    get?: (id: string) => Promise<ApiKey>;
    create?: (body: unknown, key: string) => Promise<ApiKeyCreated>;
    revoke?: (id: string, body?: unknown) => Promise<ApiKey>;
    rotate?: (id: string) => Promise<ApiKeyCreated>;
  };
  webhooks?: {
    events?: () => Promise<WebhookEventDefinition[]>;
    list?: (params?: unknown) => Promise<Paginated<WebhookEndpoint>>;
    get?: (id: string) => Promise<WebhookEndpoint>;
    create?: (body: unknown, key: string) => Promise<WebhookEndpointCreated>;
    update?: (id: string, body: unknown) => Promise<WebhookEndpoint>;
    remove?: (id: string) => Promise<void>;
    rotateSecret?: (id: string) => Promise<WebhookEndpointCreated>;
    test?: (id: string) => Promise<WebhookDelivery>;
    deliveries?: (id: string, params?: unknown) => Promise<Paginated<WebhookDelivery>>;
    replay?: (id: string) => Promise<WebhookDelivery>;
  };
}

export interface IntegrationsAuthOptions {
  permissions?: readonly string[];
  integrations?: IntegrationsClientStub;
}

/** `AuthState` бо `client.integrations`-и дубл. */
export function makeIntegrationsAuth(options: IntegrationsAuthOptions = {}): AuthState {
  const { permissions = [], integrations = {} } = options;
  const base = makeAuthState({ permissions });
  return {
    ...base,
    client: { integrations } as unknown as AuthState["client"],
  };
}

/** Ҳамаи чор иҷозати модул — барои тестҳое, ки гейтро намесанҷанд. */
export const ALL_INTEGRATION_PERMISSIONS = [
  "integration.view",
  "integration.manage_api_keys",
  "integration.manage_webhooks",
  "integration.view_deliveries",
  "integration.manage",
] as const;
