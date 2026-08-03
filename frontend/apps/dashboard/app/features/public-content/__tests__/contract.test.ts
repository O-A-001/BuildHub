// Муҳофизати drift: қарордоди `features/public-content/types.ts` ва домени
// `packages/api-client/src/public-content.ts` бояд ЯК ХЕЛ бошанд.
//
// Такрор чаро вуҷуд дорад — дар сарлавҳаи `../types.ts` шарҳ дода шудааст
// (сатри `export * from "./public-content"` дар файли МУШТАРАКИ
// `packages/api-client/src/index.ts` аст). Такрори БЕНАЗОРАТ хатарнок мебуд,
// аз ин рӯ ин тест файли пакетро МЕХОНАД (бе import — то typecheck-и
// dashboard ба содироти ҳанӯз набуда вобаста нашавад) ва рӯйхатҳову
// майдонҳоро муқоиса мекунад.
//
// Ҳамон роҳи `apps/public-site/lib/__tests__/apartmentQueryContract.test.ts`
// (Phase 4.5).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  PUBLIC_BANNER_PLACEMENTS,
  PUBLIC_CONTENT_TYPES,
  type PublicContentPageDto,
} from "../types";

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE = readFileSync(
  join(HERE, "..", "..", "..", "..", "..", "..", "packages", "api-client", "src", "public-content.ts"),
  "utf8",
);

/** Мазмуни `[...]`-и як `const` — сатрҳо бо тартиби навишташуда. */
function constList(name: string): string[] {
  const start = SOURCE.indexOf(`export const ${name}`);
  expect(start, `${name} дар пакет нест`).toBeGreaterThan(-1);
  const open = SOURCE.indexOf("[", start);
  const close = SOURCE.indexOf("]", open);
  return [...SOURCE.slice(open, close).matchAll(/"([^"]+)"/g)].map((match) => match[1]!);
}

/** Номи майдонҳои як interface. */
function interfaceFields(name: string): string[] {
  const start = SOURCE.indexOf(`export interface ${name} {`);
  expect(start, `${name} дар пакет нест`).toBeGreaterThan(-1);
  const open = SOURCE.indexOf("{", start);
  const close = SOURCE.indexOf("\n}", open);
  return [...SOURCE.slice(open, close).matchAll(/^\s{2}([a-z_]+)\??:/gm)].map(
    (match) => match[1]!,
  );
}

describe("public-content contract", () => {
  it("keeps the content type list identical", () => {
    expect(constList("PUBLIC_CONTENT_TYPES")).toEqual([...PUBLIC_CONTENT_TYPES]);
  });

  it("keeps the banner placement list identical", () => {
    expect(constList("PUBLIC_BANNER_PLACEMENTS")).toEqual([...PUBLIC_BANNER_PLACEMENTS]);
  });

  it("keeps the page DTO field set identical", () => {
    // Рӯйхати маҳаллӣ ҚАСДАН дастӣ навишта шудааст: агар аз худи тип сохта
    // мешуд, тест ҳамеша сабз мебуд ва майдони фаромӯшшударо намегирифт.
    const local: Array<keyof PublicContentPageDto> = [
      "id",
      "public_id",
      "content_type",
      "slug",
      "status",
      "category",
      "display_order",
      "is_featured",
      "cover_image",
      "og_image",
      "publish_at",
      "unpublish_at",
      "published_at",
      "promo_starts_at",
      "promo_ends_at",
      "promo_badge",
      "banner_placement",
      "banner_link_url",
      "row_version",
      "publish_blockers",
      "translations",
    ];
    expect(interfaceFields("PublicContentPageDto").sort()).toEqual(
      [...local].map(String).sort(),
    );
  });

  it("keeps the translation DTO field set identical", () => {
    expect(interfaceFields("PublicContentTranslationDto").sort()).toEqual(
      [
        "body_html",
        "cta_label",
        "cta_url",
        "image_alt",
        "locale",
        "row_version",
        "seo_description",
        "seo_title",
        "summary",
        "title",
      ].sort(),
    );
  });

  it("keeps the category DTO field set identical", () => {
    expect(interfaceFields("PublicContentCategoryDto").sort()).toEqual(
      [
        "content_type",
        "id",
        "is_active",
        "name_en",
        "name_ru",
        "name_tg",
        "order",
        "row_version",
        "slug",
      ].sort(),
    );
  });

  it("keeps every manage path relative and trailing-slashed", () => {
    const paths = [...SOURCE.matchAll(/const (?:PAGES|CATEGORIES) = "([^"]+)"/g)].map(
      (match) => match[1]!,
    );
    expect(paths.length).toBe(2);
    for (const path of paths) {
      expect(path.startsWith("/")).toBe(true);
      expect(path.endsWith("/")).toBe(true);
      // Префикси `/api/v1` дар худи `ApiClient` аст — такрори он ду бор
      // роҳро мешикаст.
      expect(path.startsWith("/api")).toBe(false);
    }
  });
});
