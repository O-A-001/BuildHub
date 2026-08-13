// Тестҳои қабати умумии саҳифаҳои ҳимояшуда.
//
// Се камбудии ПАЙВАСТ, ки маҳз ин ҷо пинҳон буданд:
//
//   1. банди CRM бо ЯК коди `crm_contact.view` баста буд, дар ҳоле ки худи
//      бахши CRM ба соҳиби ҲАР иҷозати CRM кушода мешавад. Агенти фурӯше, ки
//      танҳо бо lead кор мекунад, нуқтаи вуруди CRM-ро умуман намедид;
//   2. интихоби забон танҳо ДУ тугма дошт, ҳарчанд пакети i18n СЕ забон дорад
//      ва тести parity ҳар серо талаб мекунад — тарҷумаҳои англисӣ барои
//      корбар дастнорас буданд;
//   3. меню ТАНҲО аз `hasPermission()` кор мекард ва ПЛАНи ширкатро намедид.
//      Соҳиби ширкат бо плани `starter` банди «Молия»-ро мебинад, ба он
//      мезанад ва 403 `feature_not_available` мегирад — банди МУРДА.
//      Ин сценарияи D-и Manual QA аст.

import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { LOCALES, translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { FEATURE_CODES, type EntitlementSnapshot } from "@buildhub/types";
import { renderWithLocale } from "../../components/__tests__/_harness/render";
import { makeAuthState } from "../../components/__tests__/_harness/stubs";
import { makeMe } from "../../features/crm/activities/__tests__/_support";
import { SaasEntitlementProvider } from "../../features/saas/shared/entitlements";
import { customersText } from "../../features/customers/shared/labels";
import ProtectedLayout from "../layout";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

/** Ҳамаи иҷозатҳое, ки бандҳои модулии меню талаб мекунанд. */
const ALL_MODULE_PERMISSIONS = [
  "executive.view",
  "project.view",
  "unit.view",
  "crm_lead.view",
  "construction.view",
  "procurement.view",
  "warehouse.view",
  "finance.view",
  "customers.view",
  "workforce.view",
] as const;

/**
 * Снапшот ҳамеша ПУРРА аст — ҳамон қарордоди `entitlement_snapshot`-и backend:
 * ҳар коди реестр ҳозир аст, ҳатто вақте план онро надорад. Тести бо харитаи
 * НОПУРРА камбудии воқеиро пинҳон мекард, зеро коди набуда fail-open мегирад.
 */
function snapshot(enabled: readonly string[], planCode: string): EntitlementSnapshot {
  const features: Record<string, boolean> = {};
  for (const code of FEATURE_CODES) features[code] = enabled.includes(code);
  return { plan_code: planCode, status: "active", is_active: true, features, limits: {}, usage: {} };
}

/** `starter` — бе молия, бе маркази роҳбарият, бе портали муштарӣ. */
const STARTER = snapshot(["crm", "construction", "procurement", "warehouse"], "starter");

/** `professional` — ҳамаи модулҳои меню кушода. */
const PROFESSIONAL = snapshot([...FEATURE_CODES], "professional");

interface SetupOptions {
  permissions?: readonly string[];
  /** Ҷавоби `entitlements/`; `"pending"` = ваъдаи ҳеҷ гоҳ ҳалнашаванда. */
  entitlements?: EntitlementSnapshot | "pending" | Error;
}

function setup(options: SetupOptions = {}): { calls: () => number } {
  const { permissions = ALL_MODULE_PERMISSIONS, entitlements = PROFESSIONAL } = options;
  let calls = 0;

  const client = {
    saas: {
      subscription: {
        entitlements: (): Promise<EntitlementSnapshot> => {
          calls += 1;
          if (entitlements === "pending") return new Promise<EntitlementSnapshot>(() => undefined);
          if (entitlements instanceof Error) return Promise.reject(entitlements);
          return Promise.resolve(entitlements);
        },
      },
    },
  };

  // Ҳамон дарзи `features/saas/__tests__/_pageSupport.tsx`: домени `saas`-и
  // дубл ба ҷои `ApiClient`-и пурра — сохтани ҳамаи даҳ домен барои ЯК
  // дархост маънӣ надорад.
  auth.state = {
    ...makeAuthState({ permissions }),
    me: makeMe(),
    client: client as unknown as AuthState["client"],
  };
  return { calls: () => calls };
}

/** Меню ҳамеша ДАР ДОХИЛИ провайдер render мешавад — ҳамон тавре ки барнома. */
function renderLayout(): void {
  renderWithLocale(
    <SaasEntitlementProvider>
      <ProtectedLayout>{null}</ProtectedLayout>
    </SaasEntitlementProvider>
  );
}

const MODULE_LINKS = {
  crm: () => t("crm.navigation.crm"),
  construction: () => t("construction.common.moduleTitle"),
  finance: () => t("finance.common.moduleName"),
  executive: () => t("executive.common.moduleName"),
  customers: () => customersText("tg", "customers.common.moduleName"),
} as const;

afterEach(() => {
  auth.state = null;
});

describe("менюи умумӣ ва бахши CRM", () => {
  it("бо ҳар як иҷозати CRM банди CRM намоён аст", () => {
    // `crm_lead.view` — ҳамон ҳолати агенти фурӯши бе дастрасӣ ба тамосҳо.
    setup({ permissions: ["crm_lead.view"] });
    renderWithLocale(<ProtectedLayout>{null}</ProtectedLayout>);

    expect(screen.getByRole("link", { name: t("crm.navigation.crm") })).toHaveAttribute(
      "href",
      "/crm/dashboard"
    );
  });

  it("бе ягон иҷозати CRM банди CRM нест", () => {
    setup({ permissions: ["project.view"] });
    renderWithLocale(<ProtectedLayout>{null}</ProtectedLayout>);

    expect(screen.queryByRole("link", { name: t("crm.navigation.crm") })).toBeNull();
    // Бахши дигар бо иҷозати худ намоён мемонад — гейт умумӣ нашудааст.
    expect(screen.getByRole("link", { name: t("nav.projects") })).toBeInTheDocument();
  });
});

describe("интихоби забон", () => {
  it("барои ҲАР забони пакет тугма месозад", () => {
    setup({ permissions: [] });
    renderWithLocale(<ProtectedLayout>{null}</ProtectedLayout>);

    const group = screen.getByRole("group", { name: t("nav.language") });
    const buttons = within(group).getAllByRole("button");
    expect(buttons).toHaveLength(LOCALES.length);
    for (const code of LOCALES) {
      expect(within(group).getByRole("button", { name: t(`locale.${code}`) })).toBeInTheDocument();
    }
  });

  it("забони ҷориро бо `aria-pressed` эълон мекунад", () => {
    setup({ permissions: [] });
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

// =============================================================================
// Гейти ПЛАН (сценарияи D-и Manual QA)
// =============================================================================

describe("меню ба плани ширкат вобаста аст", () => {
  it("бо плани `starter` бандҳои берун аз план умуман нестанд", async () => {
    setup({ entitlements: STARTER });
    renderLayout();

    // Аввал fail-open аст, бинобар ин интизори ҶАВОБ ҳатмист.
    await waitFor(() => {
      expect(screen.queryByRole("link", { name: MODULE_LINKS.finance() })).toBeNull();
    });
    expect(screen.queryByRole("link", { name: MODULE_LINKS.executive() })).toBeNull();
    expect(screen.queryByRole("link", { name: MODULE_LINKS.customers() })).toBeNull();

    // Он чи план ДОРАД, ҳамоно ҳаст — гейт умумӣ нашудааст.
    expect(screen.getByRole("link", { name: MODULE_LINKS.crm() })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: MODULE_LINKS.construction() })).toBeInTheDocument();

    // Ҳастаи маҳсул ба план вобаста НЕСТ — ширкати `starter` бояд ба
    // танзимот расида тавонад, вагарна планро иваз карда наметавонад.
    expect(screen.getByRole("link", { name: t("nav.dashboard") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("nav.projects") })).toBeInTheDocument();
  });

  it("бо плани `professional` ҳамаи бандҳо ҳастанд", async () => {
    setup({ entitlements: PROFESSIONAL });
    renderLayout();

    for (const label of Object.values(MODULE_LINKS)) {
      expect(await screen.findByRole("link", { name: label() })).toBeInTheDocument();
    }
  });

  it("ҳангоми боркунӣ меню ПУРРА мемонад (fail-open)", () => {
    // Ваъда ҳеҷ гоҳ ҳал намешавад — ҳамон лаҳзаи аввали кушодани саҳифа.
    setup({ entitlements: "pending" });
    renderLayout();

    // Гейти fail-CLOSED ин ҷо менюи ХОЛӢ медод: як дархости шабака ҳамеша
    // дертар аз render аст.
    expect(screen.getByRole("link", { name: MODULE_LINKS.finance() })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: MODULE_LINKS.executive() })).toBeInTheDocument();
  });

  it("ҳангоми ХАТОи снапшот меню ПУРРА мемонад (fail-open)", async () => {
    const stub = setup({ entitlements: new Error("network down") });
    renderLayout();

    await waitFor(() => expect(stub.calls()).toBe(1));

    // Хатои як дархости ёрирасон набояд тамоми навигатсияи ширкатро бикушад.
    expect(screen.getByRole("link", { name: MODULE_LINKS.finance() })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: MODULE_LINKS.customers() })).toBeInTheDocument();
  });

  it("бе ИҶОЗАТ банд ҳатто бо имконияти фаъоли план намоён намешавад", async () => {
    // План ҳама чизро дорад, вале корбар танҳо як иҷозат дорад: ҳарду шарт
    // лозиманд, на яктоаш.
    setup({ permissions: ["project.view"], entitlements: PROFESSIONAL });
    renderLayout();

    expect(await screen.findByRole("link", { name: t("nav.projects") })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: MODULE_LINKS.finance() })).toBeNull();
    expect(screen.queryByRole("link", { name: MODULE_LINKS.executive() })).toBeNull();
  });

  it("бе сессия ҳеҷ дархости `entitlements` намеравад", () => {
    // Саҳифаи `/select-company` ҳанӯз ширкат надорад — дархост ҳатман
    // 400/401 мегирифт, яъне як хатои бемаънӣ дар ҳар кушодани барнома.
    const stub = setup();
    auth.state = { ...auth.state!, companyId: null };
    renderWithLocale(
      <SaasEntitlementProvider>
        <ProtectedLayout>{null}</ProtectedLayout>
      </SaasEntitlementProvider>
    );

    expect(stub.calls()).toBe(0);
  });
});
