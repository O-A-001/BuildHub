// Тестҳои саҳифаи `/crm/leads/[leadId]/matching`.
//
// Панҷ самти асосӣ:
//   1. НАТИҶАИ СЕРВЕР бетағйир намоиш дода мешавад (хол, сабабҳо, тартиб);
//   2. ФИЛТРҲО ба бадани дархост мерасанд ва дар URL мемонанд;
//   3. ДАВРАИ ҲАЁТИ ТАВАҶҶУҲ: сохтан, дубликат, сиёсати объекти фурӯхта,
//      `make-primary`, `reject` — ҳамаашон бо `expected_version`-и тоза;
//   4. SNAPSHOT ҳамчун нусхаи ТАҒЙИРНОПАЗИР бо тавзеҳи ошкоро;
//   5. ИҶОЗАТ ва ҶАВОБИ КӮҲНА.
//
// Ҳеҷ компоненти домен mock карда намешавад — танҳо `useAuth` (сарҳади
// шабака) иваз мешавад, ҳамон тавре ки дар `units/__tests__/page.test.tsx`.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import type {
  CrmMatchUnitsBody,
  CrmMatchUnitsResponse,
  CrmUnitInterestCreateBody,
  CrmUnitInterestCreated,
} from "@buildhub/types";
import { renderWithLocale } from "../../../../../../components/__tests__/_harness/render";
import {
  currentUrl,
  resetNavigation,
  setTestParams,
} from "../../../../../../components/__tests__/_harness/nextNavigation";
import { deferred, makeAuthState } from "../../../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../../../features/crm/shared/hooks";
import {
  apiError,
  makeInterestDetail,
  makeInterestListItem,
  makeLeadPreferences,
  makeMatch,
  makeReason,
  makeUnit,
  paginated,
} from "../../../../../../features/crm/matching/__tests__/_fixtures";
import LeadMatchingPage from "../page";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

/** Ҳарду иҷозати ҳатмии endpoint-и matching + иҷозати навиштани таваҷҷуҳ. */
const FULL_PERMISSIONS = [
  "crm_lead.view",
  "unit.view",
  "crm_unit_interest.view",
  "crm_unit_interest.manage",
];

/** Ҷавоби `match-units` аз рӯи рӯйхати сатрҳо. */
function matchPage(
  results: CrmMatchUnitsResponse["results"],
  overrides: Partial<CrmMatchUnitsResponse> = {}
): CrmMatchUnitsResponse {
  return {
    count: results.length,
    page: 1,
    page_size: 25,
    num_pages: 1,
    results,
    ...overrides,
  };
}

interface StubOverrides {
  /** Луғати `/crm/meta/enums/` — барои матни `source`-и таваҷҷуҳ. */
  metaEnums?: Record<string, { value: string; label: string }[]>;
  matchUnits?: ReturnType<typeof vi.fn>;
  leadPreferences?: ReturnType<typeof vi.fn>;
  interestList?: ReturnType<typeof vi.fn>;
  interestGet?: ReturnType<typeof vi.fn>;
  interestCreate?: ReturnType<typeof vi.fn>;
  allowedActions?: ReturnType<typeof vi.fn>;
  makePrimary?: ReturnType<typeof vi.fn>;
  reject?: ReturnType<typeof vi.fn>;
  restore?: ReturnType<typeof vi.fn>;
  /** `GET /crm/opportunities/?lead=<id>` — deal-и ҳамин lead (ё холӣ). */
  opportunityList?: ReturnType<typeof vi.fn>;
}

interface Stub {
  matchUnits: ReturnType<typeof vi.fn>;
  leadPreferences: ReturnType<typeof vi.fn>;
  interestList: ReturnType<typeof vi.fn>;
  interestGet: ReturnType<typeof vi.fn>;
  interestCreate: ReturnType<typeof vi.fn>;
  allowedActions: ReturnType<typeof vi.fn>;
  makePrimary: ReturnType<typeof vi.fn>;
  reject: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  opportunityList: ReturnType<typeof vi.fn>;
}

/**
 * Дубли пурраи `client`.
 *
 * Cast ЯК бор ва маҳз ин ҷо: `ApiClient` майдонҳои private дорад ва объекти
 * оддӣ ба он мувофиқ шуда наметавонад (ҳамон қарордоди `_harness/stubs.ts`).
 * Дар худи тестҳо ягон cast нест.
 */
