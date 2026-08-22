// Тестҳои `hooks/useCrmDictionaries.ts`.
//
// ДУ ФАРЗИЯИ АСОСӢ:
//   1. ҲЕҶ ГОҲ КОДИ ХОМ. Ҳар коди номаълум матни «номаълум»-и i18n мегирад —
//      корбар ҳеҷ гоҳ `duplicate_unit_interest`-ро намебинад;
//   2. КЭШИ САТҲИ МОДУЛ. Ҳафт дархост дар як сессия ЯК маротиба меравад ва
//      ҳангоми ҳаракат байни саҳифаҳо такрор намешавад.
//
// Кэш ба ШИРКАТ баста аст, бинобар ин тест инро низ месанҷад: ширкати дигар
// маълумоти ширкати пешинаро НАМЕГИРАД.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import React from "react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  ActivityType,
  CrmDictionaryBase,
  CrmMetaEnums,
  CrmMetaStatuses,
  DealStage,
  LeadSource,
  LostReason,
  Paginated,
  SalesTeam,
} from "@buildhub/types";
import { LocaleProvider } from "../../../../locale";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../components/__tests__/_harness/stubs";
import {
  CRM_DICTIONARY_KINDS,
  clearCrmDictionariesCache,
  resolveCrmLabel,
  resolveCrmOptions,
  useCrmDictionaries,
  type CrmDictionaryData,
} from "../hooks/useCrmDictionaries";

// --- дубли `@buildhub/auth` --------------------------------------------------

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

// --- маълумоти намунавӣ ------------------------------------------------------

