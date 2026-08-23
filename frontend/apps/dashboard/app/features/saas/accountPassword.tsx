"use client";

// Иваз кардани ПАРОЛ ва бастани ҲАМАИ сессияҳо (Phase 19).
//
// *** ЧАРО ИН ПАНЕЛ ЛОЗИМ ШУД ***
// Ҳарду сарҳад аз Phase 1 кор мекунанд ва ҳарду СИФР даъваткунанда доштанд:
//
//   * `POST /auth/password/change/` — корманд паролашро иваз карда
//     наметавонист. Ягона роҳи иваз кардан ҷараёни «фаромӯш кардам» аз почта
//     буд — яъне корбар маҷбур мешуд вонамуд кунад, ки паролашро гум кардааст;
//   * `POST /auth/logout-all/` — пас аз гум шудани дастгоҳ ҳеҷ роҳи бастани
//     сессияҳои бегона набуд.
//
// *** ЧАРО ҲАРДУ АМАЛ БА ВУРУД МЕБАРАНД ***
// `services.change_password` ва `services.logout_all` ҳарду ҳамаи сессияҳои
// корбарро бекор мекунанд — ҳамроҳи сессияи ҶОРӢ. Аз ин рӯ панел пас аз
// муваффақият худаш `logout()` мекунад ва ба `/login` мебарад: вагарна корбар
// дар саҳифаи «зинда»-и бо токени мурда мемонд ва ҳар клики навбатӣ 401
// мегирифт — рафтори «система вайрон шуд».

import React, { useCallback, useState } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { Button, Panel, bhFont } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { SaasField, saasControlStyle } from "./shared";

export interface AccountPasswordApi {
  changePassword: (oldPassword: string, newPassword: string) => Promise<unknown>;
  logoutAll: () => Promise<{ revoked: number }>;
}

/**
 * Коди backend -> калиди матн.
 *
 * `invalid_password` коди ХОСИ `change_password` аст ва маънои «пароли
 * ҶОРИИ шумо нодуруст»-ро дорад; `validation_error` бошад — «пароли НАВ суст
 * аст». Ду ҷумлаи ҷудо, вагарна корбар намедонист, кадом майдонро ислоҳ
 * кунад.
 */
const ERROR_KEYS: Readonly<Record<string, string>> = {
  invalid_password: "saas.security.error.invalid_password",
  invalid_credentials: "saas.security.error.invalid_password",
  validation_error: "saas.security.error.weakPassword",
  rate_limited: "saas.security.error.rate_limited",
  rate_limit_exceeded: "saas.security.error.rate_limited",
};

function keyFor(error: unknown): string {
  const code = error instanceof ApiClientError ? error.code : "";
  return ERROR_KEYS[code] ?? "saas.security.error.failed";
}

export function AccountPasswordPanel({
  api,
  onSessionsClosed,
}: {
  api: AccountPasswordApi;
  onSessionsClosed: () => void;
}) {
  const { t } = useLocale();

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState<"" | "change" | "logout">("");
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const change = useCallback(async () => {
    if (oldPassword === "" || newPassword === "") {
      setErrorKey("saas.security.error.required");
      return;
    }
    if (newPassword !== confirm) {
      setErrorKey("saas.security.error.mismatch");
      return;
    }
    setBusy("change");
    setErrorKey(null);
    setDoneKey(null);
    try {
      await api.changePassword(oldPassword, newPassword);
      setOldPassword("");
      setNewPassword("");
      setConfirm("");
      setDoneKey("saas.security.changePasswordDone");
      onSessionsClosed();
    } catch (raised: unknown) {
      setErrorKey(keyFor(raised));
    } finally {
      setBusy("");
    }
  }, [api, confirm, newPassword, oldPassword, onSessionsClosed]);

  const logoutEverywhere = useCallback(async () => {
    setBusy("logout");
    setErrorKey(null);
    setDoneKey(null);
    try {
      await api.logoutAll();
      setDoneKey("saas.security.logoutAllDone");
      onSessionsClosed();
    } catch (raised: unknown) {
      setErrorKey(keyFor(raised));
    } finally {
      setBusy("");
    }
  }, [api, onSessionsClosed]);

  return (
    <div className="stack" style={{ gap: 16 }} data-testid="account-password-panel">
      <Panel as="section" style={{ display: "grid", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>
          {t("saas.security.changePassword")}
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          {t("saas.security.changePasswordHint")}
        </p>

        <SaasField label={t("saas.security.oldPassword")} htmlFor="account-old-password" required>
          {({ describedBy, invalid }) => (
            <input
              id="account-old-password"
              data-testid="account-old-password"
              type="password"
              value={oldPassword}
              autoComplete="current-password"
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={saasControlStyle(invalid)}
              onChange={(event) => setOldPassword(event.target.value)}
            />
          )}
        </SaasField>

        <SaasField label={t("saas.security.newPassword")} htmlFor="account-new-password" required>
          {({ describedBy, invalid }) => (
            <input
              id="account-new-password"
              data-testid="account-new-password"
              type="password"
              value={newPassword}
              autoComplete="new-password"
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={saasControlStyle(invalid)}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          )}
        </SaasField>

        <SaasField
          label={t("saas.security.newPasswordConfirm")}
          htmlFor="account-new-password-confirm"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="account-new-password-confirm"
              data-testid="account-new-password-confirm"
              type="password"
              value={confirm}
              autoComplete="new-password"
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={saasControlStyle(invalid)}
              onChange={(event) => setConfirm(event.target.value)}
            />
          )}
        </SaasField>

        <div className="row">
          <Button
            variant="primary"
            data-testid="account-change-password"
            disabled={busy !== ""}
            onClick={() => {
              void change();
            }}
          >
            {t("saas.security.changePasswordSubmit")}
          </Button>
        </div>
      </Panel>

      <Panel as="section" style={{ display: "grid", gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>
          {t("saas.security.logoutAll")}
        </h3>
        <p className="muted" style={{ margin: 0 }}>
          {t("saas.security.logoutAllHint")}
        </p>
        <div className="row">
          <Button
            variant="secondary"
            data-testid="account-logout-all"
            disabled={busy !== ""}
            onClick={() => {
              void logoutEverywhere();
            }}
          >
            {t("saas.security.logoutAll")}
          </Button>
        </div>
      </Panel>

      {doneKey !== null ? (
        <p role="status" style={{ margin: 0 }} data-testid="account-password-done">
          {t(doneKey)}
        </p>
      ) : null}

      {errorKey !== null ? (
        <p role="alert" className="error" style={{ margin: 0 }} data-testid="account-password-error">
          {t(errorKey)}
        </p>
      ) : null}
    </div>
  );
}
