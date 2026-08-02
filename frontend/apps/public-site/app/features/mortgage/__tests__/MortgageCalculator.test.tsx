// Калкулятор ҳамчун компонент: render-и сервериро такрор мекунад, ҳисоби
// зиндаро месанҷад, хатоҳоро танҳо баъди `blur`/`submit` нишон медиҳад ва
// дастрасӣ (axe) -ро мебандад.

import axe from "axe-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MORTGAGE_DEFAULTS } from "../defaults";
import { MortgageCalculator } from "../MortgageCalculator";
import { MortgageDisclaimer } from "../MortgageDisclaimer";
import { MORTGAGE_MESSAGES, MTG } from "../messages";
import type { MortgageInput } from "../types";

const tg = (key: string): string => MORTGAGE_MESSAGES.tg[key] as string;

function renderCalculator(overrides: Partial<MortgageInput> = {}) {
  const initial: MortgageInput = { ...MORTGAGE_DEFAULTS, price: "300000", ...overrides };
  return render(
    <MortgageCalculator
      initialInput={initial}
      resetInput={MORTGAGE_DEFAULTS}
      locale="tg"
    />,
  );
}

/** Майдони ададии форма аз рӯи label. */
function field(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement;
}

describe("MortgageCalculator", () => {
  it("натиҷаро ФАВРАН нишон медиҳад (ҳамон чизе, ки SSR медиҳад)", () => {
    const { container } = renderCalculator();
    const result = container.querySelector(".mtg-result");
    expect(result?.textContent).toContain(tg(MTG.resultMonthlyPayment));
    // 300 000 − 30 % = 210 000 бо гурӯҳбандии ҳазорҳо
    expect(result?.textContent?.replace(/ /g, " ")).toContain("210 000,00 TJS");
  });

  it("ҳангоми тағйири вуруд ҳисобро зинда нав мекунад", () => {
    const { container } = renderCalculator();
    fireEvent.change(field(tg(MTG.price)), { target: { value: "600000" } });
    const result = container.querySelector(".mtg-result");
    expect(result?.textContent?.replace(/ /g, " ")).toContain("420 000,00 TJS");
  });

  it("реҷаи пешпардохт ба маблағ иваз мешавад", () => {
    const { container } = renderCalculator();
    fireEvent.change(screen.getByLabelText(tg(MTG.downPaymentMode)), {
      target: { value: "amount" },
    });
    fireEvent.change(field(tg(MTG.downPayment)), { target: { value: "100000" } });
    expect(container.querySelector(".mtg-result")?.textContent?.replace(/ /g, " ")).toContain(
      "200 000,00 TJS",
    );
  });

  it("хаторо то `blur` НИШОН НАМЕДИҲАД", () => {
    renderCalculator();
    fireEvent.change(field(tg(MTG.price)), { target: { value: "abc" } });
    expect(screen.queryByText(tg("public.mortgage.error.priceInvalid"))).toBeNull();
  });

  it("пас аз `blur` хатои майдонро нишон медиҳад", () => {
    renderCalculator();
    const price = field(tg(MTG.price));
    fireEvent.change(price, { target: { value: "abc" } });
    fireEvent.blur(price);
    expect(screen.getAllByText(tg("public.mortgage.error.priceInvalid")).length).toBeGreaterThan(0);
    expect(price.getAttribute("aria-invalid")).toBe("true");
  });

  it("тугмаи «ҳисоб кардан» ҳамаи хатоҳоро якбора ошкор мекунад", () => {
    renderCalculator();
    fireEvent.change(field(tg(MTG.price)), { target: { value: "abc" } });
    fireEvent.change(field(tg(MTG.term)), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: tg(MTG.submit) }));

    const summary = screen.getByRole("alert");
    expect(within(summary).getByText(tg("public.mortgage.error.priceInvalid"))).toBeInTheDocument();
    expect(within(summary).getByText(tg("public.mortgage.error.termZero"))).toBeInTheDocument();
  });

  it("«аз нав оғоз кардан» ҳолати тозаро бармегардонад", () => {
    renderCalculator();
    const price = field(tg(MTG.price));
    fireEvent.change(price, { target: { value: "abc" } });
    fireEvent.blur(price);
    fireEvent.click(screen.getByRole("button", { name: tg(MTG.reset) }));

    expect(field(tg(MTG.price)).value).toBe(MORTGAGE_DEFAULTS.price);
    expect(screen.queryByRole("alert")).toBeNull();
    // Бе нарх — матни оғоз, на хато.
    expect(screen.getByText(tg(MTG.resultEmpty))).toBeInTheDocument();
  });

  it("пешпардохти 100 % ҷадвалро мебандад ва сабабро мефаҳмонад", () => {
    const { container } = renderCalculator({ downPayment: "100" });
    expect(container.querySelector('[data-note="no-loan"]')).not.toBeNull();
    expect(container.querySelectorAll(".mtg-table tbody tr")).toHaveLength(0);
    expect(screen.getByText(tg(MTG.scheduleEmpty))).toBeInTheDocument();
  });

  it("қарзи бефоизро алоҳида нишон медиҳад", () => {
    const { container } = renderCalculator({ annualRate: "0" });
    expect(container.querySelector('[data-note="zero-rate"]')).not.toBeNull();
  });

  it("ҷадвал пешфарз 12 моҳ дорад ва пурра кушода мешавад", () => {
    const { container } = renderCalculator();
    expect(container.querySelectorAll(".mtg-table tbody tr")).toHaveLength(12);

    const toggle = screen.getByRole("button", { name: tg(MTG.scheduleShowMore) });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    // 15 сол × 12 = 180 моҳ (мӯҳлати пешфарз)
    expect(container.querySelectorAll(".mtg-table tbody tr")).toHaveLength(180);
    fireEvent.click(screen.getByRole("button", { name: tg(MTG.scheduleShowLess) }));
    expect(container.querySelectorAll(".mtg-table tbody tr")).toHaveLength(12);
  });

  it("ҳеҷ калиди хоми i18n ба саҳифа намебарояд", () => {
    const { container } = renderCalculator();
    expect(container.textContent).not.toContain("public.mortgage.");
  });

  it("огоҳии ҳатмӣ матни се забонро дорад ва ҳамеша render мешавад", () => {
    for (const locale of ["tg", "ru", "en"] as const) {
      const { container, unmount } = render(
        <MortgageDisclaimer t={(key) => MORTGAGE_MESSAGES[locale][key] as string} />,
      );
      const box = container.querySelector('[data-mortgage-disclaimer="true"]');
      expect(box?.textContent).toContain(MORTGAGE_MESSAGES[locale][MTG.disclaimerText]);
      unmount();
    }
  });

  it("ҳеҷ вайронкунии дастрасии axe надорад", async () => {
    const { container } = renderCalculator();
    const results = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});
