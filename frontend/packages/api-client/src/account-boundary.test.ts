/// <reference types="vite/client" />
//
// Сарҳадҳои ҲИСОБ, ки то Phase 19 дар `packages/api-client` УМУМАН набуданд.
//
// *** ЧАРО ИН ФАЙЛ ҶУДОСТ ***
//
// Тестҳои САҲИФА (`apps/dashboard/app/features/saas/__tests__`) мизоҷро дубл
// мекунанд — маҳз барои он, ки саҳифаро аз шабака ҷудо кунанд. Аз ин рӯ онҳо
// набудани худи МЕТОДРО ҳеҷ гоҳ нишон намедиҳанд: дубли тест ҳамеша сабз аст.
// Ин ҷо `ApiClient`-и ВОҚЕӢ бо `fetch`-и дубл кор мекунад, яъне се савол
// ҷавоб мегиранд, ки ҳеҷ ҷои дигар онҳоро намепурсад:
//
//   1. оё метод УМУМАН вуҷуд дорад (`invitations/accept/`, `2fa/*`,
//      `password/reset/*`, `password/change/`, `logout-all/`);
//   2. оё он ба РОҲИ дурусти `urls.py` меравад;
//   3. оё он сарҳади ОММАВИРО ҳамчун оммавӣ мешуморад — яъне `Authorization`
//      НАМЕФИРИСТАД ва `Idempotency-Key`-и ҲАТМИРО мефиристад.
//
// Саволи сеюм маҳз ҳамон ҷоест, ки хатои хомӯш зиндагӣ мекунад: дархости
// қабули даъват аксаран дар браузере кушода мешавад, ки дар он касе аллакай
// воридшуда аст, ва фиристодани токени ӯ ҳам сирри бефоида паҳн мекард, ҳам
// дар 401 занҷири refresh-ро оғоз мекард, ки сессияи ӯро мекушт.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "./index";

interface Call {
  url: string;
  init?: RequestInit;
}

const calls: Call[] = [];

/**
 * Сарлавҳаи дархости №`index` — ё ПАРТОФТАНИ хато, агар он дархост НАБОШАД.
 *
 * *** ЧАРО ХАТО, НА `null` ***
 * Шакли пешин `calls[index]?.init?.headers`-ро мегирифт ва барои даъвати
 * МАВҶУДНАБУДА оромона `null` бармегардонд. Дар натиҷа тести «токени
 * сессияро НАМЕФИРИСТАД» ҳатто вақте сабз мемонд, ки `calls` ХОЛӢ буд —
 * яъне агар метод умуман ҳеҷ дархост намефиристод (ё партофта мешуд), гейт
 * инро «сарлавҳа нест, аъло» мехонд. Ҳамон сабзии дурӯғе, ки ин файл маҳз
 * барои гирифтани он навишта шудааст.
 *
 * Ҳамин мантиқ ба `headers`-и ғайри-`Headers` низ дахл дорад: агар мизоҷ
 * рӯзе объекти оддӣ мефиристод, `instanceof` дурӯғ мешуд ва ҳар санҷиши
 * `toBeNull()` бемаъно мегашт.
 */
function headerOf(index: number, name: string): string | null {
  const call = calls[index];
  if (call === undefined) {
    throw new Error(
      `Дархости №${index} УМУМАН фиристода нашуд (ҳамагӣ ${calls.length} дархост).`
    );
  }
  const headers = call.init?.headers;
  if (!(headers instanceof Headers)) {
    throw new Error(`Дархости №${index} сарлавҳаҳои \`Headers\` надорад.`);
  }
  return headers.get(name);
}

function bodyOf(index: number): Record<string, unknown> {
  return JSON.parse(String(calls[index]?.init?.body ?? "{}")) as Record<string, unknown>;
}

beforeEach(() => {
  calls.length = 0;
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as unknown as typeof fetch;
});

const client = new ApiClient({
  getTokens: () => ({ access: "tok", refresh: null }),
  setTokens: () => {},
  companyId: () => "c1",
});

