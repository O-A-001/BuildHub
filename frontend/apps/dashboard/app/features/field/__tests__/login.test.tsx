// Тестҳои экрани вуруди BUILDHUB FIELD — `/field/login`.
//
// =============================================================================
// *** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД — КАМБУДИИ ЧЕНШУДА ***
// =============================================================================
//
// Дар санҷиши ЗИНДА дар паҳнои 390px ҳадафҳои ламси ҳамаи 13 экран чен карда
// шуданд. Ягона ҳадафи камбуд маҳз ин ҷо буд: истиноди «Пароламро фаромӯш
// кардам» 358×20px — баландии 20px, дар ҳоле ки `FIELD_TOUCH_TARGET_MIN` = 48px
// (WCAG 2.2 §2.5.8, ҳамон ҳадди Material).
//
// Истиснои меъёр барои «истиноди дохили ҷумла» ба ин ҳолат ТААЛЛУҚ НАДОРАД: ин
// унсури мустақили сатҳи блок дар охири форма аст, на калимаи дохили матн.
//
// *** ЧАРО СИНФ САНҶИДА МЕШАВАД, НА ПИКСЕЛ ***
// `jsdom` ҳисоби layout НАДОРАД: `getBoundingClientRect()` он ҷо ҳамеша сифр
// медиҳад ва санҷиши «баландӣ >= 48» дурӯғи сабз мебуд. Пиксели ВОҚЕӢ дар
// браузери ҳақиқӣ чен мешавад; ин ҷо пайванди байни унсур ва ягона манбаи
// ҳақиқати ҳадди ламс (`.bhfl-touch` -> `FIELD_TOUCH_TARGET_MIN`) баста мешавад.

import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";
import { FIELD_TOUCH_TARGET_MIN, fieldRoutes } from "../shared/constants";
import { FIELD_SHARED_CSS } from "../shared/styles";
import FieldLoginPage from "../../../(field)/field/login/page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

function mount(): void {
  auth.state = makeAuthState({ permissions: [] });
  renderWithLocale(<FieldLoginPage />);
}

describe("вуруди майдонӣ · ҳадафи ламс", () => {
  it("истиноди барқарорсозии парол ҳадафи ламси пурра дорад", () => {
    mount();
    const link = screen.getByTestId("field-login-forgot-password");
    expect(link).toHaveClass("bhfl-touch");
  });

  it("`.bhfl-touch` маҳз аз `FIELD_TOUCH_TARGET_MIN` сохта мешавад", () => {
    // Бе ин даъво санҷиши боло беарзиш мебуд: синф метавонист вуҷуд дошта
    // бошад ва ҳеҷ баландӣ надиҳад.
    const css = FIELD_SHARED_CSS;
    expect(css).toContain(`.bhfl-touch`);
    expect(css).toContain(`min-height: ${FIELD_TOUCH_TARGET_MIN}px`);
  });

  it("истинод ба саҳифаи ВОҚЕИИ барқарорсозӣ мебарад", () => {
    mount();
    // Гузариши ОШКОРИ ҳуҷҷат (`<a>`, на `next/link`) — сабаб дар худи саҳифа
    // навишта шудааст: суроға берун аз доираи PWA аст.
    expect(screen.getByTestId("field-login-forgot-password")).toHaveAttribute(
      "href",
      "/reset-password"
    );
  });

  it("сарлавҳаи экран аз луғат меояд ва роҳи он каноникӣ аст", () => {
    mount();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      translate("tg", "field.login.title")
    );
    expect(fieldRoutes.login).toBe("/field/login");
  });
});
