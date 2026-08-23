"use client";

// Панели ТАНЗИМИ 2FA (TOTP) — Phase 19.
//
// *** ЧАРО ИН ПАНЕЛ ЛОЗИМ ШУД ***
// `apps/authentication/urls.py` се сарҳад дорад (`2fa/setup`, `2fa/confirm`,
// `2fa/disable`) ва ҳамаашон кор мекунанд, вале дар frontend СИФР
// даъваткунанда буд. Дар айни замон `apps/super-admin` барои ҲАР дархости
// `/platform/**` дастгоҳи TOTP-и ТАСДИҚШУДАРО талаб мекунад
// (`IsPlatformStaff`). Натиҷа: админи НАВи платформа ҳеҷ гоҳ ворид шуда
// наметавонист — сабти дастгоҳ танҳо аз `manage.py shell` имконпазир буд.
//
// *** ЧАРО ҲОЛАТИ ҶОРИИ 2FA НИШОН ДОДА НАМЕШАВАД ***
// Ягон сарҳади `GET` барои он вуҷуд надорад ва `MeResponse` низ онро надорад.
// Ихтироъ кардани ҳолат дар клиент (масалан «агар setup бе парол гузашт —
// дастгоҳ набуд») маънои ҳадс задан дошт, ва ҳадси нодуруст дар экрани амният
// аз набудани маълумот БАДТАР аст. Аз ин рӯ панел танҳо он чиро мегӯяд, ки
// воқеан медонад, ва ҳарду роҳро ошкоро мекушояд: «танзим/иваз» ва «хомӯш».
//
// *** ЧАРО QR НЕСТ, БАЛКИ КАЛИД ВА `otpauth://` ***
// Сохтани QR китобхонаи навро талаб мекард. Ҳар барномаи authenticator вуруди
// ДАСТИИ калиди base32-ро дастгирӣ мекунад, ва `provisioning_uri` дар мобилӣ
// худи барномаро мекушояд. Вобастагии нав барои ороиш — қарзе, ки ин мавҷ
// намегирад.
//
// *** ЧАРО ПАРОЛ ДАР ҚАДАМИ ЯКУМ ИХТИЁРИСТ ***
// `services.setup_totp` онро ТАНҲО барои дастгоҳи ТАСДИҚШУДА талаб мекунад:
// иваз кардани дастгоҳи фаъол ҳамон эътимодномаро мехоҳад, ки хомӯш кардан.
// Барои насби АВВАЛИН майдон холӣ мемонад — маҷбур кардани он ҳар корбари
// навро бе сабаб бозмедошт.

import React, { useCallback, useState } from "react";
import { ApiClientError } from "@buildhub/api-client";
import type { TotpSetupResponse } from "@buildhub/types";
import { Button, Panel, bhFont, monoStyle } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { SaasField, saasControlStyle } from "./shared";

/** Ҳамон се методи `ApiClient`, ки панел даъват мекунад — на бештар. */
export interface TwoFactorApi {
  setupTotp: (password?: string) => Promise<TotpSetupResponse>;
  confirmTotp: (code: string) => Promise<{ recovery_codes: string[] }>;
  disableTotp: (password: string) => Promise<unknown>;
}

/**
 * Коди backend -> калиди матн.
 *
 * `invalid_credentials` ин ҷо маънои ЯГОНА дорад — «пароли ҷории шумо
 * нодуруст аст», на «шумо ворид нашудаед». Матни умумии `saas.errors.*` дар
 * ин экран корбарро гумроҳ мекард.
 */
const ERROR_KEYS: Readonly<Record<string, string>> = {
  invalid_credentials: "saas.security.error.invalid_credentials",
  otp_invalid: "saas.security.error.otp_invalid",
  mfa_required: "saas.security.error.mfa_required",
  rate_limited: "saas.security.error.rate_limited",
  rate_limit_exceeded: "saas.security.error.rate_limited",
};

function keyFor(error: unknown): string {
  const code = error instanceof ApiClientError ? error.code : "";
  return ERROR_KEYS[code] ?? "saas.security.error.failed";
}