function setup(permissions: readonly string[] = FULL_PERMISSIONS, overrides: StubOverrides = {}): Stub {
  const stub: Stub = {
    matchUnits: overrides.matchUnits ?? vi.fn(() => Promise.resolve(matchPage([makeMatch()]))),
    leadPreferences:
      overrides.leadPreferences ?? vi.fn(() => Promise.resolve(makeLeadPreferences())),
    interestList: overrides.interestList ?? vi.fn(() => Promise.resolve(paginated([]))),
    interestGet: overrides.interestGet ?? vi.fn(() => Promise.resolve(makeInterestDetail())),
    interestCreate:
      overrides.interestCreate ??
      vi.fn(() => Promise.resolve({ ...makeInterestDetail(), warnings: [] })),
    allowedActions:
      overrides.allowedActions ??
      vi.fn(() =>
        Promise.resolve({
          unit_interest_id: "interest-1",
          interest_level: "interested",
          is_primary: false,
          is_active: true,
          row_version: 7,
          actions: ["view", "update", "make_primary", "reject"],
          allowed_actions: [
            { action: "view", requires_reason: false, required_permission: "crm_unit_interest.view" },
            {
              action: "make_primary",
              requires_reason: false,
              required_permission: "crm_unit_interest.manage",
            },
            {
              action: "reject",
              requires_reason: true,
              required_permission: "crm_unit_interest.manage",
            },
          ],
        })
      ),
    makePrimary:
      overrides.makePrimary ??
      vi.fn(() => Promise.resolve(makeInterestDetail({ is_primary: true, row_version: 8 }))),
    reject:
      overrides.reject ??
      vi.fn(() =>
        Promise.resolve(
          makeInterestDetail({ is_active: false, rejection_reason: "Гарон", row_version: 8 })
        )
      ),
    restore: overrides.restore ?? vi.fn(() => Promise.resolve(makeInterestDetail())),
    // Пешфарз: lead ҳанӯз ба deal табдил наёфтааст.
    opportunityList: overrides.opportunityList ?? vi.fn(() => Promise.resolve(paginated([]))),
  };

  const dictionaryList = vi.fn(() => Promise.resolve(paginated([])));

  const client = {
    projects: vi.fn(() => Promise.resolve(paginated([]))),
    buildings: vi.fn(() => Promise.resolve(paginated([]))),
    unitFeatureDefinitions: vi.fn(() => Promise.resolve(paginated([]))),
    crm: {
      matching: {
        matchUnits: stub.matchUnits,
        leadPreferences: stub.leadPreferences,
      },
      opportunities: {
        list: stub.opportunityList,
      },
      unitInterests: {
        list: stub.interestList,
        get: stub.interestGet,
        create: stub.interestCreate,
        allowedActions: stub.allowedActions,
        makePrimary: stub.makePrimary,
        reject: stub.reject,
        restore: stub.restore,
      },
      dictionaries: {
        leadSources: { list: dictionaryList },
        dealStages: { list: dictionaryList },
        lostReasons: { list: dictionaryList },
        activityTypes: { list: dictionaryList },
        salesTeams: { list: dictionaryList },
        meta: {
          enums: vi.fn(() => Promise.resolve({ enums: overrides.metaEnums ?? {} })),
          statuses: vi.fn(() =>
            Promise.resolve({
              statuses: {
                unit_interest: [
                  { value: "viewed", label: "Viewed" },
                  { value: "interested", label: "Interested" },
                  { value: "shortlisted", label: "Shortlisted" },
                  { value: "preferred", label: "Preferred" },
                  { value: "rejected", label: "Rejected" },
                ],
              },
            })
          ),
        },
      },
    },
  };

  auth.state = makeAuthState({
    client: client as unknown as NonNullable<Parameters<typeof makeAuthState>[0]>["client"],
    permissions,
  });
  return stub;
}

/** Бадани охирини `match-units`. */
function lastBody(stub: Stub): CrmMatchUnitsBody {
  const calls = stub.matchUnits.mock.calls;
  const call = calls[calls.length - 1];
  if (call === undefined) throw new Error("matchUnits was never called");
  return call[1] as CrmMatchUnitsBody;
}

beforeEach(() => {
  resetNavigation("/crm/leads/lead-1/matching");
  setTestParams({ leadId: "lead-1" });
  clearCrmDictionariesCache();
});

afterEach(() => {
  auth.state = null;
});

// --- натиҷаи сервер ----------------------------------------------------------

