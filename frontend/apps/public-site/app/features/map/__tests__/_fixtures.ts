// Фикстураҳои бахши харита.
//
// Ҳар фикстура ҷавоби ВОҚЕИИ backend-ро такрор мекунад (ҳамон калидҳо, ҳамон
// навъҳо): нарх — САТРИ Decimal, координата — `number`, ҳеҷ ID-и хом.

import type {
  OfficeLocation,
  ProjectLocation,
  PublicLocationsResponse,
} from "../types";

export function makeProjectLocation(
  overrides: Partial<ProjectLocation> = {},
): ProjectLocation {
  const slug = overrides.slug ?? "residence-a";
  return {
    kind: "project",
    key: `project:${slug}`,
    public_id: "22222222-2222-4222-8222-222222222222",
    slug,
    title: "Резиденсияи А",
    short_description: "Маҷмааи истиқоматӣ дар маркази шаҳр.",
    address: "Душанбе, Сино",
    city: "Душанбе",
    district: "Сино",
    region: "",
    country: "TJ",
    lat: 38.575,
    lng: 68.79,
    status: "Дар сохтмон",
    available_units: 12,
    starting_price: "250000.00",
    currency: "TJS",
    image: null,
    image_alt: "Резиденсияи А",
    detail_path: "/tg/projects/residence-a",
    map_url: "https://www.openstreetmap.org/?mlat=38.575000&mlon=68.790000#map=16/38.575000/68.790000",
    geo_uri: "geo:38.575000,68.790000",
    ...overrides,
  };
}

export function makeOfficeLocation(overrides: Partial<OfficeLocation> = {}): OfficeLocation {
  return {
    kind: "office",
    key: "office:head",
    title: "Acme Build",
    address: "Душанбе, Рӯдакӣ 105",
    lat: 38.56,
    lng: 68.787,
    phone: "+992 90 000 00 00",
    email: "info@acme.example",
    map_url: "https://www.openstreetmap.org/?mlat=38.560000&mlon=68.787000#map=16/38.560000/68.787000",
    geo_uri: "geo:38.560000,68.787000",
    ...overrides,
  };
}

export function makeLocationsResponse(
  overrides: Partial<PublicLocationsResponse> = {},
): PublicLocationsResponse {
  const projects = overrides.projects ?? [makeProjectLocation()];
  const offices = overrides.offices ?? [makeOfficeLocation()];
  return {
    locale: "tg",
    center: { lat: 38.56, lng: 68.787 },
    bounds: { north: 38.575, south: 38.56, east: 68.79, west: 68.787 },
    ...overrides,
    offices,
    projects,
    // Шумора ҳамеша бо рӯйхатҳо мувофиқ аст (ҳамон тавре ки backend медиҳад),
    // магар ин ки тест қасдан онро иваз кунад.
    counts: overrides.counts ?? {
      projects: projects.length,
      offices: offices.length,
      total: projects.length + offices.length,
    },
  };
}
