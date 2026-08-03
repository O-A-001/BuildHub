// JSON-LD-и саҳифаи тафсилот — қоидаҳои §53 (нархи пинҳон, дастрасӣ,
// маълумоти дохилӣ, escape).

import { describe, expect, it } from "vitest";

import {
  DETAIL_AVAILABILITY,
  buildApartmentDetailJsonLd,
  serializeJsonLd,
} from "../jsonLd";
import { makeDetail, makeGalleryImage } from "./_fixtures";
import type { ApartmentDetail } from "../types";

const OPTIONS = {
  locale: "tg",
  siteBase: "https://demo.test/c/demo",
  homeUrl: "https://demo.test/c/demo/tg",
  canonical: "https://demo.test/c/demo/tg/apartments/apt-101",
  organizationName: "BuildHub Demo",
  organizationLogo: "https://cdn.example.test/logo.png",
  siteName: "Demo",
};

function build(overrides: Partial<ApartmentDetail> = {}) {
  return buildApartmentDetailJsonLd({ ...OPTIONS, detail: makeDetail(overrides) });
}

function nodeOf(graph: Record<string, unknown> | null, type: string) {
  const nodes = (graph?.["@graph"] ?? []) as Record<string, unknown>[];
  return nodes.find((node) => {
    const value = node["@type"];
    return Array.isArray(value) ? value.includes(type) : value === type;
  });
}

describe("buildApartmentDetailJsonLd", () => {
  it("graph-и пурраро месозад", () => {
    const graph = build();
    expect(nodeOf(graph, "Organization")).toBeDefined();
    expect(nodeOf(graph, "BreadcrumbList")).toBeDefined();
    expect(nodeOf(graph, "ItemPage")).toBeDefined();
    expect(nodeOf(graph, "Apartment")).toBeDefined();
  });

  it("саҳифаи noindex ҲЕҶ ГОҲ JSON-LD намегирад", () => {
    const graph = build({
      seo: { ...makeDetail().seo, robots: "noindex,nofollow" },
    });
    expect(graph).toBeNull();
  });

  it("offer танҳо барои нархи ВОҚЕАН оммавӣ сохта мешавад", () => {
    const apartment = nodeOf(build(), "Apartment");
    expect(apartment?.offers).toMatchObject({
      price: "480000.00",
      priceCurrency: "TJS",
      availability: DETAIL_AVAILABILITY.available,
    });
  });

  it("нархи пинҳон offer намедиҳад", () => {
    const apartment = nodeOf(
      build({ price: null, currency: null, price_display: "public.apartments.price.hidden" }),
      "Apartment",
    );
    expect(apartment?.offers).toBeUndefined();
  });

  it("нархи сифр ё манфӣ offer намедиҳад", () => {
    expect(nodeOf(build({ price: "0.00" }), "Apartment")?.offers).toBeUndefined();
    expect(nodeOf(build({ price: "-10.00" }), "Apartment")?.offers).toBeUndefined();
  });

  it("бе валютаи дуруст offer намедиҳад", () => {
    expect(nodeOf(build({ currency: "TJSX" }), "Apartment")?.offers).toBeUndefined();
    expect(nodeOf(build({ currency: null }), "Apartment")?.offers).toBeUndefined();
  });

  it("ҳолати бандшуда ва фурӯхташуда InStock намегирад", () => {
    const reserved = nodeOf(build({ status: "reserved" }), "Apartment")?.offers as Record<
      string,
      unknown
    >;
    const sold = nodeOf(build({ status: "sold" }), "Apartment")?.offers as Record<
      string,
      unknown
    >;
    expect(reserved.availability).toBe("https://schema.org/OutOfStock");
    expect(sold.availability).toBe("https://schema.org/SoldOut");
  });

  it("ҳолати пинҳон ба OutOfStock меафтад (fail-safe)", () => {
    const offers = nodeOf(build({ status: null }), "Apartment")?.offers as Record<
      string,
      unknown
    >;
    expect(offers.availability).toBe("https://schema.org/OutOfStock");
  });

  it("масоҳат ва ҳуҷраҳоро ҳамчун майдони сохторӣ медиҳад", () => {
    const apartment = nodeOf(build(), "Apartment");
    expect(apartment?.numberOfRooms).toBe(2);
    expect(apartment?.numberOfBedrooms).toBe(1);
    expect(apartment?.floorSize).toMatchObject({ value: "64.50", unitCode: "MTK" });
    expect(apartment?.floorLevel).toBe("3");
  });

  it("ошёнаи пинҳон ба graph намебарояд", () => {
    expect(nodeOf(build({ floor: null }), "Apartment")?.floorLevel).toBeUndefined();
  });

  it("масоҳати пинҳон floorSize намедиҳад", () => {
    expect(nodeOf(build({ total_area: null }), "Apartment")?.floorSize).toBeUndefined();
  });

  it("ҳамаи суратҳои галереяро медиҳад", () => {
    const apartment = nodeOf(
      build({
        gallery: [
          makeGalleryImage({ url: "https://cdn.example.test/a.jpg" }),
          makeGalleryImage({ url: "https://cdn.example.test/b.jpg" }),
        ],
      }),
      "Apartment",
    );
    expect(apartment?.image).toEqual([
      "https://cdn.example.test/a.jpg",
      "https://cdn.example.test/b.jpg",
    ]);
  });

  it("URL-и нисбии медиаро рад мекунад", () => {
    const apartment = nodeOf(
      build({ gallery: [makeGalleryImage({ url: "/media/a.jpg" })] }),
      "Apartment",
    );
    expect(apartment?.image).toBeUndefined();
  });

  it("ҳеҷ идентификатори дохилиро намебарорад", () => {
    const serialized = serializeJsonLd(build());
    expect(serialized).not.toContain("00000000-0000-0000-0000-000000000001");
    expect(serialized).not.toContain("unit_id");
  });

  it("breadcrumb-ро аз ҷавоби backend месозад", () => {
    const crumbs = nodeOf(build(), "BreadcrumbList")?.itemListElement as Record<
      string,
      unknown
    >[];
    expect(crumbs).toHaveLength(4);
    expect(crumbs[0]!.item).toBe(OPTIONS.homeUrl);
    expect(crumbs[3]!.item).toBe(`${OPTIONS.siteBase}/tg/apartments/apt-101`);
  });

  it("хусусиятҳоро ҳамчун amenityFeature медиҳад", () => {
    const apartment = nodeOf(build(), "Apartment");
    expect(apartment?.amenityFeature).toEqual([
      { "@type": "LocationFeatureSpecification", name: "Балкон", value: true },
    ]);
  });
});

describe("serializeJsonLd", () => {
  it("аломати `<`-ро escape мекунад (блоки script пеш аз вақт намебандад)", () => {
    expect(serializeJsonLd({ name: "</script><img>" })).not.toContain("</script>");
    expect(serializeJsonLd({ name: "</script>" })).toContain("\\u003c");
  });

  it("қимати холиро ба `null` табдил медиҳад", () => {
    expect(serializeJsonLd(null)).toBe("null");
  });
});
