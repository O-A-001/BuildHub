// JSON-LD-и каталоги хонаҳо (Phase 4.5 §53).
//
// ЧАРО МОДУЛИ ҶУДОГОНА, НА КОД ДАР `page.tsx`: сохтани graph қоидаҳои
// бехатарии зиёде дорад (нархи пинҳон, ҳолати дастрасӣ, escape) ва ҳар яки
// онҳо бояд ҷудогона санҷида шавад. Дар дохили компоненти саҳифа ин мантиқ
// бе render-и пурраи SSR санҷиданашаванда мебуд.
//
// ҚОИДАҲОИ ҚАТЪӢ (§53 — вайрон кардани ҳар яке маънои маълумоти сохта дорад):
//
//   1. Саҳифаи `noindex` (ҳар филтр/ҷустуҷӯ/тартиб/саҳифаи 2+/пешнамоиш)
//      JSON-LD ҲЕҶ ГОҲ намегирад. Сабаб: JSON-LD барои crawler аст, ва мо
//      маҳз ба ҳамон crawler гуфтем, ки ин вариантро индекс накунад;
//      додани маълумоти сохторӣ дар саҳифаи noindex сигнали зиддунақиз аст
//      ва нусхаҳои такрории ҳамон рӯйхатро ба индекс медиҳад.
//   2. `offers` ТАНҲО вақте, ки нарх ВОҚЕАН оммавист (`price !== null` ва
//      қимати дурусти мусбат). `show_price=false` -> backend `price: null`
//      медиҳад -> ҳеҷ offer. Нархи «тахминӣ» сохта НАМЕШАВАД.
//   3. `availability`: танҳо воҳиди ВОҚЕАН дастрас `InStock` мегирад.
//      Ҳолати номаълум низ ба `OutOfStock` меафтад (fail-safe), то хатои
//      нави mapping ҳеҷ гоҳ ба дурӯғи «дастрас аст» табдил наёбад.
//   4. Ҳеҷ идентификатори дохилӣ (ID-и unit, банд, муштарӣ, агент).
//      Ин ҷо ТАНҲО ҳамон маълумоте меояд, ки аллакай дар DOM-и корт ҳаст.
//   5. Ҳамаи қиматҳо тавассути `serializeJsonLd` мебароянд (escape-и `<`).

import { apartmentBuildingPath } from "./facets";
import type { ApartmentCatalogItem, ApartmentStatus } from "./types";

/**
 * Ҳадди аксари элементи `ItemList`.
 *
 * Андозаи максималии саҳифаи каталог 48 аст (§6), пас дар амал ин ҳад ҳеҷ
 * гоҳ ба кор намеравад — вале агар backend боре зиёдтар барорад, JSON-LD
 * ба ҳаҷми беназорат намерасад.
 */
export const APARTMENT_JSON_LD_MAX_ITEMS = 48;

/** `Offer.availability` — mapping-и ягона аз ҳолати оммавии §3. */
export const APARTMENT_AVAILABILITY: Readonly<Record<ApartmentStatus, string>> = {
  // Воқеан барои фурӯш кушода.
  available: "https://schema.org/InStock",
  // Банд аст: харида намешавад, вале ФУРӮХТА ҳам нашудааст — мӯҳлати банд
  // метавонад гузарад ва воҳид баргардад. `SoldOut` ин ҷо дурӯғ мебуд,
  // `LimitedAvailability` бошад маънои «ҳанӯз харида мешавад»-ро медиҳад.
  reserved: "https://schema.org/OutOfStock",
  // Фурӯхта шуд — ҳолати ниҳоӣ.
  sold: "https://schema.org/SoldOut",
  // Баста/таъмир/барои фурӯш нест — дастнорас, вале на фурӯхта.
  not_available: "https://schema.org/OutOfStock",
};

/** Ҳолати номаълум ҳеҷ гоҳ `InStock` намегирад. */
const AVAILABILITY_FALLBACK = "https://schema.org/OutOfStock";

export interface ApartmentJsonLdOptions {
  /** Локали ҷорӣ (`inLanguage`). */
  locale: string;
  /** Решаи сайт: `origin + prefix`, бе слэши охир. */
  siteBase: string;
  /** URL-и мутлақи саҳифаи асосии ҳамин локал. */
  homeUrl: string;
  /** URL-и каноникӣ — ҲАМЕША route-и базавии каталог, бе query. */
  canonical: string;
  /** Номи ширкат (гиреҳи `Organization`). */
  organizationName: string;
  /** Логотипи ширкат, агар бошад. */
  organizationLogo?: string | null;
  /** Номи сайт (қадами аввали breadcrumb). */
  siteName: string;
  /** Сарлавҳаи саҳифа (номи `CollectionPage` ва қадами дуюми breadcrumb). */
  pageTitle: string;
  /** Тавсифи кӯтоҳи саҳифа. */
  pageDescription?: string | null;
  /**
   * Натиҷаҳои саҳифаи ҷорӣ.
   *
   * `null` маънои «маълумот нест» (хатои дархост) -> ҳеҷ JSON-LD: рӯйхати
   * холиро ҳамчун «ҳеҷ хона нест» нишон додан маълумоти нодуруст мебуд.
   * Массиви холӣ бошад ҳолати ВОҚЕАН холӣ аст -> `ItemList` бо 0 элемент.
   */
  items: readonly ApartmentCatalogItem[] | null;
  /** Оё саҳифа индексатсия мешавад? `false` -> ҳеҷ JSON-LD. */
  indexable: boolean;
  /** Оё route-и тафсилот вуҷуд дорад? (то Phase 4.6 — не). */
  detailEnabled: boolean;
}

