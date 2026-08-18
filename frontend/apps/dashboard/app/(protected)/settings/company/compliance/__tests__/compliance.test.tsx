// Тестҳои саҳифаи МАЪЛУМОТ ВА ҲИСОБИ ШИРКАТ (Phase 17).
//
// Мавзӯи ин файл шаш дарвоза аст:
//   1. ҳолатҳои ҳатмии саҳифа — loading / error / empty / бе иҷозат;
//   2. доираи ШИРКАТ бе иҷозат УМУМАН пешниҳод намешавад (§132: ҳеҷ тугмаи
//      «мурда», ки кафолатан ба 403 мебарад);
//   3. содирот ва боргирӣ роҳи ВОҚЕИИ backend-ро месозанд;
//   4. тасдиқ бе `acknowledge` фиристода намешавад ва матни ошкорнома аз
//      СЕРВЕР меояд, на аз луғати мизоҷ;
//   5. **ГЕЙТИ ҲАҚИҚАТ** — сатри `pending` набояд ваъда диҳад, ки несткунӣ
//      иҷро мешавад; иҷрокунандаи backend пушти `COMPLIANCE_DELETION_ENABLED`
//      меистад, ки ПЕШФАРЗ ХОМӮШ аст;
//   6. хатои амал коди ФАҲМОи домен медиҳад, на «Хатогӣ»-и холӣ.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiClientError } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import {
  COMPLIANCE_PERMISSIONS,
  type AccountDeletionRequest,
  type DataExportJob,
  type DeletionDisclosure,
} from "@buildhub/types";
import { renderWithLocale } from "../../../../../components/__tests__/_harness/render";
import {
  makeAuthState,
  paginated,
  type ClientStub,
} from "../../../../../components/__tests__/_harness/stubs";
import CompanyCompliancePage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const tg = (key: string): string => translate("tg", key);

// =============================================================================
// Фабрикаҳо
// =============================================================================

function makeExport(overrides: Partial<DataExportJob> = {}): DataExportJob {
  return {
    id: "exp-1",
    scope: "user",
    subject_user: "user-1",
    status: "completed",
    row_count: 42,
    datasets: [{ key: "projects", rows: 42, total: 42, truncated: false }],
    truncated: false,
    expires_at: "2026-09-01T00:00:00Z",
    error_note: "",
    result_filename: "export.zip",
    result_size: 2048,
    result_content_type: "application/zip",
    created_by: "user-1",
    created_at: "2026-08-17T10:00:00Z",
    updated_at: "2026-08-17T10:05:00Z",
    row_version: 2,
    ...overrides,
  };
}

