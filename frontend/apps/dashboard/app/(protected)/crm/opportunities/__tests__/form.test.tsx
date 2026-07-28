// Тестҳои модели форма ва саҳифаҳои «сохтан»/«таҳрир».
//
// Ду қабат:
//   1. МОДЕЛИ СОФ (`formModel`) — валидатсияи ФОРМАТ ва табдили қиматҳо. Ин
//      функсияҳо бе render санҷида мешаванд;
//   2. САҲИФАҲО — бадани ВОҚЕИИ дархост: `POST` майдони холиро намефиристад,
//      `PATCH` танҳо майдони ТАҒЙИРЁФТА ва `expected_version`-ро мефиристад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  routerCalls,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../../../features/crm/shared/hooks";
import {
  EMPTY_OPPORTUNITY_FORM,
  isoToLocalInput,
  localInputToIso,
  opportunityFormChanges,
  opportunityFormFromDetail,
  opportunityFormToCreateBody,
  validateOpportunityForm,
} from "../../../../features/crm/opportunities";
import NewOpportunityPage from "../new/page";
import EditOpportunityPage from "../[opportunityId]/edit/page";
import {
  legacyStubs,
  makeCrmHttp,
  makeOpportunityDetail,
  type CrmHttpRoutes,
  type HttpRecorder,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

const CONTACT_ID = "3f1d2a44-1111-4a2b-8c3d-000000000001";
const LEAD_ID = "3f1d2a44-2222-4a2b-8c3d-000000000002";

describe("formModel — валидатсияи формат", () => {
  it("контактро ҳатмӣ ва ҳамчун UUID месанҷад", () => {
    expect(validateOpportunityForm(EMPTY_OPPORTUNITY_FORM).contact).toBe(
      "crm.validation.required"
    );
    expect(
      validateOpportunityForm({ ...EMPTY_OPPORTUNITY_FORM, contact: "not-a-uuid" }).contact
    ).toBe("crm.validation.invalid");
    expect(
      validateOpportunityForm({ ...EMPTY_OPPORTUNITY_FORM, contact: CONTACT_ID }).contact
    ).toBeUndefined();
  });

  it("шакли Decimal-и худи схемаро месанҷад", () => {
    const base = { ...EMPTY_OPPORTUNITY_FORM, contact: CONTACT_ID };
    expect(validateOpportunityForm({ ...base, estimated_value: "1234.56" }).estimated_value)
      .toBeUndefined();
    expect(validateOpportunityForm({ ...base, estimated_value: "1234.567" }).estimated_value)
      .toBe("crm.validation.invalidDecimal");
    expect(validateOpportunityForm({ ...base, estimated_value: "abc" }).estimated_value).toBe(
      "crm.validation.invalidDecimal"
    );
  });

  it("фоизро танҳо ҳамчун адади бутуни ғайриманфӣ қабул мекунад", () => {
    const base = { ...EMPTY_OPPORTUNITY_FORM, contact: CONTACT_ID };
    expect(validateOpportunityForm({ ...base, probability_percent: "30" }).probability_percent)
      .toBeUndefined();
    expect(validateOpportunityForm({ ...base, probability_percent: "-5" }).probability_percent)
      .toBe("crm.validation.notANumber");
    expect(validateOpportunityForm({ ...base, probability_percent: "12.5" }).probability_percent)
      .toBe("crm.validation.notANumber");
  });

  it("майдони холиро ба бадани `POST` намегузорад", () => {
    const body = opportunityFormToCreateBody({
      ...EMPTY_OPPORTUNITY_FORM,
      contact: CONTACT_ID,
      title: "  Deal  ",
      currency: "tjs",
    });
    expect(body).toEqual({ contact: CONTACT_ID, title: "Deal", currency: "TJS" });
    expect("lead" in body).toBe(false);
    expect("estimated_value" in body).toBe(false);
  });

  it("`PATCH` танҳо майдони тағйирёфтаро месозад ва майдони тозашударо `null` мекунад", () => {
    const detail = makeOpportunityDetail({ contact: CONTACT_ID, lead: LEAD_ID });
    const initial = opportunityFormFromDetail(detail);

    expect(opportunityFormChanges(initial, initial)).toEqual({});

    const patch = opportunityFormChanges(initial, {
      ...initial,
      title: "Номи нав",
      lead: "",
      estimated_value: "",
    });
    expect(patch).toEqual({ title: "Номи нав", lead: null, estimated_value: null });
  });

  it("вақти маҳаллиро бе гум кардани лаҳза табдил мекунад", () => {
    const iso = localInputToIso("2026-08-01T09:30");
    expect(iso).not.toBeNull();
    expect(isoToLocalInput(iso)).toBe("2026-08-01T09:30");
    expect(localInputToIso("")).toBeNull();
    expect(isoToLocalInput(null)).toBe("");
  });
});

interface PageHarness {
  calls: HttpRecorder;
}

function setupNew(post?: CrmHttpRoutes["post"]): PageHarness {
  const { crm, calls } = makeCrmHttp({ post });
  auth.state = makeAuthState({
    client: { crm, ...legacyStubs() },
    permissions: ["crm_opportunity.view", "crm_opportunity.create"],
  });
  return { calls };
}

describe("NewOpportunityPage", () => {
  beforeEach(() => {
    resetNavigation("/crm/opportunities/new");
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  it("контакти суроғаро пеш аз кушодан пур мекунад", async () => {
    setupNew();
    resetNavigation(`/crm/opportunities/new?contact=${CONTACT_ID}`);

    renderWithLocale(<NewOpportunityPage />);

    const field = await screen.findByLabelText(new RegExp(tg("crm.opportunities.fieldContact")));
    expect(field).toHaveValue(CONTACT_ID);
  });

  it("бе контакти дуруст дархост намефиристад ва хаторо дар назди майдон нишон медиҳад", async () => {
    const { calls } = setupNew();

    renderWithLocale(<NewOpportunityPage />);

    await screen.findByLabelText(new RegExp(tg("crm.opportunities.fieldContact")));
    await userEvent.click(screen.getByRole("button", { name: tg("crm.common.create") }));

    expect(await screen.findByText(tg("crm.validation.required"))).toBeInTheDocument();
    expect(calls.post).toHaveLength(0);
  });

  it("баъди сохтан ба саҳифаи худи deal мегузарад", async () => {
    const { calls } = setupNew((path) =>
      path === "/crm/opportunities/"
        ? Promise.resolve(makeOpportunityDetail({ id: "op-42" }))
        : undefined
    );
    resetNavigation(`/crm/opportunities/new?contact=${CONTACT_ID}`);

    renderWithLocale(<NewOpportunityPage />);

    await screen.findByLabelText(new RegExp(tg("crm.opportunities.fieldContact")));
    await userEvent.click(screen.getByRole("button", { name: tg("crm.common.create") }));

    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]?.body).toEqual({ contact: CONTACT_ID });
    await waitFor(() =>
      expect(routerCalls().some((call) => call.url === "/crm/opportunities/op-42")).toBe(true)
    );
  });

  it("бе иҷозати сохтан форма умуман render намешавад", async () => {
    const { crm } = makeCrmHttp();
    auth.state = makeAuthState({
      client: { crm, ...legacyStubs() },
      permissions: ["crm_opportunity.view"],
    });

    renderWithLocale(<NewOpportunityPage />);

    expect(await screen.findByText(tg("crm.permissions.deniedTitle"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: tg("crm.common.create") })).toBeNull();
  });
});

describe("EditOpportunityPage", () => {
  beforeEach(() => {
    resetNavigation("/crm/opportunities/op-1/edit");
    setTestParams({ opportunityId: "op-1" });
    clearCrmDictionariesCache();
  });

  afterEach(() => {
    auth.state = null;
  });

  function setupEdit(patch?: CrmHttpRoutes["patch"]): PageHarness {
    const { crm, calls } = makeCrmHttp({
      get: (path) =>
        path === "/crm/opportunities/op-1/"
          ? // ҲАМАИ FK-ҳо бояд UUID-и ҲАҚИҚӢ бошанд: валидатсияи формат ҳамон
            // шакли схемаро талаб мекунад, ва бо ID-и шартии «p-1» форма
            // умуман фиристода намешавад.
            Promise.resolve(
              makeOpportunityDetail({
                contact: CONTACT_ID,
                sales_team: null,
                primary_project: null,
                primary_unit: null,
                row_version: 7,
              })
            )
          : undefined,
      patch,
    });
    auth.state = makeAuthState({
      client: { crm, ...legacyStubs() },
      permissions: ["crm_opportunity.view", "crm_opportunity.update"],
    });
    return { calls };
  }

  it("танҳо майдони тағйирёфта ва `expected_version`-ро мефиристад", async () => {
    const { calls } = setupEdit((path) =>
      path === "/crm/opportunities/op-1/"
        ? Promise.resolve(makeOpportunityDetail({ title: "Номи нав", row_version: 8 }))
        : undefined
    );

    renderWithLocale(<EditOpportunityPage />);

    const title = await screen.findByLabelText(new RegExp(tg("crm.opportunities.fieldTitle")));
    await userEvent.clear(title);
    await userEvent.type(title, "Номи нав");
    await userEvent.click(screen.getByRole("button", { name: tg("crm.common.save") }));

    await waitFor(() => expect(calls.patch).toHaveLength(1));
    expect(calls.patch[0]?.body).toEqual({ title: "Номи нав", expected_version: 7 });
  });

  it("409 `stale_version` диалоги ихтилофро мекушояд", async () => {
    setupEdit(() =>
      Promise.reject(
        new ApiClientError(409, {
          code: "stale_version",
          message: "кӯҳна",
          details: null,
          request_id: "req-8",
        })
      )
    );

    renderWithLocale(<EditOpportunityPage />);

    const title = await screen.findByLabelText(new RegExp(tg("crm.opportunities.fieldTitle")));
    await userEvent.type(title, "X");
    await userEvent.click(screen.getByRole("button", { name: tg("crm.common.save") }));

    expect(await screen.findByText(tg("crm.errors.stale_version"))).toBeInTheDocument();
  });

  it("ҳангоми бекор кардан бо тағйироти нигоҳ надошта огоҳӣ медиҳад", async () => {
    setupEdit();

    renderWithLocale(<EditOpportunityPage />);

    const title = await screen.findByLabelText(new RegExp(tg("crm.opportunities.fieldTitle")));
    await userEvent.type(title, "X");
    await userEvent.click(screen.getByRole("button", { name: tg("crm.common.cancel") }));

    expect(await screen.findByText(tg("crm.common.unsavedChangesTitle"))).toBeInTheDocument();
  });

  it("хатои МАЙДОНи сервер дар назди ҳамон майдон пайдо мешавад", async () => {
    setupEdit(() =>
      Promise.reject(
        new ApiClientError(400, {
          code: "validation_error",
          message: "хато",
          details: [{ field: "title", code: "max_length", message: "дароз" }],
          request_id: "req-3",
        })
      )
    );

    renderWithLocale(<EditOpportunityPage />);

    const title = await screen.findByLabelText(new RegExp(tg("crm.opportunities.fieldTitle")));
    await userEvent.type(title, "X");
    await userEvent.click(screen.getByRole("button", { name: tg("crm.common.save") }));

    expect(await screen.findByText(tg("crm.validation.tooLong"))).toBeInTheDocument();
    expect(title).toHaveAttribute("aria-invalid", "true");
  });
});
