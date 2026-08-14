// Тестҳои саҳифаи ДЕЛЕГАТСИЯ (Phase 13).
//
// Чор даъвои асосӣ:
//
//   1. ду хатои МАХСУСи 422 паёми ҶУДО мегиранд —
//      `approval_delegation_invalid` (бо `details.reason`) ва
//      `approval_delegation_cycle`. Паёми умумӣ корбарро дар доира мегардонд;
//   2. 409 `stale_version` диалоги конфликтро мекушояд ва «маҷбуран нигоҳ
//      доштан» ВУҶУД НАДОРАД;
//   3. бе `approval.delegate_for_others` майдони «делегатор» БАСТА аст ва
//      бадани дархост онро УМУМАН намебарад;
//   4. `PATCH` `expected_version`-и сатрро мефиристад.
//
// *** ДОИРАИ НАВЪҲО — қарзи мавҷи қаблӣ, ки дар W3-A БАСТА ШУД ***
// То он вақт майдони `document_types` истифоданашаванда мемонд: реестри
// навъҳои САБАД сарҳади оммавӣ надошт ва `GET /documents/kinds/` реестри
// ФЕҲРИСТ аст (ҳафт навъи муҳаррики марказӣ дар он умуман нестанд). Ҳоло
// `GET /documents/approval-kinds/` вуҷуд дорад ва интихобкунанда аз ҳамон кор
// мекунад.
//
// Даъвои ҲАЛКУНАНДА: навъи `supports_delegation: false` НАМОЁН, вале
// ҒАЙРИФАЪОЛ аст. Пинҳон кардани он корбарро гумроҳ мекард (ӯ онро дар сабад
// мебинад), ва интихобшаванда гузоштани он ба `422 approval_delegation_invalid`
// бо `reason: "not_delegatable"` мебурд.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import { callArgs } from "../../../components/__tests__/_harness/stubs";
import DelegationsPage from "../../../(protected)/documents/delegations/page";
import {
  ALL_DOCUMENT_PERMISSIONS,
  delegationCycleError,
  delegationInvalidError,
  makeApprovalKindCatalog,
  makeDelegation,
  makeDocumentsAuth,
  makeMembership,
  notDelegatableError,
  paginated,
  staleVersionError,
  type DocumentsClientStub,
} from "./_support";
import type { Membership } from "@buildhub/types";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const MEMBERS: Membership[] = [
  makeMembership({ id: "m-1", user: { id: "u-1", email: "a@x", full_name: "Аҳмад Раҳимов" } }),
  makeMembership({ id: "m-2", user: { id: "u-2", email: "s@x", full_name: "Сафар Ҷӯраев" } }),
];

function mount(
  documents: DocumentsClientStub,
  permissions: readonly string[] = ALL_DOCUMENT_PERMISSIONS
) {
  auth.state = makeDocumentsAuth({
    permissions,
    documents,
    memberships: async () => paginated(MEMBERS),
  });
  return renderWithLocale(<DelegationsPage />);
}

beforeEach(() => {
  resetNavigation("/documents/delegations");
});

afterEach(() => {
  auth.state = null;
});

async function openCreateDialog(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByTestId("documents-delegation-create"));
  return screen.findByRole("dialog");
}

/**
 * Майдонро бо `id` мегирад, на бо матни label.
 *
 * `getByLabelText(/Делегат/)` ҲАМ «Делегатор» ва ҲАМ «Делегат»-ро мегирифт —
 * ду майдони ҳамрешаи ҳамсоя. `id` қарордоди устувори худи форма аст ва
 * тағйири матни тарҷума тестро намешиканад.
 */
function field(dialog: HTMLElement, id: string): HTMLElement {
  const element = dialog.querySelector<HTMLElement>(`#${id}`);
  if (element === null) throw new Error(`майдони «${id}» дар диалог нест`);
  return element;
}