function base(
  id: string,
  code: string,
  name: string,
  overrides: Partial<CrmDictionaryBase> = {}
): CrmDictionaryBase {
  return {
    id,
    company: "company-1",
    is_global: false,
    code,
    name,
    description: "",
    is_active: true,
    sort_order: 0,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function leadSource(
  id: string,
  code: string,
  name: string,
  overrides: Partial<LeadSource> = {}
): LeadSource {
  return { ...base(id, code, name), source_type: "social_media", ...overrides };
}

function dealStage(
  id: string,
  code: string,
  name: string,
  overrides: Partial<DealStage> = {}
): DealStage {
  return {
    ...base(id, code, name),
    is_closed: false,
    is_system: false,
    color: "",
    icon: "",
    ...overrides,
  };
}

function salesTeam(
  id: string,
  code: string,
  name: string,
  overrides: Partial<SalesTeam> = {}
): SalesTeam {
  return {
    id,
    company: "company-1",
    code,
    name,
    manager: null,
    members: [],
    projects: [],
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function page<T>(results: T[], next: string | null = null): Paginated<T> {
  return { count: results.length, next, previous: null, results };
}

// --- дубли клиенти API -------------------------------------------------------

interface DictionaryApiStub {
  leadSources: { list: ReturnType<typeof vi.fn> };
  dealStages: { list: ReturnType<typeof vi.fn> };
  lostReasons: { list: ReturnType<typeof vi.fn> };
  activityTypes: { list: ReturnType<typeof vi.fn> };
  salesTeams: { list: ReturnType<typeof vi.fn> };
  meta: { enums: ReturnType<typeof vi.fn>; statuses: ReturnType<typeof vi.fn> };
}

interface ApiOverrides {
  leadSources?: LeadSource[];
  dealStages?: DealStage[];
  lostReasons?: LostReason[];
  activityTypes?: ActivityType[];
  salesTeams?: SalesTeam[];
  /** Мазмуни `enums`-и ҷавоби `/crm/meta/enums/` (бе печонаи берунӣ). */
  enums?: CrmMetaEnums["enums"];
  /** Мазмуни `statuses`-и ҷавоби `/crm/meta/statuses/`. */
  statuses?: CrmMetaStatuses["statuses"];
}

function makeApi(overrides: ApiOverrides = {}): DictionaryApiStub {
  return {
    leadSources: { list: vi.fn(() => Promise.resolve(page(overrides.leadSources ?? []))) },
    dealStages: { list: vi.fn(() => Promise.resolve(page(overrides.dealStages ?? []))) },
    lostReasons: { list: vi.fn(() => Promise.resolve(page(overrides.lostReasons ?? []))) },
    activityTypes: { list: vi.fn(() => Promise.resolve(page(overrides.activityTypes ?? []))) },
    salesTeams: { list: vi.fn(() => Promise.resolve(page(overrides.salesTeams ?? []))) },
    meta: {
      enums: vi.fn(() => Promise.resolve({ enums: overrides.enums ?? {} })),
      statuses: vi.fn(() => Promise.resolve({ statuses: overrides.statuses ?? {} })),
    },
  };
}

/**
 * Дубли `ApiClient` бо танҳо шохаи луғатҳо.
 *
 * `ApiClient` майдонҳои private дорад ва объекти оддӣ сохторан ба он мувофиқ
 * шуда наметавонад — ин ЯГОНА cast-и файл аст ва он ҳамин ҷо ҷамъ шудааст.
 */
function clientWith(api: DictionaryApiStub): ClientStub {
  return { crm: { dictionaries: api } } as unknown as ClientStub;
}

function setAuth(api: DictionaryApiStub, companyId: string | null = "company-1"): void {
  auth.state = { ...makeAuthState({ client: clientWith(api) }), companyId };
}

function wrapper({ children }: { children: React.ReactNode }) {
  return React.createElement(LocaleProvider, null, children);
}

const UNKNOWN = translate("tg", "crm.common.unknown");

beforeEach(() => {
  clearCrmDictionariesCache();
  window.localStorage.setItem("bh.locale", "tg");
});

afterEach(() => {
  auth.state = null;
  clearCrmDictionariesCache();
});

// --- функсияҳои соф ----------------------------------------------------------

const EMPTY_DATA: CrmDictionaryData = {
  leadSources: [],
  dealStages: [],
  lostReasons: [],
  activityTypes: [],
  salesTeams: [],
  enums: {},
  statuses: {},
};

function tr(key: string): string {
  return translate("tg", key);
}

function has(key: string): boolean {
  // Дар пакети i18n калидҳои `crm.enum.*`/`crm.status.*` ҳанӯз нестанд; ин ёвар
  // ҳамон рафтори `hasTranslation`-ро барои маҷмӯи маҳдуд тақлид мекунад.
  return key === "crm.common.unknown";
}

describe("resolveCrmLabel — код ҳеҷ гоҳ хом намемонад", () => {
  it("номи сатри луғатро медиҳад", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      leadSources: [leadSource("s-1", "instagram", "Instagram кампания")],
    };
    expect(resolveCrmLabel(data, "leadSource", "instagram", tr, has)).toBe("Instagram кампания");
  });

  it("сатрро аз рӯи `id` низ меёбад", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      dealStages: [dealStage("st-1", "negotiation", "Гуфтушунид")],
    };
    expect(resolveCrmLabel(data, "dealStage", "st-1", tr, has)).toBe("Гуфтушунид");
  });

  it("дастаи фурӯшро аз ҷадвали худаш мегирад", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      salesTeams: [salesTeam("t-1", "north", "Дастаи шимол")],
    };
    expect(resolveCrmLabel(data, "salesTeam", "north", tr, has)).toBe("Дастаи шимол");
  });

  it("матни `/crm/meta/enums/` истифода мешавад, агар луғат надошта бошад", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      enums: { LeadStatus: [{ value: "qualified", label: "Тасдиқшуда" }] },
    };
    expect(resolveCrmLabel(data, "LeadStatus", "qualified", tr, has)).toBe("Тасдиқшуда");
  });

  it("матни `/crm/meta/statuses/` низ кор мекунад", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      statuses: { reservation: [{ value: "active", label: "Фаъол" }] },
    };
    expect(resolveCrmLabel(data, "reservation", "active", tr, has)).toBe("Фаъол");
  });

  it("коди НОМАЪЛУМ матни «номаълум» медиҳад, на коди хом", () => {
    const label = resolveCrmLabel(EMPTY_DATA, "LeadStatus", "converted_to_contract", tr, has);
    expect(label).toBe(UNKNOWN);
    expect(label).not.toContain("converted_to_contract");
  });

  it("коди холӣ низ «номаълум» медиҳад", () => {
    expect(resolveCrmLabel(EMPTY_DATA, "leadSource", "", tr, has)).toBe(UNKNOWN);
  });

  it("номи холии сатр ба фолбэк мегузарад", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      lostReasons: [base("r-1", "too_expensive", "")],
      enums: { lostReason: [{ value: "too_expensive", label: "Нарх баланд" }] },
    };
    expect(resolveCrmLabel(data, "lostReason", "too_expensive", tr, has)).toBe("Нарх баланд");
  });

  it("калиди i18n аз номи сатри луғат БОЛОТАР аст", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      leadSources: [leadSource("s-1", "instagram", "Номи ширкат")],
    };
    const withKey = (key: string) => key === "crm.enum.leadSource.instagram";
    const translated = (key: string) => (withKey(key) ? "Матни тарҷумашуда" : tr(key));
    expect(resolveCrmLabel(data, "leadSource", "instagram", translated, withKey)).toBe(
      "Матни тарҷумашуда"
    );
  });
});

