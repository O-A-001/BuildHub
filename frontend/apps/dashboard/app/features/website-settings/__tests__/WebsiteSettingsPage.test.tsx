// Тестҳои саҳифаи танзимоти сомонаи оммавӣ (Phase 4.1, Agent C).
//
// Панҷ самти талаби супориш:
//   1. RENDER — маълумоти manage API дар форма;
//   2. НАШР бо валидатсияи ноком — ҲАМАи паёмҳои сервер намоёнанд;
//   3. ИҶОЗАТҲО — view/manage/publish/manage_domain ҷудо;
//   4. ЗАБОНҲОИ сомона — default ∈ supported мемонад;
//   5. i18n — сарлавҳа дар се забони dashboard.
// Илова: 409 stale → диалог ва боркунии нав; доменҳо; навигатсия; логотип.

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { LOCALES, translate, type Locale } from "@buildhub/i18n";
import type {
  CompanyDomainDto,
  PublicNavigationItemDto,
  PublicSiteSettingsDto,
} from "@buildhub/types";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { makeAuthState, paginated } from "../../../components/__tests__/_harness/stubs";
import { WebsiteSettingsPage } from "../WebsiteSettingsPage";
import {
  makeDomain,
  makeNavItem,
  makePublicSiteApiStub,
  makeSettings,
  type HttpRecorder,
  type PublicSiteRoutes,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const ALL_PERMISSIONS = [
  "public_site.view",
  "public_site.manage",
  "public_site.publish",
  "public_site.manage_domain",
];

interface StubState {
  settings: PublicSiteSettingsDto;
  domains: CompanyDomainDto[];
  nav: PublicNavigationItemDto[];
}

/** Роҳҳои базавӣ: settings + рӯйхатҳо аз ҳолати тағйирёбанда. */
function baseRoutes(state: StubState): PublicSiteRoutes {
  return {
    get: (path) =>
      path === "/public-site/settings/" ? Promise.resolve(state.settings) : undefined,
    getList: (path) => {
      if (path === "/public-site/domains/") return Promise.resolve(paginated<unknown>(state.domains));
      if (path === "/public-site/navigation/") return Promise.resolve(paginated<unknown>(state.nav));
      return undefined;
    },
  };
}

function setup(
  routes: PublicSiteRoutes,
  permissions: readonly string[] = ALL_PERMISSIONS
): HttpRecorder {
  const { publicSite, calls } = makePublicSiteApiStub(routes);
  auth.state = makeAuthState({ client: { publicSite }, permissions });
  return calls;
}

function staleError(): ApiClientError {
  return new ApiClientError(409, {
    code: "stale_version",
    message: "Сабт аз ҷониби корбари дигар тағйир ёфт.",
    details: null,
    request_id: "req-409",
  });
}

function publishValidationError(): ApiClientError {
  return new ApiClientError(400, {
    code: "validation_error",
    message: "Сомона барои нашр омода нест.",
    details: [
      { field: "site_name", code: "required", message: "Номи сомона холӣ аст." },
      { field: "navigation", code: "invalid", message: "Ақаллан як банди намоён лозим аст." },
    ],
    request_id: "req-400",
  });
}

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("WebsiteSettingsPage — render", () => {
  it("shows the settings the manage api returned", async () => {
    setup(baseRoutes({ settings: makeSettings(), domains: [], nav: [] }));

    renderWithLocale(<WebsiteSettingsPage />);

    expect(
      await screen.findByRole("heading", { level: 1, name: t("websiteSettings.title") })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(t("websiteSettings.siteName"))).toHaveValue("Сомонаи ширкат");
    // Ҳолати сомона аз `status`-и сервер.
    expect(screen.getByText(t("websiteSettings.state.draft"))).toBeInTheDocument();
    // URL-и пурраи subdomain намоён аст (§24).
    expect(screen.getByText("http://company-a.localhost/")).toBeInTheDocument();
    expect(screen.getByText("http://localhost/c/company-a/")).toBeInTheDocument();
  });

  it.each(LOCALES.map((locale) => [locale] as [Locale]))(
    "renders the page title in '%s'",
    async (locale) => {
      setup(baseRoutes({ settings: makeSettings(), domains: [], nav: [] }));

      renderWithLocale(<WebsiteSettingsPage />, { locale });

      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: translate(locale, "websiteSettings.title"),
        })
      ).toBeInTheDocument();
    }
  );
});

