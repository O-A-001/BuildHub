// Тестҳои ҚАБАТИ БЕРУНИИ BuildHub Field.
//
// Чор даъвои асосӣ:
//
//   1. навори поёнӣ панҷ банд дорад ва банди бе иҷозат ПИНҲОН аст;
//   2. дар ОФЛАЙН қабат матни ростқавлона нишон медиҳад ва ҳеҷ гоҳ намегӯяд,
//      ки корбар аз система баромадааст — ин муҳимтарин даъвои мавҷ аст;
//   3. дар офлайн ҳеҷ гузариш ба саҳифаи вуруд намешавад;
//   4. саҳифаи вуруд навори поёниро НАМЕГИРАД ва аз муҳофизат озод аст
//      (вагарна ҳалқаи беохири гузариш пайдо мешуд).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  routerCalls,
  setTestLocation,
} from "../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../../../components/__tests__/_harness/stubs";
import { FieldShell } from "../shared/shell";
import { FIELD_PERMISSIONS, fieldRoutes } from "../shared/constants";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

/** Ҳамаи се иҷозати корӣ. */
const ALL_FIELD_PERMISSIONS = Object.values(FIELD_PERMISSIONS);

interface MountOptions {
  permissions?: readonly string[];
  online?: boolean;
  me?: AuthState["me"];
  companyId?: string | null;
  loading?: boolean;
  path?: string;
  /**
   * Сабаби дастрас набудани сессия — маҳз ин майдон ҳолати «Wi-Fi ҳаст,
   * интернет нест»-ро аз «сессия тамом шуд» ҷудо мекунад.
   */
  sessionError?: AuthState["sessionError"];
}

/**
 * `navigator.onLine`-и jsdom ҳамеша `true` аст ва хондашаванда мебошад —
 * барои санҷиши офлайн онро ошкоро иваз мекунем.
 */
function setOnline(value: boolean): void {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    get: () => value,
  });
}

function makeMe(): AuthState["me"] {
  return {
    user: { id: "u-1", email: "brigadir@demo.local", full_name: "Аҳмад Раҳимов" },
    companies: [],
  } as unknown as AuthState["me"];
}

function mount(options: MountOptions = {}) {
  const {
    permissions = ALL_FIELD_PERMISSIONS,
    online = true,
    me = makeMe(),
    companyId = "company-1",
    loading = false,
    path = fieldRoutes.today,
    sessionError = null,
  } = options;

  setOnline(online);
  resetNavigation(path);

  auth.state = {
    ...makeAuthState({ permissions }),
    me,
    loading,
    companyId,
    sessionError,
  };

  return renderWithLocale(
    <FieldShell>
      <p>мазмуни экран</p>
    </FieldShell>
  );
}

beforeEach(() => {
  setOnline(true);
  resetNavigation(fieldRoutes.today);
});

afterEach(() => {
  auth.state = null;
});

// =============================================================================
// 1. Навори поёнӣ
// =============================================================================

describe("қабати майдонӣ · навори поёнӣ", () => {
  it("панҷ банд нишон медиҳад", () => {
    mount();
    const nav = screen.getByRole("navigation", { name: t("field.nav.label") });
    expect(nav).toBeInTheDocument();
    // `getAllByRole` дар дохили навор — мазмуни экран истиноди худро надорад.
    const links = nav.querySelectorAll("a");
    expect(links).toHaveLength(5);
  });

  it("ҳар банд матни ТАРҶУМАШУДА дорад, на калид", () => {
    mount();
    for (const key of [
      "field.nav.today",
      "field.nav.tasks",
      "field.nav.attendance",
      "field.nav.notifications",
      "field.nav.more",
    ]) {
      expect(screen.getByRole("link", { name: t(key) })).toBeInTheDocument();
    }
  });

  it("банди бе иҷозат ПИНҲОН аст", () => {
    // Танҳо ҳозирӣ — вазифаҳо ва огоҳиномаҳо бояд набошанд.
    mount({ permissions: [FIELD_PERMISSIONS.attendance] });

    expect(screen.getByRole("link", { name: t("field.nav.attendance") })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: t("field.nav.tasks") })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: t("field.nav.notifications") })
    ).not.toBeInTheDocument();

    // …вале ду банди ШАХСӢ мемонанд: бе онҳо корбар роҳи баромадан надошт.
    expect(screen.getByRole("link", { name: t("field.nav.today") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("field.nav.more") })).toBeInTheDocument();
  });

  it("банди ҷорӣ бо `aria-current` эълон мешавад", () => {
    // §28: ранг ягона аломат нест — ҳолати фаъол ба дарахти дастрасӣ низ
    // мебарояд, вагарна корбари screen reader ҷои худро намедонист.
    mount({ path: fieldRoutes.tasks });
    const active = screen.getByRole("link", { name: t("field.nav.tasks") });
    expect(active).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: t("field.nav.today") })).not.toHaveAttribute(
      "aria-current"
    );
  });

  it("мазмуни экран дар `<main>` render мешавад", () => {
    mount();
    expect(screen.getByRole("main")).toHaveTextContent("мазмуни экран");
  });
});

