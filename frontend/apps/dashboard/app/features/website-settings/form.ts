// Ҳолати формаи танзимоти сомона ва табдилҳои он.
//
// Форма нусхаи МАҲАЛЛИИ майдонҳои таҳриршаванда аст; `toUpdateBody` маҳз ҳамон
// баданеро месозад, ки `PATCH /public-site/settings/` интизор аст. Ҳеҷ мантиқи
// бизнес ин ҷо нест — ҳамаи қоидаҳо (allowlist-и фонт, regex-и ранг, RESERVED
// subdomains, default ∈ supported) дар сервер санҷида мешаванд.

import { ApiClientError } from "@buildhub/api-client";
import type {
  ApiErrorDetailField,
  PublicSiteLocale,
  PublicSiteSettingsDto,
  PublicSiteSettingsUpdateBody,
  UUID,
} from "@buildhub/types";
import { PUBLIC_SITE_FONT_ALLOWLIST } from "@buildhub/types";

export interface SettingsFormState {
  isEnabled: boolean;
  siteName: string;
  tagline: string;
  logo: UUID | null;

  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  headingFont: string;
  bodyFont: string;

  phone: string;
  email: string;
  whatsapp: string;
  telegram: string;
  instagram: string;
  facebook: string;
  youtube: string;
  address: string;

  supportedLocales: PublicSiteLocale[];
  defaultLocale: PublicSiteLocale;

  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  robotsIndex: boolean;
  robotsFollow: boolean;

  subdomain: string;
  pathSlug: string;
}

/** Ҳолати форма аз ҷавоби сервер. */
export function toFormState(settings: PublicSiteSettingsDto): SettingsFormState {
  return {
    isEnabled: settings.is_enabled,
    siteName: settings.site_name,
    tagline: settings.tagline,
    logo: settings.logo,
    primaryColor: settings.primary_color,
    secondaryColor: settings.secondary_color,
    accentColor: settings.accent_color,
    backgroundColor: settings.background_color,
    surfaceColor: settings.surface_color,
    textColor: settings.text_color,
    headingFont: settings.heading_font,
    bodyFont: settings.body_font,
    phone: settings.contact_phone,
    email: settings.contact_email,
    whatsapp: settings.whatsapp,
    telegram: settings.telegram,
    instagram: settings.instagram,
    facebook: settings.facebook,
    youtube: settings.youtube,
    address: settings.address,
    supportedLocales: [...settings.supported_locales],
    defaultLocale: settings.default_locale,
    seoTitle: settings.seo_title,
    seoDescription: settings.seo_description,
    seoKeywords: settings.seo_keywords,
    robotsIndex: settings.robots_index,
    robotsFollow: settings.robots_follow,
    subdomain: settings.subdomain,
    pathSlug: settings.path_slug,
  };
}

/** Бадани `PATCH` аз ҳолати форма (`expected_version`-ро api-client илова мекунад). */
export function toUpdateBody(form: SettingsFormState): PublicSiteSettingsUpdateBody {
  return {
    is_enabled: form.isEnabled,
    site_name: form.siteName.trim(),
    tagline: form.tagline.trim(),
    logo: form.logo,
    primary_color: form.primaryColor,
    secondary_color: form.secondaryColor,
    accent_color: form.accentColor,
    background_color: form.backgroundColor,
    surface_color: form.surfaceColor,
    text_color: form.textColor,
    heading_font: form.headingFont,
    body_font: form.bodyFont,
    contact_phone: form.phone.trim(),
    contact_email: form.email.trim(),
    whatsapp: form.whatsapp.trim(),
    telegram: form.telegram.trim(),
    instagram: form.instagram.trim(),
    facebook: form.facebook.trim(),
    youtube: form.youtube.trim(),
    address: form.address.trim(),
    supported_locales: [...form.supportedLocales],
    default_locale: form.defaultLocale,
    seo_title: form.seoTitle.trim(),
    seo_description: form.seoDescription.trim(),
    seo_keywords: form.seoKeywords.trim(),
    robots_index: form.robotsIndex,
    robots_follow: form.robotsFollow,
    subdomain: form.subdomain.trim(),
    path_slug: form.pathSlug.trim(),
  };
}

/**
 * Оё хато ихтилофи версия аст (409 `stale_version`)?
 *
 * `expected_version_required`/`invalid_expected_version` низ ҳамин тавр ҳал
 * мешаванд: ягона роҳи дурусти корбар — бор кардани маълумоти нав.
 */
