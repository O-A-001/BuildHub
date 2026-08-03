// Тестҳои барқарорсозии бандҳо (сканкунии маҳдуди каталог).
//
// Муҳимтарин талаб: банди ДУРУСТ ҳеҷ гоҳ бе асос хориҷ нашавад. Аз ҳамин
// сабаб `missing` танҳо баъди скани ПУРРА пур мешавад.

import { describe, expect, it } from "vitest";

import { hydrateApartments, parseApartmentCatalogPage, parseApartmentCard } from "..";

import { makeCard, makeFailingFetcher, makeFetcher } from "./_fixtures";

describe("hydrateApartments", () => {
  it("returns nothing for an empty request without touching the API", async () => {
    const { fetcher, calls } = makeFetcher([[makeCard({ slug: "a" })]]);
    const result = await hydrateApartments({ locale: "tg", ids: [], fetcher });
    expect(result).toEqual({ items: [], missing: [], scanComplete: true, error: null });
    expect(calls).toEqual([]);
  });

  it("keeps the order the user chose, not the catalogue order", async () => {
    const { fetcher } = makeFetcher([
      [makeCard({ slug: "a" }), makeCard({ slug: "b" }), makeCard({ slug: "c" })],
    ]);
    const result = await hydrateApartments({ locale: "tg", ids: ["c", "a"], fetcher });
    expect(result.items.map((card) => card.slug)).toEqual(["c", "a"]);
    expect(result.missing).toEqual([]);
  });

  it("stops scanning as soon as every id is found", async () => {
    const { fetcher, calls } = makeFetcher([
      [makeCard({ slug: "a" })],
      [makeCard({ slug: "b" })],
      [makeCard({ slug: "c" })],
    ]);
    const result = await hydrateApartments({ locale: "tg", ids: ["a"], fetcher });
    expect(calls).toEqual([1]);
    expect(result.items).toHaveLength(1);
  });

  it("walks every page until the ids are found", async () => {
    const { fetcher, calls } = makeFetcher([
      [makeCard({ slug: "a" })],
      [makeCard({ slug: "b" })],
      [makeCard({ slug: "c" })],
    ]);
    const result = await hydrateApartments({ locale: "tg", ids: ["a", "c"], fetcher });
    expect(calls).toEqual([1, 2, 3]);
    expect(result.items.map((card) => card.slug)).toEqual(["a", "c"]);
  });

  it("reports a missing id only after a complete scan", async () => {
    const { fetcher } = makeFetcher([[makeCard({ slug: "a" })]]);
    const result = await hydrateApartments({
      locale: "tg",
      ids: ["a", "gone"],
      fetcher,
    });
    expect(result.scanComplete).toBe(true);
    expect(result.missing).toEqual(["gone"]);
    expect(result.items.map((card) => card.slug)).toEqual(["a"]);
  });

  it("never reports missing ids when the scan was cut short", async () => {
    // Каталоги калон: ҳадди саҳифаҳо мерасад, вале банд метавонад минбаъд бошад.
    const pages = Array.from({ length: 5 }, (_, index) => [
      makeCard({ slug: `page-${index + 1}` }),
    ]);
    const { fetcher, calls } = makeFetcher(pages);
    const result = await hydrateApartments({
      locale: "tg",
      ids: ["page-5"],
      fetcher,
      maxPages: 2,
    });
    expect(calls).toEqual([1, 2]);
    expect(result.scanComplete).toBe(false);
    // Ҳеҷ чиз хориҷ намешавад — дилхоҳи дуруст нобуд намегардад.
    expect(result.missing).toEqual([]);
    expect(result.items).toEqual([]);
  });

  it("passes a request error through and removes nothing", async () => {
    const result = await hydrateApartments({
      locale: "tg",
      ids: ["a"],
      fetcher: makeFailingFetcher(),
    });
    expect(result.error?.code).toBe("network_error");
    expect(result.missing).toEqual([]);
    expect(result.scanComplete).toBe(false);
  });

  it("silently drops an id that belongs to another tenant", async () => {
    // API-и tenant-и ҷорӣ бегонаро тамоман бармегардонад — он «ёфт нашуд» аст
    // ва ҳеҷ маълумоти ширкати дигар ба саҳифа намеояд.
    const { fetcher } = makeFetcher([[makeCard({ slug: "mine" })]]);
    const result = await hydrateApartments({
      locale: "tg",
      ids: ["mine", "foreign-tenant-slug"],
      fetcher,
    });
    expect(result.items.map((card) => card.slug)).toEqual(["mine"]);
    expect(result.missing).toEqual(["foreign-tenant-slug"]);
  });
});

describe("payload guards", () => {
  it("rejects a card without slug or public_id", () => {
    expect(parseApartmentCard({ slug: "a" })).toBeNull();
    expect(parseApartmentCard({ public_id: "x" })).toBeNull();
    expect(parseApartmentCard(null)).toBeNull();
    expect(parseApartmentCard("nope")).toBeNull();
  });

  it("normalises a partial card instead of leaking undefined", () => {
    const card = parseApartmentCard({ slug: "a", public_id: "id-a" });
    expect(card).not.toBeNull();
    expect(card?.title).toBe("");
    expect(card?.status).toBeNull();
    expect(card?.price).toBeNull();
    expect(card?.features).toEqual([]);
    expect(card?.project).toBeNull();
  });

  it("refuses an unknown status value", () => {
    const card = parseApartmentCard({ slug: "a", public_id: "id-a", status: "internal_draft" });
    expect(card?.status).toBeNull();
  });

  it("drops broken rows from a page instead of failing the whole request", () => {
    const page = parseApartmentCatalogPage({
      count: 2,
      page: 1,
      page_size: 48,
      total_pages: 1,
      results: [{ slug: "ok", public_id: "id-ok" }, { nope: true }, null],
    });
    expect(page?.results.map((card) => card.slug)).toEqual(["ok"]);
  });

  it("rejects a payload that is not a page at all", () => {
    expect(parseApartmentCatalogPage({ results: "nope" })).toBeNull();
    expect(parseApartmentCatalogPage(null)).toBeNull();
  });
});
