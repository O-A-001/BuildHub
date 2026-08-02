// Сатрҳои ҷадвали муқоиса.
//
// Ҷудо аз компонент нигоҳ дошта мешавад, то мантиқи «кадом сатр, кадом қимат»
// БЕ DOM санҷида шавад ва компонент танҳо render кунад.
//
// ҚОИДАҲО:
//   * ҳеҷ қимати сохта: агар tenant майдонеро пинҳон карда бошад ё маълумот
//     набошад, катак ХОЛӢ мемонад ва дар render «—» мегирад;
//   * нарх аз ҳамон сиёсати §4-и Phase 4.5 мегузарад (`formatPrice`), яъне
//     нархи пинҳон матни калиди backend-ро мегирад, на рақами тахминӣ;
//   * сатре, ки барои ҲАМАИ квартираҳо холист, тамоман сохта намешавад —
//     ҷадвали 16-сатраи холӣ ба муқоиса халал мерасонад.

import type { Locale } from "@buildhub/i18n";

import {
  formatApartmentStatus,
  formatArea,
  formatFeature,
  formatFinishing,
  formatOrientation,
  formatPrice,
  formatPricePerM2,
  type Translate,
} from "../favorites/format";
import { FAV } from "../favorites/messages";
import type { PublicApartmentCard } from "../favorites/types";

/** Як сатри ҷадвал. */
export interface CompareRow {
  /** Калиди устувори React. */
  key: string;
  /** Калиди i18n-и сарлавҳаи сатр. */
  labelKey: string;
  /** `list` -> катак рӯйхати `<ul>` мегирад, `text` -> матни оддӣ. */
  kind: "text" | "list";
  /** Барои ҳар квартира як рӯйхати қиматҳо (матн -> як банд ё холӣ). */
  values: string[][];
}

interface RowSpec {
  key: string;
  labelKey: string;
  kind: "text" | "list";
  /** Сатр ҳатто вақте ҳама холӣ бошад, боқӣ мемонад (нарх ва ҳолат). */
  always?: boolean;
  read: (card: PublicApartmentCard, locale: Locale, t: Translate) => string[];
}

const numberValue = (value: number | null): string[] =>
  value === null ? [] : [String(value)];

const textValue = (value: string): string[] => (value.trim() === "" ? [] : [value.trim()]);

const ROW_SPECS: readonly RowSpec[] = [
  {
    key: "project",
    labelKey: FAV.rowProject,
    kind: "text",
    read: (card) => textValue(card.project?.title ?? ""),
  },
  {
    key: "building",
    labelKey: FAV.rowBuilding,
    kind: "text",
    read: (card) => textValue(card.building?.title ?? ""),
  },
  {
    key: "floor",
    labelKey: FAV.rowFloor,
    kind: "text",
    read: (card) => {
      const label = card.floor?.label ?? "";
      if (label.trim() !== "") return [label.trim()];
      const number = card.floor?.number;
      return number === null || number === undefined ? [] : [String(number)];
    },
  },
  {
    key: "rooms",
    labelKey: FAV.rowRooms,
    kind: "text",
    read: (card) => numberValue(card.rooms),
  },
  {
    key: "bedrooms",
    labelKey: FAV.rowBedrooms,
    kind: "text",
    read: (card) => numberValue(card.bedrooms),
  },
  {
    key: "bathrooms",
    labelKey: FAV.rowBathrooms,
    kind: "text",
    read: (card) => numberValue(card.bathrooms),
  },
  {
    key: "total_area",
    labelKey: FAV.rowTotalArea,
    kind: "text",
    read: (card, locale, t) => textValue(formatArea(locale, card.total_area, t)),
  },
  {
    key: "living_area",
    labelKey: FAV.rowLivingArea,
    kind: "text",
    read: (card, locale, t) => textValue(formatArea(locale, card.living_area, t)),
  },
  {
    key: "kitchen_area",
    labelKey: FAV.rowKitchenArea,
    kind: "text",
    read: (card, locale, t) => textValue(formatArea(locale, card.kitchen_area, t)),
  },
  {
    key: "price",
    labelKey: FAV.rowPrice,
    kind: "text",
    always: true,
    read: (card, locale, t) => textValue(formatPrice(locale, card, t)),
  },
  {
    key: "price_per_m2",
    labelKey: FAV.rowPricePerM2,
    kind: "text",
    read: (card, locale, t) => textValue(formatPricePerM2(locale, card, t)),
  },
  {
    key: "status",
    labelKey: FAV.rowStatus,
    kind: "text",
    always: true,
    read: (card, _locale, t) => textValue(formatApartmentStatus(card.status, t)),
  },
  {
    key: "finishing",
    labelKey: FAV.rowFinishing,
    kind: "text",
    read: (card, _locale, t) => textValue(formatFinishing(card.finishing, t)),
  },
  {
    key: "balconies",
    labelKey: FAV.rowBalconies,
    kind: "text",
    read: (card) => numberValue(card.balconies),
  },
  {
    key: "orientation",
    labelKey: FAV.rowOrientation,
    kind: "text",
    read: (card, _locale, t) => textValue(formatOrientation(card.orientation, t)),
  },
  {
    key: "features",
    labelKey: FAV.rowFeatures,
    kind: "list",
    read: (card) => card.features.map(formatFeature).filter((text) => text !== ""),
  },
];

/** Сатрҳои ҷадвал барои маҷмӯи квартираҳои додашуда. */
export function buildCompareRows(
  cards: readonly PublicApartmentCard[],
  locale: Locale,
  t: Translate,
): CompareRow[] {
  const rows: CompareRow[] = [];
  for (const spec of ROW_SPECS) {
    const values = cards.map((card) => spec.read(card, locale, t));
    const hasValue = values.some((entry) => entry.length > 0);
    if (!hasValue && spec.always !== true) continue;
    rows.push({ key: spec.key, labelKey: spec.labelKey, kind: spec.kind, values });
  }
  return rows;
}
