// Тестҳои интихобгарони ҷойгиршавӣ ва иҷрокунанда.
//
// ФАРЗИЯҲОИ АСОСӢ:
//   * ҳар майдон `aria-describedby` барои хато дорад (§28);
//   * ҳангоми набор шудани рӯйхат (403) майдон ПИНҲОН намешавад ва саҳифа
//     НАМЕШИКАНАД — майдони матнии идентификатор пайдо мешавад (дарси
//     `CrmReferencePicker`);
//   * локатори тест дар ҲАР ДУ шоха якхела мемонад — вагарна тест ба иҷозати
//     корбар вобаста мешуд.

import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  ConstructionAssigneePicker,
  assigneeRoleLabel,
  parseManualIds,
} from "../components/ConstructionAssigneePicker";
import { ConstructionLocationPicker } from "../components/ConstructionLocationPicker";
import type { ConstructionLocationOption, ConstructionUserOption } from "../contracts";

const t = (key: string): string => translate("tg", key);

const LOCATIONS: ConstructionLocationOption[] = [
  { id: "loc-1", kind: "building", label: "Бинои А", zone: "" },
  { id: "loc-2", kind: "floor", label: "Бинои А, ошёнаи 3", zone: "" },
  { id: "loc-3", kind: "floor", label: "Бинои А, ошёнаи 4", zone: "" },
  { id: "loc-4", kind: "zone", label: "Фундамент", zone: "foundation" },
];

const USERS: ConstructionUserOption[] = [
  { id: "u-1", name: "Раҳим Раҳимов", role: "foreman" },
  { id: "u-2", name: "Салим Салимов" },
  { id: "u-3", name: "Ҷамол Ҷамолов" },
];

describe("ConstructionLocationPicker", () => {
  it("рӯйхатро ҳамчун `<select>` месозад", () => {
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={vi.fn()} options={LOCATIONS} />
    );
    const select = screen.getByTestId("construction-location-picker");
    expect(select.tagName).toBe("SELECT");
    expect(screen.getByRole("option", { name: "Бинои А, ошёнаи 3" })).toBeInTheDocument();
  });

  it("интихобро ба волид мефиристад", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={onChange} options={LOCATIONS} />
    );
    await user.selectOptions(screen.getByTestId("construction-location-picker"), "loc-2");
    expect(onChange).toHaveBeenCalledWith("loc-2");
  });

  it("филтри навъ рӯйхатро кӯтоҳ мекунад", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={vi.fn()} options={LOCATIONS} />
    );
    await user.selectOptions(screen.getByLabelText(t("construction.location.kind")), "floor");

    expect(screen.getByRole("option", { name: "Бинои А, ошёнаи 3" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Бинои А" })).not.toBeInTheDocument();
  });

  // *** ХОМӮШОНА ИВАЗ ШУДАНИ ИНТИХОБ МАНЪ АСТ ***
  it("қимати интихобшуда ҳатто берун аз филтр дар рӯйхат мемонад", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <ConstructionLocationPicker value="loc-1" onChange={vi.fn()} options={LOCATIONS} />
    );
    await user.selectOptions(screen.getByLabelText(t("construction.location.kind")), "floor");

    // «Бинои А» навъи `building` дорад ва аз филтр берун аст, вале ҳамчун
    // қимати ҶОРӢ бармегардад — вагарна `<select>` ба варианти аввал мепарид.
    expect(screen.getByRole("option", { name: "Бинои А" })).toBeInTheDocument();
    expect(screen.getByTestId("construction-location-picker")).toHaveValue("loc-1");
  });

  // *** ДЕГРАДАТСИЯИ БОЭЪТИМОД ***
  it("ҳангоми 403 ба майдони матнӣ мегузарад ва ҲАМОН локатор мемонад", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={onChange} options={[]} loadFailed />
    );
    const input = screen.getByTestId("construction-location-picker");
    expect(input.tagName).toBe("INPUT");

    await user.type(input, "loc-9");
    expect(onChange).toHaveBeenCalled();

    // Тавзеҳи ошкоро — корбар набояд ҳайрон монад.
    expect(screen.getByText(new RegExp(t("construction.location.manualHint")))).toBeInTheDocument();
  });

  it("филтри навъ ҳангоми 403 умуман нест", () => {
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={vi.fn()} options={LOCATIONS} loadFailed />
    );
    expect(screen.queryByLabelText(t("construction.location.kind"))).not.toBeInTheDocument();
  });

  // *** §28 ***
  it("хатои сервер бо `aria-describedby` ва `aria-invalid` пайваст мешавад", () => {
    renderWithLocale(
      <ConstructionLocationPicker
        value=""
        onChange={vi.fn()}
        options={LOCATIONS}
        error="Ҷойгиршавӣ ба ин лоиҳа тааллуқ надорад."
      />
    );
    const select = screen.getByTestId("construction-location-picker");
    expect(select).toHaveAttribute("aria-invalid", "true");

    const describedBy = select.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const message = document.getElementById(describedBy ?? "");
    expect(message?.textContent).toBe("Ҷойгиршавӣ ба ин лоиҳа тааллуқ надорад.");
    expect(message).toHaveAttribute("role", "alert");
  });

  it("майдони ҲАТМӢ `aria-required` мегирад", () => {
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={vi.fn()} options={LOCATIONS} required />
    );
    expect(screen.getByTestId("construction-location-picker")).toHaveAttribute(
      "aria-required",
      "true"
    );
  });

  it("ҳангоми боркунӣ баста мешавад ва матни боркуниро нишон медиҳад", () => {
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={vi.fn()} options={[]} loading />
    );
    const select = screen.getByTestId("construction-location-picker");
    expect(select).toBeDisabled();
    expect(
      screen.getByRole("option", { name: t("construction.common.loading") })
    ).toBeInTheDocument();
  });
});

