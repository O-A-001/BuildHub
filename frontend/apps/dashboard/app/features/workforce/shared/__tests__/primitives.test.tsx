// Тестҳои кирпичҳои муштараки workforce: MaskedField (PII) ва
// харитаи калиди хатоҳо.

import React from "react";
import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { apiError } from "../../people/__tests__/_support";
import { MaskedField, minutesText } from "../primitives";
import { workforceErrorKey } from "../errors";

const t = (key: string): string => translate("tg", key);

describe("MaskedField", () => {
  it("қимати маскшудаи сервер: думча + нишонаи НАМОЁНи «Пинҳон» + шарҳ", () => {
    renderWithLocale(<MaskedField value="****4567" canView={false} />);

    expect(screen.getByText("****4567")).toBeInTheDocument();
    expect(screen.getByText(t("workforce.common.masked"))).toBeInTheDocument();
    expect(screen.getByTitle(t("workforce.common.maskedHint"))).toBeInTheDocument();
  });

  it("ҳатто бо canView қимати МАСКШУДА ҳамчун маҳдудият нишон дода мешавад", () => {
    // Сервер маск кардааст — яъне иҷозати воқеӣ набуд; UI инро пинҳон намекунад.
    renderWithLocale(<MaskedField value="****4567" canView />);

    expect(screen.getByText(t("workforce.common.masked"))).toBeInTheDocument();
  });

  it("қимати кушода бо canView бе нишона меояд", () => {
    renderWithLocale(<MaskedField value="+992901112233" canView />);

    expect(screen.getByText("+992901112233")).toBeInTheDocument();
    expect(screen.queryByText(t("workforce.common.masked"))).toBeNull();
  });

  it("қимати холӣ fallback мешавад", () => {
    renderWithLocale(<MaskedField value="" canView={false} />);

    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText(t("workforce.common.masked"))).toBeNull();
  });
});

describe("workforceErrorKey", () => {
  it("коди домен калиди худро мегирад", () => {
    expect(workforceErrorKey(apiError(409, "team_member_duplicate"))).toBe(
      "workforce.errors.team_member_duplicate"
    );
  });

  it("коди ношинос ба статуси HTTP меафтад", () => {
    expect(workforceErrorKey(apiError(403, "some_new_code"))).toBe(
      "workforce.errors.permission_denied"
    );
    expect(workforceErrorKey(apiError(404, "another_code"))).toBe(
      "workforce.errors.not_found"
    );
  });

  it("коди транспортии маълум калиди мустақим дорад", () => {
    expect(workforceErrorKey(apiError(409, "stale_version"))).toBe(
      "workforce.errors.stale_version"
    );
  });
});

describe("minutesText", () => {
  it("дақиқаҳои серверро ФОРМАТ мекунад, ҳисоб намекунад", () => {
    expect(minutesText(0)).toBe("0m");
    expect(minutesText(45)).toBe("45m");
    expect(minutesText(125)).toBe("2h 05m");
    expect(minutesText(null)).toBe("—");
  });
});
