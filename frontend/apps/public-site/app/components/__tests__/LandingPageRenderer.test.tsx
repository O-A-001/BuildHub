import React from "react";
import axe from "axe-core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type {
  LandingSectionType,
  PublicHomepage,
  PublicLandingSection,
} from "../../../lib/types";
import { LandingPageRenderer } from "../LandingPageRenderer";

function section(
  type: LandingSectionType,
  position: number,
  overrides: Partial<PublicLandingSection> = {},
): PublicLandingSection {
  return {
    key: `${type}-${position}`,
    type,
    position,
    layout: type === "hero" ? "centered" : "grid",
    background: "default",
    anchor: null,
    content: {
      eyebrow: "",
      title: `${type} title`,
      subtitle: "",
      body: "",
      primary_cta_label: "",
      secondary_cta_label: "",
      image_alt: "",
      items: [],
    },
    settings: { schema_version: 1 },
    image: null,
    ...overrides,
  };
}

function homepage(sections: PublicLandingSection[]): PublicHomepage {
  return {
    page: {
      title: "BuildHub Homes",
      seo_title: "BuildHub Homes",
      seo_description: "Public homepage",
      og_image: null,
      locale: "en",
      published_at: null,
    },
    sections,
  };
}

describe("LandingPageRenderer", () => {
  it("renders all supported section payloads in API order with exactly one H1", () => {
    const sections = [
      section("hero", 0, {
        content: {
          ...section("hero", 0).content,
          title: "A trusted home",
          primary_cta_label: "Contact us",
        },
        settings: {
          schema_version: 1,
          primary_action: { type: "route", value: "contact", new_tab: false },
        },
      }),
      section("company_intro", 1, {
        content: {
          ...section("company_intro", 1).content,
          body: "Company story",
        },
      }),
      section("featured_projects", 2, {
        projects: [
          {
            slug: null,
            title: "Project A",
            location: "Dushanbe",
            status: "active",
            image: null,
            starting_price: "100000",
            currency: "TJS",
            available_units: 4,
            clickable: false,
          },
        ],
      }),
      section("featured_apartments", 3, {
        apartments: [
          {
            key: "unit-a",
            rooms: 2,
            area: "64.5",
            floor: 4,
            project: "Project A",
            building: "Building 1",
            price: "700000",
            currency: "TJS",
            status: "available",
            image: null,
            clickable: false,
          },
        ],
      }),
      section("statistics", 4, {
        statistics: [{ key: "homes", value: 120, label: "Homes delivered" }],
      }),
      section("advantages", 5, {
        settings: {
          schema_version: 1,
          items: [{ key: "quality", icon: "shield" }],
        },
        content: {
          ...section("advantages", 5).content,
          items: [
            {
              key: "quality",
              title: "Quality",
              description: "Verified materials",
            },
          ],
        },
      }),
      section("testimonials", 6, {
        testimonials: [
          {
            author: "Customer",
            role: "",
            quote: "A clear process",
            rating: 5,
            avatar: null,
          },
        ],
      }),
      section("partners", 7, {
        partners: [{ name: "Partner", logo: null, url: null, alt: "Partner" }],
      }),
      section("contact_preview", 8, {
        contact: {
          phone: "+992 900000000",
          email: "public@example.test",
          address: "Dushanbe",
          whatsapp: false,
          telegram: false,
        },
      }),
      section("cta", 9, {
        content: { ...section("cta", 9).content, body: "Start today" },
      }),
    ];

    const { container } = render(
      <LandingPageRenderer
        homepage={homepage(sections)}
        locale="en"
        prefix="/c/company"
        preview={false}
        exitPreviewHref="/en"
      />,
    );

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByText("Project A")).toHaveLength(2);
    expect(screen.getByText(/A clear process/)).toBeInTheDocument();
    const sectionHeadings = Array.from(container.querySelectorAll("h1,h2")).map(
      (node) => node.textContent,
    );
    expect(sectionHeadings.slice(0, 4)).toEqual([
      "A trusted home",
      "company_intro title",
      "featured_projects title",
      "featured_apartments title",
    ]);
  });

  it("shows a signed-preview banner and preserves a fallback H1 on an empty page", () => {
    render(
      <LandingPageRenderer
        homepage={homepage([])}
        locale="en"
        prefix=""
        preview
        exitPreviewHref="/en"
      />,
    );
    expect(
      screen.getByRole("complementary", { name: /preview mode/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "BuildHub Homes",
    );
    expect(screen.getByRole("link", { name: /exit preview/i })).toHaveAttribute(
      "href",
      "/en",
    );
  });

  it("omits unknown future section types without crashing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const unknown = {
      ...section("cta", 0),
      key: "future-0",
      type: "future_section",
    } as unknown as PublicLandingSection;
    render(
      <LandingPageRenderer
        homepage={homepage([unknown])}
        locale="en"
        prefix=""
        preview={false}
        exitPreviewHref="/en"
      />,
    );
    expect(warn).toHaveBeenCalledWith("Unknown landing section omitted", {
      type: "future_section",
    });
    warn.mockRestore();
  });

  it("has no automated accessibility violations for representative content", async () => {
    const { container } = render(
      <LandingPageRenderer
        homepage={homepage([
          section("hero", 0, {
            content: {
              ...section("hero", 0).content,
              title: "Accessible homes",
              image_alt: "Exterior of a completed apartment building",
            },
            image: "https://cdn.example.test/hero.webp",
          }),
          section("contact_preview", 1, {
            contact: {
              phone: "+992 900000000",
              email: "public@example.test",
              address: "Dushanbe",
              whatsapp: false,
              telegram: false,
            },
          }),
        ])}
        locale="en"
        prefix=""
        preview={false}
        exitPreviewHref="/en"
      />,
    );
    const result = await axe.run(container);
    expect(result.violations).toEqual([]);
  });
});
