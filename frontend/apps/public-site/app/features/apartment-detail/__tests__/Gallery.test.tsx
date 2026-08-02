// Галерея ва lightbox: дастрасӣ (фокус-трап, Esc, клавиатура), swipe,
// lazy loading ва набудани autoplay.

import axe from "axe-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { describe, expect, it } from "vitest";

import { Gallery } from "../Gallery";
import { makeGalleryImage } from "./_fixtures";

const t = (key: string): string => translate("tg", key);

const IMAGES = [
  makeGalleryImage({ url: "https://cdn.example.test/1.jpg", alt: "Якум", kind: "cover" }),
  makeGalleryImage({ url: "https://cdn.example.test/2.jpg", alt: "Дуюм", caption: "Ошхона" }),
  makeGalleryImage({ url: "https://cdn.example.test/3.jpg", alt: "Сеюм" }),
];

function renderGallery(images = IMAGES) {
  return render(<Gallery images={images} title="Хонаи 101" locale="tg" />);
}

async function openLightbox() {
  const user = userEvent.setup();
  const buttons = screen.getAllByRole("button");
  await user.click(buttons[0]!);
  return user;
}

describe("Gallery", () => {
  it("ҳамаи суратҳоро бо alt-и воқеӣ нишон медиҳад", () => {
    renderGallery();
    expect(screen.getByAltText("Якум")).toBeInTheDocument();
    expect(screen.getByAltText("Дуюм")).toBeInTheDocument();
    expect(screen.getByAltText("Сеюм")).toBeInTheDocument();
  });

  it("танҳо сурати аввалро eager мебарорад, боқимонда lazy", () => {
    const { container } = renderGallery();
    const images = Array.from(container.querySelectorAll(".apd-gallery-button img"));
    expect(images[0]).toHaveAttribute("loading", "eager");
    expect(images[1]).toHaveAttribute("loading", "lazy");
    expect(images[2]).toHaveAttribute("loading", "lazy");
  });

  it("матни alt-и холиро бо сарлавҳаи квартира иваз мекунад", () => {
    renderGallery([makeGalleryImage({ alt: "" })]);
    expect(screen.getByAltText("Хонаи 101")).toBeInTheDocument();
  });

  it("ҳолати холӣ матни локализатсияшуда дорад, на spinner", () => {
    renderGallery([]);
    expect(
      screen.getByText(translate("tg", "public.apartments.detail.gallery.empty")),
    ).toBeInTheDocument();
  });

  it("lightbox бо dialog-и дуруст кушода мешавад", async () => {
    renderGallery();
    await openLightbox();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("aria-labelledby");
  });

  it("Escape lightbox-ро мебандад", async () => {
    renderGallery();
    const user = await openLightbox();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("фокусро ба тугмаи кушоянда бармегардонад", async () => {
    renderGallery();
    const opener = screen.getAllByRole("button")[0]!;
    const user = userEvent.setup();
    await user.click(opener);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(opener);
  });

  it("скролли body-ро ҳангоми кушода будан қулф мекунад", async () => {
    renderGallery();
    const user = await openLightbox();
    expect(document.body.style.overflow).toBe("hidden");
    await user.keyboard("{Escape}");
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("тирчаҳо сурати навбатӣ ва пешинаро мекушоянд", async () => {
    renderGallery();
    const user = await openLightbox();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByAltText("Якум")).toBeInTheDocument();
    await user.keyboard("{ArrowRight}");
    expect(within(screen.getByRole("dialog")).getByAltText("Дуюм")).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}");
    expect(within(screen.getByRole("dialog")).getByAltText("Якум")).toBeInTheDocument();
  });

  it("аз сурати охирин ба аввалин мегузарад (даврӣ)", async () => {
    renderGallery();
    const user = await openLightbox();
    await user.keyboard("{ArrowLeft}");
    expect(within(screen.getByRole("dialog")).getByAltText("Сеюм")).toBeInTheDocument();
  });

  it("фокус аз dialog берун намеравад (Tab давр мезанад)", async () => {
    renderGallery();
    const user = await openLightbox();
    const dialog = screen.getByRole("dialog");
    const focusable = within(dialog).getAllByRole("button");
    focusable[focusable.length - 1]!.focus();
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(focusable[0]);
  });

  it("Shift+Tab низ дар дохили dialog мемонад", async () => {
    renderGallery();
    const user = await openLightbox();
    const dialog = screen.getByRole("dialog");
    const focusable = within(dialog).getAllByRole("button");
    focusable[0]!.focus();
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("swipe-и уфуқӣ сурати навбатиро мекушояд", async () => {
    renderGallery();
    await openLightbox();
    const dialog = screen.getByRole("dialog");
    fireEvent.pointerDown(dialog, { clientX: 300, clientY: 100 });
    fireEvent.pointerUp(dialog, { clientX: 100, clientY: 108 });
    expect(within(screen.getByRole("dialog")).getByAltText("Дуюм")).toBeInTheDocument();
  });

  it("ҳаракати амудӣ swipe ҳисоб намешавад (скролл намешиканад)", async () => {
    renderGallery();
    await openLightbox();
    const dialog = screen.getByRole("dialog");
    fireEvent.pointerDown(dialog, { clientX: 200, clientY: 100 });
    fireEvent.pointerUp(dialog, { clientX: 190, clientY: 400 });
    expect(within(screen.getByRole("dialog")).getByAltText("Якум")).toBeInTheDocument();
  });

  it("backdrop аз хонандаи экран пинҳон аст", async () => {
    const { container } = renderGallery();
    await openLightbox();
    expect(container.querySelector(".apd-lightbox-backdrop")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("ҳеҷ таймери autoplay намесозад", async () => {
    renderGallery();
    await openLightbox();
    const before = within(screen.getByRole("dialog")).getByAltText("Якум");
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(before).toBeInTheDocument();
  });

  it("вайронии дастрасӣ надорад", async () => {
    const { container } = renderGallery();
    await openLightbox();
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});
