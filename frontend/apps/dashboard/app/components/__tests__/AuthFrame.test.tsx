// Чорчӯбаи экранҳои то-вуруд (`components/AuthFrame.tsx`).
//
// *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
// `AuthFrame` варақаи худро бо `<style>`-и inline медиҳад, то саҳифаи SSR-шуда
// бе «чашмак» кушода шавад. React матни `<style>`-ро escape мекунад
// (`>` -> `&gt;`, `"` -> `&quot;`) ва браузер дар дохили `<style>` онро ДИГАР
// намехонад — як комбинатори фарзанд ё як `content: ""` тамоми тақсимотро
// бесадо мешикаст. Ин ҷо он қоида қулф мешавад. Боқимонда — қарордоди
// разметка, ки ҳашт саҳифа ба он такя мекунанд: ЯК `<h1>`, слотҳои забон ва
// поён, ва интиқоли бетағйири `role`/`data-testid`/`className` дар `AuthNotice`.

import React from "react";
import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { translate } from "@buildhub/i18n";

import { renderWithLocale } from "./_harness/render";
import { AUTH_FRAME_CSS, AuthFrame, AuthNotice } from "../AuthFrame";

describe("AuthFrame", () => {
  it("CSS-и inline ҳеҷ аломатеро надорад, ки React дар `<style>` escape мекунад", () => {
    // `< > & " '` — ҳамон панҷ аломати `escapeTextForBrowser`.
    expect(AUTH_FRAME_CSS).not.toMatch(/[<>&"']/);
    expect(AUTH_FRAME_CSS.length).toBeGreaterThan(0);
  });

  it("ЯК `<h1>`, логотип, слоти забон ва истинодҳои поён", () => {
    renderWithLocale(
      <AuthFrame
        title="Унвон"
        subtitle="Зерунвон"
        eyebrow="Қадам 1"
        locale={<div data-testid="locale-slot" />}
        footer={<a href="/x">истинод</a>}
      >
        <p>мазмун</p>
      </AuthFrame>
    );

    const headings = screen.getAllByRole("heading");
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Унвон");
    expect(headings[0]?.tagName).toBe("H1");
    expect(screen.getByText("Зерунвон")).toBeInTheDocument();
    expect(screen.getByText("Қадам 1")).toBeInTheDocument();
    expect(screen.getByText(translate("tg", "app.title"))).toBeInTheDocument();
    expect(screen.getByTestId("locale-slot")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "истинод" })).toHaveAttribute("href", "/x");
    expect(screen.getByRole("main")).toContainElement(screen.getByText("мазмун"));
  });

  it("AuthNotice `role`/`data-testid`/`className`-ро ба реша мегузаронад", () => {
    renderWithLocale(
      <AuthNotice tone="success" role="status" className="error" data-testid="notice">
        паём
      </AuthNotice>
    );
    const notice = screen.getByTestId("notice");
    expect(notice).toHaveAttribute("role", "status");
    expect(notice).toHaveAttribute("data-tone", "success");
    expect(notice.className).toContain("bh-auth-notice");
    expect(notice.className).toContain("error");
    expect(notice).toHaveTextContent("паём");
  });
});
