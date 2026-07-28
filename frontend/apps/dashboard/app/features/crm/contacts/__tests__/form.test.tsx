// Тестҳои формаи контакт.
//
// Панҷ фарзияи ҳалкунанда:
//   1. валидатсияи МАҲАЛЛӢ дархостро нигоҳ медорад ва хаторо дар назди майдон
//      мегузорад (`aria-invalid` + `role="alert"`);
//   2. хатои СЕРВЕР ба ҳамон майдон меафтад (`crmFieldErrors`);
//   3. 409 `duplicate_contact` хато НЕСТ, балки ОГОҲӢ бо истинод ва имкони
//      `force` — ва `force` бе иҷозат умуман пешниҳод намешавад;
//   4. майдонҳои НИҚОБШУДА ҳеҷ гоҳ ба бадан намеафтанд (вагарна ниқоб ба ҷои
//      рақами воқеӣ дар база менишаст);
//   5. `PATCH` ҳатман `expected_version` дорад ва 409 `stale_version` диалоги
//      ихтилофро мекушояд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import type { ContactDetail } from "@buildhub/types";
import { deferred } from "../../../../components/__tests__/_harness/stubs";
import {
  apiError,
  contactDetail,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "./_support";
import { ContactForm } from "../ContactForm";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

function lastWrite(calls: readonly RecordedCall[]): RecordedCall | undefined {
  return [...calls].reverse().find((call) => call.method === "POST" || call.method === "PATCH");
}

beforeEach(() => {
  resetNavigation("/crm/contacts/new");
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("ContactForm — валидатсия", () => {
  it("бе ном дархост намефиристад ва хаторо дар назди майдон мегузорад", async () => {
    const { auth: state, calls } = setupCrm({ permissions: ["crm_contact.create"] });
    auth.state = state;

    renderCrm(<ContactForm contact={null} onSaved={vi.fn()} onCancel={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    expect(await screen.findByText(t("crm.contacts.error.nameRequired"))).toBeInTheDocument();
    expect(screen.getByLabelText(t("crm.contacts.field.firstName"))).toHaveAttribute("aria-invalid", "true");
    expect(lastWrite(calls)).toBeUndefined();
  });

  it("барои ташкилот номи ташкилотро талаб мекунад", async () => {
    const { auth: state, calls } = setupCrm({ permissions: ["crm_contact.create"] });
    auth.state = state;

    renderCrm(<ContactForm contact={null} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByLabelText(t("crm.contacts.field.contactType"))).toBeInTheDocument()
    );

    await userEvent.selectOptions(
      screen.getByLabelText(t("crm.contacts.field.contactType")),
      "company"
    );
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    expect(
      await screen.findByText(t("crm.contacts.error.organizationRequired"))
    ).toBeInTheDocument();
    expect(lastWrite(calls)).toBeUndefined();
  });

  it("хатои валидатсияи СЕРВЕР ба худи майдон меафтад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.create"],
      routes: [
        {
          method: "POST",
          path: "/crm/contacts/",
          respond: () => {
            throw apiError(400, "validation_error", [
              { field: "email", code: "invalid_email", message: "bad" },
            ]);
          },
        },
      ],
    });
    auth.state = state;

    renderCrm(<ContactForm contact={null} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(t("crm.contacts.field.firstName")), "Карим");
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    expect(await screen.findByText(t("crm.validation.invalidEmail"))).toBeInTheDocument();
    expect(screen.getByLabelText(t("crm.contacts.field.email"))).toHaveAttribute(
      "aria-invalid",
      "true"
    );
  });
});

describe("ContactForm — дубликат", () => {
  const duplicateRoutes = (attempts: { value: number }) => [
    {
      method: "POST" as const,
      path: "/crm/contacts/",
      respond: ({ body }: { body: unknown }) => {
        attempts.value += 1;
        const forced = (body as { force?: boolean }).force === true;
        if (forced) return contactDetail({ id: "c-new" });
        throw apiError(409, "duplicate_contact", {
          reason: "duplicate_contact",
          duplicate_ids: ["c-9"],
          duplicates: [{ id: "c-9", display_name: "Алиев Карим", matched_on: ["phone"] }],
          force_permission: "crm_contact.merge",
        });
      },
    },
  ];

  it("огоҳии дубликатро бо истинод ба контакти мавҷуда нишон медиҳад", async () => {
    const attempts = { value: 0 };
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.create"],
      routes: duplicateRoutes(attempts),
    });
    auth.state = state;

    renderCrm(<ContactForm contact={null} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(t("crm.contacts.field.firstName")), "Карим");
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    expect(await screen.findByText(t("crm.contacts.duplicate.title"))).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Алиев Карим" });
    expect(link).toHaveAttribute("href", "/crm/contacts/c-9");
    // Матни «мувофиқат аз рӯи телефон» маҳз дар ҳамон сатри номзад аст;
    // ҷустуҷӯ ба он маҳдуд мешавад, вагарна матни ёрирасони майдонҳо низ меафтад.
    const item = link.closest("li");
    expect(item).not.toBeNull();
    expect(item?.textContent).toContain(t("crm.contacts.duplicate.match.phone"));
  });

  it("бе иҷозати `merge` тугмаи «ба ҳар ҳол созед» нест", async () => {
    const attempts = { value: 0 };
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.create"],
      routes: duplicateRoutes(attempts),
    });
    auth.state = state;

    renderCrm(<ContactForm contact={null} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(t("crm.contacts.field.firstName")), "Карим");
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    expect(await screen.findByText(t("crm.contacts.duplicate.forceDenied"))).toBeInTheDocument();
    expect(
      screen.queryByLabelText(t("crm.contacts.duplicate.force"))
    ).not.toBeInTheDocument();
  });

  it("бо иҷозат `force: true` фиристода мешавад ва контакт сохта мешавад", async () => {
    const attempts = { value: 0 };
    const onSaved = vi.fn();
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.create", "crm_contact.merge"],
      routes: duplicateRoutes(attempts),
    });
    auth.state = state;

    renderCrm(<ContactForm contact={null} onSaved={onSaved} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(t("crm.contacts.field.firstName")), "Карим");
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    const force = await screen.findByLabelText(t("crm.contacts.duplicate.force"));
    await userEvent.click(force);
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(lastWrite(calls)?.body).toMatchObject({ force: true });
    expect(attempts.value).toBe(2);
  });
});

