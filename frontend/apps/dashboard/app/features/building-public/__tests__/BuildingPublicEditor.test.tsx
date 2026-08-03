import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "@buildhub/auth";
import type { BuildingPublicProfileDto } from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";
import { BuildingPublicEditor } from "../BuildingPublicEditor";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

vi.mock("@buildhub/api-client/src/files", () => ({
  createFilesApi: () => ({ uploadFile: vi.fn() }),
}));

function makeProfile(
  overrides: Partial<BuildingPublicProfileDto> = {},
): BuildingPublicProfileDto {
  return {
    id: "profile-1",
    building: "building-1",
    project: "project-1",
    public_id: "public-building-1",
    public_slug: "tower-a",
    publication_status: "draft",
    is_public: false,
    is_featured: false,
    display_order: 0,
    cover_image: null,
    hero_image: null,
    og_image: null,
    public_progress: 35,
    public_stage: "structure",
    progress_updated_at: null,
    show_progress: true,
    show_completion_date: true,
    show_floors: true,
    show_available_units: true,
    show_prices: true,
    show_documents: true,
    show_amenities: true,
    published_at: null,
    published_by: null,
    row_version: 3,
    translations: [
      {
        locale: "tg",
        title: "Бинои А",
        short_description: "Кӯтоҳ",
        full_description: "Тавсифи пурра",
        public_location: "Душанбе",
        stage_label: "Сохтор",
        status_label: "Дар сохтмон",
        cta_label: "Тамос",
        seo_title: "Бинои А",
        seo_description: "SEO",
        image_alt: "Бинои А",
      },
    ],
    gallery: [],
    amenities: [],
    documents: [],
    floors: [
      {
        id: "floor-profile-1",
        floor: "floor-1",
        building: "building-1",
        public_id: "public-floor-1",
        public_identifier: "floor-1",
        number: 1,
        floor_type: "standard",
        is_visible: true,
        display_order: 1,
        plan_image: null,
        show_unit_numbers: true,
        show_prices: true,
        show_statuses: true,
        show_areas: true,
        publication_status: "draft",
        published_at: null,
        row_version: 2,
        translations: [
          {
            locale: "tg",
            public_label: "Ошёнаи 1",
            plan_alt: "Нақшаи ошёнаи 1",
            seo_title: "",
            seo_description: "",
          },
        ],
      },
    ],
    ...overrides,
  };
}

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("BuildingPublicEditor", () => {
  it("saves localized building and floor content with both row versions", async () => {
    const user = userEvent.setup();
    const update = vi.fn().mockResolvedValue(makeProfile({ row_version: 4 }));
    const buildings = {
      get: vi.fn().mockResolvedValue(makeProfile()),
      update,
      preview: vi.fn(),
      publish: vi.fn(),
      unpublish: vi.fn(),
      bulkFloors: vi.fn(),
    };
    auth.state = makeAuthState({
      client: {
        publicSite: {
          buildings,
          floors: {
            preview: vi.fn(),
            publish: vi.fn(),
            unpublish: vi.fn(),
          },
        },
      } as never,
      permissions: [
        "buildings.public_view_config",
        "buildings.public_manage",
        "floors.public_manage",
      ],
    });

    renderWithLocale(<BuildingPublicEditor buildingId="building-1" />);
    const title = await screen.findByRole("textbox", { name: "Title" });
    await user.clear(title);
    await user.type(title, "Бинои Нав");
    const floorLabel = screen.getByRole("textbox", { name: "Label TG" });
    await user.clear(floorLabel);
    await user.type(floorLabel, "Ошёнаи якум");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(
      "building-1",
      expect.objectContaining({
        translations: expect.arrayContaining([
          expect.objectContaining({ locale: "tg", title: "Бинои Нав" }),
        ]),
        floors: expect.arrayContaining([
          expect.objectContaining({
            floor: "floor-1",
            expected_version: 2,
            translations: expect.arrayContaining([
              expect.objectContaining({
                locale: "tg",
                public_label: "Ошёнаи якум",
              }),
            ]),
          }),
        ]),
      }),
      3,
    );
  });

  it("runs tenant-scoped floor bulk publishing and hides mutation controls without permissions", async () => {
    const user = userEvent.setup();
    const bulkFloors = vi.fn().mockResolvedValue(makeProfile().floors);
    const buildings = {
      get: vi.fn().mockResolvedValue(makeProfile()),
      bulkFloors,
    };
    auth.state = makeAuthState({
      client: { publicSite: { buildings } } as never,
      permissions: ["buildings.public_view_config", "floors.public_publish"],
    });

    const { unmount } = renderWithLocale(
      <BuildingPublicEditor buildingId="building-1" />,
    );
    const floor = await screen.findByRole("checkbox", { name: "Ошёнаи 1" });
    await user.click(floor);
    await user.click(screen.getByRole("button", { name: "Нашри интихобшуда" }));
    await waitFor(() =>
      expect(bulkFloors).toHaveBeenCalledWith("building-1", "publish", [
        { floor: "floor-1", expected_version: 2 },
      ]),
    );

    unmount();
    auth.state = makeAuthState({
      client: {
        publicSite: {
          buildings: { get: vi.fn().mockResolvedValue(makeProfile()) },
        },
      } as never,
      permissions: ["buildings.public_view_config"],
    });
    renderWithLocale(<BuildingPublicEditor buildingId="building-1" />);
    await screen.findByRole("textbox", { name: "Title" });
    expect(
      screen.queryByRole("button", { name: "Нигоҳ доштан" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Нашр кардан" }),
    ).not.toBeInTheDocument();
  });
});