/** Сатри Decimal-и дуруст ё `null` (float ҳеҷ гоҳ сохта намешавад). */
function decimalString(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text === "" || !/^-?\d+(\.\d+)?$/.test(text)) return null;
  return Number.isFinite(Number(text)) ? text : null;
}

/** Сатри Decimal-и МУСБАТ (нархи 0/манфӣ қимати нодуруст аст). */
function positiveDecimal(value: string | null | undefined): string | null {
  const text = decimalString(value);
  if (text === null) return null;
  return Number(text) > 0 ? text : null;
}

/** Коди валютаи ISO-4217 (се ҳарф) ё `null`. */
function currencyCode(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(text) ? text : null;
}

/**
 * Адади бутуни МУСБАТ ё `null`.
 *
 * Backend барои `rooms`/`bedrooms`/`bathrooms` ҳамеша адад медиҳад (майдони
 * ғайри-null), ва `0` маънои «нишон дода нашудааст» дорад, на «сифр ҳуҷра».
 * Гузоштани `numberOfRooms: 0` ба crawler маълумоти дурӯғ медод, бинобар ин
 * сифр ҳамчун «нест» баррасӣ мешавад — маҳз ҳамон қоидае, ки корт истифода
 * мебарад. (Барои ошёна ин қоида ТАТБИҚ НАМЕШАВАД: партер воқеан `0` аст.)
 */
