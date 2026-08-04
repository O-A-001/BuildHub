// Тестҳои нишонаҳои ҳолат ва афзалият.
//
// ФАРЗИЯҲОИ АСОСӢ (§28):
//   * ҲОЛАТ ҲЕҶ ГОҲ ТАНҲО БО РАНГ — матн ҳамеша дар DOM аст;
//   * коди НОШИНОСи backend саҳифаро намешиканад (оҳанги «neutral»);
//   * ҳеҷ enum ва ҳеҷ матни сахткодшуда — матн аз prop ё аз i18n меояд.

import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ConstructionPriorityBadge } from "../components/ConstructionPriorityBadge";
import { ConstructionStatusBadge } from "../components/ConstructionStatusBadge";
import {
  CONSTRUCTION_PRIORITY_TONES,
  CONSTRUCTION_STATUS_TONES,
  CONSTRUCTION_TONES,
  progressTone,
  toneFromMap,
} from "../styles";

const t = (key: string): string => translate("tg", key);

describe("ConstructionStatusBadge", () => {
  it("матни ТАЙЁРи `label`-ро афзалият медиҳад", () => {
    renderWithLocale(<ConstructionStatusBadge label="Дар ҷараён" code="in_progress" />);
    expect(screen.getByText("Дар ҷараён")).toBeInTheDocument();
  });

  it("бе `label` калиди `namespace.code`-ро мегирад", () => {
    renderWithLocale(<ConstructionStatusBadge code="in_progress" />);
    expect(screen.getByText(t("construction.status.in_progress"))).toBeInTheDocument();
  });

  it("`namespace`-и домен калиди дигар месозад — як код ду маъно дорад", () => {
    // `open` дар нуқс «кушода», дар ҷадвал маънои дигар дорад.
    renderWithLocale(<ConstructionStatusBadge code="open" namespace="construction.defectStatus" />);
    expect(screen.getByText(t("construction.defectStatus.open"))).toBeInTheDocument();
  });

  it("бе код ва бе матн — `unknown`, на сатри холӣ ва на коди хом", () => {
    renderWithLocale(<ConstructionStatusBadge />);
    expect(screen.getByText(t("construction.common.unknown"))).toBeInTheDocument();
  });

  // *** §28 ***
  it("МАТН ҳамеша ҳаст, нуқтаи ранга бошад `aria-hidden`", () => {
    const { container } = renderWithLocale(<ConstructionStatusBadge label="Тасдиқшуда" />);
    expect(screen.getByText("Тасдиқшуда")).toBeInTheDocument();
    const hidden = container.querySelectorAll('[aria-hidden="true"]');
    expect(hidden.length).toBe(1);
    // Матн дар унсури ПИНҲОН нест.
    expect(hidden[0]?.textContent).toBe("");
  });

  it("коди НОШИНОС ба оҳанги `neutral` меафтад ва хато намедиҳад", () => {
    renderWithLocale(<ConstructionStatusBadge label="X" code="some_future_status_2030" />);
    expect(screen.getByText("X").closest("span[data-tone]")).toHaveAttribute("data-tone", "neutral");
  });

  it("`tone`-и ошкоро харитаи пешфарзро бекор мекунад", () => {
    renderWithLocale(<ConstructionStatusBadge label="X" code="cancelled" tone="danger" />);
    expect(screen.getByText("X").closest("span[data-tone]")).toHaveAttribute("data-tone", "danger");
  });
});

describe("ConstructionPriorityBadge", () => {
  it("матн ва дараҷа ҳарду дар DOM ҳастанд", () => {
    renderWithLocale(<ConstructionPriorityBadge label="Таъҷилӣ" code="urgent" />);
    expect(screen.getByText("Таъҷилӣ")).toBeInTheDocument();
    // Дараҷа барои screen reader бо матн такрор мешавад — на танҳо се хат.
    expect(screen.getByText(`${t("construction.common.levelOf")} 3/3`)).toBeInTheDocument();
  });

  it("шкалаҳои ГУНОГУНи backend дар як харита бархӯрд намекунанд", () => {
    // `DefectPriority`: low/normal/high/urgent
    expect(toneFromMap(CONSTRUCTION_PRIORITY_TONES, "urgent")).toBe("danger");
    // `DefectSeverity`: low/medium/high/critical
    expect(toneFromMap(CONSTRUCTION_PRIORITY_TONES, "critical")).toBe("danger");
    // `ItemSeverity`: minor/major/critical
    expect(toneFromMap(CONSTRUCTION_PRIORITY_TONES, "minor")).toBe("muted");
    expect(toneFromMap(CONSTRUCTION_PRIORITY_TONES, "major")).toBe("warning");
  });

  it("бе код оҳанги `muted` мегирад (на `neutral`)", () => {
    renderWithLocale(<ConstructionPriorityBadge label="—" />);
    expect(screen.getByText("—").closest("span[data-tone]")).toHaveAttribute("data-tone", "muted");
  });

  it("`withLevel={false}` матни дараҷаро низ мебардорад", () => {
    renderWithLocale(<ConstructionPriorityBadge label="Паст" code="low" withLevel={false} />);
    expect(screen.getByText("Паст")).toBeInTheDocument();
    expect(screen.queryByText(/levelOf|Дараҷа/)).not.toBeInTheDocument();
  });
});

describe("харитаҳои оҳанг", () => {
  it("ҳар оҳанги харита дар палитра вуҷуд дорад", () => {
    for (const tone of Object.values(CONSTRUCTION_STATUS_TONES)) {
      expect(CONSTRUCTION_TONES[tone]).toBeDefined();
    }
    for (const tone of Object.values(CONSTRUCTION_PRIORITY_TONES)) {
      expect(CONSTRUCTION_TONES[tone]).toBeDefined();
    }
  });

  it("ҳолатҳои калидии ҳар домени сохтмон харита доранд", () => {
    // Танҳо намунаҳои муҳим — рӯйхати пурра дар backend аст ва рушд мекунад.
    const expected: Record<string, string> = {
      in_progress: "warning",
      blocked: "danger",
      completed: "success",
      verified: "success",
      failed: "danger",
      passed: "success",
      at_risk: "warning",
      missed: "danger",
      superseded: "muted",
    };
    for (const [code, tone] of Object.entries(expected)) {
      expect(CONSTRUCTION_STATUS_TONES[code], code).toBe(tone);
    }
  });

  it("`progressTone` ба фоиз вобаста аст ва қимати нодурустро рад мекунад", () => {
    expect(progressTone(0)).toBe("muted");
    expect(progressTone(10)).toBe("warning");
    expect(progressTone(60)).toBe("info");
    expect(progressTone(100)).toBe("success");
    expect(progressTone(Number.NaN)).toBe("muted");
  });
});