// =============================================================================
// 2. ОФЛАЙН — муҳимтарин бахши файл
// =============================================================================

describe("қабати майдонӣ · офлайн", () => {
  it("бе сессия ва бе шабака матни РОСТҚАВЛОНА нишон медиҳад", () => {
    mount({ online: false, me: null, companyId: null });

    expect(screen.getByTestId("field-offline-blocked")).toBeInTheDocument();
    expect(screen.getByText(t("field.shell.offlineLocked"))).toBeInTheDocument();
    expect(screen.getByText(t("field.shell.offlineLockedHint"))).toBeInTheDocument();
  });

  it("ҲЕҶ ГОҲ намегӯяд, ки корбар аз система баромадааст", () => {
    // *** МУҲИМТАРИН ТЕСТИ ИН ФАЙЛ ***
    // Дар код ҳолати «офлайн» ва ҳолати «сессия тамом шуд» айнан як хеланд:
    // `me === null`. Танҳо МАТН онҳоро ҷудо мекунад. Матни нодуруст коргарро
    // дар майдон ба ҷустуҷӯи парол ва занг ба админ мебурд — ва ҳеҷ кадоме
    // кӯмак намекард, зеро мушкил шабака буд.
    mount({ online: false, me: null, companyId: null });

    const body = document.body.textContent ?? "";
    expect(body).not.toMatch(/(?<!на)баромадед/i);
    expect(body).not.toMatch(/сессия тамом/i);
    // …ва баръакс, инкори ошкор ҲАСТ.
    expect(body).toMatch(/набаромадаед/);
  });

  it("дар офлайн ба саҳифаи вуруд ГУЗАРИШ НАМЕКУНАД", () => {
    // Гузариш дар офлайн ба экрани вуруди корнакунанда мебурд: корбар паролро
    // дуруст менавишт, дархост боз меафтод, ва ӯ ба хулосаи «маро бароварданд»
    // меомад.
    mount({ online: false, me: null, companyId: null });
    expect(routerCalls()).toEqual([]);
  });

  it("бо сессия, вале бе шабака — навори хабар ва мазмун ҲАРДУ мемонанд", () => {
    // Маълумоти захирашуда ҳамоно арзиш дорад; корбар набояд экрани холӣ бинад.
    mount({ online: false });

    expect(screen.getByTestId("field-offline-banner")).toBeInTheDocument();
    expect(screen.getByText(t("field.shell.offline"))).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveTextContent("мазмуни экран");
    // Навор дар ҷои худ мемонад — гузариш байни экранҳо офлайн низ кор мекунад.
    expect(screen.getByRole("navigation", { name: t("field.nav.label") })).toBeInTheDocument();
  });

  it("бо шабака ва бе сессия ба вуруди МАЙДОНӢ мебарад", () => {
    // Ҳадаф `/field/login` аст, на `/login`: доираи PWA `/field/` мебошад ва
    // гузариш ба берун барномаро тарк мекунад.
    mount({ me: null, companyId: null });

    const calls = routerCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("replace");
    expect(calls[0]?.url).toBe(fieldRoutes.login);
  });
});

// =============================================================================
// 2b. ПОРТАЛИ CAPTIVE — Wi-Fi ҲАСТ, интернет НЕСТ
// =============================================================================
//
// *** ЧАРО ИН БАХШ АЗ БАХШИ 2 ҶУДОСТ ***
//
// Бахши боло аз `navigator.onLine === false` меояд — яъне аз ҳолате, ки худи
// браузер набудани шабакаро эътироф мекунад. Дар объекти сохтмонӣ ҳолати
// маъмултар ДИГАР аст: телефон ба Wi-Fi васл аст (портали captive, роутери
// мурда, SIM-и тамомшуда), бинобар ин `navigator.onLine` `true` мемонад, вале
// ҳар дархост меафтад.
//
// То ин ислоҳ дарвоза танҳо `navigator.onLine`-ро мепурсид, ва маҳз дар ҳамин
// ҳолат он `true` медод — коргар ба саҳифаи ВУРУД партофта мешуд ва ба хулосаи
// «маро аз система бароварданд» меомад, дар ҳоле ки сессияаш комилан дуруст
// буд. Ҳақиқати воқеӣ дар реҷаи хатои `refreshSession()` мехобад: хатои шабака
// ҳеҷ гоҳ 401 нест.

