// Тестҳои се ҳолати муштараки саҳифа:
// `CrmEmptyState`, `CrmErrorState`, `CrmLoadingState` (+ `CrmSkeleton`).
//
// ФАРЗИЯҲО:
//   * «ҳанӯз маълумот нест» ва «натиҷа ёфт нашуд» ду ҳолати ТАМОМАН ФАРҚКУНАНДА
//     мебошанд — бо як матн корбар филтри фаъолро намедид;
//   * ҳар хато `request_id` дорад, вагарна дастгирӣ сатри мувофиқро дар лог
//     ёфта наметавонад; тугмаи нусха роҳи ДУЮМи воқеӣ дорад (интихоби матн),
//     на «заглушка»;
//   * скелет ҳамеша `aria-hidden` аст ва матни зинда дар `role="status"` мемонад
//     — вагарна саҳифа барои screen reader «хомӯш» мешуд.

import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { CrmEmptyState } from "../components/CrmEmptyState";
import { CrmErrorState } from "../components/CrmErrorState";
import { CrmLoadingState, CrmSkeleton } from "../components/CrmLoadingState";
import { CRM_STYLE_ELEMENT_ID } from "../components/styles";

const t = (key: string): string => translate("tg", key);

/** `navigator.clipboard`-ро муваққатан иваз мекунад ва барқарорсозро медиҳад. */
function withClipboard(writeText: (value: string) => Promise<void>): () => void {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  return () => {
    if (descriptor) Object.defineProperty(navigator, "clipboard", descriptor);
    else Reflect.deleteProperty(navigator, "clipboard");
  };
}

/**
 * Унсури HTML аз `querySelector` бо навъи дақиқ.
 *
 * Ба ҷои `as` санҷиши ошкоро гузошта мешавад — агар унсур набошад, тест бо
 * паёми возеҳ меафтад, на бо «Cannot read properties of null».
 */
function requireHtml(node: Element | null | undefined): HTMLElement {
  if (!(node instanceof HTMLElement)) throw new Error("унсури интизорӣ ёфт нашуд");
  return node;
}

afterEach(() => {
  vi.restoreAllMocks();
});

// --- CrmEmptyState -----------------------------------------------------------

