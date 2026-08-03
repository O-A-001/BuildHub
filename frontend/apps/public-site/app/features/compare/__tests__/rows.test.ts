// Сатрҳои ҷадвали муқоиса — мантиқ БЕ DOM.

import { describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";

import { makeCard } from "../../favorites/__tests__/_fixtures";
import { buildCompareRows } from "../rows";

const t = (key: string) => translate("tg", key);

describe("buildCompareRows", () => {
  it("covers every attribute the contract asks for", () => {
    const rows = buildCompareRows(
      [
        makeCard({
          slug: "a",
          price_per_m2: "3200.00",
          features: [{ code: "lift", name: "Лифт", value_type: "BOOLEAN", value: "" }],
        }),
      ],
      "tg",
      t,
    );
    expect(rows.map((row) => row.key)).toEqual([
      "project",
      "building",
      "floor",
      "rooms",
      "bedrooms",
      "bathrooms",
      "total_area",
      "living_area",
      "kitchen_area",
      "price",
      "price_per_m2",
      "status",
      "finishing",
      "balconies",
      "orientation",
      "features",
    ]);
  });

  it("drops a row that is empty for every apartment", () => {
    const rows = buildCompareRows(
      [makeCard({ slug: "a", kitchen_area: null }), makeCard({ slug: "b", kitchen_area: null })],
      "tg",
      t,
    );
    expect(rows.map((row) => row.key)).not.toContain("kitchen_area");
  });

  it("keeps a row when at least one apartment has the value", () => {
    const rows = buildCompareRows(
      [makeCard({ slug: "a", kitchen_area: "10.00" }), makeCard({ slug: "b", kitchen_area: null })],
      "tg",
      t,
    );
    const kitchen = rows.find((row) => row.key === "kitchen_area");
    expect(kitchen?.values[1]).toEqual([]);
    expect(kitchen?.values[0]?.[0]).toContain("10");
  });

  it("always keeps price and status, even when nothing is known", () => {
    const rows = buildCompareRows(
      [makeCard({ slug: "a", price: null, price_display: null, status: null })],
      "tg",
      t,
    );
    const keys = rows.map((row) => row.key);
    expect(keys).toContain("price");
    expect(keys).toContain("status");
  });

  it("never invents a price — a hidden price uses the backend message key", () => {
    const rows = buildCompareRows(
      [
        makeCard({
          slug: "a",
          price: null,
          price_display: "public.apartments.price.hidden",
        }),
      ],
      "tg",
      t,
    );
    const price = rows.find((row) => row.key === "price");
    expect(price?.values[0]).toEqual([translate("tg", "public.apartments.price.hidden")]);
  });

  it("refuses a message key from outside the allowed namespaces", () => {
    const rows = buildCompareRows(
      [makeCard({ slug: "a", price: null, price_display: "error.internal_error" })],
      "tg",
      t,
    );
    const price = rows.find((row) => row.key === "price");
    // Ба ҷои матни бегонаи луғат — матни сиёсати нарх.
    expect(price?.values[0]).toEqual([translate("tg", "public.apartments.price.hidden")]);
  });

  it("shows the hidden status without leaking why it is hidden", () => {
    const rows = buildCompareRows([makeCard({ slug: "a", status: null })], "tg", t);
    const status = rows.find((row) => row.key === "status");
    expect(status?.values[0]).toEqual([translate("tg", "public.apartments.status.hidden")]);
  });

  it("translates known finishing and orientation codes and passes unknown ones through", () => {
    const rows = buildCompareRows(
      [makeCard({ slug: "a", finishing: "turnkey", orientation: "sunward" })],
      "tg",
      t,
    );
    expect(rows.find((row) => row.key === "finishing")?.values[0]).toEqual([
      translate("tg", "public.apartments.finishing.turnkey"),
    ]);
    // Рамзи ношинос ҳамчун калиди хом чоп НАМЕШАВАД.
    expect(rows.find((row) => row.key === "orientation")?.values[0]).toEqual(["sunward"]);
  });

  it("renders features as a list of readable labels", () => {
    const rows = buildCompareRows(
      [
        makeCard({
          slug: "a",
          features: [
            { code: "lift", name: "Лифт", value_type: "BOOLEAN", value: "" },
            { code: "view", name: "Манзара", value_type: "TEXT", value: "кӯҳ" },
          ],
        }),
      ],
      "tg",
      t,
    );
    const features = rows.find((row) => row.key === "features");
    expect(features?.kind).toBe("list");
    expect(features?.values[0]).toEqual(["Лифт", "Манзара: кӯҳ"]);
  });

  it("uses the floor label when it exists and the number otherwise", () => {
    const rows = buildCompareRows(
      [
        makeCard({ slug: "a", floor: { identifier: "f1", label: "Ошёнаи 1", number: 1 } }),
        makeCard({ slug: "b", floor: { identifier: "f2", label: "", number: 2 } }),
      ],
      "tg",
      t,
    );
    const floor = rows.find((row) => row.key === "floor");
    expect(floor?.values).toEqual([["Ошёнаи 1"], ["2"]]);
  });

  it("produces one column per apartment in the given order", () => {
    const rows = buildCompareRows(
      [makeCard({ slug: "a" }), makeCard({ slug: "b" }), makeCard({ slug: "c" })],
      "tg",
      t,
    );
    for (const row of rows) expect(row.values).toHaveLength(3);
  });
});