function counter(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * Роҳи дохилӣ -> URL-и мутлақ.
 *
 * Танҳо роҳи мутлақи дохилӣ (`/tg/...`) қабул мешавад: қимати нофаҳмо
 * (роҳи нисбӣ, схемаи бегона) ба JSON-LD намебарояд.
 */
function absolutePath(siteBase: string, path: string | null | undefined): string | null {
  if (typeof path !== "string") return null;
  const text = path.trim();
  if (text === "" || !text.startsWith("/")) return null;
  return `${siteBase}${text}`;
}

/** URL-и мутлақи http(s) ё `null` (media-и backend presigned меояд). */
function absoluteHttpUrl(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return /^https?:\/\//i.test(text) ? text : null;
}

/** Сатри ғайрихолӣ ё `null`. */
function text(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/** `Offer` — танҳо барои нархи ВОҚЕАН оммавӣ. */
function buildOffer(
  item: ApartmentCatalogItem,
  url: string | null,
): Record<string, unknown> | null {
  const price = positiveDecimal(item.price);
  // `price === null` = нархи пинҳон (`show_price=false`) ё нарх нест ё
  // қимати нодуруст. Дар ҳар се ҳолат offer сохта НАМЕШАВАД.
  if (price === null) return null;
  const currency = currencyCode(item.currency);
  // Бе валюта нарх маънои муайян надорад -> ҳеҷ offer (§4: ҳеҷ табдил).
  if (currency === null) return null;

  const offer: Record<string, unknown> = {
    "@type": "Offer",
    // Сатр, на адад — талаботи худи schema.org барои дурустии Decimal.
    price,
    priceCurrency: currency,
    // `status === null` = профил ҳолатро нишон намедиҳад. Дар ин ҳолат ҳам
    // fail-safe амал мекунад: ҳолати номаълум ҲЕҶ ГОҲ `InStock` намегирад.
    availability:
      item.status === null
        ? AVAILABILITY_FALLBACK
        : (APARTMENT_AVAILABILITY[item.status] ?? AVAILABILITY_FALLBACK),
  };
  if (url !== null) offer.url = url;
  return offer;
}

/** Як хона ҳамчун гиреҳи schema.org. */
function buildApartmentNode(
  item: ApartmentCatalogItem,
  options: ApartmentJsonLdOptions,
): Record<string, unknown> {
  const url = options.detailEnabled ? absolutePath(options.siteBase, item.detail_path) : null;
  const node: Record<string, unknown> = {
    // Ду навъ якҷоя: `Apartment` майдонҳои физикӣ (`numberOfRooms`,
    // `floorSize`) медиҳад, `Product` бошад `offers`-ро эътибор мебахшад —
    // `Place` (волиди `Apartment`) `offers` надорад.
    "@type": ["Apartment", "Product"],
    name: item.title,
  };
  if (url !== null) node.url = url;

  const image = absoluteHttpUrl(item.image);
  if (image !== null) node.image = image;

  const rooms = counter(item.rooms);
  if (rooms !== null) node.numberOfRooms = rooms;
  const bedrooms = counter(item.bedrooms);
  if (bedrooms !== null) node.numberOfBedrooms = bedrooms;
  const bathrooms = counter(item.bathrooms);
  if (bathrooms !== null) node.numberOfBathroomsTotal = bathrooms;

  const area = positiveDecimal(item.total_area);
  if (area !== null) {
    node.floorSize = {
      "@type": "QuantitativeValue",
      value: area,
      // UN/CEFACT: метри мураббаъ.
      unitCode: "MTK",
    };
  }

  // `floor` ОБЪЕКТ аст ва вақте `show_floor=false` бошад `null` меояд.
  // `floorLevel`-и schema.org рақами ошёнаро мехоҳад, на барчаспи матниро.
  const floorNumber = item.floor?.number;
  if (typeof floorNumber === "number" && Number.isFinite(floorNumber)) {
    node.floorLevel = String(floorNumber);
  }

  const buildingTitle = item.building ? text(item.building.title) : null;
  if (buildingTitle !== null) {
    const place: Record<string, unknown> = { "@type": "Place", name: buildingTitle };
    // Корт роҳи бинороро НАМЕДИҲАД (backend танҳо `slug`+`title` мефиристад);
    // он аз route-и воқеии сайт сохта мешавад ва танҳо вақте, ки лоиҳа низ
    // намоён аст — route-и бино зери лоиҳа ҷойгир аст.
    const buildingUrl = absolutePath(options.siteBase, apartmentBuildingPath(item, options.locale));
    if (buildingUrl !== null) place.url = buildingUrl;
    node.containedInPlace = place;
  }

  const offer = buildOffer(item, url);
  if (offer !== null) node.offers = offer;

  return node;
}

/**
 * Graph-и JSON-LD-и каталог ё `null`, агар саҳифа онро нагирад.
 *
 * `null` бармегардад вақте: саҳифа noindex аст (филтр/ҷустуҷӯ/пешнамоиш) ё
 * маълумоти каталог умуман гирифта нашуд.
 */
export function buildApartmentCatalogJsonLd(
  options: ApartmentJsonLdOptions,
): Record<string, unknown> | null {
  if (!options.indexable) return null;
  if (options.items === null) return null;

  const organizationId = `${options.siteBase}/#organization`;
  const breadcrumbId = `${options.canonical}#breadcrumb`;
  const itemListId = `${options.canonical}#apartments`;

  const items = options.items.slice(0, APARTMENT_JSON_LD_MAX_ITEMS);
  const organization: Record<string, unknown> = {
    "@type": "Organization",
    "@id": organizationId,
    name: options.organizationName,
    url: options.homeUrl,
  };
  const logo = text(options.organizationLogo);
  if (logo !== null) organization.logo = logo;

  const collectionPage: Record<string, unknown> = {
    "@type": "CollectionPage",
    "@id": options.canonical,
    url: options.canonical,
    name: options.pageTitle,
    inLanguage: options.locale,
    breadcrumb: { "@id": breadcrumbId },
    publisher: { "@id": organizationId },
    mainEntity: { "@id": itemListId },
  };
  const description = text(options.pageDescription);
  if (description !== null) collectionPage.description = description;

  return {
    "@context": "https://schema.org",
    "@graph": [
      organization,
      {
        "@type": "BreadcrumbList",
        "@id": breadcrumbId,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: options.siteName || options.organizationName,
            item: options.homeUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: options.pageTitle,
            item: options.canonical,
          },
        ],
      },
      collectionPage,
      {
        "@type": "ItemList",
        "@id": itemListId,
        // Шумораи ВОҚЕИИ элементҳои ҳамин саҳифа, на `count`-и умумии
        // каталог: `ItemList` маҳз ҳамин рӯйхатро тавсиф мекунад.
        numberOfItems: items.length,
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        itemListElement: items.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          item: buildApartmentNode(item, options),
        })),
      },
    ],
  };
}

/**
 * JSON-и бехатар барои `<script type="application/ld+json">`.
 *
 * Ҳар `<` ба escape-и Unicode табдил меёбад — ин ягона аломатест, ки метавонад
 * блокро пеш аз вақт бандад (`</script>`), ва ҳамон усули саҳифаҳои
 * мавҷудаи 4.2–4.4 аст (як услуб дар тамоми сайт).
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value ?? null).replace(/</g, "\\u003c");
}