describe("WebsiteSettingsPage — save", () => {
  it("patches the settings with the exact body and expected_version", async () => {
    const user = userEvent.setup();
    const state: StubState = { settings: makeSettings(), domains: [], nav: [] };
    const calls = setup({
      ...baseRoutes(state),
      patch: (path, body) =>
        path === "/public-site/settings/"
          ? Promise.resolve(
              makeSettings({ site_name: "Сомонаи нав", row_version: 4 })
            )
          : undefined,
    });

    renderWithLocale(<WebsiteSettingsPage />);

    const input = await screen.findByLabelText(t("websiteSettings.siteName"));
    await user.clear(input);
    await user.type(input, "Сомонаи нав");
    await user.click(screen.getByRole("button", { name: t("common.save") }));

    await waitFor(() => expect(calls.patch).toHaveLength(1));
    expect(calls.patch[0]?.path).toBe("/public-site/settings/");
    expect(calls.patch[0]?.body).toMatchObject({
      site_name: "Сомонаи нав",
      subdomain: "company-a",
      supported_locales: ["tg", "ru"],
      default_locale: "tg",
      expected_version: 3,
      // Регресс: номҳои кӯтоҳ (`phone`, `email`) 400 `unknown_field` медоданд —
      // қарордоди сервер `contact_phone`/`contact_email` аст.
      contact_phone: "+992 00 000 0000",
      contact_email: "site@example.test",
    });
    const bodyKeys = Object.keys(calls.patch[0]?.body as Record<string, unknown>);
    expect(bodyKeys).not.toContain("phone");
    expect(bodyKeys).not.toContain("email");
    expect(await screen.findByText(t("success.saved"))).toBeInTheDocument();
  });

  it("opens the stale dialog on 409 and reloads fresh data", async () => {
    const user = userEvent.setup();
    const state: StubState = { settings: makeSettings(), domains: [], nav: [] };
    const calls = setup({
      ...baseRoutes(state),
      patch: (path) =>
        path === "/public-site/settings/" ? Promise.reject(staleError()) : undefined,
    });

    renderWithLocale(<WebsiteSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("common.save") }));

    const dialog = await screen.findByRole("dialog", {
      name: t("websiteSettings.stale.title"),
    });
    expect(within(dialog).getByText(t("websiteSettings.stale.text"))).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: t("websiteSettings.stale.reload") })
    );

    // Боркунии дубораи settings (даъвати дуюми GET).
    await waitFor(() =>
      expect(calls.get.filter((call) => call.path === "/public-site/settings/")).toHaveLength(2)
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("WebsiteSettingsPage — publish", () => {
  it("publishes after confirmation with expected_version", async () => {
    const user = userEvent.setup();
    const state: StubState = { settings: makeSettings(), domains: [], nav: [] };
    const calls = setup({
      ...baseRoutes(state),
      post: (path) =>
        path === "/public-site/settings/publish/"
          ? Promise.resolve(makeSettings({ status: "published", row_version: 4 }))
          : undefined,
    });

    renderWithLocale(<WebsiteSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("websiteSettings.publish") }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(t("websiteSettings.publishConfirm"))).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: t("common.confirm") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.path).toBe("/public-site/settings/publish/");
    expect(calls.post[0]?.body).toEqual({ expected_version: 3 });
    expect(await screen.findByText(t("websiteSettings.published"))).toBeInTheDocument();
    expect(screen.getByText(t("websiteSettings.state.published"))).toBeInTheDocument();
  });

  it("shows every validation issue the server refused publish with", async () => {
    const user = userEvent.setup();
    setup({
      ...baseRoutes({ settings: makeSettings(), domains: [], nav: [] }),
      post: (path) =>
        path === "/public-site/settings/publish/"
          ? Promise.reject(publishValidationError())
          : undefined,
    });

    renderWithLocale(<WebsiteSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("websiteSettings.publish") }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: t("common.confirm") })
    );

    expect(await screen.findByText(t("websiteSettings.publishFailed"))).toBeInTheDocument();
    // Паёмҳо айнан аз `details`-и сервер — ҳеҷ қоидаи §25 дар frontend нест.
    expect(screen.getByText("site_name: Номи сомона холӣ аст.")).toBeInTheDocument();
    expect(
      screen.getByText("navigation: Ақаллан як банди намоён лозим аст.")
    ).toBeInTheDocument();
  });

  it("maps the 422 business-rule blockers to readable issue lines", async () => {
    // Backend-и воқеӣ маҳз ҳамин envelope-ро медиҳад (`publish_site`):
    // 422 business_rule_violation бо details.missing. Пештар ин ба банери
    // умумии «Хатои номаълум» меафтод — регресс барои он.
    const user = userEvent.setup();
    setup({
      ...baseRoutes({ settings: makeSettings(), domains: [], nav: [] }),
      post: (path) =>
        path === "/public-site/settings/publish/"
          ? Promise.reject(
              new ApiClientError(422, {
                code: "business_rule_violation",
                message: "Сайт барои publish омода нест.",
                details: { missing: ["logo_required", "contact_required", "mystery_code"] },
                request_id: "req-422",
              })
            )
          : undefined,
    });

    renderWithLocale(<WebsiteSettingsPage />);

    await user.click(await screen.findByRole("button", { name: t("websiteSettings.publish") }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: t("common.confirm") })
    );

    expect(await screen.findByText(t("websiteSettings.publishFailed"))).toBeInTheDocument();
    expect(screen.getByText(t("websiteSettings.issue.logo_required"))).toBeInTheDocument();
    expect(screen.getByText(t("websiteSettings.issue.contact_required"))).toBeInTheDocument();
    // Коди номаълум айнан нишон дода мешавад, гум намешавад.
    expect(screen.getByText("mystery_code")).toBeInTheDocument();
    expect(screen.queryByText(t("common.unknownError"))).toBeNull();
  });
});

