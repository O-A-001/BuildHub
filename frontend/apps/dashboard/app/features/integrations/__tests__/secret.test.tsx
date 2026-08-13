// ЭКРАНИ СИРРИ ЯКДАФЪАИНА — муҳимтарин тести ин модул (Phase 12).
//
// Чор даъвои қатъӣ санҷида мешаванд:
//
//   1. сирр пас аз сохтани калид ЯК бор нишон дода мешавад;
//   2. пас аз пӯшидан он на дар DOM ҳаст ва на дар ҳолати React (кушодани
//      диалоги нав сирри кӯҳнаро НАМЕОРАД);
//   3. сирр ҲЕҶ ГОҲ ба `localStorage`/`sessionStorage` навишта намешавад;
//   4. намунаи `curl` ҷойгузин дорад, на сирри воқеӣ.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import type { AuthState } from "@buildhub/auth";
import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import { callArgs } from "../../../components/__tests__/_harness/stubs";
import { resetNavigation } from "../../../components/__tests__/_harness/nextNavigation";
import ApiKeysPage from "../../../(protected)/settings/integrations/api-keys/page";
import {
  ALL_INTEGRATION_PERMISSIONS,
  RAW_KEY,
  makeApiKey,
  makeApiKeyCreated,
  makeIntegrationsAuth,
  makeScopeCatalog,
  paginated,
} from "./_support";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

// Гейти план: тест дарвозаи иҷозатро месанҷад, на планро.
vi.mock("../../saas/shared/entitlements", () => ({
  useEntitlements: () => ({ hasFeature: () => true }),
}));

const t = (key: string): string => translate("tg", key);

beforeEach(() => {
  resetNavigation("/settings/integrations/api-keys");
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  auth.state = null;
});

/** Ҳамаи қиматҳои ҳарду анбори браузер ҳамчун як сатр. */
function storageDump(): string {
  const parts: string[] = [];
  for (const store of [window.localStorage, window.sessionStorage]) {
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (key === null) continue;
      parts.push(key, store.getItem(key) ?? "");
    }
  }
  return parts.join("|");
}

function mountWithCreate(created = makeApiKeyCreated()) {
  const create = vi.fn(async () => created);
  auth.state = makeIntegrationsAuth({
    permissions: [...ALL_INTEGRATION_PERMISSIONS],
    integrations: {
      apiKeys: {
        scopes: async () => makeScopeCatalog(),
        list: async () => paginated([makeApiKey()]),
        create,
      },
    },
  });
  renderWithLocale(<ApiKeysPage />);
  return { create };
}

async function createKey(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: t("integrations.apiKeys.create") }));
  await user.type(
    await screen.findByLabelText(new RegExp(t("integrations.apiKeys.name"))),
    "Муҳосибӣ"
  );
  await user.click(await screen.findByLabelText(/crm\.read/));
  await user.click(screen.getByRole("button", { name: t("integrations.common.action.create") }));
}

describe("integrations · экрани сирри якдафъаина", () => {
  it("сиррро ЯК бор бо огоҳии ошкор нишон медиҳад", async () => {
    const user = userEvent.setup();
    mountWithCreate();

    await createKey(user);

    const value = await screen.findByTestId("bhin-secret-value");
    expect(value).toHaveValue(RAW_KEY);

    // Огоҳӣ бояд ОШКОР бошад — на ишора, на матни хурди хокистарӣ.
    expect(screen.getByTestId("bhin-secret-warning")).toHaveTextContent(
      t("integrations.apiKeys.secretWarning")
    );
  });

  it("пас аз пӯшидан сирр на дар DOM ҳаст ва на дар ҳолати React", async () => {
    const user = userEvent.setup();
    mountWithCreate();

    await createKey(user);
    await screen.findByTestId("bhin-secret-value");

    await user.click(
      screen.getByRole("button", { name: t("integrations.apiKeys.secretAcknowledge") })
    );

    await waitFor(() => {
      expect(screen.queryByTestId("bhin-secret-value")).not.toBeInTheDocument();
    });
    // Ҳеҷ ҷои дигари саҳифа сатри хомро нигоҳ намедорад.
    expect(document.body.textContent ?? "").not.toContain(RAW_KEY);
    expect(document.body.innerHTML).not.toContain(RAW_KEY);
  });

  it("сиррро ба `localStorage`/`sessionStorage` НАМЕНАВИСАД", async () => {
    const user = userEvent.setup();
    mountWithCreate();

    // Ҷосус рӯи худи метод: ҳатто як даъвати `setItem` бо сирр гирифта шавад.
    const localSet = vi.spyOn(Storage.prototype, "setItem");

    await createKey(user);
    await screen.findByTestId("bhin-secret-value");

    const wrote = localSet.mock.calls.some((call) => String(call[1] ?? "").includes(RAW_KEY));
    expect(wrote).toBe(false);
    expect(storageDump()).not.toContain(RAW_KEY);

    await user.click(
      screen.getByRole("button", { name: t("integrations.apiKeys.secretAcknowledge") })
    );
    expect(storageDump()).not.toContain(RAW_KEY);

    localSet.mockRestore();
  });

  it("сиррро ба URL намегузорад", async () => {
    const user = userEvent.setup();
    mountWithCreate();

    await createKey(user);
    await screen.findByTestId("bhin-secret-value");

    expect(window.location.href).not.toContain(RAW_KEY);
    expect(window.location.search).not.toContain("SECRET");
  });

  it("намунаи `curl` ҷойгузин дорад, на сирри воқеӣ", async () => {
    const user = userEvent.setup();
    mountWithCreate();

    await createKey(user);
    const sample = await screen.findByTestId("bhin-secret-sample");

    expect(sample.textContent ?? "").toContain("Authorization: ApiKey <your-key>");
    expect(sample.textContent ?? "").not.toContain(RAW_KEY);
  });

  it("`POST /api-keys/` калиди идемпотентиро мефиристад", async () => {
    const user = userEvent.setup();
    const { create } = mountWithCreate();

    await createKey(user);
    await screen.findByTestId("bhin-secret-value");

    expect(create).toHaveBeenCalledTimes(1);
    const key = callArgs(create)[1];
    expect(typeof key).toBe("string");
    expect(String(key).length).toBeGreaterThan(8);
  });
});
