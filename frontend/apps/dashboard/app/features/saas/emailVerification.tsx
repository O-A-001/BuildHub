"use client";

// Панели ТАСДИҚИ EMAIL (Phase 19) — як компонент барои ДУ ҷои даъват.
//
// *** ЧАРО ИН ҶО, НА ДУ НУСХА ***
// Ҳамон ҷараён аз ду дар кушода мешавад:
//
//   1. қадами ШАШУМИ `app/signup/page.tsx` — корбар маҳз ҳозир сабт шуд ва
//      почтаи ӯ аллакай маълум аст;
//   2. саҳифаи ОММАВИИ `app/verify-email/page.tsx` — корбар табро баст,
//      мактубро дар телефон кушод ё умуман браузери дигар дорад.
//
// Дар ҳарду ҳолат ҳамон ду сарҳад даъват мешаванд ва ҳамон ҳашт коди хато
// маъно доранд. Ду нусха дер ё зуд ду рафтори гуногун медоданд — маҳз он
// намуди камбудӣ, ки ин мавҷ мебандад.
//
// *** ЧАРО ДАРВОЗА «МУЛОИМ» АСТ ВА ПАНЕЛ ИНРО МЕГӮЯД ***
// `apps/companies/services_signup.require_verified_email` ЯГОНА ҳалқаро
// мебандад — даъвати одамони нав. Мизи корӣ бе тасдиқ низ кушода мешавад.
// Аз ин рӯ панел ҳеҷ гоҳ роҳро намебандад ва ҳамеша роҳи «баъдтар» дорад:
// экрани маҷбурӣ конверсияро мекушт, дар ҳоле ки backend онро талаб намекунад.
//
// *** ЧАРО «АЗ НАВ ФИРИСТОДАН» ҲЕҶ ГОҲ НАМЕГӮЯД «ҲИСОБ ҲАСТ» ***
// `ResendVerificationView` барои ҳисоби НАБУДА ҳамон ҷавобро медиҳад, вагарна
// endpoint ба рӯйхатбарории почтаҳои сабтшуда табдил меёфт. Матни
// `saas.signup.verify.resent` бо «Агар чунин ҳисоб бошад…» оғоз мешавад ва
// ин шарт ҳатмист.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { Button } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { SaasField, saasControlStyle } from "./shared";

export interface EmailVerificationPanelProps {
  /** Почтаи ҳисоб. Сатри холӣ = ҳанӯз номаълум (саҳифаи оммавӣ). */
  email: string;
  /**
   * Агар дода шавад, майдони почта ТАҲРИРШАВАНДА мешавад.
   *
   * Дар қадами signup он ҚАСДАН дода намешавад: почта ҳамон лаҳза сабт шуд ва
   * таҳрири он корбарро ба тасдиқи ҳисоби БЕГОНА мебурд.
   */
  onEmailChange?: (value: string) => void;
  /** Рамз/токени пешакӣ аз `?token=`/`?code=`-и истиноди мактуб. */
  initialCode?: string;
  /** Тугмаи ихтиёрии «баъдтар» — матн ва амал аз даъваткунанда. */
  laterLabel?: string;
  onLater?: () => void;
  /** Пас аз тасдиқи МУВАФФАҚ — даъваткунанда қарор мекунад, ки куҷо равад. */
  onVerified?: () => void;
}

/** `client.saas.signup`-и лозимӣ — маҳз ҳамон ду метод, на бештар. */
interface VerificationApi {
  verifyEmail: (body: { email?: string; token?: string; code?: string }) => Promise<unknown>;
  resendVerification: (body?: { email?: string }) => Promise<unknown>;
}

/**
 * Коди backend -> калиди матн.
 *
 * *** ЧАРО РӮЙХАТИ ОШКОР, НА ШАБЛОНИ `error.${code}` ***
 * Шаблон барои коди НОШИНОС калиди мавҷуднабуда месохт, ва `translate()` дар
 * ин ҳолат ХУДИ КАЛИДРО бармегардонад — яъне корбар дар экран
 * `saas.signup.verify.error.some_new_code`-ро мехонд. Ин маҳз ҳамон камбудии
 * §127 аст, танҳо аз дари дигар.
 *
 * Харитаи МАҲАЛЛӢ аст, на `saas.errors.<code>`: `otp_blocked` ва
 * `rate_limited` дар ҷараёнҳои дигар маънои дигар доранд, дар ҳоле ки ин ҷо
 * ҳар кадоме ҚАДАМИ мушаххасро мефаҳмонад — «рамзи навро дархост кун» ё
 * «каме интизор шав».
 */
const ERROR_KEYS: Readonly<Record<string, string>> = {
  email_verification_invalid: "saas.signup.verify.error.email_verification_invalid",
  email_verification_expired: "saas.signup.verify.error.email_verification_expired",
  otp_blocked: "saas.signup.verify.error.otp_blocked",
  otp_rate_limited: "saas.signup.verify.error.otp_rate_limited",
  rate_limited: "saas.signup.verify.error.rate_limited",
  rate_limit_exceeded: "saas.signup.verify.error.rate_limited",
  validation_error: "saas.signup.verify.error.required",
};

function errorKey(error: unknown): string {
  const code = error instanceof ApiClientError ? error.code : "";
  return ERROR_KEYS[code] ?? "saas.signup.verify.error.failed";
}