describe("resolveCrmOptions", () => {
  it("танҳо сатрҳои ФАЪОЛ ва бо тартиби `sort_order`", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      leadSources: [
        leadSource("s-3", "site", "Сомона", { sort_order: 3 }),
        leadSource("s-1", "instagram", "Instagram", { sort_order: 1 }),
        leadSource("s-9", "old", "Кӯҳна", { sort_order: 2, is_active: false }),
      ],
    };
    expect(resolveCrmOptions(data, "leadSource", tr, has)).toEqual([
      { value: "instagram", label: "Instagram" },
      { value: "site", label: "Сомона" },
    ]);
  });

  it("дастаи фурӯш низ танҳо сатрҳои фаъолро медиҳад", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      salesTeams: [
        salesTeam("t-1", "north", "Шимол"),
        salesTeam("t-2", "south", "Ҷануб", { is_active: false }),
      ],
    };
    expect(resolveCrmOptions(data, "salesTeam", tr, has)).toEqual([
      { value: "north", label: "Шимол" },
    ]);
  });

  it("барои enum рӯйхат аз реестри сервер меояд", () => {
    const data: CrmDictionaryData = {
      ...EMPTY_DATA,
      enums: {
        LeadStatus: [
          { value: "new", label: "Нав" },
          { value: "qualified", label: "Тасдиқшуда" },
        ],
      },
    };
    expect(resolveCrmOptions(data, "LeadStatus", tr, has)).toEqual([
      { value: "new", label: "Нав" },
      { value: "qualified", label: "Тасдиқшуда" },
    ]);
  });

  it("навъи номаълум рӯйхати холӣ медиҳад", () => {
    expect(resolveCrmOptions(EMPTY_DATA, "ЧизиНомаълум", tr, has)).toEqual([]);
  });

  it("ҳамаи навъҳои луғат эълоншуда бе хато кор мекунанд", () => {
    for (const kind of CRM_DICTIONARY_KINDS) {
      expect(resolveCrmOptions(EMPTY_DATA, kind, tr, has)).toEqual([]);
      expect(resolveCrmLabel(EMPTY_DATA, kind, "ҳеҷ", tr, has)).toBe(UNKNOWN);
    }
  });
});

// --- hook --------------------------------------------------------------------

