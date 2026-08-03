// Корти хона: ҳамаи майдонҳо, нархи пинҳон, ҳолати НЕ-танҳо-рангӣ,
// медиаи набуда ва CTA-и бе route-и шикаста.

import axe from "axe-core";
import { fireEvent, screen, within } from "@testing-library/react";
import { formatMoney, translate } from "@buildhub/i18n";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { PublicFeatures } from "../../../../lib/types";
import {
  getSelectionStore,
  publicStorageKey,
  resetPublicStorageForTests,
} from "../../../../lib/storage";
import { makeBootstrap, renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import { FAVORITES_LIMIT } from "../../favorites";
import { APT } from "../messages";
import { ApartmentCard } from "../ApartmentCard";
import { makeApartment } from "./_fixtures";

const t = (key: string): string => translate("tg", key);

/**
 * Муқоисаи ДУРУСТи номи дастрас.
 *
 * Матни пинҳони тугма метавонад фосилаи дугона диҳад (қисми холии
 * `showLabel`), бинобар ин фосилаҳо муқаррар мешаванд — вале муқоиса ҳамон
 * баробарии ПУРРА мемонад, на `contains`.
 */
function accName(expected: string) {
  return (name: string): boolean =>
    name.replace(/\s+/g, " ").replace(/\s*—\s*/, " — ").trim() === expected;
}

/**
 * Корт ҳоло `ApartmentActions`-и клиентиро дар бар мегирад, бинобар ин
 * контексти tenant ҳатмист (ҳамон тавре ки `PublicShell` дар маҳсулот
 * медиҳад). Пешфарзи фикстура — ҲАМАИ feature-ҳо хомӯш, яъне тестҳои кӯҳна
 * ҳамон кортро мебинанд, ки пештар.
 */
function renderCard(
  overrides = {},
  props: { detailEnabled?: boolean; features?: Partial<PublicFeatures> } = {},
) {
  const bootstrap = makeBootstrap();
  if (props.features) bootstrap.features = { ...bootstrap.features, ...props.features };
  return renderWithTenant(
    <ApartmentCard
      item={makeApartment(overrides)}
      locale="tg"
      prefix="/c/demo"
      t={t}
      detailEnabled={props.detailEnabled ?? false}
    />,
    { bootstrap, locale: "tg", prefix: "/c/demo" },
  );
}

beforeEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

afterEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

describe("ApartmentCard", () => {
  it("ҳамаи майдонҳои қарордодро нишон медиҳад", () => {
    const { container } = renderCard();
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Хонаи 2-хонагӣ");
    expect(screen.getByText(/101/)).toBeInTheDocument();
    expect(screen.getByText("Навруз")).toBeInTheDocument();
    expect(screen.getByText("Бинои А")).toBeInTheDocument();
    expect(screen.getByText("64,5 м²")).toBeInTheDocument();
    expect(screen.getByText("38,2 м²")).toBeInTheDocument();
    expect(screen.getByText("Ошёнаи 3")).toBeInTheDocument();
    expect(screen.getByText("Калид ба даст")).toBeInTheDocument();
    expect(screen.getByText("Ҷанубӣ")).toBeInTheDocument();
    expect(screen.getByText("Балкон")).toBeInTheDocument();
    expect(screen.getByText("2026-09-01")).toBeInTheDocument();
    // `getByText` фосилаи ҷудокунандаи ҳазорҳоро (U+00A0) ба фосилаи оддӣ
    // мубаддал мекунад, бинобар ин муқоиса бо `textContent`-и хом меравад.
    expect(container.querySelector(".apt-card-price")?.textContent).toBe(
      formatMoney("tg", "480000.00", "TJS"),
    );
  });

  it("ID-и дохилӣ ва эзоҳи фурӯшро ба саҳифа намебарорад", () => {
    const { container } = renderCard();
    expect(container.textContent).not.toContain("apt-0001");
    expect(container.textContent).not.toContain("unit_id");
  });

  it("нархи пинҳон: калиди i18n-и backend, БЕ рақам", () => {
    const { container } = renderCard({
      price: null,
      price_per_m2: null,
      price_display: "public.apartments.price.onRequest",
    });
    const price = container.querySelector('[data-hidden-price="true"]');
    expect(price).not.toBeNull();
    expect(price?.textContent).toBe(t("public.apartments.price.onRequest"));
    expect(container.textContent).not.toContain("480");
  });

  it("калиди бегонаи backend-ро рад мекунад ва ба матни пешфарз мегузарад", () => {
    const { container } = renderCard({
      price: null,
      price_display: "error.internal_error",
    });
    const price = container.querySelector('[data-hidden-price="true"]');
    expect(price?.textContent).toBe(t(APT.priceHidden));
    expect(price?.textContent).not.toBe(translate("tg", "error.internal_error"));
  });

  it("ҳолати `sold` бо матн ВА аломат нишон дода мешавад, на танҳо ранг", () => {
    const { container } = renderCard({ status: "sold" });
    const badge = container.querySelector(".apt-card-media .apt-status");
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute("data-status")).toBe("sold");
    expect(badge?.textContent).toContain(t("public.apartments.status.sold"));
    expect(badge?.querySelector('[aria-hidden="true"]')?.textContent).toBe("✕");
  });

  it("ҳолати `reserved` матни худро дорад", () => {
    const { container } = renderCard({ status: "reserved" });
    const badge = container.querySelector(".apt-card-media .apt-status");
    expect(badge?.textContent).toContain(t("public.apartments.status.reserved"));
    expect(badge?.getAttribute("data-status")).toBe("reserved");
  });

  it("нишони `featured` танҳо барои объекти тавсияшуда", () => {
    const { container: plain } = renderCard();
    expect(plain.querySelector(".apt-badge-featured")).toBeNull();
    const { container: featured } = renderCard({ is_featured: true });
    expect(featured.querySelector(".apt-badge-featured")?.textContent).toContain(
      t(APT.cardFeatured),
    );
  });

  it("медиаи набуда: ҷойгузини дорои номи дастрас, БЕ `<img>`-и шикаста", () => {
    const { container } = renderCard({ image: null });
    expect(container.querySelector("img")).toBeNull();
    const placeholder = screen.getByRole("img", {
      name: t(APT.cardNoImage),
    });
    expect(placeholder).toBeInTheDocument();
    expect(placeholder.textContent).toBe("Х");
  });

  it("тасвир ҳамеша `alt` дорад; alt-и холӣ ба сарлавҳа бармегардад", () => {
    renderCard({ image_alt: "   " });
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Хонаи 2-хонагӣ");
  });

  it("бе feature flag ҳеҷ истинод ба route-и тафсилот намедиҳад", () => {
    renderCard();
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/c/demo/tg/contact");
    expect(links[0]).toHaveAttribute("data-analytics-event", "apartment_contact_click");
  });

  it("бо feature flag CTA ба саҳифаи тафсилот меравад", () => {
    renderCard({}, { detailEnabled: true });
    const links = screen.getAllByRole("link");
    expect(links.every((link) => link.getAttribute("href") === "/c/demo/tg/apartments/navruz-a-101")).toBe(
      true,
    );
  });

  it("флаг фаъол, вале `detail_path` холӣ -> ба тамос бармегардад", () => {
    renderCard({ detail_path: null }, { detailEnabled: true });
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/c/demo/tg/contact");
  });

  it("тарҷумаи дароз пурра render мешавад ва матн бурида намешавад", () => {
    const longTitle = "Хонаи семоҳаи васеъ бо айвони панорамӣ ва манзараи кӯҳҳои Помир";
    const longFeature = "Системаи бехатарии сершумораи муосир бо назорати видеоӣ";
    renderCard({
      title: longTitle,
      features: [
        { code: "security", name: longFeature, value_type: "boolean", value: "" },
      ],
    });
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(longTitle);
    expect(screen.getByText(longFeature)).toBeInTheDocument();
  });

  it("майдонҳои холӣ тамоман render намешаванд", () => {
    // Шакли backend: ададҳо `0` мешаванд (на `null`), хусусиятҳо массиви холӣ.
    const { container } = renderCard({
      bedrooms: 0,
      bathrooms: 0,
      living_area: null,
      kitchen_area: null,
      available_from: null,
      features: [],
    });
    expect(container.querySelector(".apt-card-features")).toBeNull();
    expect(within(container).queryByText(t(APT.cardBedrooms))).toBeNull();
    expect(within(container).queryByText(t(APT.cardAvailableFrom))).toBeNull();
  });

  it("вайронии дастрасӣ надорад (axe)", async () => {
    const { container } = renderCard({ is_featured: true });
    const result = await axe.run(container);
    expect(result.violations).toEqual([]);
  });

  // --- васли амалҳо (дилхоҳ, муқоиса, калкулятор) ---

  it("бе feature-и мувофиқ ҳеҷ амали иловагӣ намедиҳад", () => {
    const { container } = renderCard();
    expect(container.querySelector(".pub-apartment-actions")).toBeNull();
    expect(container.querySelector(".fav-button")).toBeNull();
    expect(container.querySelector(".cmp-button")).toBeNull();
  });

  it("тугмаи дилхоҳ бо slug-и ВОҚЕИИ корт кор мекунад", () => {
    const { container } = renderCard({}, { features: { favorites: true } });
    const button = container.querySelector(".fav-button");
    expect(button).not.toBeNull();
    expect(button).toHaveAttribute("data-apartment-id", "navruz-a-101");
    expect(button).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(button as HTMLElement);

    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(
      getSelectionStore(publicStorageKey("acme", "favorites"), FAVORITES_LIMIT).getSnapshot(),
    ).toEqual(["navruz-a-101"]);
  });

  it("тугмаи муқоиса ҳамон slug-ро мегирад", () => {
    const { container } = renderCard({}, { features: { compare: true } });
    const button = container.querySelector(".cmp-button");
    expect(button).toHaveAttribute("data-apartment-id", "navruz-a-101");
  });

  it("ID-и дохилӣ ба нигоҳдорӣ ва ба DOM намеравад", () => {
    const { container } = renderCard(
      {},
      { features: { favorites: true, compare: true, mortgage: true } },
    );
    const actions = container.querySelector(".pub-apartment-actions");
    expect(actions?.innerHTML).not.toContain("apt-0001");
  });

  it("номи дастраси ҳар тугма номи квартираро дар бар мегирад", () => {
    renderCard({}, { features: { favorites: true, compare: true } });
    expect(
      screen.getByRole("button", {
        name: accName(`${t("public.favorites.add")} — Хонаи 2-хонагӣ`),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: accName(`${t("public.favorites.compare.add")} — Хонаи 2-хонагӣ`),
      }),
    ).toBeInTheDocument();
  });

  it("slug-и холии корт тугмаҳоро тамоман render намекунад", () => {
    // Backend `slug`-и ғайри-null медиҳад, вале ҷавоби вайрон метавонад
    // онро холӣ орад — дар ин ҳолат тугмаҳо бе идентификатор мемонанд.
    const { container } = renderCard(
      { slug: "" },
      { features: { favorites: true, compare: true } },
    );
    expect(container.querySelector(".fav-button")).toBeNull();
    expect(container.querySelector(".cmp-button")).toBeNull();
  });

  it("истиноди калкулятор нарх ва асъори кортро мебарад", () => {
    renderCard({}, { features: { mortgage: true } });
    const link = screen.getByRole("link", {
      name: accName(`${t("public.navigation.mortgageCalc")} — Хонаи 2-хонагӣ`),
    });
    expect(link).toHaveAttribute(
      "href",
      "/c/demo/tg/mortgage?apartment=navruz-a-101&currency=TJS&price=480000.00",
    );
  });

  it("нархи пинҳон ба URL-и калкулятор НАМЕАФТАД", () => {
    renderCard(
      { price: null, price_per_m2: null, price_display: "public.apartments.price.onRequest" },
      { features: { mortgage: true } },
    );
    const link = screen.getByRole("link", {
      name: accName(`${t("public.navigation.mortgageCalc")} — Хонаи 2-хонагӣ`),
    });
    const href = link.getAttribute("href") ?? "";
    expect(href).toBe("/c/demo/tg/mortgage?apartment=navruz-a-101");
    expect(href).not.toContain("price");
    expect(href).not.toContain("currency");
  });

  it("бо ҳамаи амалҳо низ вайронии дастрасӣ надорад (axe)", async () => {
    const { container } = renderCard(
      {},
      { features: { favorites: true, compare: true, mortgage: true } },
    );
    const result = await axe.run(container);
    expect(result.violations).toEqual([]);
  });
});