describe("WebsiteSettingsPage — permissions", () => {
  it("keeps the page read-only without the manage/publish permissions", async () => {
    setup(baseRoutes({ settings: makeSettings(), domains: [makeDomain()], nav: [] }), [
      "public_site.view",
    ]);

    renderWithLocale(<WebsiteSettingsPage />);

    await screen.findByRole("heading", { level: 1, name: t("websiteSettings.title") });
    expect(screen.getByText(t("websiteSettings.readOnly"))).toBeInTheDocument();
    expect(screen.getByLabelText(t("websiteSettings.siteName"))).toBeDisabled();
    expect(screen.queryByRole("button", { name: t("common.save") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("websiteSettings.publish") })).toBeNull();
    // Бе `manage_domain` — на илова, на тасдиқ.
    expect(screen.queryByRole("button", { name: t("websiteSettings.domain.add") })).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: `${t("websiteSettings.domain.verify")}: sites.example.test`,
      })
    ).toBeNull();
  });

  it("blocks the page and skips the api entirely without the view permission", () => {
    const calls = setup(baseRoutes({ settings: makeSettings(), domains: [], nav: [] }), []);

    renderWithLocale(<WebsiteSettingsPage />);

    expect(screen.getByText(t("websiteSettings.deniedTitle"))).toBeInTheDocument();
    expect(calls.get).toHaveLength(0);
    expect(calls.getList).toHaveLength(0);
  });
});

describe("WebsiteSettingsPage — locales", () => {
  it("keeps the default locale inside the supported set", async () => {
    const user = userEvent.setup();
    const state: StubState = { settings: makeSettings(), domains: [], nav: [] };
    const calls = setup({
      ...baseRoutes(state),
      patch: (path) =>
        path === "/public-site/settings/"
          ? Promise.resolve(
              makeSettings({ supported_locales: ["ru"], default_locale: "ru", row_version: 4 })
            )
          : undefined,
    });

    renderWithLocale(<WebsiteSettingsPage />);

    // tg (пешфарз) хомӯш мешавад -> default худкор ба ru мегузарад.
    await user.click(await screen.findByRole("checkbox", { name: t("locale.tg") }));
    expect(screen.getByLabelText(t("websiteSettings.defaultLocale"))).toHaveValue("ru");
    // Забони охирин дигар хомӯш намешавад.
    expect(screen.getByRole("checkbox", { name: t("locale.ru") })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: t("common.save") }));

    await waitFor(() => expect(calls.patch).toHaveLength(1));
    expect(calls.patch[0]?.body).toMatchObject({
      supported_locales: ["ru"],
      default_locale: "ru",
    });
  });
});

