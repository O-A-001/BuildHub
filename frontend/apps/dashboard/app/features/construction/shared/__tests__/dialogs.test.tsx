// Тестҳои диалоги модалӣ, диалоги ихтилофи версия ва панели тасдиқ.
//
// ФАРЗИЯҲОИ АСОСӢ (§28):
//   * ҲАР диалог `aria-modal="true"` ва доми фокус дорад;
//   * ҳангоми `pending` диалог пӯшида НАМЕШАВАД — дархост аллакай рафтааст;
//   * фокус баъди пӯшидан ба унсури кушоянда БАРМЕГАРДАД;
//   * сабаби рад ҲАТМӢ аст ва хатои он бо `aria-describedby` пайваст мешавад.

import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ConstructionApprovalPanel } from "../components/ConstructionApprovalPanel";
import { ConstructionDialog } from "../components/ConstructionDialog";
import { ConstructionVersionConflictDialog } from "../components/ConstructionVersionConflictDialog";
import type { ConstructionApprovalRecord } from "../contracts";

const t = (key: string): string => translate("tg", key);

function apiError(status: number, code: string, requestId = "req-1"): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: "паёми хоми backend",
    details: null,
    request_id: requestId,
  } as never);
}

describe("ConstructionDialog", () => {
  it("`aria-modal` ва пайванди сарлавҳа/паём дорад", () => {
    renderWithLocale(
      <ConstructionDialog
        open
        title="Тасдиқи амал"
        message="Дар ҳақиқат?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const labelledBy = dialog.getAttribute("aria-labelledby");
    expect(document.getElementById(labelledBy ?? "")?.textContent).toBe("Тасдиқи амал");

    const describedBy = dialog.getAttribute("aria-describedby");
    expect(document.getElementById(describedBy ?? "")?.textContent).toBe("Дар ҳақиқат?");
  });

  it("бе `open` умуман render намешавад", () => {
    renderWithLocale(
      <ConstructionDialog open={false} title="X" onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  // *** ДОМИ ФОКУС ***
  it("Tab дар унсури охирин ба аввалин бармегардад", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <ConstructionDialog open title="X" onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    const dialog = screen.getByRole("dialog");
    const buttons = within(dialog).getAllByRole("button");
    const first = buttons[0] as HTMLElement;
    const last = buttons[buttons.length - 1] as HTMLElement;

    last.focus();
    await user.tab();
    expect(document.activeElement).toBe(first);
  });

  it("Shift+Tab дар унсури аввал ба охирин мегузарад", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <ConstructionDialog open title="X" onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    const dialog = screen.getByRole("dialog");
    const buttons = within(dialog).getAllByRole("button");
    const first = buttons[0] as HTMLElement;
    const last = buttons[buttons.length - 1] as HTMLElement;

    first.focus();
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(last);
  });

  it("фокуси ибтидоӣ ба МАЙДОНИ аввал меравад, агар майдон бошад", () => {
    renderWithLocale(
      <ConstructionDialog open title="X" onConfirm={vi.fn()} onCancel={vi.fn()}>
        <input aria-label="Сабаб" />
      </ConstructionDialog>
    );
    expect(document.activeElement).toBe(screen.getByLabelText("Сабаб"));
  });

  it("бе майдон фокус ба «Бекор» — амали бехатартарин", () => {
    renderWithLocale(
      <ConstructionDialog open title="X" onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: t("construction.common.cancel") })
    );
  });

  // *** ФОКУС БАЪДИ ПӮШИДАН ***
  it("фокус ба унсури кушоянда БАРМЕГАРДАД", async () => {
    const user = userEvent.setup();

    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Кушодан
          </button>
          <ConstructionDialog
            open={open}
            title="X"
            onConfirm={vi.fn()}
            onCancel={() => setOpen(false)}
          />
        </>
      );
    }

    renderWithLocale(<Harness />);
    const opener = screen.getByRole("button", { name: "Кушодан" });
    opener.focus();
    await user.click(opener);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: t("construction.common.cancel") }));
    expect(document.activeElement).toBe(opener);
  });

  it("Esc диалогро мебандад", () => {
    const onCancel = vi.fn();
    renderWithLocale(
      <ConstructionDialog open title="X" onConfirm={vi.fn()} onCancel={onCancel} />
    );
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  // *** `pending` ПӮШИДАНРО МАНЪ МЕКУНАД ***
  it("ҳангоми `pending` Esc кор намекунад ва ҳама тугмаҳо баста мешаванд", () => {
    const onCancel = vi.fn();
    renderWithLocale(
      <ConstructionDialog open pending title="X" onConfirm={vi.fn()} onCancel={onCancel} />
    );
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();

    for (const button of within(screen.getByRole("dialog")).getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
    // Эълони зинда — вагарна корбари screen reader намедонист, ки чизе рафт.
    expect(screen.getByRole("status").textContent).toBe(
      t("construction.common.submitInProgress")
    );
  });

  it("`dismissible={false}` Esc-ро манъ мекунад", () => {
    const onCancel = vi.fn();
    renderWithLocale(
      <ConstructionDialog
        open
        dismissible={false}
        title="X"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />
    );
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("`danger` огоҳии БЕБОЗГАШТро илова мекунад", () => {
    renderWithLocale(
      <ConstructionDialog open danger title="X" onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(screen.getByText(t("construction.common.irreversible"))).toBeInTheDocument();
  });

  it("хато `role=\"alert\"` мегирад", () => {
    renderWithLocale(
      <ConstructionDialog
        open
        title="X"
        error="Гузариш иҷозат дода намешавад."
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByRole("alert").textContent).toBe("Гузариш иҷозат дода намешавад.");
  });

  it("бе `onConfirm` тугмаи тасдиқ умуман нест", () => {
    renderWithLocale(<ConstructionDialog open title="X" onCancel={vi.fn()} />);
    expect(within(screen.getByRole("dialog")).getAllByRole("button")).toHaveLength(1);
  });
});

describe("ConstructionVersionConflictDialog", () => {
  it("танҳо барои `stale_version` кушода мешавад", () => {
    const view = renderWithLocale(
      <ConstructionVersionConflictDialog
        error={apiError(409, "stale_version")}
        onReload={vi.fn()}
        onDismiss={vi.fn()}
      />
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    view.unmount();

    // *** 409-и ДОМЕН — диалог НАКУШОДА мемонад ***
    // «Саҳифаро нав кунед ва такрор кунед» ин ҷо маслиҳати нодуруст аст:
    // такрор ҳамон натиҷаро медиҳад.
    renderWithLocale(
      <ConstructionVersionConflictDialog
        error={apiError(409, "daily_report_already_exists")}
        onReload={vi.fn()}
        onDismiss={vi.fn()}
      />
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("барои `null` ва хатои дигар ҳеҷ чиз render намекунад", () => {
    const view = renderWithLocale(
      <ConstructionVersionConflictDialog error={null} onReload={vi.fn()} onDismiss={vi.fn()} />
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    view.unmount();

    renderWithLocale(
      <ConstructionVersionConflictDialog
        error={apiError(422, "task_transition_invalid")}
        onReload={vi.fn()}
        onDismiss={vi.fn()}
      />
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("`request_id`-ро барои дастгирӣ нишон медиҳад", () => {
    renderWithLocale(
      <ConstructionVersionConflictDialog
        error={apiError(409, "stale_version", "req-42")}
        onReload={vi.fn()}
        onDismiss={vi.fn()}
      />
    );
    expect(screen.getByText("req-42")).toBeInTheDocument();
  });

  // *** ГУМ НАКАРДАНИ КОРИ КОРБАР ***
  it("бо тағйироти нигоҳ надошта огоҳӣ, тугмаи дигар ва Esc-и БАСТА мешавад", () => {
    const onDismiss = vi.fn();
    renderWithLocale(
      <ConstructionVersionConflictDialog
        error={apiError(409, "stale_version")}
        onReload={vi.fn()}
        onDismiss={onDismiss}
        hasUnsavedChanges
      />
    );
    expect(screen.getByText(t("construction.common.unsavedChanges"))).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("construction.common.leaveWithoutSaving") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("construction.common.stayOnPage") })
    ).toBeInTheDocument();

    // Пахши тасодуфии Esc набояд корро нест кунад.
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("«нав кардан» волидро даъват мекунад", async () => {
    const user = userEvent.setup();
    const onReload = vi.fn();
    renderWithLocale(
      <ConstructionVersionConflictDialog
        error={apiError(409, "stale_version")}
        onReload={onReload}
        onDismiss={vi.fn()}
      />
    );
    await user.click(screen.getByRole("button", { name: t("construction.common.reload") }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("`Promise`-и нокомии `onReload` диалогро НАМЕБАНДАД ва хаторо нишон медиҳад", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <ConstructionVersionConflictDialog
        error={apiError(409, "stale_version")}
        onReload={() => Promise.reject(new Error("шабака"))}
        onDismiss={vi.fn()}
      />
    );
    await user.click(screen.getByRole("button", { name: t("construction.common.reload") }));
    expect(await screen.findByRole("alert")).toHaveTextContent(t("construction.errors.unknown"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("ConstructionApprovalPanel", () => {
  const records: ConstructionApprovalRecord[] = [
    {
      id: "a-1",
      decision: "approved",
      note: "Ҳамааш дуруст",
      decidedByName: "Раҳим Раҳимов",
      decidedById: "u-1",
      decidedAt: "2026-08-05T10:00:00Z",
      detail: "33.33%",
    },
  ];

  it("таърихи қарорҳоро бо нишонаи МАТНӢ месозад", () => {
    renderWithLocale(<ConstructionApprovalPanel records={records} />);
    expect(
      screen.getByRole("region", { name: t("construction.approval.title") })
    ).toBeInTheDocument();
    expect(screen.getByText(t("construction.decision.approved"))).toBeInTheDocument();
    expect(screen.getByText("Раҳим Раҳимов")).toBeInTheDocument();
    // Фоиз САТР мемонад.
    expect(screen.getByText("33.33%")).toBeInTheDocument();
  });

  it("рӯйхати холӣ матни ошкоро мегирад", () => {
    renderWithLocale(<ConstructionApprovalPanel records={[]} />);
    expect(screen.getByText(t("construction.approval.empty"))).toBeInTheDocument();
  });

  it("бе иҷозат тугмаҳои амал умуман нестанд", () => {
    renderWithLocale(<ConstructionApprovalPanel records={records} onDecide={vi.fn()} />);
    expect(
      screen.queryByRole("button", { name: t("construction.approval.approve") })
    ).not.toBeInTheDocument();
  });

  it("бе `onDecide` тугмаҳо ҳатто бо иҷозат нестанд", () => {
    renderWithLocale(<ConstructionApprovalPanel records={records} canApprove canReject />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  // *** САБАБИ РАД ҲАТМӢ (қоидаи backend) ***
  it("рад бе сабаб ба сервер НАМЕРАВАД ва хатои майдон нишон дода мешавад", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    renderWithLocale(
      <ConstructionApprovalPanel records={records} canReject onDecide={onDecide} />
    );

    await user.click(screen.getByRole("button", { name: t("construction.approval.reject") }));
    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: t("construction.approval.reject") })
    );

    expect(onDecide).not.toHaveBeenCalled();

    const note = screen.getByLabelText(new RegExp(t("construction.approval.note")));
    expect(note).toHaveAttribute("aria-invalid", "true");
    const describedBy = note.getAttribute("aria-describedby");
    expect(document.getElementById(describedBy ?? "")?.textContent).toBe(
      t("construction.validation.reasonRequired")
    );
  });

  it("рад бо сабаб ба волид мефиристад (матн буридашуда)", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    renderWithLocale(
      <ConstructionApprovalPanel records={records} canReject onDecide={onDecide} />
    );

    await user.click(screen.getByRole("button", { name: t("construction.approval.reject") }));
    await user.type(
      screen.getByLabelText(new RegExp(t("construction.approval.note"))),
      "  Бетон стандартро надорад  "
    );
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: t("construction.approval.reject"),
      })
    );

    expect(onDecide).toHaveBeenCalledWith("rejected", "Бетон стандартро надорад");
  });

  it("тасдиқ сабабро талаб намекунад", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    renderWithLocale(
      <ConstructionApprovalPanel records={records} canApprove onDecide={onDecide} />
    );

    await user.click(screen.getByRole("button", { name: t("construction.approval.approve") }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: t("construction.approval.approve"),
      })
    );
    expect(onDecide).toHaveBeenCalledWith("approved", "");
  });

  it("`requireNoteOnApprove` сабабро барои тасдиқ ҳам ҳатмӣ мекунад", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    renderWithLocale(
      <ConstructionApprovalPanel
        records={records}
        canApprove
        requireNoteOnApprove
        onDecide={onDecide}
      />
    );

    await user.click(screen.getByRole("button", { name: t("construction.approval.approve") }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: t("construction.approval.approve"),
      })
    );
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("огоҳии критикӣ `role=\"alert\"` мегирад", () => {
    renderWithLocale(
      <ConstructionApprovalPanel
        records={records}
        warning="Банди критикӣ афтод — санҷиш гузашта наметавонад."
      />
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "Банди критикӣ афтод — санҷиш гузашта наметавонад."
    );
  });

  it("ҳангоми `pending` тугмаҳои амал баста мешаванд", () => {
    renderWithLocale(
      <ConstructionApprovalPanel records={records} canApprove canReject pending onDecide={vi.fn()} />
    );
    expect(screen.getByRole("button", { name: t("construction.approval.approve") })).toBeDisabled();
    expect(screen.getByRole("button", { name: t("construction.approval.reject") })).toBeDisabled();
  });
});
