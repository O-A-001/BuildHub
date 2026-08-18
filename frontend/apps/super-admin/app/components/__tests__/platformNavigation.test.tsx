// Реестри навигатсия: ҳар банд иҷозати ХУДРО дорад ва такрор нест.
//
// Тест ду қабатро мебандад: худи МАЪЛУМОТ (`PLATFORM_NAV_ITEMS`) ва RENDER-и
// воқеӣ бо нақшҳои гуногун. Танҳо якум кофӣ набуд — рӯйхати дуруст метавонад
// дар layout нодуруст филтр шавад; танҳо дуюм низ не — такрори роҳ дар
// DOM ҳамчун ду истиноди якхела намоён намешавад.

import React from "react";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import type { PlatformPermissionCode } from "@buildhub/types";
import PlatformLayout from "../../(platform)/layout";
import {
  PLATFORM_NAV_ITEMS,
  visiblePlatformNavItems,
} from "../../(platform)/navigation";
import { resetNavigation } from "./_harness/nextNavigation";
import { installFetch, platformSession } from "./_harness/platformFetch";
import { fakeDashboard, renderPlatform } from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

/** Бандҳои биллинг — ҳар чор `platform.billing_manage` мехоҳанд. */
const BILLING_KEYS = [
  "platform.nav.subscriptions",
  "platform.nav.invoices",
  "platform.nav.payments",
];

function mount(role: "super_admin" | "support" | "billing"): void {
  installFetch(platformSession({ dashboard: { status: 200, body: fakeDashboard() }, role }));
  renderPlatform(
    <PlatformLayout>
      <p>content</p>
    </PlatformLayout>
  );
}

describe("platform navigation registry", () => {
  beforeEach(() => {
    resetNavigation("/dashboard");
  });

  it("declares every section exactly once", () => {
    const hrefs = PLATFORM_NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);

    const labels = PLATFORM_NAV_ITEMS.map((item) => item.labelKey);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("gives every section at least one permission code", () => {
    // Банди бе иҷозат ба ҳама намоён мешуд — ҳатто ба нақше, ки сервер
    // барои он ҳатман 403 медиҳад.
    for (const item of PLATFORM_NAV_ITEMS) {
      expect(item.permissions.length).toBeGreaterThan(0);
    }
  });

  it("treats the plan catalogue as «any of two codes» — the backend does the same", () => {
    // `_PlanBaseView.READ_CODES = (PLAN_MANAGE, COMPANY_VIEW)`: оператори
    // дастгирӣ каталогро МЕБИНАД, вале иваз карда наметавонад. Як коди
    // ягона дар меню банди «Планҳо»-ро аз нақши `support` пинҳон мекард.
    const plans = PLATFORM_NAV_ITEMS.find((item) => item.href === "/plans");
    expect(plans?.permissions).toEqual(["platform.plan_manage", "platform.company_view"]);

    const onlyCompanyView = (code: PlatformPermissionCode): boolean =>
      code === "platform.company_view";
    expect(visiblePlatformNavItems(onlyCompanyView).map((item) => item.href)).toContain("/plans");
  });

  it("gives «Операции» its OWN permission code, shared by all three roles", async () => {
    // *** ГЕЙТИ Phase 17.6 ***
    // `platform.operations_view` аз `usage_view` ҶУДОСТ: якум дар бораи ХУДИ
    // система мепурсад, дуюм дар бораи муштарӣ. Ҳарду ба ҳар се нақш дода
    // мешаванд, вале омехтани онҳо маънои коди иҷозатро гум мекард — рӯзе,
    // ки хондани ҳолати амалиётӣ маҳдуд шавад, ҷудо кардани он аз ҳисоботи
    // истифода дигар мумкин намебуд.
    const operations = PLATFORM_NAV_ITEMS.find((item) => item.href === "/operations");
    expect(operations?.permissions).toEqual(["platform.operations_view"]);

    const analytics = PLATFORM_NAV_ITEMS.find((item) => item.href === "/analytics");
    expect(analytics?.permissions).toEqual(["platform.usage_view"]);

    // Оператори `support` (бе `billing_manage`) ҳардуро мебинад.
    mount("support");
    expect(
      await screen.findByRole("link", { name: tg("platform.nav.operations") })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: tg("platform.nav.analytics") })).toBeInTheDocument();
  });

  it("shows every section to super_admin", async () => {
    mount("super_admin");
    for (const item of PLATFORM_NAV_ITEMS) {
      expect(await screen.findByRole("link", { name: tg(item.labelKey) })).toBeInTheDocument();
    }
  });

  it("hides the billing sections from a role without `platform.billing_manage`", async () => {
    // Нақши `support` `billing_manage` НАДОРАД: маълумоти молиявии ҳамаи
    // муштариён доираи тими billing аст.
    mount("support");
    await screen.findByRole("link", { name: tg("platform.nav.companies") });

    for (const key of BILLING_KEYS) {
      expect(screen.queryByRole("link", { name: tg(key) })).toBeNull();
    }
    // Вале каталоги планҳо ва истифода бо `company_view` намоён мемонанд.
    expect(screen.getByRole("link", { name: tg("platform.nav.plans") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: tg("platform.nav.usage") })).toBeInTheDocument();
  });

  it("shows the billing sections to the billing role and hides the support ones", async () => {
    mount("billing");
    for (const key of BILLING_KEYS) {
      expect(await screen.findByRole("link", { name: tg(key) })).toBeInTheDocument();
    }
    expect(
      screen.queryByRole("link", { name: tg("platform.nav.supportSessions") })
    ).toBeNull();
    expect(screen.queryByRole("link", { name: tg("platform.nav.audit") })).toBeNull();
  });

  it("renders no duplicate link for one section", async () => {
    mount("super_admin");
    await screen.findByRole("link", { name: tg("platform.nav.plans") });
    for (const item of PLATFORM_NAV_ITEMS) {
      expect(screen.getAllByRole("link", { name: tg(item.labelKey) })).toHaveLength(1);
    }
  });
});
