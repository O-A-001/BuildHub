// Тестҳои хати пешрафт, фосилаи санаҳо ва ҷамъбасти аудит.
//
// ФАРЗИЯҲОИ АСОСӢ:
//   * фоиз ҳеҷ гоҳ ба `number` табдил намеёбад — `Decimal`-и backend САТР
//     мемонад (вагарна «33.33» ба 33.329999… мешавад);
//   * пешрафт `role="progressbar"` бо `aria-valuetext` дорад (§28);
//   * ҳисоби рӯзҳо ба МИНТАҚАИ ВАҚТ вобаста нест — маҳз ин камбудӣ дар CI-и
//     Phase 3 тестҳои тақвимро сурх карда буд.

import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ConstructionAuditSummary } from "../components/ConstructionAuditSummary";
import {
  ConstructionDateRange,
  computeDelay,
  dayDiff,
  isoDateToDayNumber,
  localToday,
} from "../components/ConstructionDateRange";
import {
  ConstructionProgressBar,
  clampPercent,
  formatPercentText,
  parseProgressPercent,
} from "../components/ConstructionProgressBar";

const t = (key: string): string => translate("tg", key);

describe("ConstructionProgressBar", () => {
  it("`role=\"progressbar\"` бо ARIA-и пурра", () => {
    renderWithLocale(<ConstructionProgressBar value="45.50" label="Пешрафт" />);
    const bar = screen.getByRole("progressbar", { name: "Пешрафт" });
    expect(bar).toHaveAttribute("aria-valuenow", "45.5");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuetext", "45.50%");
  });

  // *** ФОИЗ САТР МЕМОНАД ***
  it("матн айнан аз сатри backend меояд — бе табдил ба `number`", () => {
    renderWithLocale(<ConstructionProgressBar value="33.33" label="Пешрафт" />);
    expect(screen.getByText("33.33%")).toBeInTheDocument();
    expect(screen.queryByText(/33\.329/)).not.toBeInTheDocument();
  });

  it("`showValue={false}` матнро ТАНҲО визуалӣ пинҳон мекунад", () => {
    renderWithLocale(<ConstructionProgressBar value="10.00" label="Пешрафт" showValue={false} />);
    // Матн дар a11y tree МЕМОНАД.
    expect(screen.getByText("10.00%")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "10.00%");
  });

  it("қимати НОМАЪЛУМ `aria-valuenow` намегирад", () => {
    renderWithLocale(<ConstructionProgressBar value={null} label="Пешрафт" />);
    const bar = screen.getByRole("progressbar");
    expect(bar).not.toHaveAttribute("aria-valuenow");
    expect(bar).toHaveAttribute("aria-valuetext", t("construction.common.unknown"));
  });

  it("бари хат бурида мешавад, вале матн бетағйир мемонад", () => {
    renderWithLocale(<ConstructionProgressBar value="140" label="Пешрафт" />);
    expect(screen.getByTestId("construction-progress-fill")).toHaveStyle({ width: "100%" });
    // Қимати аслӣ пинҳон намешавад — вагарна хатои маълумот ноаён мемонд.
    expect(screen.getByText("140%")).toBeInTheDocument();
  });

  it("нишонаи НАҚША `aria-hidden` аст, вале матни он барои screen reader ҳаст", () => {
    renderWithLocale(<ConstructionProgressBar value="20" planned="60" label="Пешрафт" />);
    expect(screen.getByTestId("construction-progress-planned")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    expect(
      screen.getByText(`${t("construction.common.plannedProgress")}: 60%`)
    ).toBeInTheDocument();
  });

  it("функсияҳои соф", () => {
    expect(parseProgressPercent("12.5")).toBe(12.5);
    expect(parseProgressPercent("")).toBeNull();
    expect(parseProgressPercent(null)).toBeNull();
    expect(parseProgressPercent("abc")).toBeNull();
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(500)).toBe(100);
    expect(formatPercentText("0.00")).toBe("0.00%");
    expect(formatPercentText(50)).toBe("50%");
    expect(formatPercentText(null)).toBe("");
  });
});

