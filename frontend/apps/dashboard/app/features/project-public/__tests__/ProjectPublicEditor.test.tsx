import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "@buildhub/auth";
import type { ProjectPublicProfileDto } from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";
import { ProjectPublicEditor } from "../ProjectPublicEditor";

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
  overrides: Partial<ProjectPublicProfileDto> = {},
): ProjectPublicProfileDto {
  return {
    id: "profile-1",
    project: "project-1",
    public_id: "public-1",
    public_slug: "navruz",
    publication_status: "draft",
    is_public: false,
    is_featured: false,
    display_order: 0,
    cover_image: null,
    hero_image: null,
    og_image: null,
    public_progress: 25,
    public_stage: "foundation",
    progress_updated_at: null,
    starting_price_override: null,
    show_starting_price: true,
    show_available_units: true,
    show_progress: true,
    show_completion_date: true,
    show_location: true,
    show_buildings: true,
    show_documents: true,
    show_amenities: true,
    published_at: null,
    published_by: null,
    row_version: 3,
    translations: [
      {
        locale: "tg",
        title: "Наврӯз",
        short_description: "Кӯтоҳ",
        full_description: "Тавсифи пурра",
        location_label: "Душанбе",
        status_label: "Дар сохтмон",
        hero_eyebrow: "",
        cta_label: "Тамос",
        seo_title: "Наврӯз",
        seo_description: "SEO",
        image_alt: "Лоиҳаи Наврӯз",
      },
    ],
    gallery: [],
    amenities: [],
    documents: [],
    ...overrides,
  };
}

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("ProjectPublicEditor", () => {
  it("loads translations, saves with row_version and publishes the draft", async () => {
    const user = userEvent.setup();
    const profile = makeProfile();
    const update = vi
      .fn()
      .mockImplementation(
        async (_projectId: string, body: Partial<ProjectPublicProfileDto>) =>
          makeProfile({ ...body, row_version: 4 }),
      );
    const publish = vi.fn().mockResolvedValue(
      makeProfile({
        publication_status: "published",
        is_public: true,
        row_version: 5,
      }),
    );
    const projects = {
      get: vi.fn().mockResolvedValue(profile),
      update,
      preview: vi.fn(),
      publish,
      unpublish: vi.fn(),
    };
    auth.state = makeAuthState({
      client: { publicSite: { projects } } as never,
      permissions: [
        "projects.public_view_config",
        "projects.public_manage",
        "projects.public_preview",
        "projects.public_publish",
      ],
    });

    renderWithLocale(<ProjectPublicEditor projectId="project-1" />);
    const title = await screen.findByRole("textbox", { name: "Title" });
    await user.clear(title);
    await user.type(title, "Наврӯз Residence");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(
      "project-1",
      expect.objectContaining({
        translations: expect.arrayContaining([
          expect.objectContaining({
            locale: "tg",
            title: "Наврӯз Residence",
          }),
        ]),
      }),
      3,
    );

    await user.click(screen.getByRole("button", { name: "Нашр кардан" }));
    await waitFor(() => expect(publish).toHaveBeenCalledWith("project-1", 4));
  });

  it("hides mutation controls without project public permissions", async () => {
    auth.state = makeAuthState({
      client: {
        publicSite: {
          projects: {
            get: vi.fn().mockResolvedValue(makeProfile()),
          },
        },
      } as never,
      permissions: ["projects.public_view_config"],
    });

    renderWithLocale(<ProjectPublicEditor projectId="project-1" />);
    await screen.findByRole("textbox", { name: "Title" });

    expect(
      screen.queryByRole("button", { name: "Нигоҳ доштан" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Нашр кардан" }),
    ).not.toBeInTheDocument();
  });
});
