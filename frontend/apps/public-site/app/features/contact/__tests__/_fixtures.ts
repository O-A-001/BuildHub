// Фикстураҳои бахши «Тамос ва офисҳо» (Phase 4.13).
//
// Ҳар фикстура ҷавоби ВОҚЕИИ backend-ро такрор мекунад — ҳамон калидҳо ва
// ҳамон навъҳо, ки `apps/public_site/serializers_office.py` эълон мекунад.
// Координата `number` аст, ҳеҷ ID-и хом нест ва ҳар блоки хомӯшшуда МАССИВИ
// ХОЛӢ мешавад (на `null`) — маҳз ҳамин тавр backend ҷавоб медиҳад.

import type { PublicOffice, PublicOfficesResponse } from "../types";

export function makeOffice(overrides: Partial<PublicOffice> = {}): PublicOffice {
  const publicId = overrides.public_id ?? "33333333-3333-4333-8333-333333333333";
  return {
    key: `office:${publicId}`,
    public_id: publicId,
    office_type: "head",
    is_primary: true,
    title: "Дафтари марказӣ",
    description: "Қабули муштариён ва имзои шартнома.",
    directions: "Истгоҳи «Садбарг», 200 метр ба тарафи шимол.",
    address: "к. Рӯдакӣ 55",
    city: "Душанбе",
    district: "Сино",
    region: "",
    country: "Тоҷикистон",
    postal_code: "734000",
    lat: 38.56,
    lng: 68.787,
    phones: ["+992 44 600 61 61"],
    emails: ["info@example.tj"],
    working_hours: [
      { day: 0, is_closed: false, opens: "09:00", closes: "18:00" },
      { day: 5, is_closed: true, opens: "", closes: "" },
    ],
    map_url: "https://www.openstreetmap.org/?mlat=38.560000&mlon=68.787000#map=16/38.560000/68.787000",
    geo_uri: "geo:38.560000,68.787000",
    ...overrides,
  };
}

/** Офис бе ҳеҷ маълумоти оммавии координат ва тамос (ҳамаи `show_*` хомӯш). */
export function makeHiddenOffice(overrides: Partial<PublicOffice> = {}): PublicOffice {
  return makeOffice({
    public_id: "44444444-4444-4444-8444-444444444444",
    key: "office:44444444-4444-4444-8444-444444444444",
    title: "Офиси фурӯш",
    office_type: "sales",
    is_primary: false,
    lat: null,
    lng: null,
    phones: [],
    emails: [],
    working_hours: [],
    map_url: null,
    geo_uri: null,
    ...overrides,
  });
}

export function makeOfficesResponse(
  offices: PublicOffice[] = [makeOffice()],
): PublicOfficesResponse {
  const primary = offices.find((office) => office.is_primary) ?? null;
  return {
    locale: "tg",
    count: offices.length,
    primary_key: primary ? primary.key : null,
    results: offices,
  };
}
