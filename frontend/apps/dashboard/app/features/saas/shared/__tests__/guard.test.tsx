// Тестҳои гейти платформаи SaaS.
//
// Талаботи асосӣ: ҳангоми набудани иҷозат корбар МАҲЗ он рамзеро мебинад, ки
// намерасад. Модул ҳафт иҷозати ҷудо дорад ва «Дастрасӣ манъ»-и бе ном
// маъмури ширкатро водор мекард, ки ҳамаашро аз дастгирӣ пурсад.

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { SAAS_PERMISSIONS } from "../constants";
import { SaasGuard } from "../guard";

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

describe("SaasGuard", () => {
  it("бо иҷозат мазмунро мекушояд", () => {
    setup([SAAS_PERMISSIONS.view]);

    renderWithLocale(
      <SaasGuard>
        <p>мазмуни обуна</p>
      </SaasGuard>
    );

    expect(screen.getByText("мазмуни обуна")).toBeInTheDocument();
  });

  it("бе иҷозат ҳолати forbidden бо РАМЗИ иҷозат медиҳад", () => {
    setup([]);

    renderWithLocale(
      <SaasGuard>
        <p>мазмуни обуна</p>
      </SaasGuard>
    );

    expect(screen.queryByText("мазмуни обуна")).toBeNull();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(t("saas.common.forbidden"))).toBeInTheDocument();
    expect(screen.getByText(SAAS_PERMISSIONS.view)).toBeInTheDocument();
    expect(screen.getByText(t("saas.errors.permission_denied"))).toBeInTheDocument();
  });

  it("рамзи ДОДАШУДАро нишон медиҳад, на дари умумии модул", () => {
    setup([SAAS_PERMISSIONS.view]);

    renderWithLocale(
      <SaasGuard code={SAAS_PERMISSIONS.billingManage}>
        <p>мазмуни пардохт</p>
      </SaasGuard>
    );

    expect(screen.queryByText("мазмуни пардохт")).toBeNull();
    expect(screen.getByText(SAAS_PERMISSIONS.billingManage)).toBeInTheDocument();
    expect(screen.queryByText(SAAS_PERMISSIONS.view)).toBeNull();
  });

  it("варақаи муштаракро ЯК маротиба ба `head` ворид мекунад", () => {
    setup([SAAS_PERMISSIONS.view]);

    renderWithLocale(
      <>
        <SaasGuard>
          <p>як</p>
        </SaasGuard>
        <SaasGuard>
          <p>ду</p>
        </SaasGuard>
      </>
    );

    expect(document.querySelectorAll("#saas-shared-styles")).toHaveLength(1);
  });
});
