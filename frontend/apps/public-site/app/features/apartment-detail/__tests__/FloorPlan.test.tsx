// Нақшаи квартира: zoom-и дастрас, ҳудуди он ва ҳолати «нақша нест».

import axe from "axe-core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { describe, expect, it } from "vitest";

import { FloorPlan } from "../FloorPlan";

const t = (key: string): string => translate("tg", key);

const PLAN = {
  url: "https://cdn.example.test/plan.png",
  alt: "Нақшаи хона",
  available: true,
};

function renderPlan(plan = PLAN) {
  return render(<FloorPlan plan={plan} title="Хонаи 101" locale="tg" />);
}

const zoomIn = () =>
  screen.getByRole("button", {
    name: translate("tg", "public.apartments.detail.floorPlan.zoomIn"),
  });
const zoomOut = () =>
  screen.getByRole("button", {
    name: translate("tg", "public.apartments.detail.floorPlan.zoomOut"),
  });
const reset = () =>
  screen.getByRole("button", {
    name: translate("tg", "public.apartments.detail.floorPlan.reset"),
  });

describe("FloorPlan", () => {
  it("нақшаро бо alt-и воқеӣ нишон медиҳад", () => {
    renderPlan();
    expect(screen.getByAltText("Нақшаи хона")).toBeInTheDocument();
  });

  it("alt-и холиро бо сарлавҳаи квартира иваз мекунад", () => {
    renderPlan({ ...PLAN, alt: "" });
    expect(screen.getByAltText("Хонаи 101")).toBeInTheDocument();
  });

  it("нақшаи набударо бо матни локализатсияшуда эълон мекунад", () => {
    renderPlan({ url: null as unknown as string, alt: "", available: false });
    expect(
      screen.getByText(translate("tg", "public.apartments.detail.floorPlan.empty")),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("миқёсро бо тугма калон мекунад", async () => {
    const { container } = renderPlan();
    const user = userEvent.setup();
    await user.click(zoomIn());
    expect(container.querySelector(".apd-plan-viewport")).toHaveAttribute("data-zoom", "1.5");
  });

  it("миқёси ҷориро ба хонандаи экран эълон мекунад", async () => {
    renderPlan();
    const user = userEvent.setup();
    expect(screen.getByRole("status").textContent).toContain("1×");
    await user.click(zoomIn());
    expect(screen.getByRole("status").textContent).toContain("1.5×");
  });

  it("дар миқёси ҳадди ақал тугмаи хурдкунӣ ғайрифаъол аст", () => {
    renderPlan();
    expect(zoomOut()).toBeDisabled();
    expect(reset()).toBeDisabled();
  });

  it("аз ҳадди аксар берун намебарояд", async () => {
    const { container } = renderPlan();
    const user = userEvent.setup();
    for (let index = 0; index < 10; index += 1) {
      if (!zoomIn().hasAttribute("disabled")) await user.click(zoomIn());
    }
    expect(container.querySelector(".apd-plan-viewport")).toHaveAttribute("data-zoom", "3");
    expect(zoomIn()).toBeDisabled();
  });

  it("тугмаи барқарорсозӣ ба андозаи аслӣ бармегардонад", async () => {
    const { container } = renderPlan();
    const user = userEvent.setup();
    await user.click(zoomIn());
    await user.click(reset());
    expect(container.querySelector(".apd-plan-viewport")).toHaveAttribute("data-zoom", "1");
  });

  it("вайронии дастрасӣ надорад", async () => {
    const { container } = renderPlan();
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});
