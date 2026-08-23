"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { errorMessage } from "@buildhub/i18n";
import { Button, Field } from "@buildhub/ui";
import { AuthFrame, AuthNotice } from "../components/AuthFrame";
import { LocaleSwitcher } from "../LocaleSwitcher";
import { useLocale } from "../locale";

export default function LoginPage() {
  const { login } = useAuth();
  const { t, locale } = useLocale();
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setRequestId(null);
    setBusy(true);
    try {
      await login(identifier, password);
      router.replace("/select-company");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(errorMessage(locale, err.code, err.message));
        setRequestId(err.requestId || null);
      } else {
        setError(errorMessage(locale, "internal_error"));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      title={t("auth.login")}
      /*
        *** ЧАРО ИН ҶО `LocaleSwitcher`, НА ДУ ТУГМАИ САХТКОДШУДА ***
        Ин экран ду тугма дошт — `TJ` ва `RU`. Маҳсулот СЕ забон дорад
        (`packages/i18n::LOCALES`); саҳифаи ВУРУД ягона экране буд, ки
        англисиро надошт — маҳз экране, ки корбари англисзабон ПЕШ аз ҳама
        мебинад ва дар он ҳанӯз ҳеҷ профил надорад, ки забонашро эълон кунад.
        Ҳоло ҳамон интихобкунандаи ягона (`app/LocaleSwitcher.tsx`) дар
        ҳамаи экранҳои то-вуруд аст.
      */
      locale={
        <LocaleSwitcher className="bh-locale" buttonClassName="" testId="login-locale-switcher" />
      }
      footer={
        /* Линки барқарорсозӣ (Phase 19): то он ҳеҷ як аз се саҳифаи вуруд
           онро надошт ва корманд ҷараёнро оғоз карда наметавонист. */
        <Link href="/reset-password" data-testid="login-forgot-password">
          {t("auth.forgotPassword")}
        </Link>
      }
    >
      <form onSubmit={onSubmit} className="bh-auth-form">
        <Field label={t("auth.email")} htmlFor="login-email">
          <input
            id="login-email"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            autoComplete="username"
            type="text"
          />
        </Field>
        <Field label={t("auth.password")} htmlFor="login-password">
          <input
            id="login-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            type="password"
          />
        </Field>
        {error ? (
          // `className="error"` қарордод аст: `e2e/support/helpers.ts::uiLogin`
          // матни `.error`-ро мехонад, то ҳадди суръатро аз хатои воқеӣ ҷудо кунад.
          <AuthNotice tone="danger" role="alert" className="error">
            {error}
            {requestId ? (
              <span className="muted">
                request_id: <code>{requestId}</code>
              </span>
            ) : null}
          </AuthNotice>
        ) : null}
        <div className="bh-auth-actions">
          <Button type="submit" size="lg" className="bh-auth-submit" disabled={busy}>
            {busy ? t("common.loading") : t("auth.login")}
          </Button>
        </div>
      </form>
    </AuthFrame>
  );
}
