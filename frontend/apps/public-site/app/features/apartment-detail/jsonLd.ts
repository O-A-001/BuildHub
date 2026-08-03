// JSON-LD-и саҳифаи тафсилоти квартира (Phase 4.6).
//
// ҚОИДАҲО — АЙНАН ҳамонҳое, ки Phase 4.5 барои каталог гузошт (§53); ҳар
// вайронии онҳо маънои маълумоти СОХТА дар индекси ҷустуҷӯ дорад:
//
//   1. Саҳифаи `noindex` (пешнамоиш) JSON-LD ҲЕҶ ГОҲ намегирад — маълумоти
//      сохторӣ дар саҳифае, ки худамон гуфтем индекс накун, сигнали
//      зиддунақиз аст. Манбаи қарор `seo.robots`-и BACKEND аст, на тахмини
//      frontend: як манбаи ҳақиқат.
//   2. `offers` ТАНҲО вақте, ки нарх ВОҚЕАН оммавист (`price !== null` ва
//      қимати мусбат) ва валютаи дуруст дорад. Нархи «тахминӣ» сохта
//      НАМЕШАВАД.
//   3. `availability`: танҳо воҳиди ВОҚЕАН дастрас `InStock`; ҳолати номаълум
//      ё пинҳон ба `OutOfStock` меафтад (fail-safe).
//   4. Ҳеҷ идентификатори дохилӣ — танҳо ҳамон маълумоте, ки дар DOM ҳаст.
//   5. Ҳамаи қиматҳо тавассути `serializeJsonLd` мебароянд (escape-и `<`).

import type {
  ApartmentDetail,
  ApartmentDetailStatus,
  ApartmentFeature,
} from "./types";

/** `Offer.availability` — ҳамон mapping-и каталог (як манбаъ, ду саҳифа). */
export const DETAIL_AVAILABILITY: Readonly<Record<ApartmentDetailStatus, string>> = {
  available: "https://schema.org/InStock",
  // Банд аст: харида намешавад, вале ФУРӮХТА ҳам нашудааст.
  reserved: "https://schema.org/OutOfStock",
  sold: "https://schema.org/SoldOut",
  not_available: "https://schema.org/OutOfStock",
};

const AVAILABILITY_FALLBACK = "https://schema.org/OutOfStock";

export interface ApartmentDetailJsonLdOptions {
  detail: ApartmentDetail;
  locale: string;
  /** Решаи сайт: `origin + prefix`, бе слэши охир. */
  siteBase: string;
  /** URL-и мутлақи саҳифаи асосии ҳамин локал. */
  homeUrl: string;
  /** URL-и каноникии худи ҳамин саҳифа. */
  canonical: string;
  organizationName: string;
  organizationLogo?: string | null;
  siteName: string;
}

function text(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function positiveDecimal(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "" || !/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const numeric = Number(trimmed);
  return Number.isFinite(numeric) && numeric > 0 ? trimmed : null;
}

function currencyCode(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}

function counter(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Number.isInteger(value) && value >= 0 ? value : null;
}

function absoluteHttpUrl(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  return /^https?:\/\//i.test(value.trim()) ? value.trim() : null;
}

function absolutePath(siteBase: string, path: string | null | undefined): string | null {
  if (typeof path !== "string") return null;
  const trimmed = path.trim();
  if (trimmed === "" || !trimmed.startsWith("/")) return null;
  return `${siteBase}${trimmed}`;
}

/** Хусусиятҳо ҳамчун `amenityFeature` — танҳо номи оммавии таҳриршуда. */
function amenities(features: readonly ApartmentFeature[]): Record<string, unknown>[] {
  return features
    .map((feature) => text(feature.name))
    .filter((name): name is string => name !== null)
    .map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true }));
}

function buildOffer(detail: ApartmentDetail, url: string): Record<string, unknown> | null {
  const price = positiveDecimal(detail.price);
  // `null` = нархи пинҳон (`show_price=false`), нарх нест ё қимати нодуруст.
  if (price === null) return null;
  const currency = currencyCode(detail.currency);
  // Бе валюта нарх маънои муайян надорад (§4: ҳеҷ табдили валюта).
  if (currency === null) return null;
  return {
    "@type": "Offer",
    price,
    priceCurrency: currency,
    availability:
      detail.status === null
        ? AVAILABILITY_FALLBACK
        : (DETAIL_AVAILABILITY[detail.status] ?? AVAILABILITY_FALLBACK),
    url,
  };
}

