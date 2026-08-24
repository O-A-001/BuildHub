// Тестҳои формаи lead ва интихоби тамос.
//
// Фарзияҳо:
//   1. lead бе тамос сохта НАМЕШАВАД — сервер онро талаб мекунад;
//   2. тамосро метавон дар ҷои худ сохт ва ҳамон ID фавран ба бадани lead
//      меафтад;
//   3. форма МАЙДОНИ `status` НАДОРАД — ҳолат танҳо аз амали алоҳида;
//   4. доираҳои нодуруст (`min > max`) дархостро нигоҳ медоранд;
//   5. `PATCH` ҳатман `expected_version` дорад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { resetNavigation } from "../../../../components/__tests__/_harness/nextNavigation";
import {
  contactDetail,
  contactListItem,
  leadDetail,
  page,
  renderCrm,
  resetCrmCaches,
  setupCrm,
  type RecordedCall,
} from "../../contacts/__tests__/_support";
import { LeadForm, leadFeatureTags } from "../LeadForm";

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
  resetNavigation("/crm/leads/new");
  resetCrmCaches();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("leadFeatureTags", () => {
  it("танҳо сатрҳоро мегирад — JSON-и озоди backend ҳар чиз буда метавонад", () => {
    expect(leadFeatureTags(["лифт", "", 5, null, "боми сабз"])).toEqual(["лифт", "боми сабз"]);
    expect(leadFeatureTags(null)).toEqual([]);
    expect(leadFeatureTags({ a: 1 })).toEqual([]);
  });
});

describe("LeadForm — сохтан", () => {
  it("бе тамос дархост намефиристад", async () => {
    const { auth: state, calls } = setupCrm({ permissions: ["crm_lead.create"] });
    auth.state = state;

    renderCrm(<LeadForm lead={null} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    expect(await screen.findByText(t("crm.leads.error.contactRequired"))).toBeInTheDocument();
    expect(lastWrite(calls)).toBeUndefined();
  });

  it("тамоси мавҷударо аз ҷустуҷӯ мегирад ва lead-ро месозад", async () => {
    const onSaved = vi.fn();
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.create"],
      routes: [
        {
          method: "GET",
          path: "/crm/contacts/",
          respond: () => page([contactListItem({ id: "c-7", display_name: "Раҳимов А." })]),
        },
        { method: "POST", path: "/crm/leads/", respond: () => leadDetail({ id: "l-9" }) },
      ],
    });
    auth.state = state;

    renderCrm(<LeadForm lead={null} onSaved={onSaved} onCancel={vi.fn()} />);

    await userEvent.type(screen.getByLabelText(t("crm.leads.contact.search")), "Раҳимов");
    const candidate = await screen.findByRole("button", { name: /Раҳимов А\./ });
    await userEvent.click(candidate);

    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(lastWrite(calls)?.body).toMatchObject({ contact: "c-7" });
  });

  it("тамосро дар ҷои худ месозад ва ID-и онро ба lead мебандад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.create", "crm_contact.create"],
      routes: [
        { method: "POST", path: "/crm/contacts/", respond: () => contactDetail({ id: "c-new" }) },
        { method: "POST", path: "/crm/leads/", respond: () => leadDetail({ id: "l-new" }) },
      ],
    });
    auth.state = state;

    renderCrm(<LeadForm lead={null} onSaved={vi.fn()} onCancel={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: t("crm.leads.contact.create") }));

    // Дар экран ДУ форма ҳаст (lead ва тамос) — ҷустуҷӯ ба формаи ТАМОС маҳдуд
    // мешавад, вагарна «Нигоҳ доштан» мубҳам мешуд.
    const inline = screen.getByRole("region", { name: t("crm.leads.contact.create") });
    await userEvent.type(
      within(inline).getByLabelText(t("crm.contacts.field.firstName")),
      "Карим"
    );
    await userEvent.click(within(inline).getByRole("button", { name: t("crm.common.save") }));

    expect(await screen.findByText("Алиев Карим")).toBeInTheDocument();
    const contactCall = calls.find((call) => call.path === "/crm/contacts/" && call.method === "POST");
    expect(contactCall).toBeDefined();

    // РЕГРЕСС (чени зинда): формаи тамос дар дохили формаи lead `<form>`-и
    // лонашуда месохт — дар браузер submit-и тугмаи тамос ба формаи lead
    // мебаромад: тамос сохта намешуд, lead «Форма хато дорад» мегирифт.
    expect(document.querySelectorAll("form form")).toHaveLength(0);
    expect(screen.queryByText(t("crm.leads.error.contactRequired"))).toBeNull();
    // ва lead ҳанӯз фиристода нашудааст — танҳо тамос POST шуд.
    expect(calls.filter((call) => call.path === "/crm/leads/" && call.method === "POST")).toHaveLength(0);
  });

  it("майдони `status` умуман вуҷуд надорад", async () => {
    const { auth: state } = setupCrm({ permissions: ["crm_lead.create"] });
    auth.state = state;

    renderCrm(<LeadForm lead={null} onSaved={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.queryByLabelText(t("crm.leads.field.status"))).not.toBeInTheDocument();
  });

  it("доираи нодурустро рад мекунад", async () => {
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.update"],
      routes: [{ method: "PATCH", path: "/crm/leads/l-1/", respond: () => leadDetail() }],
    });
    auth.state = state;

    renderCrm(<LeadForm lead={leadDetail()} onSaved={vi.fn()} onCancel={vi.fn()} />);

    const min = screen.getByLabelText(t("crm.leads.field.budgetMin"));
    const max = screen.getByLabelText(t("crm.leads.field.budgetMax"));
    await userEvent.clear(min);
    await userEvent.type(min, "500");
    await userEvent.clear(max);
    await userEvent.type(max, "100");
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    expect(await screen.findByText(t("crm.leads.error.rangeInvalid"))).toBeInTheDocument();
  });
});

describe("LeadForm — таҳрир", () => {
  it("`PATCH` бо `expected_version` меравад ва хусусиятҳо ба массив табдил меёбанд", async () => {
    const onSaved = vi.fn();
    const { auth: state, calls } = setupCrm({
      permissions: ["crm_lead.update"],
      routes: [
        { method: "PATCH", path: "/crm/leads/l-1/", respond: () => leadDetail({ row_version: 3 }) },
      ],
    });
    auth.state = state;

    renderCrm(
      <LeadForm lead={leadDetail({ row_version: 2 })} onSaved={onSaved} onCancel={vi.fn()} />
    );

    await userEvent.type(
      screen.getByLabelText(t("crm.leads.field.features")),
      "лифт, боми сабз"
    );
    await userEvent.click(screen.getByRole("button", { name: t("crm.common.save") }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(lastWrite(calls)?.body).toMatchObject({
      expected_version: 2,
      preferred_features: ["лифт", "боми сабз"],
    });
  });
});