function makeDeletion(
  overrides: Partial<AccountDeletionRequest> = {}
): AccountDeletionRequest {
  return {
    id: "del-1",
    scope: "user",
    subject_user: "user-1",
    status: "pending",
    effect: "anonymize",
    execute_after: "2026-09-16T00:00:00Z",
    requested_by: "user-1",
    cancelled_at: null,
    cancelled_by: null,
    completed_at: null,
    result: {},
    error_note: "",
    created_at: "2026-08-17T10:00:00Z",
    updated_at: "2026-08-17T10:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

/**
 * Банди «чӣ нигоҳ дошта мешавад» ҳамчун собити ҶУДО.
 *
 * `DeletionDisclosure.retained` `Record<string, string>` аст ва зери
 * `noUncheckedIndexedAccess` хониши индексии он `string | undefined` медиҳад —
 * ҳол он ки тест худи ҲАМИН матнро интизор аст. Собити алоҳида фосиларо
 * мебандад ва дар як ҷо ҳам fixture, ҳам интизориро таъмин мекунад.
 */
const RETAINED_FINANCIAL = "Ҳуҷҷатҳои молиявӣ НИГОҲ дошта мешаванд.";

/** Ошкорномаи сервер бо иҷрокунандаи ФАЪОЛ — матн аз `registry_anonymize`. */
const DISCLOSURE: DeletionDisclosure = {
  effect: "anonymize",
  grace_days: 30,
  execution_enabled: true,
  summary: "Маълумоти шахсӣ нест карда мешавад. Ин ҳазфи ПУРРАИ ҳама чиз НЕСТ.",
  retained: { financial: RETAINED_FINANCIAL },
};

/**
 * Ошкорнома дар ҳолати ВОҚЕИИ насби ҷорӣ — `COMPLIANCE_DELETION_ENABLED=False`.
 *
 * Маҳз ҳамин ҷавобро сервери зинда медиҳад (санҷида шуд:
 * `GET /api/v1/compliance/deletion-requests/disclosure/` ->
 * `{"grace_days": null, "execution_enabled": false, …}`). `grace_days` қасдан
 * `null` аст: то фаъол шудани байрақ ҳеҷ давраи интизории воқеӣ вуҷуд надорад.
 */
const DISCLOSURE_DISABLED: DeletionDisclosure = {
  effect: "anonymize",
  grace_days: null,
  execution_enabled: false,
  summary:
    "Несткунии ХУДКОРи ҳисоб дар ин насб фаъол НЕСТ ва дархост қабул карда намешавад.",
  retained: { financial: RETAINED_FINANCIAL },
};

interface Calls {
  exportsList: number;
  deletionsList: number;
  create: unknown[];
  downloadUrl: string[];
  deletionCreate: unknown[];
  cancel: string[];
}

interface StubOptions {
  exports?: DataExportJob[];
  deletions?: AccountDeletionRequest[];
  disclosure?: DeletionDisclosure | (() => never);
  listError?: unknown;
  createError?: unknown;
  downloadError?: unknown;
  permissions?: readonly string[];
}

function setup(options: StubOptions = {}): Calls {
  const {
    exports = [],
    deletions = [],
    disclosure = DISCLOSURE,
    listError,
    createError,
    downloadError,
    permissions = [],
  } = options;

  const calls: Calls = {
    exportsList: 0,
    deletionsList: 0,
    create: [],
    downloadUrl: [],
    deletionCreate: [],
    cancel: [],
  };

  const client = {
    compliance: {
      exports: {
        list: async () => {
          calls.exportsList += 1;
          if (listError !== undefined) throw listError;
          return paginated(exports);
        },
        get: async () => {
          throw new Error("`exports.get` дар ин саҳифа даъват намешавад");
        },
        create: async (body: unknown, key?: string) => {
          calls.create.push({ body, key });
          if (createError !== undefined) throw createError;
          return makeExport({ id: "exp-new", status: "pending" });
        },
        downloadUrl: async (id: string) => {
          calls.downloadUrl.push(id);
          if (downloadError !== undefined) throw downloadError;
          return { url: "https://files.example/export.zip?sig=abc", expires_in: 300 };
        },
      },
      deletions: {
        list: async () => {
          calls.deletionsList += 1;
          if (listError !== undefined) throw listError;
          return paginated(deletions);
        },
        get: async () => {
          throw new Error("`deletions.get` дар ин саҳифа даъват намешавад");
        },
        disclosure: async () => {
          if (typeof disclosure === "function") return disclosure();
          return disclosure;
        },
        create: async (body: unknown, key?: string) => {
          calls.deletionCreate.push({ body, key });
          return { ...makeDeletion({ id: "del-new" }), disclosure: DISCLOSURE };
        },
        cancel: async (id: string) => {
          calls.cancel.push(id);
          return makeDeletion({ id, status: "cancelled" });
        },
      },
    },
  };

  auth.state = makeAuthState({ client: client as unknown as ClientStub, permissions });
  return calls;
}

beforeEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

// =============================================================================
// 1. Ҳолатҳои ҳатмии саҳифа
// =============================================================================

describe("саҳифаи риояи қонун · ҳолатҳо", () => {
  it("ҳолати БОРКУНӢ-ро пеш аз расидани ҷавоб нишон медиҳад", () => {
    setup();
    renderWithLocale(<CompanyCompliancePage />);
    expect(screen.getByTestId("compliance-loading")).toHaveTextContent(
      tg("compliance.common.loading")
    );
  });

  it("ҳолати ХОЛӢ-и ҳарду рӯйхатро бо роҳнамо нишон медиҳад", async () => {
    setup();
    renderWithLocale(<CompanyCompliancePage />);

    expect(await screen.findByTestId("compliance-exports-empty")).toHaveTextContent(
      tg("compliance.exports.empty")
    );
    expect(screen.getByTestId("compliance-exports-empty")).toHaveTextContent(
      tg("compliance.exports.emptyHint")
    );
    expect(screen.getByTestId("compliance-deletions-empty")).toHaveTextContent(
      tg("compliance.deletion.empty")
    );
    expect(screen.queryByTestId("compliance-exports-table")).toBeNull();
  });

  it("ҳолати ХАТО матни ФАҲМО, `request_id` ва тугмаи такрор медиҳад", async () => {
    setup({
      listError: new ApiClientError(429, {
        code: "rate_limited",
        message: "too many",
        details: null,
        request_id: "req-42",
      }),
    });
    renderWithLocale(<CompanyCompliancePage />);

    const alert = await screen.findByTestId("compliance-load-error");
    expect(alert).toHaveTextContent(tg("compliance.errors.rate_limited"));
    expect(alert).toHaveTextContent("req-42");
    expect(screen.getByRole("button", { name: tg("compliance.common.retry") })).toBeInTheDocument();
  });

  it("403-и сервер РАМЗИ иҷозати лозимиро нишон медиҳад, на «Хатогӣ»", async () => {
    setup({
      listError: new ApiClientError(403, {
        code: "permission_denied",
        message: "denied",
        details: { required_permission: COMPLIANCE_PERMISSIONS.requestDeletion },
        request_id: "req-7",
      }),
    });
    renderWithLocale(<CompanyCompliancePage />);

    expect(await screen.findByTestId("compliance-forbidden")).toHaveTextContent(
      COMPLIANCE_PERMISSIONS.requestDeletion
    );
  });
});

// =============================================================================
// 2. Гейти иҷозат — доираи ШИРКАТ
// =============================================================================

describe("саҳифаи риояи қонун · иҷозат", () => {
  it("бе `compliance.export_company` доираи ширкат УМУМАН пешниҳод намешавад", async () => {
    setup();
    renderWithLocale(<CompanyCompliancePage />);

    await screen.findByTestId("compliance-scope");
    const options = Array.from(
      screen.getByTestId("compliance-scope").querySelectorAll("option")
    ).map((option) => option.getAttribute("value"));

    expect(options).toEqual(["user"]);
    // Рамзи лозимӣ ошкоро навишта мешавад — корбар медонад ЧӢ пурсад.
    expect(screen.getByTestId("compliance-forbidden")).toHaveTextContent(
      COMPLIANCE_PERMISSIONS.exportCompany
    );
  });

  it("бо иҷозат доираи ширкат пайдо мешавад ва огоҳии иҷозат нест мешавад", async () => {
    setup({ permissions: [COMPLIANCE_PERMISSIONS.exportCompany] });
    renderWithLocale(<CompanyCompliancePage />);

    await screen.findByTestId("compliance-scope");
    const options = Array.from(
      screen.getByTestId("compliance-scope").querySelectorAll("option")
    ).map((option) => option.getAttribute("value"));

    expect(options).toEqual(["user", "company"]);
    expect(screen.queryByTestId("compliance-forbidden")).toBeNull();
  });
});

// =============================================================================
// 3. Содирот ва боргирӣ
// =============================================================================

describe("саҳифаи риояи қонун · содирот", () => {
  it("содироти нав бо доираи ХУДӢ ва БЕ `subject_user_id` фиристода мешавад", async () => {
    const calls = setup();
    const user = userEvent.setup();
    renderWithLocale(<CompanyCompliancePage />);

    await screen.findByTestId("compliance-create-export");
    await user.click(screen.getByTestId("compliance-create-export"));

    await waitFor(() => expect(calls.create).toHaveLength(1));
    const call = calls.create[0] as { body: Record<string, unknown>; key?: string };
    expect(call.body).toEqual({ scope: "user" });
    // Калиди идемпотентӣ ҲАМЕША фиристода мешавад: содирот амали гарон аст.
    expect(typeof call.key).toBe("string");
    expect(call.key).not.toBe("");
    // Рӯйхат аз нав хонда мешавад — сатри нав бояд пайдо шавад.
    await waitFor(() => expect(calls.exportsList).toBeGreaterThan(1));
  });

  it("боргирӣ URL-и НАВи имзошударо мегирад ва онро мекушояд", async () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    const calls = setup({ exports: [makeExport({ id: "exp-9", status: "completed" })] });
    const user = userEvent.setup();
    renderWithLocale(<CompanyCompliancePage />);

    await user.click(await screen.findByTestId("compliance-download-exp-9"));

    await waitFor(() => expect(calls.downloadUrl).toEqual(["exp-9"]));
    expect(openSpy).toHaveBeenCalledWith(
      "https://files.example/export.zip?sig=abc",
      "_blank",
      "noopener,noreferrer"
    );
  });

  it("job-и НОТАЙЁР тугмаи боргирӣ НАМЕГИРАД — матни рост ба ҷои он", async () => {
    setup({ exports: [makeExport({ id: "exp-p", status: "processing" })] });
    renderWithLocale(<CompanyCompliancePage />);

    await screen.findByTestId("compliance-export-exp-p");
    expect(screen.queryByTestId("compliance-download-exp-p")).toBeNull();
    expect(screen.getByTestId("compliance-export-exp-p")).toHaveTextContent(
      tg("compliance.exports.inFlight")
    );
  });

  it("архиви БУРИДАШУДА огоҳии намоён мегирад", async () => {
    setup({ exports: [makeExport({ id: "exp-t", truncated: true })] });
    renderWithLocale(<CompanyCompliancePage />);

    expect(await screen.findByTestId("compliance-export-exp-t")).toHaveTextContent(
      tg("compliance.exports.truncated")
    );
  });

  it("хатои содирот коди ДОМЕН-ро медиҳад, на «Хатогӣ»-и холӣ", async () => {
    setup({
      createError: new ApiClientError(409, {
        code: "compliance_export_too_large",
        message: "too large",
        details: null,
        request_id: "req-9",
      }),
    });
    const user = userEvent.setup();
    renderWithLocale(<CompanyCompliancePage />);

    await user.click(await screen.findByTestId("compliance-create-export"));

    expect(await screen.findByTestId("compliance-action-error")).toHaveTextContent(
      tg("compliance.errors.compliance_export_too_large")
    );
  });
});

// =============================================================================
// 4. Тасдиқи несткунӣ
// =============================================================================

describe("саҳифаи риояи қонун · тасдиқи несткунӣ", () => {
  it("матни ошкорнома аз СЕРВЕР меояд, на аз луғати мизоҷ", async () => {
    setup();
    const user = userEvent.setup();
    renderWithLocale(<CompanyCompliancePage />);

    await user.click(await screen.findByTestId("compliance-open-deletion"));

    expect(screen.getByTestId("compliance-disclosure-summary")).toHaveTextContent(
      DISCLOSURE.summary
    );
    expect(screen.getByTestId("compliance-retained-financial")).toHaveTextContent(
      RETAINED_FINANCIAL
    );
  });

  it("бе `acknowledge` тугмаи фиристодан БАСТА аст", async () => {
    const calls = setup();
    const user = userEvent.setup();
    renderWithLocale(<CompanyCompliancePage />);

    await user.click(await screen.findByTestId("compliance-open-deletion"));
    expect(screen.getByTestId("compliance-submit-deletion")).toBeDisabled();

    await user.click(screen.getByTestId("compliance-submit-deletion"));
    expect(calls.deletionCreate).toHaveLength(0);
  });

  it("бо тасдиқ дархост бо `acknowledge_effect: true` фиристода мешавад", async () => {
    const calls = setup();
    const user = userEvent.setup();
    renderWithLocale(<CompanyCompliancePage />);

    await user.click(await screen.findByTestId("compliance-open-deletion"));
    await user.click(screen.getByTestId("compliance-acknowledge"));
    await user.click(screen.getByTestId("compliance-submit-deletion"));

    await waitFor(() => expect(calls.deletionCreate).toHaveLength(1));
    const call = calls.deletionCreate[0] as { body: Record<string, unknown> };
    expect(call.body).toMatchObject({ scope: "user", acknowledge_effect: true });
  });

  // ===========================================================================
  // Гейти ИҶРОКУНАНДА — ҳолати ВОҚЕИИ насби ҷорӣ
  // ===========================================================================
  //
  // `COMPLIANCE_DELETION_ENABLED` пешфарз ХОМӮШ аст ва
  // `POST /deletion-requests/` дар он ҳолат `503
  // compliance_deletion_unavailable` медиҳад. Тугмаи фаъол кафолатан ба хато
  // мебарад — саҳифа бояд ҳолати ВОҚЕИРО бигӯяд.
  it("бо иҷрокунандаи ХОМӮШ тугмаи несткунӣ БАСТА ва сабаб ошкор аст", async () => {
    setup({ disclosure: DISCLOSURE_DISABLED });
    renderWithLocale(<CompanyCompliancePage />);

    expect(await screen.findByTestId("compliance-deletion-unavailable")).toHaveTextContent(
      tg("compliance.deletion.unavailable")
    );
    expect(screen.getByTestId("compliance-deletion-unavailable")).toHaveTextContent(
      tg("compliance.deletion.unavailableHint")
    );
    expect(screen.getByTestId("compliance-open-deletion")).toBeDisabled();
    // Ва ҳеҷ ҷои саҳифа санаи 30-рӯзаро ваъда намедиҳад.
    expect(screen.queryByTestId("compliance-confirm")).toBeNull();
  });

  it("бо иҷрокунандаи ФАЪОЛ огоҳии «фаъол нест» нест мешавад", async () => {
    setup();
    renderWithLocale(<CompanyCompliancePage />);

    await screen.findByTestId("compliance-open-deletion");
    expect(screen.queryByTestId("compliance-deletion-unavailable")).toBeNull();
    expect(screen.getByTestId("compliance-open-deletion")).not.toBeDisabled();
  });

  it("бе ошкорномаи сервер тасдиқ УМУМАН кушода намешавад", async () => {
    setup({
      disclosure: (): never => {
        throw new ApiClientError(500, {
          code: "internal_error",
          message: "boom",
          details: null,
          request_id: "req-1",
        });
      },
    });
    renderWithLocale(<CompanyCompliancePage />);

    expect(await screen.findByTestId("compliance-disclosure-missing")).toHaveTextContent(
      tg("compliance.deletion.disclosureUnavailable")
    );
    expect(screen.getByTestId("compliance-open-deletion")).toBeDisabled();
  });
});

// =============================================================================
// 5. ГЕЙТИ ҲАҚИҚАТ — муҳимтарин блоки ин файл
// =============================================================================
//
// `POST /compliance/deletion-requests/` ҳоло `201` бо `execute_after = now +
// 30 рӯз` бармегардонад, ҳол он ки иҷрокунандаи он пушти
// `COMPLIANCE_DELETION_ENABLED=False` меистад ва ҲЕҶ ГОҲ иҷро намешавад.
// Саҳифа набояд ваъда диҳад, ки несткунӣ рӯй медиҳад — ин тестҳо маҳз ҳамон
// ваъдаро мебанданд.

describe("саҳифаи риояи қонун · гейти ҳақиқат", () => {
  it("сатри `pending` мегӯяд, ки ҳанӯз ҳеҷ чиз тағйир НАЁФТААСТ", async () => {
    setup({ deletions: [makeDeletion({ id: "del-p", status: "pending" })] });
    renderWithLocale(<CompanyCompliancePage />);

    const row = await screen.findByTestId("compliance-deletion-del-p");
    expect(screen.getByTestId("compliance-unproven-del-p")).toHaveTextContent(
      tg("compliance.deletion.notExecutedYet")
    );
    // Ва ҳеҷ ҷои сатр «иҷро шуд»-ро ваъда намедиҳад.
    expect(row).not.toHaveTextContent(tg("compliance.deletion.executionProven"));
    expect(screen.queryByTestId("compliance-proven-del-p")).toBeNull();
  });

  it("санаи `execute_after` ҳамчун НАҚША эълон мешавад, на кафолат", async () => {
    setup({ deletions: [makeDeletion({ id: "del-p" })] });
    renderWithLocale(<CompanyCompliancePage />);

    expect(await screen.findByTestId("compliance-deletion-del-p")).toHaveTextContent(
      tg("compliance.deletion.plannedHint")
    );
  });

  it("матни «иҷро шуд» ТАНҲО бо тасдиқи сервер пайдо мешавад", async () => {
    setup({
      deletions: [
        makeDeletion({
          id: "del-c",
          status: "completed",
          completed_at: "2026-09-16T01:00:00Z",
          result: { contacts: 12 },
        }),
      ],
    });
    renderWithLocale(<CompanyCompliancePage />);

    expect(await screen.findByTestId("compliance-proven-del-c")).toHaveTextContent(
      tg("compliance.deletion.executionProven")
    );
    expect(screen.queryByTestId("compliance-unproven-del-c")).toBeNull();
  });

  it("`completed` БЕ `completed_at` ҳамоно исботнашуда ҳисоб мешавад", async () => {
    // Сатри нимкора набояд «иҷро шуд»-и қатъӣ бигирад: `deletionExecutionIsProven`
    // ҲАРДУ далелро талаб мекунад.
    setup({
      deletions: [makeDeletion({ id: "del-x", status: "completed", completed_at: null })],
    });
    renderWithLocale(<CompanyCompliancePage />);

    expect(await screen.findByTestId("compliance-unproven-del-x")).toHaveTextContent(
      tg("compliance.deletion.executionUnproven")
    );
  });
});

// =============================================================================
// 6. Бекор кардани дархост
// =============================================================================

describe("саҳифаи риояи қонун · бекоркунӣ", () => {
  it("сатри `pending` тугмаи бекоркунӣ дорад ва он роҳи дурустро месозад", async () => {
    const calls = setup({ deletions: [makeDeletion({ id: "del-p", status: "pending" })] });
    const user = userEvent.setup();
    renderWithLocale(<CompanyCompliancePage />);

    await user.click(await screen.findByTestId("compliance-cancel-del-p"));
    await waitFor(() => expect(calls.cancel).toEqual(["del-p"]));
  });

  it("сатри `processing` тугмаи бекоркунӣ НАДОРАД — сабаб ошкоро навишта мешавад", async () => {
    setup({ deletions: [makeDeletion({ id: "del-r", status: "processing" })] });
    renderWithLocale(<CompanyCompliancePage />);

    await screen.findByTestId("compliance-deletion-del-r");
    expect(screen.queryByTestId("compliance-cancel-del-r")).toBeNull();
    expect(screen.getByTestId("compliance-deletion-del-r")).toHaveTextContent(
      tg("compliance.deletion.notCancellable")
    );
  });
});