describe("matching results", () => {
  it("renders the score exactly as the server returned it", async () => {
    setup(FULL_PERMISSIONS, {
      matchUnits: vi.fn(() => Promise.resolve(matchPage([makeMatch({ score: 63 })]))),
    });

    renderWithLocale(<LeadMatchingPage />);

    const card = await screen.findByRole("article", { name: "Хонаи 101" });
    expect(card).toHaveAttribute("data-score", "63");
    // Хол бо матни дастрас эълон мешавад, на танҳо ҳамчун рақами танҳо.
    expect(within(card).getByRole("img", { name: "Хол: 63 / 100" })).toBeInTheDocument();
  });

  it("shows matched and mismatched reasons translated from the stable code", async () => {
    setup(FULL_PERMISSIONS, {
      matchUnits: vi.fn(() =>
        Promise.resolve(
          matchPage([
            makeMatch({
              matched_reasons: [
                makeReason("price_in_range", { price: "652500.00", currency: "TJS" }),
              ],
              mismatched_reasons: [makeReason("floor_above", { delta: 2, floor: 7 })],
            }),
          ])
        )
      ),
    });

    renderWithLocale(<LeadMatchingPage />);

    const card = await screen.findByRole("article", { name: "Хонаи 101" });
    // Ҷумла аз i18n меояд, рақам бошад аз сервер — онҳо ҷудо render
    // мешаванд, зеро пакети i18n интерполятсия надорад.
    expect(
      within(card).getByText("Нарх дар доираи буҷаи муштарӣ аст:")
    ).toBeInTheDocument();
    expect(within(card).getByText("652500.00 TJS", { selector: "b" })).toBeInTheDocument();
    expect(
      within(card).getByText("Ошёна аз хоҳиши муштарӣ баландтар аст; фарқ:")
    ).toBeInTheDocument();
    expect(within(card).getByText("2", { selector: "b" })).toBeInTheDocument();
  });

  it("falls back to the server message for a reason code it does not know yet", async () => {
    setup(FULL_PERMISSIONS, {
      matchUnits: vi.fn(() =>
        Promise.resolve(
          matchPage([
            makeMatch({
              matched_reasons: [makeReason("brand_new_factor", {}, "Омили нави сервер.")],
              mismatched_reasons: [],
            }),
          ])
        )
      ),
    });

    renderWithLocale(<LeadMatchingPage />);
    expect(await screen.findByText("Омили нави сервер.")).toBeInTheDocument();
  });

  it("keeps the server order and never re-sorts by score", async () => {
    setup(FULL_PERMISSIONS, {
      matchUnits: vi.fn(() =>
        Promise.resolve(
          matchPage([
            makeMatch({ unit: makeUnit({ id: "u-low", label: "Пасттар" }), score: 40 }),
            makeMatch({ unit: makeUnit({ id: "u-high", label: "Болотар" }), score: 90 }),
          ])
        )
      ),
    });

    renderWithLocale(<LeadMatchingPage />);

    await screen.findByRole("article", { name: "Пасттар" });
    const cards = [...document.querySelectorAll("article[data-unit-id]")];
    expect(cards.map((node) => node.getAttribute("data-unit-id"))).toEqual(["u-low", "u-high"]);
  });

  it("shows the customer preferences that explain the score", async () => {
    setup();
    renderWithLocale(<LeadMatchingPage />);

    const panel = await screen.findByRole("region", { name: "Хоҳишҳои муштарӣ" });
    expect(within(panel).getByText("60,00 м² – 80,00 м²")).toBeInTheDocument();
    expect(within(panel).getByText("3 – 4")).toBeInTheDocument();
  });

  it("renders an explicit empty state instead of a blank list", async () => {
    setup(FULL_PERMISSIONS, { matchUnits: vi.fn(() => Promise.resolve(matchPage([]))) });

    renderWithLocale(<LeadMatchingPage />);
    expect(await screen.findByText("Ягон объекти мувофиқ ёфт нашуд")).toBeInTheDocument();
  });

  it("renders a retryable error state when the request fails", async () => {
    const failing = vi.fn(
      (): Promise<CrmMatchUnitsResponse> => Promise.reject(apiError(500, "internal_error"))
    );
    setup(FULL_PERMISSIONS, { matchUnits: failing });

    renderWithLocale(<LeadMatchingPage />);

    const retry = await screen.findByRole("button", { name: "Аз нав кӯшиш кардан" });
    failing.mockImplementation(() => Promise.resolve(matchPage([makeMatch()])));
    await userEvent.click(retry);

    expect(await screen.findByRole("article", { name: "Хонаи 101" })).toBeInTheDocument();
  });
});

// --- филтрҳо ва вазнҳо -------------------------------------------------------

