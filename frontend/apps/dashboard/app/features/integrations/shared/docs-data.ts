// Маълумоти САҲИФАИ ҲУҶҶАТ (Phase 12) — роҳҳо, сарлавҳаҳо ва порчаҳои код.
//
// *** ЧАРО ИН МАЪЛУМОТ ДАР `@buildhub/i18n` НЕСТ ***
// `/api/ext/v1/crm/leads/` тарҷума намешавад — он қарордоди мошинист. Агар он
// ба луғат меафтод, тарҷумон метавонист роҳро «тарҷума» кунад ва мизоҷ 404
// мегирифт. Дар луғат ТАНҲО ҷумлаҳои шарҳ мемонанд.
//
// *** ЧАРО РӮЙХАТ ДАСТӢ АСТ ВА ЧАРО ИН БЕХАТАР АСТ ***
// Роҳҳо аз `backend/apps/integrations/urls_ext.py` ва `urls_ext_ops.py`
// гирифта шудаанд, ва тести `__tests__/docs.test.ts` ҳамон ду файлро мехонад
// ва ҳар сатри ин ҷадвалро бо онҳо муқоиса мекунад. Яъне «рӯйхати тахминӣ»
// ғайриимкон аст: роҳи иловашуда, тағйирёфта ё ҳазфшуда гейтро сурх мекунад.
//
// Доира низ дастӣ нест: он аз `required_scopes`-и ҳамон viewset меояд ва
// ҳамон тест онро месанҷад.

import { INTEGRATION_SCOPE_CODES } from "@buildhub/types";

/** Решаи сарҳади БЕРУНӢ — `config/urls.py`: `path("api/ext/v1/", …)`. */
export const EXT_API_BASE = "/api/ext/v1";

/** Сарлавҳаи аутентификатсия — `authentication/auth_backends.ApiKeyAuthentication.keyword`. */
export const EXT_AUTH_HEADER = "Authorization";
export const EXT_AUTH_SCHEME = "ApiKey";

/** Формати калид — `services_api_key.build_raw_key`. */
export const EXT_KEY_FORMAT = "bh_live_<prefix>.<secret>";
export const EXT_KEY_FORMAT_TEST = "bh_test_<prefix>.<secret>";

/** Сарлавҳаҳои ҳадди суръат — `integrations/mixins.RateLimitHeadersMixin`. */
export const RATE_LIMIT_HEADERS = ["RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset"] as const;

/** Сарлавҳаҳои таҳвили webhook — `integrations/signing.py`. */
export const WEBHOOK_HEADERS = {
  event: "X-BuildHub-Event",
  delivery: "X-BuildHub-Delivery",
  timestamp: "X-BuildHub-Timestamp",
  signature: "X-BuildHub-Signature",
} as const;

/** Версияи схемаи имзо ва тирезаи қабул — `signing.SIGNATURE_VERSION`/`DEFAULT_TOLERANCE_SECONDS`. */
export const WEBHOOK_SIGNATURE_VERSION = "v1";
export const WEBHOOK_TOLERANCE_SECONDS = 300;

/** Пагинатсия — `pagination_ext.ExtCursorPagination`. */
export const EXT_PAGE_SIZE_PARAM = "limit";
export const EXT_CURSOR_PARAM = "cursor";
export const EXT_DEFAULT_PAGE_SIZE = 50;
export const EXT_MAX_PAGE_SIZE = 200;

/** Филтри синхронизатсияи инкременталӣ — `filters_ext.ExtBaseFilter`. */
export const EXT_UPDATED_SINCE_PARAM = "updated_since";

export type ExtMethod = "GET" | "POST" | "PATCH";

export interface ExtEndpoint {
  /** Роҳ БЕ реша ва ҲАМЕША бо `/` дар охир. */
  path: string;
  methods: readonly ExtMethod[];
  /** Коди доира аз `required_scopes`-и viewset. */
  scope: string;
  /** Оё ин роҳ шакли `{id}` дорад (ресурси ягона). */
  detail: boolean;
}

