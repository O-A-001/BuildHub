// Тестҳои қабати умумии саҳифаҳои ҳимояшуда.
//
// Ду камбудии ПАЙВАСТ, ки маҳз ин ҷо пинҳон буданд:
//
//   1. банди CRM бо ЯК коди `crm_contact.view` баста буд, дар ҳоле ки худи
//      бахши CRM ба соҳиби ҲАР иҷозати CRM кушода мешавад. Агенти фурӯше, ки
//      танҳо бо lead кор мекунад, нуқтаи вуруди CRM-ро умуман намедид;
//   2. интихоби забон танҳо ДУ тугма дошт, ҳарчанд пакети i18n СЕ забон дорад
//      ва тести parity ҳар серо талаб мекунад — тарҷумаҳои англисӣ барои
//      корбар дастнорас буданд.

import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { LOCALES, translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../components/__tests__/_harness/render";
import { makeAuthState } from "../../components/__tests__/_harness/stubs";
import { makeMe } from "../../features/crm/activities/__tests__/_support";
import ProtectedLayout from "../layout";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(permissions: readonly string[]): void {
  auth.state = { ...makeAuthState({ permissions }), me: makeMe() };
}

afterEach(() => {
  auth.state = null;
});

describe("менюи умумӣ ва бахши CRM", () => {
  it("бо ҳар як иҷозати CRM банди CRM намоён аст", () => {
    // `crm_lead.view` — ҳамон ҳолати агенти фурӯши бе дастрасӣ ба тамосҳо.
    setup(["crm_lead.view"]);
    renderWithLocale(<ProtectedLayout>{null}</ProtectedLayout>);

    expect(screen.getByRole("link", { name: t("crm.navigation.crm") })).toHaveAttribute(
      "href",
      "/crm/dashboard"
    );
  });

  it("бе ягон иҷозати CRM банди CRM нест", () => {
    setup(["project.view"]);
    renderWithLocale(<ProtectedLayout>{null}</ProtectedLayout>);

    expect(screen.queryByRole("link", { name: t("crm.navigation.crm") })).toBeNull();
    // Бахши дигар бо иҷозати худ намоён мемонад — гейт умумӣ нашудааст.
    expect(screen.getByRole("link", { name: t("nav.projects") })).toBeInTheDocument();
  });
});

describe("интихоби забон", () => {
  it("барои ҲАР забони пакет тугма месозад", () => {
    setup([]);
    renderWithLocale(<ProtectedLayout>{null}</ProtectedLayout>);

    const group = screen.getByRole("group", { name: t("nav.language") });
    const buttons = within(group).getAllByRole("button");
    expect(buttons).toHaveLength(LOCALES.length);
    for (const code of LOCALES) {
      expect(within(group).getByRole("button", { name: t(`locale.${code}`) })).toBeInTheDocument();
    }
  });

  it("забони ҷориро бо `aria-pressed` эълон мекунад", () => {
    setup([]);
    renderWithLocale(<ProtectedLayout>{null}</ProtectedLayout>, { locale: "ru" });

    // Номи гурӯҳ низ тарҷума мешавад — бо забони ҶОРӢ ҷустуҷӯ мекунем.
    const group = screen.getByRole("group", { name: translate("ru", "nav.language") });
    expect(within(group).getByRole("button", { name: "RU" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(within(group).getByRole("button", { name: "EN" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  });
});