describe("matching filters", () => {
  it("sends the selected status and keeps it in the URL", async () => {
    const stub = setup();
    renderWithLocale(<LeadMatchingPage />);
    await screen.findByRole("article", { name: "Хонаи 101" });

    await userEvent.click(screen.getByRole("checkbox", { name: "Захира" }));

    await waitFor(() => expect(lastBody(stub).statuses).toEqual(["reserved"]));
    expect(currentUrl()).toContain("statuses=reserved");
  });

  it("omits the weights field entirely while the server defaults are chosen", async () => {
    const stub = setup();
    renderWithLocale(<LeadMatchingPage />);
    await screen.findByRole("article", { name: "Хонаи 101" });

    expect(lastBody(stub).weights).toBeUndefined();
  });

  it("sends relative weights once the user switches to custom ones", async () => {
    const stub = setup();
    renderWithLocale(<LeadMatchingPage />);
    await screen.findByRole("article", { name: "Хонаи 101" });

    await userEvent.click(screen.getByRole("radio", { name: "Вазнҳои худам" }));
    await waitFor(() => expect(lastBody(stub).weights).toBeDefined());

    const price = screen.getByRole("spinbutton", { name: /Нарх/ });
    await userEvent.clear(price);
    await userEvent.type(price, "3");

    await waitFor(() => expect(lastBody(stub).weights?.price).toBe(3));
    expect(currentUrl()).toContain("weights=");
  });

  it("puts a server field error next to the field it belongs to", async () => {
    setup(FULL_PERMISSIONS, {
      matchUnits: vi.fn(() =>
        Promise.reject(
          apiError(400, "validation_error", [
            { field: "limit", code: "max_value", message: "too large" },
          ])
        )
      ),
    });

    renderWithLocale(<LeadMatchingPage />);

    const limit = await screen.findByRole("spinbutton", { name: /Ҳудуди номзадҳо/ });
    await waitFor(() => expect(limit).toHaveAttribute("aria-invalid", "true"));
  });

  it("ignores a stale response that arrives after a newer one", async () => {
    const slow = deferred<CrmMatchUnitsResponse>();
    const fast = deferred<CrmMatchUnitsResponse>();
    let call = 0;
    const stub = setup(FULL_PERMISSIONS, {
      matchUnits: vi.fn(() => {
        call += 1;
        return call === 1 ? slow.promise : fast.promise;
      }),
    });

    renderWithLocale(<LeadMatchingPage />);
    await waitFor(() => expect(stub.matchUnits).toHaveBeenCalledTimes(1));

    // Дархости дуюм (филтри нав) пеш аз ҷавоби якум оғоз мешавад.
    await userEvent.click(screen.getByRole("checkbox", { name: "Захира" }));
    await waitFor(() => expect(stub.matchUnits).toHaveBeenCalledTimes(2));

    await act(async () => {
      fast.resolve(matchPage([makeMatch({ unit: makeUnit({ id: "u-new", label: "Нав" }) })]));
    });
    expect(await screen.findByRole("article", { name: "Нав" })).toBeInTheDocument();

    // Ҷавоби КӮҲНА дертар меояд ва набояд натиҷаи навро пахш кунад.
    await act(async () => {
      slow.resolve(matchPage([makeMatch({ unit: makeUnit({ id: "u-old", label: "Кӯҳна" }) })]));
    });

    expect(screen.getByRole("article", { name: "Нав" })).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Кӯҳна" })).toBeNull();
  });
});

// --- иҷозат ------------------------------------------------------------------

describe("matching permissions", () => {
  it("blocks the whole screen and sends no request without unit.view", async () => {
    const stub = setup(["crm_lead.view"]);

    renderWithLocale(<LeadMatchingPage />);

    expect(await screen.findByText("Интихоби объект дастрас нест")).toBeInTheDocument();
    expect(stub.matchUnits).not.toHaveBeenCalled();
    expect(stub.leadPreferences).not.toHaveBeenCalled();
  });
});

// --- сохтани таваҷҷуҳ --------------------------------------------------------

