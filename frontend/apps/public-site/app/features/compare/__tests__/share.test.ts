// Пайванди мубодилашаванда: `?ids=` ҳеҷ гоҳ маълумоти боварибахш нест.

import { describe, expect, it } from "vitest";

import { COMPARE_LIMIT } from "../../favorites/useSelection";
import { buildCompareShareUrl, parseCompareIds, serializeCompareIds } from "../share";

describe("parseCompareIds", () => {
  it("reads a normal list", () => {
    expect(parseCompareIds("apt-a,apt-b", COMPARE_LIMIT)).toEqual(["apt-a", "apt-b"]);
  });

  it("trims spaces and drops empty parts", () => {
    expect(parseCompareIds(" apt-a , , apt-b ", COMPARE_LIMIT)).toEqual(["apt-a", "apt-b"]);
  });

  it("returns nothing for a missing or blank parameter", () => {
    expect(parseCompareIds(null, COMPARE_LIMIT)).toEqual([]);
    expect(parseCompareIds("   ", COMPARE_LIMIT)).toEqual([]);
  });

  it("drops values that are not public slugs at all", () => {
    expect(
      parseCompareIds("apt-a,../../etc/passwd,<script>,apt b,apt-b", COMPARE_LIMIT),
    ).toEqual(["apt-a", "apt-b"]);
  });

  it("removes duplicates and applies the limit", () => {
    expect(parseCompareIds("a,a,b,c,d,e,f", COMPARE_LIMIT)).toEqual(["a", "b", "c", "d"]);
  });

  it("survives an absurdly long parameter", () => {
    const raw = Array.from({ length: 5000 }, (_, index) => `apt-${index}`).join(",");
    expect(parseCompareIds(raw, COMPARE_LIMIT)).toHaveLength(COMPARE_LIMIT);
  });
});

describe("buildCompareShareUrl", () => {
  it("builds an absolute link for a subdomain tenant", () => {
    expect(
      buildCompareShareUrl({
        origin: "https://demo.example",
        prefix: "",
        locale: "tg",
        ids: ["apt-a", "apt-b"],
      }),
    ).toBe("https://demo.example/tg/compare?ids=apt-a%2Capt-b");
  });

  it("keeps the path prefix of a path-based tenant", () => {
    expect(
      buildCompareShareUrl({
        origin: "https://buildhub.example",
        prefix: "/c/acme",
        locale: "ru",
        ids: ["apt-a"],
      }),
    ).toBe("https://buildhub.example/c/acme/ru/compare?ids=apt-a");
  });

  it("round-trips through serialize and parse", () => {
    const ids = ["apt-a", "apt-b"];
    expect(parseCompareIds(serializeCompareIds(ids), COMPARE_LIMIT)).toEqual(ids);
  });
});
