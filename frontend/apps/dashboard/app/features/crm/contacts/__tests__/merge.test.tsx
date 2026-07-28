// Тестҳои ҷараёни муттаҳидсозии контактҳо.
//
// Чор чизи ҳалкунанда санҷида мешавад:
//   1. номзадҳо аз endpoint-и ВОҚЕИИ `.../duplicates/` меоянд;
//   2. муқоисаи майдонҳо интихоби воқеӣ месозад ва танҳо майдонҳои ФАРҚКУНАНДА
//      интихобшаванда мемонанд;
//   3. дархост ҲАРДУ версияро мебарад (`expected_version` + `expected_source_version`)
//      — бе ин муттаҳидсозӣ тағйири ҳамзамони манбаъро хомӯшона гум мекард;
//   4. сабаб ҲАТМист (қарордоди сервер).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import {
  contactDetail,
  contactListItem,
  page,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "./_support";
import { ContactMergeDialog } from "../ContactMergeDialog";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const target = contactDetail({ id: "c-1", display_name: "Алиев Карим", city: "Душанбе", row_version: 3 });
const source = contactDetail({
  id: "c-9",
  display_name: "Алиев К.",
  city: "Хуҷанд",
  first_name: "Карим",
  last_name: "Алиев",
  row_version: 7,
});

function mergeRoutes() {
  return [
    {
      method: "GET" as const,
      path: "/crm/contacts/c-1/duplicates/",
      respond: () => page([contactListItem({ id: "c-9", display_name: "Алиев К." })]),
    },
    { method: "GET" as const, path: "/crm/contacts/c-9/", respond: () => source },
    { method: "GET" as const, path: "/crm/leads/", respond: () => page([], 4) },
    {
      method: "POST" as const,
      path: "/crm/contacts/c-1/merge/",
      respond: () => contactDetail({ id: "c-1", row_version: 4 }),
    },
  ];
}

function lastMerge(calls: readonly RecordedCall[]): RecordedCall | undefined {
  return [...calls].reverse().find((call) => call.path === "/crm/contacts/c-1/merge/");
}

beforeEach(() => {
  resetNavigation("/crm/contacts/c-1");
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("ContactMergeDialog", () => {
  it("номзадҳоро аз endpoint-и дубликатҳо мегирад", async () => {
    const { auth: state } = setupCrm({ permissions: ["crm_contact.merge"], routes: mergeRoutes() });
    auth.state = state;

    renderCrm(<ContactMergeDialog target={target} onClose={vi.fn()} onMerged={vi.fn()} />);

    expect(await screen.findByText("Алиев К.")).toBeInTheDocument();
  });

  it("баъди интихоби манбаъ майдонҳоро муқоиса мекунад ва якхелаҳоро қулф мекунад", async () => {
    const { auth: state } = setupCrm({ permissions: ["crm_contact.merge"], routes: mergeRoutes() });
    auth.state = state;

    renderCrm(<ContactMergeDialog target={target} onClose={vi.fn()} onMerged={vi.fn()} />);
    await userEvent.click(await screen.findByRole("button", { name: t("crm.common.select") }));

    // Шаҳр фарқ мекунад — интихоб дастрас аст.
    const cityFromSource = await screen.findByRole("radio", {
      name: `${t("crm.contacts.field.city")}: ${t("crm.contacts.merge.useSource")}`,
    });
    expect(cityFromSource).toBeEnabled();

    // Ном якхела аст — интихоб маъно надорад ва қулф аст.
    const nameFromSource = screen.getByRole("radio", {
      name: `${t("crm.contacts.field.firstName")}: ${t("crm.contacts.merge.useSource")}`,
    });
    expect(nameFromSource).toBeDisabled();
  });

  it("шумораи ВОҚЕИИ lead-ҳои манбаъро ҳамчун пешнамоиши истинодҳо нишон медиҳад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.merge"],
      routes: mergeRoutes(),
    });
    auth.state = state;

    renderCrm(<ContactMergeDialog target={target} onClose={vi.fn()} onMerged={vi.fn()} />);
    await userEvent.click(await screen.findByRole("button", { name: t("crm.common.select") }));

    expect(
      await screen.findByText(`${t("crm.contacts.merge.leadsCount")}: 4`)
    ).toBeInTheDocument();
    const leadCall = calls.find((call) => call.path === "/crm/leads/");
    expect(leadCall?.params).toMatchObject({ contact: "c-9" });
  });

  it("бе сабаб тугмаи тасдиқ баста аст", async () => {
    const { auth: state } = setupCrm({ permissions: ["crm_contact.merge"], routes: mergeRoutes() });
    auth.state = state;

    renderCrm(<ContactMergeDialog target={target} onClose={vi.fn()} onMerged={vi.fn()} />);
    await userEvent.click(await screen.findByRole("button", { name: t("crm.common.select") }));

    const confirm = await screen.findByRole("button", { name: t("crm.contacts.merge.confirm") });
    expect(confirm).toBeDisabled();
  });

  it("ҲАРДУ версия ва интихоби майдонҳоро мефиристад", async () => {
    const onMerged = vi.fn();
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_contact.merge"],
      routes: mergeRoutes(),
    });
    auth.state = state;

    renderCrm(<ContactMergeDialog target={target} onClose={vi.fn()} onMerged={onMerged} />);
    await userEvent.click(await screen.findByRole("button", { name: t("crm.common.select") }));

    await userEvent.click(
      await screen.findByRole("radio", {
        name: `${t("crm.contacts.field.city")}: ${t("crm.contacts.merge.useSource")}`,
      })
    );
    await userEvent.type(
      screen.getByLabelText(t("crm.contacts.merge.reason")),
      "дубликати воқеӣ"
    );
    await userEvent.click(screen.getByRole("button", { name: t("crm.contacts.merge.confirm") }));

    await waitFor(() => expect(onMerged).toHaveBeenCalledTimes(1));
    expect(lastMerge(calls)?.body).toMatchObject({
      source_id: "c-9",
      expected_version: 3,
      expected_source_version: 7,
      reason: "дубликати воқеӣ",
      field_choices: { city: "source" },
    });
  });

  it("контактро бо худаш муттаҳид кардан намемонад", async () => {
    const { auth: state } = setupCrm({
      permissions: ["crm_contact.merge"],
      routes: [
        {
          method: "GET",
          path: "/crm/contacts/c-1/duplicates/",
          respond: () => page([contactListItem({ id: "c-1", display_name: "Алиев Карим" })]),
        },
      ],
    });
    auth.state = state;

    renderCrm(<ContactMergeDialog target={target} onClose={vi.fn()} onMerged={vi.fn()} />);

    const row = await screen.findByText("Алиев Карим");
    const button = within(row.closest("tr") as HTMLElement).getByRole("button");
    expect(button).toBeDisabled();
  });
});