describe("adding a unit interest", () => {
  async function openAddDialog(): Promise<void> {
    const card = await screen.findByRole("article", { name: "Хонаи 101" });
    await userEvent.click(within(card).getByRole("button", { name: "Илова кардани таваҷҷуҳ" }));
    await screen.findByRole("dialog");
  }

  it("sends the lead, the contact and the unit from the current context", async () => {
    const stub = setup();
    renderWithLocale(<LeadMatchingPage />);
    await openAddDialog();

    await userEvent.selectOptions(
      screen.getByLabelText(/Сатҳи таваҷҷуҳ/),
      "shortlisted"
    );
    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    await waitFor(() => expect(stub.interestCreate).toHaveBeenCalledTimes(1));
    const body = stub.interestCreate.mock.calls[0]?.[0] as CrmUnitInterestCreateBody;
    expect(body).toMatchObject({
      contact: "contact-1",
      unit: "unit-1",
      lead: "lead-1",
      interest_level: "shortlisted",
    });
    // Сатр ҳанӯз deal надорад — `opportunity` умуман фиристода намешавад.
    expect(body.opportunity).toBeUndefined();
    expect(body.force).toBeUndefined();
  });

  it("attaches the interest to the deal once the lead has been converted", async () => {
    // *** КАМБУДИИ ВОҚЕӢ, КИ ИН ТЕСТ МЕБАНДАД ***
    // Экран ҳамеша `opportunity: null` мефиристод. Дар натиҷа таваҷҷуҳҳое, ки
    // агент БАЪДИ табдили lead месохт, ба deal ҳеҷ гоҳ намечаспиданд:
    //   * `make-primary` бо `opportunity_required` рад мешуд, яъне
    //     `primary_unit`-и deal аз интерфейс УМУМАН гузошта намешуд;
    //   * қоидаи дубликат (`uq_unit_interest_opp_unit`) ҳеҷ гоҳ кор намекард.
    const stub = setup(FULL_PERMISSIONS, {
      opportunityList: vi.fn(() =>
        Promise.resolve(paginated([{ id: "deal-1", lead: "lead-1" }]))
      ),
    });
    renderWithLocale(<LeadMatchingPage />);
    await openAddDialog();
    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    await waitFor(() => expect(stub.interestCreate).toHaveBeenCalledTimes(1));
    const body = stub.interestCreate.mock.calls[0]?.[0] as CrmUnitInterestCreateBody;
    expect(body.opportunity).toBe("deal-1");
    // Deal маҳз аз рӯи ҳамин lead ҷустуҷӯ мешавад.
    expect(stub.opportunityList).toHaveBeenCalledWith(
      expect.objectContaining({ lead: "lead-1" })
    );
  });

  it("keeps a quoted price as a string so no precision is lost", async () => {
    const stub = setup();
    renderWithLocale(<LeadMatchingPage />);
    await openAddDialog();

    await userEvent.type(
      screen.getByLabelText(/Нархи ба муштарӣ эълоншуда/),
      "99999999999999999.99"
    );
    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    await waitFor(() => expect(stub.interestCreate).toHaveBeenCalledTimes(1));
    const body = stub.interestCreate.mock.calls[0]?.[0] as CrmUnitInterestCreateBody;
    expect(body.quoted_price).toBe("99999999999999999.99");
  });

  it("shows the duplicate error and does not close the dialog", async () => {
    setup(FULL_PERMISSIONS, {
      interestCreate: vi.fn(() => Promise.reject(apiError(409, "duplicate_unit_interest"))),
    });

    renderWithLocale(<LeadMatchingPage />);
    await openAddDialog();
    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText(/аллакай/i)
    ).toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
  });

  it("refreshes the matching result after a successful create", async () => {
    const stub = setup();
    renderWithLocale(<LeadMatchingPage />);
    await openAddDialog();

    const before = stub.matchUnits.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    // `can_create_interest` дар натиҷа кӯҳна шуд — дархост такрор мешавад.
    await waitFor(() => expect(stub.matchUnits.mock.calls.length).toBeGreaterThan(before));
  });

  it("hides the force option until the server itself allows the override", async () => {
    const create = vi.fn(
      (_body: CrmUnitInterestCreateBody): Promise<CrmUnitInterestCreated> =>
      Promise.reject(
        apiError(409, "unit_not_available", {
          unit_id: "unit-1",
          status: "sold",
          reason: "unit_closed",
          forceable: true,
          force_permission: "crm_unit_interest.manage",
        })
      )
    );
    setup(FULL_PERMISSIONS, { interestCreate: create });

    renderWithLocale(<LeadMatchingPage />);
    await openAddDialog();

    // То радди сервер ҳеҷ пешниҳоди «ба ҳар ҳол» вуҷуд надорад.
    expect(screen.queryByLabelText(/Ба ҳар ҳол сабт кардан/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    const force = await screen.findByRole("checkbox", { name: /Ба ҳар ҳол сабт кардан/ });
    create.mockImplementation(() =>
      Promise.resolve({ ...makeInterestDetail(), warnings: [] })
    );
    await userEvent.click(force);
    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
    const second = create.mock.calls[1]?.[0];
    expect(second?.force).toBe(true);
  });

  it("never offers the force option for an archived unit", async () => {
    setup(FULL_PERMISSIONS, {
      interestCreate: vi.fn(() =>
        Promise.reject(
          apiError(409, "unit_not_available", {
            unit_id: "unit-1",
            status: "archived",
            reason: "unit_archived",
            forceable: false,
          })
        )
      ),
    });

    renderWithLocale(<LeadMatchingPage />);
    await openAddDialog();
    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    await screen.findByRole("dialog");
    await waitFor(() =>
      expect(screen.queryByRole("checkbox", { name: /Ба ҳар ҳол сабт кардан/ })).toBeNull()
    );
  });
});

// --- давраи ҳаёти таваҷҷуҳ ---------------------------------------------------

describe("unit interest lifecycle", () => {
  function withInterest(overrides: StubOverrides = {}): Stub {
    return setup(FULL_PERMISSIONS, {
      interestList: vi.fn(() => Promise.resolve(paginated([makeInterestListItem()]))),
      ...overrides,
    });
  }

  it("labels the interest level from the dictionary, never as a raw enum", async () => {
    withInterest();
    renderWithLocale(<LeadMatchingPage />);

    const row = await screen.findByRole("article", { name: "101" });
    expect(within(row).getByText("Таваҷҷуҳ дорад")).toBeInTheDocument();
    expect(within(row).queryByText("interested")).toBeNull();
  });

  it("only shows the actions the server allows", async () => {
    withInterest({
      allowedActions: vi.fn(() =>
        Promise.resolve({
          unit_interest_id: "interest-1",
          interest_level: "interested",
          is_primary: false,
          is_active: true,
          row_version: 7,
          actions: ["view"],
          allowed_actions: [
            { action: "view", requires_reason: false, required_permission: "crm_unit_interest.view" },
          ],
        })
      ),
    });

    renderWithLocale(<LeadMatchingPage />);

    const row = await screen.findByRole("article", { name: "101" });
    await waitFor(() =>
      expect(within(row).queryByRole("button", { name: "Рад кардани таваҷҷуҳ" })).toBeNull()
    );
    expect(within(row).queryByRole("button", { name: "Объекти асосӣ кардан" })).toBeNull();
  });

  it("uses the row version from allowed-actions, not the one from the list row", async () => {
    const stub = withInterest();
    renderWithLocale(<LeadMatchingPage />);

    const row = await screen.findByRole("article", { name: "101" });
    await userEvent.click(
      await within(row).findByRole("button", { name: "Объекти асосӣ кардан" })
    );
    await userEvent.click(await screen.findByRole("button", { name: "Асосӣ кардан" }));

    await waitFor(() => expect(stub.makePrimary).toHaveBeenCalledTimes(1));
    // Сатри рӯйхат `row_version: 1` дорад, `allowed-actions` бошад `7`.
    expect(stub.makePrimary.mock.calls[0]?.[1]).toEqual({ expected_version: 7, reason: "" });
  });

  it("requires a reason for reject exactly as allowed-actions says", async () => {
    const stub = withInterest();
    renderWithLocale(<LeadMatchingPage />);

    const row = await screen.findByRole("article", { name: "101" });
    await userEvent.click(await within(row).findByRole("button", { name: "Рад кардани таваҷҷуҳ" }));

    const confirm = await screen.findByRole("button", { name: "Рад кардан" });
    expect(confirm).toBeDisabled();

    await userEvent.type(screen.getByRole("textbox"), "Муштарӣ гарон гуфт");
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);

    await waitFor(() => expect(stub.reject).toHaveBeenCalledTimes(1));
    expect(stub.reject.mock.calls[0]?.[1]).toEqual({
      expected_version: 7,
      reason: "Муштарӣ гарон гуфт",
    });
  });

  it("opens the version conflict dialog on 409 stale_version", async () => {
    withInterest({
      makePrimary: vi.fn(() => Promise.reject(apiError(409, "stale_version"))),
    });

    renderWithLocale(<LeadMatchingPage />);

    const row = await screen.findByRole("article", { name: "101" });
    await userEvent.click(
      await within(row).findByRole("button", { name: "Объекти асосӣ кардан" })
    );
    await userEvent.click(await screen.findByRole("button", { name: "Асосӣ кардан" }));

    expect(await screen.findByRole("button", { name: "Саҳифаро нав кардан" })).toBeInTheDocument();
  });

  it("explains that the snapshot is immutable and shows the current price beside it", async () => {
    const stub = withInterest({
      matchUnits: vi.fn(() =>
        Promise.resolve(
          // Нархи ҶОРИИ объект аз snapshot ФАРҚ мекунад — маҳз ҳамин ҳолат
          // корбарро ба хулосаи «маълумот кӯҳна аст» меовард.
          matchPage([makeMatch({ unit: makeUnit({ final_price: "700000.00" }) })])
        )
      ),
    });

    renderWithLocale(<LeadMatchingPage />);

    const row = await screen.findByRole("article", { name: "101" });
    await userEvent.click(within(row).getByRole("button", { name: "Нусхаро нишон додан" }));

    await waitFor(() => expect(stub.interestGet).toHaveBeenCalledWith("interest-1"));
    expect(
      await within(row).findByText(/ТАҒЙИРНОПАЗИР/, { selector: "p" })
    ).toBeInTheDocument();
    expect(
      within(row).getByText(/^Нархи ҷории объект: /, { selector: "p" })
    ).toBeInTheDocument();
  });

  it("does not load the snapshot until the user opens it", async () => {
    const stub = withInterest();
    renderWithLocale(<LeadMatchingPage />);

    await screen.findByRole("article", { name: "101" });
    expect(stub.interestGet).not.toHaveBeenCalled();
  });
});

