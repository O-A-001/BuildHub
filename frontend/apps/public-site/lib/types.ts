// Типҳои қарордоди Public API (Phase 4.1, §5-и PHASE_4_1_DISCOVERY_TJ.md).
//
// Шакли `GET /api/public/v1/site/bootstrap/` айнан аз қарордод гирифта шудааст;
// ҳар тағйири он бояд аввал дар ҳуҷҷати қарордод сабт шавад.

import type { Locale } from "@buildhub/i18n";

/** Контактҳои оммавии ширкат — ҳамаи майдонҳо метавонанд null бошанд. */
export interface PublicContacts {
  phone: string | null;
  email: string | null;
  whatsapp: string | null;
  telegram: string | null;
  instagram: string | null;
  facebook: string | null;
  youtube: string | null;
}

export interface PublicStats {
  completed_projects: number;
  active_projects: number;
  delivered_units: number;
}

export interface PublicThemeColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
}

export interface PublicTheme {
  colors: PublicThemeColors;
  fonts: { heading: string; body: string };
  header_style: string;
  footer_style: string;
}

/** Route-ҳои иҷозатдодашуда — айнан ROUTE_ALLOWLIST-и backend. */
export type PublicRoute = "home" | "projects" | "apartments" | "about" | "contact";

export interface PublicNavigationNode {
  key: string;
  labels: Partial<Record<Locale, string>>;
  type: "route" | "external";
  route: PublicRoute | null;
  url: string | null;
  new_tab: boolean;
  children: PublicNavigationNode[];
}

export interface PublicFeatures {
  projects: boolean;
  apartments: boolean;
  favorites: boolean;
  compare: boolean;
  reservations: boolean;
  mortgage: boolean;
  map: boolean;
  blog: boolean;
  promotions: boolean;
  contact_form: boolean;
}

export interface PublicSeo {
  title: string;
  description: string;
  keywords: string;
  robots_index: boolean;
  robots_follow: boolean;
}

export interface PublicBranding {
  logo: string | null;
  logo_dark: string | null;
  favicon: string | null;
  og_image: string | null;
}

export interface SiteBootstrap {
  tenant: { slug: string; public_id: string };
  site: { name: string; tagline: string; status: string };
  company: {
    name: string;
    description: string;
    logo_url: string | null;
    contacts: PublicContacts;
    address: string;
    map: { lat: number | null; lng: number | null };
    stats: PublicStats;
  };
  theme: PublicTheme;
  locales: { default: Locale; supported: Locale[] };
  navigation: PublicNavigationNode[];
  features: PublicFeatures;
  seo: PublicSeo;
  analytics: unknown;
  branding: PublicBranding;
}

/**
 * Санҷиши сабуки шакл: танҳо майдонҳое, ки қабати frontend ба онҳо ТАКЯ
 * мекунад. Ҷавоби вайрон ба ҳолати «сайт дастнорас» бурда мешавад, на ба
 * crash-и render.
 */
export function isSiteBootstrap(value: unknown): value is SiteBootstrap {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  const tenant = candidate.tenant as Record<string, unknown> | undefined;
  const site = candidate.site as Record<string, unknown> | undefined;
  const company = candidate.company as Record<string, unknown> | undefined;
  const locales = candidate.locales as Record<string, unknown> | undefined;
  return (
    typeof tenant?.slug === "string" &&
    typeof site?.name === "string" &&
    typeof site?.status === "string" &&
    typeof company?.name === "string" &&
    typeof locales?.default === "string" &&
    Array.isArray(locales?.supported) &&
    Array.isArray(candidate.navigation) &&
    typeof candidate.features === "object" &&
    candidate.features !== null
  );
}