describe("WebsiteSettingsPage — domains", () => {
  it("adds a domain and verifies a pending one through the manage api", async () => {
    const user = userEvent.setup();
    const state: StubState = {
      settings: makeSettings(),
      domains: [makeDomain()],
      nav: [],
    };
    const calls = setup({
      ...baseRoutes(state),
      post: (path, body) => {
        if (path === "/public-site/domains/") {
          const added = makeDomain({
            id: "dom-2",
            domain: (body as { domain: string }).domain,
          });
          state.domains = [...state.domains, added];
          return Promise.resolve(added);
        }
        if (path === "/public-site/domains/dom-1/verify/") {
          // Тасдиқ БЕ бадан меравад — маҳз ин ҷои шикастаи Phase 4 буд.
          expect(body).toBeUndefined();
          return Promise.resolve(makeDomain({ status: "verified" }));
        }
        return undefined;
      },
    });

    renderWithLocale(<WebsiteSettingsPage />);

    await screen.findByRole("table");
    await user.type(
      screen.getByLabelText(t("websiteSettings.domain.name")),
      "new.example.test"
    );
    await user.click(screen.getByRole("button", { name: t("websiteSettings.domain.add") }));

    await waitFor(() =>
      expect(calls.post.filter((call) => call.path === "/public-site/domains/")).toHaveLength(1)
    );
    expect(calls.post[0]?.body).toEqual({ domain: "new.example.test", domain_type: "custom" });
    expect(await screen.findByText("new.example.test")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: `${t("websiteSettings.domain.verify")}: sites.example.test`,
      })
    );

    await waitFor(() =>
      expect(
        calls.post.filter((call) => call.path === "/public-site/domains/dom-1/verify/")
      ).toHaveLength(1)
    );
    expect(
      await screen.findByText(t("websiteSettings.domain.status.verified"), { exact: false })
    ).toBeInTheDocument();
  });

  it("shows the DNS records the user must create", async () => {
    setup(
      baseRoutes({
        settings: makeSettings(),
        domains: [makeDomain()],
        nav: [],
      })
    );
    renderWithLocale(<WebsiteSettingsPage />);
    await screen.findByRole("table");

    // Бе ин қиматҳо тасдиқ имконнопазир аст: корбар намедонад, ки чиро
    // дар зонаи худ гузорад.
    expect(
      await screen.findByText("_buildhub-verify.sites.example.test")
    ).toBeInTheDocument();
    expect(
      screen.getByText("buildhub-site-verification=stub-token")
    ).toBeInTheDocument();
  });

  it("reports the failure reason instead of a bare failed state", async () => {
    setup(
      baseRoutes({
        settings: makeSettings(),
        domains: [makeDomain({ status: "failed", failure_reason: "txt_missing" })],
        nav: [],
      })
    );
    renderWithLocale(<WebsiteSettingsPage />);
    await screen.findByRole("table");
    expect(
      await screen.findByText(t("websiteSettings.domain.reason.txt_missing"), { exact: false })
    ).toBeInTheDocument();
  });

  it("never claims a verified domain is live and warns before activation", async () => {
    const user = userEvent.setup();
    const verified = makeDomain({ status: "verified", verified_at: "2026-08-01T00:00:00Z" });
    const calls = setup({
      ...baseRoutes({ settings: makeSettings(), domains: [verified], nav: [] }),
      patch: (path, body) => {
        if (path === "/public-site/domains/dom-1/") {
          expect(body).toEqual({ status: "active" });
          return Promise.resolve(makeDomain({ status: "active" }));
        }
        return undefined;
      },
    });

    renderWithLocale(<WebsiteSettingsPage />);
    await screen.findByRole("table");

    // `verified` ≠ «фаъол»: платформа TLS-ро худкор насб намекунад ва UI
    // набояд баръакси инро гӯяд.
    expect(
      screen.queryByText(t("websiteSettings.domain.status.active"))
    ).toBeNull();
    expect(
      screen.getByText(t("websiteSettings.domain.activateWarning"))
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: `${t("websiteSettings.domain.activate")}: sites.example.test`,
      })
    );
    await waitFor(() => expect(calls.patch).toHaveLength(1));
    expect(
      await screen.findByText(t("websiteSettings.domain.status.active"))
    ).toBeInTheDocument();
  });
});

