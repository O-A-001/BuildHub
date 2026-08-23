// Типҳои Phase 4.1 — Public Website Foundation (manage API: `/api/v1/public-site/`).
//
// Сарчашмаи ҳақиқат: `implementation-reports/phase-4/PHASE_4_1_DISCOVERY_TJ.md`
// (§4 — модел, §6 — manage API). Ин файл ТАНҲО шакли идоракунии дохилиро дар
// бар мегирад — serializer-ҳои public (`/api/public/v1/…`) дар dashboard
// истифода намешаванд ва ин ҷо қасдан нестанд.
//
// ҚОИДА: Decimal ҳамеша СТРИНГ аст (ниг. эзоҳи `index.ts`).

import type { DecimalString, ISODate, ISODateTime, UUID } from "./index";

// --- enum-ҳо (айнан аз TextChoices-и қарордод) --------------------------------

/** Ҳолати сомонаи оммавӣ (`PublicSiteSettings.status`). */
export type PublicSiteStatus =
  | "draft"
  | "ready"
  | "published"
  | "unpublished"
  | "disabled";

export const PUBLIC_SITE_STATUSES: readonly PublicSiteStatus[] = [
  "draft",
  "ready",
  "published",
  "unpublished",
  "disabled",
];

/** Забонҳое, ки сомонаи оммавӣ дастгирӣ мекунад (`supported_locales` ⊆ ин). */
export type PublicSiteLocale = "tg" | "ru" | "en";

export const PUBLIC_SITE_LOCALES: readonly PublicSiteLocale[] = [
  "tg",
  "ru",
  "en",
];

/** Навъи домен (`CompanyDomain.domain_type`). */
export type CompanyDomainType = "subdomain" | "path" | "custom";

/** Ҳолати домен (`CompanyDomain.status`). */
export type CompanyDomainStatus =
  | "pending"
  | "verified"
  | "active"
  | "failed"
  | "disabled";

export const COMPANY_DOMAIN_STATUSES: readonly CompanyDomainStatus[] = [
  "pending",
  "verified",
  "active",
  "failed",
  "disabled",
];

/** Навъи мақсади банди навигатсия (`PublicNavigationItem.destination_type`). */
export type PublicNavigationDestinationType = "route" | "external";

/** ROUTE_ALLOWLIST-и қарордод (§4). */
export type PublicNavigationRoute =
  | "home"
  | "projects"
  | "apartments"
  | "about"
  | "contact";

export const PUBLIC_NAVIGATION_ROUTES: readonly PublicNavigationRoute[] = [
  "home",
  "projects",
  "apartments",
  "about",
  "contact",
];

/**
 * Allowlist-и фонтҳо барои UI-и интихоб.
 *
 * ДИҚҚАТ: манбаи ҳақиқат `FONT_ALLOWLIST`-и backend аст
 * (`apps/public_site/validators.py`) — сервер ба ҳар ҳол месанҷад. UI қимати
 * ҶОРИИ сервердодаро ҳамеша дар рӯйхат нигоҳ медорад, то номувофиқати рӯйхатҳо
 * интихоби мавҷударо вайрон накунад.
 */
export const PUBLIC_SITE_FONT_ALLOWLIST: readonly string[] = [
  "Inter",
  "Roboto",
  "Open Sans",
  "Montserrat",
  "Noto Sans",
  "PT Sans",
  "Source Sans 3",
];

// --- PublicSiteSettings (manage) ----------------------------------------------

/**
 * Ҷавоби `GET /api/v1/public-site/settings/` (шакли идоракунӣ, НА public).
 *
 * Майдонҳои read-only: `id`, `company`, `status`, `published_at`, sanaҳо ва
 * `row_version` — онҳо дар `PublicSiteSettingsUpdateBody` нестанд. `status`
 * танҳо тавассути `publish`/`unpublish` тағйир меёбад.
 */
export interface PublicSiteSettingsDto {
  id: UUID;
  company: UUID;
  status: PublicSiteStatus;
  /** Ғайрифаъол = сомонаи оммавӣ 404 медиҳад. */
  is_enabled: boolean;
  published_at: ISODateTime | null;