// --- огоҳиҳои сиёсати ҳолати объект ------------------------------------------

describe("unit status policy warnings", () => {
  it("shows the warning the server returned instead of silently swallowing it", async () => {
    setup(FULL_PERMISSIONS, {
      interestCreate: vi.fn(() =>
        Promise.resolve({
          ...makeInterestDetail(),
          warnings: [
            {
              code: "unit_busy",
              status: "reserved",
              message: "матни сервер",
            },
          ],
        })
      ),
    });

    renderWithLocale(<LeadMatchingPage />);
    const card = await screen.findByRole("article", { name: "Хонаи 101" });
    await userEvent.click(within(card).getByRole("button", { name: "Илова кардани таваҷҷуҳ" }));
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Таваҷҷуҳ сабт шуд, вале бо эрод")).toBeInTheDocument();
    expect(
      within(alert).getByText("Объект ҳоло машғул ё баста аст — дастрасии он кафолат нест.")
    ).toBeInTheDocument();
  });

  it("falls back to the server text for a warning code it does not know", async () => {
    setup(FULL_PERMISSIONS, {
      interestCreate: vi.fn(() =>
        Promise.resolve({
          ...makeInterestDetail(),
          warnings: [{ code: "brand_new_policy", status: "blocked", message: "Матни нави сервер." }],
        })
      ),
    });

    renderWithLocale(<LeadMatchingPage />);
    const card = await screen.findByRole("article", { name: "Хонаи 101" });
    await userEvent.click(within(card).getByRole("button", { name: "Илова кардани таваҷҷуҳ" }));
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: "Сабт кардан" }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Матни нави сервер.")).toBeInTheDocument();
  });
});

