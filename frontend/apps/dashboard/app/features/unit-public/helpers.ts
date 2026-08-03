"use client";

// Ёварони муштараки муҳаррири профили оммавии объект ва панели bulk.
//
// Ҳеҷ матни корбар ин ҷо нест — ҳамааш аз `@buildhub/i18n` меояд. Ҳеҷ қоидаи
// бизнес ин ҷо такрор намешавад: монеаҳои нашрро backend меҳисобад, ин ҷо
// танҳо аз envelope-и хато хонда мешавад.

import { ApiClientError } from "@buildhub/api-client";
import type {
  UnitPublicProfileDto,
  UnitPublicTranslationDto,
} from "@buildhub/api-client";
import { errorMessage, type Locale } from "@buildhub/i18n";
import { PUBLIC_SITE_LOCALES, type PublicSiteLocale } from "@buildhub/types";

/**
 * Оё хато нишони версияи кӯҳна аст?
 *
 * Backend барои профили объект `err.Conflict`-и `UNIT_STALE_VERSION` медиҳад —
 * он ҳамчун 409 бо рамзи `conflict` ё `stale_version` мерасад. Ҳар се аломат
 * санҷида мешавад, то тағйири номи рамз диалоги reload-ро гум накунад.
 */
export function isStaleVersionError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.status === 409 ||
      error.code === "stale_version" ||
      error.code === "conflict")
  );
}

/** Матни маҳаллисозишудаи хато (`error.<code>`-и луғати асосӣ). */
export function apiErrorText(
  locale: Locale,
  raised: unknown,
  unknownText: string,
): string {
  if (raised instanceof ApiClientError) {
    return errorMessage(locale, raised.code, raised.message);
  }
  return unknownText;
}

/**
 * Монеаҳои нашр аз `details.missing`-и ҷавоби 400
 * (`UNIT_PUBLISH_VALIDATION_FAILED`). Агар шакл дигар бошад — рӯйхати холӣ,
 * то UI ҳеҷ гоҳ маълумоти хомро ба корбар нишон надиҳад.
 */
export function publishBlockersOf(raised: unknown): string[] {
  if (!(raised instanceof ApiClientError)) return [];
  const details = raised.details;
  if (!details || Array.isArray(details)) return [];
  const missing = (details as Record<string, unknown>).missing;
  if (!Array.isArray(missing)) return [];
  return missing.filter((row): row is string => typeof row === "string");
}

export function emptyUnitTranslation(
  locale: PublicSiteLocale,
): UnitPublicTranslationDto {
  return { locale, public_title: "", short_description: "" };
}

/**
 * Ҳар се локал ҳатман сатри худро дорад (тартиби устувор), то tab-ҳо ҳеҷ гоҳ
 * ба `undefined` нарасанд ва PATCH локали холиро гум накунад.
 */
export function normalizeUnitProfile(
  profile: UnitPublicProfileDto,
): UnitPublicProfileDto {
  return {
    ...profile,
    translations: PUBLIC_SITE_LOCALES.map(
      (locale) =>
        profile.translations.find((row) => row.locale === locale) ??
        emptyUnitTranslation(locale),
    ),
  };
}
