// Тестҳои кирпичҳои муштараки платформаи SaaS.
//
// Се фарзияи асосӣ ин ҷо санҷида мешаванд:
//   1. §28 — ранг ҳеҷ гоҳ ягона ҳомили маъно нест: ҳар оҳанг матни худро дар
//      DOM дорад;
//   2. §127 — коди хоми backend ба экран намебарояд;
//   3. ҳисобкунаки истифода қарордоди пурраи ARIA-и `progressbar`-ро иҷро
//      мекунад ва «бемаҳдудият»-ро ҳамчун ҲОЛАТИ АЛОҲИДА мешиносад.

import React from "react";
import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { SaasErrorState, SaasStatusBadge, UsageMeter } from "../primitives";
import { planLimitDetails } from "../errors";
import { planLimitError } from "./_support";

const t = (key: string): string => translate("tg", key);

describe("UsageMeter", () => {
  it("қарордоди пурраи `progressbar`-ро иҷро мекунад", () => {
    renderWithLocale(<UsageMeter metric="users" used={8} limit={10} />);

    const meter = screen.getByRole("progressbar");
    expect(meter).toHaveAttribute("aria-valuenow", "8");
    expect(meter).toHaveAttribute("aria-valuemin", "0");
    // `aria-valuemax` ҳудуди ВОҚЕӢ аст (10), на 100: «8 аз 10» аз «80%»
    // барои корбари экранхон фаҳмотар аст.
    expect(meter).toHaveAttribute("aria-valuemax", "10");
    expect(meter).toHaveAttribute("aria-valuetext", `8 ${t("saas.usage.of")} 10`);
    expect(meter).toHaveAccessibleName(t("saas.limits.users.name"));
  });

  it("матн ҲАМЕША дар DOM аст — на танҳо дар атрибути ARIA (§28)", () => {
    renderWithLocale(<UsageMeter metric="projects" used={3} limit={10} />);

    expect(screen.getByText(`3 ${t("saas.usage.of")} 10`)).toBeInTheDocument();
    expect(screen.getByText(t("saas.limits.projects.name"))).toBeInTheDocument();
  });

  it("`limit=null` -> «бемаҳдудият» ва навори пур НАШУДА", () => {
    renderWithLocale(<UsageMeter metric="api_requests_month" used={12345} limit={null} />);

    const meter = screen.getByRole("progressbar");
    // Бе ҳудуд «то куҷо» ҷавоб надорад — адади сохта гузошта намешавад.
    expect(meter).not.toHaveAttribute("aria-valuemax");
    expect(meter).toHaveAttribute("aria-valuenow", "12345");
    expect(meter.getAttribute("aria-valuetext")).toContain(t("saas.usage.unlimited"));
    // Матн дар DOM аст, на танҳо дар ARIA.
    expect(screen.getByText(new RegExp(t("saas.usage.unlimited")))).toBeInTheDocument();
    expect(screen.getByTestId("saas-usage-fill")).toHaveStyle({ width: "0%" });
  });

  /**
   * *** ҲУДУДИ `0` — ҲОЛАТИ СЕЮМ, НА НУСХАИ «БЕМАҲДУДИЯТ» (P1-1) ***
   * Плани `starter` `custom_domains: 0` дорад ва он маънои «тамоман манъ»
   * дорад. То ин ислоҳ саҳифаи `/settings/usage` менавишт «Домейнҳои худӣ 3
   * · Бемаҳдудият», дар ҳоле ки API `over_limit: true` медод — яъне UI ба
   * корбар маҳз баръакси ҳақиқатро мегуфт.
   */
  it("`limit=0` -> «манъ», навори ПУР — на «бемаҳдудият»", () => {
    renderWithLocale(<UsageMeter metric="custom_domains" used={3} limit={0} />);

    const meter = screen.getByRole("progressbar");
    expect(meter.getAttribute("aria-valuetext")).not.toContain(t("saas.usage.unlimited"));
    expect(meter.getAttribute("aria-valuetext")).toContain(t("saas.usage.forbidden"));
    // Ҳудуд ВОҚЕӢ аст (`0`) — бар хилофи бемаҳдудият, «то куҷо» ҷавоб дорад.
    expect(meter).toHaveAttribute("aria-valuemax", "0");
    expect(screen.getByText(new RegExp(t("saas.usage.forbidden")))).toBeInTheDocument();
    // `usageTone(100) === "danger"` — ҳуқуқ нест ва ин бояд СУРХ бошад.
    expect(meter.parentElement).toHaveAttribute("data-tone", "danger");
    expect(screen.getByTestId("saas-usage-fill")).toHaveStyle({ width: "100%" });
  });

  it("оҳанг аз рӯи фоиз ҳисоб мешавад: <80% neutral, 80–99% warning, ≥100% danger", () => {
    const { unmount: unmountLow } = renderWithLocale(
      <UsageMeter metric="users" used={5} limit={10} />
    );
    expect(screen.getByRole("progressbar").parentElement).toHaveAttribute("data-tone", "neutral");
    expect(screen.queryByText(t("saas.usage.nearLimit"))).toBeNull();
    unmountLow();

    const { unmount: unmountWarn } = renderWithLocale(
      <UsageMeter metric="users" used={8} limit={10} />
    );
    expect(screen.getByRole("progressbar").parentElement).toHaveAttribute("data-tone", "warning");
    expect(screen.getByText(t("saas.usage.nearLimit"))).toBeInTheDocument();
    unmountWarn();

    renderWithLocale(<UsageMeter metric="users" used={10} limit={10} />);
    expect(screen.getByRole("progressbar").parentElement).toHaveAttribute("data-tone", "danger");
    // 100% ҳам оҳанг ва ҳам МАТНи ошкоро дорад.
    expect(screen.getByText(t("saas.usage.overLimit"))).toBeInTheDocument();
  });

  it("аз 100% гузаштан навори буридашуда, вале рақами ВОҚЕӢ медиҳад", () => {
    renderWithLocale(<UsageMeter metric="users" used={12} limit={10} />);

    expect(screen.getByTestId("saas-usage-fill")).toHaveStyle({ width: "100%" });
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "12");
    expect(screen.getByText(`12 ${t("saas.usage.of")} 10`)).toBeInTheDocument();
  });

  it("метрикаи НОШИНОС коди хом нишон намедиҳад (§127)", () => {
    renderWithLocale(<UsageMeter metric="quantum_bits" used={1} limit={2} />);

    expect(screen.getByText(t("saas.usage.unknownMetric"))).toBeInTheDocument();
    expect(screen.queryByText("quantum_bits")).toBeNull();
    expect(screen.queryByText("saas.limits.quantum_bits.name")).toBeNull();
  });

  it("формати додашуда ҳам ба матн ва ҳам ба `aria-valuetext` меафтад", () => {
    renderWithLocale(
      <UsageMeter
        metric="storage_bytes"
        used={2}
        limit={10}
        formatValue={(value) => `${value} ${t("saas.unit.gb")}`}
      />
    );

    const expected = `2 ${t("saas.unit.gb")} ${t("saas.usage.of")} 10 ${t("saas.unit.gb")}`;
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", expected);
    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});

describe("SaasStatusBadge", () => {
  it("ҳолати шиносро бо матн ва оҳанги худ медиҳад", () => {
    renderWithLocale(<SaasStatusBadge code="grace_period" />);

    const badge = screen.getByText(t("saas.subscriptionStatus.grace_period"));
    expect(badge.parentElement).toHaveAttribute("data-tone", "warning");
  });

  it("коди НОШИНОС -> оҳанги `neutral` ва матни fallback", () => {
    renderWithLocale(<SaasStatusBadge code="paused_by_robot" />);

    const badge = screen.getByText(t("saas.common.unknown"));
    expect(badge.parentElement).toHaveAttribute("data-tone", "neutral");
    // Коди хом танҳо дар `data-code` мемонад — он барои devtools аст.
    expect(badge.parentElement).toHaveAttribute("data-code", "paused_by_robot");
    expect(screen.queryByText("paused_by_robot")).toBeNull();
  });

  it("матн ҳамеша render мешавад, ҳатто бе нуқтаи ранга", () => {
    renderWithLocale(<SaasStatusBadge code="active" withDot={false} />);
    expect(screen.getByText(t("saas.subscriptionStatus.active"))).toBeInTheDocument();
  });
});

describe("SaasErrorState", () => {
  it("variant `plan_limit` рақамҳои `details`-ро ва тугмаи такмилро медиҳад", () => {
    const error = planLimitError({ resource: "users", current: 50, limit: 50 });
    const details = planLimitDetails(error);
    expect(details).not.toBeNull();

    renderWithLocale(
      <SaasErrorState
        variant="plan_limit"
        planLimit={details}
        message={t("saas.errors.plan_limit_reached")}
        onUpgrade={() => undefined}
      />
    );

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(t("saas.usage.overLimit"))).toBeInTheDocument();
    expect(within(alert).getByText(t("saas.errors.plan_limit_reached"))).toBeInTheDocument();

    // Рақамҳо аз СЕРВЕР меоянд ва бо номи тарҷумашудаи метрика меистанд.
    const limitLine = within(alert).getByTestId("saas-plan-limit");
    expect(limitLine).toHaveTextContent(t("saas.limits.users.name"));
    expect(limitLine).toHaveTextContent(`50 ${t("saas.usage.of")} 50`);

    expect(
      within(alert).getByRole("button", { name: t("saas.common.action.upgrade") })
    ).toBeInTheDocument();
  });

  it("бе `details` рақами тахминӣ намесозад", () => {
    renderWithLocale(<SaasErrorState variant="plan_limit" onUpgrade={() => undefined} />);
    expect(screen.queryByTestId("saas-plan-limit")).toBeNull();
  });

  it("variant `feature_locked` паёми фаҳмо медиҳад, на коди хом", () => {
    renderWithLocale(<SaasErrorState variant="feature_locked" onUpgrade={() => undefined} />);

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(t("saas.errors.feature_not_available"))).toBeInTheDocument();
    expect(alert).toHaveAttribute("data-variant", "feature_locked");
    expect(screen.queryByText("feature_not_available")).toBeNull();
    expect(
      within(alert).getByRole("button", { name: t("saas.common.action.upgrade") })
    ).toBeInTheDocument();
  });

  it("variant `forbidden` рамзи иҷозат ва `request_id`-ро НИШОН медиҳад", () => {
    renderWithLocale(
      <SaasErrorState
        variant="forbidden"
        requiredPermission="billing.view"
        requestId="req-42"
        message={t("saas.errors.permission_denied")}
      />
    );

    expect(screen.getByText("billing.view")).toBeInTheDocument();
    expect(screen.getByText("req-42")).toBeInTheDocument();
  });

  it("дар ҳудуди план тугмаи «Такрор» ҳатмӣ нест", () => {
    // Такрор ҳамон 409-ро медод — ягона роҳи ҳал такмили план аст.
    renderWithLocale(<SaasErrorState variant="plan_limit" onUpgrade={() => undefined} />);
    expect(screen.queryByRole("button", { name: t("saas.common.action.retry") })).toBeNull();
  });
});
