// Fetch-и типдори Public API — БЕ auth, БЕ api-client-и дохилӣ (қарордод §7).
//
// Асос: `NEXT_PUBLIC_API_BASE_URL` (масалан `http://localhost:8081/api/v1`) —
// аз он танҳо ORIGIN гирифта мешавад ва роҳи `/api/public/v1` часпонда
// мешавад. Агар env мутлақ набошад ё тамоман набошад:
//   * дар браузер — роҳи нисбии `/api/public/v1` (nginx same-origin);
//   * дар сервер — фолбэки dev `http://localhost:8081` (fetch-и Node роҳи
//     нисбиро қабул намекунад).

const PUBLIC_API_PATH = "/api/public/v1";
const DEV_SERVER_ORIGIN = "http://localhost:8081";

/** Асоси Public API барои муҳити ҷорӣ (бе слэши охир). */
export function publicApiBase(): string {
  // Fetch-и серверӣ дар дохили контейнер: `localhost:8081` он ҷо дастнорас
  // аст, бинобар ин origin-и дохилӣ аз env-и runtime меояд (масалан
  // `http://backend:8000`). Ин var ҚАСДАН NEXT_PUBLIC_ нест: Next онро дар
  // build inline намекунад ва compose метавонад дар runtime танзим кунад;
  // ба bundle-и браузер ҳеҷ гоҳ намерасад.
  if (typeof window === "undefined" && typeof process !== "undefined") {
    const serverOrigin = process.env.PUBLIC_SITE_SERVER_API_ORIGIN;
    if (serverOrigin) {
      try {
        return `${new URL(serverOrigin).origin}${PUBLIC_API_PATH}`;
      } catch {
        // қимати вайрон — ба мантиқи умумӣ мегузарем, хато пинҳон намешавад:
        // fetch ба фолбэк меравад ва дар ҳолати дастнорасӣ ошкоро {ok:false}
      }
    }
  }
  const configured =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_API_BASE_URL : undefined;
  if (configured) {
    try {
      return `${new URL(configured).origin}${PUBLIC_API_PATH}`;
    } catch {
      // қимати нисбӣ (масалан `/api/v1`) — ба origin-и худӣ такя мекунем
    }
  }
  const isServer = typeof window === "undefined";
  return isServer ? `${DEV_SERVER_ORIGIN}${PUBLIC_API_PATH}` : PUBLIC_API_PATH;
}

/** Лифофаи хатои backend: `{error: {code, message, details, request_id}}`. */
export interface PublicApiError {
  code: string;
  message: string;
  status: number;
}

export type PublicApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: PublicApiError };

interface PublicGetOptions {
  /** Сарлавҳаҳои иловагӣ (масалан X-Public-Site-Slug аз сервер). */
  headers?: Record<string, string>;
  /** Танзими кэши Next барои fetch-и серверӣ. */
  revalidate?: number;
  /** Disable every fetch cache (required for signed draft previews). */
  noStore?: boolean;
}

/**
 * GET-и оддии типдор ба Public API.
 *
 * Ҳеҷ гоҳ exception намепартояд: хатои шабака/HTTP ҳамчун
 * `{ok:false, error}` бармегардад, то қабати боло ҳолати «дастнорас»-ро
 * ошкоро идора кунад ва хато пинҳон нашавад.
 */
export async function publicGet<T>(
  path: string,
  options: PublicGetOptions = {}
): Promise<PublicApiResult<T>> {
  const init: RequestInit & { next?: { revalidate: number } } = {
    method: "GET",
    headers: { Accept: "application/json", ...options.headers },
  };
  if (options.noStore) init.cache = "no-store";
  else if (options.revalidate !== undefined) init.next = { revalidate: options.revalidate };

  let response: Response;
  try {
    response = await fetch(`${publicApiBase()}${path}`, init);
  } catch {
    return { ok: false, error: { code: "network_error", message: "network error", status: 0 } };
  }

  if (!response.ok) {
    let code = "internal_error";
    let message = response.statusText;
    try {
      const body = (await response.json()) as { error?: { code?: string; message?: string } };
      if (typeof body?.error?.code === "string") code = body.error.code;
      if (typeof body?.error?.message === "string") message = body.error.message;
    } catch {
      // ҷавоби ғайри-JSON — кодҳои пешфарз мемонанд
    }
    return { ok: false, error: { code, message, status: response.status } };
  }

  try {
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, error: { code: "parse_error", message: "invalid JSON", status: 200 } };
  }
}
