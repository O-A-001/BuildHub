// Тестҳои гейти модули роҳбарӣ.
//
// Талаботи асосӣ: ҳангоми набудани иҷозат корбар МАҲЗ он рамзеро мебинад, ки
// намерасад. Модул ҳафт бахши иҷозати ҷудо дорад ва «Дастрасӣ манъ»-и бе ном
// роҳбарро водор мекард, ки ҳамаашро аз маъмур пурсад.

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { EXECUTIVE_PERMISSIONS } from "../constants";
import { ExecutiveGuard } from "../guard";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function setup(permissions: readonly string[]): void {
  auth.state = makeAuthState({ permissions });
}

describe("ExecutiveGuard", () => {
  it("бо иҷозат мазмунро мекушояд", () => {
    setup([EXECUTIVE_PERMISSIONS.view]);

    renderWithLocale(
      <ExecutiveGuard>
        <p>мазмуни бахш</p>
      </ExecutiveGuard>
    );

    expect(screen.getByText("мазмуни бахш")).toBeInTheDocument();
  });

  it("бе иҷозати модул ҳолати forbidden бо РАМЗИ иҷозат медиҳад", () => {
    setup([]);

    renderWithLocale(
      <ExecutiveGuard>
        <p>мазмуни бахш</p>
      </ExecutiveGuard>
    );

    expect(screen.queryByText("мазмуни бахш")).toBeNull();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(t("executive.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText(EXECUTIVE_PERMISSIONS.view)).toBeInTheDocument();
    expect(screen.getByText(t("executive.errors.permission_denied"))).toBeInTheDocument();
  });

  it("бо иҷозати модул, вале бе иҷозати БАХШ рамзи бахшро нишон медиҳад", () => {
    setup([EXECUTIVE_PERMISSIONS.view]);

    renderWithLocale(
      <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewFinancial}>
        <p>мазмуни молиявӣ</p>
      </ExecutiveGuard>
    );

    expect(screen.queryByText("мазмуни молиявӣ")).toBeNull();
    // Маҳз иҷозати НОРАСО нишон дода мешавад, на дари умумии модул.
    expect(screen.getByText(EXECUTIVE_PERMISSIONS.viewFinancial)).toBeInTheDocument();
    expect(screen.queryByText(EXECUTIVE_PERMISSIONS.view)).toBeNull();
  });

  it("бо ҳарду иҷозат бахшро мекушояд", () => {
    setup([EXECUTIVE_PERMISSIONS.view, EXECUTIVE_PERMISSIONS.viewFinancial]);

    renderWithLocale(
      <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewFinancial}>
        <p>мазмуни молиявӣ</p>
      </ExecutiveGuard>
    );

    expect(screen.getByText("мазмуни молиявӣ")).toBeInTheDocument();
  });

  it("варақаи муштаракро ЯК маротиба ба `head` ворид мекунад", () => {
    setup([EXECUTIVE_PERMISSIONS.view]);

    renderWithLocale(
      <>
        <ExecutiveGuard>
          <p>як</p>
        </ExecutiveGuard>
        <ExecutiveGuard>
          <p>ду</p>
        </ExecutiveGuard>
      </>
    );

    expect(document.querySelectorAll("#executive-shared-styles")).toHaveLength(1);
  });
});
