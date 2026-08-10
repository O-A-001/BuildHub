// ТЕСТИ ҚАРОРДОД (сабук): роҳҳои портали муштарӣ.
//
// Backend-и Phase 9 ҳанӯз нест, бинобар ин ин ҷо муқоисаи дуҷониба бо Python
// (мисли `workforce/__tests__/contract.test.ts`) имконнопазир аст. Ба ҷои он
// ҲАМИН тест қарордоди ФОРМАТИ роҳҳоро мебандад:
//
//   * ҳар роҳ маҳз аз `PORTAL_ROOT` сар мешавад — фаромӯшии префикс дархости
//     харидорро ба API-и КОРМАНДӢ мефиристод ва он ҷо 401/403-и норавшан
//     мегирифт;
//   * ҳар роҳ бо `/` тамом мешавад (`APPEND_SLASH`-и Django) — вагарна
//     Django 301 мекунад ва `POST` баданашро гум мекунад;
//   * рӯйхати методҳо ва роҳҳо ДАСТӢ навишта шудааст, на аз худи объект
//     сохта — вагарна тест ҳамеша сабз мемонд.
//
// Вақте ки блоки Phase 9-и backend пайдо шавад, ҳамин файл ба муқоисаи
// воқеӣ бо `urls_v1.py` васеъ карда мешавад.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { CUSTOMER_PORTAL_DOMAIN_ERROR_CODES } from "@buildhub/types";
import { REPO_ROOT } from "../../construction/__tests__/backendSource";
import { pythonEnumValues } from "../../finance/__tests__/backendSource";
import { PORTAL_ROOT, createCustomerPortalApi, type CustomerPortalHttp } from "../index";

/** Роҳҳои интизоршаванда, ДАСТӢ навишта — сарчашма: қарордоди W0-и Phase 9. */
const EXPECTED_PATHS = {
  login: "/portal/auth/login/",
  refresh: "/portal/auth/refresh/",
  logout: "/portal/auth/logout/",
  activate: "/portal/auth/activate/",
  me: "/portal/me/",
} as const;

interface Recorded {
  method: "get" | "post";
  path: string;
  body?: unknown;
}

function createRecorder(): { calls: Recorded[]; http: CustomerPortalHttp } {
  const calls: Recorded[] = [];
  const http: CustomerPortalHttp = {
    get: vi.fn(async (path: string) => {
      calls.push({ method: "get", path });
      return null as never;
    }),
    post: vi.fn(async (path: string, body?: unknown) => {
      calls.push({ method: "post", path, body });
      return null as never;
    }),
  };
  return { calls, http };
}

describe("customer portal API contract", () => {
  it("roots every path at /portal/", () => {
    expect(PORTAL_ROOT).toBe("/portal/");
    for (const path of Object.values(EXPECTED_PATHS)) {
      expect(path.startsWith(PORTAL_ROOT)).toBe(true);
      expect(path.endsWith("/")).toBe(true);
    }
  });

  it("exposes exactly the auth/me methods of wave W0", () => {
    const { http } = createRecorder();
    expect(Object.keys(createCustomerPortalApi(http)).sort()).toEqual(
      ["activate", "login", "logout", "me", "refresh"].sort()
    );
  });

  it("calls the declared path with the declared HTTP method", async () => {
    const { calls, http } = createRecorder();
    const api = createCustomerPortalApi(http);

    await api.login({ identifier: "+992900000000", password: "secret" });
    await api.refresh();
    await api.logout();
    await api.activate({ token: "tok", password: "secret" });
    await api.me();

    expect(calls).toEqual([
      {
        method: "post",
        path: EXPECTED_PATHS.login,
        body: { identifier: "+992900000000", password: "secret" },
      },
      { method: "post", path: EXPECTED_PATHS.refresh, body: {} },
      { method: "post", path: EXPECTED_PATHS.logout, body: {} },
      {
        method: "post",
        path: EXPECTED_PATHS.activate,
        body: { token: "tok", password: "secret" },
      },
      { method: "get", path: EXPECTED_PATHS.me, body: undefined },
    ]);
  });

  it("sends an empty body on refresh — the token lives in the HttpOnly cookie", async () => {
    const { calls, http } = createRecorder();
    await createCustomerPortalApi(http).refresh();
    expect(calls[0]?.body).toEqual({});
  });
});

describe("customer portal contract: кодҳои хато", () => {
  // Файли Python ҳамчун МАТН хонда мешавад (бе иҷро, бе Python) — ҳамон
  // услуби `workforce/__tests__/contract.test.ts`.
  const errorsPy = readFileSync(
    join(REPO_ROOT, "backend", "apps", "common", "api", "errors.py"),
    "utf8"
  );
  // Марзи ПОЁН ошкоро аст: агар баъдтар блоки Phase 10 илова шавад, ҳамин
  // ҷо ҳам марз гузошта шавад — вагарна кодҳои домени бегона ба натиҷа
  // медароянд (маҳз ҳамин ҳолат бо Phase 8 рух дод).
  const python = pythonEnumValues(
    errorsPy,
    "# --- Phase 9: customer portal",
    "# Default HTTP status per code"
  );

  it("блоки Phase 9-и `errors.py` маҳз ҳамин 32 кодро дорад", () => {
    expect(CUSTOMER_PORTAL_DOMAIN_ERROR_CODES).toHaveLength(32);
    expect(python).toEqual([...CUSTOMER_PORTAL_DOMAIN_ERROR_CODES]);
  });

  it("ҳар коди backend дар се забон матни худро дорад", () => {
    // Луғат ҳамчун МАТН хонда мешавад: ин ҷо `@buildhub/i18n` вобастагии
    // иҷроии `api-client` НЕСТ ва набояд шавад.
    const dictionary = readFileSync(
      join(REPO_ROOT, "frontend", "packages", "i18n", "src", "customerPortal", "errors.ts"),
      "utf8"
    );
    // Маҳз СЕ маротиба: tg, ru, en. Як маротиба маънои онро дорад, ки код
    // танҳо дар як забон илова шудааст ва parity шикастааст.
    const wrong = python.filter(
      (code) =>
        dictionary.split(`"customerPortal.errors.${code}"`).length - 1 !== 3
    );
    expect(wrong).toEqual([]);
  });
});
