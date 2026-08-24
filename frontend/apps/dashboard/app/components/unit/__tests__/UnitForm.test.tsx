// Тестҳои `app/components/unit/UnitForm.tsx`.
//
// ФАРЗИЯҲОИ АСОСӢ:
//  * форма ҲАМАИ майдонҳои `UnitCreateInput`-ро дастгирӣ мекунад ва онҳоро
//    маҳз бо калидҳои backend мефиристад;
//  * ҳар матни намоён аз луғат меояд (санҷиш дар ду забон);
//  * Decimal ҳамеша САТР мемонад — ҳеҷ табдил ба `number`;
//  * ҳангоми ТАҲРИР майдонҳои пул ғайрифаъоланд ва ба саҳифаи «Тағйири нарх»
//    истинод мешавад;
//  * тафтиши маҳаллӣ пеш аз дархост кор мекунад ва паёми маҳаллисозишуда медиҳад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import type { UnitCreateInput } from "@buildhub/types";
import { renderWithLocale } from "../../__tests__/_harness/render";
import { resetNavigation } from "../../__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  makeBuilding,
  makeProject,
  makeUnit,
  paginated,
  type ClientStub,
} from "../../__tests__/_harness/stubs";
import { UnitForm } from "../UnitForm";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

/** Луғатҳои иерархия, ки `useHierarchy` мепурсад. */
function hierarchyClient(): ClientStub {
  return {
    projects: vi.fn(() => Promise.resolve(paginated([makeProject({ id: "p-1" })]))),
    buildings: vi.fn(() => Promise.resolve(paginated([makeBuilding({ id: "b-1" })]))),
    unitTypes: vi.fn(() => Promise.resolve(paginated([]))),
    blocks: vi.fn(() => Promise.resolve(paginated([]))),
    entrances: vi.fn(() => Promise.resolve(paginated([]))),
    floors: vi.fn(() => Promise.resolve(paginated([]))),
  };
}

interface Harness {
  onSubmit: ReturnType<typeof vi.fn>;
  onInvalid: ReturnType<typeof vi.fn>;
  onCancel: ReturnType<typeof vi.fn>;
  user: ReturnType<typeof userEvent.setup>;
}

function renderForm(
  props: { mode?: "create" | "edit"; busy?: boolean; initial?: ReturnType<typeof makeUnit> } = {},
  locale: "tg" | "ru" | "en" = "tg"
): Harness {
  const { mode = "create", busy = false, initial } = props;
  const onSubmit = vi.fn();
  const onInvalid = vi.fn();
  const onCancel = vi.fn();
  auth.state = makeAuthState({ client: hierarchyClient() });
  renderWithLocale(
    <UnitForm
      mode={mode}
      initial={initial}
      busy={busy}
      onSubmit={onSubmit}
      onInvalid={onInvalid}
      onCancel={onCancel}
    />,
    { locale }
  );
  return { onSubmit, onInvalid, onCancel, user: userEvent.setup() };
}

/** Ҳатмиҳои формаро пур мекунад, то пешниҳод то тафтиш бирасад. */
async function fillRequired(user: Harness["user"]): Promise<void> {
  await user.type(screen.getByLabelText("Рақам *"), "101");
  await waitFor(() => expect(screen.getByLabelText("Лоиҳа *")).toBeInTheDocument());
  await user.selectOptions(screen.getByLabelText("Лоиҳа *"), "p-1");
  await waitFor(() =>
    expect(screen.getByLabelText("Бино *")).toHaveDisplayValue("Интихоб кунед")
  );
  await user.selectOptions(screen.getByLabelText("Бино *"), "b-1");
}