/**
 * Ҳамаи ресурсҳои сарҳади берунӣ бо тартиби эълони backend.
 *
 * Роҳҳои `router.register(...)` ҳам рӯйхат ва ҳам тафсилот медиҳанд, бинобар
 * ин ҳар яке ду сатр дорад — маҳз ҳамин чизе, ки мизоҷ дар ҳуҷҷат мебинад.
 */
export const EXT_ENDPOINTS: readonly ExtEndpoint[] = [
  // --- urls_ext.py (router) ---
  { path: "/projects/", methods: ["GET"], scope: "projects.read", detail: false },
  { path: "/projects/{id}/", methods: ["GET"], scope: "projects.read", detail: true },
  { path: "/buildings/", methods: ["GET"], scope: "properties.read", detail: false },
  { path: "/buildings/{id}/", methods: ["GET"], scope: "properties.read", detail: true },
  { path: "/units/", methods: ["GET"], scope: "properties.read", detail: false },
  { path: "/units/{id}/", methods: ["GET"], scope: "properties.read", detail: true },
  // ЯГОНА ресурси НАВИШТ: `crm.write` барои `POST`/`PATCH`, `crm.read` барои `GET`.
  { path: "/crm/leads/", methods: ["GET", "POST"], scope: "crm.write", detail: false },
  { path: "/crm/leads/{id}/", methods: ["GET", "PATCH"], scope: "crm.write", detail: true },
  { path: "/crm/deals/", methods: ["GET"], scope: "crm.read", detail: false },
  { path: "/crm/deals/{id}/", methods: ["GET"], scope: "crm.read", detail: true },
  { path: "/crm/contacts/", methods: ["GET"], scope: "crm.read", detail: false },
  { path: "/crm/contacts/{id}/", methods: ["GET"], scope: "crm.read", detail: true },
  { path: "/customers/", methods: ["GET"], scope: "customers.read", detail: false },
  { path: "/customers/{id}/", methods: ["GET"], scope: "customers.read", detail: true },

  // --- urls_ext_ops.py (роҳҳои ОШКОР) ---
  { path: "/construction/tasks/", methods: ["GET"], scope: "construction.read", detail: false },
  {
    path: "/construction/tasks/{id}/",
    methods: ["GET"],
    scope: "construction.read",
    detail: true,
  },
  { path: "/construction/progress/", methods: ["GET"], scope: "construction.read", detail: false },
  { path: "/procurement/orders/", methods: ["GET"], scope: "procurement.read", detail: false },
  { path: "/procurement/orders/{id}/", methods: ["GET"], scope: "procurement.read", detail: true },
  { path: "/procurement/suppliers/", methods: ["GET"], scope: "procurement.read", detail: false },
  { path: "/warehouse/stock/", methods: ["GET"], scope: "warehouse.read", detail: false },
  { path: "/warehouse/movements/", methods: ["GET"], scope: "warehouse.read", detail: false },
  { path: "/finance/invoices/", methods: ["GET"], scope: "finance.read", detail: false },
  { path: "/finance/invoices/{id}/", methods: ["GET"], scope: "finance.read", detail: true },
  { path: "/finance/payments/", methods: ["GET"], scope: "finance.read", detail: false },
  { path: "/workforce/employees/", methods: ["GET"], scope: "workforce.read", detail: false },
  { path: "/workforce/employees/{id}/", methods: ["GET"], scope: "workforce.read", detail: true },
  { path: "/workforce/attendance/", methods: ["GET"], scope: "workforce.read", detail: false },
];

/**
 * Санҷиши мустақими «доираи бегона» дар лаҳзаи ворид шудани модул.
 *
 * Хатои имло дар `scope` ҷадвали ҳуҷҷатро бо коди мавҷуднабуда чоп мекард ва
 * мизоҷ калиди нодуруст месохт. Ин ҷо он фавран ошкор мешавад — тест ҳам ҳаст,
 * вале хатои import-и барвақт арзонтар аст.
 */