async function fillWindow(dialog: HTMLElement): Promise<void> {
  await userEvent.selectOptions(field(dialog, "documents-delegation-delegate"), "m-2");
  await userEvent.type(field(dialog, "documents-delegation-starts"), "2026-09-01T09:00");
  await userEvent.type(field(dialog, "documents-delegation-ends"), "2026-09-10T09:00");
}

describe("делегатсия · ду хатои МАХСУС", () => {
  it("`approval_delegation_invalid` паёми САБАБ-ро медиҳад, на паёми умумӣ", async () => {
    const create = vi.fn(async () => {
      throw delegationInvalidError("duration", { max_days: 180 });
    });
    mount({ delegations: { list: async () => paginated([]), create } });

    const dialog = await openCreateDialog();
    await fillWindow(dialog);
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.common.action.create") })
    );

    await waitFor(() => expect(create).toHaveBeenCalled());
    // Маҳз ҷумлаи САБАБ, на «Делегатсияи тасдиқ қабул нашуд». Он ДУ ҷо меояд:
    // ҳамчун паёми умумии диалог ва ҳамчун хатои МАЙДОНи `ends_at` (backend
    // `details.field`-ро мегӯяд) — ҳарду дуруст ва ҳарду лозиманд.
    const shown = await within(dialog).findAllByText(t("documents.delegationReason.duration"));
    expect(shown.length).toBeGreaterThan(0);
    expect(
      within(dialog).queryByText(t("documents.errors.approval_delegation_invalid"))
    ).toBeNull();
  });

  it("`approval_delegation_cycle` паёми ҶУДО ва занҷирро нишон медиҳад", async () => {
    const create = vi.fn(async () => {
      throw delegationCycleError(["m-1", "m-2"]);
    });
    mount({ delegations: { list: async () => paginated([]), create } });

    const dialog = await openCreateDialog();
    await fillWindow(dialog);
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.common.action.create") })
    );

    await waitFor(() => expect(create).toHaveBeenCalled());
    const cycleText = t("documents.errors.approval_delegation_cycle");
    const shown = await within(dialog).findAllByText(new RegExp(cycleText));
    expect(shown.length).toBeGreaterThan(0);
    // Занҷир ҳамчун МАТН меояд — далели маъмур.
    expect(within(dialog).getByText(/m-1 → m-2/)).toBeInTheDocument();
    // Ва он бо паёми `invalid` омехта НАМЕШАВАД.
    expect(cycleText).not.toBe(t("documents.errors.approval_delegation_invalid"));
  });
});

describe("делегатсия · қулфи оптимистӣ", () => {
  it("`PATCH` version-и сатрро мефиристад", async () => {
    const update = vi.fn(async () => makeDelegation({ row_version: 5 }));
    mount({
      delegations: { list: async () => paginated([makeDelegation({ row_version: 4 })]), update },
    });

    await userEvent.click(await screen.findByTestId("documents-delegation-edit"));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.common.action.save") })
    );

    await waitFor(() => expect(update).toHaveBeenCalled());
    const body = callArgs(update)[1] as Record<string, unknown>;
    expect(body.expected_version).toBe(4);
    // Делегатор ва делегат дар бадан НЕСТАНД — ивази онҳо делегатсияи ДИГАР аст.
    expect(body).not.toHaveProperty("delegator");
    expect(body).not.toHaveProperty("delegate");
  });

  it("409 `stale_version` диалоги конфликтро мекушояд, бе «маҷбуран нигоҳ доштан»", async () => {
    const update = vi.fn(async () => {
      throw staleVersionError();
    });
    mount({
      delegations: { list: async () => paginated([makeDelegation()]), update },
    });

    await userEvent.click(await screen.findByTestId("documents-delegation-edit"));
    const editDialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(editDialog).getByRole("button", { name: t("documents.common.action.save") })
    );

    await waitFor(() => expect(update).toHaveBeenCalled());
    await screen.findByText(t("documents.common.conflictTitle"));
    // Ягона роҳи баромад — «Аз нав бор кардан».
    expect(
      screen.getByRole("button", { name: t("documents.common.action.reload") })
    ).toBeInTheDocument();
  });
});