describe("ContactForm — маълумоти ҳассос", () => {
  it("майдони ниқобшуда read-only аст ва ба бадан НАМЕАФТАД", async () => {
    const masked = contactDetail({
      sensitive_masked: true,
      primary_phone: "+992•••••6161",
      email: "k•••@example.com",
      notes: "•••",
    });
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.update"],
      routes: [
        { method: "PATCH", path: "/crm/contacts/c-1/", respond: () => contactDetail({ row_version: 4 }) },
      ],
    });
    auth.state = state;

    renderCrm(<ContactForm contact={masked} onSaved={vi.fn()} onCancel={vi.fn()} />);

    const phone = screen.getByLabelText(t("crm.contacts.field.primaryPhone"));
    expect(phone).toHaveAttribute("readonly");
    expect(phone).toHaveValue("+992•••••6161");
    expect(screen.getByText(t("crm.permissions.sensitiveHidden"))).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(lastWrite(calls)).toBeDefined());
    const body = lastWrite(calls)?.body as Record<string, unknown>;
    expect(body).not.toHaveProperty("primary_phone");
    expect(body).not.toHaveProperty("email");
    expect(body).not.toHaveProperty("document_reference");
    expect(body).not.toHaveProperty("notes");
    // Версия ҳатман дар бадан аст — бе он backend 400 `expected_version_required`.
    expect(body).toMatchObject({ expected_version: 3 });
  });

  it("бе ниқоб майдонҳои ҳассос ба бадан меафтанд", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.update", "crm_contact.view_sensitive"],
      routes: [
        { method: "PATCH", path: "/crm/contacts/c-1/", respond: () => contactDetail({ row_version: 4 }) },
      ],
    });
    auth.state = state;

    renderCrm(<ContactForm contact={contactDetail()} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(lastWrite(calls)).toBeDefined());
    expect(lastWrite(calls)?.body).toMatchObject({
      primary_phone: "992446006161",
      email: "karim@example.com",
    });
  });
});

describe("ContactForm — ихтилофи версия", () => {
  it("409 `stale_version` диалоги ихтилофро мекушояд", async () => {
    const onReload = vi.fn();
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.update"],
      routes: [
        {
          method: "PATCH",
          path: "/crm/contacts/c-1/",
          respond: () => {
            throw apiError(409, "stale_version", { expected: 3, current: 5 });
          },
        },
      ],
    });
    auth.state = state;

    renderCrm(
      <ContactForm contact={contactDetail()} onSaved={vi.fn()} onCancel={vi.fn()} onReload={onReload} />
    );
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    // Паём ду ҷо пайдо мешавад — дар сарлавҳаи хатоҳои форма ва дар худи
    // диалог. Барои тест муҳим маҳз ДИАЛОГ аст.
    const dialog = await screen.findByRole("dialog", { name: t("crm.errors.title") });
    expect(within(dialog).getByText(t("crm.errors.stale_version"))).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: t("crm.errors.reload") })
    ).toBeInTheDocument();
  });

  it("submit-и дукарата ду дархост намезанад", async () => {
    // Ваъдаи «ҳанӯз ҳал нашуда» — маҳз ҳамин фосила байни клики аввал ва
    // render-и нав аст, ки дар он клики дуюм пештар мегузашт.
    const pending = deferred<ContactDetail>();
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.create"],
      routes: [{ method: "POST", path: "/crm/contacts/", respond: () => pending.promise }],
    });
    auth.state = state;

    const onSaved = vi.fn();
    renderCrm(<ContactForm contact={null} onSaved={onSaved} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(t("crm.contacts.field.firstName")), "Карим");

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.saving") }));

    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);

    pending.resolve(contactDetail());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
  });
});