const KNOWN_SCOPES = new Set<string>(INTEGRATION_SCOPE_CODES);
for (const endpoint of EXT_ENDPOINTS) {
  if (!KNOWN_SCOPES.has(endpoint.scope)) {
    throw new Error(`docs-data: доираи ношинос «${endpoint.scope}» дар ${endpoint.path}`);
  }
}

// =============================================================================
// Порчаҳои код
// =============================================================================
//
// Ҳар порча ҳамон формулаеро мегӯяд, ки `signing.compute_signature` иҷро
// мекунад: `hmac_sha256(secret, f"{timestamp}.{raw_body}")`. Ҳар се қадам
// (байтҳои хом, тирезаи вақт, муқоисаи вақти доимӣ) дар код ҲАСТАНД, зеро
// маҳз ин порчаро мизоҷон нусхабардорӣ мекунанд — намунаи бе `compare_digest`
// нисфи интегратсияҳоро ба ҳамлаи вақт мекушод.

export const PYTHON_VERIFY_SAMPLE = `import hashlib
import hmac
import time

TOLERANCE_SECONDS = ${WEBHOOK_TOLERANCE_SECONDS}


def verify(secret: str, raw_body: bytes, timestamp: str, signature: str) -> bool:
    try:
        moment = int(timestamp)
    except (TypeError, ValueError):
        return False

    if abs(int(time.time()) - moment) > TOLERANCE_SECONDS:
        return False

    payload = f"{moment}.".encode("ascii") + raw_body
    digest = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    expected = "${WEBHOOK_SIGNATURE_VERSION}=" + digest
    return hmac.compare_digest(expected, signature)


# Flask/Django: раками ХОМ гиред, на dict-и парсшуда.
#   raw_body = request.get_data()          # Flask
#   raw_body = request.body                # Django
# verify(secret, raw_body,
#        request.headers["${WEBHOOK_HEADERS.timestamp}"],
#        request.headers["${WEBHOOK_HEADERS.signature}"])`;

export const NODE_VERIFY_SAMPLE = `import crypto from "node:crypto";

const TOLERANCE_SECONDS = ${WEBHOOK_TOLERANCE_SECONDS};

export function verify(secret, rawBody, timestamp, signature) {
  const moment = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(moment)) return false;

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - moment) > TOLERANCE_SECONDS) return false;

  const payload = Buffer.concat([Buffer.from(\`\${moment}.\`, "ascii"), rawBody]);
  const digest = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const expected = Buffer.from("${WEBHOOK_SIGNATURE_VERSION}=" + digest);
  const received = Buffer.from(signature ?? "");

  // Дарозии гуногун -> timingSafeEqual мепартояд, бинобар ин аввал санҷед.
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(expected, received);
}

// Express: баданро ХОМ гиред, вагарна имзо мешиканад.
//   app.post("/hook", express.raw({ type: "application/json" }), (req, res) => {
//     const ok = verify(secret, req.body,
//       req.header("${WEBHOOK_HEADERS.timestamp}"),
//       req.header("${WEBHOOK_HEADERS.signature}"));
//     res.sendStatus(ok ? 200 : 400);
//   });`;

/** Намунаи кашиши инкременталӣ — бе сирри воқеӣ. */
export const CURL_SYNC_SAMPLE = `curl -sS "${EXT_API_BASE}/crm/leads/?${EXT_UPDATED_SINCE_PARAM}=2026-08-01T00:00:00Z&${EXT_PAGE_SIZE_PARAM}=${EXT_DEFAULT_PAGE_SIZE}" \\
  -H "${EXT_AUTH_HEADER}: ${EXT_AUTH_SCHEME} <your-key>" \\
  -H "Accept: application/json"`;
