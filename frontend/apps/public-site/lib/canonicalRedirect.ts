// Ҳалли роҳи КАНОНИКИИ як объекти оммавӣ — ҷониби frontend-и Phase 4.14.
//
// ЧАРО ИН ҶО, НА ДАР BACKEND
// --------------------------
// `apps/public_site/redirects.py` роҳи каноникиро ҳисоб мекунад, вале худи
// ҷавоби 3xx-ро ҲАМЕША қабати саҳифаи Next медиҳад: fetch-и SSR redirect-и
// HTTP-ро худаш пайгирӣ мекунад, бинобар ин агар backend 301-ро мефиристод,
// меҳмон онро ҳеҷ гоҳ намедид ва барои crawler ду URL-и якхела мемонд.
// Endpoint танҳо роҳро бармегардонад, саҳифа бошад `permanentRedirect()`
// мекунад.
//
// КАЙ ДАЪВАТ МЕШАВАД
// ------------------
// ТАНҲО вақте ки дархости асосӣ 404 гирифт (slug-и кӯҳна ё бегона). Агар
// объект ёфт шуда бошад, худи ҷавоб slug-и каноникиро дорад ва муқоиса
// маҳаллӣ мешавад — як дархости иловагӣ ба ҳар саҳифаи корӣ беҳуда мебуд.
//
// АМНИЯТ — ЧАРО РОҲ БОЗ ЯК БОР САНҶИДА МЕШАВАД
// --------------------------------------------
// Қимат аз шабака меояд ва рост ба `Location:` меравад. Backend аллакай
// `is_safe_public_path`-и худро дорад, вале такрори санҷиш дар ин ҷо арзон
// аст ва ягона чизест, ки байни ҷавоби вайрон ва **open redirect** меистад:
// `//evil.tld`, `https://evil.tld`, `/\evil.tld`, `/tg/../..` ҳеҷ кадом аз
// `SAFE_PATH_RE` намегузаранд ва `null` мешаванд (яъне 404-и оддӣ).

import { publicGet } from "./publicApi";

/** Навъҳои ҳадаф — АЙНАН ҳамон `redirects.REDIRECT_KINDS`-и backend. */
export const REDIRECT_KINDS = [
  "project",
  "building",
  "apartment",
  "news",
  "blog",
  "promotion",
  "page",
] as const;

export type RedirectKind = (typeof REDIRECT_KINDS)[number];

/** Оё сатр яке аз навъҳои дастгиришаванда аст (guard барои `contentType`). */
export function isRedirectKind(value: string): value is RedirectKind {
  return (REDIRECT_KINDS as readonly string[]).includes(value);
}

/**
 * Роҳи ДОХИЛИИ бехатар — ойинаи `redirects._SAFE_PATH_RE`-и backend.
 *
 * Ҳар сегмент танҳо `a-z0-9_-`, аз 2 то 5 сегмент, БЕ query, БЕ fragment,
 * БЕ `//` дар аввал ва БЕ нуқта (traversal).
 */
const SAFE_PATH_RE = /^(?:\/[a-z0-9][a-z0-9_-]{0,119}){2,5}$/;

/** Оё қимати аз шабака омада роҳи дохилии бехатар аст? */
export function isSafeInternalPath(value: unknown): value is string {
  return typeof value === "string" && SAFE_PATH_RE.test(value);
}

export interface CanonicalRedirectOptions {
  kind: RedirectKind;
  /** Slug-и дархостшуда — маҳз ҳамон сатре, ки дар URL буд. */
  slug: string;
  locale: string;
  /** Танҳо барои `kind=building` — slug-и лоиҳаи волид. */
  projectSlug?: string | null;
  /** Сарлавҳаҳои resolution-и tenant (`resolutionHeaders(context)`). */
  headers?: Record<string, string>;
}

/**
 * Роҳи каноникии дохилӣ (БЕ префикси tenant) ё `null`.
 *
 * `null` маънои «redirect лозим нест» дорад ва се ҳолати ҳархела дорад, ки
 * барои даъваткунанда ФАРҚ НАДОРАНД: объект нест, роҳ аллакай каноникӣ аст,
 * ё худи endpoint дастнорас буд. Дар ҳар се ҳолат саҳифа бояд ҳамон коре
 * кунад, ки бе ин функсия мекард (одатан `notFound()`), на хатои 500 диҳад.
 */
export async function fetchCanonicalPath(
  options: CanonicalRedirectOptions,
): Promise<string | null> {
  const slug = options.slug.trim();
  if (slug === "") return null;

  const params = new URLSearchParams({
    kind: options.kind,
    locale: options.locale,
    slug,
  });
  const projectSlug = options.projectSlug?.trim();
  if (projectSlug) params.set("project_slug", projectSlug);

  const result = await publicGet<{ path?: unknown }>(
    `/site/redirect/?${params.toString()}`,
    {
      // Ҳадафи каноникӣ пас аз таҳрири slug дарҳол иваз мешавад — ҷавоби
      // кӯҳна занҷири «301 → 404» месохт.
      noStore: true,
      ...(options.headers ? { headers: options.headers } : {}),
    },
  );
  if (!result.ok) return null;
  const path = result.data?.path;
  return isSafeInternalPath(path) ? path : null;
}

/**
 * Токени пешнамоишро ба роҳи ҳадаф мебарад.
 *
 * Бе ин, муҳаррире, ки пайванди пешнамоиши slug-и кӯҳнаро мекушояд, пас аз
 * 308 ба саҳифаи оммавӣ мерасид ва draft-и худро намедид.
 */
export function withPreviewToken(
  path: string,
  token: string | null | undefined,
): string {
  return token ? `${path}?preview_token=${encodeURIComponent(token)}` : path;
}
