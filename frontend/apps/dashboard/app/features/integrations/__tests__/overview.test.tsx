// Тестҳои саҳифаи ҶАМЪБАСТ ва дарвозаи ДОИРАИ калид (Phase 12, §W2-C/§W2-E).
//
// Ду даъвои асосӣ:
//
//   1. саҳифаи ҷамъбаст рақамҳоро аз `GET /overview/` мегирад ва ҲЕҶ ЯКЕРО аз
//      нав ҳисоб намекунад — `deliveries_24h.total` ба ҷамъи майдонҳои дигар
//      баробар НЕСТ ва «ислоҳи» он дар UI рақами дурӯғ месохт;
//   2. доираи `grantable: false` интихоб НАМЕШАВАД ва сабаб (кадом иҷозат
//      намерасад) дар назди он навишта мешавад — вагарна корбар тамоми формаро
//      пур мекард ва танҳо баъд `422`-ро мегирифт.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { IntegrationOverview } from "@buildhub/types";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import OverviewPage from "../../../(protected)/settings/integrations/page";
import ApiKeysPage from "../../../(protected)/settings/integrations/api-keys/page";
import {
  ALL_INTEGRATION_PERMISSIONS,
  makeApiKey,
  makeIntegrationsAuth,
  makeScopeCatalog,
  paginated,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

vi.mock("../../saas/shared/entitlements", () => ({
  useEntitlements: () => ({ hasFeature: () => true }),
}));

const t = (key: string): string => translate("tg", key);

beforeEach(() => {
  resetNavigation("/settings/integrations");
});

afterEach(() => {
  auth.state = null;
});

function makeOverview(overrides: Partial<IntegrationOverview> = {}): IntegrationOverview {
  return {
    api_keys: { total: 5, active: 3, revoked: 2, expiring_soon: 1 },
    webhooks: { total: 4, active: 2, paused: 1, disabled_by_failures: 1 },
    // `total` ҚАСДАН ба ҷамъи чор майдони дигар баробар НЕСТ: `dropped` сутун
    // надорад. Тест маҳз ҳамин ҳолатро мегирад.
    deliveries_24h: { total: 40, succeeded: 25, failed: 7, pending: 3, exhausted: 2 },
    deliveries_7d: [
      { date: "2026-08-08", succeeded: 4, failed: 0 },
      { date: "2026-08-09", succeeded: 6, failed: 1 },
      { date: "2026-08-10", succeeded: 5, failed: 0 },
      { date: "2026-08-11", succeeded: 3, failed: 2 },
      { date: "2026-08-12", succeeded: 7, failed: 1 },
      { date: "2026-08-13", succeeded: 9, failed: 3 },
      { date: "2026-08-14", succeeded: 2, failed: 0 },
    ],
    last_delivery_at: "2026-08-14T09:00:00Z",
    last_failure_at: "2026-08-13T22:10:00Z",
    attention: [],
    window_hours: 24,
    generated_at: "2026-08-14T09:05:00Z",
    ...overrides,
  };
}

function mountOverview(overview: IntegrationOverview = makeOverview()) {
  const get = vi.fn(async () => overview);
  auth.state = makeIntegrationsAuth({
    permissions: [...ALL_INTEGRATION_PERMISSIONS],
    integrations: { overview: { get } },
  });
  renderWithLocale(<OverviewPage />);
  return { get };
}

// =============================================================================
// 1. Ҷамъбаст
// =============================================================================

describe("integrations · саҳифаи ҷамъбаст", () => {
  it("рақамҳоро аз `GET /overview/` мегирад ва аз нав ҳисоб намекунад", async () => {
    const { get } = mountOverview();

    expect(await screen.findByTestId("bhin-stat-keys")).toHaveTextContent("3");
    expect(screen.getByTestId("bhin-stat-expiring")).toHaveTextContent("1");
    expect(screen.getByTestId("bhin-stat-endpoints")).toHaveTextContent("2");
    expect(screen.getByTestId("bhin-stat-succeeded")).toHaveTextContent("25");
    expect(screen.getByTestId("bhin-stat-failed")).toHaveTextContent("7");
    expect(screen.getByTestId("bhin-stat-pending")).toHaveTextContent("3");
    expect(screen.getByTestId("bhin-stat-disabled")).toHaveTextContent("1");

    // ЯК дархост барои тамоми саҳифа — на як дархост ба ҳар endpoint.
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("banner-и `disabled_by_failures`-ро дар боло нишон медиҳад", async () => {
    mountOverview();
    const banner = await screen.findByTestId("bhin-disabled-banner");
    expect(banner).toHaveAttribute("role", "alert");
    expect(banner).toHaveTextContent(t("integrations.webhooks.disabledTitle"));
  });

  it("бе endpoint-и хомӯшшуда banner намебарояд", async () => {
    mountOverview(
      makeOverview({ webhooks: { total: 2, active: 2, paused: 0, disabled_by_failures: 0 } })
    );
    await screen.findByTestId("bhin-stat-keys");
    expect(screen.queryByTestId("bhin-disabled-banner")).not.toBeInTheDocument();
  });

  it("диаграммаи 7 рӯз аз маълумоти СЕРВЕР сохта мешавад ва ҷадвал дорад", async () => {
    mountOverview();
    const chart = await screen.findByTestId("bhin-delivery-chart");

    for (const svg of chart.querySelectorAll("svg")) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg.querySelector("text")).toBeNull();
      expect(svg.getAttribute("viewBox")).toMatch(/^0 0 100 \d+$/);
    }

    const table = within(chart).getByRole("table", {
      name: t("integrations.deliveries.chartTableCaption"),
    });
    // Ҳафт рӯзи сервер + сатри сарлавҳа.
    expect(within(table).getAllByRole("row")).toHaveLength(8);
  });

  it("рӯйхати «диққат талаб мекунад» кодро ба матн табдил медиҳад", async () => {
    mountOverview(
      makeOverview({
        attention: [
          {
            code: "webhook_disabled_by_failures",
            severity: "critical",
            object_type: "WebhookEndpoint",
            object_id: "hook-1",
            object_label: "Системаи муҳосибӣ",
            context: { consecutive_failures: 20 },
          },
          {
            code: "api_key_expiring_soon",
            severity: "warning",
            object_type: "ApiKey",
            object_id: "key-1",
            object_label: "Интегратсияи анбор",
            context: { days_left: 3 },
          },
        ],
      })
    );

    const list = await screen.findByTestId("bhin-attention");
    expect(within(list).getByText(t("integrations.attention.webhook_disabled_by_failures"))).toBeInTheDocument();
    expect(within(list).getByText(t("integrations.attention.api_key_expiring_soon"))).toBeInTheDocument();
    // §28: сатҳи ҷиддият матни худро дорад, на танҳо ранг.
    expect(within(list).getByText(t("integrations.attentionSeverity.critical"))).toBeInTheDocument();
    // Рақамҳо аз `context`-и сервер, бе ҳисоби клиентӣ.
    expect(list.textContent ?? "").toContain("20");
    expect(list.textContent ?? "").toContain("3");
  });

  it("коди НОШИНОСИ `attention` саҳифаро намешиканад", async () => {
    mountOverview(
      makeOverview({
        attention: [
          {
            code: "some_future_problem",
            severity: "info",
            object_type: "WebhookEndpoint",
            object_id: "hook-9",
            object_label: "Endpoint-и нав",
            context: {},
          },
        ],
      })
    );

    const list = await screen.findByTestId("bhin-attention");
    expect(within(list).getByText(t("integrations.attention.unknown"))).toBeInTheDocument();
    // Номи объект ҳамоно дида мешавад — корбар медонад, сухан дар бораи чист.
    expect(within(list).getByText("Endpoint-и нав")).toBeInTheDocument();
    // Коди хом ба экран НАМЕБАРОЯД (§127).
    expect(list.textContent ?? "").not.toContain("some_future_problem");
  });

  it("рӯйхати холӣ ҳолати «ҳама чиз хуб»-ро медиҳад", async () => {
    mountOverview();
    expect(await screen.findByText(t("integrations.attention.empty"))).toBeInTheDocument();
  });
});

// =============================================================================
// 2. Дарвозаи ДОИРА (`grantable`)
// =============================================================================

describe("integrations · дарвозаи доираи калид", () => {
  async function openCreateForm() {
    const user = userEvent.setup();
    auth.state = makeIntegrationsAuth({
      permissions: [...ALL_INTEGRATION_PERMISSIONS],
      integrations: {
        apiKeys: {
          scopes: async () => makeScopeCatalog(),
          list: async () => paginated([makeApiKey()]),
        },
      },
    });
    resetNavigation("/settings/integrations/api-keys");
    renderWithLocale(<ApiKeysPage />);
    await user.click(await screen.findByRole("button", { name: t("integrations.apiKeys.create") }));
    await screen.findByTestId("bhin-scope-picker");
    return user;
  }

  it("доираи `grantable: false` интихоб НАМЕШАВАД", async () => {
    await openCreateForm();

    const blocked = screen.getByLabelText(/webhooks\.manage/);
    expect(blocked).toBeDisabled();

    // Доираи додашаванда бошад фаъол мемонад.
    expect(screen.getByLabelText(/crm\.read/)).toBeEnabled();
  });

  it("сабаби дақиқ — кадом иҷозат намерасад — навишта мешавад", async () => {
    await openCreateForm();

    const picker = screen.getByTestId("bhin-scope-picker");
    const reason = within(picker).getByText(
      new RegExp(t("integrations.apiKeys.missingPermissions"))
    );
    expect(reason).toBeInTheDocument();
    expect(reason.textContent ?? "").toContain("integration.manage_webhooks");

    // §28: хокистарӣ ягона аломат нест — тамғаи МАТНӢ низ ҳаст.
    expect(within(picker).getByText(t("integrations.apiKeys.notGrantable"))).toBeInTheDocument();
    expect(
      within(picker).getByText(t("integrations.apiKeys.notGrantableHint"))
    ).toBeInTheDocument();
  });

  it("доираи `write` тамғаи ҷудогона мегирад", async () => {
    await openCreateForm();
    const picker = screen.getByTestId("bhin-scope-picker");
    const writeBadges = within(picker).getAllByText(t("integrations.apiKeys.writeBadge"));
    // Дар каталоги санҷишӣ ду доираи `write` ҳаст.
    expect(writeBadges).toHaveLength(2);
  });

  it("интихоби доираи `write` огоҳии ошкор медиҳад", async () => {
    const user = await openCreateForm();
    await user.click(screen.getByLabelText(/crm\.write/));
    expect(screen.getByText(t("integrations.apiKeys.writeWarning"))).toBeInTheDocument();
  });
});