describe("қабати майдонӣ · портали captive (Wi-Fi бе интернет)", () => {
  it("бо `navigator.onLine === true` ва хатои ШАБАКА ба вуруд НАМЕБАРАД", () => {
    mount({ online: true, me: null, companyId: null, sessionError: "network" });
    expect(routerCalls()).toEqual([]);
  });

  it("ба ҷои саҳифаи вуруд экрани ростқавлонаи «пайваст нест»-ро нишон медиҳад", () => {
    mount({ online: true, me: null, companyId: null, sessionError: "network" });

    expect(screen.getByTestId("field-offline-blocked")).toBeInTheDocument();
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/набаромадаед/);
    expect(body).not.toMatch(/сессия тамом/i);
  });

  it("бо сессияи зинда мазмун ва навор мемонанд, вале хабари пайваст пайдо мешавад", () => {
    // Маълумоти захирашуда арзиши худро гум намекунад — коргар бояд онро
    // бинад ва дар айни замон бифаҳмад, ки алоқа нест.
    mount({ online: true, sessionError: "network" });

    expect(screen.getByTestId("field-offline-banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveTextContent("мазмуни экран");
    expect(screen.getByRole("navigation", { name: t("field.nav.label") })).toBeInTheDocument();
    expect(routerCalls()).toEqual([]);
  });

  it("сессияи ВОҚЕАН тамомшуда ҳамоно ба вуруд мебарад", () => {
    // Контроли муқобил: ислоҳ набояд роҳи 401-ро бибандад. Вақте сервер
    // ҷавоби возеҳи «токен қабул нашуд» медиҳад, корбар бояд ба вуруд равад.
    mount({ online: true, me: null, companyId: null, sessionError: "expired" });

    const calls = routerCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("replace");
    expect(calls[0]?.url).toBe(fieldRoutes.login);
  });
});

// =============================================================================
// 3. Сессия ва саҳифаи вуруд
// =============================================================================

describe("қабати майдонӣ · сессия", () => {
  it("ҳангоми тафтиши сессия ҳолати боркунӣ нишон медиҳад", () => {
    mount({ loading: true, me: null, companyId: null });
    expect(screen.getByRole("status")).toHaveTextContent(t("field.shell.checking"));
    expect(routerCalls()).toEqual([]);
  });

  it("бе ширкат ба интихоби ширкат мебарад", () => {
    mount({ companyId: null });
    expect(routerCalls()[0]?.url).toBe("/select-company");
  });

  it("саҳифаи вуруд навори поёнӣ НАДОРАД ва гузариш намесозад", () => {
    // Навори поёнӣ то вуруд панҷ ҳадафи МУРДА мебуд. Ва муҳимтар: агар
    // муҳофизат ба ин саҳифа низ дахл мекард, қабат корбари бе сессияро аз
    // саҳифаи вуруд ба ҳамон саҳифаи вуруд мебурд — ҳалқаи беохир.
    mount({ me: null, companyId: null, path: fieldRoutes.login });

    expect(
      screen.queryByRole("navigation", { name: t("field.nav.label") })
    ).not.toBeInTheDocument();
    expect(routerCalls()).toEqual([]);
    expect(screen.getByRole("main")).toHaveTextContent("мазмуни экран");
  });

  it("баъди бозгашти шабака гузариш РУХ МЕДИҲАД", () => {
    // Ҳолати офлайн доимӣ нест: ҳамин ки шабака баргашт, қабат бояд корбарро
    // ба вуруд барад. Бе ин барнома дар ҳолати «интизори абадӣ» мемонд.
    //
    // Ин ҷо ҳеҷ `rerender` даст ба кор намешавад: `useOnline` ба ҳодисаҳои
    // ВОҚЕИИ браузер обуна аст, ва маҳз ҳамон занҷир санҷида мешавад —
    // `online` -> `useSyncExternalStore` -> render -> эффекти гузариш.
    mount({ online: false, me: null, companyId: null });
    expect(routerCalls()).toEqual([]);

    act(() => {
      setOnline(true);
      window.dispatchEvent(new Event("online"));
    });

    expect(routerCalls()[0]?.url).toBe(fieldRoutes.login);
  });
});

// =============================================================================
// 4. Ҷудоии қабат аз dashboard
// =============================================================================

describe("қабати майдонӣ · ҷудоии меъморӣ", () => {
  it("менюи ҳабдаҳбандаи dashboard-ро НАМЕОВАРАД", () => {
    // `/field` гурӯҳи роҳи ҶУДОСТ ва аз `(protected)/layout.tsx` мерос
    // намегирад. Ин тест ҳамон қарорро сабт мекунад: агар рӯзе касе қабатро ба
    // `(protected)` кӯчонад, дар навор бандҳои dashboard пайдо мешаванд.
    mount();
    const nav = screen.getByRole("navigation", { name: t("field.nav.label") });
    expect(nav.querySelectorAll("a")).toHaveLength(5);

    for (const key of ["nav.projects", "nav.members", "nav.audit"]) {
      expect(screen.queryByRole("link", { name: t(key) })).not.toBeInTheDocument();
    }
  });

  it("роҳи ҳар банд дар доираи PWA мемонад", () => {
    mount();
    const nav = screen.getByRole("navigation", { name: t("field.nav.label") });
    const hrefs = [...nav.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.filter((href) => !href.startsWith("/field/"))).toEqual([]);
  });
});
