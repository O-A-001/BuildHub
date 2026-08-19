// Ҳолати холии workspace-и INSIGHTS: паритет бо `shared`-и умумӣ ва
// `operations`.
//
// Чаро ин тест ҳаст: ҳарду нусхаи дигари `WorkforceEmptyState`
// (`features/workforce/shared/primitives.tsx` ва
// `features/workforce/operations/primitives.tsx`) prop-и `variant`
// (`"empty" | "noResults"`) доранд, вале нусхаи `insights` НАДОШТ. Дар натиҷа
// саҳифаҳои insights ҳангоми филтри бенатиҷа ҳамон матни «ҳанӯз сатре нест»-ро
// нишон медоданд — корбар намефаҳмид, ки айб дар ФИЛТР аст.

import React from "react";
import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { WorkforceEmptyState } from "../shared/primitives";

const t = (key: string): string => translate("tg", key);

describe("WorkforceEmptyState-и insights", () => {
  it("бе variant — матни «ҳанӯз холӣ»", () => {
    renderWithLocale(<WorkforceEmptyState />);

    expect(screen.getByText(t("workforce.common.empty"))).toBeTruthy();
    expect(screen.getByText(t("workforce.common.emptyHint"))).toBeTruthy();
  });

  it("variant=noResults — матни «филтр чизе нагузошт»", () => {
    renderWithLocale(<WorkforceEmptyState variant="noResults" />);

    expect(screen.getByText(t("workforce.common.noResults"))).toBeTruthy();
    expect(screen.getByText(t("workforce.common.noResultsHint"))).toBeTruthy();
    // Матни ҳолати «ҳанӯз холӣ» набояд бошад — маҳз ҳамин омехтагӣ айб буд.
    expect(screen.queryByText(t("workforce.common.empty"))).toBeNull();
  });

  it("title/hint-и ошкор аз variant болотар аст", () => {
    renderWithLocale(<WorkforceEmptyState variant="noResults" title="Сарлавҳа" hint="Ишора" />);

    expect(screen.getByText("Сарлавҳа")).toBeTruthy();
    expect(screen.getByText("Ишора")).toBeTruthy();
    expect(screen.queryByText(t("workforce.common.noResults"))).toBeNull();
  });
});
