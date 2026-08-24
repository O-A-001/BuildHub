// Тестҳои компонентҳои презентатсионии муштараки CRM:
// `CrmPagination`, `CrmStatusBadge`, `CrmPriorityBadge`, `CrmCurrency`/
// `CrmDecimal`, `CrmDateTime`, `CrmConfirmDialog`, `CrmFilters`,
// `CrmSearchInput`, `CrmBreadcrumbs`, `CrmPageHeader`, `CrmActionMenu`.
//
// ФАРЗИЯҲОИ АСОСӢ:
//   * ҲЕҶ enum ва ҲЕҶ матни сахткодшуда — ҳар матн ё аз prop меояд ё аз i18n;
//   * маблағ ҳеҷ гоҳ ба `number` табдил намеёбад;
//   * `data-hydrated` дар HTML-и СЕРВЕР `"false"` аст ва танҳо баъди hydration
//     `"true"` мешавад — маҳз ҳамин камбудии воқеии CI-и Phase 2 буд;
//   * диалог, меню ва навигатсия қарордоди WAI-ARIA-ро иҷро мекунанд.

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { renderToString } from "react-dom/server";
import { formatDate, formatDateTime, translate } from "@buildhub/i18n";
import { LocaleProvider } from "../../../../locale";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { CrmActionMenu, type CrmActionMenuItem } from "../components/CrmActionMenu";
import { CrmBreadcrumbs } from "../components/CrmBreadcrumbs";
import { CrmConfirmDialog } from "../components/CrmConfirmDialog";
import { CrmCurrency, CrmDecimal, isNegativeDecimal } from "../components/CrmCurrency";
import { CrmDateTime, formatRelativeTime, intlLocale, localDayKey, localDayOffset, parseIsoDate } from "../components/CrmDateTime";
import { CrmFilters } from "../components/CrmFilters";
import { CrmPageHeader } from "../components/CrmPageHeader";
import { CRM_PAGE_SIZE_OPTIONS, CrmPagination } from "../components/CrmPagination";
import { CrmPriorityBadge } from "../components/CrmPriorityBadge";
import { CrmSearchInput } from "../components/CrmSearchInput";
import { CrmStatusBadge } from "../components/CrmStatusBadge";
import { BADGE_TONES, STATUS_TONES, toneFromMap } from "../components/styles";

const t = (key: string): string => translate("tg", key);

/**
 * Фосилаҳои ноканда ба фосилаи оддӣ.
 *
 * ICU барои гурӯҳбандии ҳазорҳо `U+00A0` (ва дар баъзе версияҳо `U+202F`)
 * истифода мебарад — рамзҳо ошкоро навишта мешаванд, вагарна муқоиса ба
 * таҳриргари матн вобаста мешуд.
 */
function normalizeSpaces(value: string): string {
  return value.replace(/[\u00A0\u202F\u2009]/g, " ");
}

afterEach(() => {
  vi.useRealTimers();
});

// --- CrmPagination -----------------------------------------------------------

