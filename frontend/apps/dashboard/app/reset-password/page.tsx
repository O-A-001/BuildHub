"use client";

// Барқарорсозии пароли КОРМАНД (Phase 19) — ДУ зина дар ЯК масир.
//
// ЗИНАИ 1 (`/reset-password`): корбар почтаро менависад, сервер истинод
// мефиристад. ЗИНАИ 2 (`/reset-password?cid=…&token=…`): ҳамон саҳифа аз
// истиноди почта кушода мешавад ва пароли навро мегирад.
//
// *** ЧАРО ИН САҲИФА ТО ҲОЛ НАБУД ВА ЧАРО ИН P0 БУД ***
// Саҳифаи барқарорсозӣ ТАНҲО дар `frontend/apps/customer-portal` вуҷуд дошт ва
// `PASSWORD_RESET_URL_BASE` ЯГОНА буд — ҳамаро ба `/customer/reset-password`
// мебурд. Яъне соҳиби ширкат, прораб ва муҳосиб линке мегирифтанд, ки онҳоро
// ба кабинети МУШТАРӢ мебурд. Илова бар ин, дар ҳеҷ як аз се саҳифаи вуруд
// (`/login`, `/field/login`, `/platform/login`) линки «Пароламро фаромӯш
// кардам» УМУМАН набуд — яъне ҳатто ҷараёнро оғоз кардан имконнопазир буд.
//
// Ҳоло сервер асосро аз рӯи узвият интихоб мекунад
// (`apps/authentication/services.password_reset_url_base_for`) ва ин саҳифа
// ҷуфти кормандии он аст.
//
// *** ЧАРО НУСХАИ АЛОҲИДА, НА ҲАМОН САҲИФАИ ПОРТАЛ ***
// Ду барномаи ҷудо бо ду `basePath`, ду луғат ва ду providers-и худ. Ҳамон
// далели `app/(field)/field/login/page.tsx`: як саҳифа барои ду доира маънои
// онро дошт, ки ҳар кас ба барномаи бегона мегузарад. Ҳеҷ транспорти НАВ ин ҷо
// сохта намешавад: ду методи `client.requestPasswordReset` ва
// `client.confirmPasswordReset` (Phase 19) дар `packages/api-client` зиндагӣ
// мекунанд ва ҳамон `rawPublic`-ро истифода мебаранд, ки signup ва қабули
// даъват истифода мебаранд.
//
// *** ЧАРО ЗИНАИ 1 ҲЕҶ ГОҲ НАМЕГӮЯД «НОМА ФИРИСТОДА ШУД» ***
// Backend қасдан барои почтаи мавҷуда ва мавҷуднабуда ЯК ҷавоб медиҳад
// (`tests/test_auth_password_reset.py::TestNoUserEnumeration`). Агар UI «нома
// фиристодем»-ро бигӯяд, он ҳамон чизеро ошкор мекард, ки сервер пинҳон
// мекунад. Матни `auth.reset.request.sent` бо «Агар…» оғоз мешавад ва ин шарт
// ҲАТМИСТ.
//
// *** ЧАРО `<Suspense>` ДАР ҲАМИН ФАЙЛ ***
// `useSearchParams()` дар саҳифаи пешрендершаванда бояд дар дохили Suspense
// бошад — вагарна `next build` меафтад, гарчанде `tsc` инро НАМЕБИНАД.
//
// Дар `page.tsx` танҳо `export default` иҷозат аст.

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { Button, Card, Field } from "@buildhub/ui";
import { LocaleSwitcher } from "../LocaleSwitcher";
import { useLocale } from "../locale";

/**
 * Коди backend -> калиди матни ҚАДАМИ ҶОРӢ.
 *
 * Кодҳои `otp_*` умумианд ва дар ҷараёнҳои дигар (2FA, тасдиқи телефон) маънои
 * дигар доранд. Дар ин экран онҳо як маънои мушаххас доранд — «истиноди почта
 * дигар кор намекунад» — ва корбар бояд ҳамон қадами навбатиро бифаҳмад:
 * истиноди НАВ дархост кун.
 */
const CONFIRM_ERROR_KEYS: Readonly<Record<string, string>> = {
  otp_invalid: "auth.reset.confirm.error.linkInvalid",
  otp_expired: "auth.reset.confirm.error.linkExpired",
  otp_blocked: "auth.reset.confirm.error.linkBlocked",
  validation_error: "auth.reset.confirm.error.weakPassword",
  rate_limited: "auth.reset.confirm.error.rateLimited",
  rate_limit_exceeded: "auth.reset.confirm.error.rateLimited",
};

/** Ҳамон харита барои зинаи 1 — он ҷо танҳо ҳадди суръат маънои худро дорад. */
const REQUEST_ERROR_KEYS: Readonly<Record<string, string>> = {
  rate_limited: "auth.reset.request.error.rateLimited",
  rate_limit_exceeded: "auth.reset.request.error.rateLimited",
};

