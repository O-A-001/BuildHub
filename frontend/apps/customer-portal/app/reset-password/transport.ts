// Транспорти БЕ auth барои барқарорсозии парол (Phase 16).
//
// *** ЧАРО `ApiClient` ИН ҶО ИСТИФОДА НАМЕШАВАД ***
// Ҳамон далели `rawPublic()`-и худи `@buildhub/api-client`: ҳар дархости
// оддии он се коре мекунад, ки барои сарҳади бе auth зарароваранд —
//
// 1. `Authorization`-и токени ҷориро мебарад. Ду view-и барқарорсозӣ
//    `authentication_classes = []` доранд ва онро умуман намехонанд.
// 2. Дар 401 занҷири refresh-и худкорро оғоз мекунад. Саҳифаи барқарорсозӣ
//    маҳз он ҷоест, ки корбар МЕҲМОН аст ва 401 (истиноди нодуруст) ҳолати
//    ОДДИИ он: `doRefresh()` ноком мешавад ва `setTokens({access: null})`-и
//    он сессияи корбари ДИГАРРО дар ҳамон браузер мекушт.
// 3. `X-Company-ID`-и пешинаро мефиристад — дар лаҳзаи барқарорсозӣ ҳеҷ
//    ширкати интихобшуда вуҷуд надорад.
//
// `postPublicJson` дар `ApiClient` `private` аст ва танҳо ба seam-ҳои домении
// муайян дода шудааст; ин мавҷ ба `packages/api-client` даст намерасонад
// (ниг. «талабот аз оркестратор» дар ҳисобот). То он вақт ин 30 сатр ҳамон
// қарордоди хаторо иҷро мекунад: ҳар нокомӣ `ApiClientError` мешавад,
// бинобар ин `portalErrorKey()` ва матни i18n бетағйир кор мекунанд.
//
// *** ЧАРО РОҲ `/auth/…` АСТ, НА `/portal/auth/…` ***
// Вуруд ва refresh дар ду қабат ҷудоянд, зеро онҳо СЕССИЯ месозанд.
// Барқарорсозӣ ҳеҷ сессия намедиҳад ва ҳеҷ cookie намегузорад — он танҳо
// пароли ҳамон `accounts.User`-ро иваз мекунад, ки ҳам корманд, ҳам муштарӣ
// доранд. Механизми дуюм ин ҷо маънои қуттии дуюми токен ва ҷои дуюми хато
// мебуд.

import { ApiClientError } from "@buildhub/api-client";
import type { ApiError } from "@buildhub/types";

/** Ҳамон пешфарзи `@buildhub/api-client` — он `BASE`-и худро экспорт намекунад. */
const API_BASE =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE_URL) ||
  "http://localhost:8000/api/v1";

/** Роҳи дархости истиноди барқарорсозӣ. */
export const RESET_REQUEST_PATH = "/auth/password/reset/";
/** Роҳи гузоштани пароли нав. */
export const RESET_CONFIRM_PATH = "/auth/password/reset/confirm/";

/** Ҷавоби ҳарду endpoint — як майдони матнӣ. */
export interface DetailResponse {
  detail: string;
}

async function postPublic(path: string, body: unknown): Promise<DetailResponse> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text !== "") {
    try {
      parsed = JSON.parse(text);
    } catch {
      // Ҷавоби ғайри-JSON (саҳифаи хатои proxy, 502-и холӣ) низ бояд хатои
      // ТИПНОКи ҳамон қарордод шавад, на `SyntaxError`-и норавшан.
      throw new ApiClientError(response.status, {
        code: "internal_error",
        message: response.statusText,
        details: null,
        request_id: response.headers.get("X-Request-ID") ?? "",
      });
    }
  }

  if (!response.ok) {
    const envelope = parsed as { error?: ApiError } | null;
    throw new ApiClientError(
      response.status,
      envelope?.error ?? {
        code: "internal_error",
        message: response.statusText,
        details: null,
        request_id: response.headers.get("X-Request-ID") ?? "",
      }
    );
  }

  return (parsed ?? { detail: "" }) as DetailResponse;
}

/**
 * Дархости истиноди барқарорсозӣ.
 *
 * Ҷавоб ҳамеша якхела аст — ҳам барои почтаи мавҷуда, ҳам барои мавҷуднабуда.
 * Аз ин рӯ саҳифа набояд аз натиҷа хулосаи «ин почта ҳаст» барорад.
 */
export function requestPasswordReset(email: string): Promise<DetailResponse> {
  return postPublic(RESET_REQUEST_PATH, { email });
}

/** Гузоштани пароли нав бо `cid`+`token`-и истиноди почта. */
export function confirmPasswordReset(input: {
  challengeId: string;
  token: string;
  newPassword: string;
}): Promise<DetailResponse> {
  return postPublic(RESET_CONFIRM_PATH, {
    challenge_id: input.challengeId,
    token: input.token,
    new_password: input.newPassword,
  });
}
