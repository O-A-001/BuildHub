// Drawer-и филтри мобилӣ: доми фокус, Esc, қулфи скролл ва баргашти фокус.

import axe from "axe-core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { APT } from "../messages";
import { FilterDrawer } from "../FilterDrawer";
import { emptyApartmentQuery, parseApartmentQuery } from "../query";
import type { ApartmentQuery } from "../types";
import { makeFilterOptions } from "./_fixtures";

const t = (key: string): string => translate("tg", key);

/** Ҳамон таркиби воқеӣ: тугмаи кушоиш + drawer. */
function DrawerHarness({
  initialQuery = emptyApartmentQuery(),
  onChange = () => {},
}: {
  initialQuery?: ApartmentQuery;
  onChange?: (patch: Partial<ApartmentQuery>) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        {t(APT.filtersOpen)}
      </button>
      <FilterDrawer
        open={open}
        onClose={() => setOpen(false)}
        query={initialQuery}
        options={makeFilterOptions()}
        t={t}
        onChange={onChange}
        onClear={() => {}}
        hasActiveFilters={initialQuery.rooms.length > 0}
        resultCount={17}
      />
    </div>
  );
}

async function openDrawer() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: t(APT.filtersOpen) }));
  return user;
}

describe("FilterDrawer", () => {
  it("то кушода шудан дар DOM нест", () => {
    render(<DrawerHarness />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("ҳамчун диалоги модалӣ бо сарлавҳаи дастрас кушода мешавад", async () => {
    render(<DrawerHarness />);
    await openDrawer();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleName(t(APT.filtersTitle));
  });

  it("фокусро ба элементи аввали дохили drawer мегузорад", async () => {
    render(<DrawerHarness />);
    await openDrawer();
    expect(
      screen.getByRole("button", { name: t(APT.drawerClose) }),
    ).toHaveFocus();
  });

  it("скролли саҳифаро қулф мекунад ва баъди пӯшидан бармегардонад", async () => {
    render(<DrawerHarness />);
    const user = await openDrawer();
    expect(document.body.style.overflow).toBe("hidden");
    await user.click(screen.getByRole("button", { name: t(APT.drawerClose) }));
    expect(document.body.style.overflow).toBe("");
  });

  it("Esc drawer-ро мебандад", async () => {
    render(<DrawerHarness />);
    const user = await openDrawer();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("фокусро ба тугмаи кушоиш бармегардонад", async () => {
    render(<DrawerHarness />);
    const user = await openDrawer();
    await user.keyboard("{Escape}");
    expect(
      screen.getByRole("button", { name: t(APT.filtersOpen) }),
    ).toHaveFocus();
  });

  it("Shift+Tab аз элементи аввал ба элементи охирин мегузарад (доми фокус)", async () => {
    render(<DrawerHarness />);
    const user = await openDrawer();
    const dialog = screen.getByRole("dialog");
    const focusable = [
      ...dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ];
    const last = focusable[focusable.length - 1];
    expect(last).toBeDefined();
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(last).toHaveFocus();
  });

  it("Tab аз элементи охирин ба элементи аввал бармегардад", async () => {
    render(<DrawerHarness />);
    const user = await openDrawer();
    const dialog = screen.getByRole("dialog");
    const focusable = [
      ...dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    last?.focus();
    await user.keyboard("{Tab}");
    expect(first).toHaveFocus();
  });

  it("фокус ҳеҷ гоҳ ба тугмаи берун аз drawer намеравад", async () => {
    render(<DrawerHarness />);
    const user = await openDrawer();
    const trigger = screen.getByRole("button", { name: t(APT.filtersOpen) });
    for (let step = 0; step < 12; step += 1) {
      await user.keyboard("{Tab}");
      expect(trigger).not.toHaveFocus();
    }
  });

  it("тугмаи «Нишон додан» шумораи натиҷаро дорад ва drawer-ро мебандад", async () => {
    render(<DrawerHarness />);
    const user = await openDrawer();
    const apply = screen.getByRole("button", {
      name: `${t(APT.drawerApply)} (17)`,
    });
    await user.click(apply);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("«Тоза кардан» бе филтри фаъол ғайрифаъол аст", async () => {
    render(<DrawerHarness />);
    await openDrawer();
    expect(
      screen.getByRole("button", { name: t(APT.clearAll) }),
    ).toBeDisabled();
  });

  it("бо филтри фаъол «Тоза кардан» фаъол мешавад", async () => {
    render(<DrawerHarness initialQuery={parseApartmentQuery(new URLSearchParams("rooms=2"))} />);
    await openDrawer();
    expect(
      screen.getByRole("button", { name: t(APT.clearAll) }),
    ).toBeEnabled();
  });

  it("тағйири майдон patch-и дурустро медиҳад", async () => {
    const onChange = vi.fn();
    render(<DrawerHarness onChange={onChange} />);
    const user = await openDrawer();
    await user.selectOptions(
      screen.getByLabelText(t(APT.project)),
      "navruz",
    );
    expect(onChange).toHaveBeenCalledWith({ project: "navruz" });
  });

  it("вайронии дастрасӣ надорад (axe)", async () => {
    const { container } = render(<DrawerHarness />);
    await openDrawer();
    const result = await axe.run(container);
    expect(result.violations).toEqual([]);
  });
});
