// Таърихи маҳаллии ҷустуҷӯ.
//
// Талаботи амниятӣ, ки ин ҷо баста мешаванд: калид ба tenant баста аст, ҳадди
// сатрҳо риоя мешавад, ва ҳеҷ маълумоти вайрони Storage саҳифаро намешиканад.

import { beforeEach, describe, expect, it } from "vitest";

import {
  SEARCH_HISTORY_LIMIT,
  clearSearchHistory,
  forgetSearch,
  readSearchHistory,
  rememberSearch,
} from "../history";

const ALPHA = "11111111-1111-4111-8111-111111111111";
const BETA = "22222222-2222-4222-8222-222222222222";

describe("таърихи ҷустуҷӯ", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("холӣ аст, то он даме ки чизе сабт шавад", () => {
    expect(readSearchHistory(ALPHA)).toEqual([]);
  });

  it("пурсиши навро ба САРИ рӯйхат мегузорад", () => {
    rememberSearch(ALPHA, "Tower");
    rememberSearch(ALPHA, "Sitora");
    expect(readSearchHistory(ALPHA)).toEqual(["Sitora", "Tower"]);
  });

  it("такрорро бе назардошти ҳарфи калон/хурд ҷамъ мекунад", () => {
    rememberSearch(ALPHA, "Tower");
    rememberSearch(ALPHA, "tower");
    expect(readSearchHistory(ALPHA)).toEqual(["tower"]);
  });

  it("фазоҳоро норма мекунад ва пурсиши холиро сабт намекунад", () => {
    rememberSearch(ALPHA, "  Tower   One  ");
    rememberSearch(ALPHA, "   ");
    expect(readSearchHistory(ALPHA)).toEqual(["Tower One"]);
  });

  it("ҳадди сатрҳоро риоя мекунад", () => {
    for (let index = 0; index < SEARCH_HISTORY_LIMIT + 5; index += 1) {
      rememberSearch(ALPHA, `query-${index}`);
    }
    expect(readSearchHistory(ALPHA)).toHaveLength(SEARCH_HISTORY_LIMIT);
  });

  it("таърихи ду tenant ба ҳам намеомезад", () => {
    rememberSearch(ALPHA, "Tower");
    rememberSearch(BETA, "Sitora");
    expect(readSearchHistory(ALPHA)).toEqual(["Tower"]);
    expect(readSearchHistory(BETA)).toEqual(["Sitora"]);
  });

  it("як сатрро мебарорад", () => {
    rememberSearch(ALPHA, "Tower");
    rememberSearch(ALPHA, "Sitora");
    expect(forgetSearch(ALPHA, "tower")).toEqual(["Sitora"]);
  });

  it("тамоми таърихи ҳамин tenant-ро нест мекунад", () => {
    rememberSearch(ALPHA, "Tower");
    rememberSearch(BETA, "Sitora");
    expect(clearSearchHistory(ALPHA)).toEqual([]);
    expect(readSearchHistory(BETA)).toEqual(["Sitora"]);
  });

  it("маълумоти вайрони Storage-ро хомӯшона нодида мегирад", () => {
    window.localStorage.setItem(`bh.public.search.${ALPHA}`, "{not json");
    expect(readSearchHistory(ALPHA)).toEqual([]);
    window.localStorage.setItem(`bh.public.search.${ALPHA}`, JSON.stringify([1, null, "Tower"]));
    expect(readSearchHistory(ALPHA)).toEqual(["Tower"]);
  });
});
