// Сарҳади ОММАВИИ «бекор кардани обуна» — ягона роҳи БЕ auth-и ин домен.
//
// *** ЧАРО ИН ФАЙЛ АЗ КЛАССИ `ApiClient` ҶУДОСТ ***
//
// Ҳар методи `ApiClient` се чизро мебарад, ки ин ҷо ЗАРАРОВАРАНД: токени
// ҷории дастрасӣ, сарлавҳаи `X-Company-ID` ва занҷири `refresh`-и 401. Саҳифаи
// бекоркунӣ бошад аз мактуб кушода мешавад ва аксар вақт дар браузере, ки
// умуман ҳисоби BuildHub надорад — ё бадтараш, дар браузери корманде, ки бо
// ҳисоби ДИГАР даромадааст. Фиристодани токени ӯ ба сарҳади оммавӣ дар беҳтарин
// ҳолат бефоида, дар бадтарин ҳолат сессияи ӯро дар 401 мекушт (ҳамон далели
// `rawPublic` дар `packages/api-client/src/index.ts`).
//
// Аз ин рӯ ин ду функсия `fetch`-и оддиро истифода мебаранд ва ҳеҷ сарлавҳаи
// ҳувият намефиристанд. Онҳо `ApiClient`-ро талаб намекунанд — саҳифаи оммавӣ
// метавонад пеш аз ҳар provider кор кунад.

import type { MarketingUnsubscribeStatus } from "@buildhub/types";
import { NOTIFICATION_UNSUBSCRIBE_PATH } from "./http";

/**
 * Асоси API — ҳамон қимате, ки `ApiClient` мехонад.
 *
 * Такрор шудааст, на import: `packages/api-client/src/index.ts` онро ҳамчун
 * `const BASE`-и МАҲАЛЛӢ эълон мекунад ва содир намекунад. Ҷудо кардани он ба
 * файли сеюм тағйири решаро талаб мекард; ин функсия ҳамон ду сатрро ошкоро
 * такрор мекунад ва тести contract ҳарду шаклро месанҷад.
 */
export function unsubscribeApiBase(): string {
  return (
    (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE_URL) ||
    "http://localhost:8000/api/v1"
  );
}

async function readStatus(
  response: Response,
): Promise<MarketingUnsubscribeStatus> {
  // Ҳар ҷавоби ғайри-JSON (proxy, саҳифаи хатои nginx) ҳамчун «токен кор
  // намекунад» хонда мешавад — саҳифа ҳеҷ гоҳ бо истиснои хом намемонад.
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const data = (payload ?? {}) as Partial<MarketingUnsubscribeStatus>;
  return {
    valid: response.ok && data.valid === true,
    unsubscribed: data.unsubscribed === true,
  };
}

/**
 * `GET /api/v1/notifications/unsubscribe/?token=…` — ТАНҲО тасдиқ.
 *
 * *** ЧАРО `GET` ҲЕҶ ЧИЗРО ТАҒЙИР НАМЕДИҲАД ***
 * Сканери зиддивируси почта ва пешбор кардани истинод дар мизоҷи почта ҳар
 * `GET`-ро худ ба худ мекушоянд. Агар он бекор мекард, обунаи одам бе хости ӯ
 * қатъ мешуд — маҳз он ҳолате, ки шикояти «ман ҳеҷ чиз назадам» медиҳад.
 */
export async function confirmMarketingUnsubscribe(
  token: string,
): Promise<MarketingUnsubscribeStatus> {
  const query = `?token=${encodeURIComponent(token)}`;
  const response = await fetch(
    `${unsubscribeApiBase()}${NOTIFICATION_UNSUBSCRIBE_PATH}${query}`,
    {
      headers: { "Content-Type": "application/json" },
    },
  );
  return readStatus(response);
}

/**
 * `POST /api/v1/notifications/unsubscribe/` — амали ВОҚЕӢ, идемпотент.
 *
 * Такрори дархост бехатар аст: `unsubscribed_at` танҳо як бор гузошта мешавад
 * ва санаи аслӣ нигоҳ дошта мешавад.
 */
export async function marketingUnsubscribe(
  token: string,
): Promise<MarketingUnsubscribeStatus> {
  const response = await fetch(
    `${unsubscribeApiBase()}${NOTIFICATION_UNSUBSCRIBE_PATH}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    },
  );
  return readStatus(response);
}