function BackToLogin() {
  const { t } = useLocale();
  return (
    <>
      <p className="muted" style={{ marginTop: 12 }}>
        <Link href="/login">{t("auth.reset.backToLogin")}</Link>
      </p>
      {/*
        Интихобкунандаи забон маҳз ин ҷо меистад, зеро `BackToLogin` дар ҲАР СЕ
        ҳолати ин саҳифа render мешавад (дархост, тасдиқ, истиноди нопурра) —
        як ҷой ба ҷои се нусха. То ин ҷо ин экран ҳеҷ роҳи иваз кардани забон
        надошт: корбар аз истиноди почта меомад, ҳанӯз сессия надошт ва матни
        «Пароли нав»-ро бо забони пешфарз мехонд.
      */}
      <LocaleSwitcher testId="reset-locale-switcher" style={{ marginTop: 8 }} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Зинаи 1 — дархости истинод
// ---------------------------------------------------------------------------
function RequestStep() {
  const { t } = useLocale();
  const { client } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (email.trim() === "") {
      setErrorKey("auth.reset.request.error.required");
      return;
    }
    setErrorKey(null);
    setBusy(true);
    try {
      await client.requestPasswordReset(email.trim());
      // ЯГОНА натиҷаи имконпазир: «агар чунин почта бошад…». Ҳеҷ шохае, ки ба
      // мавҷудияти корбар ишора кунад, ин ҷо нест ва набояд пайдо шавад.
      setSent(true);
    } catch (error) {
      const code = error instanceof ApiClientError ? error.code : "";
      setErrorKey(REQUEST_ERROR_KEYS[code] ?? "auth.reset.request.error.failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <div style={{ width: 380 }}>
        <Card title={t("auth.reset.request.title")}>
          {sent ? (
            <p role="status" data-testid="reset-sent" style={{ margin: 0 }}>
              {t("auth.reset.request.sent")}
            </p>
          ) : (
            <form onSubmit={onSubmit} className="stack">
              <p className="muted" style={{ margin: 0 }}>
                {t("auth.reset.request.subtitle")}
              </p>
              <Field label={t("auth.reset.request.email")}>
                <input
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  type="email"
                  data-testid="reset-email"
                />
              </Field>
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {t("auth.reset.request.emailHint")}
              </p>
              {errorKey !== null ? (
                <div className="error" role="alert" data-testid="reset-error">
                  {t(errorKey)}
                </div>
              ) : null}
              <Button type="submit" disabled={busy}>
                {busy ? t("auth.reset.request.submitting") : t("auth.reset.request.submit")}
              </Button>
            </form>
          )}
          <BackToLogin />
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Зинаи 2 — гузоштани пароли нав
// ---------------------------------------------------------------------------
function ConfirmStep({ challengeId, token }: { challengeId: string; token: string }) {
  const { t } = useLocale();
  const { client } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (password === "" || confirm === "") {
      setErrorKey("auth.reset.confirm.error.required");
      return;
    }
    if (password !== confirm) {
      setErrorKey("auth.reset.confirm.error.mismatch");
      return;
    }
    setErrorKey(null);
    setBusy(true);
    try {
      await client.confirmPasswordReset(challengeId, token, password);
      setDone(true);
    } catch (error) {
      const code = error instanceof ApiClientError ? error.code : "";
      setErrorKey(CONFIRM_ERROR_KEYS[code] ?? "auth.reset.confirm.error.failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <div style={{ width: 380 }}>
        <Card title={t("auth.reset.confirm.title")}>
          {done ? (
            // ҚАСДАН ҳеҷ гузариши худкор нест: тасдиқи барқарорсозӣ сессия
            // НАМЕДИҲАД (`PasswordResetConfirmView`), бинобар ин корбар бояд
            // ошкоро аз нав ворид шавад.
            <p role="status" data-testid="reset-done" style={{ margin: 0 }}>
              {t("auth.reset.confirm.success")}
            </p>
          ) : (
            <form onSubmit={onSubmit} className="stack">
              <p className="muted" style={{ margin: 0 }}>
                {t("auth.reset.confirm.subtitle")}
              </p>
              <Field label={t("auth.reset.confirm.password")}>
                <input
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  type="password"
                  data-testid="reset-password"
                />
              </Field>
              <Field label={t("auth.reset.confirm.passwordConfirm")}>
                <input
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  autoComplete="new-password"
                  type="password"
                  data-testid="reset-password-confirm"
                />
              </Field>
              {errorKey !== null ? (
                <div className="error" role="alert" data-testid="reset-error">
                  {t(errorKey)}
                </div>
              ) : null}
              <Button type="submit" disabled={busy}>
                {busy ? t("auth.reset.confirm.submitting") : t("auth.reset.confirm.submit")}
              </Button>
            </form>
          )}
          <BackToLogin />
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Интихоби зина
// ---------------------------------------------------------------------------
function ResetPasswordFlow() {
  const { t } = useLocale();
  const params = useSearchParams();
  const challengeId = params.get("cid") ?? "";
  const token = params.get("token") ?? "";

  // Истиноди НОПУРРА (як параметр ҳаст, дигараш не) ҳолати алоҳидаест:
  // бозгардонидани корбар ба зинаи 1 бе ҳеҷ шарҳ ӯро дар давр мемонд — ӯ ҳамон
  // истинодро аз нав мекушод ва боз ҳамон формаро медид.
  if ((challengeId === "") !== (token === "")) {
    return (
      <div className="center">
        <div style={{ width: 380 }}>
          <Card title={t("auth.reset.confirm.title")}>
            <div className="error" role="alert" data-testid="reset-error">
              {t("auth.reset.confirm.error.missingLink")}
            </div>
            <BackToLogin />
          </Card>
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