export function EmailVerificationPanel({
  api,
  email,
  onEmailChange,
  initialCode = "",
  laterLabel,
  onLater,
  onVerified,
}: EmailVerificationPanelProps & { api: VerificationApi }) {
  const { t } = useLocale();

  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [done, setDone] = useState(false);
  const [resent, setResent] = useState(false);
  const [messageKey, setMessageKey] = useState<string | null>(null);

  // Қулфи ФАВРӢ: бе `await` пеш аз он ду клики паиҳам ду дархост мефиристод ва
  // дуюмаш ҳамеша `email_verification_invalid` мегирифт (рамз аллакай масраф
  // шуда буд) — корбар «тасдиқ шуд» ва «рамз нодуруст»-ро якҷоя медид.
  const inFlight = useRef(false);
  // Худкор-фиристодани токени истинод ТАНҲО як бор: вагарна ҳар render-и нав
  // ҳамон токени аллакай масрафшударо аз нав месанҷид.
  const autoSent = useRef(false);

  const submit = useCallback(
    async (secret: string) => {
      if (inFlight.current) return;
      const trimmed = secret.trim();
      if (trimmed === "") {
        setMessageKey("saas.signup.verify.error.required");
        return;
      }
      if (email.trim() === "") {
        setMessageKey("saas.signup.verify.error.missingEmail");
        return;
      }
      inFlight.current = true;
      setBusy(true);
      setResent(false);
      setMessageKey(null);
      try {
        // ЯК майдон: `code`. Backend `token` ва `code`-ро бо ҳамон `code_hash`
        // муқоиса мекунад (`VerifyEmailSerializer.secret`), бинобар ин ду роҳи
        // ҷудо дар мизоҷ маънои ду ҷои хатои эҳтимолиро дошт.
        await api.verifyEmail({ email: email.trim(), code: trimmed });
        setDone(true);
        onVerified?.();
      } catch (raised: unknown) {
        setMessageKey(errorKey(raised));
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [api, email, onVerified]
  );

  // Истиноди мактуб (`?token=…`) — фавран санҷида мешавад, вале танҳо вақте
  // почта маълум бошад: сарҳад бе email 400 медиҳад ва корбар хатои техникиро
  // ба ҷои формаи фаҳмо мегирифт.
  useEffect(() => {
    if (autoSent.current) return;
    if (initialCode.trim() === "" || email.trim() === "") return;
    autoSent.current = true;
    void submit(initialCode);
  }, [initialCode, email, submit]);

  const resend = useCallback(async () => {
    if (resending) return;
    setResending(true);
    setMessageKey(null);
    try {
      await api.resendVerification(email.trim() === "" ? {} : { email: email.trim() });
      setResent(true);
    } catch (raised: unknown) {
      setMessageKey(errorKey(raised));
    } finally {
      setResending(false);
    }
  }, [api, email, resending]);

  if (done) {
    return (
      <div className="stack" style={{ gap: 12 }} data-testid="verify-done">
        <p role="status" style={{ margin: 0 }}>
          {t("saas.signup.verify.success")}
        </p>
        {onLater !== undefined ? (
          <div className="row">
            <Button variant="primary" onClick={onLater}>
              {t("saas.signup.verify.toDashboard")}
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 12 }} data-testid="verify-panel">
      <p className="muted" style={{ margin: 0 }}>
        {t("saas.signup.verify.subtitle")}
      </p>

      {onEmailChange === undefined ? (
        email === "" ? null : (
          <p className="muted" style={{ margin: 0 }}>
            {t("saas.signup.verify.sentTo")}{" "}
            <strong data-testid="verify-email-target">{email}</strong>
          </p>
        )
      ) : (
        <SaasField label={t("saas.signup.verify.email")} htmlFor="verify-email" required>
          {({ describedBy, invalid }) => (
            <input
              id="verify-email"
              type="email"
              value={email}
              autoComplete="email"
              aria-describedby={describedBy}
              aria-invalid={invalid}
              style={saasControlStyle(invalid)}
              onChange={(event) => onEmailChange(event.target.value)}
            />
          )}
        </SaasField>
      )}

      <SaasField
        label={t("saas.signup.verify.code")}
        htmlFor="verify-code"
        hint={t("saas.signup.verify.codeHint")}
        required
      >
        {({ describedBy, invalid }) => (
          <input
            id="verify-code"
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

      {messageKey !== null ? (
        <p role="alert" className="error" style={{ margin: 0 }} data-testid="verify-error">
          {t(messageKey)}
        </p>
      ) : null}

      {resent ? (
        <p role="status" className="muted" style={{ margin: 0 }} data-testid="verify-resent">
          {t("saas.signup.verify.resent")}
        </p>
      ) : null}

      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <Button
          variant="primary"
          data-testid="verify-submit"
          disabled={busy}
          onClick={() => {
            void submit(code);
          }}
        >
          {busy ? t("saas.signup.verify.submitting") : t("saas.signup.verify.submit")}
        </Button>

        <Button
          variant="secondary"
          data-testid="verify-resend"
          disabled={resending}
          onClick={() => {
            void resend();
          }}
        >
          {resending ? t("saas.signup.verify.resending") : t("saas.signup.verify.resend")}
        </Button>

        {onLater !== undefined ? (
          <Button variant="ghost" data-testid="verify-later" onClick={onLater}>
            {laterLabel ?? t("saas.signup.verify.later")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