export function isStaleError(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  return (
    error.status === 409 ||
    error.code === "stale_version" ||
    error.code === "conflict" ||
    error.code === "expected_version_required" ||
    error.code === "invalid_expected_version"
  );
}

/** Оё хато 400-и валидатсия аст (масалан, нашри сомонаи нопурра)? */
export function isValidationError(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === "validation_error";
}

/**
 * Рӯйхати блокерҳои нашр аз 422-и `business_rule_violation`.
 *
 * Backend (`publish_site`) ҳар камбудиро дар `details.missing` номбар мекунад
 * (`logo_required`, `contact_required`, …). Санҷиш duck-typed аст, на
 * `instanceof` — то шакли envelope кофӣ бошад ва рӯйхат ҳеҷ гоҳ ба паёми
 * умумии «хато» фурӯ наравад.
 */
export function publishBlockerCodes(error: unknown): string[] {
  if (typeof error !== "object" || error === null) return [];
  const { code, details } = error as { code?: unknown; details?: unknown };
  if (code !== "business_rule_violation") return [];
  if (typeof details !== "object" || details === null || Array.isArray(details)) return [];
  const missing = (details as { missing?: unknown }).missing;
  if (!Array.isArray(missing)) return [];
  return missing.filter((item): item is string => typeof item === "string");
}

function isDetailField(value: unknown): value is ApiErrorDetailField {
  return (
    typeof value === "object" &&
    value !== null &&
    "message" in value &&
    typeof (value as { message: unknown }).message === "string"
  );
}

/**
 * Рӯйхати паёмҳои хато аз `details`-и envelope.
 *
 * Ду шакли details дастгирӣ мешавад (ҳамон `ApiError.details`): массиви
 * `{field, code, message}` ва харитаи `майдон -> паём(ҳо)`. Ҳеҷ паём партофта
 * намешавад — корбар бояд ҲАМАи камбудиҳои нашрро бинад (§25).
 */
export function errorIssues(error: unknown): string[] {
  if (!(error instanceof ApiClientError)) return [];
  const details = error.details;
  if (Array.isArray(details)) {
    const issues = details
      .filter(isDetailField)
      .map((item) => (item.field ? `${item.field}: ${item.message}` : item.message));
    if (issues.length > 0) return issues;
  } else if (details !== null && typeof details === "object") {
    const issues = Object.entries(details).map(([field, value]) => {
      const text = Array.isArray(value) ? value.join("; ") : String(value);
      return `${field}: ${text}`;
    });
    if (issues.length > 0) return issues;
  }
  return error.message ? [error.message] : [];
}

/**
 * Вариантҳои фонт барои `<select>`.
 *
 * Қимати ҶОРИИ сервер ҳамеша дар рӯйхат мемонад, ҳатто агар аз allowlist-и
 * маҳаллӣ берун бошад — вагарна кушодани форма қимати мавҷударо «мехӯрд».
 */
export function fontOptions(current: string): readonly string[] {
  if (current !== "" && !PUBLIC_SITE_FONT_ALLOWLIST.includes(current)) {
    return [current, ...PUBLIC_SITE_FONT_ALLOWLIST];
  }
  return PUBLIC_SITE_FONT_ALLOWLIST;
}

/** Домени базавии сомонаҳои оммавӣ (env; dev — `localhost`, ниг. §8-и қарордод). */
export function publicBaseDomain(): string {
  const fromEnv =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_PUBLIC_BASE_DOMAIN : undefined;
  return fromEnv && fromEnv !== "" ? fromEnv : "localhost";
}

/** URL-и пурраи subdomain (танҳо барои НАМОИШ дар форма). */
export function subdomainUrl(subdomain: string): string {
  const base = publicBaseDomain();
  const scheme = base === "localhost" || base.endsWith(".localhost") ? "http" : "https";
  return subdomain === "" ? "" : `${scheme}://${subdomain}.${base}/`;
}

/** URL-и пурраи роҳи `/c/<slug>` (танҳо барои НАМОИШ). */
export function pathSlugUrl(pathSlug: string): string {
  const base = publicBaseDomain();
  const scheme = base === "localhost" || base.endsWith(".localhost") ? "http" : "https";
  return pathSlug === "" ? "" : `${scheme}://${base}/c/${pathSlug}/`;
}