describe("делегатсия · дарвозаи `delegate_for_others`", () => {
  const SELF_ONLY = [
    "document.register_view",
    "approval.delegate_manage",
  ] as const;

  it("бе иҷозат майдони «делегатор» БАСТА аст ва хабари ошкор мебарояд", async () => {
    mount({ delegations: { list: async () => paginated([]) } }, SELF_ONLY);

    await screen.findByTestId("documents-delegations-self-only");
    const dialog = await openCreateDialog();
    expect(field(dialog, "documents-delegation-delegator")).toBeDisabled();
  });

  it("бе иҷозат бадани дархост `delegator`-ро УМУМАН намебарад", async () => {
    const create = vi.fn(async () => makeDelegation());
    mount({ delegations: { list: async () => paginated([]), create } }, SELF_ONLY);

    const dialog = await openCreateDialog();
    await fillWindow(dialog);
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.common.action.create") })
    );

    await waitFor(() => expect(create).toHaveBeenCalled());
    const body = callArgs(create)[0] as Record<string, unknown>;
    // Набудани майдон дар backend маънои «барои ХУДАМ»-ро дорад ва ин аз
    // фиристодани ID-и худӣ дурусттар аст.
    expect(body).not.toHaveProperty("delegator");
    expect(body.delegate).toBe("m-2");
  });

  it("бо иҷозат майдон кушода аст ва қимат ба бадан меафтад", async () => {
    const create = vi.fn(async () => makeDelegation());
    mount({ delegations: { list: async () => paginated([]), create } });

    const dialog = await openCreateDialog();
    const delegator = field(dialog, "documents-delegation-delegator");
    expect(delegator).not.toBeDisabled();
    await userEvent.selectOptions(delegator, "m-1");
    await fillWindow(dialog);
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.common.action.create") })
    );

    await waitFor(() => expect(create).toHaveBeenCalled());
    const body = callArgs(create)[0] as Record<string, unknown>;
    expect(body.delegator).toBe("m-1");
  });
});

describe("делегатсия · ҳолати намоишӣ", () => {
  it("делегатсияи ОЯНДА «ҳанӯз оғоз нашуд»-ро мегирад, на «кор мекунад»", async () => {
    mount({
      delegations: {
        list: async () =>
          paginated([
            makeDelegation({
              is_active: true,
              is_live: false,
              starts_at: "2099-01-01T00:00:00Z",
              ends_at: "2099-02-01T00:00:00Z",
            }),
          ]),
      },
    });

    await screen.findByText(t("documents.delegations.state.scheduled"));
    expect(screen.queryByText(t("documents.delegations.state.live"))).toBeNull();
  });

  it("доираи ХОЛӢ ҳамчун «ҳамаи навъҳо» хонда мешавад", async () => {
    mount({
      delegations: { list: async () => paginated([makeDelegation({ document_types: [] })]) },
    });
    await screen.findByText(t("documents.delegations.scopeAll"));
  });
});

// =============================================================================
// Доираи навъҳо — `GET /documents/approval-kinds/` (W3-A)
// =============================================================================

