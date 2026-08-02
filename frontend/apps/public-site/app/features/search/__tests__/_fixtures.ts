// Фикстураҳои ҷавоби ҷустуҷӯ барои тестҳои компонентӣ.
//
// Шакл АЙНАН ҳамон аст, ки `apps/public_site/serializers_search.py`
// бармегардонад — агар қарордод иваз шавад, тестҳои компонентӣ низ бояд иваз
// шаванд, ва ин ҷо ЯГОНА ҷои тағйир аст.

import type { SearchGroup, SearchResponse, SearchResultItem } from "../types";

export function makeResult(overrides: Partial<SearchResultItem> = {}): SearchResultItem {
  return {
    type: "projects",
    public_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    title: "Sitora Residence",
    subtitle: "Riverside homes",
    url: "/tg/projects/project-p1",
    image: null,
    meta: { city: "Dushanbe", status: "active" },
    ...overrides,
  };
}

export function makeGroup(overrides: Partial<SearchGroup> = {}): SearchGroup {
  return {
    type: "projects",
    count: 1,
    results: [makeResult()],
    ...overrides,
  };
}

export function makeResponse(overrides: Partial<SearchResponse> = {}): SearchResponse {
  return {
    query: "Tower",
    types: ["projects", "buildings", "apartments", "content"],
    filters: {
      project: "",
      city: "",
      rooms: [],
      min_price: null,
      max_price: null,
      currency: "",
      min_area: null,
      max_area: null,
      status: [],
    },
    counts: { projects: 1, buildings: 1, apartments: 1, content: 0 },
    count: 3,
    page: 1,
    page_size: 20,
    total_pages: 1,
    next: null,
    previous: null,
    groups: [
      makeGroup(),
      makeGroup({
        type: "buildings",
        results: [
          makeResult({
            type: "buildings",
            public_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            title: "Tower One",
            subtitle: "Panoramic building",
            url: "/tg/projects/project-p1/buildings/building-b1",
            meta: { project: "Sitora Residence", city: "Dushanbe" },
          }),
        ],
      }),
      makeGroup({
        type: "apartments",
        results: [
          makeResult({
            type: "apartments",
            public_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            title: "Apartment Tower A",
            subtitle: "Bright rooms",
            url: "/tg/apartments?building=building-b1&project=project-p1",
            meta: {
              project: "Sitora Residence",
              building: "Tower One",
              rooms: "2",
              area: "60.00",
              price: "300000.00",
              currency: "TJS",
              price_display: "",
              status: "available",
            },
          }),
        ],
      }),
    ],
    suggestions: [
      { text: "Tower One", type: "buildings" },
      { text: "Apartment Tower A", type: "apartments" },
    ],
    ...overrides,
  };
}
