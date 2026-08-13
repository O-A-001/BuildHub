// ТЕСТИ ҚАРОРДОД: ҷадвали ҳуҷҷат бо роҳҳои ВОҚЕИИ сарҳади берунӣ як хел аст.
//
// *** ЧАРО ИН ТЕСТ ДАР DASHBOARD АСТ, НА ДАР `api-client` ***
// `EXT_ENDPOINTS` маълумоти НАМОИШ аст ва дар қабати домени саҳифа зиндагӣ
// мекунад — `@buildhub/api-client` ба он даст намерасонад ва набояд расонад.
// Аз ин рӯ хониши манбаи Python маҳз ин ҷо иҷро мешавад, бо ҳамон қоидаи
// `normalizeNewlines`, ки тестҳои қарордоди пакетҳо доранд: `core.autocrlf`-и
// Windows файлро бо CRLF мебарорад ва лангари чандсатра дар як мошин сабз, дар
// дигар сурх мешуд.
//
// Ҳадаф ЯК аст: рӯйхати «тахминӣ» ғайриимкон бошад. Роҳи иловашуда,
// тағйирёфта ё ҳазфшуда дар backend ин гейтро сурх мекунад.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { INTEGRATION_SCOPE_CODES } from "@buildhub/types";
import {
  EXT_API_BASE,
  EXT_AUTH_SCHEME,
  EXT_ENDPOINTS,
  EXT_CURSOR_PARAM,
  EXT_MAX_PAGE_SIZE,
  EXT_PAGE_SIZE_PARAM,
  EXT_UPDATED_SINCE_PARAM,
  NODE_VERIFY_SAMPLE,
  PYTHON_VERIFY_SAMPLE,
  RATE_LIMIT_HEADERS,
  WEBHOOK_HEADERS,
  WEBHOOK_SIGNATURE_VERSION,
  WEBHOOK_TOLERANCE_SECONDS,
} from "../shared/docs-data";

/**
 * Решаи репозиторий аз `process.cwd()`.
 *
 * *** ЧАРО НА `import.meta.url` ***
 * Тестҳои dashboard дар муҳити `jsdom` иҷро мешаванд ва он ҷо `import.meta.url`
 * схемаи `file:` НАДОРАД — `fileURLToPath` бо «The URL must be of scheme file»
 * меафтад. Vitest ҳамеша аз решаи пакет (`apps/dashboard`) сар мешавад,
 * бинобар ин се зина боло — маҳз решаи репозиторий. Санҷиши ошкор поён
 * мемонад, то ҷойивазкунии пакет хатои возеҳ диҳад, на «файл нест».
 */
const REPO_ROOT = join(process.cwd(), "..", "..", "..");
const INTEGRATIONS_APP = join(REPO_ROOT, "backend", "apps", "integrations");

if (!existsSync(INTEGRATIONS_APP)) {
  throw new Error(
    `Манбаи backend ёфт нашуд: ${INTEGRATIONS_APP}. Роҳи решаи репозиторийро санҷед.`
  );
}

function readSource(...parts: string[]): string {
  return readFileSync(join(...parts), "utf8").replace(/\r\n/g, "\n");
}

const URLS_EXT = readSource(INTEGRATIONS_APP, "urls_ext.py");
const URLS_EXT_OPS = readSource(INTEGRATIONS_APP, "urls_ext_ops.py");
const VIEWS_EXT = readSource(INTEGRATIONS_APP, "views_ext.py");
const VIEWS_EXT_OPS = readSource(INTEGRATIONS_APP, "views_ext_ops.py");
const SIGNING = readSource(INTEGRATIONS_APP, "signing.py");
const PAGINATION = readSource(INTEGRATIONS_APP, "pagination_ext.py");
const FILTERS = readSource(INTEGRATIONS_APP, "filters_ext.py");
const MIXINS = readSource(INTEGRATIONS_APP, "mixins.py");
const CONFIG_URLS = readSource(REPO_ROOT, "backend", "config", "urls.py");
const AUTH_BACKENDS = readSource(
  REPO_ROOT,
  "backend",
  "apps",
  "authentication",
  "auth_backends.py"
);

