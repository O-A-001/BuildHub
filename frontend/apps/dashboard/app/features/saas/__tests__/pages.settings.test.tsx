// Тестҳои саҳифаи РЕШАГИИ танзимот ва саҳифаи АЪЗОЁН.
//
// Се доми воқеӣ:
//   1. `/settings` бе ягон иҷозати модул -> «дастрасӣ манъ», на саҳифаи холӣ;
//   2. корти «Ҳисобномаҳо» ба 404 намебарад (backend ҳанӯз онро надорад);
//   3. §15 — тугмаи «худро owner кун» ВУҶУД НАДОРАД ва хатои охирин owner
//      паёми ФАҲМО мегирад, на «хатои номаълум».

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import SettingsHomePage from "../../../(protected)/settings/page";
import MembersPage from "../../../(protected)/settings/company/members/page";
import {
  apiError,
  makeMember,
  makeRole,
  makeSaasAuth,
  paginated,
} from "./_pageSupport";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

beforeEach(() => {
  resetNavigation("/settings");
});

afterEach(() => {
  auth.state = null;
});

// =============================================================================
// Саҳифаи решагӣ
// =============================================================================

describe("saas · `/settings`", () => {
  it("бе ягон иҷозати модул дастрасӣ манъ мешавад", () => {
    auth.state = makeSaasAuth({ permissions: [] });
    renderWithLocale(<SettingsHomePage />);

    expect(screen.getByText(t("saas.common.forbidden"))).toBeInTheDocument();
    // Ва ягон корт кашида намешавад.
    expect(document.querySelectorAll("[data-nav]")).toHaveLength(0);
  });

  it("танҳо кортҳои иҷозатдодашударо нишон медиҳад", () => {
    auth.state = makeSaasAuth({ permissions: ["usage.view"] });
    renderWithLocale(<SettingsHomePage />);

    const hrefs = [...document.querySelectorAll("[data-nav]")].map((node) =>
      node.getAttribute("data-nav")
    );
    expect(hrefs).toContain("/settings/usage");
    // Бе `company.manage` корти аъзоён вуҷуд надорад — вагарна корбар ба
    // 403 мезад.
    expect(hrefs).not.toContain("/settings/company/members");
  });

  it("корти «Ҳисобномаҳо» истиноди ВОҚЕӢ дорад", () => {
    // То мавҷи биллинг ин корт ғайрифаъол буд (`data-pending="true"`): роҳи
    // `billing/` дар backend вуҷуд надошт ва клик ба 404-и Next мебурд.
    // Ҳоло endpoint ҳаст ва корт истиноди муқаррарӣ мешавад.
    auth.state = makeSaasAuth({ permissions: ["billing.view"] });
    renderWithLocale(<SettingsHomePage />);

    const card = document.querySelector('[data-nav="/settings/billing/invoices"]');
    expect(card).not.toBeNull();
    expect(card?.getAttribute("data-pending")).toBe("false");
    expect(card?.tagName.toLowerCase()).toBe("a");
  });

  it("саҳифаҳои сайтро барои `public_site.view` нигоҳ медорад", () => {
    // Банди меню бардошта шуд — ин ҷо ягона дари ин ду саҳифа аст.
    auth.state = makeSaasAuth({ permissions: ["public_site.view"] });
    renderWithLocale(<SettingsHomePage />);

    const hrefs = [...document.querySelectorAll("[data-nav]")].map((node) =>
      node.getAttribute("data-nav")
    );
    expect(hrefs).toContain("/settings/website");
    expect(hrefs).toContain("/settings/website/homepage");
  });
});

// =============================================================================
// Аъзоён
// =============================================================================

const MEMBER_PERMS = [
  "company.manage",
  "role.assign",
  "membership.suspend",
  "membership.update",
  "membership.revoke",
  "membership.invite",
];

const OWNER = makeMember();
const MANAGER = makeMember({
  id: "mem-2",
  user: { id: "user-2", email: "manager@example.com", full_name: "Менеҷер" },
  roles: ["manager"],
});

