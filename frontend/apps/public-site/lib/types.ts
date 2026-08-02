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
export type PublicRoute =
  | "home"
  | "projects"
  | "apartments"
  | "about"
  | "contact"
  // Phase 4.7/4.8/4.10/4.11 — ҳар яке бо feature-парчами худ дар меню пайдо
  // мешавад; ҳамон рӯйхат дар backend `validators.ROUTE_ALLOWLIST`.
  | "search"
  | "map"
  | "mortgage"
  | "favorites"
  | "compare";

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

export type LandingSectionType =
  | "hero"
  | "company_intro"
  | "featured_projects"
  | "featured_apartments"
  | "statistics"
  | "advantages"
  | "testimonials"
  | "partners"
  | "contact_preview"
  | "cta";

export interface PublicLandingAction {
  type: "route" | "anchor" | "external";
  value: string;
  new_tab: boolean;
}

export interface PublicLandingContent {
  eyebrow: string;
  title: string;
  subtitle: string;
  body: string;
  primary_cta_label: string;
  secondary_cta_label: string;
  image_alt: string;
  items: Array<Record<string, string>>;
}

export interface PublicProjectCard {
  public_id?: string;
  slug: string | null;
  title: string;
  short_description?: string;
  location: string;
  city?: string;
  status: string;
  progress?: number | null;
  completion_date?: string | null;
  image: string | null;
  image_alt?: string;
  starting_price: string | null;
  currency: string;
  available_units: number;
  buildings_count?: number;
  is_featured?: boolean;
  detail_path?: string;
  clickable?: boolean;
}

export interface PublicProjectCatalog {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
  applied_filters: Record<string, string | number>;
  filter_options: {
    statuses: string[];
    cities: string[];
    sorts: string[];
  };
  results: PublicProjectCard[];
}

export interface PublicProjectDetail {
  public_id: string;
  slug: string;
  title: string;
  short_description: string;
  full_description: string;
  location: {
    label: string;
    country: string;
    region: string;
    city: string;
    district: string;
    latitude: string | null;
    longitude: string | null;
  };
  status: string;
  progress: { value: number | null; stage: string; updated_at: string | null };
  completion_date: string | null;
  starting_price: string | null;
  currency: string;
  available_units: number;
  image: string | null;
  image_alt: string;
  gallery: Array<{ url: string; caption: string; alt: string }>;
  statistics: Record<string, string | number | null>;
  buildings: Array<{
    public_id: string;
    slug: string;
    name: string;
    status: string;
    progress: number | null;
    floors: number;
    completion_date: string | null;
    available_units: number;
    image: string | null;
    detail_path: string;
  }>;
  apartment_summary: {
    total: number;
    available: number;
    reserved: number;
    sold: number;
    by_rooms: Array<{ rooms: number; count: number }>;
    minimum_area: string | null;
    maximum_area: string | null;
    starting_price: string | null;
  };
  amenities: Array<{
    key: string;
    icon: string;
    category: string;
    title: string;
    description: string;
  }>;
  documents: Array<{
    type: string;
    title: string;
    url: string;
    content_type: string;
    size: number;
  }>;
  related_projects: PublicProjectCard[];
  seo: {
    title: string;
    description: string;
    image: string | null;
    canonical_path: string;
    robots: string;
  };
  cta: { label: string; phone: string | null; email: string | null };
  updated_at: string;
}

export interface PublicBuildingCard {
  public_id: string;
  slug: string;
  project_slug: string;
  title: string;
  code: string;
  status: string;
  progress: number | null;
  completion_date: string | null;
  floors_count: number;
  apartments_count: number;
  available_units: number;
  starting_price: string | null;
  currency: string;
  image: string | null;
  image_alt: string;
  detail_path: string;
}

export interface PublicFloorSummary {
  public_id: string;
  identifier: string;
  label: string;
  number: number;
  floor_type: string;
  display_order: number;
  units_count: number;
  available_units: number;
  detail_path: string;
}

export interface PublicBuildingDetail {
  public_id: string;
  slug: string;
  project: {
    public_id: string;
    slug: string;
    title: string;
    detail_path: string;
  };
  title: string;
  short_description: string;
  full_description: string;
  location: string;
  status: string;
  progress: { value: number | null; stage: string; updated_at: string | null };
  completion_date: string | null;
  starting_price: string | null;
  currency: string;
  available_units: number;
  image: string | null;
  image_alt: string;
  gallery: Array<{ url: string; caption: string; alt: string }>;
  statistics: Record<string, string | number | null>;
  floors: PublicFloorSummary[];
  amenities: Array<{
    key: string;
    icon: string;
    category: string;
    title: string;
    description: string;
  }>;
  documents: Array<{
    type: string;
    title: string;
    url: string;
    content_type: string;
    size: number;
  }>;
  related_buildings: PublicBuildingCard[];
  seo: {
    title: string;
    description: string;
    image: string | null;
    canonical_path: string;
    robots: string;
  };
  cta: { label: string; phone: string | null; email: string | null };
  updated_at: string;
}

export interface PublicUnitPreview {
  public_identifier: string;
  number: string | null;
  rooms: number;
  total_area: string | null;
  living_area: string | null;
  status: "available" | "reserved" | "sold" | "not_available";
  status_label: string;
  price: string | null;
  currency: string;
  layout: string;
  orientation: string;
  image: string | null;
}

export interface PublicFloorDetail {
  public_id: string;
  identifier: string;
  label: string;
  number: number;
  floor_type: string;
  building: {
    public_id: string;
    slug: string;
    title: string;
    detail_path: string;
  };
  plan: { url: string | null; alt: string; available: boolean };
  statistics: {
    units: number;
    available_units: number;
    reserved_units: number;
    sold_units: number;
    not_available_units: number;
    by_rooms: Array<{ rooms: number; count: number }>;
    minimum_area: string | null;
    maximum_area: string | null;
    starting_price: string | null;
  };
  units: PublicUnitPreview[];
  legend: Array<{ status: string; label: string; count: number }>;
  seo: {
    title: string;
    description: string;
    canonical_path: string;
    robots: string;
  };
  updated_at: string;
}

export interface PublicApartmentCard {
  key: string;
  rooms: number;
  area: string | null;
  floor: number | null;
  project: string;
  building: string;
  price: string | null;
  currency: string;
  status: string;
  image: string | null;
  clickable: false;
}

export interface PublicLandingSection {
  key: string;
  type: LandingSectionType;
  position: number;
  layout: string;
  background: string;
  anchor: string | null;
  content: PublicLandingContent;
  settings: {
    schema_version: number;
    primary_action?: PublicLandingAction | null;
    secondary_action?: PublicLandingAction | null;
    [key: string]: unknown;
  };
  image: string | null;
  projects?: PublicProjectCard[];
  apartments?: PublicApartmentCard[];
  statistics?: Array<{ key: string; value: number; label: string }>;
  testimonials?: Array<{
    author: string;
    role: string;
    quote: string;
    rating: number | null;
    avatar: string | null;
  }>;
  partners?: Array<{
    name: string;
    logo: string | null;
    url: string | null;
    alt: string;
  }>;
  contact?: {
    phone: string | null;
    email: string | null;
    address: string | null;
    whatsapp: boolean;
    telegram: boolean;
  };
}

export interface PublicHomepage {
  page: {
    title: string;
    seo_title: string;
    seo_description: string;
    og_image: string | null;
    locale: string;
    published_at: string | null;
  };
  sections: PublicLandingSection[];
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