describe("UnitForm — sections and localized labels", () => {
  beforeEach(() => {
    resetNavigation("/units/new");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("renders all seven sections with dictionary headings", () => {
    renderForm();

    for (const title of [
      "Маълумоти асосӣ",
      "Иерархия",
      "Масоҳат ва ҳуҷраҳо",
      "Хусусиятҳо",
      "Фурӯш ва дастрасӣ",
      "Нархгузорӣ",
      "Қайдҳо",
    ]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
  });

  it("renders the same sections in Russian", () => {
    renderForm({}, "ru");

    for (const title of [
      "Основные данные",
      "Иерархия",
      "Площади и комнаты",
      "Характеристики",
      "Продажи и доступность",
      "Ценообразование",
      "Заметки",
    ]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
  });

  it("exposes every new Phase-2 field with a labelled control", () => {
    renderForm();

    for (const label of [
      "Коди дохилӣ",
      "Рақами кадастрӣ",
      "Истиноди берунӣ",
      "Хобгоҳҳо",
      "Балконҳо",
      "Масоҳати террас (м²)",
      "Масоҳати тиҷоратӣ (м²)",
      "Масоҳати вазндор (м²)",
      "Масоҳати замин (м²)",
      "Ороиш",
      "Ҳолати техникӣ",
      "Навъи манзара",
      "Бо мебел",
      "Кунҷӣ",
      "Дуошёна",
      "Дастрас барои маъюбон",
      "Тавсияшуда",
      "Дар каталоги оммавӣ",
      "Санаи дастрасӣ",
      "Мӯҳлати захира",
      "Масоҳати нархгузорӣ",
      "Навъи тахфиф",
      "Эзоҳи фурӯш",
      "Эзоҳи нарх",
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it("never prints a raw enum code in a choice list", () => {
    renderForm();

    const finishing = screen.getByLabelText("Ороиш") as HTMLSelectElement;
    const labels = Array.from(finishing.options).map((option) => option.textContent);
    expect(labels).toContain("Калид ба даст");
    expect(labels).not.toContain("turnkey");
  });
});

describe("UnitForm — create submits the new fields", () => {
  beforeEach(() => {
    resetNavigation("/units/new");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("sends every filled field with the exact backend key", async () => {
    const { onSubmit, onInvalid, user } = renderForm();

    await fillRequired(user);
    await user.type(screen.getByLabelText("Коди дохилӣ"), "INT-101");
    await user.type(screen.getByLabelText("Рақами кадастрӣ"), "01-02-03");
    await user.type(screen.getByLabelText("Истиноди берунӣ"), "CRM-9");
    await user.type(screen.getByLabelText("Ҳуҷраҳо"), "3");
    await user.type(screen.getByLabelText("Хобгоҳҳо"), "2");
    await user.type(screen.getByLabelText("Балконҳо"), "1");
    await user.type(screen.getByLabelText("Масоҳати умумӣ (м²)"), "72.5");
    await user.type(screen.getByLabelText("Масоҳати зист (м²)"), "40");
    await user.type(screen.getByLabelText("Масоҳати террас (м²)"), "3.25");
    await user.selectOptions(screen.getByLabelText("Ороиш"), "turnkey");
    await user.selectOptions(screen.getByLabelText("Навъи манзара"), "park");
    await user.selectOptions(screen.getByLabelText("Ҳолати техникӣ"), "new");
    await user.selectOptions(screen.getByLabelText("Тавсияшуда"), "1");
    await user.selectOptions(screen.getByLabelText("Дар каталоги оммавӣ"), "1");
    await user.selectOptions(screen.getByLabelText("Кунҷӣ"), "1");
    await user.selectOptions(screen.getByLabelText("Масоҳати нархгузорӣ"), "weighted");
    await user.type(screen.getByLabelText("Эзоҳи фурӯш"), "corner unit");
    await user.type(screen.getByLabelText("Эзоҳи нарх"), "campaign");
    await user.type(screen.getByLabelText("Нархи асосӣ"), "480000");
    await user.type(screen.getByLabelText("Нарх барои 1 м²"), "6620.69");
    await user.selectOptions(screen.getByLabelText("Навъи тахфиф"), "percent");
    await user.type(screen.getByLabelText("Қимати тахфиф"), "5");

    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(onInvalid).not.toHaveBeenCalled();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));

    const body = onSubmit.mock.calls[0]?.[0] as UnitCreateInput;
    expect(body).toMatchObject({
      project: "p-1",
      building: "b-1",
      number: "101",
      internal_code: "INT-101",
      cadastral_number: "01-02-03",
      external_reference: "CRM-9",
      rooms: 3,
      bedrooms: 2,
      balconies_count: 1,
      finishing_type: "turnkey",
      view_type: "park",
      condition: "new",
      is_featured: true,
      is_public: true,
      is_corner: true,
      pricing_area_type: "weighted",
      sales_note: "corner unit",
      price_note: "campaign",
      discount_type: "percent",
      currency: "TJS",
    });
    // Decimal ҳамеша сатр мемонад.
    expect(body.total_area).toBe("72.5");
    expect(body.terrace_area).toBe("3.25");
    expect(body.base_price).toBe("480000");
    expect(body.price_per_m2).toBe("6620.69");
    expect(body.discount_value).toBe("5");
    expect(typeof body.total_area).toBe("string");
    expect(typeof body.base_price).toBe("string");
  }, 10_000);

  it("sends an availability date and a future reservation deadline", async () => {
    const { onSubmit, onInvalid, user } = renderForm();

    await fillRequired(user);
    await user.type(screen.getByLabelText("Санаи дастрасӣ"), "2027-03-01");
    await user.type(screen.getByLabelText("Мӯҳлати захира"), "2027-03-01T12:00");

    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(onInvalid).not.toHaveBeenCalled();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));

    const body = onSubmit.mock.calls[0]?.[0] as UnitCreateInput;
    expect(body.availability_date).toBe("2027-03-01");
    expect(body.reservation_expires_at).toMatch(/^2027-03-01T/);
  });

  it("sends null instead of an empty string for optional relations and areas", async () => {
    const { onSubmit, user } = renderForm();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const body = onSubmit.mock.calls[0]?.[0] as UnitCreateInput;
    expect(body.block).toBeNull();
    expect(body.entrance).toBeNull();
    expect(body.floor).toBeNull();
    expect(body.unit_type).toBeNull();
    expect(body.total_area).toBeNull();
    expect(body.reservation_expires_at).toBeNull();
    expect(body.availability_date).toBeNull();
  });
});

describe("UnitForm — client-side validation", () => {
  beforeEach(() => {
    resetNavigation("/units/new");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("rejects more bedrooms than rooms with a localized message", async () => {
    const { onSubmit, onInvalid, user } = renderForm();

    await fillRequired(user);
    await user.type(screen.getByLabelText("Ҳуҷраҳо"), "2");
    await user.type(screen.getByLabelText("Хобгоҳҳо"), "3");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith(
      "Хобгоҳҳо: Шумораи хобгоҳҳо аз шумораи ҳуҷраҳо зиёд буда наметавонад"
    );
  });

  it("rejects a living area larger than the total area", async () => {
    const { onSubmit, onInvalid, user } = renderForm();

    await fillRequired(user);
    await user.type(screen.getByLabelText("Масоҳати умумӣ (м²)"), "50");
    await user.type(screen.getByLabelText("Масоҳати зист (м²)"), "60");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith("Масоҳати зист (м²): Аз масоҳати умумӣ зиёд буда наметавонад");
  });

  it("rejects a living plus kitchen area larger than the total area", async () => {
    const { onSubmit, onInvalid, user } = renderForm();

    await fillRequired(user);
    await user.type(screen.getByLabelText("Масоҳати умумӣ (м²)"), "50");
    await user.type(screen.getByLabelText("Масоҳати зист (м²)"), "30");
    await user.type(screen.getByLabelText("Масоҳати ошхона (м²)"), "25");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith(
      "Масоҳати зист (м²): Ҷамъи масоҳати зист ва ошхона аз масоҳати умумӣ зиёд буда наметавонад"
    );
  });

  it("rejects a negative area", async () => {
    const { onSubmit, onInvalid, user } = renderForm();

    await fillRequired(user);
    await user.type(screen.getByLabelText("Масоҳати умумӣ (м²)"), "-5");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith("Масоҳати умумӣ (м²): Қимат манфӣ буда наметавонад");
  });

  it("rejects a reservation deadline in the past", async () => {
    const { onSubmit, onInvalid, user } = renderForm();

    await fillRequired(user);
    await user.type(screen.getByLabelText("Мӯҳлати захира"), "2020-01-01T10:00");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith("Мӯҳлати захира: Мӯҳлати захира бояд дар оянда бошад");
  });

  it("rejects a non-numeric decimal with the validation message", async () => {
    const { onSubmit, onInvalid, user } = renderForm();

    await fillRequired(user);
    await user.type(screen.getByLabelText("Масоҳати умумӣ (м²)"), "12,5,7");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith("Маълумот нодуруст аст. — Масоҳати умумӣ (м²)");
  });
});

describe("UnitForm — edit mode", () => {
  beforeEach(() => {
    resetNavigation("/units/u-1/edit");
  });

  afterEach(() => {
    auth.state = null;
  });

  const UNIT = makeUnit({
    id: "u-1",
    internal_code: "INT-101",
    cadastral_number: "77-01",
    external_reference: "CRM-1",
    sales_note: "keep",
    price_note: "no change",
  });

  it("prefills the new fields from the loaded unit", () => {
    renderForm({ mode: "edit", initial: UNIT });

    expect(screen.getByLabelText("Коди дохилӣ")).toHaveValue("INT-101");
    expect(screen.getByLabelText("Рақами кадастрӣ")).toHaveValue("77-01");
    expect(screen.getByLabelText("Истиноди берунӣ")).toHaveValue("CRM-1");
    expect(screen.getByLabelText("Хобгоҳҳо")).toHaveValue("2");
    expect(screen.getByLabelText("Ороиш")).toHaveValue("finished");
    expect(screen.getByLabelText("Эзоҳи фурӯш")).toHaveValue("keep");
    expect(screen.getByLabelText("Эзоҳи нарх")).toHaveValue("no change");
  });

  it("disables the money fields and links to the pricing page", () => {
    renderForm({ mode: "edit", initial: UNIT });

    expect(screen.getByLabelText("Нархи асосӣ")).toBeDisabled();
    expect(screen.getByLabelText("Нарх барои 1 м²")).toBeDisabled();
    expect(screen.getByLabelText("Асъор")).toBeDisabled();
    expect(screen.getByLabelText("Навъи тахфиф")).toBeDisabled();
    expect(screen.getByLabelText("Қимати тахфиф")).toBeDisabled();
    expect(screen.getByRole("link", { name: "Тағйири нарх" })).toHaveAttribute(
      "href",
      "/units/u-1/pricing"
    );
    // `pricing_area_type` дар `UnitWriteSerializer` мемонад — он тағйирёбанда аст.
    expect(screen.getByLabelText("Масоҳати нархгузорӣ")).toBeEnabled();
  });

  it("never sends the money fields on update", async () => {
    const { onSubmit, user } = renderForm({ mode: "edit", initial: UNIT });

    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const body = onSubmit.mock.calls[0]?.[0] as UnitCreateInput;
    expect(body.base_price).toBeUndefined();
    expect(body.price_per_m2).toBeUndefined();
    expect(body.currency).toBeUndefined();
    expect(body.discount_type).toBeUndefined();
    expect(body.discount_value).toBeUndefined();
    // Вале майдонҳои домен мераванд.
    expect(body.internal_code).toBe("INT-101");
    expect(body.pricing_area_type).toBe("total");
  });
});

describe("UnitForm — double submit protection", () => {
  beforeEach(() => {
    resetNavigation("/units/new");
  });

  afterEach(() => {
    auth.state = null;
  });

  it("disables both buttons and shows the saving label while busy", () => {
    renderForm({ busy: true });

    expect(screen.getByRole("button", { name: "Нигоҳ дошта истодааст..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Бекор кардан" })).toBeDisabled();
  });

  it("ignores a submit that arrives while a request is in flight", async () => {
    const { onSubmit, user } = renderForm({ busy: true });

    const form = document.querySelector("form");
    expect(form).not.toBeNull();
    // Тугма ғайрифаъол аст, вале форма метавонад бо `Enter` низ фиристода шавад.
    await user.type(screen.getByLabelText("Рақам *"), "101{Enter}");

    expect(onSubmit).not.toHaveBeenCalled();
  });
});
