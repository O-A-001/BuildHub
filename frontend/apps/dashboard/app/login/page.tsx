"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { LOCALES, errorMessage } from "@buildhub/i18n";
import { Button, Card, Field } from "@buildhub/ui";
import { useLocale } from "../locale";

export default function LoginPage() {
  const { login } = useAuth();
  const { t, locale, setLocale } = useLocale();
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
    <div className="center">
      <div style={{ width: 360 }}>
        <Card title={t("auth.login")}>
          <form onSubmit={onSubmit} className="stack">
            <Field label={t("auth.email")}>
              <input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                type="text"
              />
            </Field>
            <Field label={t("auth.password")}>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                type="password"
              />
            </Field>
            {error ? (
              <div className="error">
                {error}
                {requestId ? <div className="muted">request_id: {requestId}</div> : null}
              </div>
            ) : null}
            <Button type="submit" disabled={busy}>
              {busy ? t("common.loading") : t("auth.login")}
            </Button>
          </form>
          {/* Линки барқарорсозӣ (Phase 19). То ин ҷо ҳеҷ як аз се саҳифаи
              вуруд онро надошт: саҳифаи `/reset-password` танҳо дар портали
              МУШТАРӢ вуҷуд дошт ва корманд ҳатто ҷараёнро оғоз карда
              наметавонист. */}
          <div className="row" style={{ marginTop: 12 }}>
            <Link href="/reset-password" data-testid="login-forgot-password">
              {t("auth.forgotPassword")}
            </Link>
          </div>
          {/*
            *** ЧАРО ИН ҶО `LOCALES`, НА ДУ ТУГМАИ САХТКОДШУДА ***
            Ин экран ду тугма дошт — `TJ` ва `RU`. Маҳсулот СЕ забон дорад
            (`packages/i18n::LOCALES`), ва ҳам сарлавҳаи `(protected)/layout`,
            ҳам `signup` ҳар серо нишон медиҳанд. Танҳо саҳифаи ВУРУД англисиро
            надошт — маҳз ҳамон экране, ки корбари англисзабон ПЕШ аз ҳама
            мебинад ва дар он ҳанӯз ҳеҷ профил надорад, ки забонашро эълон
            кунад. Натиҷа: то вуруд роҳи гузаштан ба англисӣ УМУМАН набуд.
            Рӯйхат акнун аз ҳамон манбаи ягона меояд ва забони чорум ин ҷоро
            худ ба худ мегирад. Матни тугма низ аз луғат (`locale.<code>`)
            гирифта мешавад, на аз сатри сахткодшудаи `TJ`/`RU`.
          */}
          <div className="row" role="group" aria-label={t("nav.language")} style={{ marginTop: 12 }}>
            {LOCALES.map((code) => (
              <button
                key={code}
                type="button"
                className="muted"
                aria-pressed={code === locale}
                onClick={() => setLocale(code)}
              >
                {t(`locale.${code}`)}
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
