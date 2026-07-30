import axe from "axe-core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import type {
  PublicBuildingCard,
  PublicFloorSummary,
} from "../../../lib/types";
import { BuildingCard } from "../BuildingCard";
import { FloorSelector } from "../FloorSelector";

const building: PublicBuildingCard = {
  public_id: "building-public-1",
  slug: "tower-a",
  project_slug: "navruz",
  title: "Бинои А",
  code: "A",
  status: "Дар сохтмон",
  progress: 48,
  completion_date: "2027-12-01",
  floors_count: 12,
  apartments_count: 96,
  available_units: 18,
  starting_price: "650000.00",
  currency: "TJS",
  image: null,
  image_alt: "Бинои А",
  detail_path: "/tg/projects/navruz/buildings/tower-a",
};

const floors: PublicFloorSummary[] = [
  {
    public_id: "floor-public-basement",
    identifier: "basement-1",
    label: "Таҳхона",
    number: -1,
    floor_type: "basement",
    display_order: 0,
    units_count: 2,
    available_units: 1,
    detail_path: "/tg/projects/navruz/buildings/tower-a/floors/basement-1",
  },
  {
    public_id: "floor-public-ground",
    identifier: "ground",
    label: "Ошёнаи заминӣ",
    number: 0,
    floor_type: "ground",
    display_order: 1,
    units_count: 4,
    available_units: 2,
    detail_path: "/tg/projects/navruz/buildings/tower-a/floors/ground",
  },
  {
    public_id: "floor-public-1",
    identifier: "floor-1",
    label: "Ошёнаи 1",
    number: 1,
    floor_type: "standard",
    display_order: 2,
    units_count: 8,
    available_units: 4,
    detail_path: "/tg/projects/navruz/buildings/tower-a/floors/floor-1",
  },
];

describe("BuildingCard", () => {
  it("uses the public route, localized labels and no raw database id", () => {
    render(
      <BuildingCard
        building={building}
        prefix="/c/demo"
        locale="tg"
        analyticsEvent="related_building_click"
        labels={{
          floors: "Ошёнаҳо",
          available: "Хонаҳои дастрас",
          progress: "Пешрафт",
        }}
      />,
    );

    const links = screen.getAllByRole("link");
    expect(
      links.every(
        (link) =>
          link.getAttribute("href") ===
          "/c/demo/tg/projects/navruz/buildings/tower-a",
      ),
    ).toBe(true);
    expect(
      links.every(
        (link) =>
          link.getAttribute("data-analytics-event") ===
          "related_building_click",
      ),
    ).toBe(true);
    expect(screen.getByText("Хонаҳои дастрас")).toBeInTheDocument();
    expect(screen.queryByText("building-public-1")).not.toBeInTheDocument();
  });
});

describe("FloorSelector", () => {
  it("marks the selected floor and supports arrows, Home and End", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FloorSelector
        floors={floors}
        selected="ground"
        prefix="/c/demo"
        label="Интихоби ошёна"
        availableLabel="дастрас"
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links[1]).toHaveAttribute("aria-current", "page");
    expect(links[1]).toHaveAccessibleName("Ошёнаи заминӣ: 2 дастрас");

    links[0]?.focus();
    await user.keyboard("{ArrowRight}");
    expect(links[1]).toHaveFocus();
    await user.keyboard("{End}");
    expect(links[2]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(links[0]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(links[2]).toHaveFocus();

    const result = await axe.run(container);
    expect(result.violations).toEqual([]);
  });
});
