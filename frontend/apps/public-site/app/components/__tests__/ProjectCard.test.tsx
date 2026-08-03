import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ProjectCard } from "../ProjectCard";
import { ProjectGallery } from "../ProjectGallery";
import { ProjectShare } from "../ProjectShare";

const card = {
  public_id: "public-1",
  slug: "navruz",
  title: "Наврӯз",
  short_description: "Хонаи нав",
  location: "Душанбе",
  city: "Душанбе",
  status: "Сохта шуда истодааст",
  progress: 42,
  completion_date: null,
  starting_price: "620000.00",
  currency: "TJS",
  available_units: 7,
  buildings_count: 2,
  is_featured: true,
  image: null,
  image_alt: "Лоиҳаи Наврӯз",
  detail_path: "/tg/projects/navruz",
};

describe("ProjectCard", () => {
  it("renders one semantic destination without an internal id", () => {
    render(
      <ProjectCard
        project={card}
        locale="tg"
        prefix="/c/demo"
        analyticsEvent="project_related_click"
      />,
    );
    const links = screen.getAllByRole("link");
    expect(
      links.every(
        (link) => link.getAttribute("href") === "/c/demo/tg/projects/navruz",
      ),
    ).toBe(true);
    expect(
      links.every(
        (link) =>
          link.getAttribute("data-analytics-event") === "project_related_click",
      ),
    ).toBe(true);
    expect(screen.getByText("Наврӯз")).toBeInTheDocument();
    expect(screen.queryByText("public-1")).not.toBeInTheDocument();
  });
});

describe("ProjectGallery", () => {
  it("opens by keyboard, traps focus and closes with Escape", async () => {
    const user = userEvent.setup();
    render(
      <ProjectGallery
        images={[{ url: "/building.webp", caption: "Намо", alt: "Бино" }]}
      />,
    );
    await user.tab();
    expect(screen.getByRole("button", { name: "Намо" })).toHaveAttribute(
      "data-analytics-event",
      "project_gallery_open",
    );
    await user.keyboard("{Enter}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("ProjectShare", () => {
  it("uses the native share sheet when available", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    const user = userEvent.setup();
    render(<ProjectShare label="Мубодила" title="Наврӯз" />);

    const button = screen.getByRole("button", { name: /Мубодила/ });
    expect(button).toHaveAttribute(
      "data-analytics-event",
      "project_social_click",
    );
    await user.click(button);

    expect(share).toHaveBeenCalledWith({
      title: "Наврӯз",
      url: window.location.href,
    });
  });
});
