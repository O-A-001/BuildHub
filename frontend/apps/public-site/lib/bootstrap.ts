// Fetch-и серверии bootstrap (қарордод §7): `next.revalidate = 60`, бе auth.
//
// Калиди кэши fetch-и Next аз URL ва options (аз ҷумла сарлавҳаҳо) сохта
// мешавад, пас tenant-ҳои гуногун (сарлавҳаи slug/host-и гуногун) ҳеҷ гоҳ
// кэши якдигарро намегиранд.

import { headers } from "next/headers";

import { publicGet } from "./publicApi";
import {
  PUBLIC_PREFIX_HEADER,
  PUBLIC_SLUG_HEADER,
  normalizeHost,
  parseBaseDomains,
} from "./tenant";
import { isSiteBootstrap, type SiteBootstrap } from "./types";

/** Revalidate-и қарордод: 60 сония. */
export const BOOTSTRAP_REVALIDATE_SECONDS = 60;

/** Контексти дархости ҷорӣ, ки аз middleware/host меояд. */
export interface PublicRequestContext {
  /** Slug-и tenant, ки middleware муайян кардааст (ё null). */
  slug: string | null;
  /** Префикси роҳ (`/c/<slug>`) барои сохтани истинодҳо. */
  prefix: string;
  /** Host-и аслии дархост (барои canonical/hreflang). */
  host: string | null;
  /** Origin-и оммавӣ барои URL-ҳои мутлақ (canonical, sitemap). */
  origin: string;
}

/**
 * Host-и ЭЪТИМОДНОКИ дархост.
 *
 * ЧАРО ИН ФУНКСИЯ ВУҶУД ДОРАД: `X-Forwarded-Host` сарлавҳаи ОДДИИ дархост аст
 * — nginx-и мо (`infrastructure/nginx/nginx.conf`) онро на мегузорад ва на
 * пок мекунад, пас ҳар меҳмон метавонад онро худаш фиристад. То ин ҷо маҳз
 * ҳамон қимат ба `origin` мерафт, ва як дархости оддӣ
 *
 *     curl -H 'X-Forwarded-Host: evil.tld' http://demo.localhost/tg
 *
 * саҳифаро бо `<link rel="canonical" href="http://evil.tld/tg">`,
 * ҳамон hreflang, ҳамон `og:url` ва ҳамон `@id`-и JSON-LD бармегардонд —
 * заҳролудкунии каноникӣ. Дар омехта бо cache (Next Data Cache ё CDN) ин
 * ҳолат на ба як дархост, балки ба ҳамаи меҳмонон мерасид. Ҳамин қимат ба
 * `resolutionHeaders` низ мерафт, яъне ба backend ҳамчун host-и tenant.
 *
 * ҚОИДА: сарлавҳаи `Host`-ро nginx худаш мегузорад (`proxy_set_header Host
 * $host`) — ин ЯГОНА манбаи эътимоднок аст. `X-Forwarded-Host` танҳо вақте
 * қабул мешавад, ки он бо ҳамон host мувофиқ ояд ё зерсоҳаи яке аз
 * `PUBLIC_BASE_DOMAINS` бошад (муҳити CDN-и худӣ). Ҳар қимати дигар ПАРТОФТА
 * мешавад ва host-и воқеӣ ба кор меравад — на хато, чунки саҳифа бояд кор
 * кунад, вале бо шахсияти ДУРУСТИ худ.
 */
export function trustedHost(
  forwarded: string | null | undefined,
  direct: string | null | undefined,
): string | null {
  const trusted = normalizeHost(direct);
  const candidate = normalizeHost(forwarded);
  if (candidate === null) return trusted;
  if (candidate === trusted) return trusted;
  const baseDomains = parseBaseDomains(process.env.PUBLIC_BASE_DOMAINS);
  const allowed = baseDomains.some(
    (base) => candidate === base || candidate.endsWith(`.${base}`),
  );
  return allowed ? candidate : trusted;
}

