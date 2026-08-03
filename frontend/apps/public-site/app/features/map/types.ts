// Шакли қарордоди `GET /api/public/v1/locations/` (Phase 4.8).
//
// ЧАРО ИН ҶО, НА ДАР `@buildhub/types`: тести меъмории МАВҶУДА
// `app/components/__tests__/noDashboardImport.test.ts` воридоти
// `@buildhub/types`-ро дар public-site МАМНӮЪ мекунад. Ҳамон сабабе, ки дар
// `../apartments/types.ts` шарҳ дода шудааст.
//
// Ҳар қимати пулӣ САТРИ Decimal аст (backend ҳеҷ гоҳ float намедиҳад);
// координата баръакс `number` аст — он ченаки геометрист, на пул.

/** Навъи маркер — саҳеҳ дар қарордод, то UI аз рӯи `kind` тасмим гирад. */
export type MapMarkerKind = "project" | "office";

/** Маркери лоиҳа. */
export interface ProjectLocation {
  kind: "project";
  /** Калиди устувори DOM (`project:<public_id>`) — ID-и хоми база НЕСТ. */
  key: string;
  public_id: string;
  slug: string;
  title: string;
  short_description: string;
  /** Суроғаи МАТНӢ — ҳатмист: маълумот набояд танҳо дар харита бошад. */
  address: string;
  city: string;
  district: string;
  region: string;
  country: string;
  lat: number;
  lng: number;
  status: string;
  available_units: number;
  /** Сатри Decimal ё `null`, агар нарх пинҳон/нест бошад. */
  starting_price: string | null;
  /** Танҳо ҳамроҳи нархи воқеан намоишшаванда меояд. */
  currency: string | null;
  image: string | null;
  image_alt: string;
  detail_path: string;
  map_url: string;
  geo_uri: string;
}

/** Маркери офиси ширкат. */
export interface OfficeLocation {
  kind: "office";
  key: string;
  title: string;
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
  email: string | null;
  map_url: string;
  geo_uri: string;
}

/** Ҳар маркери харита. */
export type MapLocation = ProjectLocation | OfficeLocation;

export interface MapPoint {
  lat: number;
  lng: number;
}

export interface MapBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface MapLocationCounts {
  projects: number;
  offices: number;
  total: number;
}

/** Ҷавоби пурраи endpoint. */
export interface PublicLocationsResponse {
  locale: string;
  center: MapPoint | null;
  bounds: MapBounds | null;
  counts: MapLocationCounts;
  offices: OfficeLocation[];
  projects: ProjectLocation[];
}

export interface MapApiError {
  code: string;
  message: string;
  status: number;
}

export type MapApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: MapApiError };

// --- муҳофизи навъ ----------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isMarkerBase(value: unknown): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    typeof value.key === "string" &&
    typeof value.title === "string" &&
    isFiniteNumber(value.lat) &&
    isFiniteNumber(value.lng) &&
    typeof value.map_url === "string" &&
    typeof value.geo_uri === "string"
  );
}

/**
 * Санҷиши шакли ҷавоб пеш аз истифода.
 *
 * ЧАРО ҲАТМИСТ: `fetch` ҳар JSON-ро бармегардонад ва `as T` дурӯғ мегӯяд.
 * Ҷавоби вайрон (proxy, саҳифаи хато, версияи кӯҳнаи backend) бояд ба ҳолати
 * ошкорои «хато» барад, на ба `undefined.map(...)` дар render.
 */
export function isPublicLocationsResponse(
  value: unknown,
): value is PublicLocationsResponse {
  if (!isRecord(value)) return false;
  if (typeof value.locale !== "string") return false;
  if (!Array.isArray(value.projects) || !Array.isArray(value.offices)) return false;
  if (!isRecord(value.counts)) return false;
  if (
    !isFiniteNumber(value.counts.projects) ||
    !isFiniteNumber(value.counts.offices) ||
    !isFiniteNumber(value.counts.total)
  ) {
    return false;
  }
  return (
    value.projects.every((row) => isMarkerBase(row) && row.kind === "project") &&
    value.offices.every((row) => isMarkerBase(row) && row.kind === "office")
  );
}

/** Ҳамаи маркерҳо дар ЯК рӯйхати муайянтартиб: аввал офис, баъд лоиҳаҳо. */
export function allLocations(data: PublicLocationsResponse): MapLocation[] {
  return [...data.offices, ...data.projects];
}
