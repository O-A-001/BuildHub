"use client";

// Барқарорсозии парол — ДУ зина дар ЯК масир (Phase 16).
//
// ЗИНАИ 1 (`/reset-password`): корбар почтаро менависад, сервер истинод
// мефиристад. ЗИНАИ 2 (`/reset-password?cid=…&token=…`): ҳамон саҳифа аз
// истиноди почта кушода мешавад ва пароли навро мегирад.
//
// *** ЧАРО ЯК МАСИР, НА ДУ САҲИФА ***
// Ҷараён барои корбар ЯК аст ва матни хатои он муштарак («истинод эътибор
// надорад» -> «аз нав дархост кунед»). Ду масир маънои такрори ҳамон
// луғат, ҳамон коркарди хато ва як гузариши иловагиро дошт, ки дар он
// параметрҳои сирр бояд аз як саҳифа ба саҳифаи дигар кӯчонида мешуданд.
//
// *** ЧАРО ЗИНАИ 1 ҲЕҶ ГОҲ НАМЕГӮЯД «НОМА ФИРИСТОДА ШУД» ***
// Backend қасдан барои почтаи мавҷуда ва мавҷуднабуда ЯК ҷавоб медиҳад
// (`tests/test_auth_password_reset.py::TestNoUserEnumeration`). Агар UI
// «нома фиристодем»-ро бигӯяд, он ҳамон чизеро ошкор мекард, ки сервер
// пинҳон мекунад. Матни `reset.request.sent` бо «Агар ин почта…» оғоз
// мешавад ва ин шарт ҳатмист.
//
// *** ЧАРО `<Suspense>` ДАР ҲАМИН ФАЙЛ (дарси саҳифаи `activate`) ***
// `useSearchParams()` дар саҳифаи пешрендершаванда бояд дар дохили Suspense
// бошад — вагарна `next build` меафтад, гарчанде `tsc` инро НАМЕБИНАД.
// Компоненти дохилӣ ҚАСДАН экспорт намешавад: дар `page.tsx` танҳо `default`
// ва `metadata` иҷозат аст.

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ApiClientError } from "@buildhub/api-client";
import { portalErrorKey } from "../errors";
import { LocaleSwitcher } from "../LocaleSwitcher";
import { useLocale } from "../locale";
import { confirmPasswordReset, requestPasswordReset } from "./transport";

/**
 * Коди backend -> калиди матни ҚАДАМИ ҶОРӢ.
 *
 * *** ЧАРО ХАРИТАИ МАҲАЛЛӢ, НА `customerPortal.errors.<code>` ***
 * Кодҳои `otp_*` умумианд ва дар ҷараёнҳои дигар (2FA, тасдиқи телефон)
 * маънои дигар доранд. Дар ин экран онҳо як маънои мушаххас доранд —
 * «истиноди почта дигар кор намекунад» — ва корбар бояд ҳамон қадами
 * навбатиро бифаҳмад: истиноди НАВ дархост кун. Матни умумии «код нодуруст»
 * ӯро дар бунбаст мемонд. Кодҳои ношинос ба `portalErrorKey` мераванд.
 */
const CONFIRM_ERROR_KEYS: Readonly<Record<string, string>> = {
  otp_invalid: "customerPortal.auth.reset.confirm.error.linkInvalid",
  otp_expired: "customerPortal.auth.reset.confirm.error.linkExpired",
  otp_blocked: "customerPortal.auth.reset.confirm.error.linkBlocked",
  validation_error: "customerPortal.auth.reset.confirm.error.weakPassword",
  rate_limited: "customerPortal.auth.reset.confirm.error.rateLimited",
};

/** Ҳамон харита барои зинаи 1 — он ҷо танҳо ҳадди суръат маънои худро дорад. */
const REQUEST_ERROR_KEYS: Readonly<Record<string, string>> = {
  rate_limited: "customerPortal.auth.reset.request.error.rateLimited",
};