describe("қабули даъват — сарҳади ОММАВӢ", () => {
  it("ба `/invitations/accept/` меравад ва `Idempotency-Key` мебарад", async () => {
    await client.saas.members.accept({ token: "raw-1", first_name: "Аҳмад" }, "acc-key-1");

    expect(calls[0]?.url).toContain("/invitations/accept/");
    expect(calls[0]?.init?.method).toBe("POST");
    // `@idempotent("invitation_accept")` бе `required=False` аст: бе сарлавҳа
    // сервер ФАВРАН 400 `idempotency_key_missing` медиҳад.
    expect(headerOf(0, "Idempotency-Key")).toBe("acc-key-1");
    expect(bodyOf(0).token).toBe("raw-1");
  });

  it("токени сессияро НАМЕФИРИСТАД ва `X-Company-ID` намегузорад", async () => {
    await client.saas.members.accept({ token: "raw-2" }, "acc-key-2");

    // ПЕШ аз санҷиши сарлавҳа: дархост ВОҚЕАН рух дод ва ба роҳи дуруст
    // рафт. Бе ин лангар «сарлавҳа нест» ва «дархост нест» як хел менамуд.
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toContain("/invitations/accept/");

    // `InvitationAcceptView.authentication_classes = []` — токен ин ҷо
    // хонда намешавад, вале фиристодани он сирри бефоида паҳн мекунад, ва
    // 401-и он занҷири refresh-ро оғоз мекард.
    expect(headerOf(0, "Authorization")).toBeNull();
    // Дар лаҳзаи қабул ҳеҷ ширкати интихобшуда вуҷуд надорад.
    expect(headerOf(0, "X-Company-ID")).toBeNull();
  });
});

describe("барқарорсозии парол — сарҳади ОММАВӢ", () => {
  it("дархост ба `/auth/password/reset/` меравад, бе `Authorization`", async () => {
    await client.requestPasswordReset("staff@example.com");

    expect(calls[0]?.url).toContain("/auth/password/reset/");
    expect(bodyOf(0).email).toBe("staff@example.com");
    expect(headerOf(0, "Authorization")).toBeNull();
  });

  it("тасдиқ `cid`+`token`-ро дар ном ҳои backend мефиристад", async () => {
    await client.confirmPasswordReset("ch-1", "tok-1", "N3w-Str0ng-Passw0rd!");

    expect(calls[0]?.url).toContain("/auth/password/reset/confirm/");
    // Номҳо маҳз ҳамонанд, ки `PasswordResetConfirmSerializer` эълон мекунад.
    expect(bodyOf(0)).toEqual({
      challenge_id: "ch-1",
      token: "tok-1",
      new_password: "N3w-Str0ng-Passw0rd!",
    });
    expect(headerOf(0, "Authorization")).toBeNull();
  });
});

describe("2FA (TOTP) — сарҳади КОРБАРИ ВОРИДШУДА", () => {
  it("насби АВВАЛИН баданро БЕ парол мефиристад", async () => {
    await client.setupTotp();

    expect(calls[0]?.url).toContain("/auth/2fa/setup/");
    // Сатри холӣ ба `check_password("")` мерафт ва насби аввалинро бе ҳеҷ
    // сабаб рад мекунонд — аз ин рӯ калид умуман набояд бошад.
    expect(bodyOf(0)).toEqual({});
    expect(headerOf(0, "Authorization")).toBe("Bearer tok");
  });

  it("иваз кардани дастгоҳи фаъол паролро мебарад", async () => {
    await client.setupTotp("Str0ng-Passw0rd!");
    expect(bodyOf(0)).toEqual({ password: "Str0ng-Passw0rd!" });
  });

  it("тасдиқ ва хомӯш кардан ба роҳҳои `urls.py` мераванд", async () => {
    await client.confirmTotp("123456");
    await client.disableTotp("Str0ng-Passw0rd!");

    expect(calls[0]?.url).toContain("/auth/2fa/confirm/");
    expect(bodyOf(0)).toEqual({ code: "123456" });
    expect(calls[1]?.url).toContain("/auth/2fa/disable/");
    expect(bodyOf(1)).toEqual({ password: "Str0ng-Passw0rd!" });
  });
});

describe("пароли ҳисоб ва сессияҳо", () => {
  it("иваз кардани парол ба `/auth/password/change/` меравад", async () => {
    await client.changePassword("Old-Passw0rd!", "N3w-Str0ng-Passw0rd!");

    expect(calls[0]?.url).toContain("/auth/password/change/");
    expect(bodyOf(0)).toEqual({
      old_password: "Old-Passw0rd!",
      new_password: "N3w-Str0ng-Passw0rd!",
    });
  });

  it("`logout-all/` вуҷуд дорад ва `POST` мефиристад", async () => {
    await client.logoutAll();

    expect(calls[0]?.url).toContain("/auth/logout-all/");
    expect(calls[0]?.init?.method).toBe("POST");
  });
});
