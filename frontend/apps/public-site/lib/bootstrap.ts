// Fetch-и серверии bootstrap (қарордод §7): `next.revalidate = 60`, бе auth.
//
// Калиди кэши fetch-и Next аз URL ва options (аз ҷумла сарлавҳаҳо) сохта
// мешавад, пас tenant-ҳои гуногун (сарлавҳаи slug/host-и гуногун) ҳеҷ гоҳ
// кэши якдигарро намегиранд.

import { headers } from "next/headers";

import { publicGet } from "./publicApi";
import { PUBLIC_PREFIX_HEADER, PUBLIC_SLUG_HEADER, normalizeHost } from "./tenant";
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

/** Контекстро аз сарлавҳаҳои дархости ҷорӣ мехонад (танҳо сервер). */
export async function publicRequestContext(): Promise<PublicRequestContext> {
  const requestHeaders = await headers();
  const slug = requestHeaders.get(PUBLIC_SLUG_HEADER);
  const prefix = requestHeaders.get(PUBLIC_PREFIX_HEADER) ?? "";
  const rawHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const host = normalizeHost(rawHost);
  const proto = requestHeaders.get("x-forwarded-proto") ?? "http";
  const origin = host ? `${proto}://${rawHost?.trim().toLowerCase() ?? host}` : "";
  return { slug: slug && slug !== "" ? slug : null, prefix, host, origin };
}

/** Сарлавҳаҳое, ки resolution-и backend-ро мегиронанд. */
export function resolutionHeaders(context: PublicRequestContext): Record<string, string> {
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
 * `null` маънои экрани «сайт дастнорас»-ро дорад; фарқи сабабҳо барои корбари
 * беруна муҳим нест ва backend ҳамаашро 404 бармегардонад.
 */
export async function fetchBootstrap(): Promise<SiteBootstrap | null> {
  const context = await publicRequestContext();
  if (!context.slug && !context.host) return null;
  const result = await publicGet<unknown>("/site/bootstrap/", {
    headers: resolutionHeaders(context),
    revalidate: BOOTSTRAP_REVALIDATE_SECONDS,
  });
  if (!result.ok) return null;
  return isSiteBootstrap(result.data) ? result.data : null;
}

/** Fetch-и хом барои robots/sitemap бо ҳамон resolution ва кэш. */
export async function fetchSiteResource<T>(path: string): Promise<T | null> {
  const context = await publicRequestContext();
  if (!context.slug && !context.host) return null;
  const result = await publicGet<T>(path, {
    headers: resolutionHeaders(context),
    revalidate: BOOTSTRAP_REVALIDATE_SECONDS,
  });
  return result.ok ? result.data : null;
}
