// СИМИ ДОМЕН: се сатре, ки ба ОРКЕСТРАТОР тааллуқ доранд.
//
// *** ЧАРО ИН ФАЙЛ ҶУДО АСТ ВА ЧАРО ӮРО РАД КАРДАН МУМКИН НЕСТ ***
//
// Ҳамаи тестҳои дигари ин бахш `client`-и СОХТА ва луғати МАҲАЛЛӢ мегиранд —
// яъне онҳо ҳатто он гоҳ сабз мемонанд, ки барелҳои пакетҳо домени сохтмонро
// умуман надонанд. Дар браузер бошад ҳамон ҳолат ду камбудии марговар медиҳад:
//
//   * `useAuth().client.construction` -> `undefined` -> ҳар саҳифа бо
//     «Cannot read properties of undefined» меафтад;
//   * `t("construction.…")` -> ХУДИ КАЛИД дар экран.
//
// Маҳз ин ду чиз дар Phase 4.5 «ҳарду тараф сабз, браузер хароб»-ро сохта
// буданд. Ин файл онҳоро ба гейти СУРХ табдил медиҳад, то ҳеҷ кас натавонад
// бахшро «тайёр» эълон кунад, пеш аз он ки сатрҳои зерин илова шаванд:
//
//   packages/api-client/src/index.ts
//     readonly construction: ConstructionApi;            // майдони класс
//     this.construction = createConstructionApi({ … });  // adapter дар constructor
//
//   packages/i18n/src/index.ts
//     ["construction", constructionMessages],            // дар DOMAIN_DICTIONARIES
//
//   packages/types/src/index.ts
//     export * from "./construction";
//
// Ҳамаи се файл ба оркестратор тааллуқ доранд (рӯйхати файлҳои мамнӯъ).

import { describe, expect, it } from "vitest";
import { ApiClient } from "@buildhub/api-client";
import { DOMAIN_DICTIONARIES, LOCALES, hasTranslation } from "@buildhub/i18n";

describe("`ApiClient.construction`", () => {
  it("майдони домен ҳаст ва методи `documents.list` дорад", () => {
    const client = new ApiClient({
      getTokens: () => ({ access: null, refresh: null }),
      setTokens: () => undefined,
    }) as unknown as { construction?: { documents?: { list?: unknown } } };

    expect(client.construction).toBeDefined();
    expect(typeof client.construction?.documents?.list).toBe("function");
  });
});

describe("реестри i18n", () => {
  it("домени `construction` дар `DOMAIN_DICTIONARIES` сабт шудааст", () => {
    const names = DOMAIN_DICTIONARIES.map(([name]) => name);
    expect(names).toContain("construction");
  });

  it("калиди домен дар ҳар се забон ҳал мешавад", () => {
    for (const locale of LOCALES) {
      expect(hasTranslation(locale, "construction.documents.title"), locale).toBe(true);
      expect(hasTranslation(locale, "construction.common.planned"), locale).toBe(true);
    }
  });
});
