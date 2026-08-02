// Занҷири ПУРРАи саҳифаи `/content`-и dashboard — санҷиши васлкунӣ.
//
// ЧАРО ИН ТЕСТ ВУҶУД ДОРАД
// ------------------------
// `ContentCmsPage` ва `resolveContentApi` пурра навишта шудаанд ва тестҳои
// худро доранд (`ContentCmsPage.test.tsx` API-ро тавассути prop медиҳад).
// Вале дар МАҲСУЛОТ саҳифа API-ро аз `useAuth().client` мегирад ва матнро аз
// `translate()` — ва маҳз ин ду ҳалқаи занҷир дар файлҳои МУШТАРАКИ
// `packages/api-client/src/index.ts` ва `packages/i18n/src/index.ts` баста
// мешаванд. Ҳарду як бор фаромӯш шуданд ва саҳифа дар маҳсулот ба ҷои ҷадвал
// хатои «мазмун бор нашуд» ва матни `publicContent.title`-и хом медод, ҳол он
// ки ҳамаи тестҳои компонент сабз буданд.
//
// Ин тест маҳз ҳамон холигиро мебандад: он ҳеҷ mock надорад ва ба худи
// пакетҳо муроҷиат мекунад. Агар яке аз ду сатри васлкунӣ гум шавад — тест
// сурх мешавад, на маҳсулот.

import { describe, expect, it } from "vitest";
import { ApiClient } from "@buildhub/api-client";
import { LOCALES, translate, type Locale } from "@buildhub/i18n";

import { resolveContentApi } from "../api";
import { PUBLIC_BANNER_PLACEMENTS, PUBLIC_CONTENT_TYPES } from "../types";

/** Клиенти воқеӣ бо токенҳои санҷишӣ — ҳеҷ дархости шабака намекунад. */
function makeClient(): ApiClient {
  return new ApiClient({
    getTokens: () => ({ access: null, refresh: null }),
    setTokens: () => undefined,
  });
}

describe("ApiClient wiring", () => {
  it("exposes the public-content adapter on the real client", () => {
    // БЕ сатри `this.publicContent = createPublicContentApi({…})` дар
    // `packages/api-client/src/index.ts` ин ҷо `null` мемонад ва саҳифаи
    // `/content` дар маҳсулот ҳеҷ гоҳ маълумот намегирад.
    const api = resolveContentApi(makeClient());
    expect(api, "adapter-и `publicContent` ба ApiClient васл нашудааст").not.toBeNull();
  });

  it("wires every method the CMS page actually calls", () => {
    const api = resolveContentApi(makeClient());
    for (const method of [
      "list",
      "get",
      "create",
      "update",
      "remove",
      "preview",
      "publish",
      "unpublish",
      "reorder",
    ] as const) {
      expect(typeof api?.pages[method], `pages.${method}`).toBe("function");
    }
    for (const method of ["list", "create", "update", "remove"] as const) {
      expect(typeof api?.categories[method], `categories.${method}`).toBe("function");
    }
  });

  it("keeps resolveContentApi honest about a client without the adapter", () => {
    // Ҳимояи худи ҳалкунанда: агар он ҳамеша объект бармегардонд, тести
    // болоӣ ҳеҷ гоҳ сурх намешуд.
    expect(resolveContentApi({})).toBeNull();
    expect(resolveContentApi(null)).toBeNull();
  });
});

/** Калидҳое, ки саҳифа дар ҳар render-и муваффақ ҳатман талаб мекунад. */
const REQUIRED_KEYS = [
  "publicContent.title",
  "publicContent.subtitle",
  "publicContent.status",
  "publicContent.blockers",
  "publicContent.schedule",
  "publicContent.schedule.hint",
  "publicContent.translations",
  "publicContent.translations.hint",
  "publicContent.loadFailed",
  "publicContent.saved",
  "publicContent.published",
  "publicContent.unpublished",
  "publicContent.previewCopied",
  "publicContent.deniedTitle",
  "publicContent.deniedText",
  "publicContent.empty.title",
  "publicContent.empty.text",
  "publicContent.action.create",
  "publicContent.action.edit",
  "publicContent.action.preview",
  "publicContent.action.publish",
  "publicContent.action.unpublish",
  "publicContent.action.moveUp",
  "publicContent.action.moveDown",
  "publicContent.field.title",
  "publicContent.field.slug",
  "publicContent.field.slugHint",
  "publicContent.field.summary",
  "publicContent.field.body",
  "publicContent.field.category",
  "publicContent.field.isFeatured",
  "publicContent.field.coverImage",
  "publicContent.field.seoTitle",
  "publicContent.field.seoDescription",
  "publicContent.field.publishAt",
  "publicContent.field.unpublishAt",
  "publicContent.field.promoBadge",
  "publicContent.field.promoStartsAt",
  "publicContent.field.promoEndsAt",
  "publicContent.field.bannerPlacement",
  "publicContent.field.bannerLinkUrl",
];

describe("dashboard dictionary wiring", () => {
  it.each(LOCALES as readonly Locale[])("resolves every static key in %s", (locale) => {
    for (const key of REQUIRED_KEYS) {
      // `translate` калиди хомро бармегардонад, агар тарҷума набошад — маҳз
      // ҳамин ба саҳифа мебаромад.
      expect(translate(locale, key), key).not.toBe(key);
    }
  });

  it.each(LOCALES as readonly Locale[])("resolves every content type label in %s", (locale) => {
    for (const type of PUBLIC_CONTENT_TYPES) {
      const key = `publicContent.type.${type}`;
      expect(translate(locale, key), key).not.toBe(key);
    }
  });

  it.each(LOCALES as readonly Locale[])("resolves every banner placement in %s", (locale) => {
    for (const placement of PUBLIC_BANNER_PLACEMENTS) {
      const key = `publicContent.placement.${placement}`;
      expect(translate(locale, key), key).not.toBe(key);
    }
  });

  it.each(LOCALES as readonly Locale[])("resolves every status label in %s", (locale) => {
    for (const status of ["draft", "published", "unpublished"]) {
      const key = `publicContent.status.${status}`;
      expect(translate(locale, key), key).not.toBe(key);
    }
  });
});
