// Мутобиқсозии метадодаи ХОМи backend ба модели намоиши UI.
//
// ЧАРО ИН ҚАБАТ ВУҶУД ДОРАД: backend вариантҳои филтрро дар шакли ХОМ медиҳад
// ва барои `finishing`/`orientations`/`statuses` ҲЕҶ БАРЧАСП намедиҳад — танҳо
// коди enum. Қоидаи қатъии лоиҳа «ҳеҷ enum-и хом дар UI» аст, бинобар ин
// барчасп ҳамин ҷо аз луғати `@buildhub/i18n` гирифта мешавад
// (`public.apartments.finishing.*`, `…orientation.*`, `…status.*` — ҳар се дар
// ҳар се забон мавҷуданд).
//
// Ҳамчунин ин ҷо занҷири вобастагии лоиҳа -> бино -> ошёна татбиқ мешавад.
// Backend рӯйхатҳои `buildings`/`floors`-ро ҲАМВОР бо истиноди бозгашт
// (`building.project`, `floor.building`) медиҳад; агар дархост бо параметрҳои
// `project`/`building` рафта бошад, backend аллакай онҳоро маҳдуд кардааст ва
// филтри ин ҷо бетаъсир мемонад — яъне ду қабат ба ҳам зид намешаванд.

import type { Translate } from "./format";
import type {
  ApartmentCatalogItem,
  ApartmentFilterOptions,
  ApartmentQuery,
} from "./types";

/** Модели намоиши як варианти филтр (ҳамон шакл барои ҳамаи гурӯҳҳо). */
export interface ApartmentFacetOption {
  value: string;
  label: string;
  count: number;
}

/**
 * Барчаспи enum аз луғат.
 *
 * `translate` барои калиди нобуда ХУДИ калидро бармегардонад, бинобар ин
 * қимати ношинос (масалан `orientation`-и нав дар backend) ба саҳифа ҳамчун
 * `public.apartments.orientation.xyz` намебарояд: агар тарҷума набошад, ба
 * қимати хом бармегардем, ки ҳадди ақал кӯтоҳ ва хонданист.
 */
function enumLabel(t: Translate, namespace: string, code: string): string {
  if (code === "") return "";
  const key = `public.apartments.${namespace}.${code}`;
  const label = t(key);
  return label === key ? code : label;
}

/** Барчаспи ҳолати оммавӣ (`available` -> «Дастрас»). */
export function apartmentStatusLabel(t: Translate, code: string): string {
  return enumLabel(t, "status", code);
}

/**
 * Барчаспи ороиш.
 *
 * Аввал барчаспи BACKEND (`finishing_label`), баъд луғат. Тартиб маҳз ҳамин
 * аст, зеро ширкат метавонад ороиши худро дошта бошад, ки дар луғати мо нест.
 */
export function apartmentFinishingLabel(
  t: Translate,
  code: string,
  backendLabel?: string | null,
): string {
  const provided = (backendLabel ?? "").trim();
  if (provided !== "") return provided;
  return enumLabel(t, "finishing", code);
}

/** Барчаспи самт (ҳамон тартиби `apartmentFinishingLabel`). */
export function apartmentOrientationLabel(
  t: Translate,
  code: string,
  backendLabel?: string | null,
): string {
  const provided = (backendLabel ?? "").trim();
  if (provided !== "") return provided;
  return enumLabel(t, "orientation", code);
}

/**
 * Барчаспи манзара аз тиреза (`view_type`).
 *
 * ЛУҒАТИ МАҲАЛЛӢ НЕСТ — ҳамон сабабе, ки дар эзоҳи поён: namespace-и
 * `public.apartments.view.*` аллакай ба намуди НАМОИШ (тӯр/рӯйхат) тааллуқ
 * дорад ва истифодаи он барои «манзара аз тиреза» ду маънои гуногунро ба як
 * калид мебаст. Бинобар ин манбаи ЯГОНА барчаспи backend аст
 * (`public_catalog.PUBLIC_VIEW_TYPE_LABELS`), ва агар он набошад, худи код
 * бармегардад — беҳтар аз калиди нодуруст.
 *
 * КАМБУДИИ БАСТАШУДА: саҳифаи тафсилот `detail.view_type`-и ХОМро дар ҳамон
 * `<dl>` render мекард, ду сатр поёнтар аз `finishing`/`orientation`, ки
 * аллакай барчасп гирифта буданд.
 */