describe("useCrmDictionaries — боркунӣ ва матн", () => {
  it("матни намоишро аз луғати бор кардашуда мегирад", async () => {
    const api = makeApi({
      leadSources: [leadSource("s-1", "instagram", "Instagram кампания")],
      salesTeams: [salesTeam("t-1", "north", "Дастаи шимол")],
      statuses: { lead: [{ value: "qualified", label: "Тасдиқшуда" }] },
      enums: { LeadStatus: [{ value: "new", label: "Нав" }] },
    });
    setAuth(api);

    const { result } = renderHook(() => useCrmDictionaries(), { wrapper });

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.label("leadSource", "instagram")).toBe("Instagram кампания");
    expect(result.current.label("salesTeam", "north")).toBe("Дастаи шимол");
    expect(result.current.label("lead", "qualified")).toBe("Тасдиқшуда");
    expect(result.current.label("LeadStatus", "new")).toBe("Нав");
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("коди НОМАЪЛУМ матни фолбэк медиҳад, на коди хом", async () => {
    setAuth(makeApi());
    const { result } = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));

    const label = result.current.label("lead", "converted_to_contract");
    expect(label).toBe(UNKNOWN);
    expect(label).not.toContain("converted_to_contract");
  });

  it("`options` рӯйхати `<select>`-ро медиҳад", async () => {
    setAuth(
      makeApi({
        dealStages: [
          dealStage("st-2", "won", "Бурд", { sort_order: 2, is_closed: true }),
          dealStage("st-1", "negotiation", "Гуфтушунид", { sort_order: 1 }),
        ],
      })
    );
    const { result } = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.options("dealStage")).toEqual([
      { value: "negotiation", label: "Гуфтушунид" },
      { value: "won", label: "Бурд" },
    ]);
  });

  it("ҳамаи саҳифаҳои луғат бор карда мешаванд", async () => {
    const api = makeApi();
    api.leadSources.list = vi.fn((params: { page?: number }) =>
      Promise.resolve(
        params.page === 1
          ? page([leadSource("s-1", "a", "Аввал")], "http://api/next")
          : page([leadSource("s-2", "b", "Дуюм")])
      )
    );
    setAuth(api);

    const { result } = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(api.leadSources.list).toHaveBeenCalledTimes(2);
    expect(result.current.label("leadSource", "b")).toBe("Дуюм");
  });

  it("ҳафт дархост параллел мераванд", async () => {
    const api = makeApi();
    setAuth(api);
    const { result } = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(api.leadSources.list).toHaveBeenCalledTimes(1);
    expect(api.dealStages.list).toHaveBeenCalledTimes(1);
    expect(api.lostReasons.list).toHaveBeenCalledTimes(1);
    expect(api.activityTypes.list).toHaveBeenCalledTimes(1);
    expect(api.salesTeams.list).toHaveBeenCalledTimes(1);
    expect(api.meta.enums).toHaveBeenCalledTimes(1);
    expect(api.meta.statuses).toHaveBeenCalledTimes(1);
  });
});

describe("useCrmDictionaries — кэш", () => {
  it("дархости ДУЮМ шабакаро дубора намезанад", async () => {
    const api = makeApi({ leadSources: [leadSource("s-1", "instagram", "Instagram")] });
    setAuth(api);

    const first = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(first.result.current.ready).toBe(true));

    const second = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(second.result.current.ready).toBe(true));

    expect(api.leadSources.list).toHaveBeenCalledTimes(1);
    expect(api.meta.enums).toHaveBeenCalledTimes(1);
    expect(second.result.current.label("leadSource", "instagram")).toBe("Instagram");
  });

  it("баъди unmount ва mount-и нав низ кэш кор мекунад", async () => {
    const api = makeApi();
    setAuth(api);

    const first = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(first.result.current.ready).toBe(true));
    first.unmount();

    const second = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(second.result.current.ready).toBe(true));

    expect(api.meta.enums).toHaveBeenCalledTimes(1);
  });

  it("кэш ба ШИРКАТ баста аст", async () => {
    const api = makeApi({ leadSources: [leadSource("s-1", "instagram", "Ширкати 1")] });
    setAuth(api, "company-1");
    const first = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(first.result.current.ready).toBe(true));

    setAuth(api, "company-2");
    const second = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(second.result.current.ready).toBe(true));

    expect(api.meta.enums).toHaveBeenCalledTimes(2);
  });

  it("`clearCrmDictionariesCache()` кэшро тоза мекунад", async () => {
    const api = makeApi();
    setAuth(api);

    const first = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(first.result.current.ready).toBe(true));
    first.unmount();

    clearCrmDictionariesCache();

    const second = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(second.result.current.ready).toBe(true));
    expect(api.meta.enums).toHaveBeenCalledTimes(2);
  });

  it("`reload()` кэшро тоза карда, маълумоти НАВРО меорад", async () => {
    let names = ["Номи кӯҳна"];
    const api = makeApi();
    api.leadSources.list = vi.fn(() =>
      Promise.resolve(page(names.map((name, index) => leadSource(`s-${index}`, "instagram", name))))
    );
    setAuth(api);

    const { result } = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.label("leadSource", "instagram")).toBe("Номи кӯҳна");

    names = ["Номи нав"];
    await act(async () => {
      result.current.reload();
    });
    await waitFor(() => expect(result.current.label("leadSource", "instagram")).toBe("Номи нав"));
    expect(api.leadSources.list).toHaveBeenCalledTimes(2);
  });
});

