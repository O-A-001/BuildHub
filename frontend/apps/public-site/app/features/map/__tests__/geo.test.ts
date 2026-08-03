// Геометрияи харита — функсияҳои тоза, бе DOM.

import { describe, expect, it } from "vitest";

import {
  BOUNDS_PADDING_RATIO,
  MAP_ASPECT_RATIO,
  MIN_SPAN_DEGREES,
  boundsOf,
  centerOf,
  clusterLocations,
  fitBounds,
  formatCoordinates,
  project,
} from "../geo";
import type { MapBounds, MapLocation } from "../types";
import { makeOfficeLocation, makeProjectLocation } from "./_fixtures";

const at = (key: string, lat: number, lng: number): MapLocation =>
  makeProjectLocation({ key, slug: key, lat, lng });

describe("boundsOf", () => {
  it("returns null for an empty list", () => {
    expect(boundsOf([])).toBeNull();
  });

  it("covers every marker", () => {
    const bounds = boundsOf([at("a", 38.5, 68.7), at("b", 39.1, 69.4), at("c", 38.2, 68.2)]);
    expect(bounds).toEqual({ north: 39.1, south: 38.2, east: 69.4, west: 68.2 });
  });

  it("handles a single marker without collapsing", () => {
    expect(boundsOf([at("a", 38.5, 68.7)])).toEqual({
      north: 38.5,
      south: 38.5,
      east: 68.7,
      west: 68.7,
    });
  });
});

describe("fitBounds", () => {
  const contains = (outer: MapBounds, inner: MapBounds): boolean =>
    outer.north >= inner.north &&
    outer.south <= inner.south &&
    outer.east >= inner.east &&
    outer.west <= inner.west;

  it("never collapses a single point", () => {
    const fitted = fitBounds({ north: 38.5, south: 38.5, east: 68.7, west: 68.7 });
    expect(fitted.north - fitted.south).toBeGreaterThan(0);
    expect(fitted.east - fitted.west).toBeGreaterThan(0);
    // Ҳадди ақали андоза + ҳошия дар ҳарду тараф.
    expect(fitted.north - fitted.south).toBeGreaterThanOrEqual(
      MIN_SPAN_DEGREES * (1 + 2 * BOUNDS_PADDING_RATIO) * 0.999,
    );
  });

  it("only ever grows the input bounds", () => {
    const raw = { north: 39.1, south: 38.2, east: 69.4, west: 68.2 };
    expect(contains(fitBounds(raw), raw)).toBe(true);
  });

  it("matches the CSS aspect ratio after the cos(lat) correction", () => {
    const fitted = fitBounds({ north: 38.6, south: 38.5, east: 68.8, west: 68.7 });
    const centerLat = (fitted.north + fitted.south) / 2;
    const scale = Math.cos((centerLat * Math.PI) / 180);
    const geoWidth = (fitted.east - fitted.west) * scale;
    const geoHeight = fitted.north - fitted.south;
    expect(geoWidth / geoHeight).toBeCloseTo(MAP_ASPECT_RATIO, 2);
  });

  it("honours a custom aspect ratio", () => {
    const fitted = fitBounds({ north: 38.6, south: 38.5, east: 68.8, west: 68.7 }, 1);
    const centerLat = (fitted.north + fitted.south) / 2;
    const scale = Math.cos((centerLat * Math.PI) / 180);
    const geoWidth = (fitted.east - fitted.west) * scale;
    expect(geoWidth / (fitted.north - fitted.south)).toBeCloseTo(1, 2);
  });

  it("keeps the centre of the input bounds", () => {
    const raw = { north: 39, south: 38, east: 69, west: 68 };
    const fitted = fitBounds(raw);
    expect(centerOf(fitted).lat).toBeCloseTo(centerOf(raw).lat, 6);
    expect(centerOf(fitted).lng).toBeCloseTo(centerOf(raw).lng, 6);
  });
});