// --- муқоиса -----------------------------------------------------------------

describe("comparing units", () => {
  function twoMatches(): ReturnType<typeof vi.fn> {
    return vi.fn(() =>
      Promise.resolve(
        matchPage([
          makeMatch({ unit: makeUnit({ id: "u-1", label: "Аввал", number: "1" }), score: 90 }),
          makeMatch({ unit: makeUnit({ id: "u-2", label: "Дуюм", number: "2" }), score: 70 }),
        ])
      )
    );
  }

  it("adds and removes a unit from the comparison table", async () => {
    setup(FULL_PERMISSIONS, { matchUnits: twoMatches() });
    renderWithLocale(<LeadMatchingPage />);

    const first = await screen.findByRole("article", { name: "Аввал" });
    await userEvent.click(within(first).getByRole("button", { name: "Ба муқоиса" }));

    const compare = screen.getByRole("region", { name: "Муқоисаи объектҳо" });
    expect(within(compare).getByRole("columnheader", { name: "Аввал" })).toBeInTheDocument();

    await userEvent.click(
      within(first).getByRole("button", { name: "Аз муқоиса баровардан" })
    );
    expect(within(compare).getByText("Ягон объект интихоб нашудааст")).toBeInTheDocument();
  });

  it("marks the compare button as pressed for the selected unit", async () => {
    setup(FULL_PERMISSIONS, { matchUnits: twoMatches() });
    renderWithLocale(<LeadMatchingPage />);

    const first = await screen.findByRole("article", { name: "Аввал" });
    const button = within(first).getByRole("button", { name: "Ба муқоиса" });
    expect(button).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(button);
    expect(
      within(first).getByRole("button", { name: "Аз муқоиса баровардан" })
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("compares the score the server produced, never a recomputed one", async () => {
    setup(FULL_PERMISSIONS, { matchUnits: twoMatches() });
    renderWithLocale(<LeadMatchingPage />);

    const first = await screen.findByRole("article", { name: "Аввал" });
    await userEvent.click(within(first).getByRole("button", { name: "Ба муқоиса" }));
    const second = screen.getByRole("article", { name: "Дуюм" });
    await userEvent.click(within(second).getByRole("button", { name: "Ба муқоиса" }));

    const compare = screen.getByRole("region", { name: "Муқоисаи объектҳо" });
    expect(within(compare).getByRole("img", { name: "Хол: 90 / 100" })).toBeInTheDocument();
    expect(within(compare).getByRole("img", { name: "Хол: 70 / 100" })).toBeInTheDocument();
  });
});

// --- барқарорсозии таваҷҷуҳи радшуда -----------------------------------------

describe("restoring a rejected interest", () => {
  it("offers restore only when the server allows it and sends the fresh version", async () => {
    const stub = setup(FULL_PERMISSIONS, {
      interestList: vi.fn(() =>
        Promise.resolve(paginated([makeInterestListItem({ is_active: false })]))
      ),
      allowedActions: vi.fn(() =>
        Promise.resolve({
          unit_interest_id: "interest-1",
          interest_level: "rejected",
          is_primary: false,
          is_active: false,
          row_version: 12,
          actions: ["view", "restore"],
          allowed_actions: [
            { action: "view", requires_reason: false, required_permission: "crm_unit_interest.view" },
            {
              action: "restore",
              requires_reason: false,
              required_permission: "crm_unit_interest.manage",
            },
          ],
        })
      ),
    });

    renderWithLocale(<LeadMatchingPage />);

    const row = await screen.findByRole("article", { name: "101" });
    // Интизори ҷавоби `allowed-actions`: то он лаҳза панел ҳамаи номзадҳоро
    // ғайрифаъол нишон медиҳад ва санҷиши «нест» бармаҳал мебуд.
    const restore = await within(row).findByRole("button", {
      name: "Барқарор кардани таваҷҷуҳ",
    });
    expect(within(row).queryByRole("button", { name: "Рад кардани таваҷҷуҳ" })).toBeNull();

    await userEvent.click(restore);
    await userEvent.click(await screen.findByRole("button", { name: "Барқарор кардан" }));

    await waitFor(() => expect(stub.restore).toHaveBeenCalledTimes(1));
    expect(stub.restore.mock.calls[0]?.[1]).toEqual({ expected_version: 12, reason: "" });
  });
});

// --- пайвандҳои доменҳои ҳамсоя ----------------------------------------------
//
// Экрани интихоби объект ду АМАЛи домени ҳамсояро пешниҳод мекунад. Ҳарду бояд
// ба саҳифаи САХТАН баранд, на ба рӯйхати филтршуда: тугмаи «Банди муваққатӣ»,
// ки рӯйхати бандҳоро мекушояд, ваъдаи худро иҷро намекунад.

describe("cross-domain action links", () => {
  const HOLD_PERMISSIONS = [...FULL_PERMISSIONS, "reservation.create_hold"];
  const SHOWING_PERMISSIONS = [...FULL_PERMISSIONS, "crm_showing.view", "crm_showing.create"];

  it("«Банди муваққатӣ» ба ФОРМАи банди нав бо контексти тайёр мебарад", async () => {
    setup(HOLD_PERMISSIONS);
    renderWithLocale(<LeadMatchingPage />);

    const card = await screen.findByRole("article", { name: "Хонаи 101" });
    const link = within(card).getByRole("link", { name: "Банди муваққатӣ" });

    expect(link).toHaveAttribute(
      "href",
      "/crm/reservations/new?unit=unit-1&contact=contact-1&lead=lead-1"
    );
  });

  it("«Таъини намоиш» диалоги намоиши навро талаб мекунад, на рӯйхатро", async () => {
    setup(SHOWING_PERMISSIONS);
    renderWithLocale(<LeadMatchingPage />);

    const card = await screen.findByRole("article", { name: "Хонаи 101" });
    const link = within(card).getByRole("link", { name: "Таъини намоиш" });

    expect(link).toHaveAttribute(
      "href",
      "/crm/showings?unit=unit-1&contact=contact-1&lead=lead-1&create=1"
    );
  });

  it("бе `reservation.create_hold` тугмаи банд истинод намешавад", async () => {
    // Иҷозати ХОНИШи бандҳо ҳаст, вале сохтан нест: истинод ба саҳифае, ки
    // корбарро бо «дастрасӣ нест» пешвоз мегирад, набояд сохта шавад.
    setup([...FULL_PERMISSIONS, "reservation.view"]);
    renderWithLocale(<LeadMatchingPage />);

    const card = await screen.findByRole("article", { name: "Хонаи 101" });
    expect(within(card).queryByRole("link", { name: "Банди муваққатӣ" })).toBeNull();
    // Тугма намемонад, вале ХОМӮШ бо тавзеҳ — амал вуҷуд дорад, танҳо дастрас нест.
    expect(within(card).getByRole("button", { name: "Банди муваққатӣ" })).toBeDisabled();
  });

  it("бе `crm_showing.create` истиноди намоиш умуман нест", async () => {
    setup([...FULL_PERMISSIONS, "crm_showing.view"]);
    renderWithLocale(<LeadMatchingPage />);

    const card = await screen.findByRole("article", { name: "Хонаи 101" });
    expect(within(card).queryByRole("link", { name: "Таъини намоиш" })).toBeNull();
  });
});

// --- матни `source`-и таваҷҷуҳ -----------------------------------------------
//
// `UnitInterest.source` қимати enum-и `CRMHistorySource` аст, на матни озод.
// Он бояд аз ҳамон луғате гузарад, ки ҷадвалҳои таърих истифода мебаранд.

describe("interest source label", () => {
  it("матни луғатро нишон медиҳад, на коди хомро", async () => {
    setup(FULL_PERMISSIONS, {
      metaEnums: { CRMHistorySource: [{ value: "manual", label: "Дастӣ" }] },
      interestList: vi.fn(() =>
        Promise.resolve(paginated([makeInterestListItem({ source: "manual" })]))
      ),
    });

    renderWithLocale(<LeadMatchingPage />);

    const row = await screen.findByRole("article", { name: "101" });
    expect(await within(row).findByText("Дастӣ")).toBeInTheDocument();
    expect(within(row).queryByText("manual")).toBeNull();
  });
});