  // --- брендинг ---
  site_name: string;
  tagline: string;
  /** FK ба `files.FileObject` (танҳо файли ҳамин ширкат). */
  logo: UUID | null;
  logo_dark: UUID | null;
  favicon: UUID | null;
  og_image: UUID | null;

  // --- мавзӯъ (theme) ---
  /** Рангҳо ҳамеша `#rrggbb` (regex-и backend). */
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  surface_color: string;
  text_color: string;
  /** Аз allowlist-и backend. */
  heading_font: string;
  body_font: string;
  header_style: string;
  footer_style: string;

  // --- тамос ва суроға ---
  // Номҳо айнан аз serializer-и backend (`contact_phone`, `map_lat`, …) —
  // ислоҳи қарордод: номҳои кӯтоҳ 400 `unknown_field` медоданд.
  contact_phone: string;
  contact_email: string;
  whatsapp: string;
  telegram: string;
  instagram: string;
  facebook: string;
  youtube: string;
  address: string;
  map_lat: DecimalString | null;
  map_lng: DecimalString | null;

  // --- забонҳо ---
  supported_locales: PublicSiteLocale[];
  /** Ҳатман ∈ `supported_locales` (backend месанҷад). */
  default_locale: PublicSiteLocale;

  // --- SEO defaults ---
  seo_title: string;
  seo_description: string;
  seo_keywords: string;
  robots_index: boolean;
  robots_follow: boolean;

