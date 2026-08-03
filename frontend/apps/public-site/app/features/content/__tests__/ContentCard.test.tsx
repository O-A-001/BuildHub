// Корти мазмун: пайванд, нишонаҳо, дастрасӣ ва набудани пайванди мурда.

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ContentCard } from "../ContentCard";
import { makeCard } from "./_fixtures";

const t = (key: string) => key;

describe("ContentCard", () => {
  it("links the title to the detail path with the tenant prefix", () => {
    render(<ContentCard item={makeCard()} locale="tg" prefix="/c/demo" t={t} />);
    const link = screen.getByRole("link", { name: makeCard().title });
    expect(link).toHaveAttribute("href", "/c/demo/tg/news/sokhtmoni-nav");
  });

  it("never renders a dead link when the type has no detail route", () => {
    render(
      <ContentCard
        item={makeCard({ detail_path: null, content_type: "faq" })}
        locale="tg"
        prefix=""
        t={t}
      />,
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText(makeCard().title)).toBeInTheDocument();
  });

  it("falls back to the external CTA when there is no detail route", () => {
    render(
      <ContentCard
        item={makeCard({
          detail_path: null,
          content_type: "banner",
          cta: { label: "Ба лоиҳа", url: "https://buildhub.tj/x" },
        })}
        locale="tg"
        prefix=""
        t={t}
      />,
    );
    const link = screen.getByRole("link", { name: /Ба лоиҳа/ });
    expect(link).toHaveAttribute("href", "https://buildhub.tj/x");
    // Пайванди беруна ҳамеша бе `window.opener` ва бе интиқоли referrer.
    expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
  });

  it("gives the image a non-empty alt text", () => {
    render(<ContentCard item={makeCard({ image_alt: "" })} locale="tg" prefix="" t={t} />);
    expect(screen.getByRole("img")).toHaveAttribute("alt", makeCard().title);
  });

  it("renders no media block at all when there is no image", () => {
    render(<ContentCard item={makeCard({ image: null })} locale="tg" prefix="" t={t} />);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the category chip only when a category exists", () => {
    const { rerender } = render(
      <ContentCard item={makeCard()} locale="tg" prefix="" t={t} />,
    );
    expect(screen.queryByText("Шаҳр")).toBeNull();
    rerender(
      <ContentCard
        item={makeCard({ category: { slug: "shahr", label: "Шаҳр" } })}
        locale="tg"
        prefix=""
        t={t}
      />,
    );
    expect(screen.getByText("Шаҳр")).toBeInTheDocument();
  });

  it("shows the promotion badge and the urgency chip", () => {
    const soon = new Date(Date.now() + 2 * 86_400_000).toISOString();
    render(
      <ContentCard
        item={makeCard({
          content_type: "promotion",
          promo: { badge: "-20%", starts_at: null, ends_at: soon },
        })}
        locale="tg"
        prefix=""
        t={t}
      />,
    );
    expect(screen.getByText("-20%")).toBeInTheDocument();
    expect(screen.getByText("public.content.promo.endingSoon")).toBeInTheDocument();
  });

  it("renders a machine-readable date", () => {
    const { container } = render(
      <ContentCard item={makeCard()} locale="en" prefix="" t={t} />,
    );
    const time = container.querySelector("time");
    expect(time).toHaveAttribute("dateTime", "2026-05-01T09:00:00Z");
  });

  it("omits the date block when the item was never published", () => {
    const { container } = render(
      <ContentCard item={makeCard({ published_at: null })} locale="tg" prefix="" t={t} />,
    );
    expect(container.querySelector("time")).toBeNull();
  });

  it("gives the read-more link a distinguishable accessible name", () => {
    render(<ContentCard item={makeCard()} locale="tg" prefix="" t={t} />);
    // Ҳар «Пурра хондан» бояд бо номи мақола фарқ кунад — вагарна screen
    // reader дар рӯйхат даҳ пайванди якхела мешунавонд.
    expect(
      screen.getByRole("link", { name: /public\.content\.card\.readMore.*Бинои нав/ }),
    ).toBeInTheDocument();
  });
});