describe("useCrmDictionaries — ҳолатҳои ноком", () => {
  it("хатои дархост саҳифаро намешиканад — матн ба «номаълум» мегузарад", async () => {
    const failure = new Error("сервер афтод");
    const api = makeApi();
    api.meta.enums = vi.fn(() => Promise.reject(failure));
    setAuth(api);

    const { result } = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(result.current.error).toBe(failure));

    expect(result.current.ready).toBe(false);
    expect(result.current.label("lead", "qualified")).toBe(UNKNOWN);
    expect(result.current.options("leadSource")).toEqual([]);
  });

  it("дархости НОКОМ дар кэш намемонад", async () => {
    let attempt = 0;
    const api = makeApi();
    api.meta.enums = vi.fn(() => {
      attempt += 1;
      return attempt === 1 ? Promise.reject(new Error("ноком")) : Promise.resolve({ enums: {} });
    });
    setAuth(api);

    const first = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(first.result.current.error).not.toBeNull());
    first.unmount();

    const second = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(second.result.current.ready).toBe(true));
    expect(api.meta.enums).toHaveBeenCalledTimes(2);
  });

  it("бе ширкат ҳеҷ дархост намеравад", async () => {
    const api = makeApi();
    setAuth(api, null);

    const { result } = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(api.meta.enums).not.toHaveBeenCalled();
    expect(result.current.ready).toBe(false);
    expect(result.current.label("lead", "qualified")).toBe(UNKNOWN);
  });
});

// =============================================================================
// Забон: ярлыкҳои enum аз СЕРВЕР меоянд, пас локал бояд ба он бирасад
// =============================================================================
//
// *** ЧАРО ИН БЛОК ВУҶУД ДОРАД ***
//
// `/crm/meta/enums/` акнун ярлыкҳои ба ЗАБОН вобастаро бармегардонад. То ин
// ислоҳ ду камбудӣ буд:
//   1. `meta.enums()` ҳеҷ параметр намегирифт — сервер ба забони ПРОФИЛ
//      бармегашт ва ивази забони интерфейс ҳеҷ таъсир надошт;
//   2. кэши сатҳи модул калиди танҳо `companyId` дошт — забони БОРИ ЯКУМ то
//      навсозии браузер мемонд.
//
// Дар зинда ин чунин менамуд: корбар забонро ба русӣ мегардонд, тамоми
// интерфейс тарҷума мешуд, вале ҳолати lead ва сарчашма тоҷикӣ мемонданд.

describe("забони луғатҳо", () => {
  it("локали ҷориро ба сарҳади сервер мефиристад", async () => {
    window.localStorage.setItem("bh.locale", "ru");
    const api = makeApi({});
    setAuth(api);

    const { result } = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(api.meta.enums).toHaveBeenCalledWith("ru");
    expect(api.meta.statuses).toHaveBeenCalledWith("ru");
  });

  it("кэш ба ЗАБОН баста аст — забони дигар дархости НАВ мегирад", async () => {
    // Кэш ҚАСДАН тоза карда НАМЕШАВАД: маҳз ин исбот мекунад, ки калиди он
    // забонро дар бар мегирад. Бо калиди танҳо `companyId` дархости дуюм аз
    // кэш меомад ва корбар ярлыкҳои забони пешинро мегирифт.
    window.localStorage.setItem("bh.locale", "tg");
    const api = makeApi({});
    setAuth(api);

    const first = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(first.result.current.ready).toBe(true));
    expect(api.meta.enums).toHaveBeenCalledTimes(1);
    expect(api.meta.enums).toHaveBeenLastCalledWith("tg");
    first.unmount();

    window.localStorage.setItem("bh.locale", "en");
    const second = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(second.result.current.ready).toBe(true));

    expect(api.meta.enums).toHaveBeenCalledTimes(2);
    expect(api.meta.enums).toHaveBeenLastCalledWith("en");
  });

  it("ҳамон забон кэшро истифода мебарад (муҳофиз аз дархости зиёдатӣ)", async () => {
    window.localStorage.setItem("bh.locale", "tg");
    const api = makeApi({});
    setAuth(api);

    const first = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(first.result.current.ready).toBe(true));
    first.unmount();

    const second = renderHook(() => useCrmDictionaries(), { wrapper });
    await waitFor(() => expect(second.result.current.ready).toBe(true));

    expect(api.meta.enums).toHaveBeenCalledTimes(1);
  });
});