describe("WebsiteSettingsPage — navigation", () => {
  it("toggles visibility and reorders neighbouring items", async () => {
    const user = userEvent.setup();
    const first = makeNavItem();
    const second = makeNavItem({
      id: "nav-2",
      label_tg: "Тамос",
      label_ru: "Контакты",
      label_en: "Contact",
      route: "contact",
      order: 2,
    });
    const state: StubState = { settings: makeSettings(), domains: [], nav: [first, second] };
    const calls = setup({
      ...baseRoutes(state),
      patch: (path, body) => {
        if (path === "/public-site/navigation/nav-1/") {
          const patched = { ...first, ...(body as Partial<PublicNavigationItemDto>) };
          return Promise.resolve(patched);
        }
        if (path === "/public-site/navigation/nav-2/") {
          const patched = { ...second, ...(body as Partial<PublicNavigationItemDto>) };
          return Promise.resolve(patched);
        }
        return undefined;
      },
    });

    renderWithLocale(<WebsiteSettingsPage />);

    // Пинҳон кардани банди аввал.
    await user.click(
      await screen.findByRole("button", { name: `${t("websiteSettings.nav.hide")}: Асосӣ` })
    );
    await waitFor(() => expect(calls.patch).toHaveLength(1));
    expect(calls.patch[0]?.path).toBe("/public-site/navigation/nav-1/");
    expect(calls.patch[0]?.body).toEqual({ is_visible: false });
    expect(await screen.findByText(t("websiteSettings.nav.hidden"))).toBeInTheDocument();

    // Ба поён — мубодилаи `order`-и ду ҳамсоя (ду PATCH) ва боркунии нав.
    state.nav = [
      { ...first, order: 2 },
      { ...second, order: 1 },
    ];
    await user.click(
      screen.getByRole("button", { name: `${t("websiteSettings.nav.moveDown")}: Асосӣ` })
    );
    await waitFor(() => expect(calls.patch).toHaveLength(3));
    expect(calls.patch[1]?.path).toBe("/public-site/navigation/nav-1/");
    expect(calls.patch[1]?.body).toEqual({ order: 2 });
    expect(calls.patch[2]?.path).toBe("/public-site/navigation/nav-2/");
    expect(calls.patch[2]?.body).toEqual({ order: 1 });

    // Пас аз боркунии нав банди «Тамос» аввалин аст.
    const items = await screen.findAllByRole("listitem");
    expect(items[0]?.textContent ?? "").toContain("Тамос");
  });
});

describe("WebsiteSettingsPage — logo", () => {
  it("uploads a logo through the injected pipeline and saves its id", async () => {
    const user = userEvent.setup();
    const state: StubState = { settings: makeSettings(), domains: [], nav: [] };
    const calls = setup({
      ...baseRoutes(state),
      patch: (path) =>
        path === "/public-site/settings/"
          ? Promise.resolve(makeSettings({ logo: "file-9", row_version: 4 }))
          : undefined,
    });
    const uploadLogo = vi.fn(() => Promise.resolve({ id: "file-9" }));

    renderWithLocale(<WebsiteSettingsPage uploadLogo={uploadLogo} />);

    const fileInput = await screen.findByLabelText(t("websiteSettings.logoUpload"));
    await user.upload(fileInput, new File(["logo"], "logo.png", { type: "image/png" }));

    await waitFor(() => expect(uploadLogo).toHaveBeenCalledTimes(1));
    // Ба ҷои UUID-и хушк — ҳолати фаҳмо; нигоҳдорӣ бо «Нигоҳ доштан» меравад.
    expect(await screen.findByText(t("websiteSettings.logoReady"))).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: t("common.save") }));
    await waitFor(() => expect(calls.patch).toHaveLength(1));
    expect(calls.patch[0]?.body).toMatchObject({ logo: "file-9" });
  });
});
