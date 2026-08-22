// ТЕСТИ ҚАРОРДОД: типҳо, роҳҳо, реестрҳо ва кодҳои хатои МАРКАЗИ ИНТЕГРАТСИЯ
// бо BACKEND як хел мебошанд (Phase 12).
//
// Ҳамон услуби `saas/__tests__/contract.test.ts`: ҳар рӯйхат ЛИТЕРАЛИ
// МУСТАҚИЛ аст ва ду бор муқоиса мешавад —
//   1. литерал == манбаи ВОҚЕИИ Python (backend drift);
//   2. литерал == собити `@buildhub/types` ё калидҳои интерфейси TS
//      (frontend drift).
// Файлҳои Python ҳамчун МАТН хонда мешаванд (бе иҷро, бе Python).
//
// *** ГЕЙТИ ХОСИ ИН ДОМЕН: ДУ РЕЕСТРИ БЕХАТАРӢ ***
// Доираҳои калид (`scope_registry.ApiScope`) ва сабабҳои дарвозаи SSRF
// (`ssrf.ForbidReason`) ду рӯйхате мебошанд, ки корбар ҳеҷ гоҳ коди хоми онҳоро
// набояд бинад: якум дар экрани сохтани калид, дуюм дар паёми хатои URL.
// Агар онҳо аз backend ҷудо шаванд, UI хомӯшона ба матни умумӣ меафтад — ва
// маҳз он ҷое, ки корбар бояд фарқи «metadata-и cloud» ва «шабакаи дафтар»-ро
// бифаҳмад.

import { describe, expect, it } from "vitest";

import {
  ATTENTION_CODES,
  CONNECTION_MANUAL_STATUSES,
  CONNECTION_STATUS_REASONS,
  CONNECTION_STATUSES,
  PROVIDER_CAPABILITIES,
  PROVIDER_CODES,
  PROVIDER_KINDS,
  ATTENTION_SEVERITIES,
  INTEGRATION_ERROR_CODES,
  INTEGRATION_SCOPE_CODES,
  WEBHOOK_DELIVERY_STATUSES,
  WEBHOOK_ENDPOINT_STATUSES,
  WEBHOOK_EVENT_CODES,
  WEBHOOK_EVENT_DOMAINS,
  WEBHOOK_FORBID_REASONS,
  API_KEY_STATUSES,
} from "@buildhub/types";

import {
  actionSegments,
  backendFile,
  clientFile,
  commonApiFile,
  declaredPaths,
  EVENT_SOURCE_APPS,
  eventCodesOf,
  interfaceKeys,
  modelSerializerFields,
  pythonClassConstantMap,
  pythonClassStringConstants,
  pythonEnumValues,
  routerPrefixes,
  serializerFields,
  textChoices,
  typesFile,
  withoutPythonComments,
} from "./backendSource";

// =============================================================================
// Манбаъҳо
// =============================================================================

const SCOPE_REGISTRY = backendFile("scope_registry.py");
const EVENT_CATALOG = backendFile("event_catalog.py");
const SSRF = backendFile("ssrf.py");
const MODELS_API_KEY = backendFile("models_api_key.py");
const MODELS_WEBHOOK = backendFile("models_webhook.py");
const SERIALIZERS_API_KEY = withoutPythonComments(backendFile("serializers_api_key.py"));
const SERIALIZERS_WEBHOOK = withoutPythonComments(backendFile("serializers_webhook.py"));
const SERIALIZERS_OVERVIEW = withoutPythonComments(backendFile("serializers_overview.py"));
const SERVICES_OVERVIEW = backendFile("services_overview.py");
const PROVIDERS = backendFile("providers.py");
const MODELS_PROVIDER = backendFile("models_provider.py");
const VIEWS_API_KEY = backendFile("views_api_key.py");
const VIEWS_WEBHOOK = backendFile("views_webhook.py");
const VIEWS_OVERVIEW = backendFile("views_overview.py");
const URLS = backendFile("urls.py");
const ERRORS = commonApiFile("errors.py");

const TYPES_COMMON = typesFile("common.ts");
const TYPES_API_KEY = typesFile("apiKey.ts");
const TYPES_WEBHOOK = typesFile("webhook.ts");
const TYPES_OVERVIEW = typesFile("overview.ts");
const TYPES_PROVIDER = typesFile("provider.ts");