/** Матни танҳохониш, ки корбар онро бо як клик нусхабардорӣ карда метавонад. */
function Secret({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      <span className="muted" style={{ fontSize: 12 }}>
        {label}
      </span>
      <code
        data-testid={testId}
        style={{ ...monoStyle, userSelect: "all", wordBreak: "break-all", fontSize: 13 }}
      >
        {value}
      </code>
    </div>
  );
}

export function TwoFactorPanel({ api }: { api: TwoFactorApi }) {
  const { t } = useLocale();

  const [setup, setSetup] = useState<TotpSetupResponse | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [disabled, setDisabled] = useState(false);

  const [setupPassword, setSetupPassword] = useState("");
  const [code, setCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");

  const [busy, setBusy] = useState<"" | "setup" | "confirm" | "disable">("");
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const start = useCallback(async () => {
    setBusy("setup");
    setErrorKey(null);
    setDisabled(false);
    try {
      // Парол ТАНҲО он вақт фиристода мешавад, ки корбар онро навишта бошад:
      // сатри холӣ ба `check_password("")` мерафт ва насби АВВАЛИНро бе ҳеҷ
      // сабаб рад мекард.
      const result = await api.setupTotp(setupPassword === "" ? undefined : setupPassword);
      setSetup(result);
      setRecovery(null);
      setCode("");
    } catch (raised: unknown) {
      setErrorKey(keyFor(raised));
    } finally {
      setBusy("");
    }
  }, [api, setupPassword]);

  const confirm = useCallback(async () => {
    if (code.trim() === "") {
      setErrorKey("saas.security.error.required");
      return;
    }
    setBusy("confirm");
    setErrorKey(null);
    try {
      const result = await api.confirmTotp(code.trim());
      setRecovery(result.recovery_codes);
      // Сирр аз ҳолат бардошта мешавад: он аллакай ФАЪОЛ шуд ва нигоҳ доштани
      // он дар экран танҳо тирезаи фошшавиро дароз мекард.
      setSetup(null);
      setSetupPassword("");
      setCode("");
    } catch (raised: unknown) {
      setErrorKey(keyFor(raised));
    } finally {
      setBusy("");
    }
  }, [api, code]);

  const disable = useCallback(async () => {
    if (disablePassword === "") {
      setErrorKey("saas.security.error.required");
      return;
    }
    setBusy("disable");
    setErrorKey(null);
    try {
      await api.disableTotp(disablePassword);
      setDisabled(true);
      setSetup(null);
      setRecovery(null);
      setDisablePassword("");
    } catch (raised: unknown) {
      setErrorKey(keyFor(raised));
    } finally {
      setBusy("");
    }
  }, [api, disablePassword]);

  return (
    <Panel as="section" style={{ display: "grid", gap: 16 }} data-testid="twofactor-panel">
      <div className="stack" style={{ gap: 4 }}>
        <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>
          {t("saas.security.twoFactor")}
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          {t("saas.security.twoFactorHint")}
        </p>
      </div>

      {/* --- Қадами 1: оғози танзим --- */}
      {setup === null && recovery === null ? (
        <section className="stack" style={{ gap: 12 }}>
          <p className="muted" style={{ margin: 0 }}>
            {t("saas.security.setupIntro")}
          </p>
          <SaasField
            label={t("saas.security.passwordForReplace")}
            htmlFor="twofactor-setup-password"
            hint={t("saas.security.passwordForReplaceHint")}
          >
            {({ describedBy, invalid }) => (
              <input
                id="twofactor-setup-password"
                data-testid="twofactor-setup-password"
                type="password"
                value={setupPassword}
                autoComplete="current-password"
                aria-describedby={describedBy}
                aria-invalid={invalid}
                style={saasControlStyle(invalid)}
                onChange={(event) => setSetupPassword(event.target.value)}
              />
            )}
          </SaasField>
          <div className="row">
            <Button
              variant="primary"
              data-testid="twofactor-start"
              disabled={busy !== ""}
              onClick={() => {
                void start();
              }}
            >
              {busy === "setup" ? t("saas.security.starting") : t("saas.security.start")}
            </Button>
          </div>
        </section>
      ) : null}

      {/* --- Қадами 2: сирр + тасдиқ --- */}
      {setup !== null ? (
        <section className="stack" style={{ gap: 12 }} data-testid="twofactor-secret-step">
          <Secret
            label={t("saas.security.secret")}
            value={setup.secret}
            testId="twofactor-secret"
          />
          <Secret
            label={t("saas.security.uri")}
            value={setup.provisioning_uri}
            testId="twofactor-uri"
          />
          <SaasField
            label={t("saas.security.code")}
            htmlFor="twofactor-code"
            hint={t("saas.security.codeHint")}
            required
          >
            {({ describedBy, invalid }) => (
              <input
                id="twofactor-code"
                value={code}
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-describedby={describedBy}
                aria-invalid={invalid}
                style={saasControlStyle(invalid)}
                onChange={(event) => setCode(event.target.value)}
              />
            )}
          </SaasField>
          <div className="row" style={{ gap: 8 }}>
            <Button
              variant="primary"
              data-testid="twofactor-confirm"
              disabled={busy !== ""}
              onClick={() => {
                void confirm();
              }}
            >
              {busy === "confirm" ? t("saas.security.confirming") : t("saas.security.confirm")}
            </Button>
            <Button
              variant="ghost"
              data-testid="twofactor-cancel"
              disabled={busy !== ""}
              onClick={() => {
                // Танҳо ҳолати ЭКРАН тоза мешавад. Сирри `pending` дар сервер
                // мемонад ва ба дастгоҳи ФАЪОЛ даст намерасонад — маҳз барои
                // ҳамин `setup_totp` онро ба `pending_secret_encrypted`
                // менависад.
                setSetup(null);
                setCode("");
                setErrorKey(null);
              }}
            >
              {t("saas.security.cancel")}
            </Button>
          </div>
        </section>
      ) : null}

      {/* --- Қадами 3: рамзҳои барқарорсозӣ (ЯК МАРОТИБА) --- */}
      {recovery !== null ? (
        <section className="stack" style={{ gap: 8 }} data-testid="twofactor-recovery">
          <p role="status" style={{ margin: 0 }}>
            {t("saas.security.enabled")}
          </p>
          <h3 style={{ margin: 0, fontSize: 14 }}>{t("saas.security.recoveryTitle")}</h3>
          <p className="muted" style={{ margin: 0 }}>
            {t("saas.security.recoveryHint")}
          </p>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {recovery.map((item) => (
              <li key={item}>
                <code style={{ userSelect: "all" }}>{item}</code>
              </li>
            ))}
          </ul>
          <div className="row">
            <Button
              variant="secondary"
              data-testid="twofactor-recovery-done"
              onClick={() => setRecovery(null)}
            >
              {t("saas.security.recoveryDone")}
            </Button>
          </div>
        </section>
      ) : null}

      {/* --- Хомӯш кардан --- */}
      <section className="stack" style={{ gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 14 }}>{t("saas.security.twoFactorDisable")}</h3>
        <p className="muted" style={{ margin: 0 }}>
          {t("saas.security.disableWarning")}
        </p>
        <SaasField label={t("saas.security.passwordForDisable")} htmlFor="twofactor-disable-password">
          {({ describedBy, invalid }) => (
            <input
              id="twofactor-disable-password"
              data-testid="twofactor-disable-password"
              type="password"
              value={disablePassword}
              autoComplete="current-password"
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={saasControlStyle(invalid)}
              onChange={(event) => setDisablePassword(event.target.value)}
            />
          )}
        </SaasField>
        <div className="row">
          <Button
            variant="secondary"
            data-testid="twofactor-disable"
            disabled={busy !== ""}
            onClick={() => {
              void disable();
            }}
          >
            {t("saas.security.twoFactorDisable")}
          </Button>
        </div>
        {disabled ? (
          <p role="status" style={{ margin: 0 }} data-testid="twofactor-disabled">
            {t("saas.security.disabled")}
          </p>
        ) : null}
      </section>

      {errorKey !== null ? (
        <p role="alert" className="error" style={{ margin: 0 }} data-testid="twofactor-error">
          {t(errorKey)}
        </p>
      ) : null}
    </Panel>
  );
}
