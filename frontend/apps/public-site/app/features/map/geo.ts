// Геометрияи харитаи худӣ (Phase 4.8) — функсияҳои ТОЗА, бе DOM ва бе React.
//
// ЧАРО ҲИСОБИ ХУДӢ, НА КИТОБХОНА: дар лоиҳа ҳеҷ китобхонаи харита нест
// (`leaflet`/`maplibre`/`mapbox`/Google) ва иловаи dependency-и нав манъ аст.
// Барои саҳифаи «куҷо ҷойгирем» tile-и растрӣ лозим нест: маркерҳо дар сатҳи
// як шаҳр ҷойгиранд ва проексияи оддии равшан кофист. Илова бар ин, набудани
// tile-и берунӣ маънои набудани дархост ба сервери сеюм — яъне ҳеҷ IP ва ҳеҷ
// маршрути корбар ба хидмати бегона намеравад (талаби махфияти §5).
//
// ПРОЕКСИЯ. Equirectangular бо ислоҳи `cos(φ)`: дар арзи 38° як дараҷаи тӯл
// тақрибан 0.79 масофаи як дараҷаи арзро дорад, ва бе ин ислоҳ харита дар
// уфуқ ~21% кашида менамуд. Меркатор ин ҷо лозим нест — ҳеҷ tile ҳамоҳанг
// карда намешавад ва дар масштаби шаҳр фарқи онҳо аз ғафсии худи маркер
// камтар аст.
//
// Ҳамаи функсияҳо соф ҳисобианд ва дар `__tests__/geo.test.ts` бе jsdom
// санҷида мешаванд.

import type { MapBounds, MapLocation, MapPoint } from "./types";

/** Нуқта дар фазои намоиш: фоиз аз чап/боло (0..100). */
export interface ViewportPosition {
  x: number;
  y: number;
}

/**
 * Таносуби (паҳно/баландии) майдони харита — ҲАМОН қимат дар `map.css`.
 *
 * Он бояд дар ҳарду ҷо як хел бошад: `fitBounds` чорчӯбаро маҳз ба ҳамин
 * таносуб мутобиқ мекунад, вагарна харита кашида менамуд.
 */
export const MAP_ASPECT_RATIO = 16 / 10;

/**
 * Ҳадди ақали андозаи чорчӯба (дараҷа) — тақрибан 1.1 км.
 *
 * Бе он як маркери ягона чорчӯбаи сифрӣ медод ва тақсим ба сифр ҳамаи
 * маркерҳоро ба як нуқта мечаспонд.
 */
export const MIN_SPAN_DEGREES = 0.01;

/** Ҳошия (ҳиссаи чорчӯба дар ҳар тараф), то маркер ба канор начаспад. */
export const BOUNDS_PADDING_RATIO = 0.12;

/** Чорчӯба аз рӯйхати маркерҳо; рӯйхати холӣ → `null`. */
export function boundsOf(locations: readonly MapLocation[]): MapBounds | null {
  const first = locations[0];
  if (first === undefined) return null;
  let north = first.lat;
  let south = first.lat;
  let east = first.lng;
  let west = first.lng;
  for (const item of locations) {
    if (item.lat > north) north = item.lat;
    if (item.lat < south) south = item.lat;
    if (item.lng > east) east = item.lng;
    if (item.lng < west) west = item.lng;
  }
  return { north, south, east, west };
}