export function apartmentViewTypeLabel(code: string, backendLabel?: string | null): string {
  const provided = (backendLabel ?? "").trim();
  return provided !== "" ? provided : code;
}

// ЭЗОҲ: барои facet-и `view_types` (филтри каталог) барчасп сохта НАМЕШАВАД —
// ин facet дар UI ҳанӯз нишон дода намешавад.

// --- Рӯйхатҳои вариантҳо ------------------------------------------------------

export function projectFacets(options: ApartmentFilterOptions | null): ApartmentFacetOption[] {
  return (options?.projects ?? []).map((project) => ({
    value: project.slug,
    // Сарлавҳаи холии snapshot набояд варианти беном созад.
    label: project.title || project.slug,
    count: project.count,
  }));
}

/** Биноҳои лоиҳаи интихобшуда (бе лоиҳа — рӯйхати холӣ). */
export function buildingFacets(
  options: ApartmentFilterOptions | null,
  projectSlug: string,
): ApartmentFacetOption[] {
  if (projectSlug === "") return [];
  return (options?.buildings ?? [])
    .filter((building) => building.project === projectSlug)
    .map((building) => ({
      value: building.slug,
      label: building.title || building.slug,
      count: building.count,
    }));
}

/** Ошёнаҳои бинои интихобшуда (бе бино — рӯйхати холӣ). */
export function floorFacets(
  options: ApartmentFilterOptions | null,
  buildingSlug: string,
): ApartmentFacetOption[] {
  if (buildingSlug === "") return [];
  return (options?.floors ?? [])
    .filter((floor) => floor.building === buildingSlug)
    .map((floor) => ({
      value: floor.identifier,
      label: floor.label || String(floor.number),
      count: floor.count,
    }));
}

export function unitTypeFacets(options: ApartmentFilterOptions | null): ApartmentFacetOption[] {
  return (options?.unit_types ?? []).map((unitType) => ({
    value: unitType.code,
    label: unitType.name || unitType.code,
    count: unitType.count,
  }));
}

/** Ҳуҷраҳо/хобгоҳҳо: `value`-и ададӣ ба сатри филтр табдил меёбад. */
export function numberFacets(
  rows: readonly { value: number; count: number }[] | undefined,
): ApartmentFacetOption[] {
  return (rows ?? []).map((row) => ({
    value: String(row.value),
    label: String(row.value),
    count: row.count,
  }));
}

export function statusFacets(
  options: ApartmentFilterOptions | null,
  t: Translate,
): ApartmentFacetOption[] {
  return (options?.statuses ?? []).map((row) => ({
    value: row.value,
    label: apartmentStatusLabel(t, row.value),
    count: row.count,
  }));
}

export function finishingFacets(
  options: ApartmentFilterOptions | null,
  t: Translate,
): ApartmentFacetOption[] {
  return (options?.finishing ?? []).map((row) => ({
    value: row.value,
    label: apartmentFinishingLabel(t, row.value),
    count: row.count,
  }));
}

export function orientationFacets(
  options: ApartmentFilterOptions | null,
  t: Translate,
): ApartmentFacetOption[] {
  return (options?.orientations ?? []).map((row) => ({
    value: row.value,
    label: apartmentOrientationLabel(t, row.value),
    count: row.count,
  }));
}

