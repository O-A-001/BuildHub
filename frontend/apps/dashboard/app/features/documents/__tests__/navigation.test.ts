// Тестҳои реестри навигатсияи МАРКАЗИ ҲУҶҶАТ — функсияҳои СОФ.
//
// Реестр ба чор саволи гуногун ҷавоб медиҳад (меню, дастрасӣ, сарлавҳа,
// breadcrumb). Ин тестҳо ҳамаро аз ЯК сарчашма месанҷанд.
//
// *** ДУ ДАВОИ МУҲИМТАРИНИ ИН ФАЙЛ ***
//   1. Бе `document.register_view` банди меню ПИНҲОН аст — ҳатто вақте ки
//      корбар иҷозатҳои дигари модулро дорад.
//   2. Банд гейти ПЛАН НАДОРАД: `showDocumentsNav` бо `hasFeature: () => false`
//      ҳамоно `true` медиҳад. Ин қарори МЕЪМОРИСТ (марказ рӯи ҳамаи модулҳо
//      кор мекунад) ва тест онро сабт мекунад, то касе онро «фаромӯшӣ» набинад
//      ва гейт илова накунад.

import { describe, expect, it } from "vitest";
import { hasTranslation, LOCALES } from "@buildhub/i18n";
import {
  DOCUMENTS_HOME,
  DOCUMENT_NAV_ITEMS,
  DOCUMENT_NAV_PERMISSIONS,
  canSeeDocumentNavItem,
  documentNavTrail,
  hasAnyDocumentPermission,
  showDocumentsNav,
  visibleDocumentNavItems,
} from "../navigation";
import { DOCUMENT_PERMISSIONS, documentRoutes } from "../shared/constants";

const all = (): ((code: string) => boolean) => () => true;
const none = (): ((code: string) => boolean) => () => false;
const only =
  (...codes: string[]): ((code: string) => boolean) =>
  (code) =>
    codes.includes(code);

describe("реестри навигатсия", () => {
  it("ҳеҷ матни сахткодшуда надорад — танҳо калиди i18n", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const item of DOCUMENT_NAV_ITEMS) {
        if (!hasTranslation(locale, item.labelKey)) missing.push(`${locale}: ${item.labelKey}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар роҳ аз `documentRoutes` меояд, на сатри дастӣ", () => {
    const known = new Set<string>(Object.values(documentRoutes));
    expect(DOCUMENT_NAV_ITEMS.filter((item) => !known.has(item.href)).map((i) => i.href)).toEqual([]);
  });

  it("ҳеҷ роҳ такрор намешавад", () => {
    const hrefs = DOCUMENT_NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("ҳар иҷозат аз `DOCUMENT_PERMISSIONS` меояд", () => {
    const known = new Set<string>(Object.values(DOCUMENT_PERMISSIONS));
    expect(DOCUMENT_NAV_PERMISSIONS.filter((code) => !known.has(code))).toEqual([]);
  });

  it("бе ягон иҷозат ҳеҷ банд намоён нест", () => {
    expect(hasAnyDocumentPermission(none())).toBe(false);
    expect(visibleDocumentNavItems(none())).toEqual([]);
  });

  it("бо ҳамаи иҷозатҳо ҳамаи бандҳо намоён мешаванд", () => {
    expect(visibleDocumentNavItems(all())).toHaveLength(DOCUMENT_NAV_ITEMS.length);
  });

  it("`document.search` ТАНҲО банди ҷустуҷӯро мекушояд", () => {
    // Феҳрист ва сабад дари ҷудо доранд — як коди умумӣ корбари ҷустуҷӯро ба
    // тамоми феҳристи ширкат роҳ медод.
    const hrefs = visibleDocumentNavItems(only(DOCUMENT_PERMISSIONS.search)).map((i) => i.href);
    expect(hrefs).toEqual([documentRoutes.search]);
  });

  it("`approval.delegate_for_others` низ банди делегатсияро мекушояд", () => {
    const item = DOCUMENT_NAV_ITEMS.find((entry) => entry.href === documentRoutes.delegations);
    expect(item).toBeDefined();
    expect(canSeeDocumentNavItem(item!, only(DOCUMENT_PERMISSIONS.registerView))).toBe(false);
    expect(canSeeDocumentNavItem(item!, only(DOCUMENT_PERMISSIONS.delegateManage))).toBe(true);
    expect(canSeeDocumentNavItem(item!, only(DOCUMENT_PERMISSIONS.delegateForOthers))).toBe(true);
  });
});

// =============================================================================
// Банди менюи АСОСӢ
// =============================================================================

describe("банди менюи асосӣ", () => {
  it("бе `document.register_view` ПИНҲОН аст", () => {
    expect(showDocumentsNav(none(), () => true)).toBe(false);
    // Иҷозатҳои дигари модул низ бандро НАМЕКУШОЯНД: ҳадафи банд феҳрист аст.
    expect(showDocumentsNav(only(DOCUMENT_PERMISSIONS.inboxView), () => true)).toBe(false);
    expect(showDocumentsNav(only(DOCUMENT_PERMISSIONS.search), () => true)).toBe(false);
  });

  it("бо `document.register_view` НАМОЁН аст", () => {
    expect(showDocumentsNav(only(DOCUMENT_PERMISSIONS.registerView), () => true)).toBe(true);
  });

  it("гейти ПЛАН НАДОРАД — қарори меъморӣ, на фаромӯшӣ", () => {
    // Ҳатто вақте ки ширкат ҳеҷ имконият надорад, банд намоён мемонад: маркази
    // ҳуҷҷат рӯи ҲАМАИ модулҳо кор мекунад ва `apps/documents/views.py`
    // `RequiresFeature` эълон намекунад. Навъе, ки модули он дар план нест,
    // умуман сатр надорад.
    expect(showDocumentsNav(only(DOCUMENT_PERMISSIONS.registerView), () => false)).toBe(true);
    // Аргументи дуюм умуман ихтиёрист.
    expect(showDocumentsNav(only(DOCUMENT_PERMISSIONS.registerView))).toBe(true);
  });

  it("ҳадафи банд саҳифаи феҳрист аст", () => {
    expect(DOCUMENTS_HOME).toBe(documentRoutes.registry);
  });
});

// =============================================================================
// Роҳи ноншикаста
// =============================================================================

describe("роҳи ноншикаста", () => {
  it("барои феҳрист ЯК зина дорад ва он истинод НАДОРАД", () => {
    const trail = documentNavTrail(DOCUMENTS_HOME);
    expect(trail).toHaveLength(1);
    expect(trail[0]?.href).toBeNull();
  });

  it("барои зерсаҳифа аз феҳрист оғоз мешавад", () => {
    const trail = documentNavTrail(documentRoutes.delegations);
    expect(trail.map((item) => item.labelKey)).toEqual([
      "documents.nav.registry",
      "documents.nav.delegations",
    ]);
    // Зинаи охирин истинод НАДОРАД — он худи саҳифаи ҷорист.
    expect(trail[trail.length - 1]?.href).toBeNull();
  });

  it("query ва slash-и охирин ба муқоиса халал намерасонанд", () => {
    const trail = documentNavTrail(`${documentRoutes.search}/?q=акт`);
    expect(trail.map((item) => item.labelKey)).toContain("documents.nav.search");
  });

  it("ҳар калиди зина дар ҳар се забон тарҷума дорад", () => {
    const paths = Object.values(documentRoutes);
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const path of paths) {
        for (const item of documentNavTrail(path)) {
          if (!hasTranslation(locale, item.labelKey)) missing.push(`${locale}: ${item.labelKey}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
