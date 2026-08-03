// Саҳифаи тафсилот: майдонҳои қарордод, сиёсати нархи пинҳон, набудани
// маълумоти дохилӣ, истиноди нашикаста ва дастрасӣ.

import axe from "axe-core";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { formatMoney, translate } from "@buildhub/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PublicFeatures } from "../../../../lib/types";
import {
  getSelectionStore,
  publicStorageKey,
  resetPublicStorageForTests,
} from "../../../../lib/storage";
import { makeBootstrap, renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import { FAVORITES_LIMIT } from "../../favorites";
import { ApartmentDetail } from "../ApartmentDetail";
import { makeDetail, makeSimilar } from "./_fixtures";
import type { ApartmentDetail as ApartmentDetailData } from "../types";

const t = (key: string): string => translate("tg", key);

/**
 * Муқоисаи ПУРРАи номи дастрас (ҳам матн, ҳам номи квартира) бо фосилаҳои
 * муқарраршуда дар атрофи тире.
 *
 * ЧАРО муқаррар: ҳангоми `showLabel` матни ҷудокунандаи `FavoriteButton`
 * гиреҳи алоҳида мешавад ва ҳисоби номи дастрас фосилаи оғозашро мебурад
 * («…кардан— Хонаи 101»). Ин камбудии худи тугма аст ва дар ҳисобот қайд
 * шудааст; тест аз он вобаста намешавад, вале ҳеҷ қисми номро суст
 * намесанҷад.
 */
function accName(expected: string) {
  return (name: string): boolean =>
    name.replace(/\s+/g, " ").replace(/\s*—\s*/, " — ").trim() === expected;
}

/**
 * Саҳифа ҳоло `ApartmentActions`-и клиентиро дар бар мегирад — контексти
 * tenant ҳатмист. Пешфарзи фикстура ҳамаи feature-ҳоро хомӯш мекунад, пас
 * тестҳои мавҷуда ҳамон саҳифаро мебинанд, ки пештар.
 */
function renderDetail(
  overrides: Partial<ApartmentDetailData> = {},
  features: Partial<PublicFeatures> = {},
) {
  const bootstrap = makeBootstrap();
  bootstrap.features = { ...bootstrap.features, ...features };
  return renderWithTenant(
    <ApartmentDetail detail={makeDetail(overrides)} locale="tg" prefix="/c/demo" t={t} />,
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

describe("ApartmentDetail", () => {
  it("сарлавҳа, рақам ва ҳолатро нишон медиҳад", () => {
    renderDetail();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Хонаи 2-хонагӣ");
    expect(screen.getByText(/101/)).toBeInTheDocument();
    expect(
      screen.getByText(translate("tg", "public.apartments.status.available")),
    ).toBeInTheDocument();
  });

  it("ҳамаи масоҳатҳоро бо воҳиди ченак медиҳад", () => {
    renderDetail();
    expect(screen.getByText("64,5 м²")).toBeInTheDocument();
    expect(screen.getByText("38,2 м²")).toBeInTheDocument();
    expect(screen.getByText("10,4 м²")).toBeInTheDocument();
    expect(screen.getByText("4,0 м²")).toBeInTheDocument();
  });

  it("баландии шифтро БЕ воҳиди масоҳат медиҳад", () => {
    const { container } = renderDetail();
    expect(container.textContent).toContain("2,80");
    expect(container.textContent).not.toContain("2,8 м²");
  });

  it("нархро дар формати пул мебарорад", () => {
    const { container } = renderDetail();
    expect(container.querySelector(".apd-price")?.textContent).toBe(
      formatMoney("tg", "480000.00", "TJS"),
    );
  });

  it("нархи пинҳон: калиди i18n-и backend, БЕ ягон рақам", () => {
    const { container } = renderDetail({
      price: null,
      price_per_m2: null,
      currency: null,
      price_display: "public.apartments.price.hidden",
    });
    const price = container.querySelector('[data-hidden-price="true"]');
    expect(price?.textContent).toBe(translate("tg", "public.apartments.price.hidden"));
    expect(price?.textContent).not.toMatch(/\d/);
    expect(container.querySelector(".apd-price-m2")).toBeNull();
  });

  it("калиди бегонаи backend ба саҳифа намебарояд", () => {
    const { container } = renderDetail({
      price: null,
      price_display: "error.internal_error",
    });
    expect(container.textContent).not.toContain("error.internal_error");
  });

  it("ороиш ва самтро БО БАРЧАСП медиҳад, на бо рамзи хоми enum", () => {
    const { container } = renderDetail();
    // Барчаспи backend маҳз он чизест, ки меҳмон мебинад…
    expect(screen.getByText("Калид ба даст")).toBeInTheDocument();
    expect(screen.getByText("Ҷануб")).toBeInTheDocument();
    // …ва рамзи англисӣ ба саҳифа ҲЕҶ ГОҲ намебарояд.
    expect(container.textContent).not.toContain("turnkey");
    expect(container.textContent).not.toContain("south");
  });

  it("бе барчаспи backend ба луғати i18n мегузарад, на ба рамзи хом", () => {
    // `finishing_label: null` ҳолати воқеии backend аст (enum-и бе тарҷума);
    // дар он ҳолат манбаи матн луғати `public.apartments.finishing.*` мешавад.
    const { container } = renderDetail({
      finishing_label: null,
      orientation_label: null,
    });
    expect(
      screen.getByText(translate("tg", "public.apartments.finishing.turnkey")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(translate("tg", "public.apartments.orientation.south")),
    ).toBeInTheDocument();
    expect(container.textContent).not.toContain("turnkey");
    expect(container.textContent).not.toContain("south");
  });

  it("ID-и дохилӣ ва майдони хизматиро намебарорад", () => {
    const { container } = renderDetail();
    expect(container.textContent).not.toContain("00000000-0000-0000-0000-000000000001");
    expect(container.textContent).not.toContain("public_id");
    expect(container.textContent).not.toContain("updated_at");
  });

  it("волидайнро ҳамчун истиноди воқеӣ медиҳад", () => {
    const { container } = renderDetail();
    // Ҳамон номҳо дар breadcrumb низ ҳастанд, бинобар ин ҷустуҷӯ маҳз дар
    // бахши «лоиҳа ва бино» меравад.
    const parents = container.querySelector(".apd-parents")!;
    expect(within(parents as HTMLElement).getByRole("link", { name: "Навруз" })).toHaveAttribute(
      "href",
      "/c/demo/tg/projects/navruz",
    );
    expect(
      within(parents as HTMLElement).getByRole("link", { name: "Бинои А" }),
    ).toHaveAttribute("href", "/c/demo/tg/projects/navruz/buildings/tower-a");
  });

  it("волиди бе route истиноди шикаста намесозад", () => {
    renderDetail({
      project: { slug: "navruz", title: "Навруз", summary: "", detail_path: "" },
      breadcrumbs: [{ label: "Хонаи 2-хонагӣ", path: "/tg/apartments/apt-101" }],
    });
    const broken = screen
      .getAllByRole("link")
      .filter((link) => (link.getAttribute("href") ?? "").endsWith("/c/demo"));
    expect(broken).toEqual([]);
  });

  it("breadcrumb-и охирин истинод нест (саҳифаи ҷорӣ)", () => {
    renderDetail();
    const nav = screen.getByRole("navigation", {
      name: translate("tg", "public.apartments.detail.breadcrumb"),
    });
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe("Хонаи 2-хонагӣ");
  });

  it("ошёнаи пинҳонро тамоман render намекунад", () => {
    const { container } = renderDetail({ floor: null });
    expect(container.textContent).not.toContain("Ошёнаи 3");
  });

  it("хусусиятҳоро бо номи оммавӣ медиҳад", () => {
    renderDetail();
    expect(screen.getByText("Балкон")).toBeInTheDocument();
  });

  it("брошюраро танҳо ҳангоми мавҷудият нишон медиҳад", () => {
    renderDetail();
    expect(
      screen.queryByText(translate("tg", "public.apartments.detail.brochure.download")),
    ).not.toBeInTheDocument();

    renderDetail({
      brochure: {
        url: "https://cdn.example.test/b.pdf",
        title: "Брошюра",
        content_type: "application/pdf",
        size: 1024,
      },
    });
    const link = screen.getByRole("link", { name: /Брошюра/ });
    expect(link).toHaveAttribute("href", "https://cdn.example.test/b.pdf");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("CTA-и тамос, занг ва почта медиҳад", () => {
    renderDetail();
    expect(
      screen.getByRole("link", {
        name: translate("tg", "public.apartments.detail.cta.contact"),
      }),
    ).toHaveAttribute("href", "/c/demo/tg/contact");
    expect(
      screen.getByRole("link", { name: translate("tg", "public.apartments.detail.cta.call") }),
    ).toHaveAttribute("href", "tel:+992900000000");
  });

  it("тамоси набударо ҳамчун истиноди холӣ намемонад", () => {
    renderDetail({ cta: { phone: null, email: null, contact_path: "/tg/contact" } });
    expect(
      screen.queryByRole("link", {
        name: translate("tg", "public.apartments.detail.cta.call"),
      }),
    ).not.toBeInTheDocument();
  });

  it("рӯйхати холии монандҳоро бо матни локализатсияшуда мепӯшонад", () => {
    renderDetail();
    expect(
      screen.getByText(translate("tg", "public.apartments.detail.similar.empty")),
    ).toBeInTheDocument();
  });

  it("квартираҳои монандро бо истиноди воқеӣ медиҳад", () => {
    renderDetail({ similar: [makeSimilar()] });
    expect(screen.getByRole("link", { name: "Хонаи 102" })).toHaveAttribute(
      "href",
      "/c/demo/tg/apartments/apt-102",
    );
  });

  it("нархи пинҳони квартираи монанд низ рақам намедиҳад", () => {
    const { container } = renderDetail({
      similar: [
        makeSimilar({
          price: null,
          currency: null,
          price_display: "public.apartments.price.hidden",
        }),
      ],
    });
    expect(container.querySelector(".apd-similar-price")?.textContent).toBe(
      translate("tg", "public.apartments.price.hidden"),
    );
  });

  it("вайронии дастрасӣ надорад", async () => {
    const { container } = renderDetail({ similar: [makeSimilar()] });
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  // --- васли амалҳо (ҳамон компоненти корти каталог) ---

  it("бе feature-и мувофиқ ҳеҷ амали иловагӣ намедиҳад", () => {
    const { container } = renderDetail();
    expect(container.querySelector(".pub-apartment-actions")).toBeNull();
  });

  it("тугмаҳо slug-и КАНОНИИ ҷавобро мегиранд, на slug-и URL", () => {
    const { container } = renderDetail({}, { favorites: true, compare: true });
    expect(container.querySelector(".fav-button")).toHaveAttribute(
      "data-apartment-id",
      "apt-101",
    );
    expect(container.querySelector(".cmp-button")).toHaveAttribute(
      "data-apartment-id",
      "apt-101",
    );
  });

  // --- васли дархости банд (Phase 4.9 -> 4.6) ---

  it("бе feature-и `reservations` ҳеҷ формаи банд намедиҳад", () => {
    renderDetail();
    expect(screen.queryByTestId("apartment-reservation-open")).toBeNull();
  });

  it("бо feature-и `reservations` роҳи меҳмон -> lead-и CRM пурра аст", async () => {
    // Ин тест маҳз ҳамон камбудиро мебандад, ки feature-и `inquiry` ЯТИМ буд:
    // саҳифа танҳо истиноди `/contact` дошт ва
    // `POST /api/public/v1/reservation-requests/` аз сайти зинда ҳеҷ гоҳ даъват
    // намешуд.
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        reference: "RES-2026-000001",
        status: "received",
        message_key: "public.inquiry.success.message",
        next_steps: [],
      }),
    } as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);

    renderDetail({}, { reservations: true });
    fireEvent.click(screen.getByTestId("apartment-reservation-open"));

    fireEvent.change(
      screen.getByLabelText(new RegExp(translate("tg", "public.inquiry.field.name"))),
      { target: { value: "Аҳмад Раҳимов" } },
    );
    fireEvent.change(
      screen.getByLabelText(new RegExp(translate("tg", "public.inquiry.field.phone"))),
      { target: { value: "+992 44 600 61 61" } },
    );
    fireEvent.click(screen.getByLabelText(translate("tg", "public.inquiry.field.consent")));
    fireEvent.submit(screen.getByTestId("inquiry-form"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/reservation-requests/");
    // Slug-и КАНОНИИ ҷавоб меравад, на slug-и URL — ҳамон қоидаи `ApartmentActions`.
    const body = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body));
    expect(body.apartment).toBe("apt-101");

    vi.unstubAllGlobals();
  });

  it("дилхоҳро нигоҳ медорад ва ҳолати `aria-pressed`-ро иваз мекунад", () => {
    const { container } = renderDetail({}, { favorites: true });
    const button = container.querySelector(".fav-button") as HTMLElement;
    expect(button).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(button);

    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(
      getSelectionStore(publicStorageKey("acme", "favorites"), FAVORITES_LIMIT).getSnapshot(),
    ).toEqual(["apt-101"]);
  });

  it("номи дастраси тугмаҳо номи квартираро дар бар мегирад", () => {
    renderDetail({}, { favorites: true, compare: true });
    expect(
      screen.getByRole("button", {
        name: accName(`${translate("tg", "public.favorites.add")} — Хонаи 2-хонагӣ`),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: accName(`${translate("tg", "public.favorites.compare.add")} — Хонаи 2-хонагӣ`),
      }),
    ).toBeInTheDocument();
  });

  it("истиноди калкулятор нарх ва асъори саҳифаро мебарад", () => {
    renderDetail({}, { mortgage: true });
    expect(
      screen.getByRole("link", {
        name: accName(`${translate("tg", "public.navigation.mortgageCalc")} — Хонаи 2-хонагӣ`),
      }),
    ).toHaveAttribute(
      "href",
      "/c/demo/tg/mortgage?apartment=apt-101&currency=TJS&price=480000.00",
    );
  });

  it("нархи пинҳон ба URL-и калкулятор НАМЕАФТАД", () => {
    renderDetail(
      { price: null, price_per_m2: null, currency: null, price_display: null },
      { mortgage: true },
    );
    const href =
      screen
        .getByRole("link", {
          name: accName(`${translate("tg", "public.navigation.mortgageCalc")} — Хонаи 2-хонагӣ`),
        })
        .getAttribute("href") ?? "";
    expect(href).toBe("/c/demo/tg/mortgage?apartment=apt-101");
    expect(href).not.toContain("price");
  });

  it("бо ҳамаи амалҳо низ вайронии дастрасӣ надорад (axe)", async () => {
    const { container } = renderDetail(
      { similar: [makeSimilar()] },
      { favorites: true, compare: true, mortgage: true },
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});