  // --- суроғадиҳии сомона ---
  /** Slug-и normalized, ≤63, бе RESERVED_SUBDOMAINS. */
  subdomain: string;
  /** Пешфарз = `company.slug`. */
  path_slug: string;

  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Бадани `PATCH /api/v1/public-site/settings/`.
 *
 * `expected_version` ин ҷо НЕСТ — онро `api-client` тавассути `withVersion`
 * илова мекунад, то ягон даъват онро фаромӯш накунад.
 */
export interface PublicSiteSettingsUpdateBody {
  is_enabled?: boolean;
  site_name?: string;
  tagline?: string;
  logo?: UUID | null;
  logo_dark?: UUID | null;
  favicon?: UUID | null;
  og_image?: UUID | null;
  primary_color?: string;
  secondary_color?: string;
  accent_color?: string;
  background_color?: string;
  surface_color?: string;
  text_color?: string;
  heading_font?: string;
  body_font?: string;
  header_style?: string;
  footer_style?: string;
  contact_phone?: string;
  contact_email?: string;
  whatsapp?: string;
  telegram?: string;
  instagram?: string;
  facebook?: string;
  youtube?: string;
  address?: string;
  map_lat?: DecimalString | null;
  map_lng?: DecimalString | null;
  supported_locales?: PublicSiteLocale[];
  default_locale?: PublicSiteLocale;
  seo_title?: string;
  seo_description?: string;
  seo_keywords?: string;
  robots_index?: boolean;
  robots_follow?: boolean;
  subdomain?: string;
  path_slug?: string;
}

// --- CompanyDomain ------------------------------------------------------------

/** Сабаби мошинхонии охирин нокомии санҷиши DNS (`failure_reason`). */
export type CompanyDomainFailureReason =
  | ""
  | "txt_missing"
  | "txt_mismatch"
  | "domain_not_found"
  | "dns_timeout"
  | "dns_error"
  | "resolver_unavailable"
  | "not_applicable";

/** Ҳолати ВОҚЕИИ сертификат — натиҷаи handshake, на ният. */
export type CompanyDomainTlsStatus =
  | "unknown"
  | "ok"
  | "invalid"
  | "unreachable";

/**
 * Дастури DNS, ки корбар бояд иҷро кунад.
 *
 * `null` барои навъи `path`: роҳи дохилии сайт ҳеҷ зонаи DNS надорад.
 */
export interface CompanyDomainDnsInstructionsDto {
  txt_record_type: string;
  txt_record_name: string;
  /** Қимати пурраи сабт — токени тасдиқро дар бар мегирад. */
  txt_record_value: string;
  target_record_type: string;
  target_record_name: string;
  target_record_value: string;
  /** `true` барои apex: CNAME дар apex аз рӯи RFC иҷозат нест, A лозим аст. */
  apex_requires_a_record: boolean;
}

/**
 * Сатри `GET /api/v1/public-site/domains/`.
 *
 * Токени тасдиқ ҳамчун қисми `dns_instructions.txt_record_value` меояд: маҳз
 * онро корбар дар зонаи худ мегузорад ва сервер онро аз БЕРУН мехонад.
 */
export interface CompanyDomainDto {
  id: UUID;
  domain: string;
  domain_type: CompanyDomainType;
  status: CompanyDomainStatus;
  /** Як primary ба ҳар ширкат (partial unique дар backend). */
  is_primary: boolean;
  verified_at: ISODateTime | null;
  failure_reason: CompanyDomainFailureReason;
  last_checked_at: ISODateTime | null;
  check_attempts: number;
  tls_status: CompanyDomainTlsStatus;
  tls_checked_at: ISODateTime | null;
  dns_instructions: CompanyDomainDnsInstructionsDto | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface CompanyDomainCreateBody {
  domain: string;
  domain_type?: CompanyDomainType;
  is_primary?: boolean;
}

export interface CompanyDomainUpdateBody {
  is_primary?: boolean;
  /** Танҳо ин ду: фаъолкунӣ пас аз тасдиқ ё хомӯшкунӣ (backend ҳакам аст). */
  status?: Extract<CompanyDomainStatus, "active" | "disabled">;
}

// --- PublicNavigationItem -------------------------------------------------------

/** Сатри `GET /api/v1/public-site/navigation/`. */
export interface PublicNavigationItemDto {
  id: UUID;
  label_tg: string;
  label_ru: string;
  label_en: string;
  destination_type: PublicNavigationDestinationType;
  /** Барои `destination_type="route"` — аз ROUTE_ALLOWLIST; вагарна сатри холӣ. */
  route: PublicNavigationRoute | "";
  /** Барои `destination_type="external"` — танҳо http/https. */
  external_url: string;
  /** Умқ ≤ 2 — сатҳи дуюм танҳо як падар дорад. */
  parent: UUID | null;
  order: number;
  is_visible: boolean;
  open_in_new_tab: boolean;
  /** Калиди feature-и bootstrap (`features.*`) ё сатри холӣ. */
  required_feature: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface PublicNavigationItemCreateBody {
  label_tg: string;
  label_ru: string;
  label_en: string;
  destination_type: PublicNavigationDestinationType;
  route?: PublicNavigationRoute | "";
  external_url?: string;
  parent?: UUID | null;
  order?: number;
  is_visible?: boolean;
  open_in_new_tab?: boolean;
  required_feature?: string;
}

export interface PublicNavigationItemUpdateBody {
  label_tg?: string;
  label_ru?: string;
  label_en?: string;
  destination_type?: PublicNavigationDestinationType;
  route?: PublicNavigationRoute | "";
  external_url?: string;
  parent?: UUID | null;
  order?: number;
  is_visible?: boolean;
  open_in_new_tab?: boolean;
  required_feature?: string;
}

// --- Landing page CMS (Phase 4.2) -------------------------------------------

export type LandingPageStatus = "draft" | "published" | "unpublished";
export type LandingSectionStatus = "draft" | "published";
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

export const LANDING_SECTION_TYPES: readonly LandingSectionType[] = [
  "hero",
  "company_intro",
  "featured_projects",
  "featured_apartments",
  "statistics",
  "advantages",
  "testimonials",
  "partners",
  "contact_preview",
  "cta",
];

export interface LandingPageTranslationDto {
  locale: PublicSiteLocale;
  title: string;
  seo_title: string;
  seo_description: string;
  row_version: number;
}

export interface LandingSectionTranslationDto {
  locale: PublicSiteLocale;
  eyebrow: string;
  title: string;
  subtitle: string;
  body: string;
  primary_cta_label: string;
  secondary_cta_label: string;
  image_alt: string;
  items: Array<Record<string, string>>;
  row_version: number;
}

export interface LandingSectionDto {
  id: UUID;
  section_type: LandingSectionType;
  position: number;
  is_enabled: boolean;
  status: LandingSectionStatus;
  layout_variant: string;
  background_variant: string;
  anchor_id: string;
  settings: Record<string, unknown>;
  image: UUID | null;
  featured_project_ids: UUID[];
  featured_unit_ids: UUID[];
  testimonial_ids: UUID[];
  partner_ids: UUID[];
  row_version: number;
  translations: LandingSectionTranslationDto[];
}

export interface LandingPageDto {
  id: UUID;
  status: LandingPageStatus;
  title: string;
  seo_title: string;
  seo_description: string;
  og_image: UUID | null;
  row_version: number;
  published_at: ISODateTime | null;
  translations: LandingPageTranslationDto[];
  sections: LandingSectionDto[];
}

export interface LandingPageTranslationBody {
  locale: PublicSiteLocale;
  title?: string;
  seo_title?: string;
  seo_description?: string;
}

export interface LandingPageUpdateBody {
  title?: string;
  seo_title?: string;
  seo_description?: string;
  og_image?: UUID | null;
  translations?: LandingPageTranslationBody[];
}

export interface LandingSectionTranslationBody {
  locale: PublicSiteLocale;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  body?: string;
  primary_cta_label?: string;
  secondary_cta_label?: string;
  image_alt?: string;
  items?: Array<Record<string, string>>;
}

export interface LandingSectionCreateBody {
  section_type: LandingSectionType;
  is_enabled?: boolean;
  layout_variant?: string;
  background_variant?: string;
  anchor_id?: string;
  settings?: Record<string, unknown>;
  image?: UUID | null;
  translations?: LandingSectionTranslationBody[];
  featured_project_ids?: UUID[];
  featured_unit_ids?: UUID[];
  testimonial_ids?: UUID[];
  partner_ids?: UUID[];
}

export type LandingSectionUpdateBody = Omit<
  LandingSectionCreateBody,
  "section_type"
>;

export interface LandingPreviewTokenDto {
  token: string;
  expires_in: number;
  page_version: number;
}

export interface LandingFeaturedOption {
  id: UUID;
  label: string;
  status?: string;
}

// --- Public project CMS (Phase 4.3) -----------------------------------------

export interface ProjectPublicTranslationDto {
  locale: PublicSiteLocale;
  title: string;
  short_description: string;
  full_description: string;
  location_label: string;
  status_label: string;
  hero_eyebrow: string;
  cta_label: string;
  seo_title: string;
  seo_description: string;
  image_alt: string;
}

export interface ProjectPublicGalleryItemDto {
  id?: UUID;
  file: UUID;
  filename?: string;
  sort_order: number;
  caption_tg: string;
  caption_ru: string;
  caption_en: string;
  alt_tg: string;
  alt_ru: string;
  alt_en: string;
}

export interface ProjectAmenityDto {
  id?: UUID;
  key: string;
  icon: string;
  category: string;
  title_tg: string;
  title_ru: string;
  title_en: string;
  description_tg: string;
  description_ru: string;
  description_en: string;
  sort_order: number;
  is_visible: boolean;
}

export interface ProjectPublicDocumentDto {
  id?: UUID;
  file: UUID;
  filename?: string;
  document_type: string;
  locale: "" | PublicSiteLocale;
  title_tg: string;
  title_ru: string;
  title_en: string;
  sort_order: number;
  is_public: boolean;
}

export interface ProjectPublicProfileDto {
  id: UUID;
  project: UUID;
  public_id: UUID;
  public_slug: string;
  publication_status: "draft" | "published";
  is_public: boolean;
  is_featured: boolean;
  display_order: number;
  cover_image: UUID | null;
  hero_image: UUID | null;
  og_image: UUID | null;
  public_progress: number;
  public_stage: string;
  progress_updated_at: ISODate | null;
  starting_price_override: DecimalString | null;
  show_starting_price: boolean;
  show_available_units: boolean;
  show_progress: boolean;
  show_completion_date: boolean;
  show_location: boolean;
  show_buildings: boolean;
  show_documents: boolean;
  show_amenities: boolean;
  published_at: ISODateTime | null;
  published_by: UUID | null;
  row_version: number;
  translations: ProjectPublicTranslationDto[];
  gallery: ProjectPublicGalleryItemDto[];
  amenities: ProjectAmenityDto[];
  documents: ProjectPublicDocumentDto[];
}

export type ProjectPublicProfileUpdateBody = Partial<
  Omit<
    ProjectPublicProfileDto,
    | "id"
    | "project"
    | "public_id"
    | "publication_status"
    | "is_public"
    | "published_at"
    | "published_by"
    | "row_version"
  >
>;

export interface ProjectPublicPreviewTokenDto {
  token: string;
  expires_in: number;
  url: string;
}

// --- Public building/floor CMS (Phase 4.4) ----------------------------------

export interface BuildingPublicTranslationDto {
  locale: PublicSiteLocale;
  title: string;
  short_description: string;
  full_description: string;
  public_location: string;
  stage_label: string;
  status_label: string;
  cta_label: string;
  seo_title: string;
  seo_description: string;
  image_alt: string;
}

export interface BuildingPublicGalleryItemDto
  extends ProjectPublicGalleryItemDto {}

export interface BuildingAmenityDto extends ProjectAmenityDto {}

export interface BuildingPublicDocumentDto extends ProjectPublicDocumentDto {}

export interface FloorPublicTranslationDto {
  locale: PublicSiteLocale;
  public_label: string;
  plan_alt: string;
  seo_title: string;
  seo_description: string;
}

export interface FloorPublicProfileDto {
  id: UUID;
  floor: UUID;
  building: UUID;
  public_id: UUID;
  public_identifier: string;
  number: number;
  floor_type: string;
  is_visible: boolean;
  display_order: number;
  plan_image: UUID | null;
  show_unit_numbers: boolean;
  show_prices: boolean;
  show_statuses: boolean;
  show_areas: boolean;
  publication_status: "draft" | "published";
  published_at: ISODateTime | null;
  row_version: number;
  translations: FloorPublicTranslationDto[];
}

export type FloorPublicProfileUpdateBody = Partial<
  Omit<
    FloorPublicProfileDto,
    | "id"
    | "floor"
    | "building"
    | "public_id"
    | "number"
    | "floor_type"
    | "publication_status"
    | "published_at"
    | "row_version"
  >
>;

export interface BuildingPublicProfileDto {
  id: UUID;
  building: UUID;
  project: UUID;
  public_id: UUID;
  public_slug: string;
  publication_status: "draft" | "published";
  is_public: boolean;
  is_featured: boolean;
  display_order: number;
  cover_image: UUID | null;
  hero_image: UUID | null;
  og_image: UUID | null;
  public_progress: number;
  public_stage: string;
  progress_updated_at: ISODate | null;
  show_progress: boolean;
  show_completion_date: boolean;
  show_floors: boolean;
  show_available_units: boolean;
  show_prices: boolean;
  show_documents: boolean;
  show_amenities: boolean;
  published_at: ISODateTime | null;
  published_by: UUID | null;
  row_version: number;
  translations: BuildingPublicTranslationDto[];
  gallery: BuildingPublicGalleryItemDto[];
  amenities: BuildingAmenityDto[];
  documents: BuildingPublicDocumentDto[];
  floors: FloorPublicProfileDto[];
}

export interface FloorPublicProfileInputDto
  extends FloorPublicProfileUpdateBody {
  floor: UUID;
  expected_version?: number;
}

export type BuildingPublicProfileUpdateBody = Partial<
  Omit<
    BuildingPublicProfileDto,
    | "id"
    | "building"
    | "project"
    | "public_id"
    | "publication_status"
    | "is_public"
    | "published_at"
    | "published_by"
    | "row_version"
    | "floors"
  >
> & {
  floors?: FloorPublicProfileInputDto[];
};

export interface PublicPreviewTokenDto {
  token: string;
  expires_in: number;
  url: string;
}