describe("делегатсия · доираи навъҳо", () => {
  it("навъи `supports_delegation: false` НАМОЁН, вале ҒАЙРИФАЪОЛ аст", async () => {
    mount({ delegations: { list: async () => paginated([]) } });

    const dialog = await openCreateDialog();
    const scope = within(dialog).getByTestId("documents-delegation-scope");

    // Навъи делегатсиядор — интихобшаванда.
    const engine = field(dialog, "documents-delegation-scope-purchase_request");
    expect(engine).not.toBeDisabled();
    expect(engine).toHaveAttribute("data-supports-delegation", "1");

    // Навъи домен — ҲАСТ (корбар онро дар сабад мебинад), вале БАСТА.
    const domain = field(dialog, "documents-delegation-scope-construction_document");
    expect(domain).toBeDisabled();
    expect(domain).toHaveAttribute("data-supports-delegation", "0");
    // §28: сабаб МАТН аст, на танҳо ранги хокистарӣ.
    expect(scope).toHaveTextContent(t("documents.delegations.scopeUnavailable"));
    expect(scope).toHaveTextContent(t("documents.delegations.scopeUnavailableHint"));
  });

  it("навъи интихобшуда ба `document_types` меафтад", async () => {
    const create = vi.fn(async () => makeDelegation());
    mount({ delegations: { list: async () => paginated([]), create } });

    const dialog = await openCreateDialog();
    await fillWindow(dialog);
    await userEvent.click(field(dialog, "documents-delegation-scope-purchase_request"));
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.common.action.create") })
    );

    await waitFor(() => expect(create).toHaveBeenCalled());
    const body = callArgs(create)[0] as Record<string, unknown>;
    expect(body.document_types).toEqual(["purchase_request"]);
  });

  it("бе интихоб доира ХОЛӢ меравад — яъне ҳамаи навъҳо", async () => {
    const create = vi.fn(async () => makeDelegation());
    mount({ delegations: { list: async () => paginated([]), create } });

    const dialog = await openCreateDialog();
    await fillWindow(dialog);
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.common.action.create") })
    );

    await waitFor(() => expect(create).toHaveBeenCalled());
    const body = callArgs(create)[0] as Record<string, unknown>;
    expect(body.document_types).toEqual([]);
  });

  it("навъи `can_view: false` намоён мемонад — каталог филтр намешавад", async () => {
    // Маъмури дорои `delegate_for_others` метавонад делегатсияро барои
    // директори молия созад, вале худаш `finance.view` надорад. Бо филтр ӯ
    // рӯйхати ХОЛӢ мегирифт ва доираро умуман муайян карда наметавонист.
    mount({ delegations: { list: async () => paginated([]) } });

    const dialog = await openCreateDialog();
    const hidden = field(dialog, "documents-delegation-scope-vendor_invoice");
    expect(hidden).not.toBeDisabled();
    expect(within(dialog).getByTestId("documents-delegation-scope")).toHaveTextContent(
      t("documents.approvals.vendor_invoice.label")
    );
  });

  it("нокомии каталог доираро хомӯшона холӣ намемонад — матни ошкор мебарояд", async () => {
    auth.state = makeDocumentsAuth({
      permissions: ALL_DOCUMENT_PERMISSIONS,
      documents: {
        delegations: { list: async () => paginated([]) },
        approvals: {
          kinds: async () => {
            throw new Error("catalogue down");
          },
        },
      },
      memberships: async () => paginated(MEMBERS),
    });
    renderWithLocale(<DelegationsPage />);

    const dialog = await openCreateDialog();
    expect(
      within(dialog).getByText(t("documents.delegations.scopeCatalogError"))
    ).toBeInTheDocument();
  });

  it("`422 not_delegatable` паёми ХУДРО мегирад, на паёми умумӣ", async () => {
    const create = vi.fn(async () => {
      throw notDelegatableError(["construction_document"], ["purchase_request"]);
    });
    mount({ delegations: { list: async () => paginated([]), create } });

    const dialog = await openCreateDialog();
    await fillWindow(dialog);
    await userEvent.click(
      within(dialog).getByRole("button", { name: t("documents.common.action.create") })
    );

    await waitFor(() => expect(create).toHaveBeenCalled());
    const shown = await within(dialog).findAllByText(
      t("documents.delegationReason.not_delegatable")
    );
    expect(shown.length).toBeGreaterThan(0);
    // Он бо паёми умумии `approval_delegation_invalid` омехта НАМЕШАВАД.
    expect(
      within(dialog).queryByText(t("documents.errors.approval_delegation_invalid"))
    ).toBeNull();
  });

  it("каталоги санҷишӣ ҳарду ҳолатро дорад — ин fixture қасдан чунин аст", () => {
    const catalog = makeApprovalKindCatalog();
    expect(catalog.some((row) => row.supports_delegation)).toBe(true);
    expect(catalog.some((row) => !row.supports_delegation)).toBe(true);
  });
});