describe("ҳисоби санаҳо (бе минтақаи вақт)", () => {
  it("`isoDateToDayNumber` санаи нодурустро рад мекунад", () => {
    expect(isoDateToDayNumber("2026-08-14")).toBe(isoDateToDayNumber("2026-08-14"));
    expect(isoDateToDayNumber("2026-02-31")).toBeNull();
    expect(isoDateToDayNumber("14.08.2026")).toBeNull();
    expect(isoDateToDayNumber(null)).toBeNull();
  });

  it("`dayDiff` фарқи дақиқи рӯзҳоро медиҳад", () => {
    expect(dayDiff("2026-08-01", "2026-08-14")).toBe(13);
    expect(dayDiff("2026-08-14", "2026-08-01")).toBe(-13);
    // Гузариши сол ва моҳи кабиса.
    expect(dayDiff("2024-02-28", "2024-03-01")).toBe(2);
    expect(dayDiff("2026-12-31", "2027-01-01")).toBe(1);
  });

  it("`computeDelay`: кор ТАМОМ шуд -> воқеият бо нақша муқоиса мешавад", () => {
    expect(computeDelay("2026-08-10", "2026-08-15", "2026-09-01")).toEqual({
      state: "late",
      days: 5,
    });
    expect(computeDelay("2026-08-10", "2026-08-05", "2026-09-01")).toEqual({
      state: "early",
      days: 5,
    });
    expect(computeDelay("2026-08-10", "2026-08-10", "2026-09-01")).toEqual({
      state: "onTime",
      days: 0,
    });
  });

  it("`computeDelay`: кор ДАВОМ дорад -> «пешдастӣ» эълон намешавад", () => {
    // Мӯҳлат гузашт — таъхир.
    expect(computeDelay("2026-08-10", null, "2026-08-14")).toEqual({ state: "late", days: 4 });
    // Мӯҳлат ҳанӯз нарасид — «дар вақт», НА «пешдастӣ»: кор ҳатто оғоз
    // нашудааст ва «5 рӯз пеш» гумроҳкунанда мебуд.
    expect(computeDelay("2026-08-10", null, "2026-08-05")).toEqual({ state: "onTime", days: 0 });
  });

  it("бе санаи нақшавӣ ҳолат `unknown` аст", () => {
    expect(computeDelay(null, "2026-08-10", "2026-08-14").state).toBe("unknown");
  });

  it("`localToday` санаи МАҲАЛЛИРО медиҳад", () => {
    expect(localToday(new Date(2026, 7, 3, 23, 30))).toBe("2026-08-03");
    expect(localToday(new Date(2026, 0, 1, 0, 5))).toBe("2026-01-01");
  });
});

describe("ConstructionDateRange", () => {
  it("санаҳо `<time dateTime>`-и мошинхон доранд", () => {
    const { container } = renderWithLocale(
      <ConstructionDateRange
        plannedStart="2026-08-01"
        plannedEnd="2026-08-10"
        actualStart="2026-08-02"
        actualEnd="2026-08-15"
        today="2026-09-01"
      />
    );
    const times = [...container.querySelectorAll("time")].map((node) =>
      node.getAttribute("dateTime")
    );
    expect(times).toEqual(["2026-08-01", "2026-08-10", "2026-08-02", "2026-08-15"]);
  });

  it("таъхир МАТН аст, на танҳо ранг", () => {
    renderWithLocale(
      <ConstructionDateRange plannedEnd="2026-08-10" actualEnd="2026-08-15" today="2026-09-01" />
    );
    const delay = screen.getByTestId("construction-date-delay");
    expect(delay.textContent).toContain("5");
    expect(delay.textContent).toContain(t("construction.common.delay"));
  });

  it("санаи набуда бо аломати ошкоро иваз мешавад", () => {
    renderWithLocale(<ConstructionDateRange plannedStart="2026-08-01" today="2026-08-01" />);
    expect(screen.getAllByText(t("construction.common.noDate")).length).toBeGreaterThan(0);
  });

  it("`showActual={false}` танҳо сатри нақшаро мемонад", () => {
    const { container } = renderWithLocale(
      <ConstructionDateRange
        plannedStart="2026-08-01"
        plannedEnd="2026-08-10"
        actualStart="2026-08-02"
        showActual={false}
        showDelay={false}
        today="2026-08-05"
      />
    );
    expect(container.querySelectorAll("time")).toHaveLength(2);
  });
});

describe("ConstructionAuditSummary", () => {
  it("сохтан, навсозӣ ва версияро нишон медиҳад", () => {
    renderWithLocale(
      <ConstructionAuditSummary
        createdAt="2026-08-01T10:00:00Z"
        updatedAt="2026-08-02T10:00:00Z"
        createdByName="Раҳим Раҳимов"
        updatedByName="Салим Салимов"
        rowVersion={7}
      />
    );
    expect(screen.getByTestId("construction-audit-created").textContent).toContain(
      "Раҳим Раҳимов"
    );
    expect(screen.getByTestId("construction-audit-updated").textContent).toContain(
      "Салим Салимов"
    );
    // `row_version` намоён аст: ҳангоми 409 маҳз ҳамин рақам пурсида мешавад.
    expect(screen.getByTestId("construction-audit-version").textContent).toContain("7");
  });

  it("бе номи корбар «система» навишта мешавад, на сатри холӣ", () => {
    renderWithLocale(<ConstructionAuditSummary createdAt="2026-08-01T10:00:00Z" />);
    expect(screen.getByTestId("construction-audit-created").textContent).toContain(
      t("construction.audit.systemActor")
    );
  });

  it("бойгонӣ МАТНИ ошкоро мегирад, на танҳо сана", () => {
    renderWithLocale(
      <ConstructionAuditSummary rowVersion={1} archivedAt="2026-08-09T10:00:00Z" />
    );
    expect(screen.getByTestId("construction-audit-archived").textContent).toContain(
      t("construction.audit.archivedYes")
    );
  });

  it("сатри бойгонӣ бе `archivedAt` умуман нест", () => {
    renderWithLocale(<ConstructionAuditSummary rowVersion={1} />);
    expect(screen.queryByTestId("construction-audit-archived")).not.toBeInTheDocument();
  });

  it("`row_version`-и набуда сатри худро намесозад", () => {
    renderWithLocale(<ConstructionAuditSummary createdAt="2026-08-01T10:00:00Z" />);
    expect(screen.queryByTestId("construction-audit-version")).not.toBeInTheDocument();
  });
});