function BackToLogin() {
  const { t } = useLocale();
  return (
    <>
      <p className="muted">
        <Link href="/login">{t("customerPortal.auth.reset.backToLogin")}</Link>
      </p>
      {/*
        Интихобкунандаи забон маҳз ин ҷо, зеро `BackToLogin` дар ҲАР ҳолати ин
        саҳифа render мешавад — як ҷой ба ҷои се нусха. Харидор ба ин саҳифа аз
        истиноди почта меояд ва ҳанӯз сессия надорад.
      */}
      <div className="field">
        <LocaleSwitcher id="portal-reset-locale" testId="portal-reset-locale-switcher" />
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Зинаи 1 — дархости истинод
// ---------------------------------------------------------------------------
function RequestStep() {
  const { locale, t } = useLocale();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (email.trim() === "") {
      setErrorKey("customerPortal.auth.reset.request.error.required");
      return;
    }
    setErrorKey(null);
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      // ЯГОНА натиҷаи имконпазир: «агар чунин почта бошад…». Ҳеҷ шохае, ки
      // ба мавҷудияти корбар ишора кунад, ин ҷо нест ва набояд пайдо шавад.
      setSent(true);
    } catch (error) {
      const code = error instanceof ApiClientError ? error.code : "";
      setErrorKey(
        REQUEST_ERROR_KEYS[code] ??
          portalErrorKey(locale, error, "customerPortal.auth.reset.request.error.failed")
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <div className="center">
        <div className="form">
          <h1>{t("customerPortal.auth.reset.request.title")}</h1>
          <p role="status">{t("customerPortal.auth.reset.request.sent")}</p>
          <BackToLogin />
        </div>
      </div>
    );
  }

  return (
    <div className="center">
      <form
        className="form"
        onSubmit={(event) => {
          void onSubmit(event);
        }}
      >
        <div>
          <h1>{t("customerPortal.auth.reset.request.title")}</h1>
          <p className="muted">{t("customerPortal.auth.reset.request.subtitle")}</p>
        </div>

        <div className="field">
          <label htmlFor="portal-reset-email">
            {t("customerPortal.auth.reset.request.email")}
          </label>
          <input
            id="portal-reset-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <span className="muted">{t("customerPortal.auth.reset.request.emailHint")}</span>
        </div>

        {errorKey !== null ? (
          <p className="error" role="alert">
            {t(errorKey)}
          </p>
        ) : null}

        <button type="submit" className="primary" disabled={submitting}>
          {submitting
            ? t("customerPortal.auth.reset.request.submitting")
            : t("customerPortal.auth.reset.request.submit")}
        </button>

        <BackToLogin />
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Зинаи 2 — гузоштани пароли нав
// ---------------------------------------------------------------------------
function ConfirmStep({ challengeId, token }: { challengeId: string; token: string }) {
  const { locale, t } = useLocale();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (password === "" || confirm === "") {
      setErrorKey("customerPortal.auth.reset.confirm.error.required");
      return;
    }
    if (password !== confirm) {
      setErrorKey("customerPortal.auth.reset.confirm.error.mismatch");
      return;
    }
    setErrorKey(null);
    setSubmitting(true);
    try {
      await confirmPasswordReset({ challengeId, token, newPassword: password });
      setDone(true);
    } catch (error) {
      const code = error instanceof ApiClientError ? error.code : "";
      setErrorKey(
        CONFIRM_ERROR_KEYS[code] ??
          portalErrorKey(locale, error, "customerPortal.auth.reset.confirm.error.failed")
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    // ҚАСДАН ҳеҷ гузариши худкор ба `/dashboard` нест: тасдиқи барқарорсозӣ
    // сессия НАМЕДИҲАД (ниг. `PasswordResetConfirmView`), бинобар ин корбар
    // бояд ошкоро аз нав ворид шавад.
    return (
      <div className="center">
        <div className="form">
          <h1>{t("customerPortal.auth.reset.confirm.title")}</h1>
          <p role="status">{t("customerPortal.auth.reset.confirm.success")}</p>
          <BackToLogin />
        </div>
      </div>
    );
  }

  return (
    <div className="center">
      <form
        className="form"
        onSubmit={(event) => {
          void onSubmit(event);
        }}
      >
        <div>
          <h1>{t("customerPortal.auth.reset.confirm.title")}</h1>
          <p className="muted">{t("customerPortal.auth.reset.confirm.subtitle")}</p>
        </div>

        <div className="field">
          <label htmlFor="portal-reset-password">
            {t("customerPortal.auth.reset.confirm.password")}
          </label>
          <input
            id="portal-reset-password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="portal-reset-password-confirm">
            {t("customerPortal.auth.reset.confirm.passwordConfirm")}
          </label>
          <input
            id="portal-reset-password-confirm"
            name="passwordConfirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </div>

        {errorKey !== null ? (
          <p className="error" role="alert">
            {t(errorKey)}
          </p>
        ) : null}

        <button type="submit" className="primary" disabled={submitting}>
          {submitting
            ? t("customerPortal.auth.reset.confirm.submitting")
            : t("customerPortal.auth.reset.confirm.submit")}
        </button>

        <BackToLogin />
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Интихоби зина
// ---------------------------------------------------------------------------
function ResetPasswordFlow() {
  const { t } = useLocale();
  const searchParams = useSearchParams();
  const challengeId = searchParams.get("cid") ?? "";
  const token = searchParams.get("token") ?? "";

  // Истиноди НОПУРРА (як параметр ҳаст, дигараш не) ҳолати алоҳидаест:
  // бозгардонидани корбар ба зинаи 1 бе ҳеҷ шарҳ ӯро дар давр мемонд —
  // ӯ ҳамон истинодро аз нав мекушод ва боз ҳамон формаро медид.
  if ((challengeId === "") !== (token === "")) {
    return (
      <div className="center">
        <div className="form">
          <h1>{t("customerPortal.auth.reset.confirm.title")}</h1>
          <p className="error" role="alert">
            {t("customerPortal.auth.reset.confirm.error.missingLink")}
          </p>
          <BackToLogin />
        </div>
      </div>
    );
  }

  if (challengeId !== "" && token !== "") {
    return <ConfirmStep challengeId={challengeId} token={token} />;
  }
  return <RequestStep />;
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordFlow />
    </Suspense>
  );
}
