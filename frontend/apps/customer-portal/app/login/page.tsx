"use client";

// Саҳифаи вуруди харидор.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8): Next.js дар
// `page.tsx` танҳо `default` ва `metadata`-ро иҷозат медиҳад — экспорти
// ёридиҳанда build-ро мешиканад, гарчанде `tsc` онро намебинад.

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCustomerAuth } from "../auth";
import { portalErrorKey } from "../errors";
import { LocaleSwitcher } from "../LocaleSwitcher";
import { useLocale } from "../locale";

export default function LoginPage() {
  const { locale, t } = useLocale();
  const { login, loading, me } = useCustomerAuth();
  const router = useRouter();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  // Сессия аллакай ҳаст (масалан корбар «Бозгашт»-ро зад) — ба кабинет.
  useEffect(() => {
    if (!loading && me !== null) router.replace("/dashboard");
  }, [loading, me, router]);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (identifier.trim() === "" || password === "") {
      setErrorKey("customerPortal.auth.login.error.required");
      return;
    }
    setErrorKey(null);
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
      router.replace("/dashboard");
    } catch (error) {
      setErrorKey(portalErrorKey(locale, error, "customerPortal.auth.login.error.failed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="center">
      <form
        className="form"
        onSubmit={(event) => {
          void onSubmit(event);
        }}
      >
        <div>
          <h1>{t("customerPortal.auth.login.title")}</h1>
          <p className="muted">{t("customerPortal.auth.login.subtitle")}</p>
        </div>

        <div className="field">
          <label htmlFor="portal-identifier">
            {t("customerPortal.auth.login.identifier")}
          </label>
          <input
            id="portal-identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
          />
          <span className="muted">{t("customerPortal.auth.login.identifierHint")}</span>
        </div>

        <div className="field">
          <label htmlFor="portal-password">{t("customerPortal.auth.login.password")}</label>
          <input
            id="portal-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        {errorKey !== null ? (
          <p className="error" role="alert">
            {t(errorKey)}
          </p>
        ) : null}

        <button type="submit" className="primary" disabled={submitting}>
          {submitting
            ? t("customerPortal.auth.login.submitting")
            : t("customerPortal.auth.login.submit")}
        </button>

        {/*
          Ягона роҳи баромадан аз ҳолати «пароламро гум кардам». То Phase 16
          он умуман вуҷуд надошт: муштарии парол-гумкарда бунбаст мегирифт,
          зеро ҳатто даъвати НАВ пароли корбари мавҷударо аз нав намегузорад
          (`services_customer.accept_invitation`).
        */}
        <p className="muted">
          <Link href="/reset-password">{t("customerPortal.auth.login.forgotPassword")}</Link>
        </p>

        {/*
          *** ЧАРО ЗАБОН МАҲЗ ИН ҶО ***
          Интихобкунанда то ин мавҷ ТАНҲО дар `(portal)/layout.tsx` буд — паси
          вуруд. Харидори русзабон, ки истиноди даъватро мекушояд, ҳамин
          саҳифаро мебинад ва то ворид шудан забонро иваз карда наметавонист:
          барои расидан ба интихобкунанда бояд аввал ҳамин формаи нофаҳморо
          мехонд. Бе сессия `setLocale` танҳо ба `localStorage` менависад —
          ҳеҷ дархост лозим нест.
        */}
        <div className="field">
          <LocaleSwitcher id="portal-login-locale" testId="portal-login-locale-switcher" />
        </div>
      </form>
    </div>
  );
}