const CLIENT_FILES = [
  "http.ts",
  "overview.ts",
  "connections.ts",
  "apiKeys.ts",
  "webhooks.ts",
  "index.ts",
] as const;
const ALL_CLIENT = CLIENT_FILES.map((name) => clientFile(name)).join("\n");

// =============================================================================
// 1. Реестри ДОИРАҲО
// =============================================================================

/**
 * 12 доира АЙНАН бо ҳамон тартибе, ки `API_SCOPES` онҳоро эълон мекунад.
 *
 * `documents.read` ҚАСДАН нест — ниг. шарҳи дарози `scope_registry.ApiScope`.
 * Агар он рӯзе баргардад, ин тест сурх мешавад ва қарор ошкор гирифта
 * мешавад, на хомӯшона.
 */
const SCOPE_CODES = [
  "projects.read",
  "properties.read",
  "crm.read",
  "crm.write",
  "construction.read",
  "procurement.read",
  "warehouse.read",
  "finance.read",
  "workforce.read",
  "customers.read",
  "webhooks.read",
  "webhooks.manage",
];

/** Доираҳое, ки навиштанро иҷозат медиҳанд (`_write(...)`-и реестр). */
const WRITE_SCOPES = ["crm.write", "webhooks.manage"];

describe("Phase 12 · реестри доираҳо", () => {
  it("рӯйхати литералӣ бо `API_SCOPES`-и Python як хел аст", () => {
    const lookup = pythonClassConstantMap(SCOPE_REGISTRY, "ApiScope");
    // Тартиб аз худи луғати `API_SCOPES` гирифта мешавад, на аз тартиби эълони
    // синф: маҳз луғат қарордоди оммавист (`API_SCOPE_CODES = tuple(API_SCOPES)`).
    const anchor = SCOPE_REGISTRY.indexOf("API_SCOPES: Final[dict[str, ScopeDefinition]] = {");
    expect(anchor).toBeGreaterThan(-1);
    const body = SCOPE_REGISTRY.slice(anchor, SCOPE_REGISTRY.indexOf("\n}", anchor));
    const declared = Array.from(body.matchAll(/^\s{4}ApiScope\.([A-Z][A-Z_0-9]*):/gm)).map(
      (match) => {
        const value = lookup[match[1] ?? ""];
        if (value === undefined) throw new Error(`Истиноди номаълум: ApiScope.${match[1]}`);
        return value;
      }
    );
    expect(declared).toEqual(SCOPE_CODES);
  });

  it("`INTEGRATION_SCOPE_CODES`-и `@buildhub/types` ҳамон рӯйхатро дорад", () => {
    expect([...INTEGRATION_SCOPE_CODES]).toEqual(SCOPE_CODES);
  });

  it("доираҳои НАВИШТАН бо `_write(...)`-и Python мувофиқанд", () => {
    const anchor = SCOPE_REGISTRY.indexOf("API_SCOPES: Final[dict[str, ScopeDefinition]] = {");
    const body = SCOPE_REGISTRY.slice(anchor, SCOPE_REGISTRY.indexOf("\n}", anchor));
    const lookup = pythonClassConstantMap(SCOPE_REGISTRY, "ApiScope");
    const writes = Array.from(body.matchAll(/ApiScope\.([A-Z][A-Z_0-9]*): _write\(/g)).map(
      (match) => lookup[match[1] ?? ""] ?? ""
    );
    expect(writes).toEqual(WRITE_SCOPES);
  });

  it("калиди i18n-и доира ҳамон шаклро дорад, ки Python месозад", () => {
    // `_read`/`_write` калидро бо `f"integrations.scopes.{code}.name"` месозанд.
    expect(SCOPE_REGISTRY).toContain('name_key=f"integrations.scopes.{code}.name"');
    expect(SCOPE_REGISTRY).toContain('description_key=f"integrations.scopes.{code}.description"');
    expect(TYPES_COMMON).toContain("return `integrations.scopes.${code}.name`;");
    expect(TYPES_COMMON).toContain("return `integrations.scopes.${code}.description`;");
  });
});

// =============================================================================
// 2. Каталоги РӮЙДОДҲО (144)
// =============================================================================

describe("Phase 12 · каталоги рӯйдодҳо", () => {
  it("доменҳо бо тартиби `_SOURCES`-и Python як хеланд", () => {
    const anchor = EVENT_CATALOG.indexOf("_SOURCES: Final[");
    expect(anchor).toBeGreaterThan(-1);
    const body = EVENT_CATALOG.slice(anchor, EVENT_CATALOG.indexOf("\n)\n", anchor));
    const domains = Array.from(body.matchAll(/^\s{4}\("([a-z_]+)",/gm)).map(
      (match) => match[1] ?? ""
    );
    expect(domains).toEqual([...WEBHOOK_EVENT_DOMAINS]);
    expect(domains).toEqual([...EVENT_SOURCE_APPS]);
  });

  // 136 + 3-и Phase 13 (`apps/documents/events.py`) + 4-и Phase 14
  // (`apps/notifications/events.py`) + 1-и `reservation.converted`
  // (`apps/reservations/events.py:62`, P0-1: банд → шартнома) = 144.
  it("144 код — маҳз онҳое, ки `apps/*/events.py` эълон мекунанд", () => {
    const fromBackend = EVENT_SOURCE_APPS.flatMap((app) => eventCodesOf(app)).sort();
    expect(fromBackend).toHaveLength(144);
    expect([...WEBHOOK_EVENT_CODES].sort()).toEqual(fromBackend);
  });

  it("калиди i18n-и рӯйдод ҳамон шаклро дорад, ки Python месозад", () => {
    expect(EVENT_CATALOG).toContain('_KEY_PREFIX: Final = "integrations.events."');
    expect(EVENT_CATALOG).toContain('name_key=f"{_KEY_PREFIX}{code}.name"');
    expect(TYPES_COMMON).toContain("return `integrations.events.${code}.name`;");
  });
});

// =============================================================================
// 3. Дарвозаи SSRF
// =============================================================================

describe("Phase 12 · сабабҳои `webhook_url_forbidden`", () => {
  it("рӯйхати сабабҳо бо `ssrf.ForbidReason` як хел аст", () => {
    expect(pythonClassStringConstants(SSRF, "ForbidReason")).toEqual([...WEBHOOK_FORBID_REASONS]);
  });

  it("сохти `details` ҳамон аст, ки `_forbid` месозад", () => {
    expect(SSRF).toContain('details={"field": "url", "reason": reason}');
    expect(interfaceKeys(TYPES_COMMON, "WebhookUrlForbiddenDetail").sort()).toEqual([
      "field",
      "reason",
    ]);
  });
});

// =============================================================================
// 4. Ҳолатҳо
// =============================================================================

describe("Phase 12 · ҳолатҳо", () => {
  it("`ApiKeyStatus`", () => {
    expect(textChoices(MODELS_API_KEY, "ApiKeyStatus")).toEqual([...API_KEY_STATUSES]);
  });

  it("`WebhookEndpointStatus`", () => {
    expect(textChoices(MODELS_WEBHOOK, "WebhookEndpointStatus")).toEqual([
      ...WEBHOOK_ENDPOINT_STATUSES,
    ]);
  });

  it("`WebhookDeliveryStatus`", () => {
    expect(textChoices(MODELS_WEBHOOK, "WebhookDeliveryStatus")).toEqual([
      ...WEBHOOK_DELIVERY_STATUSES,
    ]);
  });
});

// =============================================================================
// 5. Майдонҳои serializer
// =============================================================================

describe("Phase 12 · майдонҳои ҷавоб", () => {
  it("`ApiKey` — ва майдони `key` дар он НЕСТ", () => {
    const backend = modelSerializerFields(SERIALIZERS_API_KEY, "ApiKeySerializer");
    expect(interfaceKeys(TYPES_API_KEY, "ApiKey").sort()).toEqual([...backend].sort());
    expect(backend).not.toContain("key");
    expect(interfaceKeys(TYPES_API_KEY, "ApiKey")).not.toContain("key");
  });

  it("`ApiKeyCreated` — ягона типе, ки `key` дорад", () => {
    const backend = modelSerializerFields(SERIALIZERS_API_KEY, "ApiKeyCreatedSerializer");
    expect(backend).toContain("key");
    expect(interfaceKeys(TYPES_API_KEY, "ApiKeyCreated").sort()).toEqual([...backend].sort());
  });

  it("`IntegrationScopeDefinition` — ҳамроҳи се майдони дарвозаи иҷозат", () => {
    const backend = serializerFields(SERIALIZERS_API_KEY, "ScopeDefinitionSerializer");
    expect(interfaceKeys(TYPES_API_KEY, "IntegrationScopeDefinition").sort()).toEqual(
      [...backend].sort()
    );
    // §W2-C: бе ин се майдон UI ҳамаи доираҳоро фаъол нишон медод ва корбар
    // `422`-ро пас аз пур кардани тамоми форма мегирифт.
    expect(backend).toContain("required_permissions");
    expect(backend).toContain("grantable");
    expect(backend).toContain("missing_permissions");
  });

  it("`grantable` ба КОРБАРИ ҶОРӢ вобаста аст ва fail-closed мешавад", () => {
    // Пешфарзи `granted_permissions` маҷмӯи ХОЛӢ аст — даъваткунандае, ки
    // иҷозатҳоро додан фаромӯш кард, UI-и аз ҳад САХТ мегирад, на нарм.
    expect(SERIALIZERS_API_KEY).toContain("def scope_catalog(granted_permissions");
    expect(SERIALIZERS_API_KEY).toContain('"grantable": not missing');
  });

  it("`IntegrationOverview` бо `IntegrationOverviewSerializer` як хел аст", () => {
    expect(interfaceKeys(TYPES_OVERVIEW, "IntegrationOverview").sort()).toEqual(
      serializerFields(SERIALIZERS_OVERVIEW, "IntegrationOverviewSerializer").sort()
    );
    expect(interfaceKeys(TYPES_OVERVIEW, "IntegrationApiKeySummary").sort()).toEqual(
      serializerFields(SERIALIZERS_OVERVIEW, "ApiKeySummarySerializer").sort()
    );
    expect(interfaceKeys(TYPES_OVERVIEW, "IntegrationWebhookSummary").sort()).toEqual(
      serializerFields(SERIALIZERS_OVERVIEW, "WebhookSummarySerializer").sort()
    );
    expect(interfaceKeys(TYPES_OVERVIEW, "IntegrationDeliverySummary").sort()).toEqual(
      serializerFields(SERIALIZERS_OVERVIEW, "DeliverySummarySerializer").sort()
    );
    expect(interfaceKeys(TYPES_OVERVIEW, "IntegrationDeliveryDayPoint").sort()).toEqual(
      serializerFields(SERIALIZERS_OVERVIEW, "DeliveryDayPointSerializer").sort()
    );
    expect(interfaceKeys(TYPES_OVERVIEW, "IntegrationAttentionItem").sort()).toEqual(
      serializerFields(SERIALIZERS_OVERVIEW, "AttentionItemSerializer").sort()
    );
  });

  it("кодҳо ва сатҳҳои `attention` бо `services_overview` як хеланд", () => {
    expect(pythonClassStringConstants(SERVICES_OVERVIEW, "AttentionCode")).toEqual([
      ...ATTENTION_CODES,
    ]);
    expect(pythonClassStringConstants(SERVICES_OVERVIEW, "AttentionSeverity")).toEqual([
      ...ATTENTION_SEVERITIES,
    ]);
  });

  it("`WebhookEndpoint` — ва майдони `secret` дар он НЕСТ", () => {
    const backend = modelSerializerFields(SERIALIZERS_WEBHOOK, "WebhookEndpointSerializer");
    expect(interfaceKeys(TYPES_WEBHOOK, "WebhookEndpoint").sort()).toEqual([...backend].sort());
    expect(backend).not.toContain("secret");
    expect(interfaceKeys(TYPES_WEBHOOK, "WebhookEndpoint")).not.toContain("secret");
  });

  it("`WebhookEndpointCreated` — ягона типе, ки `secret` дорад", () => {
    const backend = modelSerializerFields(
      SERIALIZERS_WEBHOOK,
      "WebhookEndpointCreatedSerializer"
    );
    expect(backend).toContain("secret");
    expect(interfaceKeys(TYPES_WEBHOOK, "WebhookEndpointCreated").sort()).toEqual(
      [...backend].sort()
    );
  });

  it("`WebhookEventDefinition`", () => {
    expect(interfaceKeys(TYPES_WEBHOOK, "WebhookEventDefinition").sort()).toEqual(
      serializerFields(SERIALIZERS_WEBHOOK, "EventDefinitionSerializer").sort()
    );
  });

  it("`WebhookDelivery`", () => {
    expect(interfaceKeys(TYPES_WEBHOOK, "WebhookDelivery").sort()).toEqual(
      modelSerializerFields(SERIALIZERS_WEBHOOK, "WebhookDeliverySerializer").sort()
    );
  });

  it("баданҳои навишт ҳамон майдонҳоро доранд", () => {
    expect(interfaceKeys(TYPES_API_KEY, "ApiKeyCreateBody").sort()).toEqual(
      serializerFields(SERIALIZERS_API_KEY, "ApiKeyCreateSerializer").sort()
    );
    expect(interfaceKeys(TYPES_WEBHOOK, "WebhookEndpointCreateBody").sort()).toEqual(
      serializerFields(SERIALIZERS_WEBHOOK, "WebhookEndpointCreateSerializer").sort()
    );
    // `PATCH` илова бар майдонҳои serializer `expected_version`-ро низ мебарад:
    // `LockedVersionMixin` онро аз `request.data` мехонад, бинобар ин он дар
    // `WebhookEndpointUpdateSerializer` эълон НАМЕШАВАД.
    expect(interfaceKeys(TYPES_WEBHOOK, "WebhookEndpointUpdateBody").sort()).toEqual(
      [...serializerFields(SERIALIZERS_WEBHOOK, "WebhookEndpointUpdateSerializer"), "expected_version"].sort()
    );
  });
});

// =============================================================================
// 5b. Реестри PROVIDER ва ПАЙВАНД (§W2-E)
// =============================================================================

describe("Phase 12 · реестри provider", () => {
  it("маҳз ДУ provider ҳаст ва тартиби реестр нигоҳ дошта мешавад", () => {
    const declared = Array.from(
      PROVIDERS.matchAll(/^\s{4}"([a-z_]+)": ProviderDefinition\(/gm)
    ).map((match) => match[1] ?? "");
    expect(declared).toEqual(["generic_webhook", "rest_api_key"]);
    expect([...PROVIDER_CODES]).toEqual(declared);
  });

  it("ҳеҷ provider-и НАМОИШӢ дар реестр нест", () => {
    // Provider-и бе адаптери воқеӣ ҳамон «имконияти фурӯхташудаи холӣ» аст.
    //
    // Санҷиш маҳз БЛОКИ РЕЕСТР-ро мебинад, на тамоми файлро: docstring-и модул
    // худи ибораи `is_demo=True`-ро ҳамчун ШАРҲ зикр мекунад («чунин сатр
    // гузошта НАШУД»), ва санҷиши матни хом ҳамон шарҳро далели вайронӣ
    // мешумурд. Ин дар Phase 14 воқеан рух дод — тест сурх шуд, дар ҳоле ки
    // реестр тоза буд.
    const anchor = PROVIDERS.indexOf("PROVIDER_REGISTRY: Final[");
    expect(anchor).toBeGreaterThan(-1);
    const registry = PROVIDERS.slice(anchor, PROVIDERS.indexOf("\n}\n", anchor));
    expect(registry).not.toContain("is_demo=True");
    expect(registry).toContain("is_demo=False");
  });

  it("навъҳо ва қобилиятҳо бо Python як хеланд", () => {
    expect(pythonClassStringConstants(PROVIDERS, "ProviderKind")).toEqual([...PROVIDER_KINDS]);
    expect(pythonClassStringConstants(PROVIDERS, "ProviderCapability")).toEqual([
      ...PROVIDER_CAPABILITIES,
    ]);
  });

  it("калиди i18n-и provider ҳамон шаклро дорад, ки реестр месозад", () => {
    expect(PROVIDERS).toContain('name_key="integrations.provider.generic_webhook.name"');
    expect(PROVIDERS).toContain('name_key="integrations.provider.rest_api_key.name"');
  });

  it("`CompanyIntegrationStatus`", () => {
    expect(textChoices(MODELS_PROVIDER, "CompanyIntegrationStatus")).toEqual([
      ...CONNECTION_STATUSES,
    ]);
  });

  it("танҳо ду ҳолати ДАСТӢ вуҷуд дорад", () => {
    // `error` хулосаи СИСТЕМА аст ва аз API гузошта намешавад.
    expect(SERVICES_OVERVIEW).toContain('details={"field": "status", "allowed": ["connected", "disconnected"]}');
    expect([...CONNECTION_MANUAL_STATUSES]).toEqual(["connected", "disconnected"]);
    expect([...CONNECTION_MANUAL_STATUSES]).not.toContain("error");
  });

  it("сабабҳои ҳолати ҲИСОБШУДА бо `resolve_connection_state` як хеланд", () => {
    const reasons = Array.from(
      SERVICES_OVERVIEW.matchAll(/"reason": "([a-z_]+)"/g)
    ).map((match) => match[1] ?? "");
    for (const reason of CONNECTION_STATUS_REASONS) {
      expect(reasons, reason).toContain(reason);
    }
  });

  it("`ProviderDefinition` ва `CompanyIntegration` бо serializer як хеланд", () => {
    expect(interfaceKeys(TYPES_PROVIDER, "ProviderDefinition").sort()).toEqual(
      serializerFields(SERIALIZERS_OVERVIEW, "ProviderDefinitionSerializer").sort()
    );
    expect(interfaceKeys(TYPES_PROVIDER, "CompanyIntegration").sort()).toEqual(
      modelSerializerFields(SERIALIZERS_OVERVIEW, "CompanyIntegrationSerializer").sort()
    );
  });

  it("баданҳои навишти пайванд ҳамон майдонҳоро доранд", () => {
    expect(interfaceKeys(TYPES_PROVIDER, "CompanyIntegrationCreateBody").sort()).toEqual(
      serializerFields(SERIALIZERS_OVERVIEW, "CompanyIntegrationCreateSerializer").sort()
    );
    // `PATCH` илова бар майдонҳои serializer `expected_version`-ро низ мебарад:
    // `LockedVersionMixin` онро аз `request.data` мехонад.
    expect(interfaceKeys(TYPES_PROVIDER, "CompanyIntegrationUpdateBody").sort()).toEqual(
      [
        ...serializerFields(SERIALIZERS_OVERVIEW, "CompanyIntegrationUpdateSerializer"),
        "expected_version",
      ].sort()
    );
  });

  it("`POST /connections/` калиди идемпотентиро ҲАТМӢ мегирад", () => {
    expect(VIEWS_OVERVIEW).toContain('@idempotent("integration_connection_create")');
    expect(clientFile("connections.ts")).toContain(
      "create: (body: CompanyIntegrationCreateBody, idempotencyKey: string)"
    );
  });

  it("хониш `view`, навиштан `manage` мегирад", () => {
    expect(VIEWS_OVERVIEW).toContain('"list": VIEW_PERMISSION');
    expect(VIEWS_OVERVIEW).toContain('"create": MANAGE_PERMISSION');
    expect(VIEWS_OVERVIEW).toContain('"partial_update": MANAGE_PERMISSION');
    expect(VIEWS_OVERVIEW).toContain('"destroy": MANAGE_PERMISSION');
    expect(VIEWS_OVERVIEW).toContain('MANAGE_PERMISSION = "integration.manage"');
  });

  it("`settings` калиди ба сирр монандро РАД мекунад, на ниқоб", () => {
    expect(SERVICES_OVERVIEW).toContain('"reason": "secret_like_key"');
  });
});

// =============================================================================
// 6. Роҳҳо
// =============================================================================

describe("Phase 12 · роҳҳо", () => {
  it("`urls.py` маҳз ҳамон решаҳоро эълон мекунад, ки мизоҷ медонад", () => {
    // `providers/` ва `connections` дар §W2-E илова шуданд ва мизоҷи ин мавҷ
    // онҳоро ҲАНӮЗ намебарад — ниг. эзоҳи `index.ts`. Аз ин рӯ рӯйхат ошкоро
    // пурра навишта мешавад: роҳи нави backend бояд ин гейтро сурх кунад ва
    // қарори «мебарем ё не» ошкор гирифта шавад, на хомӯшона.
    expect(declaredPaths(URLS)).toEqual(["overview/", "providers/", "scopes/", "events/", ""]);
    expect(routerPrefixes(URLS)).toEqual([
      "api-keys",
      "webhooks",
      "deliveries",
      "connections",
    ]);
  });

  it("мизоҷ ҲАР роҳи `urls.py`-ро васл кардааст", () => {
    // *** ЧАРО ИН ТЕСТ БАРГАРДОНИДА ШУД ***
    // Дар мавҷи қаблӣ ин ҷо `not.toContain` буд: `providers/` ва
    // `connections/` дар backend буданд, вале мизоҷ надошт. Endpoint-и бе
    // мизоҷ маҳз ҳамон «имконияти истифоданашуда»-ест, ки ин лоиҳа манъ
    // мекунад — бинобар ин қарз пӯшида шуд ва даъво ба МУҚОБИЛ баргашт.
    expect(ALL_CLIENT).toContain("/integrations/overview/");
    expect(ALL_CLIENT).toContain("/integrations/providers/");
    expect(ALL_CLIENT).toContain("/integrations/connections/");
  });

  it("ҳар роҳи мизоҷ бо `/` тамом мешавад (Django `APPEND_SLASH`)", () => {
    const literals = Array.from(ALL_CLIENT.matchAll(/`(\/integrations\/[^`]*)`/g)).map(
      (match) => match[1] ?? ""
    );
    const bad = literals.filter((path) => !path.endsWith("/"));
    expect(bad).toEqual([]);
  });

  it("сегментҳои `@action` бо мизоҷ мувофиқанд", () => {
    const segments = actionSegments(VIEWS_API_KEY, VIEWS_WEBHOOK).sort();
    expect(segments).toEqual(
      ["deliveries", "replay", "revoke", "rotate", "rotate-secret", "test"].sort()
    );
    for (const segment of segments) {
      expect(ALL_CLIENT).toContain(`${segment}/`);
    }
  });

  it("`POST`-и сохтан калиди идемпотентиро ҲАТМӢ мегирад", () => {
    // Дар backend ҳарду `@idempotent(...)` бе `required=False`-анд.
    expect(VIEWS_API_KEY).toContain('@idempotent("api_key_create")');
    expect(VIEWS_WEBHOOK).toContain('@idempotent("webhook_create")');
    // Дар мизоҷ имзо аргументи ИХТИЁРӢ надорад — `idempotencyKey: string`.
    expect(clientFile("apiKeys.ts")).toContain(
      "create: (body: ApiKeyCreateBody, idempotencyKey: string)"
    );
    expect(clientFile("webhooks.ts")).toContain(
      "create: (body: WebhookEndpointCreateBody, idempotencyKey: string)"
    );
  });

  it("`POST /webhooks/{id}/test/` дар backend 202 медиҳад, на 200", () => {
    expect(VIEWS_WEBHOOK).toContain("status=status.HTTP_202_ACCEPTED");
  });
});

// =============================================================================
// 7. Кодҳои хато
// =============================================================================

describe("Phase 12 · кодҳои хато", () => {
  it("блоки Phase 12-и `ErrorCode` бо собити мизоҷ як хел аст", () => {
    // Марзи ПОЁНӢ маҳз анкери блоки Phase 13 аст, на `# Default HTTP status`:
    // `errors.py` блоки нави Phase 13-ро ба поён илова кард ва худи он ошкоро
    // менависад, ки «блоки Phase 12 акнун ҳамин сатрро ҳамчун марзи ПОЁНИИ худ
    // мегирад». Бе ин ислоҳ ҳар фазаи оянда ин тестро дубора мешикаст.
    const codes = pythonEnumValues(
      ERRORS,
      "# --- Phase 12: интегратсияҳо ва API ---",
      "# --- Phase 13: маркази ҳуҷҷат ва тасдиқ ---"
    );
    expect(codes).toEqual([...INTEGRATION_ERROR_CODES]);
  });
});