function membersStub(overrides: Record<string, unknown> = {}) {
  return {
    members: {
      list: async () => paginated([OWNER, MANAGER]),
      roles: async () =>
        paginated([makeRole(), makeRole({ id: "role-owner", code: "owner", name: "Соҳиб" })]),
      ...overrides,
    },
  };
}

describe("saas · аъзоён: ҳимояҳои §15", () => {
  it("тугмаи «худро owner кун» вуҷуд надорад", async () => {
    // Корбари ҷорӣ `user-2` аст ва owner НЕСТ.
    auth.state = makeSaasAuth({
      permissions: MEMBER_PERMS,
      userId: "user-2",
      saas: membersStub(),
    });
    const user = userEvent.setup();
    renderWithLocale(<MembersPage />);

    await user.click(await screen.findByTestId("member-roles-mem-2"));

    // Дар диалоги нақшҳои ХУДИ корбар варианти `owner` умуман кашида
    // намешавад — тугмае, ки ҳамеша 403 мегирад, аз набудани он бадтар аст.
    await screen.findByText(t("saas.members.roles.title"));
    expect(document.querySelector('[data-role-option="owner"]')).toBeNull();
    expect(document.querySelector('[data-role-option="manager"]')).not.toBeNull();
  });

  it("корбари owner нақши owner-ро ба ДИГАРОН дода метавонад", async () => {
    auth.state = makeSaasAuth({
      permissions: MEMBER_PERMS,
      userId: "user-1", // owner
      saas: membersStub(),
    });
    const user = userEvent.setup();
    renderWithLocale(<MembersPage />);

    await user.click(await screen.findByTestId("member-roles-mem-2"));

    await screen.findByText(t("saas.members.roles.title"));
    expect(document.querySelector('[data-role-option="owner"]')).not.toBeNull();
  });

  it("хатои «охирин owner» паёми ФАҲМО медиҳад, на коди хом", async () => {
    const revoke = vi.fn(async () => {
      throw apiError(422, "business_rule_violation", {
        details: { rule: "membership.last_owner_protected" },
      });
    });
    auth.state = makeSaasAuth({
      permissions: MEMBER_PERMS,
      userId: "user-2",
      saas: membersStub({ revoke }),
    });
    const user = userEvent.setup();
    renderWithLocale(<MembersPage />);

    await user.click(await screen.findByTestId("member-revoke-mem-1"));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: t("saas.common.action.confirm") }));

    await waitFor(() => expect(revoke).toHaveBeenCalledWith("mem-1"));
    expect(
      (await screen.findAllByText(t("saas.members.error.lastOwner"))).length
    ).toBeGreaterThan(0);
    // Рамзи мошинӣ ҳеҷ гоҳ ба корбар намерасад.
    expect(screen.queryByText("membership.last_owner_protected")).toBeNull();
    expect(screen.queryByText("business_rule_violation")).toBeNull();
  });

  it("бе иҷозат тугмаҳои амал ғайрифаъоланд", async () => {
    auth.state = makeSaasAuth({
      permissions: ["company.manage"],
      saas: membersStub(),
    });
    renderWithLocale(<MembersPage />);

    expect(await screen.findByTestId("member-revoke-mem-1")).toBeDisabled();
    expect(screen.getByTestId("member-roles-mem-1")).toBeDisabled();
    expect(screen.getByTestId("member-invite")).toBeDisabled();
  });

  it("хатои тасдиқнашудаи email паёми худро дорад", async () => {
    const invite = vi.fn(async () => {
      throw apiError(403, "email_verification_required");
    });
    auth.state = makeSaasAuth({
      permissions: MEMBER_PERMS,
      saas: membersStub({ invite }),
    });
    const user = userEvent.setup();
    renderWithLocale(<MembersPage />);

    await user.click(await screen.findByTestId("member-invite"));
    await user.type(await screen.findByLabelText(/Почтаи электронӣ/), "new@example.com");
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: t("saas.members.action.invite") })
    );

    await waitFor(() => expect(invite).toHaveBeenCalled());
    expect(
      await screen.findByText(t("saas.members.error.emailNotVerified"))
    ).toBeInTheDocument();
  });
});