/** Контекстро аз сарлавҳаҳои дархости ҷорӣ мехонад (танҳо сервер). */
export async function publicRequestContext(): Promise<PublicRequestContext> {
  const requestHeaders = await headers();
  const slug = requestHeaders.get(PUBLIC_SLUG_HEADER);
  const prefix = requestHeaders.get(PUBLIC_PREFIX_HEADER) ?? "";
  const host = trustedHost(
    requestHeaders.get("x-forwarded-host"),
    requestHeaders.get("host"),
  );
  // `x-forwarded-proto`-ро nginx ҲАМЕША мегузорад (`$scheme`), пас он
  // эътимоднок аст; вале қимати ғайричашмдошт ба URL-и вайрон меовард,
  // бинобар ин allowlist-и ду схема.
  const rawProto = (requestHeaders.get("x-forwarded-proto") ?? "http").trim().toLowerCase();
  const proto = rawProto === "https" ? "https" : "http";
  const origin = host ? `${proto}://${host}` : "";
  return { slug: slug && slug !== "" ? slug : null, prefix, host, origin };
}

/** Сарлавҳаҳое, ки resolution-и backend-ро мегиронанд. */
export function resolutionHeaders(
  context: PublicRequestContext,
): Record<string, string> {
  const headerMap: Record<string, string> = {};
  if (context.slug) headerMap["X-Public-Site-Slug"] = context.slug;
  // Host-и аслӣ ба backend тавассути X-Forwarded-Host мерасад (TRUSTED_PROXY):
  // барои custom domain ва зерсоҳа resolution маҳз ҳаминро мехоҳад.
  if (context.host) headerMap["X-Forwarded-Host"] = context.host;
  return headerMap;
}

/**
 * Bootstrap-и сайти ҷорӣ ё `null` (tenant ёфт нашуд / нашр нашуда / хомӯш).
 *
 * Барои БОЗДИДКУНАНДА `null` ҳамеша як маъно дорад — экрани «сайт дастрас
 * нест». Фарқи сабабҳоро ба омма нишон додан лозим нест ва хатарнок аст.
 *
 * *** ЧАРО САБАБ БА ЛОГ МЕРАВАД ***
 *
 * То ин ҷо ин ҷо танҳо `if (!result.ok) return null` буд, ва docstring
 * мегуфт «backend ҳамаашро 404 бармегардонад». Ин НОДУРУСТ буд: `400`,
 * `500` ва хатои шабака ҳамон роҳро мерафтанд.
 *
 * 【ЧЕНИ ВОҚЕӢ дар стеки production-монанд】`DJANGO_ALLOWED_HOSTS` номи
 * дохилии `backend`-ро надошт, ва SSR ин ҷавобро мегирифт:
 *
 *     GET http://backend:8000/api/public/v1/site/bootstrap/
 *     -> 400 DisallowedHost: Invalid HTTP_HOST header: 'backend:8000'
 *
 * Ширкат 17 хонаро нашр карда буд ва `/api/public/v1/apartments/`
 * `count=17` медод, вале `/c/<slug>/tg` ба харидор «Сайт ҳоло дастрас нест»
 * мегуфт. Оператор ҳеҷ роҳе надошт, ки «ман нашр накардаам»-ро аз «backend
 * моро рад кард» фарқ кунад — ин ҳолат 40 дақиқа ташхис карда шуд.
 *
 * `404` ҳолати МУНТАЗИРА аст (сайт нашр нашудааст) ва хомӯш мемонад. Ҳар
 * чизи дигар нуқсони КОНФИГУРАТСИЯ ё БУЗУРГ аст ва бояд дар логи сервер
 * дида шавад.
 */
export async function fetchBootstrap(): Promise<SiteBootstrap | null> {
  const context = await publicRequestContext();
  if (!context.slug && !context.host) return null;
  const result = await publicGet<unknown>("/site/bootstrap/", {
    headers: resolutionHeaders(context),
    revalidate: BOOTSTRAP_REVALIDATE_SECONDS,
  });
  if (!result.ok) {
    if (result.error.status !== 404) {
      console.error("public-site: bootstrap rejected by the API", {
        status: result.error.status,
        code: result.error.code,
        message: result.error.message,
        slug: context.slug ?? null,
        host: context.host ?? null,
      });
    }
    return null;
  }
  return isSiteBootstrap(result.data) ? result.data : null;
}

/** Fetch-и хом барои robots/sitemap бо ҳамон resolution ва кэш. */
export async function fetchSiteResource<T>(path: string): Promise<T | null> {
  const context = await publicRequestContext();
  if (!context.slug && !context.host) return null;
  const result = await publicGet<T>(path, {
    headers: resolutionHeaders(context),
    noStore: true,
  });
  return result.ok ? result.data : null;
}