describe("assigneeRoleLabel", () => {
  /*
    РЕГРЕССИЯ (QA §20). `useUserOptions` ба `role` матни ОЗОДИ `job_title`-ро
    мегузорад («Owner»), на рамзи `ConstructionProjectRole.Role`. `t()` барои
    калиди номавҷуд ХУДИ калидро бармегардонад, бинобар ин дар
    `/construction/tasks/new` сатри «… — construction.role.Owner» ба экран
    мебаромад (дар ҳар се паҳноӣ: 390/768/1440).
  */
  it("рамзи маълумро тарҷума мекунад", () => {
    expect(assigneeRoleLabel(t, "foreman")).toBe(t("construction.role.foreman"));
  });

  it("матни озоди `job_title`-ро БЕ тағйир бармегардонад — на калиди хом", () => {
    expect(assigneeRoleLabel(t, "Owner")).toBe("Owner");
    expect(assigneeRoleLabel(t, "Owner")).not.toContain("construction.role.");
  });

  it("сатри холӣ сатри холӣ мемонад", () => {
    expect(assigneeRoleLabel(t, "")).toBe("");
  });
});

describe("ConstructionAssigneePicker — реҷаи як-корбара", () => {
  it("нақшро дар матни варианти интихоб илова мекунад", () => {
    renderWithLocale(
      <ConstructionAssigneePicker value="" onChange={vi.fn()} options={USERS} />
    );
    expect(
      screen.getByRole("option", {
        name: `Раҳим Раҳимов — ${t("construction.role.foreman")}`,
      })
    ).toBeInTheDocument();
    // Бе нақш — танҳо ном, бе тире.
    expect(screen.getByRole("option", { name: "Салим Салимов" })).toBeInTheDocument();
  });

  it("`job_title`-и озодро ҳамчун матн нишон медиҳад, на калиди хом", () => {
    renderWithLocale(
      <ConstructionAssigneePicker
        value=""
        onChange={vi.fn()}
        options={[{ id: "u-9", name: "Demo Owner", role: "Owner" }]}
      />
    );
    expect(
      screen.getByRole("option", { name: "Demo Owner — Owner" })
    ).toBeInTheDocument();
    expect(screen.queryByText(/construction\.role\./)).not.toBeInTheDocument();
  });

  it("ID-и КОРБАРро ба волид мефиристад", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithLocale(
      <ConstructionAssigneePicker value="" onChange={onChange} options={USERS} />
    );
    await user.selectOptions(screen.getByTestId("construction-assignee-picker"), "u-2");
    expect(onChange).toHaveBeenCalledWith("u-2");
  });

  it("ҳангоми 403 майдони матнӣ бо ҳамон локатор мешавад", () => {
    renderWithLocale(
      <ConstructionAssigneePicker value="u-7" onChange={vi.fn()} options={[]} loadFailed />
    );
    const input = screen.getByTestId("construction-assignee-picker");
    expect(input.tagName).toBe("INPUT");
    expect(input).toHaveValue("u-7");
  });
});

