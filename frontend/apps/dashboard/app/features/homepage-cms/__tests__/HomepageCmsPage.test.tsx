import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  LandingPageDto,
  LandingSectionDto,
  LandingSectionType,
} from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";
import {
  makePublicSiteApiStub,
  makeSettings,
  type PublicSiteRoutes,
} from "../../website-settings/__tests__/_support";
import { HomepageCmsPage } from "../HomepageCmsPage";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const permissions = [
  "public_site.view",
  "public_site.manage",
  "public_site.preview",
  "public_site.publish",
];
const t = (key: string) => translate("tg", key);

function makeSection(
  id: string,
  position: number,
  type: LandingSectionType = "hero",
): LandingSectionDto {
  return {
    id,
    section_type: type,
    position,
    is_enabled: true,
    status: "draft",
    layout_variant: type === "hero" ? "centered" : "band",
    background_variant: "default",
    anchor_id: position === 0 ? "hero" : `section-${position}`,
    settings: { schema_version: 1 },
    image: null,
    featured_project_ids: [],
    featured_unit_ids: [],
    testimonial_ids: [],
    partner_ids: [],
    row_version: 1,
    translations: [
      {
        locale: "tg",
        eyebrow: "",
        title: `${type} tg`,
        subtitle: "",
        body: "",
        primary_cta_label: "",
        secondary_cta_label: "",
        image_alt: "",
        items: [],
        row_version: 1,
      },
    ],
  };
}

function makePage(
  sections: LandingSectionDto[] = [makeSection("section-1", 0)],
): LandingPageDto {
  return {
    id: "page-1",
    status: "draft",
    title: "Homepage",
    seo_title: "",
    seo_description: "",
    og_image: null,
    row_version: 3,
    published_at: null,
    translations: [
      {
        locale: "tg",
        title: "Саҳифаи асосӣ",
        seo_title: "Хонаҳои нав",
        seo_description: "Хонаҳои нав дар Душанбе",
        row_version: 1,
      },
    ],
    sections,
  };
}

function setup(routes: PublicSiteRoutes, allowed = permissions) {
  const { publicSite, calls } = makePublicSiteApiStub(routes);
  auth.state = makeAuthState({ client: { publicSite }, permissions: allowed });
  return calls;
}

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("HomepageCmsPage", () => {
  it("loads localized page SEO, section status, and translation completeness", async () => {
    const page = makePage();
    setup({
      get: (path) => {
        if (path === "/public-site/homepage/") return Promise.resolve(page);
        if (path === "/public-site/settings/")
          return Promise.resolve(makeSettings());
        return undefined;
      },
    });

    renderWithLocale(<HomepageCmsPage />);

    expect(
      await screen.findByRole("heading", { name: t("landingCms.title") }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue("Хонаҳои нав")).toBeInTheDocument();
    expect(screen.getAllByText("TG").length).toBeGreaterThan(0);
    expect(screen.getAllByTitle(t("landingCms.missing"))).toHaveLength(2);
  });

  it("creates a translated section and sends the strict schema payload", async () => {
    const user = userEvent.setup();
    let page = makePage([]);
    const calls = setup({
      get: (path) => {
        if (path === "/public-site/homepage/") return Promise.resolve(page);
        if (path === "/public-site/settings/")
          return Promise.resolve(makeSettings());
        return undefined;
      },
      post: (path, body) => {
        if (path !== "/public-site/homepage/sections/") return undefined;
        const created = makeSection("created-1", 0);
        page = { ...page, row_version: 4, sections: [created] };
        return Promise.resolve({ ...created, ...(body as object) });
      },
    });

    renderWithLocale(<HomepageCmsPage />);
    await screen.findByText(t("landingCms.empty"));
    await user.click(screen.getByRole("button", { name: t("landingCms.add") }));
    await user.type(
      screen.getAllByLabelText(t("landingCms.sectionTitle")).at(-1)!,
      "Қаҳрамон",
    );
    await user.click(
      screen.getAllByRole("button", { name: t("landingCms.save") }).at(-1)!,
    );

    await waitFor(() => {
      expect(
        calls.post.some(
          (call) => call.path === "/public-site/homepage/sections/",
        ),
      ).toBe(true);
    });
    const create = calls.post.find(
      (call) => call.path === "/public-site/homepage/sections/",
    );
    expect(create?.body).toMatchObject({
      section_type: "hero",
      layout_variant: "text-left-image-right",
      background_variant: "default",
      translations: expect.arrayContaining([
        expect.objectContaining({ locale: "tg", title: "Қаҳрамон", items: [] }),
      ]),
    });
  });

  it("supports keyboard reorder, permission-aware controls, and preview launch", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    let page = makePage([makeSection("one", 0), makeSection("two", 1, "cta")]);
    const calls = setup({
      get: (path) => {
        if (path === "/public-site/homepage/") return Promise.resolve(page);
        if (path === "/public-site/settings/") {
          return Promise.resolve(makeSettings({ path_slug: "landing-co" }));
        }
        return undefined;
      },
      post: (path, body) => {
        if (path === "/public-site/homepage/reorder/") {
          const ids = (body as { section_ids: string[] }).section_ids;
          page = {
            ...page,
            row_version: 4,
            sections: ids.map((id, index) => ({
              ...page.sections.find((item) => item.id === id)!,
              position: index,
            })),
          };
          return Promise.resolve(page);
        }
        if (path === "/public-site/homepage/preview/") {
          return Promise.resolve({
            token: "signed-token",
            expires_in: 900,
            page_version: 4,
          });
        }
        return undefined;
      },
    });

    renderWithLocale(<HomepageCmsPage />);
    await screen.findByText(t("landingCms.type.hero"));
    await user.click(
      screen.getByRole("button", { name: `${t("landingCms.moveDown")}: 1` }),
    );
    await waitFor(() => {
      expect(
        calls.post.find((call) => call.path.endsWith("/reorder/"))?.body,
      ).toMatchObject({
        section_ids: ["two", "one"],
        expected_version: 3,
      });
    });
    await user.click(
      screen.getByRole("button", { name: t("landingCms.preview") }),
    );
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(open.mock.calls[0]?.[0]).toContain(
      "/c/landing-co/tg?preview_token=signed-token",
    );
  });

  it("hides mutation controls from a view-only user", async () => {
    const page = makePage();
    setup(
      {
        get: (path) => {
          if (path === "/public-site/homepage/") return Promise.resolve(page);
          if (path === "/public-site/settings/")
            return Promise.resolve(makeSettings());
          return undefined;
        },
      },
      ["public_site.view"],
    );

    renderWithLocale(<HomepageCmsPage />);
    await screen.findByText(t("landingCms.type.hero"));
    expect(
      screen.queryByRole("button", { name: t("landingCms.add") }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("landingCms.publish") }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("landingCms.preview") }),
    ).not.toBeInTheDocument();
  });
});
