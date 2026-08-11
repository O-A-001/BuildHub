// Тестҳои кирпичҳои муштараки модули роҳбарӣ: нишонаи ҳолат (§28/§127),
// нишонаи «навсозии охирин» (§98) ва харитаи калиди хатоҳо.

import React from "react";
import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ExecutiveStatusBadge, LastUpdatedBadge, relativeTimeText } from "../primitives";
import { RISK_TONES } from "../styles";
import { executiveErrorKey, isStaleVersionError } from "../errors";
import { apiError } from "./_support";

const t = (key: string): string => translate("tg", key);

describe("ExecutiveStatusBadge (§28 + §127)", () => {
  it("коди маълумро тарҷума мекунад ва оҳанги харитаро мегирад", () => {
    const { container } = renderWithLocale(
      <ExecutiveStatusBadge code="critical" namespace="executive.riskLevel" toneMap={RISK_TONES} />
    );

    expect(screen.getByText(t("executive.riskLevel.critical"))).toBeInTheDocument();
    expect(container.firstElementChild?.getAttribute("data-tone")).toBe("danger");
  });

  it("коди НОШИНОС ба оҳанги neutral ва матни fallback меафтад", () => {
    const { container } = renderWithLocale(
      <ExecutiveStatusBadge
        code="brand_new_level"
        namespace="executive.riskLevel"
        toneMap={RISK_TONES}
      />
    );

    // Саҳифа намешиканад ва калиди хом ба экран НАМЕРАСАД.
    expect(screen.getByText(t("executive.common.unknown"))).toBeInTheDocument();
    expect(screen.queryByText("executive.riskLevel.brand_new_level")).toBeNull();
    expect(container.firstElementChild?.getAttribute("data-tone")).toBe("neutral");
  });

  it("матн ҲАМЕША ҳаст — на танҳо нуқтаи ранга", () => {
    const { container } = renderWithLocale(
      <ExecutiveStatusBadge code="low" namespace="executive.riskLevel" toneMap={RISK_TONES} />
    );

    const dot = container.querySelector('[aria-hidden="true"]');
    expect(dot).not.toBeNull();
    // Нуқта аз дарахти дастрасӣ хориҷ аст, матн — не.
    expect(container.textContent).toBe(t("executive.riskLevel.low"));
  });

  it("матни ошкоро аз ҳама афзалтар аст", () => {
    renderWithLocale(<ExecutiveStatusBadge label="Матни худӣ" code="low" />);
    expect(screen.getByText("Матни худӣ")).toBeInTheDocument();
  });
});

describe("relativeTimeText (§98)", () => {
  const now = Date.parse("2026-08-11T12:00:00Z");

  it("камтар аз як дақиқа «ҳозиракак» аст", () => {
    expect(relativeTimeText(t, "2026-08-11T11:59:30Z", now)).toBe(t("executive.common.justNow"));
  });

  it("дақиқа, соат ва рӯзро аз ҷузъҳои тарҷумашуда месозад", () => {
    expect(relativeTimeText(t, "2026-08-11T11:55:00Z", now)).toBe(
      `5 ${t("executive.common.unit.minute")} ${t("executive.common.timeAgo")}`
    );
    expect(relativeTimeText(t, "2026-08-11T09:00:00Z", now)).toBe(
      `3 ${t("executive.common.unit.hour")} ${t("executive.common.timeAgo")}`
    );
    expect(relativeTimeText(t, "2026-08-09T12:00:00Z", now)).toBe(
      `2 ${t("executive.common.unit.day")} ${t("executive.common.timeAgo")}`
    );
  });

  it("вақти ОЯНДА (соати сервер пеш аст) «ҳозиракак» мешавад", () => {
    expect(relativeTimeText(t, "2026-08-11T12:05:00Z", now)).toBe(t("executive.common.justNow"));
  });

  it("санаи вайрон `null` бармегардонад", () => {
    expect(relativeTimeText(t, "не сана", now)).toBeNull();
  });
});

describe("LastUpdatedBadge", () => {
  it("матни «X дақиқа пеш»-ро бо сарлавҳаи худ нишон медиҳад", () => {
    renderWithLocale(
      <LastUpdatedBadge at="2026-08-11T11:45:00Z" now={Date.parse("2026-08-11T12:00:00Z")} />
    );

    const badge = screen.getByTestId("executive-last-updated");
    expect(badge.textContent).toBe(
      `${t("executive.common.lastUpdated")}: 15 ${t("executive.common.unit.minute")} ${t(
        "executive.common.timeAgo"
      )}`
    );
  });

  it("бе сана умуман render намешавад", () => {
    renderWithLocale(<LastUpdatedBadge at={null} now={Date.now()} />);
    expect(screen.queryByTestId("executive-last-updated")).toBeNull();
  });
});

describe("executiveErrorKey", () => {
  it("коди домен калиди худро мегирад", () => {
    expect(executiveErrorKey(apiError(404, "risk_not_found"))).toBe(
      "executive.errors.risk_not_found"
    );
    expect(executiveErrorKey(apiError(403, "executive_access_denied"))).toBe(
      "executive.errors.executive_access_denied"
    );
  });

  it("коди ношинос ба статуси HTTP меафтад", () => {
    expect(executiveErrorKey(apiError(403, "some_new_code"))).toBe(
      "executive.errors.permission_denied"
    );
    expect(executiveErrorKey(apiError(404, "another_code"))).toBe("executive.errors.not_found");
    expect(executiveErrorKey(apiError(429, "and_another"))).toBe("executive.errors.rate_limited");
  });

  it("коди транспортии маълум калиди мустақим дорад", () => {
    expect(executiveErrorKey(apiError(409, "stale_version"))).toBe(
      "executive.errors.stale_version"
    );
  });

  it("хатои ғайри-API ба `unknown` меафтад", () => {
    expect(executiveErrorKey(new TypeError("network down"))).toBe("executive.errors.unknown");
    expect(executiveErrorKey(null)).toBe("executive.errors.unknown");
  });
});

describe("isStaleVersionError", () => {
  it("ҳам коди умумӣ ва ҳам коди ДОМЕНИИ 409-ро мешиносад", () => {
    expect(isStaleVersionError(apiError(409, "stale_version"))).toBe(true);
    expect(isStaleVersionError(apiError(409, "executive_stale_version"))).toBe(true);
  });

  it("ихтилофи дигари 409-ро ихтилофи версия намешуморад", () => {
    expect(isStaleVersionError(apiError(409, "alert_already_resolved"))).toBe(false);
  });
});
