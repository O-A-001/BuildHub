// Ёварони СОФи меню ва истинодҳо: филтр аз рӯи feature flags, сохтани href,
// интихоби label бо locale ва URL-ҳои бехатари беруна.
//
// Қоидаи қарордод (§7.5): nav ва route-ҳо ТАНҲО барои feature-ҳои фаъол;
// backend низ филтр мекунад, вале frontend такроран месанҷад, то маълумоти
// кӯҳнаи кэш ҳеҷ гоҳ истиноди мурда надиҳад.

import { translate, type Locale } from "@buildhub/i18n";

import type { PublicFeatures, PublicNavigationNode, PublicRoute, SiteBootstrap } from "./types";

/** Route-ҳое, ки феълан саҳифа доранд ва аз ягон feature вобаста нестанд. */
const ALWAYS_ON_ROUTES: readonly PublicRoute[] = ["home", "about", "contact"];

/** Route -> feature flag-е, ки онро мекушояд (агар бошад). */
const ROUTE_FEATURE: Partial<Record<PublicRoute, keyof PublicFeatures>> = {
  projects: "projects",
  apartments: "apartments",
  search: "apartments",
  map: "map",
  mortgage: "mortgage",
  favorites: "favorites",
  compare: "compare",
};

/** Оё route бо маҷмӯи feature-ҳои ҷорӣ дастрас аст? */
export function isRouteEnabled(route: PublicRoute, features: PublicFeatures): boolean {
  if ((ALWAYS_ON_ROUTES as readonly string[]).includes(route)) return true;
  const flag = ROUTE_FEATURE[route];
  return flag !== undefined && features[flag] === true;
}

/** Href-и route-и дохилӣ бо назардошти префикси `/c/<slug>` ва locale. */
export function routeHref(prefix: string, locale: Locale, route: PublicRoute): string {
  const base = `${prefix}/${locale}`;
  return route === "home" ? base : `${base}/${route}`;
}

/**
 * URL-и берунаи бехатар: танҳо http/https. `javascript:`/`data:` ва ҳар
 * схемаи дигар рад мешавад (`null`) — ҳамон қоидаи backend дар frontend ҳам.
 */
export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

/** Label-и банди меню: аввал locale-и ҷорӣ, баъд tg/ru/en, баъд калиди i18n. */
export function navLabel(node: PublicNavigationNode, locale: Locale): string {
  const own = node.labels?.[locale];
  if (own && own.trim() !== "") return own;
  for (const fallback of ["tg", "ru", "en"] as const) {
    const label = node.labels?.[fallback];
    if (label && label.trim() !== "") return label;
  }
  if (node.type === "route" && node.route) {
    return translate(locale, `public.navigation.${node.route}`);
  }
  return node.key;
}

/** Банди тайёри меню барои render. */
export interface NavLink {
  key: string;
  label: string;
  href: string;
  external: boolean;
  newTab: boolean;
  children: NavLink[];
}

function nodeToLink(
  node: PublicNavigationNode,
  bootstrap: SiteBootstrap,
  prefix: string,
  locale: Locale,
  depth: number
): NavLink | null {
  // умқ ≤2 — ҳамон қоидаи модели backend; чуқуртар render намешавад
  if (depth > 1) return null;

  let href: string | null = null;
  let external = false;
  if (node.type === "route") {
    if (!node.route || !isRouteEnabled(node.route, bootstrap.features)) return null;
    href = routeHref(prefix, locale, node.route);
  } else {
    href = safeExternalUrl(node.url);
    external = true;
  }
  if (!href) return null;

  const children = (node.children ?? [])
    .map((child) => nodeToLink(child, bootstrap, prefix, locale, depth + 1))
    .filter((child): child is NavLink => child !== null);

  return {
    key: node.key,
    label: navLabel(node, locale),
    href,
    external,
    newTab: node.new_tab === true,
    children,
  };
}

/** Менюи пешфарз вақте tenant ҳанӯз меню насохтааст. */
function defaultNavLinks(
  bootstrap: SiteBootstrap,
  prefix: string,
  locale: Locale
): NavLink[] {
  const routes: PublicRoute[] = ["home", "projects", "apartments", "about", "contact"];
  return routes
    .filter((route) => isRouteEnabled(route, bootstrap.features))
    .map((route) => ({
      key: route,
      label: translate(locale, `public.navigation.${route}`),
      href: routeHref(prefix, locale, route),
      external: false,
      newTab: false,
      children: [],
    }));
}

/** Менюи ниҳоӣ барои header/footer: аз bootstrap ё пешфарзи система. */
export function visibleNavLinks(
  bootstrap: SiteBootstrap,
  prefix: string,
  locale: Locale
): NavLink[] {
  const fromTenant = (bootstrap.navigation ?? [])
    .map((node) => nodeToLink(node, bootstrap, prefix, locale, 0))
    .filter((link): link is NavLink => link !== null);
  return fromTenant.length > 0 ? fromTenant : defaultNavLinks(bootstrap, prefix, locale);
}

/** Истиноди тайёри шабакаи иҷтимоӣ. */
export interface SocialLink {
  key: "whatsapp" | "telegram" | "instagram" | "facebook" | "youtube";
  href: string;
}

const SOCIAL_BASE: Record<SocialLink["key"], (handle: string) => string> = {
  whatsapp: (handle) => `https://wa.me/${handle.replace(/[^\d]/g, "")}`,
  telegram: (handle) => `https://t.me/${handle.replace(/^@/, "")}`,
  instagram: (handle) => `https://instagram.com/${handle.replace(/^@/, "")}`,
  facebook: (handle) => `https://facebook.com/${handle}`,
  youtube: (handle) => `https://youtube.com/${handle}`,
};

/**
 * Истинодҳои иҷтимоӣ аз контактҳои bootstrap.
 *
 * Қимат метавонад URL-и пурра ё handle бошад; ҳарду ба URL-и бехатари
 * https табдил мешаванд. Қимати холӣ/вайрон партофта мешавад — footer
 * бахши холӣ нишон намедиҳад.
 */
export function socialLinks(contacts: SiteBootstrap["company"]["contacts"]): SocialLink[] {
  const keys: SocialLink["key"][] = ["whatsapp", "telegram", "instagram", "facebook", "youtube"];
  const links: SocialLink[] = [];
  for (const key of keys) {
    const raw = contacts?.[key];
    if (!raw || raw.trim() === "") continue;
    const trimmed = raw.trim();
    const href = /^https?:\/\//i.test(trimmed)
      ? safeExternalUrl(trimmed)
      : safeExternalUrl(SOCIAL_BASE[key](trimmed));
    if (href) links.push({ key, href });
  }
  return links;
}