/** Префиксҳои `router.register("…")` — роҳи чандсегмента низ гирифта мешавад. */
function routerPrefixes(source: string): string[] {
  return Array.from(source.matchAll(/router\.register\(\s*"([a-z0-9/-]+)"/g)).map(
    (match) => match[1] ?? ""
  );
}

/** Аргументи аввали ҳар `path("…")`. */
function declaredPaths(source: string): string[] {
  return Array.from(source.matchAll(/\bpath\(\s*"([^"]*)"/g)).map((match) => match[1] ?? "");
}

describe("ҳуҷҷати API · роҳҳо", () => {
  it("решаи сарҳади берунӣ ҳамон аст, ки `config/urls.py` эълон мекунад", () => {
    expect(CONFIG_URLS).toContain('path("api/ext/v1/", include("apps.integrations.urls_ext"))');
    expect(EXT_API_BASE).toBe("/api/ext/v1");
  });

  it("ҳар роҳи router-и `urls_ext.py` дар ҷадвал ҳаст (рӯйхат + тафсилот)", () => {
    const prefixes = routerPrefixes(URLS_EXT);
    expect(prefixes.length).toBeGreaterThan(0);

    const documented = new Set(EXT_ENDPOINTS.map((endpoint) => endpoint.path));
    const missing: string[] = [];
    for (const prefix of prefixes) {
      if (!documented.has(`/${prefix}/`)) missing.push(`/${prefix}/`);
      if (!documented.has(`/${prefix}/{id}/`)) missing.push(`/${prefix}/{id}/`);
    }
    expect(missing).toEqual([]);
  });

  it("ҳар роҳи ОШКОРи `urls_ext_ops.py` дар ҷадвал ҳаст", () => {
    const paths = declaredPaths(URLS_EXT_OPS)
      // `<uuid:pk>` -> `{id}`: ҳуҷҷат номи параметри Django-ро чоп намекунад.
      .map((path) => `/${path}`.replace("<uuid:pk>", "{id}"));
    expect(paths.length).toBeGreaterThan(0);

    const documented = new Set(EXT_ENDPOINTS.map((endpoint) => endpoint.path));
    expect(paths.filter((path) => !documented.has(path))).toEqual([]);
  });

  it("ҷадвал роҳи ИХТИРОЪШУДА надорад", () => {
    const backend = new Set<string>();
    for (const prefix of routerPrefixes(URLS_EXT)) {
      backend.add(`/${prefix}/`);
      backend.add(`/${prefix}/{id}/`);
    }
    for (const path of declaredPaths(URLS_EXT_OPS)) {
      backend.add(`/${path}`.replace("<uuid:pk>", "{id}"));
    }
    const invented = EXT_ENDPOINTS.filter((endpoint) => !backend.has(endpoint.path)).map(
      (endpoint) => endpoint.path
    );
    expect(invented).toEqual([]);
  });

  it("ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`)", () => {
    expect(EXT_ENDPOINTS.filter((endpoint) => !endpoint.path.endsWith("/"))).toEqual([]);
  });

  it("ҳар доираи ҷадвал дар реестри backend вуҷуд дорад", () => {
    const known = new Set<string>(INTEGRATION_SCOPE_CODES);
    expect(EXT_ENDPOINTS.filter((endpoint) => !known.has(endpoint.scope))).toEqual([]);
  });

  it("ҳар доираи ҷадвал дар `required_scopes`-и ҳамон viewset-ҳо ҳаст", () => {
    const source = `${VIEWS_EXT}\n${VIEWS_EXT_OPS}`;
    const missing = [...new Set(EXT_ENDPOINTS.map((endpoint) => endpoint.scope))].filter(
      (scope) => {
        const constant = scope.toUpperCase().replace(".", "_");
        return !source.includes(`ApiScope.${constant}`);
      }
    );
    expect(missing).toEqual([]);
  });

  it("ягона роҳи НАВИШТ маҳз `crm/leads` аст", () => {
    const writable = EXT_ENDPOINTS.filter((endpoint) =>
      endpoint.methods.some((method) => method !== "GET")
    );
    expect(writable.map((endpoint) => endpoint.path)).toEqual([
      "/crm/leads/",
      "/crm/leads/{id}/",
    ]);
    // Backend низ маҳз ҳамин як viewset-ро мекушояд.
    expect(VIEWS_EXT).toContain('http_method_names = ["get", "post", "patch", "head", "options"]');
  });
});

describe("ҳуҷҷати API · қарордодҳои транспорт", () => {
  it("сарлавҳаи аутентификатсия ҳамон аст, ки backend қабул мекунад", () => {
    expect(AUTH_BACKENDS).toContain(`keyword = "${EXT_AUTH_SCHEME}"`);
  });

  it("параметрҳои пагинатсия ва ҳадди онҳо бо `ExtCursorPagination` як хеланд", () => {
    expect(PAGINATION).toContain(`page_size_query_param = "${EXT_PAGE_SIZE_PARAM}"`);
    expect(PAGINATION).toContain(`cursor_query_param = "${EXT_CURSOR_PARAM}"`);
    expect(PAGINATION).toContain(`max_page_size = ${EXT_MAX_PAGE_SIZE}`);
  });

  it("филтри синхронизатсия ҳамон номро дорад", () => {
    expect(FILTERS).toContain(`${EXT_UPDATED_SINCE_PARAM} = filters.IsoDateTimeFilter(`);
  });

  it("се сарлавҳаи `RateLimit-*` ҳамонанд, ки mixin мегузорад", () => {
    for (const header of RATE_LIMIT_HEADERS) {
      expect(MIXINS).toContain(`response["${header}"]`);
    }
  });
});

describe("ҳуҷҷати API · имзои webhook", () => {
  it("номи чор сарлавҳа бо `signing.py` як хел аст", () => {
    expect(SIGNING).toContain(`EVENT_HEADER: Final = "${WEBHOOK_HEADERS.event}"`);
    expect(SIGNING).toContain(`DELIVERY_HEADER: Final = "${WEBHOOK_HEADERS.delivery}"`);
    expect(SIGNING).toContain(`TIMESTAMP_HEADER: Final = "${WEBHOOK_HEADERS.timestamp}"`);
    expect(SIGNING).toContain(`SIGNATURE_HEADER: Final = "${WEBHOOK_HEADERS.signature}"`);
  });

  it("версияи схема ва тирезаи қабул бо backend як хеланд", () => {
    expect(SIGNING).toContain(`SIGNATURE_VERSION: Final = "${WEBHOOK_SIGNATURE_VERSION}"`);
    expect(SIGNING).toContain(
      `DEFAULT_TOLERANCE_SECONDS: Final = ${WEBHOOK_TOLERANCE_SECONDS}`
    );
  });

  it("намунаи Python ҳар се қадами ҳатмиро дорад", () => {
    // 1. байтҳои ХОМ; 2. тирезаи вақт; 3. муқоисаи вақти ДОИМӢ.
    expect(PYTHON_VERIFY_SAMPLE).toContain("raw_body");
    expect(PYTHON_VERIFY_SAMPLE).toContain("TOLERANCE_SECONDS");
    expect(PYTHON_VERIFY_SAMPLE).toContain("hmac.compare_digest");
    expect(PYTHON_VERIFY_SAMPLE).toContain("hashlib.sha256");
    expect(PYTHON_VERIFY_SAMPLE).toContain(`"${WEBHOOK_SIGNATURE_VERSION}="`);
  });

  it("намунаи Node ҳар се қадами ҳатмиро дорад", () => {
    expect(NODE_VERIFY_SAMPLE).toContain("rawBody");
    expect(NODE_VERIFY_SAMPLE).toContain("TOLERANCE_SECONDS");
    expect(NODE_VERIFY_SAMPLE).toContain("timingSafeEqual");
    expect(NODE_VERIFY_SAMPLE).toContain("createHmac(\"sha256\"");
  });

  it("ҳеҷ намуна сирри воқеӣ надорад — танҳо тағйирёбанда ё ҷойгузин", () => {
    for (const sample of [PYTHON_VERIFY_SAMPLE, NODE_VERIFY_SAMPLE]) {
      expect(sample).not.toContain("bh_live_");
      expect(sample).not.toContain("whs_");
    }
  });
});
