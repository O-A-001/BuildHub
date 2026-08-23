// Ҷойгиршавии нав маҳз аз худи интихобкунак — гейти blocker-и §FAST-QA.
//
// *** КАМБУДИИ ВОҚЕИЕ, КИ ИН ФАЙЛ МЕБАНДАД ***
//
// `ConstructionDefect.location` FK-и ҲАТМӢ аст ва формаи нуқс submit-ро то
// интихоби ҷойгиршавӣ мебандад. Дар ширкати НАВ бошад ҳеҷ ҷойгиршавӣ вуҷуд
// надошт ва ҳеҷ экране онро намесохт: `POST /construction/locations/` дар
// API-и мизоҷ буд, вале ҳеҷ ҷои UI онро даъват намекард.
//
// Чени зинда дар ширкати нав: рӯйхат танҳо «Ҳеҷ» дошт, тугмаи «Сохтан»-и
// нуқс абадӣ хомӯш — нуқс сабт кардан ҒАЙРИИМКОН буд.
//
// *** ЧАРО РӮЙХАТИ ВАРИАНТҲО МАҲЗ ҲАМИН АСТ ***
// Кӯшиши аввали ислоҳ `["building","zone","other"]` буд ва ҳар се хато дод:
//   building → 422 (ID-и бино лозим) · zone → 422 `zone_required`
//   other    → 400 `invalid_choice` — чунин навъ УМУМАН нест
// Аз ҳафт қимати `CONSTRUCTION_LOCATION_KINDS` танҳо `project` бо як лоиҳа
// кифоя аст; `zone` бо яке аз `CONSTRUCTION_LOCATION_ZONES` кор мекунад.

import React from "react";
import { describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { screen } from "@testing-library/react";
import { CONSTRUCTION_LOCATION_ZONES } from "@buildhub/types";

import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ConstructionLocationPicker } from "../components/ConstructionLocationPicker";

describe("ConstructionLocationPicker · сохтани ҷойгиршавӣ", () => {
  it("бе `onCreate` ҳеҷ тугмаи илова нест — рафтори пештара бетағйир", () => {
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={() => {}} options={[]} />
    );
    expect(screen.queryByTestId("construction-location-picker-add")).toBeNull();
  });

  it("«Лоиҳа» танҳо `kind: project` мефиристад — бе минтақа", async () => {
    const onCreate = vi.fn(async () => {});
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={() => {}} options={[]} onCreate={onCreate} />
    );
    await userEvent.click(screen.getByTestId("construction-location-picker-add"));
    expect(onCreate).toHaveBeenCalledWith({ kind: "project", zone: "" });
  });

  it("минтақа ҲАМЕША бо қимати худ меравад — вагарна сарҳад `zone_required` медиҳад", async () => {
    const onCreate = vi.fn(async () => {});
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={() => {}} options={[]} onCreate={onCreate} />
    );
    await userEvent.selectOptions(
      screen.getByTestId("construction-location-picker-new-kind"),
      "zone:foundation"
    );
    await userEvent.click(screen.getByTestId("construction-location-picker-add"));
    expect(onCreate).toHaveBeenCalledWith({ kind: "zone", zone: "foundation" });
  });

  it("ҳар варианти минтақа тарҷума дорад — ҳеҷ калиди хом", () => {
    renderWithLocale(
      <ConstructionLocationPicker value="" onChange={() => {}} options={[]} onCreate={async () => {}} />
    );
    const select = screen.getByTestId("construction-location-picker-new-kind");
    const labels = Array.from(select.querySelectorAll("option")).map((o) => o.textContent ?? "");
    // Як «Лоиҳа» + ҳамаи минтақаҳо.
    expect(labels).toHaveLength(CONSTRUCTION_LOCATION_ZONES.length + 1);
    expect(labels.some((text) => text.includes("construction."))).toBe(false);
  });
});