export function featureFacets(options: ApartmentFilterOptions | null): ApartmentFacetOption[] {
  return (options?.features ?? []).map((row) => ({
    value: row.code,
    // Номи хусусият мазмуни tenant аст ва аллакай локализатсияшуда меояд.
    label: row.name || row.code,
    count: row.count,
  }));
}

/** Валютаҳои филтри нарх (аз блоки `price`, на аз майдони ҷудогона). */
export function apartmentCurrencies(options: ApartmentFilterOptions | null): string[] {
  return options?.price.currencies ?? [];
}

// --- Барчаспи як қимати филтр (барои чипҳо) ----------------------------------

/**
 * Қимати ХОМи як филтр -> матни хондашаванда.
 *
 * Барои майдоне, ки варианти мувофиқ надорад (масалан `search` ё ҳудуди
 * ададӣ), худи қимат бармегардад — ин маҳз ҳамон чизест, ки корбар навишт.
 */
export function apartmentFilterValueLabel(
  field: keyof ApartmentQuery,
  rawValue: string,
  options: ApartmentFilterOptions | null,
  t: Translate,
  query: ApartmentQuery,
): string {
  const pick = (list: ApartmentFacetOption[]): string =>
    list.find((item) => item.value === rawValue)?.label ?? rawValue;

  switch (field) {
    case "project":
      return pick(projectFacets(options));
    case "building":
      return pick(buildingFacets(options, query.project));
    case "floor":
      return pick(floorFacets(options, query.building));
    case "unit_type":
      return pick(unitTypeFacets(options));
    case "status":
      return pick(statusFacets(options, t));
    case "finishing":
      return pick(finishingFacets(options, t));
    case "orientation":
      return pick(orientationFacets(options, t));
    case "features":
      return pick(featureFacets(options));
    default:
      return rawValue;
  }
}

// --- Ёридиҳандаҳои корт -------------------------------------------------------

/**
 * Матни ошёна барои корт/ҷадвал.
 *
 * `floor` ОБЪЕКТ аст; гузоштани он ҳамчун фарзанди React саҳифаро мешиканад
 * («Objects are not valid as a React child»). Ин ягона роҳи иҷозатдодашудаи
 * гирифтани матни ошёна аст.
 */
export function apartmentFloorText(item: Pick<ApartmentCatalogItem, "floor">): string {
  const floor = item.floor;
  if (floor === null) return "";
  return floor.label || String(floor.number);
}

/** Роҳи саҳифаи лоиҳа ё `null`, агар лоиҳа пинҳон бошад. */
export function apartmentProjectPath(
  item: Pick<ApartmentCatalogItem, "project">,
  locale: string,
): string | null {
  const slug = item.project?.slug;
  return slug ? `/${locale}/projects/${slug}` : null;
}

/**
 * Роҳи саҳифаи бино ё `null`.
 *
 * Route-и бино зери лоиҳа ҷойгир аст
 * (`/[locale]/projects/[slug]/buildings/[buildingSlug]`), бинобар ин бе
 * лоиҳаи намоён истиноди бино сохта НАМЕШАВАД — вагарна пайванди шикаста
 * мемонд.
 */
export function apartmentBuildingPath(
  item: Pick<ApartmentCatalogItem, "project" | "building">,
  locale: string,
): string | null {
  const projectSlug = item.project?.slug;
  const buildingSlug = item.building?.slug;
  if (!projectSlug || !buildingSlug) return null;
  return `/${locale}/projects/${projectSlug}/buildings/${buildingSlug}`;
}

/**
 * Хусусиятҳои намоишӣ.
 *
 * Барои навъи ғайри-boolean қимат ба ном ҳамроҳ мешавад («Ошёна: 3»), барои
 * boolean танҳо ном. Backend аллакай хусусияти «нест»-ро партофтааст.
 */
export function apartmentFeatureText(feature: {
  name: string;
  value_type: string;
  value: string;
}): string {
  const value = feature.value.trim();
  if (feature.value_type === "boolean" || value === "") return feature.name;
  return `${feature.name}: ${value}`;
}