describe("ConstructionAssigneePicker — реҷаи бисёр-корбара", () => {
  it("`<fieldset>` бо `<legend>` месозад, на `<select multiple>`", () => {
    renderWithLocale(
      <ConstructionAssigneePicker multiple values={[]} onChangeMany={vi.fn()} options={USERS} />
    );
    const group = screen.getByTestId("construction-assignee-picker");
    expect(group.tagName).toBe("FIELDSET");
    expect(screen.getByRole("group", { name: t("construction.assignee.many") })).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  });

  it("интихоб рӯйхати ПУРРАро бармегардонад (иваз, на илова)", async () => {
    const user = userEvent.setup();
    const onChangeMany = vi.fn();
    renderWithLocale(
      <ConstructionAssigneePicker
        multiple
        values={["u-1"]}
        onChangeMany={onChangeMany}
        options={USERS}
      />
    );
    await user.click(screen.getByRole("checkbox", { name: /Салим/ }));
    expect(onChangeMany).toHaveBeenCalledWith(["u-1", "u-2"]);
  });

  it("бекор кардани интихоб корбарро аз рӯйхат мебарорад", async () => {
    const user = userEvent.setup();
    const onChangeMany = vi.fn();
    renderWithLocale(
      <ConstructionAssigneePicker
        multiple
        values={["u-1", "u-2"]}
        onChangeMany={onChangeMany}
        options={USERS}
      />
    );
    await user.click(screen.getByRole("checkbox", { name: /Раҳим/ }));
    expect(onChangeMany).toHaveBeenCalledWith(["u-2"]);
  });

  // *** КОРБАР ДАР ДОМ НАМЕМОНАД ***
  it("ҳадди интихоб танҳо унсурҳои ХОМӮШро мебандад", () => {
    renderWithLocale(
      <ConstructionAssigneePicker
        multiple
        values={["u-1", "u-2"]}
        onChangeMany={vi.fn()}
        options={USERS}
        maxSelected={2}
      />
    );
    // Интихобшуда боз ҳам кушода — вагарна корбар интихоби худро бекор карда
    // наметавонист.
    expect(screen.getByRole("checkbox", { name: /Раҳим/ })).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: /Ҷамол/ })).toBeDisabled();
    expect(screen.getByText(t("construction.assignee.limitReached"))).toBeInTheDocument();
  });

  it("рӯйхати холӣ матни ошкоро мегирад", () => {
    renderWithLocale(
      <ConstructionAssigneePicker multiple values={[]} onChangeMany={vi.fn()} options={[]} />
    );
    expect(screen.getByText(t("construction.assignee.empty"))).toBeInTheDocument();
  });

  it("ҳангоми 403 майдони матнии бисёрсатра мешавад", async () => {
    const user = userEvent.setup();
    const seen: string[][] = [];

    // Компонент КОНТРОЛШАВАНДА аст: бе нигоҳ доштани ҳолат матни воридшуда
    // дар render-и навбатӣ бо `values`-и кӯҳна иваз мешуд — маҳз ҳамон
    // камбудии «матн нопадид шуд», ки `useHydrated` аз он ҳимоя мекунад.
    function Harness() {
      const [values, setValues] = useState<string[]>(["u-1", "u-2"]);
      return (
        <ConstructionAssigneePicker
          multiple
          values={values}
          onChangeMany={(next) => {
            seen.push(next);
            setValues(next);
          }}
          options={[]}
          loadFailed
        />
      );
    }

    renderWithLocale(<Harness />);
    const area = screen.getByTestId("construction-assignee-picker");
    expect(area.tagName).toBe("TEXTAREA");
    expect(area).toHaveValue("u-1\nu-2");

    await user.clear(area);
    await user.type(area, "u-5, u-6");
    expect(seen[seen.length - 1]).toEqual(["u-5", "u-6"]);
  });

  it("`aria-describedby`-и хато ба худи `<fieldset>` мебандад", () => {
    renderWithLocale(
      <ConstructionAssigneePicker
        multiple
        values={[]}
        onChangeMany={vi.fn()}
        options={USERS}
        error="Ҳадди ақал як иҷрокунанда лозим аст."
      />
    );
    const group = screen.getByTestId("construction-assignee-picker");
    const describedBy = group.getAttribute("aria-describedby");
    expect(document.getElementById(describedBy ?? "")?.textContent).toBe(
      "Ҳадди ақал як иҷрокунанда лозим аст."
    );
  });
});

describe("parseManualIds", () => {
  it("вергул, нуқтавергул, фосила ва сатри навро ҷудо мекунад", () => {
    expect(parseManualIds("u-1, u-2;u-3\nu-4  u-5")).toEqual(["u-1", "u-2", "u-3", "u-4", "u-5"]);
  });

  it("сатри холӣ рӯйхати холӣ медиҳад", () => {
    expect(parseManualIds("   \n  ")).toEqual([]);
  });
});