/**
 * Graph-и саҳифаи тафсилот ё `null`, агар саҳифа онро нагирад.
 *
 * `null` бармегардад вақте, ки backend худаш саҳифаро `noindex` эълон
 * кардааст (пешнамоиш).
 */
export function buildApartmentDetailJsonLd(
  options: ApartmentDetailJsonLdOptions,
): Record<string, unknown> | null {
  const { detail } = options;
  if (!detail.seo.robots.startsWith("index")) return null;

  const organizationId = `${options.siteBase}/#organization`;
  const breadcrumbId = `${options.canonical}#breadcrumb`;
  const productId = `${options.canonical}#apartment`;

  const organization: Record<string, unknown> = {
    "@type": "Organization",
    "@id": organizationId,
    name: options.organizationName,
    url: options.homeUrl,
  };
  const logo = text(options.organizationLogo);
  if (logo !== null) organization.logo = logo;

  const apartment: Record<string, unknown> = {
    // Ду навъ якҷоя: `Apartment` майдонҳои физикӣ медиҳад, `Product` бошад
    // `offers`-ро эътибор мебахшад (`Place` `offers` надорад).
    "@type": ["Apartment", "Product"],
    "@id": productId,
    name: detail.title,
    url: options.canonical,
  };

  const description = text(detail.description) ?? text(detail.short_description);
  if (description !== null) apartment.description = description;

  const images = detail.gallery
    .map((image) => absoluteHttpUrl(image.url))
    .filter((url): url is string => url !== null);
  if (images.length > 0) apartment.image = images;

  const rooms = counter(detail.rooms);
  if (rooms !== null) apartment.numberOfRooms = rooms;
  const bedrooms = counter(detail.bedrooms);
  if (bedrooms !== null) apartment.numberOfBedrooms = bedrooms;
  const bathrooms = counter(detail.bathrooms);
  if (bathrooms !== null) apartment.numberOfBathroomsTotal = bathrooms;

  const area = positiveDecimal(detail.total_area);
  if (area !== null) {
    // UN/CEFACT: метри мураббаъ.
    apartment.floorSize = { "@type": "QuantitativeValue", value: area, unitCode: "MTK" };
  }
  // `floor === null` маънои `show_floor=false` — ҳамон тавр берун намебарояд.
  if (detail.floor !== null) apartment.floorLevel = String(detail.floor.number);

  const buildingTitle = detail.building ? text(detail.building.title) : null;
  if (buildingTitle !== null) {
    const place: Record<string, unknown> = { "@type": "Place", name: buildingTitle };
    const buildingUrl = absolutePath(options.siteBase, detail.building?.detail_path);
    if (buildingUrl !== null) place.url = buildingUrl;
    apartment.containedInPlace = place;
  }

  const features = amenities(detail.features);
  if (features.length > 0) apartment.amenityFeature = features;

  const offer = buildOffer(detail, options.canonical);
  if (offer !== null) apartment.offers = offer;

  const crumbs = [
    { name: options.siteName || options.organizationName, item: options.homeUrl },
    ...detail.breadcrumbs.map((crumb) => ({
      name: crumb.label,
      item: `${options.siteBase}${crumb.path}`,
    })),
  ];

  return {
    "@context": "https://schema.org",
    "@graph": [
      organization,
      {
        "@type": "BreadcrumbList",
        "@id": breadcrumbId,
        itemListElement: crumbs.map((crumb, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: crumb.name,
          item: crumb.item,
        })),
      },
      {
        "@type": "ItemPage",
        "@id": options.canonical,
        url: options.canonical,
        name: detail.seo.title || detail.title,
        inLanguage: options.locale,
        breadcrumb: { "@id": breadcrumbId },
        publisher: { "@id": organizationId },
        mainEntity: { "@id": productId },
      },
      apartment,
    ],
  };
}

/**
 * JSON-и бехатар барои `<script type="application/ld+json">`.
 *
 * Ҳар `<` ба escape-и Unicode табдил меёбад — ягона аломатест, ки метавонад
 * блокро пеш аз вақт бандад (`</script>`). Ҳамон усули саҳифаҳои 4.2–4.5.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value ?? null).replace(/</g, "\\u003c");
}