describe("CrmEmptyState", () => {
  it("пешфарз «ҳанӯз маълумот нест» аст", () => {
    const { container } = renderWithLocale(<CrmEmptyState />);

    expect(screen.getByText(t("crm.common.emptyTitle"))).toBeInTheDocument();
    expect(screen.getByText(t("crm.common.emptyHint"))).toBeInTheDocument();
    expect(container.querySelector('[data-variant="empty"]')).not.toBeNull();
  });

  it("`noResults` матни ТАМОМАН ДИГАР медиҳад", () => {
    const { container } = renderWithLocale(<CrmEmptyState variant="noResults" />);

    expect(screen.getByText(t("crm.common.noResults"))).toBeInTheDocument();
    expect(screen.getByText(t("crm.common.noResultsHint"))).toBeInTheDocument();
    expect(screen.queryByText(t("crm.common.emptyTitle"))).toBeNull();
    expect(container.querySelector('[data-variant="noResults"]')).not.toBeNull();
  });

  it("ду вариант матнҳои гуногун доранд (як матн барои ҳарду кофӣ нест)", () => {
    expect(t("crm.common.emptyTitle")).not.toBe(t("crm.common.noResults"));
    expect(t("crm.common.emptyHint")).not.toBe(t("crm.common.noResultsHint"));
  });

  it("матни ошкоро аз пешфарз болотар аст", () => {
    renderWithLocale(<CrmEmptyState title="Ҳанӯз контакт нест" hint="Аввалин контактро созед" />);

    expect(screen.getByText("Ҳанӯз контакт нест")).toBeInTheDocument();
    expect(screen.queryByText(t("crm.common.emptyTitle"))).toBeNull();
  });

  it("тугмаи амал аз берун меояд", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderWithLocale(
      <CrmEmptyState action={<button type="button" onClick={onClick}>Сохтан</button>} />
    );

    await user.click(screen.getByRole("button", { name: "Сохтан" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("иконка ороишӣ аст ва аз a11y-tree пинҳон мемонад", () => {
    const { container } = renderWithLocale(<CrmEmptyState icon="📋" />);

    const icon = container.querySelector('[aria-hidden="true"]');
    expect(icon).not.toBeNull();
    expect(icon?.textContent).toBe("📋");
  });

  it("`compact` ҷои камтар мегирад", () => {
    const { container } = renderWithLocale(<CrmEmptyState compact />);
    expect(requireHtml(container.querySelector('[data-variant="empty"]')).style.padding).toBe(
      "20px 12px"
    );
  });

  it("бе `compact` ҷои бештар мегирад", () => {
    const { container } = renderWithLocale(<CrmEmptyState />);
    expect(requireHtml(container.querySelector('[data-variant="empty"]')).style.padding).toBe(
      "40px 16px"
    );
  });
});

// --- CrmErrorState -----------------------------------------------------------

describe("CrmErrorState — вариантҳо ва матн", () => {
  it("`role=\"alert\"` дорад, то screen reader фавран эълон кунад", () => {
    renderWithLocale(<CrmErrorState message="Хатои сервер" />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(t("crm.common.errorTitle"));
    expect(alert).toHaveTextContent("Хатои сервер");
  });

  it("варианти `forbidden` матни худро мегирад", () => {
    const { container } = renderWithLocale(<CrmErrorState variant="forbidden" />);

    expect(screen.getByText(t("crm.common.forbiddenTitle"))).toBeInTheDocument();
    expect(screen.getByText(t("crm.common.forbiddenHint"))).toBeInTheDocument();
    expect(container.querySelector('[data-variant="forbidden"]')).not.toBeNull();
  });

  it("варианти `notFound` матни худро мегирад", () => {
    renderWithLocale(<CrmErrorState variant="notFound" />);

    expect(screen.getByText(t("crm.common.notFoundTitle"))).toBeInTheDocument();
    expect(screen.getByText(t("crm.common.notFoundHint"))).toBeInTheDocument();
  });

  it("ҳар се вариант матни ФАРҚКУНАНДА доранд", () => {
    const titles = [
      t("crm.common.errorTitle"),
      t("crm.common.forbiddenTitle"),
      t("crm.common.notFoundTitle"),
    ];
    expect(new Set(titles).size).toBe(3);
  });

  it("сарлавҳа ва тавзеҳи ошкоро қабул мешаванд", () => {
    renderWithLocale(<CrmErrorState title="Сарлавҳаи ман" hint="Тавзеҳи ман" />);

    expect(screen.getByText("Сарлавҳаи ман")).toBeInTheDocument();
    expect(screen.getByText("Тавзеҳи ман")).toBeInTheDocument();
  });

  it("блоки `details` render мешавад", () => {
    renderWithLocale(
      <CrmErrorState message="Хато" details={<p>Майдони «Почта» нодуруст аст</p>} />
    );
    expect(screen.getByText("Майдони «Почта» нодуруст аст")).toBeInTheDocument();
  });

  it("бе `message` танҳо сарлавҳа ва тавзеҳ мемонанд", () => {
    renderWithLocale(<CrmErrorState />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(t("crm.common.errorTitle"));
    expect(alert).toHaveTextContent(t("crm.common.errorHint"));
  });
});

describe("CrmErrorState — `request_id` ва нусхабардорӣ", () => {
  it("рамзи дархост бо нишонаи худ намоён мешавад", () => {
    renderWithLocale(<CrmErrorState message="Хато" requestId="req-abc-123" />);

    expect(screen.getByText("req-abc-123")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(t("crm.errors.requestId"));
  });

  it("бе `requestId` тугмаи нусха умуман нест", () => {
    renderWithLocale(<CrmErrorState message="Хато" />);
    expect(screen.queryByRole("button", { name: t("crm.errors.copyRequestId") })).toBeNull();
  });

  it("тугмаи нусха матнро ба clipboard мефиристад", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(() => Promise.resolve());
    const restore = withClipboard(writeText);

    try {
      renderWithLocale(<CrmErrorState message="Хато" requestId="req-abc-123" />);
      await user.click(screen.getByRole("button", { name: t("crm.errors.copyRequestId") }));

      expect(writeText).toHaveBeenCalledWith("req-abc-123");
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: t("crm.errors.requestIdCopied") })
        ).toBeInTheDocument()
      );
    } finally {
      restore();
    }
  });

  it("агар clipboard рад кунад, матн ИНТИХОБ мешавад (роҳи дуюми воқеӣ)", async () => {
    const user = userEvent.setup();
    const restore = withClipboard(() => Promise.reject(new Error("рад шуд")));

    try {
      renderWithLocale(<CrmErrorState message="Хато" requestId="req-abc-123" />);
      await user.click(screen.getByRole("button", { name: t("crm.errors.copyRequestId") }));

      await waitFor(() =>
        expect(window.getSelection()?.toString()).toContain("req-abc-123")
      );
      // Матн ҳамчун «нусха гирифта шуд» эълон намешавад — он воқеан нашуд.
      expect(
        screen.getByRole("button", { name: t("crm.errors.copyRequestId") })
      ).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it("бе clipboard API низ хато намедиҳад", async () => {
    const user = userEvent.setup();
    const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });

    try {
      renderWithLocale(<CrmErrorState message="Хато" requestId="req-abc-123" />);
      await user.click(screen.getByRole("button", { name: t("crm.errors.copyRequestId") }));
      expect(window.getSelection()?.toString()).toContain("req-abc-123");
    } finally {
      if (descriptor) Object.defineProperty(navigator, "clipboard", descriptor);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  });
});

describe("CrmErrorState — амалҳо", () => {
  it("тугмаи такрор `onRetry`-ро даъват мекунад", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    renderWithLocale(<CrmErrorState message="Хато" onRetry={onRetry} />);

    await user.click(screen.getByRole("button", { name: t("crm.common.retry") }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("матни тугмаи такрорро иваз кардан мумкин аст", () => {
    renderWithLocale(
      <CrmErrorState message="Хато" onRetry={vi.fn()} retryLabel="Саҳифаро нав кардан" />
    );
    expect(screen.getByRole("button", { name: "Саҳифаро нав кардан" })).toBeInTheDocument();
  });

  it("амали иловагӣ render мешавад", () => {
    renderWithLocale(
      <CrmErrorState message="Хато" action={<button type="button">Бозгашт ба рӯйхат</button>} />
    );
    expect(screen.getByRole("button", { name: "Бозгашт ба рӯйхат" })).toBeInTheDocument();
  });

  it("бе `onRetry` ва бе `action` ҳеҷ тугма нест", () => {
    renderWithLocale(<CrmErrorState message="Хато" />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

// --- CrmLoadingState ---------------------------------------------------------

describe("CrmLoadingState", () => {
  it("боркуниро бо `role=\"status\"` эълон мекунад", () => {
    renderWithLocale(<CrmLoadingState />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(t("crm.common.loading"));
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-busy", "true");
  });

  it("шумораи хатҳои скелет идорашаванда аст", () => {
    const { container } = renderWithLocale(<CrmLoadingState rows={5} />);
    expect(container.querySelectorAll(".crm-skeleton")).toHaveLength(5);
  });

  it("ҳадди ақал як хат мемонад", () => {
    const { container } = renderWithLocale(<CrmLoadingState rows={0} />);
    expect(container.querySelectorAll(".crm-skeleton")).toHaveLength(1);
  });

  it("матни эълони ошкоро қабул мешавад", () => {
    renderWithLocale(<CrmLoadingState label="Лента бор шуда истодааст" />);
    expect(screen.getByRole("status")).toHaveTextContent("Лента бор шуда истодааст");
  });

  it("варианти `inline` як хат ва матни хира дорад", () => {
    const { container } = renderWithLocale(<CrmLoadingState variant="inline" />);

    expect(container.querySelectorAll(".crm-skeleton")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent(t("crm.common.loading"));
  });

  it("варианти `panel` чорчӯбаи панелро мегирад", () => {
    renderWithLocale(<CrmLoadingState variant="panel" />);
    const status = screen.getByRole("status");
    // Панел дар системаи дизайн радиуси 8 дорад (`panelStyle`-и `@buildhub/ui`).
    expect(status.style.borderRadius).toBe("8px");
    expect(status.style.padding).toBe("20px");
  });

  it("скелет ҳамеша аз a11y-tree пинҳон аст", () => {
    const { container } = renderWithLocale(<CrmLoadingState rows={3} />);

    for (const node of container.querySelectorAll(".crm-skeleton")) {
      expect(node).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("варақаи CSS-и муштарак ворид мешавад", () => {
    renderWithLocale(<CrmLoadingState />);

    const style = document.getElementById(CRM_STYLE_ELEMENT_ID);
    expect(style).not.toBeNull();
    expect(style?.textContent).toContain(".crm-skeleton");
    // Аниматсия барои корбарони ҳассос хомӯш мешавад.
    expect(style?.textContent).toContain("prefers-reduced-motion");
  });
});

describe("CrmSkeleton", () => {
  it("бари пешфарз ва баландии пешфарз дорад", () => {
    const { container } = renderWithLocale(<CrmSkeleton />);
    const node = requireHtml(container.querySelector(".crm-skeleton"));

    expect(node.style.width).toBe("100%");
    expect(node.style.height).toBe("12px");
  });

  it("бари рақамӣ ва сатрӣ ҳарду кор мекунанд", () => {
    const { container } = renderWithLocale(
      <>
        <CrmSkeleton width={80} height={16} />
        <CrmSkeleton width="60%" />
      </>
    );

    const nodes = [...container.querySelectorAll(".crm-skeleton")];
    expect(requireHtml(nodes[0]).style.width).toBe("80px");
    expect(requireHtml(nodes[0]).style.height).toBe("16px");
    expect(requireHtml(nodes[1]).style.width).toBe("60%");
  });

  it("матни воқеӣ надорад — он дар `role=\"status\"` мемонад", () => {
    const { container } = renderWithLocale(<CrmSkeleton />);
    expect(container.querySelector(".crm-skeleton")?.textContent).toBe("");
  });
});