describe("project", () => {
  const bounds: MapBounds = { north: 39, south: 38, east: 69, west: 68 };

  it("maps the centre to the middle of the viewport", () => {
    expect(project({ lat: 38.5, lng: 68.5 }, bounds)).toEqual({ x: 50, y: 50 });
  });

  it("flips the latitude axis (north is up, top is 0)", () => {
    expect(project({ lat: 39, lng: 68 }, bounds)).toEqual({ x: 0, y: 0 });
    expect(project({ lat: 38, lng: 69 }, bounds)).toEqual({ x: 100, y: 100 });
  });

  it("falls back to the centre for a degenerate box", () => {
    expect(project({ lat: 38, lng: 68 }, { north: 38, south: 38, east: 68, west: 68 })).toEqual({
      x: 50,
      y: 50,
    });
  });

  it("keeps every marker inside the fitted bounds", () => {
    const markers = [at("a", 38.5, 68.7), at("b", 39.1, 69.4), at("c", 38.2, 68.2)];
    const fitted = fitBounds(boundsOf(markers)!);
    for (const marker of markers) {
      const position = project(marker, fitted);
      expect(position.x).toBeGreaterThanOrEqual(0);
      expect(position.x).toBeLessThanOrEqual(100);
      expect(position.y).toBeGreaterThanOrEqual(0);
      expect(position.y).toBeLessThanOrEqual(100);
    }
  });
});

describe("clusterLocations", () => {
  const bounds: MapBounds = { north: 39, south: 38, east: 69, west: 68 };

  it("keeps distant markers apart", () => {
    const clusters = clusterLocations([at("a", 38.1, 68.1), at("b", 38.9, 68.9)], bounds);
    expect(clusters).toHaveLength(2);
    expect(clusters.every((cluster) => cluster.items.length === 1)).toBe(true);
  });

  it("groups markers that overlap on screen", () => {
    const clusters = clusterLocations(
      [at("a", 38.5, 68.5), at("b", 38.501, 68.501), at("c", 38.9, 68.9)],
      bounds,
    );
    expect(clusters).toHaveLength(2);
    const grouped = clusters.find((cluster) => cluster.items.length > 1);
    expect(grouped?.items.map((item) => item.key)).toEqual(["a", "b"]);
  });

  it("places a cluster at the average of its members", () => {
    const [cluster] = clusterLocations([at("a", 38.5, 68.5), at("b", 38.51, 68.51)], bounds);
    const first = project({ lat: 38.5, lng: 68.5 }, bounds);
    const second = project({ lat: 38.51, lng: 68.51 }, bounds);
    expect(cluster!.position.x).toBeCloseTo((first.x + second.x) / 2, 3);
    expect(cluster!.position.y).toBeCloseTo((first.y + second.y) / 2, 3);
  });

  it("is deterministic — the same input always yields the same output", () => {
    const markers = [at("a", 38.5, 68.5), at("b", 38.501, 68.501), at("c", 38.9, 68.9)];
    expect(clusterLocations(markers, bounds)).toEqual(clusterLocations(markers, bounds));
  });

  it("keeps offices and projects in the same cluster when they overlap", () => {
    const office = makeOfficeLocation({ lat: 38.5, lng: 68.5 });
    const clusters = clusterLocations([office, at("a", 38.5005, 68.5005)], bounds);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.items).toHaveLength(2);
  });

  it("returns an empty list for no markers", () => {
    expect(clusterLocations([], bounds)).toEqual([]);
  });
});

describe("formatCoordinates", () => {
  it("always prints six decimals", () => {
    expect(formatCoordinates({ lat: 38.56, lng: 68.787 })).toBe("38.560000, 68.787000");
  });

  it("keeps the sign of southern and western coordinates", () => {
    expect(formatCoordinates({ lat: -1.5, lng: -0.25 })).toBe("-1.500000, -0.250000");
  });
});