describe("CrmPagination", () => {
  it("хулоса ва тугмаҳоро аз `count` месозад", () => {
    renderWithLocale(
      <CrmPagination page={2} pageSize={25} count={130} onPageChange={vi.fn()} />
    );

    expect(screen.getByText("Нишон дода шуд: 26–50 аз 130")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Саҳифа 2" })).toHaveAttribute(
      "aria-current",
      "page"
    );
  });

  it("саҳифаи навро ба волид мефиристад", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    renderWithLocale(
      <CrmPagination page={2} pageSize={25} count={130} onPageChange={onPageChange} />
    );

    await user.click(screen.getByRole("button", { name: "Баъдӣ" }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it("ҳаҷмҳои саҳифаи CRM аз пешфарзи умумӣ фарқ мекунанд", async () => {
    const user = userEvent.setup();
    const onPageSizeChange = vi.fn();
    renderWithLocale(
      <CrmPagination
        page={1}
        pageSize={25}
        count={130}
        onPageChange={vi.fn()}
        onPageSizeChange={onPageSizeChange}
      />
    );

    const select = screen.getByLabelText("Дар саҳифа");
    expect(within(select).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "25",
      "50",
      "100",
    ]);
    expect(CRM_PAGE_SIZE_OPTIONS).toEqual([25, 50, 100]);

    await user.selectOptions(select, "50");
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });

  it("бе `onPageSizeChange` интихоби ҳаҷм нест", () => {
    renderWithLocale(
      <CrmPagination page={1} pageSize={25} count={130} onPageChange={vi.fn()} />
    );
    expect(screen.queryByLabelText("Дар саҳифа")).toBeNull();
  });

  it("`hideOnSinglePage` ҳангоми як саҳифа чизе render намекунад", () => {
    const { container } = renderWithLocale(
      <CrmPagination page={1} pageSize={25} count={7} onPageChange={vi.fn()} hideOnSinglePage />
    );
    expect(container.innerHTML).toBe("");
  });

  it("бе `hideOnSinglePage` хулоса ҳатто барои як саҳифа мемонад", () => {
    renderWithLocale(<CrmPagination page={1} pageSize={25} count={7} onPageChange={vi.fn()} />);
    expect(screen.getByText("Нишон дода шуд: 1–7 аз 7")).toBeInTheDocument();
  });

  it("`disabled` ҳамаи тугмаҳоро мебандад", () => {
    renderWithLocale(
      <CrmPagination page={2} pageSize={25} count={130} onPageChange={vi.fn()} disabled />
    );

    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
  });
});

// --- нишонаҳо ----------------------------------------------------------------

describe("CrmStatusBadge — ҳеҷ enum-и хом", () => {
  it("матни тайёр афзалияти аввал дорад", () => {
    renderWithLocale(<CrmStatusBadge label="Тасдиқшуда" code="qualified" />);

    expect(screen.getByText("Тасдиқшуда")).toBeInTheDocument();
    expect(screen.queryByText("qualified")).toBeNull();
  });

  it("калиди i18n тарҷума мешавад", () => {
    renderWithLocale(<CrmStatusBadge labelKey="crm.common.archived" code="archived" />);
    expect(screen.getByText(t("crm.common.archived"))).toBeInTheDocument();
  });

  it("бе матн коди хом НАМЕБАРОЯД — «Номаълум» мешавад", () => {
    const { container } = renderWithLocale(
      <CrmStatusBadge code="converted_to_contract" />
    );

    expect(screen.getByText(t("crm.common.unknown"))).toBeInTheDocument();
    expect(screen.queryByText("converted_to_contract")).toBeNull();
    // Код танҳо дар атрибути техникӣ мемонад — барои тест ва CSS.
    expect(container.querySelector('[data-code="converted_to_contract"]')).not.toBeNull();
  });

  it("оҳанг аз харитаи токен меояд, коди ношинос -> `neutral`", () => {
    const { container } = renderWithLocale(
      <>
        <CrmStatusBadge label="Бурд" code="won" />
        <CrmStatusBadge label="Ношинос" code="ин_код_нест" />
      </>
    );

    const badges = container.querySelectorAll("[data-tone]");
    expect(badges[0]).toHaveAttribute("data-tone", "success");
    expect(badges[1]).toHaveAttribute("data-tone", "neutral");
  });

  it("`tone`-и ошкоро харитаро бекор мекунад", () => {
    const { container } = renderWithLocale(
      <CrmStatusBadge label="Бурд" code="won" tone="danger" />
    );
    expect(container.querySelector("[data-tone]")).toHaveAttribute("data-tone", "danger");
  });

  it("нуқтаи ранга ихтиёрӣ аст ва аз a11y-tree пинҳон мемонад", () => {
    const withDot = renderWithLocale(<CrmStatusBadge label="Нав" code="new" />);
    expect(withDot.container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);

    const withoutDot = renderWithLocale(
      <CrmStatusBadge label="Нав" code="new" withDot={false} />
    );
    expect(withoutDot.container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(0);
    expect(within(withoutDot.container).getByText("Нав")).toBeInTheDocument();
  });

  it("`suffix` ва `title` илова мешаванд", () => {
    renderWithLocale(
      <CrmStatusBadge label="Фаъол" code="active" title="Мӯҳлат то 01.08" suffix={<b>3</b>} />
    );

    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByTitle("Мӯҳлат то 01.08")).toBeInTheDocument();
  });

  it("харитаи оҳангҳо ҳеҷ enum-и доменӣ намесозад", () => {
    // Ҳар оҳанги харита бояд дар палитра вуҷуд дошта бошад.
    for (const tone of Object.values(STATUS_TONES)) {
      expect(BADGE_TONES[tone]).toBeDefined();
    }
    expect(toneFromMap(STATUS_TONES, null)).toBe("neutral");
    expect(toneFromMap(STATUS_TONES, "")).toBe("neutral");
    expect(toneFromMap(STATUS_TONES, "код_нав")).toBe("neutral");
  });
});

describe("CrmPriorityBadge", () => {
  it("матн аз prop меояд, код танҳо ба оҳанг таъсир мекунад", () => {
    const { container } = renderWithLocale(<CrmPriorityBadge label="Гарм" code="hot" />);

    expect(screen.getByText("Гарм")).toBeInTheDocument();
    expect(container.querySelector("[data-tone]")).toHaveAttribute("data-tone", "danger");
  });

  it("бе матн «Номаълум» мешавад, на коди хом", () => {
    renderWithLocale(<CrmPriorityBadge code="super_hot" />);

    expect(screen.getByText(t("crm.common.unknown"))).toBeInTheDocument();
    expect(screen.queryByText("super_hot")).toBeNull();
  });

  it("коди ношинос оҳанги `muted` мегирад ва хато намедиҳад", () => {
    const { container } = renderWithLocale(<CrmPriorityBadge label="?" code="код_нав" />);
    expect(container.querySelector("[data-tone]")).toHaveAttribute("data-tone", "muted");
  });

  it("нишондиҳандаи дараҷа се хат дорад ва ороишӣ аст", () => {
    const { container } = renderWithLocale(<CrmPriorityBadge label="Баланд" code="high" />);

    const indicator = container.querySelector('[aria-hidden="true"]');
    expect(indicator?.children).toHaveLength(3);
  });

  it("`withLevel: false` нишондиҳандаро мебардорад", () => {
    const { container } = renderWithLocale(
      <CrmPriorityBadge label="Баланд" code="high" withLevel={false} />
    );
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
  });
});

// --- маблағ ва рақам ---------------------------------------------------------

describe("CrmCurrency — дақиқии Decimal", () => {
  it("маблағи калон бе гум шудани рақам нишон дода мешавад", () => {
    const { container } = renderWithLocale(
      <CrmCurrency value="12345678901234567.89" currency="TJS" />
    );

    const text = normalizeSpaces(container.textContent ?? "");
    expect(text).toBe("12 345 678 901 234 567,89 TJS");
    expect(text.replace(/\D/g, "")).toBe("1234567890123456789");
  });

  it("бе асъор танҳо рақам мемонад", () => {
    const { container } = renderWithLocale(<CrmCurrency value="1000.00" />);
    expect(normalizeSpaces(container.textContent ?? "")).toBe("1 000,00");
  });

  it("қимати холӣ матни «муайян нашудааст» медиҳад", () => {
    renderWithLocale(<CrmCurrency value={null} currency="TJS" />);
    expect(screen.getByText(t("crm.common.notSet"))).toBeInTheDocument();
  });

  it("матни холии ошкоро қабул мешавад", () => {
    renderWithLocale(<CrmCurrency value="" emptyLabel="—" />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("қимати ВАЙРОН ҳамон тавр ва БЕ асъор нишон дода мешавад", () => {
    const { container } = renderWithLocale(<CrmCurrency value="не рақам" currency="TJS" />);

    expect(screen.getByText("не рақам")).toBeInTheDocument();
    expect(container.textContent).not.toContain("TJS");
  });

  it("маблағи манфӣ ранги хатар мегирад", () => {
    const { container } = renderWithLocale(<CrmCurrency value="-500.00" currency="TJS" />);
    const span = container.querySelector("span");
    expect(span?.style.color).not.toBe("");
  });

  it("`-0.00` манфӣ ҳисоб намешавад", () => {
    expect(isNegativeDecimal("-0.00")).toBe(false);
    expect(isNegativeDecimal("-0.01")).toBe(true);
    expect(isNegativeDecimal("500.00")).toBe(false);
    expect(isNegativeDecimal(null)).toBe(false);
    expect(isNegativeDecimal("")).toBe(false);
  });

  it("рангкунии манфиро хомӯш кардан мумкин аст", () => {
    const { container } = renderWithLocale(
      <CrmCurrency value="-500.00" currency="TJS" highlightNegative={false} />
    );
    expect(container.querySelector("span")?.style.color).toBe("");
  });
});

describe("CrmDecimal", () => {
  it("шумораи рақамҳои касрӣ идорашаванда аст", () => {
    const { container } = renderWithLocale(<CrmDecimal value="72.456" digits={1} />);
    expect(normalizeSpaces(container.textContent ?? "")).toBe("72,5");
  });

  it("воҳид пас аз рақам меояд", () => {
    const { container } = renderWithLocale(<CrmDecimal value="72.50" unit="м²" />);
    expect(normalizeSpaces(container.textContent ?? "")).toBe("72,50 м²");
  });

  it("қимати вайрон ҳамон тавр мемонад", () => {
    renderWithLocale(<CrmDecimal value="abc" unit="м²" />);
    expect(screen.getByText("abc")).toBeInTheDocument();
  });

  it("қимати холӣ матни «муайян нашудааст» медиҳад", () => {
    renderWithLocale(<CrmDecimal value={undefined} />);
    expect(screen.getByText(t("crm.common.notSet"))).toBeInTheDocument();
  });
});

// --- сана --------------------------------------------------------------------

describe("CrmDateTime", () => {
  const NOW = new Date(2026, 6, 27, 15, 0, 0);

  function at(dayOffset: number, hours: number): string {
    return new Date(
      NOW.getFullYear(),
      NOW.getMonth(),
      NOW.getDate() + dayOffset,
      hours
    ).toISOString();
  }

  it("`<time datetime>` бо қимати мошинхон месозад", () => {
    const iso = at(0, 12);
    const { container } = renderWithLocale(<CrmDateTime value={iso} now={NOW} />);

    const time = container.querySelector("time");
    expect(time?.getAttribute("datetime")).toBe(new Date(iso).toISOString());
    expect(time?.getAttribute("title")).toBe(formatDateTime("tg", iso));
  });

  it("`auto` дар як ҳафта вақти нисбӣ медиҳад", () => {
    const { container } = renderWithLocale(<CrmDateTime value={at(-1, 15)} now={NOW} />);
    expect(container.querySelector("time")?.textContent).toBe("дирӯз");
  });

  it("`auto` берун аз як ҳафта санаро медиҳад", () => {
    const iso = at(-30, 12);
    const { container } = renderWithLocale(<CrmDateTime value={iso} now={NOW} />);
    expect(container.querySelector("time")?.textContent).toBe(formatDate("tg", iso));
  });

  it("режимҳои ошкоро кор мекунанд", () => {
    const iso = at(-1, 15);
    const asDate = renderWithLocale(<CrmDateTime value={iso} mode="date" now={NOW} />);
    expect(asDate.container.querySelector("time")?.textContent).toBe(formatDate("tg", iso));

    const asDateTime = renderWithLocale(<CrmDateTime value={iso} mode="datetime" now={NOW} />);
    expect(asDateTime.container.querySelector("time")?.textContent).toBe(
      formatDateTime("tg", iso)
    );

    const asRelative = renderWithLocale(<CrmDateTime value={iso} mode="relative" now={NOW} />);
    expect(asRelative.container.querySelector("time")?.textContent).toBe("дирӯз");
  });

  it("қимати холӣ ва қимати вайрон ду чизи ГУНОГУНанд", () => {
    renderWithLocale(<CrmDateTime value={null} />);
    expect(screen.getByText(t("crm.common.notSet"))).toBeInTheDocument();

    renderWithLocale(<CrmDateTime value="не сана" />);
    expect(screen.getByText("не сана")).toBeInTheDocument();
  });

  it("оҳанги `danger` ранги худро мегирад", () => {
    const { container } = renderWithLocale(
      <CrmDateTime value={at(0, 12)} tone="danger" now={NOW} />
    );
    expect(container.querySelector("time")?.style.color).not.toBe("");
  });

  it("ёварони содиршуда кор мекунанд", () => {
    expect(intlLocale("tg")).toBe("ru-RU");
    expect(intlLocale("en")).toBe("en-US");

    expect(parseIsoDate("не сана")).toBeNull();
    expect(parseIsoDate(null)).toBeNull();
    expect(parseIsoDate(at(0, 12))).toBeInstanceOf(Date);

    expect(localDayOffset(at(0, 12), NOW)).toBe(0);
    expect(localDayOffset(at(-1, 12), NOW)).toBe(-1);
    expect(localDayOffset(at(2, 12), NOW)).toBe(2);
    expect(localDayOffset("не сана", NOW)).toBeNull();

    // Рӯйдоди соати 01:00 ба ҳамон рӯзи МАҲАЛЛӢ меафтад.
    expect(localDayKey(at(0, 1))).toBe(localDayKey(at(0, 23)));
    expect(localDayKey("не сана")).toBeNull();

    expect(formatRelativeTime("en", at(-3, 15), NOW)).toBe("3 days ago");
    expect(formatRelativeTime("en", null, NOW)).toBe("");
  });
});

// --- диалог ------------------------------------------------------------------

/** Ҳамроҳи тугмаи кушоянда — то бозгашти фокус санҷида шавад. */
function DialogHarness({
  pending = false,
  dismissible = true,
  withField = false,
  onConfirm = () => undefined,
}: {
  pending?: boolean;
  dismissible?: boolean;
  withField?: boolean;
  onConfirm?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Кушодан
      </button>
      <CrmConfirmDialog
        open={open}
        title="Ҳазфи сатр"
        message="Ин сатр ҳазф карда шавад?"
        pending={pending}
        dismissible={dismissible}
        onConfirm={onConfirm}
        onCancel={() => setOpen(false)}
      >
        {withField ? (
          <label>
            Сабаб
            <input type="text" />
          </label>
        ) : null}
      </CrmConfirmDialog>
    </>
  );
}

describe("CrmConfirmDialog", () => {
  it("ҳангоми `open: false` чизе render намешавад", () => {
    const { container } = renderWithLocale(
      <CrmConfirmDialog open={false} title="Ҳазф" onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(container.innerHTML).toBe("");
  });

  it("диалоги модалӣ бо сарлавҳа ва тавсиф месозад", () => {
    renderWithLocale(
      <CrmConfirmDialog
        open
        title="Ҳазфи сатр"
        message="Ин сатр ҳазф карда шавад?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const titleId = dialog.getAttribute("aria-labelledby");
    expect(titleId).not.toBeNull();
    expect(document.getElementById(titleId ?? "")?.textContent).toBe("Ҳазфи сатр");

    const messageId = dialog.getAttribute("aria-describedby");
    expect(document.getElementById(messageId ?? "")?.textContent).toBe(
      "Ин сатр ҳазф карда шавад?"
    );
  });

  it("тугмаҳои тасдиқ ва бекор callback-ҳои худро даъват мекунанд", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    renderWithLocale(
      <CrmConfirmDialog open title="Ҳазф" onConfirm={onConfirm} onCancel={onCancel} />
    );

    await user.click(screen.getByRole("button", { name: t("crm.common.confirm") }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: t("crm.common.cancel") }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("Esc диалогро мебандад ва фокусро бармегардонад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<DialogHarness />);

    const trigger = screen.getByRole("button", { name: "Кушодан" });
    await user.click(trigger);
    expect(screen.getByRole("dialog", { hidden: true })).toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it("ҳангоми `pending` Esc диалогро НАМЕБАНДАД", async () => {
    const user = userEvent.setup();
    renderWithLocale(<DialogHarness pending />);

    await user.click(screen.getByRole("button", { name: "Кушодан" }));
    await user.keyboard("{Escape}");

    expect(screen.getByRole("dialog", { hidden: true })).toBeInTheDocument();
  });

  it("`dismissible: false` Esc-ро бекор мекунад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<DialogHarness dismissible={false} />);

    await user.click(screen.getByRole("button", { name: "Кушодан" }));
    await user.keyboard("{Escape}");

    expect(screen.getByRole("dialog", { hidden: true })).toBeInTheDocument();
  });

  it("фокуси ибтидоӣ ба тугмаи «Бекор» меравад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<DialogHarness />);

    await user.click(screen.getByRole("button", { name: "Кушодан" }));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: t("crm.common.cancel") })
    );
  });

  it("агар диалог майдон дошта бошад, фокус ба он меравад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<DialogHarness withField />);

    await user.click(screen.getByRole("button", { name: "Кушодан" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Сабаб"));
  });

  it("фокус дар дохили диалог қулф мемонад (Tab аз охирин ба аввалин)", async () => {
    const user = userEvent.setup();
    renderWithLocale(<DialogHarness withField />);

    await user.click(screen.getByRole("button", { name: "Кушодан" }));

    const confirm = screen.getByRole("button", { name: t("crm.common.confirm") });
    act(() => confirm.focus());
    await user.keyboard("{Tab}");

    expect(document.activeElement).toBe(screen.getByLabelText("Сабаб"));
  });

  it("Shift+Tab аз аввалин ба охирин мегузарад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<DialogHarness withField />);

    await user.click(screen.getByRole("button", { name: "Кушодан" }));
    act(() => screen.getByLabelText("Сабаб").focus());
    await user.keyboard("{Shift>}{Tab}{/Shift}");

    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: t("crm.common.confirm") })
    );
  });

  it("пахши замина диалогро мебандад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<DialogHarness />);

    await user.click(screen.getByRole("button", { name: "Кушодан" }));
    const dialog = screen.getByRole("dialog", { hidden: true });

    fireEvent.click(dialog);
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  });

  it("`pending` тугмаҳоро мебандад ва ҳолатро эълон мекунад", () => {
    renderWithLocale(
      <CrmConfirmDialog open title="Ҳазф" pending onConfirm={vi.fn()} onCancel={vi.fn()} />
    );

    expect(screen.getByRole("button", { name: t("crm.common.cancel") })).toBeDisabled();
    expect(screen.getByRole("button", { name: t("crm.common.saving") })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(t("crm.common.submitInProgress"));
  });

  it("`danger` огоҳии бебозгаштро нишон медиҳад", () => {
    renderWithLocale(
      <CrmConfirmDialog open title="Ҳазф" danger onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(screen.getByText(t("crm.common.irreversible"))).toBeInTheDocument();
  });

  it("хато ҳамчун `role=\"alert\"` намоён мешавад", () => {
    renderWithLocale(
      <CrmConfirmDialog
        open
        title="Ҳазф"
        error="Сатр ҳазф нашуд"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Сатр ҳазф нашуд");
  });

  it("`confirmDisabled` танҳо тугмаи тасдиқро мебандад", () => {
    renderWithLocale(
      <CrmConfirmDialog
        open
        title="Ҳазф"
        confirmDisabled
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: t("crm.common.confirm") })).toBeDisabled();
    expect(screen.getByRole("button", { name: t("crm.common.cancel") })).toBeEnabled();
  });

  it("матнҳои ошкорои тугмаҳо қабул мешаванд", () => {
    renderWithLocale(
      <CrmConfirmDialog
        open
        title="Ҳазф"
        confirmLabel="Ҳа, ҳазф кун"
        cancelLabel="Не, мондан"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "Ҳа, ҳазф кун" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Не, мондан" })).toBeInTheDocument();
  });
});

// --- филтрҳо -----------------------------------------------------------------

describe("CrmFilters — `data-hydrated`", () => {
  it("HTML-и СЕРВЕР `data-hydrated=\"false\"` дорад", () => {
    // Маҳз ҳамин ҳолат камбудии CI-и Phase 2 буд: `<details>` бе JS кушода
    // мешавад ва тест пеш аз hydration менавишт — React матнро бармегардонд.
    const html = renderToString(
      <LocaleProvider>
        <CrmFilters>
          <input aria-label="Ҷустуҷӯ" />
        </CrmFilters>
      </LocaleProvider>
    );

    expect(html).toContain('data-hydrated="false"');
    expect(html).not.toContain('data-hydrated="true"');
  });

  it("баъди hydration `data-hydrated=\"true\"` мешавад", () => {
    const { container } = renderWithLocale(
      <CrmFilters>
        <input aria-label="Ҷустуҷӯ" />
      </CrmFilters>
    );

    expect(container.querySelector("details")).toHaveAttribute("data-hydrated", "true");
  });
});

describe("CrmFilters", () => {
  it("минтақаи филтрҳо номи дастрас дорад", () => {
    renderWithLocale(
      <CrmFilters>
        <input aria-label="Ҷустуҷӯ" />
      </CrmFilters>
    );

    expect(screen.getByRole("region", { name: t("crm.common.filters") })).toBeInTheDocument();
    expect(screen.getByText(t("crm.common.filters"))).toBeInTheDocument();
  });

  it("шумораи филтрҳои фаъол намоён мешавад", () => {
    const { container } = renderWithLocale(
      <CrmFilters activeCount={3}>
        <input aria-label="Ҷустуҷӯ" />
      </CrmFilters>
    );

    expect(screen.getByText(`${t("crm.common.activeFilters")}: 3`)).toBeInTheDocument();
    expect(container.querySelector("details")).toHaveAttribute("data-active-filters", "3");
  });

  it("бе филтри фаъол нишона нест", () => {
    renderWithLocale(
      <CrmFilters>
        <input aria-label="Ҷустуҷӯ" />
      </CrmFilters>
    );
    expect(screen.queryByText(new RegExp(t("crm.common.activeFilters")))).toBeNull();
  });

  it("тугмаи тозакунӣ бе филтри фаъол баста аст", () => {
    renderWithLocale(
      <CrmFilters onClear={vi.fn()}>
        <input aria-label="Ҷустуҷӯ" />
      </CrmFilters>
    );
    expect(screen.getByRole("button", { name: t("crm.common.clearFilters") })).toBeDisabled();
  });

  it("бо филтри фаъол тугмаи тозакунӣ кор мекунад", async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();

    renderWithLocale(
      <CrmFilters activeCount={2} onClear={onClear} defaultOpen>
        <input aria-label="Ҷустуҷӯ" />
      </CrmFilters>
    );

    await user.click(screen.getByRole("button", { name: t("crm.common.clearFilters") }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("`toolbar` берун аз `<details>` мемонад", () => {
    const { container } = renderWithLocale(
      <CrmFilters toolbar={<span data-testid="toolbar">Ҷустуҷӯ</span>}>
        <input aria-label="Филтр" />
      </CrmFilters>
    );

    const toolbar = screen.getByTestId("toolbar");
    expect(toolbar).toBeInTheDocument();
    expect(container.querySelector("details")?.contains(toolbar)).toBe(false);
  });

  it("`defaultOpen` панелро кушода мегузорад", () => {
    const { container } = renderWithLocale(
      <CrmFilters defaultOpen>
        <input aria-label="Филтр" />
      </CrmFilters>
    );
    expect(container.querySelector("details")).toHaveAttribute("open");
  });
});

// --- ҷустуҷӯ -----------------------------------------------------------------

describe("CrmSearchInput", () => {
  it("формаи ҷустуҷӯ бо label-и ноаён месозад", () => {
    renderWithLocale(<CrmSearchInput value="" onChange={vi.fn()} />);

    expect(screen.getByRole("search")).toBeInTheDocument();
    const input = screen.getByLabelText(t("crm.common.search"));
    expect(input).toHaveAttribute("placeholder", t("crm.common.searchPlaceholder"));
  });

  it("таъхир зарбаҳои клавишаро ЯК дархост мекунад", () => {
    // `userEvent` ин ҷо истифода намешавад: он бо таймери сохта ба ҳам
    // мепайвандад. `fireEvent.change` худи ҳамон рӯйдоди `onChange`-ро
    // мефиристад, ки браузер медиҳад — рафтори санҷидашаванда ВОҚЕӢ мемонад.
    vi.useFakeTimers();
    const onChange = vi.fn();

    renderWithLocale(<CrmSearchInput value="" onChange={onChange} debounceMs={300} />);
    const input = screen.getByLabelText(t("crm.common.search"));

    fireEvent.change(input, { target: { value: "Кар" } });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "Карим" } });
    act(() => {
      vi.advanceTimersByTime(299);
    });
    // Зарбаи нав таймерро аз нав меандозад.
    expect(onChange).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("Карим");
  });

  it("Enter фавран, бе интизори таъхир мефиристад", () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const onSubmit = vi.fn();

    renderWithLocale(
      <CrmSearchInput value="" onChange={onChange} onSubmit={onSubmit} debounceMs={5000} />
    );

    fireEvent.change(screen.getByLabelText(t("crm.common.search")), {
      target: { value: "Карим" },
    });
    fireEvent.submit(screen.getByRole("search"));

    // Ҳеҷ таймер пеш нарафт — вале дархост аллакай рафт.
    expect(onChange).toHaveBeenCalledWith("Карим");
    expect(onSubmit).toHaveBeenCalledWith("Карим");
  });

  it("тугмаи тозакунӣ танҳо ҳангоми матни ғайрихолӣ пайдо мешавад", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderWithLocale(<CrmSearchInput value="Карим" onChange={onChange} debounceMs={5000} />);

    await user.click(screen.getByRole("button", { name: t("crm.common.clear") }));

    expect(onChange).toHaveBeenCalledWith("");
    expect(screen.getByLabelText(t("crm.common.search"))).toHaveValue("");
    expect(screen.queryByRole("button", { name: t("crm.common.clear") })).toBeNull();
  });

  it("қимати берунӣ майдонро синхрон мекунад", () => {
    const { rerender } = renderWithLocale(<CrmSearchInput value="Карим" onChange={vi.fn()} />);
    expect(screen.getByLabelText(t("crm.common.search"))).toHaveValue("Карим");

    rerender(
      <LocaleProvider>
        <CrmSearchInput value="Салим" onChange={vi.fn()} />
      </LocaleProvider>
    );
    expect(screen.getByLabelText(t("crm.common.search"))).toHaveValue("Салим");
  });

  it("`showLabel` label-ро намоён мекунад", () => {
    const { container } = renderWithLocale(
      <CrmSearchInput value="" onChange={vi.fn()} showLabel />
    );
    expect(container.querySelector("label")?.style.position).not.toBe("absolute");
  });

  it("`disabled` майдонро мебандад", () => {
    renderWithLocale(<CrmSearchInput value="Карим" onChange={vi.fn()} disabled />);

    expect(screen.getByLabelText(t("crm.common.search"))).toBeDisabled();
    expect(screen.getByRole("button", { name: t("crm.common.clear") })).toBeDisabled();
  });
});

// --- навигатсия --------------------------------------------------------------

describe("CrmBreadcrumbs", () => {
  it("сохтори `nav > ol > li`-и дуруст месозад", () => {
    const { container } = renderWithLocale(
      <CrmBreadcrumbs
        items={[
          { label: "CRM", href: "/crm" },
          { label: "Lead-ҳо", href: "/crm/leads" },
          { label: "Карим Раҳимов" },
        ]}
      />
    );

    const nav = screen.getByRole("navigation", { name: t("crm.navigation.breadcrumbs") });
    expect(nav.querySelector("ol")).not.toBeNull();
    expect(container.querySelectorAll("li")).toHaveLength(3);
  });

  it("унсури ОХИРИН истинод нест ва `aria-current=\"page\"` дорад", () => {
    renderWithLocale(
      <CrmBreadcrumbs
        items={[
          { label: "CRM", href: "/crm" },
          { label: "Карим Раҳимов", href: "/crm/contacts/1" },
        ]}
      />
    );

    expect(screen.getByRole("link", { name: "CRM" })).toHaveAttribute("href", "/crm");
    expect(screen.queryByRole("link", { name: "Карим Раҳимов" })).toBeNull();
    expect(screen.getByText("Карим Раҳимов")).toHaveAttribute("aria-current", "page");
  });

  it("ҷудокунанда аз a11y-tree пинҳон аст", () => {
    const { container } = renderWithLocale(
      <CrmBreadcrumbs items={[{ label: "CRM", href: "/crm" }, { label: "Lead-ҳо" }]} />
    );

    const separators = container.querySelectorAll('[aria-hidden="true"]');
    expect(separators).toHaveLength(1);
    expect(separators[0]?.textContent).toBe("/");
  });

  it("рӯйхати холӣ чизе render намекунад", () => {
    const { container } = renderWithLocale(<CrmBreadcrumbs items={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("номи дастраси ошкоро қабул мешавад", () => {
    renderWithLocale(
      <CrmBreadcrumbs items={[{ label: "CRM" }]} ariaLabel="Роҳи ноншикаста" />
    );
    expect(screen.getByRole("navigation", { name: "Роҳи ноншикаста" })).toBeInTheDocument();
  });
});

describe("CrmPageHeader", () => {
  it("дар саҳифа ЯК `<h1>` мемонад", () => {
    renderWithLocale(<CrmPageHeader title="Lead-ҳо" />);

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Lead-ҳо");
  });

  it("зерсарлавҳа, нишонаҳо, амалҳо ва мета render мешаванд", () => {
    renderWithLocale(
      <CrmPageHeader
        title="Карим Раҳимов"
        subtitle="Контакти шахсӣ"
        badges={<CrmStatusBadge label="Фаъол" code="active" />}
        actions={<button type="button">Таҳрир</button>}
        meta={<span>Сохта шуд: 01.01.2026</span>}
      />
    );

    expect(screen.getByText("Контакти шахсӣ")).toBeInTheDocument();
    expect(screen.getByText("Фаъол")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Таҳрир" })).toBeInTheDocument();
    expect(screen.getByText("Сохта шуд: 01.01.2026")).toBeInTheDocument();
  });

  it("истиноди бозгашт бо матни пешфарз", () => {
    renderWithLocale(<CrmPageHeader title="Таҳрир" backHref="/crm/leads" />);

    // Тирчаи «←» акнун икони `aria-hidden` аст — номи дастрас танҳо матн мемонад.
    const link = screen.getByRole("link", { name: t("crm.common.back") });
    expect(link).toHaveAttribute("href", "/crm/leads");
  });

  it("роҳи ноншикаста ҳамроҳ карда мешавад", () => {
    renderWithLocale(
      <CrmPageHeader
        title="Карим"
        breadcrumbs={[{ label: "CRM", href: "/crm" }, { label: "Контактҳо" }]}
      />
    );

    expect(
      screen.getByRole("navigation", { name: t("crm.navigation.breadcrumbs") })
    ).toBeInTheDocument();
  });

  it("роҳи холӣ render намешавад", () => {
    renderWithLocale(<CrmPageHeader title="Карим" breadcrumbs={[]} />);
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("`titleId` барои `aria-labelledby`-и минтақаҳо истифода мешавад", () => {
    renderWithLocale(<CrmPageHeader title="Lead-ҳо" titleId="crm-leads-title" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveAttribute("id", "crm-leads-title");
  });
});

// --- менюи амалҳо ------------------------------------------------------------

const MENU_ITEMS: readonly CrmActionMenuItem[] = [
  { key: "edit", label: "Таҳрир" },
  { key: "convert", label: "Табдил ба deal" },
  { key: "archive", label: "Ба бойгонӣ", tone: "danger" },
];

describe("CrmActionMenu — қарордоди WAI-ARIA", () => {
  it("тугма `aria-haspopup` ва `aria-expanded` дорад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<CrmActionMenu items={MENU_ITEMS} />);

    const trigger = screen.getByRole("button", { name: t("crm.common.actions") });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getAllByRole("menuitem")).toHaveLength(3);
  });

  it("рӯйхати холӣ тугмаи бастаро медиҳад", () => {
    renderWithLocale(<CrmActionMenu items={[]} />);

    const trigger = screen.getByRole("button", { name: t("crm.common.actions") });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveAttribute("title", t("crm.permissions.actionUnavailable"));
  });

  it("интихоби амал callback-ро даъват карда, менюро мебандад", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    renderWithLocale(
      <CrmActionMenu items={[{ key: "edit", label: "Таҳрир", onSelect }]} />
    );

    await user.click(screen.getByRole("button", { name: t("crm.common.actions") }));
    await user.click(screen.getByRole("menuitem", { name: "Таҳрир" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("унсури ғайрифаъол `aria-disabled` мегирад ва иҷро намешавад", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    renderWithLocale(
      <CrmActionMenu
        items={[
          {
            key: "archive",
            label: "Ба бойгонӣ",
            onSelect,
            disabled: true,
            disabledReason: t("crm.permissions.cannotArchive"),
          },
        ]}
      />
    );

    await user.click(screen.getByRole("button", { name: t("crm.common.actions") }));
    const item = screen.getByRole("menuitem", { name: /Ба бойгонӣ/ });
    expect(item).toHaveAttribute("aria-disabled", "true");
    expect(item).toHaveAttribute("title", t("crm.permissions.cannotArchive"));

    await user.click(item);
    expect(onSelect).not.toHaveBeenCalled();
    // Меню кушода мемонад — корбар сабабро мехонад.
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("унсури `href` ҳамчун истинод render мешавад", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <CrmActionMenu items={[{ key: "open", label: "Кушодан", href: "/crm/leads/1" }]} />
    );

    await user.click(screen.getByRole("button", { name: t("crm.common.actions") }));
    const item = screen.getByRole("menuitem", { name: "Кушодан" });
    expect(item.tagName).toBe("A");
    expect(item).toHaveAttribute("href", "/crm/leads/1");
  });

  it("↓ ва ↑ фокусро мегардонанд", async () => {
    const user = userEvent.setup();
    renderWithLocale(<CrmActionMenu items={MENU_ITEMS} />);

    await user.click(screen.getByRole("button", { name: t("crm.common.actions") }));
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Таҳрир" }));

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(
      screen.getByRole("menuitem", { name: "Табдил ба deal" })
    );

    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Таҳрир" }));
  });

  it("Home ва End ба аввал ва охир мегузаранд", async () => {
    const user = userEvent.setup();
    renderWithLocale(<CrmActionMenu items={MENU_ITEMS} />);

    await user.click(screen.getByRole("button", { name: t("crm.common.actions") }));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Ба бойгонӣ" }));

    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Таҳрир" }));
  });

  it("↓ дар тугма менюро кушода, ба унсури аввал меравад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<CrmActionMenu items={MENU_ITEMS} />);

    const trigger = screen.getByRole("button", { name: t("crm.common.actions") });
    act(() => trigger.focus());
    await user.keyboard("{ArrowDown}");

    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Таҳрир" }));
  });

  it("↑ дар тугма ба унсури ОХИРИН меравад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<CrmActionMenu items={MENU_ITEMS} />);

    act(() => screen.getByRole("button", { name: t("crm.common.actions") }).focus());
    await user.keyboard("{ArrowUp}");

    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Ба бойгонӣ" }));
  });

  it("Esc менюро мебандад ва фокусро ба тугма БАРМЕГАРДОНАД", async () => {
    const user = userEvent.setup();
    renderWithLocale(<CrmActionMenu items={MENU_ITEMS} />);

    const trigger = screen.getByRole("button", { name: t("crm.common.actions") });
    await user.click(trigger);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("Tab менюро мебандад", async () => {
    const user = userEvent.setup();
    renderWithLocale(<CrmActionMenu items={MENU_ITEMS} />);

    await user.click(screen.getByRole("button", { name: t("crm.common.actions") }));
    await user.keyboard("{Tab}");

    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("пахши берун менюро мебандад", async () => {
    const user = userEvent.setup();
    renderWithLocale(
      <>
        <CrmActionMenu items={MENU_ITEMS} />
        <button type="button">Берун</button>
      </>
    );

    await user.click(screen.getByRole("button", { name: t("crm.common.actions") }));
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Берун" }));
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("варианти `button` матни тугмаро низ нишон медиҳад", () => {
    renderWithLocale(<CrmActionMenu items={MENU_ITEMS} variant="button" label="Амалҳои сатр" />);
    expect(screen.getByRole("button", { name: /Амалҳои сатр/ })).toBeInTheDocument();
  });

  it("`disabled` тугмаро мебандад", () => {
    renderWithLocale(<CrmActionMenu items={MENU_ITEMS} disabled />);
    expect(screen.getByRole("button", { name: t("crm.common.actions") })).toBeDisabled();
  });
});