/** Маркази геометрии чорчӯба. */
export function centerOf(bounds: MapBounds): MapPoint {
  return {
    lat: (bounds.north + bounds.south) / 2,
    lng: (bounds.east + bounds.west) / 2,
  };
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/** `cos(φ)`-и маркази чорчӯба, бо фарши бехатар барои арзи қутбӣ. */
function longitudeScale(centerLat: number): number {
  return Math.max(Math.cos((centerLat * Math.PI) / 180), 0.05);
}

/**
 * Чорчӯбаи омодаи намоиш: ҳадди ақали андоза + таносуби экран + ҳошия.
 *
 * Натиҷа ҳамеша `north > south` ва `east > west` дорад, бинобар ин
 * `project()` ҳеҷ гоҳ ба тақсим ба сифр намерасад. Ҳамчунин ҳамаи маркерҳои
 * чорчӯбаи вурудӣ дар дохили натиҷа мемонанд — чорчӯба танҳо ВАСЕЪ мешавад,
 * ҳеҷ гоҳ танг.
 */
export function fitBounds(bounds: MapBounds, aspect: number = MAP_ASPECT_RATIO): MapBounds {
  const center = centerOf(bounds);
  const scale = longitudeScale(center.lat);
  let latSpan = Math.max(bounds.north - bounds.south, MIN_SPAN_DEGREES);
  let lngSpan = Math.max(bounds.east - bounds.west, MIN_SPAN_DEGREES);

  // Андозаи ВОҚЕИИ ҷуғрофӣ (дар воҳиди «дараҷаи арз»).
  const geoWidth = lngSpan * scale;
  if (geoWidth / latSpan < aspect) {
    lngSpan = (aspect * latSpan) / scale;
  } else {
    latSpan = geoWidth / aspect;
  }

  const latPad = latSpan * BOUNDS_PADDING_RATIO;
  const lngPad = lngSpan * BOUNDS_PADDING_RATIO;
  return {
    north: round(center.lat + latSpan / 2 + latPad),
    south: round(center.lat - latSpan / 2 - latPad),
    east: round(center.lng + lngSpan / 2 + lngPad),
    west: round(center.lng - lngSpan / 2 - lngPad),
  };
}

/**
 * Координата → мавқеи намоиш (фоиз).
 *
 * `y` баръакс аст: арзи ҷуғрофӣ ба боло меафзояд, дар ҳоле ки `top`-и CSS ба
 * поён. Натиҷа ба `[0, 100]` ҚАСДАН маҳдуд намешавад: маҳдудкунӣ маркери
 * берунро ба канор мечаспонд ва дурӯғ мегуфт. Компонент ҳамеша чорчӯбаи
 * `fitBounds`-ро медиҳад, ки ҳамаи маркерҳоро дар бар мегирад.
 */
export function project(point: MapPoint, bounds: MapBounds): ViewportPosition {
  const latSpan = bounds.north - bounds.south;
  const lngSpan = bounds.east - bounds.west;
  if (latSpan <= 0 || lngSpan <= 0) return { x: 50, y: 50 };
  return {
    x: round(((point.lng - bounds.west) / lngSpan) * 100),
    y: round(((bounds.north - point.lat) / latSpan) * 100),
  };
}

/** Як гурӯҳи маркерҳо дар як ҳуҷайраи тӯр (кластер). */
export interface LocationCluster {
  /** Калиди устувори React — калиди аввалин маркери гурӯҳ. */
  key: string;
  position: ViewportPosition;
  items: MapLocation[];
}

/**
 * Андозаи ҳуҷайраи кластер (фоиз аз паҳнои намоиш).
 *
 * 7% ≈ андозаи худи маркер бо ҳошия: маркерҳое, ки бо чашм ба ҳам мечаспанд,
 * ба як кластер ҷамъ мешаванд.
 */
export const CLUSTER_CELL_PERCENT = 7;

/**
 * Маркерҳоро ба кластерҳои тӯрӣ ҷамъ мекунад.
 *
 * ЧАРО ТӮР, НА K-MEANS: тартиби натиҷа бояд ДЕТЕРМИНИСТӢ бошад — сервер ва
 * браузер бояд айнан як DOM созанд, вагарна hydration mismatch мешавад. Тӯр
 * инро бе ҳеҷ тасодуф ва бе итератсия медиҳад. Мавқеи кластер миёнаи
 * аъзоёни он аст, то маркер аз ҷои воқеӣ дур наравад.
 */
export function clusterLocations(
  locations: readonly MapLocation[],
  bounds: MapBounds,
  cellPercent: number = CLUSTER_CELL_PERCENT,
): LocationCluster[] {
  const cells = new Map<string, { xs: number[]; ys: number[]; items: MapLocation[] }>();
  const order: string[] = [];
  for (const item of locations) {
    const position = project(item, bounds);
    const cell = `${Math.floor(position.x / cellPercent)}:${Math.floor(position.y / cellPercent)}`;
    const bucket = cells.get(cell);
    if (bucket === undefined) {
      cells.set(cell, { xs: [position.x], ys: [position.y], items: [item] });
      order.push(cell);
    } else {
      bucket.xs.push(position.x);
      bucket.ys.push(position.y);
      bucket.items.push(item);
    }
  }
  const average = (values: number[]): number =>
    round(values.reduce((total, value) => total + value, 0) / values.length);
  return order.map((cell) => {
    const bucket = cells.get(cell)!;
    return {
      key: bucket.items[0]!.key,
      position: { x: average(bucket.xs), y: average(bucket.ys) },
      items: bucket.items,
    };
  });
}

/**
 * Координата барои намоиш ба корбар.
 *
 * Шаш рақами баъди вергул — ҳамон дақиқии backend; `toFixed` натиҷаи якхела
 * дар ҳар браузер медиҳад (`String(38.56)` бошад, «38.56» медод).
 */
export function formatCoordinates(point: MapPoint): string {
  return `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;
}
