// Мақола: render-и HTML-и боварибахш, гузариш ба матн ва ҳолати пешнамоиш.

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";

import { ContentArticle } from "../ContentArticle";
import { FaqAccordion } from "../FaqAccordion";
import { CNT } from "../messages";
import { makeCard, makeDetail } from "./_fixtures";

const t = (key: string) => key;

describe("ContentArticle", () => {
  it("renders sanitised rich text as real markup", () => {
    const { container } = render(
      <ContentArticle item={makeDetail()} locale="tg" backHref="/tg/news" t={t} />,
    );
    expect(container.querySelector(".cnt-article-body strong")).toBeInTheDocument();
    expect(container.querySelectorAll(".cnt-article-body li")).toHaveLength(2);
  });

  it("falls back to plain text when the body is not trustworthy", () => {
    // Ҳимояи ОХИРИН: агар мазмуни номуайян ба саҳифа расад, он ҳамчун МАТН
    // render мешавад — ҳеҷ гоҳ ҳамчун коди иҷрошаванда.
    const { container } = render(
      <ContentArticle
        item={makeDetail({ body_html: "<script>alert(1)</script>Матни хатарнок" })}
        locale="tg"
        backHref={null}
        t={t}
      />,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/Матни хатарнок/)).toBeInTheDocument();
  });

  it("does not execute event-handler attributes smuggled into the body", () => {
    const { container } = render(
      <ContentArticle
        item={makeDetail({ body_html: '<p onclick="alert(1)">Матн</p>' })}
        locale="tg"
        backHref={null}
        t={t}
      />,
    );
    expect(container.querySelector("[onclick]")).toBeNull();
  });

  it("renders exactly one h1 for the article title", () => {
    render(<ContentArticle item={makeDetail()} locale="tg" backHref={null} t={t} />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("shows the preview banner only in preview mode", () => {
    const { rerender } = render(
      <ContentArticle item={makeDetail()} locale="tg" backHref={null} t={t} />,
    );
    expect(screen.queryByText("public.content.preview.badge")).toBeNull();
    rerender(
      <ContentArticle item={makeDetail()} locale="tg" backHref={null} t={t} preview />,
    );
    expect(screen.getByText("public.content.preview.badge")).toBeInTheDocument();
  });

  it("renders the back link only when the section has a list", () => {
    const { rerender } = render(
      <ContentArticle item={makeDetail()} locale="tg" backHref={null} t={t} />,
    );
    expect(screen.queryByRole("link", { name: "public.content.article.backToList" })).toBeNull();
    rerender(<ContentArticle item={makeDetail()} locale="tg" backHref="/tg/news" t={t} />);
    expect(
      screen.getByRole("link", { name: "public.content.article.backToList" }),
    ).toHaveAttribute("href", "/tg/news");
  });

  it("marks the CTA link as untrusted outbound", () => {
    render(
      <ContentArticle
        item={makeDetail({ cta: { label: "Ба лоиҳа", url: "https://buildhub.tj/x" } })}
        locale="tg"
        backHref={null}
        t={t}
      />,
    );
    expect(screen.getByRole("link", { name: "Ба лоиҳа" })).toHaveAttribute(
      "rel",
      "noopener noreferrer nofollow",
    );
  });
});

describe("FaqAccordion", () => {
  const items = [
    { ...makeCard({ public_id: "f1", title: "Чӣ тавр банд кунам?" }), body_html: "<p>Ҷавоб як</p>" },
    { ...makeCard({ public_id: "f2", title: "Ипотека ҳаст?" }), body_html: "<p>Ҷавоб ду</p>" },
  ];

  it("renders every question as a native disclosure", () => {
    const { container } = render(<FaqAccordion items={items} locale="tg" />);
    expect(container.querySelectorAll("details")).toHaveLength(2);
    expect(container.querySelectorAll("summary")).toHaveLength(2);
  });

  it("keeps every answer in the DOM so Ctrl+F and crawlers find it", () => {
    render(<FaqAccordion items={items} locale="tg" />);
    expect(screen.getByText("Ҷавоб як")).toBeInTheDocument();
    expect(screen.getByText("Ҷавоб ду")).toBeInTheDocument();
  });

  it("labels the region for assistive technology", () => {
    render(<FaqAccordion items={items} locale="tg" />);
    expect(
      screen.getByRole("region", { name: translate("tg", CNT.faqRegion) }),
    ).toBeInTheDocument();
  });

  it("falls back to the summary when the answer is missing", () => {
    render(<FaqAccordion items={[makeCard({ public_id: "f3", title: "Савол" })]} locale="tg" />);
    expect(screen.getByText(makeCard().summary)).toBeInTheDocument();
  });

  it("renders an untrusted answer as text", () => {
    const { container } = render(
      <FaqAccordion
        items={[{ ...makeCard({ public_id: "f4" }), body_html: "<script>alert(1)</script>Ҷавоб" }]}
        locale="tg"
      />,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/Ҷавоб/)).toBeInTheDocument();
  });
});
