// Ёварони СОФи муайянкунии tenant ва locale барои middleware ва layout.
//
// Мантиқи resolution-и ҲАҚИҚӢ дар backend аст (`apps/public_site/resolution.py`);
// ин ҷо танҳо қисми frontend-ии қарордод (§3, §7): аз host зерсоҳа ёфтан, аз
// роҳи `/c/<slug>` slug ҷудо кардан ва сегменти locale-ро шинохтан. Функсияҳо
// қасдан соф нигоҳ дошта шудаанд, то дар vitest бе Next тест шаванд.

import { DEFAULT_LOCALE, LOCALES, type Locale } from "@buildhub/i18n";

/** Номи сарлавҳае, ки slug-и tenant-ро ба backend мебарад (қарордод §3.3). */
export const PUBLIC_SLUG_HEADER = "x-public-site-slug";

/** Префикси роҳ (масалан `/c/<slug>`), ки истинодҳо бояд нигоҳ доранд. */
export const PUBLIC_PREFIX_HEADER = "x-public-site-prefix";

/** Cookie-и забони сайти оммавӣ (қарордод §7). */
export const PUBLIC_LOCALE_COOKIE = "bh.public.locale";

export const PUBLIC_LOCALES: readonly Locale[] = LOCALES;
export const DEFAULT_PUBLIC_LOCALE: Locale = DEFAULT_LOCALE;

/** Пешфарзи dev барои соҳаҳои базавӣ; истеҳсолот аз env меояд. */
const DEFAULT_BASE_DOMAINS = ["localhost"];

/**
 * Зерсоҳаҳои резервшуда — ойинаи RESERVED_SUBDOMAINS-и backend (қарордод §4).
 * `www.<base>` сайти tenant нест ва набояд slug ҳисоб шавад.
 */
const RESERVED_SUBDOMAINS = new Set([
  "www",
  "api",
  "admin",
  "app",
  "mail",
  "ftp",
  "static",
  "storage",
  "cdn",
  "dashboard",
  "portal",
  "docs",
  "status",
  "dev",
  "staging",
  "test",
]);

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Рӯйхати соҳаҳои базавӣ аз қимати CSV-и env (`PUBLIC_BASE_DOMAINS`). */
export function parseBaseDomains(raw: string | undefined | null): string[] {
  const domains = (raw ?? "")
    .split(",")
    .map((domain) => domain.trim().toLowerCase())
    .filter((domain) => domain.length > 0);
  return domains.length > 0 ? domains : [...DEFAULT_BASE_DOMAINS];
}

/** Host-ро мисли backend normalize мекунад: lowercase ва бе порт. */
export function normalizeHost(host: string | null | undefined): string | null {
  if (!host) return null;
  const trimmed = host.trim().toLowerCase();
  if (trimmed === "") return null;
  // IPv6 (`[::1]:3000`) — порт баъд аз қавси пӯшида меояд
  const withoutPort = trimmed.startsWith("[")
    ? trimmed.replace(/\]:\d+$/, "]")
    : trimmed.replace(/:\d+$/, "");
  return withoutPort;
}

/** Оё сатр slug-и дурусти tenant аст (на резервшуда)? */
export function isTenantSlug(value: string): boolean {
  return SLUG_PATTERN.test(value) && !RESERVED_SUBDOMAINS.has(value);
}

/**
 * Аз host зерсоҳаи tenant-ро меёбад: `<sub>.<base>` барои яке аз соҳаҳои
 * базавӣ. `null` = host сайти tenant тавассути зерсоҳа нест (соҳаи базавии
 * худӣ, зерсоҳаи резервшуда, зерсоҳаи дараҷаи дуюм ё custom domain — охиринро
 * backend тавассути Host ҳал мекунад).
 */
export function slugFromHost(
  host: string | null | undefined,
  baseDomains: readonly string[]
): string | null {
  const normalized = normalizeHost(host);
  if (!normalized) return null;
  for (const base of baseDomains) {
    if (normalized === base) return null;
    if (!normalized.endsWith(`.${base}`)) continue;
    const sub = normalized.slice(0, normalized.length - base.length - 1);
    if (sub.includes(".")) return null; // танҳо зерсоҳаи дараҷаи якум
    return isTenantSlug(sub) ? sub : null;
  }
  return null;
}

export interface PathSlugResult {
  /** Slug аз `/c/<slug>` ё null. */
  slug: string | null;
  /** Префикси роҳ (`/c/<slug>`) ё сатри холӣ. */
  prefix: string;
  /** Роҳи боқимонда бе префикс (ҳамеша бо `/` сар мешавад). */
  pathname: string;
}

/** Роҳи `/c/<slug>/...`-ро ҷудо мекунад; роҳи дигар бетағйир мемонад. */
export function splitPathSlug(pathname: string): PathSlugResult {
  const match = /^\/c\/([^/]+)(\/.*)?$/.exec(pathname);
  if (!match) return { slug: null, prefix: "", pathname };
  const candidate = (match[1] ?? "").toLowerCase();
  if (!isTenantSlug(candidate)) return { slug: null, prefix: "", pathname };
  return {
    slug: candidate,
    prefix: `/c/${candidate}`,
    pathname: match[2] && match[2] !== "" ? match[2] : "/",
  };
}

/** Оё қимат locale-и дастгиришаванда аст? */
export function isPublicLocale(value: string | null | undefined): value is Locale {
  return typeof value === "string" && (PUBLIC_LOCALES as readonly string[]).includes(value);
}

export interface PathLocaleResult {
  /** Locale-и сегменти якум ё null. */
  locale: Locale | null;
  /** Роҳи боқимонда бе сегменти locale (ҳамеша бо `/` сар мешавад). */
  rest: string;
}

/** Сегменти якуми роҳро ҳамчун locale ҷудо мекунад. */
export function splitPathLocale(pathname: string): PathLocaleResult {
  const match = /^\/([^/]+)(\/.*)?$/.exec(pathname);
  const first = match?.[1] ?? "";
  if (!isPublicLocale(first)) return { locale: null, rest: pathname };
  return { locale: first, rest: match?.[2] && match[2] !== "" ? match[2] : "/" };
}

/** Забони redirect: cookie-и дуруст ё пешфарзи система. */
export function localeForRedirect(cookieValue: string | null | undefined): Locale {
  return isPublicLocale(cookieValue) ? cookieValue : DEFAULT_PUBLIC_LOCALE;
}
